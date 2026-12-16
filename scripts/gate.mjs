#!/usr/bin/env node
// `pnpm gate`: everything a branch must pass before it merges, in one command.
//
//   1. build   pnpm build (typecheck, vite build, check-dist)
//   2. check   the rest of `pnpm check` (lint, boundaries, public, unit tests): the typecheck
//              it starts with has just run in the build, so it is not run twice
//   3. e2e     the Playwright suite against that build, inside the machine-wide e2e lock
//
// Steps 2 and 3 run side by side once the build is green (gatespeed lane): the check needs no
// browser and the e2e needs only dist/, so the check's ~50 s (mostly one long vitest soak, one
// core) hides behind the queue for the lock and the suite. The check runs at a lower CPU
// priority so it never starves the browser's frames, and its output is held back and printed
// whole when it ends, so the two never interleave. When either fails the other is stopped
// (the e2e lock goes with its run), and the gate is red.
//
// The e2e step queues for the lock before Playwright starts (so the queue wait is shown apart
// from the suite), reuses the build from step 1 and runs with E2E_SHOTS=0: the evidence
// screenshots (docs/design/screens/local) are for lanes, not for the gate.
// Extra arguments go to Playwright: `pnpm gate tests/e2e/boot.spec.ts`.
// GATE_SERIAL=1 runs the steps one after another, as the gate did before.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { release, takeTurn } from './e2e-lock.mjs';

const extra = process.argv.slice(2);
const serial = !!process.env.GATE_SERIAL;
const results = [];
const T0 = Date.now();
const secs = (t) => ((Date.now() - t) / 1000).toFixed(0);

/** `pnpm check`'s steps from package.json, so the gate follows the script as it changes. */
function checkSteps() {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  return String(pkg.scripts.check)
    .split('&&')
    .map((s) => s.trim())
    .filter((s) => s !== 'pnpm typecheck'); // the build has just run it
}

/**
 * Run a shell command. `quiet` holds its output back and returns it (printed by the caller);
 * `nice` lowers its CPU priority. Resolves with { code, out }; `kill()` stops it.
 */
function run(cmdline, { quiet = false, nice = false, env = {} } = {}) {
  const useNice = nice && process.platform !== 'win32';
  const child = spawn(
    useNice ? 'nice' : 'sh',
    useNice ? ['-n', '10', 'sh', '-c', cmdline] : ['-c', cmdline],
    {
      stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit',
      detached: process.platform !== 'win32',
      env: { ...process.env, ...env },
    },
  );
  let out = '';
  if (quiet) {
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
  }
  const done = new Promise((res) => child.on('close', (code) => res({ code: code ?? 1, out })));
  const kill = () => {
    try {
      process.kill(-child.pid, 'SIGTERM'); // the whole group: pnpm, vitest and its workers
    } catch {
      child.kill('SIGTERM');
    }
  };
  live.add(kill);
  done.then(() => live.delete(kill));
  return { done, kill };
}

// Children run in their own process groups (so a stop reaches all of a step's processes): pass
// Ctrl-C and SIGTERM on to them.
const live = new Set();
for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () => {
    for (const kill of live) kill();
    process.exit(130);
  });

function summary() {
  console.log('\ngate summary');
  for (const r of results)
    console.log(
      `  ${r.ok ? 'pass' : 'FAIL'}  ${r.name}  ${r.s.toFixed(0)} s${r.note ? `  (${r.note})` : ''}`,
    );
  console.log(`  wall  ${secs(T0)} s`);
  const ok = results.length > 0 && results.every((r) => r.ok);
  console.log(ok ? 'gate: green' : 'gate: red');
  process.exit(ok ? 0 : 1);
}

// 1. build
{
  const t0 = Date.now();
  console.log('\ngate: build (pnpm build)');
  const { code } = await run('pnpm build').done;
  results.push({ name: 'build', ok: code === 0, s: (Date.now() - t0) / 1000 });
  if (code !== 0) summary();
}

// 2. check
const steps = checkSteps();
let checkKill = () => {};
let e2eFailed = false;
async function check() {
  const t0 = Date.now();
  console.log(`\ngate: check (${steps.join(' && ')})${serial ? '' : ', beside the e2e'}`);
  const r = run(steps.join(' && '), { quiet: !serial, nice: !serial });
  checkKill = r.kill;
  const { code, out } = await r.done;
  const s = (Date.now() - t0) / 1000;
  if (!serial) {
    console.log(
      `\ngate: check ${code === 0 ? 'passed' : 'FAILED'} in ${s.toFixed(0)} s; its output:`,
    );
    process.stdout.write(`${out.trimEnd().replace(/^/gm, '  check | ')}\n`);
  }
  results.push({
    name: 'check',
    ok: code === 0,
    s,
    note: code !== 0 && e2eFailed ? 'stopped: the e2e failed' : '',
  });
  return code === 0;
}

// 3. e2e: queue for the lock here (so the wait is not counted against the suite), then run
// Playwright as the lock's owner, so its config counts the turn as its own.
let checkFailed = false;
let e2eKill = null;
async function e2e() {
  const t0 = Date.now();
  console.log('\ngate: e2e (inside the e2e lock)');
  await takeTurn();
  if (checkFailed) return false;
  const started = Date.now();
  const quote = (a) => `'${a.replaceAll("'", `'\\''`)}'`;
  const r = run(['pnpm exec playwright test', ...extra.map(quote)].join(' '), {
    env: { E2E_SKIP_BUILD: '1', E2E_SHOTS: '0', E2E_LOCK_OWNER: String(process.pid) },
  });
  e2eKill = r.kill;
  const { code } = await r.done;
  release();
  results.push({
    name: 'e2e',
    ok: code === 0 && !checkFailed,
    s: (Date.now() - started) / 1000,
    note: checkFailed
      ? 'stopped: the check failed'
      : `after ${((started - t0) / 1000).toFixed(0)} s in the lock queue`,
  });
  return code === 0;
}

if (serial) {
  if (!(await check())) summary();
  await e2e();
  summary();
}

const checkRun = check().then((ok) => {
  if (!ok) {
    checkFailed = true;
    // Still queued: nothing to stop, and exiting leaves the queue. Running: stop the suite.
    if (e2eKill) e2eKill();
    else summary();
  }
  return ok;
});
const e2eRun = e2e().then((ok) => {
  if (!ok && !checkFailed) {
    e2eFailed = true;
    checkKill();
  }
  return ok;
});
await Promise.all([checkRun, e2eRun]);
summary();

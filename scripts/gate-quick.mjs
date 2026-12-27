#!/usr/bin/env node
// `pnpm gate:quick`: the fast gate for a small change (a data, copy or one-file edit), about a
// minute on a busy machine. Not a substitute for `pnpm gate`, which the PM runs on merged main.
//
//   1. build   pnpm build (typecheck, vite build, check-dist): a few seconds
//   2. then side by side:
//      lint    Biome on the files changed since this branch left main (committed or not), plus
//              the boundary and public checks (all well under a second)
//      unit    the unit tests at their default counts (`pnpm test`; `pnpm test:deep` is the
//              full gate's), at a lower CPU priority so the browser keeps its frames
//      smoke   a few e2e specs against that build (SMOKE below): boot, the title, a battle won
//              and lost, the run screens, offline. Playwright takes the e2e lock itself; a run of
//              named, untimed specs may share the machine with one other such run, so the queue
//              is usually short. The queue wait is shown apart from the run.
//
// Extra arguments are more specs for the smoke step: `pnpm gate:quick tests/e2e/hud4.spec.ts`.
// GATE_QUICK_NO_E2E=1 skips the smoke step (no browser at all).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { run } from './gate-run.mjs';

/** The smoke specs: together about 30 tests, ~25 s on 3 workers. */
export const SMOKE = [
  'tests/e2e/smoke.spec.ts',
  'tests/e2e/run-flow.spec.ts',
  'tests/e2e/onboard1.spec.ts',
  'tests/e2e/hud.spec.ts',
  'tests/e2e/offline.spec.ts',
];

const BIOME = /\.(m?[jt]sx?|c[jt]s|json|jsonc|css)$/;
const T0 = Date.now();
const results = [];
const extra = process.argv.slice(2);

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
}

/** Files changed since this branch left main, committed, staged, unstaged or untracked. */
function changedFiles() {
  let base = 'HEAD';
  try {
    base = git('merge-base', 'HEAD', 'main').trim();
  } catch {
    // No main here (a shallow clone): only what is not committed yet.
  }
  const names = [
    ...git('diff', '--name-only', '--diff-filter=ACMR', base).split('\n'),
    ...git('ls-files', '--others', '--exclude-standard').split('\n'),
  ];
  return [...new Set(names.map((n) => n.trim()).filter((n) => n && existsSync(n)))];
}

function summary() {
  console.log('\ngate:quick summary');
  for (const r of results)
    console.log(
      `  ${r.ok ? 'pass' : 'FAIL'}  ${r.name}  ${r.s.toFixed(0)} s${r.note ? `  (${r.note})` : ''}`,
    );
  console.log(`  wall  ${((Date.now() - T0) / 1000).toFixed(0)} s`);
  const ok = results.length > 0 && results.every((r) => r.ok);
  console.log(ok ? 'gate:quick: green' : 'gate:quick: red');
  process.exit(ok ? 0 : 1);
}

/** Run a step with its output held back, then print it whole under its name. */
async function step(name, cmdline, opts = {}) {
  const t0 = Date.now();
  const { code, out } = await run(cmdline, { quiet: true, ...opts }).done;
  const s = (Date.now() - t0) / 1000;
  const ok = code === 0;
  console.log(`\ngate:quick: ${name} ${ok ? 'passed' : 'FAILED'} in ${s.toFixed(0)} s`);
  // A green step shows only its last lines; a red one shows everything.
  const lines = out.trimEnd().split('\n');
  const shown = ok ? lines.slice(-4).join('\n') : out;
  if (shown.trim()) process.stdout.write(`${shown.trimEnd().replace(/^/gm, `  ${name} | `)}\n`);
  results.push({ name, ok, s, note: opts.note?.(out) ?? '' });
  return ok;
}

// 1. build
console.log('gate:quick: build (pnpm build)');
if (!(await step('build', 'pnpm build'))) summary();

// 2. lint, unit and smoke, side by side
const files = changedFiles().filter((f) => BIOME.test(f));
const quote = (a) => `'${a.replaceAll("'", `'\\''`)}'`;
const lint = [
  files.length
    ? `pnpm exec biome check --no-errors-on-unmatched --files-ignore-unknown=true ${files.map(quote).join(' ')}`
    : 'echo "no changed files for Biome"',
  'pnpm check:boundaries',
  'pnpm check:public',
  'pnpm check:copy',
].join(' && ');
const specs = [...SMOKE, ...extra.filter((a) => !SMOKE.includes(a))];
console.log(
  `gate:quick: lint (${files.length} changed files), unit (pnpm test) and smoke (${specs.length} specs), side by side`,
);
const steps = [step('lint', lint), step('unit', 'pnpm test', { nice: true })];
if (!process.env.GATE_QUICK_NO_E2E)
  steps.push(
    step('smoke', `pnpm exec playwright test ${specs.map(quote).join(' ')}`, {
      env: { E2E_SKIP_BUILD: '1', E2E_SHOTS: '0' },
      // The lock says how long it queued ("our turn, after 3.2 min"); Playwright says how long
      // the run took. Both go in the summary.
      note: (out) => {
        const wait = out.match(/our turn, after ([^.\n]+(?:\.\d+)?[^.\n]*)\./)?.[1];
        const ran = out.match(/(\d+) passed \(([\d.]+(?:ms|m|s|h))\)/);
        return [ran && `${ran[1]} tests in ${ran[2]}`, wait && `after ${wait} in the e2e queue`]
          .filter(Boolean)
          .join(', ');
      },
    }),
  );
await Promise.all(steps);
summary();

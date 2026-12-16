#!/usr/bin/env node
// One browser run at a time on this machine, across every checkout and worktree.
//
// Why: many lanes, and the sibling Thunderclap games, share one machine and one GPU. Two
// Playwright runs at once starve each other's frames, the game clock slows, tests fail for the
// machine and not for the branch, and the reruns add more load (Hearthwild measured three
// suites at once at load 20, 62 browser processes).
//
// Shared with Graveward (D-008): the default lock file is the very one Graveward's copy of this
// script uses (<tmpdir>/graveward-e2e.lock, same JSON holder format), so a Squallwright run and a
// Graveward run queue behind each other instead of fighting over the GPU.
//
// How: a lock file in the system temp folder holding the run's pid, its checkout, its command
// and when it began. `playwright.config.ts` takes it synchronously when it loads in the main
// Playwright process, before the web servers start, so the build, the servers and the browsers
// all run inside the turn. A run that finds the lock held by a live process waits in the queue
// and says who it is waiting for every 30 s. A lock is stale, and is taken over, when its
// holder is dead, when it is older than the stale limit, or when it cannot be read and is more
// than 10 s old (a half-written file). The lock is released when the process exits, however
// it exits; a SIGKILLed holder leaves a file whose pid is dead, which the next run takes over.
//
// The queue (gatespeed): every waiter also writes a ticket into <lock file>.queue/<pid>.json,
// and takes a free lock only when no live ticket ranks ahead of it: priority first (high, then
// normal, then low), then the time it joined. Without it the turn went to whichever poll came
// first, and a run could lose for 40 min to newer arrivals. A waiter with no ticket (Graveward's
// copy, or an older checkout of this script) still takes a free lock when its poll wins: it
// counts as normal and is never shut out, so the two formats share one lock file.
//
// Priority (E2E_LOCK_PRIORITY=high|normal|low): when unset, a run from a main checkout (not
// under .claude/worktrees/) is high, so the integrator's gate and reruns go next; a perf run
// (tests/perf) is low, and becomes normal after LOW_AGES_MINUTES of waiting so it is never
// starved.
//
// Two slots (the default; E2E_LOCK_SLOTS=1 turns it off): a shared run, one that names its
// spec files and none of them a timing spec (perf, music, a11y and the like), may run beside
// one other shared run: the first
// holds the lock file, the second <lock file>.2. Everything else (the gate, a whole suite, a
// timing spec, Graveward, any older copy of this script) still has the machine alone: it waits
// for the second slot to drain after it takes the first, and no shared run joins it. A holder
// without the `shared` mark is never shared with.
//
//   node scripts/e2e-lock.mjs status        who holds the lock, for how long, and who waits
//   node scripts/e2e-lock.mjs run -- <cmd>  wait for a turn, run <cmd> inside it, release
//
// Environment:
//   E2E_LOCK_FILE          the lock file (default <tmpdir>/graveward-e2e.lock, shared, D-008)
//   E2E_LOCK_WAIT_MINUTES  the longest a run waits for its turn (default 40)
//   E2E_LOCK_STALE_MINUTES a held lock older than this is stale (default 45)
//   E2E_LOCK_SLOTS         2 (default): two shared runs at once (see Two slots); 1: one run
//   E2E_LOCK_SHARE         1 or 0: force this run shared or alone (default: from its specs)
//   E2E_LOCK_PRIORITY      high, normal or low (default: see Priority above)
//   E2E_LOCK_OWNER         a pid whose lock counts as ours (set by `run` and the gate for the
//                          Playwright child they start)
//   E2E_NO_LOCK=1          skip the lock (CI, where the machine is the run's own)
import { execFileSync, spawn } from 'node:child_process';
import {
  closeSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** @typedef {{ pid: number; checkout: string; since: number; cmd: string; shared?: boolean }} Holder */

/** The machine-wide lock, shared with Graveward on purpose (see the header). */
export const SHARED_LOCK_NAME = 'graveward-e2e.lock';
export const LOCK_FILE = process.env.E2E_LOCK_FILE || resolve(tmpdir(), SHARED_LOCK_NAME);
/** The second slot: only a shared (functional) run takes it, beside another shared run. */
export const SECOND_FILE = `${LOCK_FILE}.2`;

const minutesEnv = (name, fallback) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const WAIT_MINUTES = minutesEnv('E2E_LOCK_WAIT_MINUTES', 40);
export const STALE_MINUTES = minutesEnv('E2E_LOCK_STALE_MINUTES', 45);
const HALF_WRITTEN_MS = 10_000;
/** A low-priority waiter counts as normal after this long, so it is never starved. */
export const LOW_AGES_MINUTES = 15;
/**
 * Browser runs at once: 2, so two functional runs may share the machine (gatespeed measured
 * two battle+hud+hud4 runs side by side three times: 6 of 6 green, 40 s each against 34 s
 * alone), or 1 (E2E_LOCK_SLOTS=1) for one run at a time.
 */
export const SLOTS = Number(process.env.E2E_LOCK_SLOTS) === 1 ? 1 : 2;
/** Specs that measure time or frames: a run that includes one needs the machine alone. */
const TIMING_SPEC = /perf|music|a11y|fps|frame|timing|soak/;

/**
 * Whether this run may share the machine with one other shared run: E2E_LOCK_SHARE=1|0, else
 * a Playwright run that names its spec files, none of them a timing spec. A whole suite, the
 * gate, and anything else needs the machine alone.
 * @param {{ env?: Record<string, string | undefined>; argv?: string[] }} [opts]
 */
export function sharedRun(opts = {}) {
  const env = opts.env ?? process.env;
  if (env.E2E_LOCK_SHARE === '1') return true;
  if (env.E2E_LOCK_SHARE === '0') return false;
  const words = (opts.argv ?? process.argv).join(' ').split(/\s+/);
  if (!words.some((w) => /playwright/.test(w)) || !words.includes('test')) return false;
  if (words.some((w) => /tests[\\/]perf/.test(w))) return false;
  const specs = words.filter((w) => /\.spec\.ts$/.test(w));
  return specs.length > 0 && !specs.some((w) => TIMING_SPEC.test(w));
}

/**
 * The holder written in `file`, or null when there is none or it cannot be read.
 * @param {string} file
 * @returns {Holder | null}
 */
export function readHolder(file = LOCK_FILE) {
  try {
    const h = JSON.parse(readFileSync(file, 'utf8'));
    return h && typeof h.pid === 'number' && typeof h.since === 'number' ? h : null;
  } catch {
    return null;
  }
}

/**
 * True when a process with this pid exists (ours to signal or not).
 * @param {number} pid
 */
export function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return /** @type {NodeJS.ErrnoException} */ (err).code !== 'ESRCH';
  }
}

/** Pids whose lock counts as this process's own: itself and the parent that queued for it. */
function ownPids(pid) {
  const owner = Number(process.env.E2E_LOCK_OWNER);
  return Number.isInteger(owner) && owner > 0 ? [pid, owner] : [pid];
}

/**
 * Why the lock in `file` may be taken over, or null when its holder is live and in time.
 * @param {string} file
 * @param {{ now?: number; staleMs?: number; isAlive?: (pid: number) => boolean }} [opts]
 * @returns {string | null}
 */
export function staleReason(file = LOCK_FILE, opts = {}) {
  const now = opts.now ?? Date.now();
  const staleMs = opts.staleMs ?? STALE_MINUTES * 60_000;
  const isAlive = opts.isAlive ?? alive;
  const h = readHolder(file);
  if (!h) {
    let age = Number.POSITIVE_INFINITY;
    try {
      age = now - statSync(file).mtimeMs;
    } catch {
      return 'gone';
    }
    return age > HALF_WRITTEN_MS ? 'unreadable' : null;
  }
  if (!isAlive(h.pid)) return `holder pid ${h.pid} is dead`;
  if (now - h.since > staleMs)
    return `held for ${((now - h.since) / 60_000).toFixed(1)} min (over the ${(staleMs / 60_000).toFixed(0)} min stale limit)`;
  return null;
}

/**
 * Take the lock if it is free, ours already, or stale. Returns null when this process holds
 * it, else the live holder in the way.
 * @param {{ file?: string; pid?: number; checkout?: string; cmd?: string; now?: number;
 *   staleMs?: number; isAlive?: (pid: number) => boolean; shared?: boolean }} [opts]
 * @returns {Holder | null}
 */
export function tryTake(opts = {}) {
  const file = opts.file ?? LOCK_FILE;
  const pid = opts.pid ?? process.pid;
  const mine = ownPids(pid);
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const fd = openSync(file, 'wx');
      const holder = {
        pid,
        checkout: opts.checkout ?? `squallwright:${basename(process.cwd())}`,
        since: opts.now ?? Date.now(),
        cmd: opts.cmd ?? process.argv.slice(1).join(' ').slice(0, 200),
        ...(opts.shared ? { shared: true } : {}),
      };
      writeSync(fd, JSON.stringify(holder));
      closeSync(fd);
      return null;
    } catch (err) {
      if (/** @type {NodeJS.ErrnoException} */ (err).code !== 'EEXIST') throw err;
    }
    const h = readHolder(file);
    if (h && mine.includes(h.pid)) return null;
    const why = staleReason(file, opts);
    if (!why) {
      if (h) return h;
      continue; // Being written right now: look again.
    }
    if (why !== 'gone') console.log(`e2e-lock: taking over a stale lock (${why}).`);
    try {
      unlinkSync(file);
    } catch {
      // Another run cleared it first.
    }
  }
  return readHolder(file) ?? { pid: -1, checkout: '?', since: Date.now(), cmd: '?' };
}

// -------------------------------------------------------------------------------- queue ----

/** @typedef {'high' | 'normal' | 'low'} Priority */
/** @typedef {{ pid: number; checkout: string; since: number; cmd: string; priority: Priority; shared?: boolean }} Ticket */

/** The waiters' tickets live beside the lock file. */
export const queueDir = (file = LOCK_FILE) => `${file}.queue`;

const RANK = { high: 0, normal: 1, low: 2 };

/**
 * This run's priority: E2E_LOCK_PRIORITY, else high from a main checkout, low for perf runs.
 * @param {{ env?: Record<string, string | undefined>; cwd?: string; argv?: string[] }} [opts]
 * @returns {Priority}
 */
export function priorityOf(opts = {}) {
  const env = opts.env ?? process.env;
  const p = env.E2E_LOCK_PRIORITY;
  if (p === 'high' || p === 'normal' || p === 'low') return p;
  const argv = (opts.argv ?? process.argv).join(' ');
  if (/tests[\\/]perf/.test(argv)) return 'low';
  const cwd = (opts.cwd ?? process.cwd()).replaceAll('\\', '/');
  return cwd.includes('/.claude/worktrees/') ? 'normal' : 'high';
}

/**
 * Join the queue (or refresh this run's ticket).
 * @param {Ticket} t
 * @param {string} [file]
 */
export function enqueue(t, file = LOCK_FILE) {
  const dir = queueDir(file);
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/${t.pid}.json`, JSON.stringify(t));
  } catch {
    // No queue (a read-only temp dir): the run still waits, as an untracked waiter.
  }
}

/**
 * Leave the queue.
 * @param {number} pid
 * @param {string} [file]
 */
export function dequeue(pid, file = LOCK_FILE) {
  try {
    unlinkSync(`${queueDir(file)}/${pid}.json`);
  } catch {
    // Not queued.
  }
}

/**
 * The live waiters, first in line first. Tickets of dead processes are removed.
 * @param {{ file?: string; now?: number; isAlive?: (pid: number) => boolean }} [opts]
 * @returns {Ticket[]}
 */
export function readQueue(opts = {}) {
  const file = opts.file ?? LOCK_FILE;
  const isAlive = opts.isAlive ?? alive;
  const now = opts.now ?? Date.now();
  const dir = queueDir(file);
  /** @type {Ticket[]} */
  const out = [];
  let names = [];
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const n of names) {
    if (!n.endsWith('.json')) continue;
    let t = null;
    try {
      t = JSON.parse(readFileSync(`${dir}/${n}`, 'utf8'));
    } catch {
      continue; // Being written: seen on the next poll.
    }
    if (!t || typeof t.pid !== 'number' || typeof t.since !== 'number') continue;
    if (!isAlive(t.pid)) {
      dequeue(t.pid, file);
      continue;
    }
    out.push({ ...t, priority: RANK[t.priority] === undefined ? 'normal' : t.priority });
  }
  const rank = (t) =>
    t.priority === 'low' && now - t.since > LOW_AGES_MINUTES * 60_000
      ? RANK.normal
      : RANK[t.priority];
  return out.sort((a, b) => rank(a) - rank(b) || a.since - b.since || a.pid - b.pid);
}

/**
 * The live ticket ahead of `pid` in the queue, or null when `pid` is first in line.
 * @param {number} pid
 * @param {{ file?: string; now?: number; isAlive?: (pid: number) => boolean }} [opts]
 */
export function aheadOf(pid, opts = {}) {
  const q = readQueue(opts);
  const first = q[0];
  return first && first.pid !== pid && q.some((t) => t.pid === pid) ? first : null;
}

/**
 * Give the lock back, if this process holds it.
 * @param {string} [file]
 * @param {number} [pid]
 */
export function release(file = LOCK_FILE, pid = process.pid) {
  if (readHolder(file)?.pid !== pid) return;
  try {
    unlinkSync(file);
  } catch {
    // Already gone.
  }
}

/**
 * Give back whichever slot this process holds. A shared run leaving the first slot while
 * another still runs in the second moves that run into the first, so the lock file never looks
 * free to an older copy of this script (which knows nothing of the second slot) while a
 * browser run is still going.
 * @param {number} [pid]
 * @param {string} [file]
 * @param {(pid: number) => boolean} [isAlive]
 */
export function releaseAll(pid = process.pid, file = LOCK_FILE, isAlive = alive) {
  const second = `${file}.2`;
  if (readHolder(file)?.pid === pid) {
    const h2 = readHolder(second);
    if (h2 && h2.pid !== pid && !staleReason(second, { isAlive })) {
      writeFileSync(file, JSON.stringify(h2));
      try {
        unlinkSync(second);
      } catch {
        // It just left too: the moved holder's pid is dead, and the next run takes over.
      }
      return;
    }
    release(file, pid);
  }
  release(second, pid);
}

const mins = (ms) => `${(ms / 60_000).toFixed(1)} min`;
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** How often a waiter looks again (shorter than the old 2 s, to win a free lock from untracked waiters). */
const POLL_MS = 1000;

function waitingLine(h, waited, priority = 'normal') {
  const n = readQueue().length;
  return (
    `e2e-lock: waiting for a turn at the browser (${priority} priority, ${n} in the queue); ` +
    `pid ${h.pid} (${h.checkout}: ${h.cmd}) for ${mins(Date.now() - h.since)}. ` +
    `Waited ${mins(waited)} of at most ${WAIT_MINUTES} min.`
  );
}

function timeoutError(h, waited) {
  return new Error(
    `e2e-lock: waited ${mins(waited)} for a turn at the browser; pid ${h.pid} (${h.checkout}) ` +
      `still holds ${LOCK_FILE}. Wait for it, or stop that run if it is yours. Never run beside ` +
      'it: both results would be worthless.',
  );
}

let releaseOnExit = false;
function holdUntilExit() {
  if (releaseOnExit) return;
  releaseOnExit = true;
  process.on('exit', () => releaseAll());
}

/**
 * One poll of the queue: null when this process now holds the lock, else what it waits for
 * (the holder, or the ticket ahead of it).
 * @param {Ticket} ticket
 * @returns {Holder | null}
 */
function poll(ticket) {
  const mine = ownPids(ticket.pid);
  const own = (file) => {
    const h = readHolder(file);
    return !!h && mine.includes(h.pid);
  };
  // An exclusive run that holds the first slot still waits for a shared run in the second.
  const drained = () => {
    if (ticket.shared && SLOTS >= 2) return null; // Any other run waits, whatever its own SLOTS.
    const h2 = readHolder(SECOND_FILE);
    return h2 && !staleReason(SECOND_FILE) ? h2 : null;
  };
  if (own(SECOND_FILE)) return null;
  if (own(LOCK_FILE)) return drained();
  const h = readHolder();
  const ahead = aheadOf(ticket.pid);
  if (ahead) {
    enqueue(ticket); // A cleared queue folder (tmp cleanup) must not lose our place.
    return h && !staleReason() ? h : { ...ahead, cmd: `next in line: ${ahead.cmd}` };
  }
  const held = tryTake({ shared: ticket.shared && SLOTS >= 2 });
  if (!held) return drained();
  // The first slot is busy: a shared run may join a shared holder in the second.
  if (SLOTS >= 2 && ticket.shared && held.shared === true) {
    const h2 = tryTake({ file: SECOND_FILE, shared: true });
    if (!h2) return null;
  }
  return held;
}

function joinQueue() {
  /** @type {Ticket} */
  const ticket = {
    pid: process.pid,
    checkout: `squallwright:${basename(process.cwd())}`,
    since: Date.now(),
    cmd: process.argv.slice(1).join(' ').slice(0, 200),
    priority: priorityOf(),
    shared: sharedRun(),
  };
  enqueue(ticket);
  process.on('exit', () => dequeue(ticket.pid));
  return ticket;
}

/**
 * Wait (blocking) for this process's turn, then hold the lock until the process exits. For
 * `playwright.config.ts`, which Playwright loads synchronously.
 */
export function takeTurnSync() {
  if (process.env.E2E_NO_LOCK) return;
  const t0 = Date.now();
  const ticket = joinQueue();
  let said = 0;
  for (;;) {
    const h = poll(ticket);
    if (!h) break;
    const waited = Date.now() - t0;
    if (waited > WAIT_MINUTES * 60_000) {
      dequeue(ticket.pid);
      throw timeoutError(h, waited);
    }
    if (said === 0 || Date.now() - said >= 30_000) {
      said = Date.now();
      console.log(waitingLine(h, waited, ticket.priority));
    }
    sleepSync(POLL_MS);
  }
  dequeue(ticket.pid);
  if (said) console.log(`e2e-lock: our turn, after ${mins(Date.now() - t0)}.`);
  holdUntilExit();
}

/** The same, without blocking the event loop (the gate and `run`). */
export async function takeTurn() {
  if (process.env.E2E_NO_LOCK) return;
  const t0 = Date.now();
  const ticket = joinQueue();
  let said = 0;
  for (;;) {
    const h = poll(ticket);
    if (!h) break;
    const waited = Date.now() - t0;
    if (waited > WAIT_MINUTES * 60_000) {
      dequeue(ticket.pid);
      throw timeoutError(h, waited);
    }
    if (said === 0 || Date.now() - said >= 30_000) {
      said = Date.now();
      console.log(waitingLine(h, waited, ticket.priority));
    }
    await sleep(POLL_MS);
  }
  dequeue(ticket.pid);
  if (said) console.log(`e2e-lock: our turn, after ${mins(Date.now() - t0)}.`);
  holdUntilExit();
}

/**
 * Run `cmd` inside a turn: its environment carries `E2E_LOCK_OWNER`, so a Playwright config
 * it loads counts this lock as its own. Resolves with the command's exit code.
 * @param {string} cmd
 * @param {string[]} args
 * @param {Record<string, string>} [env]
 */
export async function runLocked(cmd, args, env = {}) {
  await takeTurn();
  return new Promise((done) => {
    const child = spawn(cmd, args, {
      stdio: 'inherit',
      env: { ...process.env, ...env, E2E_LOCK_OWNER: String(process.pid) },
    });
    const forward = (sig) => () => child.kill(sig);
    const onInt = forward('SIGINT');
    const onTerm = forward('SIGTERM');
    process.on('SIGINT', onInt);
    process.on('SIGTERM', onTerm);
    child.on('close', (code) => {
      process.off('SIGINT', onInt);
      process.off('SIGTERM', onTerm);
      releaseAll();
      done(code ?? 1);
    });
  });
}

// ---------------------------------------------------------------------------------- CLI ----

/**
 * Browser runs on this machine that wait without a ticket (best effort, from `ps`): lock
 * runners, gates and Playwright mains that are neither the holder, nor under it, nor queued.
 */
function untrackedRuns(holder, queue) {
  let rows = [];
  try {
    rows = execFileSync('ps', ['-axo', 'pid=,ppid=,etime=,command='], { encoding: 'utf8' })
      .split('\n')
      .map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/))
      .filter((m) => m !== null)
      .map((m) => ({ pid: Number(m[1]), ppid: Number(m[2]), etime: m[3], cmd: m[4] }));
  } catch {
    return [];
  }
  const parent = new Map(rows.map((r) => [r.pid, r.ppid]));
  const queued = new Set(queue.map((t) => t.pid));
  const under = (pid, set) => {
    for (let p = pid, n = 0; p > 1 && n < 64; p = parent.get(p) ?? 0, n++)
      if (set.has(p)) return true;
    return false;
  };
  const runs = rows.filter(
    (r) =>
      r.pid !== process.pid &&
      /^\S*node\b/.test(r.cmd) &&
      /e2e-lock\.mjs run|scripts\/gate\.mjs|@playwright\/test\/cli\.js test/.test(r.cmd),
  );
  const runPids = new Set(runs.map((r) => r.pid));
  const holderSet = new Set([holder]);
  const ancestorsOfHolder = new Set();
  for (let p = holder, n = 0; p > 1 && n < 64; p = parent.get(p) ?? 0, n++)
    ancestorsOfHolder.add(p);
  const waiting = runs
    .filter(
      (r) => !under(r.pid, holderSet) && !ancestorsOfHolder.has(r.pid) && !under(r.pid, queued),
    )
    .filter((r) => !under(parent.get(r.pid) ?? 0, runPids)); // the outermost run only
  const cwd = new Map();
  if (waiting.length > 0) {
    try {
      const out = execFileSync(
        'lsof',
        ['-a', '-d', 'cwd', '-Fpn', '-p', waiting.map((r) => r.pid).join(',')],
        { encoding: 'utf8' },
      );
      let pid = 0;
      for (const l of out.split('\n')) {
        if (l.startsWith('p')) pid = Number(l.slice(1));
        else if (l.startsWith('n')) cwd.set(pid, l.slice(1));
      }
    } catch {
      // No lsof: the checkout shows as '?'.
    }
  }
  return waiting.map((r) => ({
    ...r,
    checkout: cwd.has(r.pid) ? basename(cwd.get(r.pid)) : '?',
    cmd: r.cmd.slice(0, 120),
  }));
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [verb, ...rest] = process.argv.slice(2);
  if (verb === 'status') {
    const h = readHolder();
    if (!h) console.log(`e2e-lock: free (${LOCK_FILE})`);
    else {
      const why = staleReason();
      console.log(
        `e2e-lock: held by pid ${h.pid} (${h.checkout}: ${h.cmd}) for ${mins(Date.now() - h.since)}` +
          (why ? `; stale: ${why}` : ''),
      );
    }
    const h2 = SLOTS >= 2 ? readHolder(SECOND_FILE) : null;
    if (h2 && !staleReason(SECOND_FILE))
      console.log(
        `e2e-lock: second slot (shared runs) held by pid ${h2.pid} (${h2.checkout}: ${h2.cmd}) ` +
          `for ${mins(Date.now() - h2.since)}`,
      );
    const q = readQueue();
    if (q.length === 0) console.log('e2e-lock: nobody in the queue');
    else console.log(`e2e-lock: ${q.length} in the queue, next first:`);
    q.forEach((t, i) => {
      console.log(
        `  ${i + 1}. ${t.checkout}  ${t.priority}${t.shared ? ' shared' : ''}  waiting ${mins(Date.now() - t.since)}  ` +
          `pid ${t.pid}: ${t.cmd}`,
      );
    });
    const others = untrackedRuns(h?.pid ?? -1, q);
    if (others.length > 0) {
      console.log('e2e-lock: also waiting, without a ticket (older copies of this script):');
      for (const o of others)
        console.log(`  - ${o.checkout}  running ${o.etime}  pid ${o.pid}: ${o.cmd}`);
    }
  } else if (verb === 'run') {
    const argv = rest[0] === '--' ? rest.slice(1) : rest;
    if (argv.length === 0) {
      console.error('usage: node scripts/e2e-lock.mjs run -- <command> [args…]');
      process.exit(2);
    }
    runLocked(argv[0], argv.slice(1)).then(
      (code) => process.exit(code),
      (err) => {
        console.error(err instanceof Error ? err.message : err);
        process.exit(1);
      },
    );
  } else {
    console.error('usage: node scripts/e2e-lock.mjs status | run -- <command> [args…]');
    process.exit(2);
  }
}

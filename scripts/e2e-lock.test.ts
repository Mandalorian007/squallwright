import { existsSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  aheadOf,
  dequeue,
  enqueue,
  LOW_AGES_MINUTES,
  priorityOf,
  queueDir,
  readHolder,
  readQueue,
  release,
  releaseAll,
  sharedRun,
  staleReason,
  tryTake,
} from './e2e-lock.mjs';

let dir = '';
let file = '';

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sw-lock-'));
  file = join(dir, 'e2e.lock');
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const live = () => true;
const dead = () => false;

describe('e2e lock', () => {
  it('takes a free lock and writes who holds it', () => {
    expect(tryTake({ file, pid: 111, checkout: 'a', cmd: 'test', isAlive: live })).toBeNull();
    const h = readHolder(file);
    expect(h).toMatchObject({ pid: 111, checkout: 'a', cmd: 'test' });
  });

  it('is re-entrant for the same pid', () => {
    tryTake({ file, pid: 111, isAlive: live });
    expect(tryTake({ file, pid: 111, isAlive: live })).toBeNull();
  });

  it('makes a second live run wait (returns the holder)', () => {
    tryTake({ file, pid: 111, checkout: 'a', isAlive: live });
    const h = tryTake({ file, pid: 222, isAlive: live });
    expect(h?.pid).toBe(111);
    expect(readHolder(file)?.pid).toBe(111);
  });

  it('takes over a lock whose holder is dead', () => {
    tryTake({ file, pid: 111, isAlive: live });
    expect(tryTake({ file, pid: 222, isAlive: dead })).toBeNull();
    expect(readHolder(file)?.pid).toBe(222);
  });

  it('takes over a lock held past the stale limit', () => {
    const now = Date.now();
    tryTake({ file, pid: 111, now: now - 60 * 60_000, isAlive: live });
    expect(staleReason(file, { now, staleMs: 45 * 60_000, isAlive: live })).toMatch(/stale/);
    expect(tryTake({ file, pid: 222, now, staleMs: 45 * 60_000, isAlive: live })).toBeNull();
    expect(readHolder(file)?.pid).toBe(222);
  });

  it('waits on an unreadable lock only while it may still be being written', () => {
    writeFileSync(file, '{"pid":');
    expect(staleReason(file, { isAlive: live })).toBeNull();
    const old = (Date.now() - 60_000) / 1000;
    utimesSync(file, old, old);
    expect(staleReason(file, { isAlive: live })).toBe('unreadable');
    expect(tryTake({ file, pid: 333, isAlive: live })).toBeNull();
  });

  it('releases only its own lock', () => {
    tryTake({ file, pid: 111, isAlive: live });
    release(file, 222);
    expect(existsSync(file)).toBe(true);
    release(file, 111);
    expect(existsSync(file)).toBe(false);
  });

  it('counts the queuing parent (E2E_LOCK_OWNER) as its own', () => {
    tryTake({ file, pid: 111, isAlive: live });
    const before = process.env.E2E_LOCK_OWNER;
    process.env.E2E_LOCK_OWNER = '111';
    try {
      expect(tryTake({ file, pid: 999, isAlive: live })).toBeNull();
      expect(JSON.parse(readFileSync(file, 'utf8')).pid).toBe(111);
    } finally {
      if (before === undefined) delete process.env.E2E_LOCK_OWNER;
      else process.env.E2E_LOCK_OWNER = before;
    }
  });
});

describe('e2e lock queue', () => {
  const ticket = (pid: number, priority: 'high' | 'normal' | 'low', since: number) => ({
    pid,
    checkout: `c${pid}`,
    cmd: 'test',
    since,
    priority,
  });

  it('orders waiters by priority, then by when they joined', () => {
    enqueue(ticket(1, 'normal', 100), file);
    enqueue(ticket(2, 'low', 50), file);
    enqueue(ticket(3, 'high', 300), file);
    enqueue(ticket(4, 'normal', 200), file);
    const q = readQueue({ file, now: 400, isAlive: live });
    expect(q.map((t) => t.pid)).toEqual([3, 1, 4, 2]);
    expect(aheadOf(3, { file, now: 400, isAlive: live })).toBeNull();
    expect(aheadOf(1, { file, now: 400, isAlive: live })?.pid).toBe(3);
  });

  it('drops the tickets of dead waiters', () => {
    enqueue(ticket(1, 'high', 100), file);
    enqueue(ticket(2, 'normal', 200), file);
    expect(aheadOf(2, { file, isAlive: (pid) => pid !== 1 })).toBeNull();
    expect(existsSync(join(queueDir(file), '1.json'))).toBe(false);
  });

  it('a low waiter counts as normal once it has waited long enough', () => {
    enqueue(ticket(1, 'low', 0), file);
    enqueue(ticket(2, 'normal', 1000), file);
    const soon = readQueue({ file, now: 2000, isAlive: live }).map((t) => t.pid);
    expect(soon).toEqual([2, 1]);
    const later = LOW_AGES_MINUTES * 60_000 + 1;
    expect(readQueue({ file, now: later, isAlive: live }).map((t) => t.pid)).toEqual([1, 2]);
  });

  it('a waiter without a ticket (an older copy) is never blocked by the queue', () => {
    enqueue(ticket(1, 'high', 100), file);
    // The old format knows nothing of tickets: it takes a free lock when its poll wins.
    expect(tryTake({ file, pid: 9, isAlive: live })).toBeNull();
    // And a ticket holder that is not queued is not "behind" anyone.
    expect(aheadOf(9, { file, isAlive: live })).toBeNull();
    dequeue(1, file);
    expect(readQueue({ file, isAlive: live })).toEqual([]);
  });

  it('reads a ticket with an unknown priority as normal', () => {
    enqueue({ ...ticket(1, 'normal', 1), priority: 'urgent' as 'high' }, file);
    expect(readQueue({ file, isAlive: live })[0]?.priority).toBe('normal');
  });

  it('picks the priority from the env, the checkout and the command', () => {
    const wt = '/r/squallwright/.claude/worktrees/lane';
    expect(
      priorityOf({ env: { E2E_LOCK_PRIORITY: 'low' }, cwd: '/r/squallwright', argv: [] }),
    ).toBe('low');
    expect(priorityOf({ env: {}, cwd: '/r/squallwright', argv: ['gate.mjs'] })).toBe('high');
    expect(priorityOf({ env: {}, cwd: wt, argv: ['gate.mjs'] })).toBe('normal');
    expect(
      priorityOf({ env: {}, cwd: wt, argv: ['cli.js', '-c', 'tests/perf/playwright.config.ts'] }),
    ).toBe('low');
  });
});

describe('e2e lock sharing', () => {
  it('shares only named functional spec runs', () => {
    const env = {};
    const pw = ['node', 'node_modules/@playwright/test/cli.js', 'test'];
    expect(sharedRun({ env, argv: [...pw, 'tests/e2e/battle.spec.ts', 'hud.spec.ts'] })).toBe(true);
    expect(sharedRun({ env, argv: [...pw] })).toBe(false); // the whole suite
    expect(sharedRun({ env, argv: [...pw, 'tests/e2e/music.spec.ts'] })).toBe(false);
    expect(sharedRun({ env, argv: [...pw, 'battle.spec.ts', 'a11y.spec.ts'] })).toBe(false);
    expect(
      sharedRun({ env, argv: [...pw, '-c', 'tests/perf/playwright.config.ts', 'x.spec.ts'] }),
    ).toBe(false);
    expect(sharedRun({ env, argv: ['node', 'scripts/gate.mjs'] })).toBe(false);
    const run = ['node', 'scripts/e2e-lock.mjs', 'run', '--', 'pnpm', 'exec', 'playwright', 'test'];
    expect(sharedRun({ env, argv: [...run, 'tests/e2e/hud4.spec.ts'] })).toBe(true);
    expect(sharedRun({ env: { E2E_LOCK_SHARE: '0' }, argv: [...run, 'hud4.spec.ts'] })).toBe(false);
    expect(sharedRun({ env: { E2E_LOCK_SHARE: '1' }, argv: ['node', 'x'] })).toBe(true);
  });

  it('a shared run leaving the first slot moves the run in the second slot into it', () => {
    tryTake({ file, pid: 111, isAlive: live, shared: true });
    tryTake({ file: `${file}.2`, pid: 222, isAlive: live, shared: true });
    releaseAll(111, file, live);
    expect(readHolder(file)?.pid).toBe(222);
    expect(existsSync(`${file}.2`)).toBe(false);
    releaseAll(222, file, live);
    expect(existsSync(file)).toBe(false);
  });

  it('records a shared holder, which an old-format reader still reads', () => {
    expect(tryTake({ file, pid: 111, isAlive: live, shared: true })).toBeNull();
    const h = readHolder(file);
    expect(h).toMatchObject({ pid: 111, shared: true });
    expect(JSON.parse(readFileSync(file, 'utf8')).since).toBeTypeOf('number');
  });
});

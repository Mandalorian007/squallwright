/**
 * An in-memory `StormwatchClient` for the Discord UI's tests and its dev screenshots. Never
 * imported by the game: nothing ships it (the build only reaches it through tests and the e2e
 * spec's dev-server import).
 */
import type { BootResult, Grant, StormwatchClient } from './client';

export interface FakeClient extends StormwatchClient {
  /** Calls made, in order: 'boot', 'signIn', 'unlink', 'pending'. */
  readonly calls: string[];
  /** Pretend a sign-in finished (or the link ended): what `name()` returns. */
  setName(name: string | null): void;
  /** What the next `boot()` says. */
  bootResult: BootResult;
  /** What `pending()` returns. */
  waiting: Grant[];
  /** What `unlink()` resolves to (false: hub unreachable). */
  unlinkOk: boolean;
  /** `signIn()` rejects (popup blocked, hub down). */
  signInFails: boolean;
  /** Push grants to every `onGrants` listener, as the hub would after a battle. */
  grant(grants: Grant[]): void;
}

export function fakeClient(opts: { enabled?: boolean; name?: string | null } = {}): FakeClient {
  let who = opts.name ?? null;
  const listeners = new Set<(g: Grant[]) => void>();
  const calls: string[] = [];
  const c: FakeClient = {
    enabled: opts.enabled ?? true,
    calls,
    bootResult: { kind: 'none' },
    waiting: [],
    unlinkOk: true,
    signInFails: false,
    setName(n) {
      who = n;
    },
    emit() {},
    async boot() {
      calls.push('boot');
      if (c.bootResult.kind === 'linked') who = c.bootResult.name;
      if (c.bootResult.kind === 'ended') who = null;
      return c.bootResult;
    },
    async signIn() {
      calls.push('signIn');
      if (c.signInFails) throw new Error('sign-in failed');
    },
    async unlink() {
      calls.push('unlink');
      if (c.unlinkOk) who = null;
      return c.unlinkOk;
    },
    name: () => who,
    async pending() {
      calls.push('pending');
      return c.waiting;
    },
    onGrants(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    grant(grants) {
      for (const fn of [...listeners]) fn(grants);
    },
  };
  return c;
}

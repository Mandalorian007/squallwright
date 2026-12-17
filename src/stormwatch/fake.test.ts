import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import type { Grant } from './client';
import { createFakeClient, fakeRewards, OILSKIN, readFakeState } from './fake';

function env(search = '', storage = new MemoryStorage()) {
  let href = `http://localhost:5478/${search}`;
  const navigated: string[] = [];
  return {
    storage,
    navigated,
    env: {
      storage,
      delayMs: 0,
      href: () => href,
      replaceUrl: (u: string) => {
        href = u;
      },
      navigate: (u: string) => {
        navigated.push(u);
        href = u;
      },
    },
  };
}

const ids = (gs: Grant[]) => gs.map((g) => g.id);
const tick = () => new Promise((r) => setTimeout(r, 5));

describe('fake rewards (the manifest, mirrored)', () => {
  it('gives battle XP from 45 seconds, and region rewards on the region boss', () => {
    expect(ids(fakeRewards('squallwright.battle_ended', { won: false, play_seconds: 44 }))).toEqual(
      [],
    );
    expect(ids(fakeRewards('squallwright.battle_ended', { won: false, play_seconds: 45 }))).toEqual(
      ['battle_xp'],
    );
    const boss = fakeRewards('squallwright.battle_ended', {
      won: true,
      play_seconds: 10,
      region: 'reedwater',
      boss: 'dredger',
      houses_lost: 0,
    });
    expect(ids(boss)).toEqual(['first_win', 'reedwater', OILSKIN.id, 'every_lamp']);
    const final = fakeRewards('squallwright.battle_ended', {
      won: true,
      boss: 'maelstrom',
      region: 'drowned-bay',
    });
    expect(ids(final)).not.toContain(OILSKIN.id);
    expect(ids(fakeRewards('squallwright.run_ended', { won: true, battles_won: 12 }))).toEqual([
      'run_xp',
      'engine',
      'off.squallwright.almanac',
    ]);
  });
});

describe('fake client', () => {
  it('records events, and holds rewards until linking claims them', async () => {
    const h = env('?sw=fake');
    const c = createFakeClient(h.env);
    expect(await c.boot()).toEqual({ kind: 'none' });
    const heard: Grant[][] = [];
    c.onGrants((g) => heard.push(g));
    c.emit('squallwright.battle_ended', {
      won: true,
      region: 'reedwater',
      boss: 'dredger',
      houses_lost: 1,
    });
    await tick();
    expect(readFakeState(h.storage)?.events).toHaveLength(1);
    expect(ids(heard[0])).toContain(OILSKIN.id);
    expect(ids(await c.pending())).toContain(OILSKIN.id);
    await c.signIn();
    expect(h.navigated[0]).toContain('#sw_session=fake-session');
    // The page reloads: a new client reads the hash.
    const again = createFakeClient(h.env);
    const r = await again.boot();
    expect(r.kind).toBe('linked');
    if (r.kind === 'linked') expect(ids(r.claimed)).toContain(OILSKIN.id);
    expect(again.name()).toBe('Stormchaser');
    expect(await again.pending()).toEqual([]);
  });

  it('honours its flags', async () => {
    expect(createFakeClient(env('?sw=fake&sw_linked=1&sw_name=Gale').env).name()).toBe('Gale');
    expect(await createFakeClient(env('?sw=fake&sw_pending=1').env).pending()).toEqual([OILSKIN]);
    expect(await createFakeClient(env('?sw=fake&sw_linked=1&sw_ended=1').env).boot()).toEqual({
      kind: 'ended',
    });
    const fail = env('?sw=fake&sw_fail=access_denied');
    await createFakeClient(fail.env).signIn();
    expect(await createFakeClient(fail.env).boot()).toEqual({
      kind: 'error',
      code: 'access_denied',
    });
    expect(await createFakeClient(env('?sw=fake&sw_linked=1&sw_unlink_fail=1').env).unlink()).toBe(
      false,
    );
    const ok = createFakeClient(env('?sw=fake&sw_linked=1').env);
    expect(await ok.unlink()).toBe(true);
    expect(ok.name()).toBeNull();
  });
});

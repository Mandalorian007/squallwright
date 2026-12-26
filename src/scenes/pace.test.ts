/**
 * pace7 (feel7 E1, E2): the Drowned turn's timing budget. The queue plays one walk-together beat
 * for the Drowned's moves and one for their surfacing, attacks stay one beat each, and the turn's
 * playback rate (pace × speed, or the hold's) is what the battle scene steps the queue by.
 */
import { describe, expect, it } from 'vitest';
import { ATTACK_BEAT, HOUSE_BEAT } from '../fx/durations';
import { RIBBON_HOLD } from '../render/playback';
import type { GameEvent } from '../rules/types';
import { STRIP_STEP_S } from '../ui/hud';
import { DROWNED_PACE, drownedPace, HOLD_PACE } from './battle';
import { groupEvents, together } from './event-queue';

const walk = (unit: string, x: number): GameEvent =>
  ({
    type: 'enemyMove',
    unit,
    path: [
      { x, y: 0 },
      { x, y: 1 },
    ],
  }) as GameEvent;
const intent = (unit: string): GameEvent =>
  ({ type: 'intent', unit, intent: { kind: 'melee', dx: 1, dy: 0, damage: 1 } }) as GameEvent;
const rise = (unit: string, x: number): GameEvent =>
  ({ type: 'surface', unit, def: 'beetle', at: { x, y: 0 } }) as GameEvent;
const attack = (unit: string): GameEvent =>
  ({
    type: 'attack',
    unit,
    intent: { kind: 'melee', dx: 1, dy: 0, damage: 1 },
    tiles: [],
  }) as GameEvent;

describe('the Drowned turn plays together where it reads as one moment', () => {
  it('walks of different Drowned share one beat; one Drowned’s two walks do not', () => {
    const g = groupEvents([
      walk('d1', 0),
      intent('d1'),
      walk('d2', 1),
      intent('d2'),
      walk('d3', 2),
      walk('d3', 3),
    ]);
    expect(g.map((x) => x.map((e) => e.type))).toEqual([
      ['enemyMove', 'intent', 'enemyMove', 'intent', 'enemyMove'],
      ['enemyMove'],
    ]);
  });

  it('every surfacing rises at once', () => {
    const g = groupEvents([rise('d4', 0), rise('d5', 2), rise('d6', 4)]);
    expect(g).toHaveLength(1);
  });

  it('attacks stay one beat each, so every blow can be watched', () => {
    const g = groupEvents([attack('d1'), attack('d2'), attack('d3')]);
    expect(g).toHaveLength(3);
    expect(together([[attack('d1')], [walk('d2', 1)], [walk('d3', 2)]])).toHaveLength(2);
  });
});

describe('the Drowned turn budget (≤ 2.5 s typical at 1×)', () => {
  it('a typical turn fits: storm, ribbon, three house hits, a heads-up and one walk beat', () => {
    // The beats of a Reedwater battle-1 turn with three hits (pace7 measured 1.70 s in browser).
    // beat9 (owner feedback, critic8 P1): 1.8 → 2.1 s. Readability over speed: each house hit is
    // a beat of its own (HOUSE_BEAT 0.42 → 0.62 queue s, ~0.41 s on screen).
    // onboard13 (audit #15: "who hit what?"): every attack is now a full ATTACK_BEAT (0.8 queue
    // s, ~0.53 s on screen: wind-up, blow, a held result), and a house hit plays inside it. The
    // typical turn goes 2.1 → 2.5 s on purpose; held down it is still ~1 s.
    expect(ATTACK_BEAT).toBeGreaterThanOrEqual(HOUSE_BEAT);
    const queue = 0.4 + RIBBON_HOLD + 3 * ATTACK_BEAT + STRIP_STEP_S.telegraph! + 0.24;
    expect(queue / drownedPace(1, false)).toBeLessThanOrEqual(2.5);
    // Held down, the same turn still flies by.
    expect(queue / drownedPace(1, true)).toBeLessThanOrEqual(1.0);
  });

  it('the ribbon holds 0.45 s; the strip\u2019s own words cost at most one crossfade', () => {
    expect(RIBBON_HOLD).toBe(0.45);
    for (const s of Object.values(STRIP_STEP_S)) expect(s).toBeLessThanOrEqual(0.12);
    expect(STRIP_STEP_S.weather).toBe(0);
    expect(STRIP_STEP_S.drowned).toBe(0);
  });

  it('the speed setting and the hold both speed the turn up; the hold never slows it', () => {
    expect(drownedPace(1, false)).toBe(DROWNED_PACE);
    expect(drownedPace(2, false)).toBe(DROWNED_PACE * 2);
    expect(drownedPace(1, true)).toBe(DROWNED_PACE * HOLD_PACE);
    expect(drownedPace(2, true)).toBeGreaterThanOrEqual(drownedPace(2, false));
  });
});

import { describe, expect, it } from 'vitest';
import { beats } from '../fx/beats';
import { HOUSE_BEAT } from '../fx/durations';
import type { GameEvent, GameState } from '../rules/types';
import { BoardModel, newTileView, newUnitView } from './model';
import { ATTACK_LEAD, DEATH, lungeAt, Playback } from './playback';

/** A 4×4 board, a beetle at (1,1), a house at (3,3); the unit at (3,1) is on the east edge. */
function board() {
  const m = new BoardModel();
  m.w = 4;
  m.h = 4;
  for (let i = 0; i < 16; i++) m.tiles.push(newTileView());
  m.tiles[3 * 4 + 3]!.kind = 'house';
  const beetle = newUnitView('d1');
  beetle.def = 'beetle';
  beetle.x = 1;
  beetle.y = 1;
  m.units.push(beetle);
  m.byId.set(beetle.id, beetle);
  const pb = new Playback(m);
  return { m, pb, beetle };
}

const STATE = { battle: null } as unknown as GameState;
const at = { x: 1, y: 1 };
const kill = (mods: string[] = []): GameEvent =>
  ({
    type: 'damage',
    unit: 'd1',
    at,
    source: 'bolt',
    base: 1,
    amount: 1,
    hpBefore: 1,
    hpAfter: 0,
    mods,
  }) as GameEvent;
const death: GameEvent = { type: 'death', unit: 'd1', at, side: 'drowned', def: 'beetle' };

/** Run the board until it is idle (or `max` seconds), in 1/60 s frames. */
function run(pb: Playback, max = 3, each?: () => void): void {
  for (let t = 0; t < max && pb.busy; t += 1 / 60) {
    pb.impact.frame();
    pb.update(1 / 60);
    each?.();
  }
}

describe('death7: deaths that say how (feel7 C1)', () => {
  it('a sunk Drowned slumps, whirls and sinks before it goes', () => {
    const { pb, beetle } = board();
    pb.play([kill(), death], STATE);
    let minSquat = 1;
    let maxSpin = 0;
    let minLift = 0;
    run(pb, 3, () => {
      minSquat = Math.min(minSquat, beetle.squat);
      maxSpin = Math.max(maxSpin, beetle.spin);
      minLift = Math.min(minLift, beetle.lift);
    });
    expect(beetle.gone).toBe(true);
    expect(minSquat).toBeLessThan(0.7);
    expect(maxSpin).toBeGreaterThan(Math.PI);
    expect(minLift).toBeLessThan(-0.3);
  });

  it('a shattered Drowned is gone at once: no slump, no whirl', () => {
    const { pb, beetle } = board();
    pb.play([kill(['shatter']), death], STATE);
    let goneAt = -1;
    let t = 0;
    let maxSpin = 0;
    run(pb, 3, () => {
      t += 1 / 60;
      maxSpin = Math.max(maxSpin, beetle.spin);
      if (beetle.gone && goneAt < 0) goneAt = t;
    });
    expect(beetle.gone).toBe(true);
    expect(maxSpin).toBe(0);
    // The strike lands, its stop holds, then two frames: well before a sunk death would end.
    expect(goneAt).toBeLessThan(0.45);
  });

  it('a blown-off Drowned tumbles out past the edge and down to the sea', () => {
    const { pb, beetle } = board();
    beetle.x = 3;
    const ev: GameEvent[] = [
      // The shove was eastward, onto the 4-wide board's last column: off the edge next.
      {
        type: 'push',
        unit: 'd1',
        from: { x: 2, y: 1 },
        to: { x: 3, y: 1 },
        dir: 'E',
        cause: 'gust',
      },
      { type: 'fall', unit: 'd1', at: { x: 3, y: 1 } },
      // The rules then report its death: it must not bring the body back over the water.
      { type: 'death', unit: 'd1', at: { x: 3, y: 1 }, side: 'drowned', def: 'beetle' },
    ] as GameEvent[];
    const secs = pb.play(ev, STATE);
    expect(secs).toBeGreaterThanOrEqual(DEATH.blown);
    let maxX = 0;
    let maxLift = 0;
    let maxTumble = 0;
    run(pb, 3, () => {
      maxX = Math.max(maxX, beetle.x);
      maxLift = Math.max(maxLift, beetle.lift);
      maxTumble = Math.max(maxTumble, Math.abs(beetle.tumble));
    });
    expect(beetle.gone).toBe(true);
    expect(maxX).toBeGreaterThan(3.8);
    expect(maxLift).toBeGreaterThan(0.3);
    expect(maxTumble).toBeGreaterThan(Math.PI);
    expect(beetle.lift).toBeLessThan(-1.5);
    expect(beetle.pose).not.toBe('die');
  });
});

describe('death7: a shove off the edge, played beat by beat as the queue does', () => {
  it('flies the way it was pushed even when the push was the beat before; the win waits', () => {
    const { pb, beetle } = board();
    beetle.x = 2;
    const ev = [
      { type: 'cast', unit: 'w', ability: 'gust', target: { x: 2, y: 1 } },
      {
        type: 'push',
        unit: 'd1',
        from: { x: 2, y: 1 },
        to: { x: 3, y: 1 },
        dir: 'E',
        cause: 'gust',
      },
      { type: 'fall', unit: 'd1', at: { x: 3, y: 1 } },
      { type: 'death', unit: 'd1', at: { x: 3, y: 1 }, side: 'drowned', def: 'beetle' },
      { type: 'battleWon', reason: 'shoreCleared' },
    ] as GameEvent[];
    const groups = beats(ev);
    // The battle's end is a beat of its own: the result panel opens after the splash.
    expect(groups.at(-1)!.map((e) => e.type)).toEqual(['battleWon']);
    let maxX = 0;
    for (const g of groups) {
      const secs = pb.play(g, STATE);
      for (let t = 0; t < secs; t += 1 / 60) {
        pb.impact.frame();
        pb.update(1 / 60);
        maxX = Math.max(maxX, beetle.x);
      }
    }
    expect(maxX).toBeGreaterThan(3.8);
  });
});

describe('death7: enemy wind-up (feel7 C2)', () => {
  it('a melee attacker rears, lunges and the house jolts at contact, inside the beat', () => {
    const { m, pb, beetle } = board();
    beetle.x = 3;
    beetle.y = 2;
    const house = m.tile(3, 3)!;
    const ev: GameEvent[] = [
      {
        type: 'attack',
        unit: 'd1',
        intent: { kind: 'melee', dx: 0, dy: 1, damage: 1 },
        tiles: [{ x: 3, y: 3 }],
      },
      { type: 'houseHit', at: { x: 3, y: 3 }, cause: 'attack', glassBefore: 5, glassAfter: 4 },
    ] as GameEvent[];
    const secs = pb.play(ev, STATE);
    expect(beetle.pose).toBe('act');
    // The house beat plus its stop: the wind-up rides inside it (beat9: HOUSE_BEAT 0.62, 90 ms).
    expect(secs).toBeLessThanOrEqual(HOUSE_BEAT + 0.09 + 1e-6);
    let t = 0;
    let firstShake = -1;
    let reach = 0;
    run(pb, 2, () => {
      t += 1 / 60;
      if (house.shake > 0 && firstShake < 0) firstShake = t;
      reach = Math.max(reach, beetle.y - 2);
    });
    expect(firstShake).toBeGreaterThanOrEqual(ATTACK_LEAD - 1e-6);
    expect(reach).toBeGreaterThan(0.2);
    expect(beetle.y).toBe(2);
    expect(beetle.pose).toBe('idle');
  });

  it('the lunge rears back first, peaks at contact and returns', () => {
    const dur = ATTACK_LEAD + 0.14;
    expect(lungeAt(0.03, dur)).toBeLessThan(0);
    expect(lungeAt(ATTACK_LEAD, dur)).toBeGreaterThan(0.25);
    expect(lungeAt(dur, dur)).toBeCloseTo(0, 5);
  });
});

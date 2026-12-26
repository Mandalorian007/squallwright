import { describe, expect, it } from 'vitest';
import { CAST_LEAD } from '../audio/cues';
import type { AlmanacCard, GameEvent } from '../rules/types';
import { ATTACK_BEAT, fxDuration, groupDuration, HOUSE_BEAT, WINDUP } from './durations';

const card = (kind: AlmanacCard['kind']): AlmanacCard => ({
  kind,
  wide: false,
  axis: null,
  bands: [],
  dir: null,
  marks: [],
  hide: 0,
});

describe('fxDuration', () => {
  it('gives every visible beat a length and flow events none', () => {
    expect(fxDuration({ type: 'strike', at: { x: 1, y: 1 }, source: 'bolt', from: null })).toBe(
      0.3,
    );
    expect(fxDuration({ type: 'step', step: 'player', turn: 1 })).toBe(0);
    // pace7 (feel7 E1): Calm does nothing on the board, so it costs no time.
    expect(fxDuration({ type: 'weather', card: card('calm') })).toBe(0);
    expect(fxDuration({ type: 'weather', card: card('rain') })).toBeLessThanOrEqual(0.4);
    expect(fxDuration({ type: 'weather', card: card('squall') })).toBe(0.25);
  });

  it('gives every Drowned attack a readable beat (onboard13)', () => {
    const lob: GameEvent = {
      type: 'attack',
      unit: 'd1',
      intent: { kind: 'lob', x: 2, y: 2, damage: 1 },
      tiles: [],
    };
    const melee: GameEvent = {
      type: 'attack',
      unit: 'd1',
      intent: { kind: 'melee', dx: 1, dy: 0, damage: 1 },
      tiles: [],
    };
    expect(fxDuration(lob)).toBe(ATTACK_BEAT);
    expect(fxDuration(melee)).toBe(ATTACK_BEAT);
    expect(ATTACK_BEAT).toBeGreaterThan(HOUSE_BEAT);
  });

  it('takes the longest event of a group', () => {
    const g: GameEvent[] = [
      { type: 'chain', from: { x: 0, y: 0 }, to: { x: 1, y: 0 }, depth: 1, jump: false },
      { type: 'houseHit', at: { x: 1, y: 0 }, cause: 'bolt', glassBefore: 5, glassAfter: 4 },
    ];
    expect(groupDuration(g)).toBe(HOUSE_BEAT);
    expect(groupDuration([])).toBe(0);
  });
});

describe('wind-up (vfx7)', () => {
  it('matches the audio cast lead, so sound and sight land together', () => {
    expect(WINDUP).toEqual(CAST_LEAD);
  });
});

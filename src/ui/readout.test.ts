import { describe, expect, it } from 'vitest';
import type { GameEvent, GameState, Preview } from '../rules/types';
import { readPreview } from './readout';

const state = { version: 1, run: null, battle: null } as unknown as GameState;
const prev = (events: GameEvent[], housesHit = 0, kills = 0): Preview => ({
  state,
  events,
  summary: { housesHit, kills, wrightDamage: 0, wrightsDown: 0 },
});
const dmg = (unit: string, amount: number): GameEvent =>
  ({
    type: 'damage',
    unit,
    at: { x: 0, y: 0 },
    source: 'bolt',
    base: amount,
    amount,
    hpBefore: 3,
    hpAfter: 3 - amount,
    mods: [],
  }) as GameEvent;

describe('readPreview', () => {
  it('reads an action: kills, hurts, houses and wright harm', () => {
    const r = readPreview(
      prev(
        [
          dmg('B1', 2),
          {
            type: 'death',
            unit: 'B1',
            at: { x: 1, y: 1 },
            side: 'drowned',
            def: 'beetle',
          } as GameEvent,
          dmg('S1', 1),
          dmg('wren', 1),
        ],
        0,
        1,
      ),
      false,
    );
    expect(r.text).toBe('Kills 1 · Hurts 1 · houses safe · Wren takes 1');
    expect(r.lead).toBeNull();
    expect(r.warn).toBe(false);
  });

  it('warns on a forecast house hit', () => {
    const r = readPreview(
      prev(
        [
          {
            type: 'houseHit',
            at: { x: 1, y: 1 },
            cause: 'attack',
            glassBefore: 4,
            glassAfter: 3,
          } as GameEvent,
        ],
        1,
      ),
      true,
    );
    expect(r.text).toBe('If you end now: 1 house hit');
    expect(r.warn).toBe(true);
    expect(r.parts[0]?.tone).toBe('bad');
  });

  it('a safe forecast is calm', () => {
    const r = readPreview(prev([]), true);
    expect(r.text).toBe('If you end now: houses safe');
    expect(r.warn).toBe(false);
  });

  it('a losing forecast warns', () => {
    const r = readPreview(prev([{ type: 'battleLost', reason: 'glassEmpty' } as GameEvent]), true);
    expect(r.warn).toBe(true);
    expect(r.text).toMatch(/the battle is lost/);
  });
});

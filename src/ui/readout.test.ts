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

const hit = (): GameEvent =>
  ({
    type: 'houseHit',
    at: { x: 1, y: 1 },
    cause: 'attack',
    glassBefore: 4,
    glassAfter: 3,
  }) as GameEvent;

describe('readPreview', () => {
  it("says a braced unit won't move when a push reaches it", () => {
    const r = readPreview(
      prev([
        { type: 'pushResisted', unit: 'B1', at: { x: 2, y: 2 }, dir: 'E', reason: 'braced' },
      ] as GameEvent[]),
      false,
    );
    expect(r.parts.map((p) => p.text)).toContain("1 won't move");
  });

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
    expect(r.text).toBe('Kills 1 · hurts 1 · no house hit · Wren takes 1');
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

  describe('an action read against the end-turn forecast (critic P1-2)', () => {
    const kill = prev([], 0, 2);
    it('leads with the action and says what it does to the forecast', () => {
      const r = readPreview(kill, false, {
        what: 'bolt',
        before: prev([hit(), hit()], 2),
        after: prev([], 0),
      });
      expect(r.text).toBe('This bolt: kills 2 · no house hit · end turn: houses hit 2 → 0');
      expect(r.lead).toBe('This bolt:');
      expect(r.parts.at(-1)?.tone).toBe('good');
      // Never "houses safe" beside a forecast that says houses will be hit.
      expect(r.text).not.toMatch(/houses safe/);
    });
    it('says "still" when the action leaves the forecast as it was', () => {
      const r = readPreview(kill, false, {
        what: 'gust',
        before: prev([hit()], 1),
        after: prev([hit()], 1),
      });
      expect(r.text).toBe('This gust: kills 2 · no house hit · end turn: still 1 house hit');
      expect(r.parts.at(-1)?.tone).toBe('bad');
    });
    it('names a worse forecast and a lost battle', () => {
      const worse = readPreview(kill, false, {
        what: 'move',
        before: prev([], 0),
        after: prev([hit()], 1),
      });
      expect(worse.text).toMatch(/end turn: houses hit 0 → 1$/);
      const lost = readPreview(kill, false, {
        what: 'move',
        before: prev([], 0),
        after: prev([{ type: 'battleLost', reason: 'glassEmpty' } as GameEvent], 0),
      });
      expect(lost.text).toMatch(/end turn: the battle is lost$/);
    });
    it('leaves the forecast out when both are calm or one is missing', () => {
      expect(
        readPreview(kill, false, { what: 'bolt', before: prev([]), after: prev([]) }).text,
      ).toBe('This bolt: kills 2 · no house hit');
      expect(readPreview(kill, false, { what: 'bolt', before: prev([hit()], 1) }).text).toBe(
        'This bolt: kills 2 · no house hit',
      );
    });
  });
});

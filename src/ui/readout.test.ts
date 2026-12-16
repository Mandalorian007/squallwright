import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from '../rules';
import type { Action, AlmanacCard, GameEvent, GameState, Preview } from '../rules/types';
import { endTurnDelta, readPreview } from './readout';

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

describe('pushes that go nowhere (qa 13)', () => {
  it('a push into the board edge says nothing moves', () => {
    const r = readPreview(
      prev([{ type: 'pushEdge', unit: 'B1', at: { x: 0, y: 2 }, dir: 'W' }] as GameEvent[]),
      false,
      { what: 'gust' },
    );
    expect(r.text).toBe('This gust: nothing moves · no house hit');
  });

  it('a push into a rock says the Drowned bumps and takes 1, once', () => {
    const bump = {
      type: 'bump',
      unit: 'B1',
      at: { x: 2, y: 2 },
      dir: 'E',
      into: { kind: 'tile', tile: 'rock', at: { x: 3, y: 2 } },
    } as GameEvent;
    const r = readPreview(prev([bump, { ...dmg('B1', 1), source: 'bump' } as GameEvent]), false, {
      what: 'gust',
    });
    expect(r.text).toBe('This gust: 1 bumps, takes 1 · no house hit');
    expect(r.text).not.toMatch(/hurts/);
  });

  it('a Drowned that only bumped still counts as hurt in the end-turn forecast', () => {
    const r = readPreview(prev([{ ...dmg('B1', 1), source: 'bump' } as GameEvent]), true);
    expect(r.text).toBe('If you end now: houses safe · 1 Drowned hurt');
  });
});

describe('end-turn harm to the wrights in an action readout (qa 3)', () => {
  const down = (unit: string): GameEvent => ({ type: 'wrightDown', unit }) as GameEvent;

  it('names a wright the turn would hurt after the action, changed or not', () => {
    const parts = endTurnDelta(prev([]), prev([dmg('wren', 2)]));
    expect(parts).toEqual([{ text: 'end turn: Wren takes 2', tone: 'bad' }]);
    const same = endTurnDelta(prev([dmg('wren', 2)]), prev([dmg('wren', 2)]));
    expect(same.map((p) => p.text)).toEqual(['end turn: Wren takes 2']);
  });

  it('says down, and safe when the action gets a wright out of harm', () => {
    expect(endTurnDelta(prev([]), prev([down('osric')])).map((p) => p.text)).toEqual([
      'end turn: Osric down',
    ]);
    expect(endTurnDelta(prev([down('osric')]), prev([]))).toEqual([
      { text: 'end turn: Osric safe', tone: 'good' },
    ]);
  });

  it('follows the houses in one clause', () => {
    const r = readPreview(prev([]), false, {
      what: 'move',
      before: prev([hit(), hit()], 2),
      after: prev([hit(), dmg('hesper', 1)], 1),
    });
    expect(r.text).toBe('This move: no house hit · end turn: houses hit 2 → 1 · Hesper takes 1');
  });

  it('the forecast after an action leads "After this move:" (qa 15)', () => {
    const r = readPreview(prev([down('wren')]), true, { what: 'move' });
    expect(r.text).toBe('After this move: houses safe · Wren down');
  });
});

describe('the real rules on the-eye', () => {
  const content = loadContent();
  const rules = createRules(content);
  const calm: AlmanacCard = {
    kind: 'calm',
    wide: false,
    axis: null,
    bands: [],
    dir: null,
    marks: [],
    hide: 0,
  };
  /** The final at the player's first turn, with a calm card and Wren beside the ring. */
  const eye = (hp?: number): GameState => {
    const battle = rules.newBattle(setupForMap(content, 'the-eye', { seed: 'words3' }));
    const s = rules.applyAction({ version: 1, run: null, battle }, { type: 'confirmDeploy' }).state;
    const b = s.battle!;
    b.almanac.current = calm;
    const wren = b.units.find((u) => u.id === 'wren')!;
    wren.x = 1;
    wren.y = 3;
    if (hp) b.units.find((u) => u.def === 'maelstrom')!.hp = hp;
    return s;
  };
  const read = (s: GameState, a: Action, what: string) => {
    const before = rules.forecastTurn(s);
    const p = rules.previewAction(s, a);
    const after = rules.forecastTurn(p.state);
    const r = readPreview(p, false, { what, before, after });
    // Preview equals result: the turn the words promise is the turn the rules resolve.
    const done = rules.applyAction(rules.applyAction(s, a).state, { type: 'endTurn' });
    return { r, after, done };
  };

  it("a move into the Maelstrom's ring says who goes down (qa 3)", () => {
    const s = eye();
    const a: Action = { type: 'move', unit: 'wren', x: 2, y: 3 };
    expect(rules.legalActions(s)).toContainEqual(a);
    const { r, after, done } = read(s, a, 'move');
    expect(r.text).toBe('This move: no house hit · end turn: Wren down');
    expect(r.parts.at(-1)?.tone).toBe('bad');
    expect(readPreview(after, true, { what: 'move' }).text).toMatch(
      /^After this move: .*Wren down/,
    );
    expect(done.events.some((e) => e.type === 'wrightDown' && e.unit === 'wren')).toBe(true);
  });

  it('a move that stays clear of the ring adds nothing', () => {
    const s = eye();
    const { r } = read(s, { type: 'move', unit: 'wren', x: 0, y: 4 }, 'move');
    expect(r.text).toBe('This move: no house hit');
  });

  it('the bolt that breaks the Maelstrom says it wakes the Engine (qa 4)', () => {
    const s = eye(1);
    const a = rules
      .legalActions(s)
      .find((x) => x.type === 'ability' && x.unit === 'wren' && x.x === 3 && x.y === 3)!;
    const { r, done } = read(s, a, 'bolt');
    expect(r.text).toMatch(/^This bolt: breaks the Maelstrom · wakes the Engine · no house hit/);
    expect(r.text).not.toMatch(/hurts/);
    expect(done.state.battle?.units.some((u) => u.def === 'engine')).toBe(true);
  });
});

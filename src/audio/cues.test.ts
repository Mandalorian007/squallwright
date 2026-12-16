import { describe, expect, it } from 'vitest';
import type { AlmanacCard, GameEvent, GameState, Intent } from '../rules/types';
import { BANK } from './bank';
import { chainRate, glassRate, panFor, planCues, thunderDelay } from './cues';

const state = {
  version: 1,
  run: null,
  battle: {
    width: 8,
    glassMax: 7,
    units: [
      { id: 'hesper', x: 1, y: 6 },
      { id: 'd1', x: 4, y: 2 },
    ],
  },
} as unknown as GameState;

const still = () => 0.5;
const c = (x: number, y: number) => ({ x, y });
const card = (kind: AlmanacCard['kind']) => ({ kind, wide: false }) as unknown as AlmanacCard;
const intent = (kind: Intent['kind']) => ({ kind }) as unknown as Intent;

/** One of every event type. */
const EVERY: GameEvent[] = [
  { type: 'step', step: 'player', turn: 1 },
  { type: 'battleStart', mapId: 'm' as never, turnLimit: 5 },
  { type: 'battleWon', reason: 'survived' as never },
  { type: 'battleLost', reason: 'glass' as never },
  { type: 'rewind', rewindsLeft: 0 },
  { type: 'deploy', unit: 'wren', at: c(1, 1) },
  { type: 'move', unit: 'wren', path: [c(1, 1), c(2, 1), c(3, 1)] },
  { type: 'undoMove', unit: 'wren', from: c(3, 1), to: c(1, 1) },
  { type: 'cast', unit: 'hesper', ability: 'bolt', target: c(3, 3), dir: 'n' as never },
  { type: 'strike', at: c(3, 3), source: 'bolt', from: c(1, 6) },
  { type: 'chain', from: c(3, 3), to: c(3, 4), depth: 1, jump: false },
  { type: 'siphonFed', unit: 'd1', at: c(4, 2), chargeBefore: 0, chargeAfter: 1 },
  { type: 'push', unit: 'd1', from: c(4, 2), to: c(5, 2), dir: 'e' as never, cause: 'gust' },
  { type: 'pushResisted', unit: 'd1', at: c(4, 2), dir: 'e' as never, reason: 'braced' },
  { type: 'pushEdge', unit: 'd1', at: c(7, 2), dir: 'e' as never },
  {
    type: 'bump',
    unit: 'd1',
    at: c(4, 2),
    dir: 'e' as never,
    into: { kind: 'unit', unit: 'wren', at: c(5, 2) },
  },
  { type: 'fall', unit: 'd1', at: c(4, 2) },
  { type: 'eaten', unit: 'd1', by: 'd2', from: c(4, 2) },
  { type: 'mired', unit: 'd1', at: c(4, 2) },
  { type: 'unmired', unit: 'd1' },
  {
    type: 'damage',
    unit: 'd1',
    at: c(4, 2),
    source: 'bolt',
    base: 2,
    amount: 2,
    hpBefore: 3,
    hpAfter: 1,
    mods: [],
  },
  { type: 'death', unit: 'd1', at: c(4, 2), side: 'drowned', def: 'grub' as never },
  { type: 'wrightDown', unit: 'hesper' },
  { type: 'houseHit', at: c(6, 6), cause: 'attack', glassBefore: 5, glassAfter: 4 },
  { type: 'freeze', unit: 'd1', at: c(4, 2), cause: 'rime' },
  { type: 'thaw', unit: 'd1', at: c(4, 2), cause: 'roundEnd' },
  { type: 'tile', at: c(2, 2), from: 'ground' as never, to: 'water' as never, cause: 'flood' },
  { type: 'wet', tiles: [c(0, 1), c(1, 1)], turns: 2 },
  { type: 'dry', tiles: [c(0, 1)] },
  { type: 'almanacDraw', card: card('rain'), reshuffled: false },
  { type: 'weather', card: card('rain') },
  { type: 'calm', wideNext: true },
  { type: 'enemyMove', unit: 'd1', path: [c(4, 2), c(4, 3)] },
  { type: 'intent', unit: 'd1', intent: intent('melee') },
  { type: 'attack', unit: 'd1', intent: intent('lob'), tiles: [c(5, 5)] },
  { type: 'attackSkipped', unit: 'd1', reason: 'frozen' },
  { type: 'spawnMarked', marks: [{ x: 1, y: 1, hidden: false }] as never },
  { type: 'spawnBlocked', at: c(1, 1), by: 'wren' },
  { type: 'surface', unit: 'd3', def: 'grub' as never, at: c(1, 1) },
  { type: 'bossPhase', unit: 'd1', phase: 2, def: 'maelstrom' as never, hp: 6 },
  { type: 'glassRestored', glassBefore: 4, glassAfter: 5 },
  { type: 'coreGained', cores: 1 },
  { type: 'upgradePicked', upgrade: 'u' as never },
];

/** Events that are deliberately silent. */
const SILENT = new Set(['pushEdge', 'dry', 'calm']);

describe('event cues', () => {
  it('every event that matters makes a sound, and every sound exists', () => {
    for (const e of EVERY) {
      const plan = planCues([e], state, still);
      if (SILENT.has(e.type)) expect(plan.plays, e.type).toEqual([]);
      else expect(plan.plays.length, e.type).toBeGreaterThan(0);
      for (const p of plan.plays) {
        expect(BANK[p.sound], `${e.type} -> ${p.sound}`).toBeDefined();
        expect(Number.isFinite(p.delay) && p.delay >= 0).toBe(true);
        expect(Math.abs(p.pan)).toBeLessThanOrEqual(0.7);
      }
    }
  });

  it('a bolt cracks now and its thunder follows', () => {
    const plan = planCues(
      [{ type: 'strike', at: c(3, 3), source: 'bolt', from: null }],
      state,
      still,
    );
    const crack = plan.plays.find((p) => p.sound === 'bolt.crack');
    const thunder = plan.plays.find((p) => p.sound.startsWith('thunder.'));
    expect(crack?.delay).toBe(0);
    expect(thunder!.delay).toBeGreaterThan(0.15);
    expect(plan.duck).toBeGreaterThan(0);
  });

  it('thunder comes later the farther the strike, and later for the sky than for Hesper', () => {
    expect(thunderDelay('bolt', c(0, 0))).toBeGreaterThan(thunderDelay('bolt', c(3, 4)));
    expect(thunderDelay('squall', c(3, 3))).toBeGreaterThan(thunderDelay('bolt', c(3, 3)));
  });

  it('chain crackles rise in pitch with depth', () => {
    const rates = [1, 2, 3, 4].map((depth) => {
      const plan = planCues(
        [{ type: 'chain', from: c(0, 0), to: c(0, depth), depth, jump: false }],
        state,
        still,
      );
      return plan.plays[0]!.rate;
    });
    for (let i = 1; i < rates.length; i++) expect(rates[i]).toBeGreaterThan(rates[i - 1]!);
    expect(chainRate(20)).toBe(2);
  });

  it('the storm-glass rings lower as it empties and shatters at zero', () => {
    expect(glassRate(7, 7)).toBe(1);
    expect(glassRate(1, 7)).toBeLessThan(glassRate(5, 7));
    const last = planCues(
      [{ type: 'houseHit', at: c(1, 1), cause: 'flood', glassBefore: 1, glassAfter: 0 }],
      state,
      still,
    );
    expect(last.plays.map((p) => p.sound)).toContain('glass.shatter');
  });

  it('pans with the iso board: east-of-centre right, west left', () => {
    expect(panFor(c(7, 0))).toBeGreaterThan(0);
    expect(panFor(c(0, 7))).toBeLessThan(0);
    expect(panFor(c(4, 4))).toBe(0);
  });

  it('a wet batch or a chain of many does not stack into a wall', () => {
    const many: GameEvent[] = [];
    for (let i = 0; i < 10; i++)
      many.push({ type: 'chain', from: c(0, i), to: c(1, i), depth: 2, jump: false });
    const plan = planCues(many, state, still);
    expect(plan.plays.length).toBeLessThanOrEqual(3);
  });

  it('a shatter, a wright hit and an armoured hit sound different', () => {
    const dmg = (unit: string, mods: ('armor' | 'shatter')[]): GameEvent => ({
      type: 'damage',
      unit,
      at: c(1, 1),
      source: 'bolt',
      base: 1,
      amount: 1,
      hpBefore: 2,
      hpAfter: 1,
      mods,
    });
    const names = (e: GameEvent) => planCues([e], state, still).plays.map((p) => p.sound);
    expect(names(dmg('d1', ['shatter']))).toContain('ice.shatter');
    expect(names(dmg('wren', []))).toEqual(['hit.wright']);
    expect(names(dmg('d1', ['armor']))).toEqual(['hit.armor']);
  });

  describe('region bosses', () => {
    const boss = {
      version: 1,
      run: null,
      battle: {
        width: 8,
        glassMax: 7,
        units: [
          { id: 'hesper', x: 1, y: 6, def: 'hesper' },
          { id: 'd1', x: 4, y: 2, def: 'drowned' },
          { id: 'b1', x: 2, y: 1, def: 'singer' },
          { id: 'b2', x: 6, y: 2, def: 'anchor' },
        ],
      },
    } as unknown as GameState;
    const sounds = (events: GameEvent[]) => planCues(events, boss, still).plays.map((p) => p.sound);
    const flood = (frost: boolean, unit = 'b1'): GameEvent =>
      ({
        type: 'attack',
        unit,
        intent: { kind: 'flood', x: 2, y: 2, ...(frost ? { frost: true } : {}) },
        tiles: [c(2, 2)],
      }) as unknown as GameEvent;
    const ice: GameEvent = { type: 'tile', at: c(2, 2), from: 'water', to: 'ice', cause: 'frost' };
    const freeze: GameEvent = { type: 'freeze', unit: 'd1', at: c(4, 2), cause: 'frost' };

    it("the Anchor's drag rattles its chain, and a bump at the end of it clanks", () => {
      const drag: GameEvent = {
        type: 'attack',
        unit: 'b2',
        intent: { kind: 'line', dir: 'w', length: 3, damage: 0, drag: 2 },
        tiles: [c(5, 2), c(4, 2)],
      } as unknown as GameEvent;
      const push = (from: number): GameEvent => ({
        type: 'push',
        unit: 'd1',
        from: c(from, 2),
        to: c(from + 1, 2),
        dir: 'e' as never,
        cause: 'drag',
      });
      const bump: GameEvent = {
        type: 'bump',
        unit: 'd1',
        at: c(5, 2),
        dir: 'e' as never,
        into: { kind: 'unit', unit: 'b2', at: c(6, 2) },
      };
      const s = sounds([drag, push(3), push(4), bump]);
      expect(s).toContain('chain.cast');
      expect(s.filter((n) => n === 'chain.drag').length).toBe(2);
      expect(s).toContain('chain.clank');
      // A gust's bump is just a thud.
      const gust = sounds([{ ...(push(3) as object), cause: 'gust' } as GameEvent, bump]);
      expect(gust).not.toContain('chain.clank');
      expect(gust).not.toContain('chain.drag');
    });

    it("the Choir's frost flood crackles glass; the Almanac's frost does not", () => {
      const choir = sounds([flood(true), ice, freeze]);
      expect(choir).toContain('choir.frost');
      expect(choir).toContain('ice.crackle');
      const almanac = sounds([ice, freeze]);
      expect(almanac).not.toContain('ice.crackle');
      expect(almanac).not.toContain('choir.frost');
    });

    it('a singer floods with a chord swell; a Drowned flood does not', () => {
      expect(sounds([flood(false)])).toContain('choir.swell');
      expect(sounds([flood(false, 'd1')])).not.toContain('choir.swell');
    });

    it("the Dredger's dig churns, staggered along the line", () => {
      const dig = (x: number): GameEvent => ({
        type: 'tile',
        at: c(x, 3),
        from: 'ground',
        to: 'water',
        cause: 'dig',
      });
      const plays = planCues([dig(1), dig(2), dig(3)], boss, still).plays.filter(
        (p) => p.sound === 'tile.dig',
      );
      expect(plays.length).toBe(3);
      expect(plays[2]!.delay).toBeGreaterThan(plays[0]!.delay);
    });

    it('a singer falls with a sung fall', () => {
      expect(
        sounds([
          { type: 'death', unit: 'b1', at: c(2, 1), side: 'drowned', def: 'singer' } as GameEvent,
        ]),
      ).toContain('choir.fall');
    });
  });

  it('walks step once per tile, capped', () => {
    const path = Array.from({ length: 9 }, (_, i) => c(i % 8, 0));
    const plan = planCues([{ type: 'move', unit: 'wren', path }], state, still);
    expect(plan.plays.length).toBe(5);
  });

  it('holds the scene briefly at most, and is deterministic for a seeded random', () => {
    const a = planCues(EVERY, state, () => 0.3);
    const b = planCues(EVERY, state, () => 0.3);
    expect(a).toEqual(b);
    expect(a.length).toBeLessThanOrEqual(0.8);
  });
});

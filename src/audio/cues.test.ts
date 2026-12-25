import { describe, expect, it } from 'vitest';
import type { AlmanacCard, GameEvent, GameState, Intent } from '../rules/types';
import { BANK } from './bank';
import {
  BUMP_CONTACT,
  CAST_LEAD,
  capVoices,
  chainRate,
  glassRate,
  type Play,
  panFor,
  planCues,
  STRIKE_LAND,
  thunderDelay,
  VOICE_CAP,
  WINDUP_DUCK,
} from './cues';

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

/**
 * Events that are deliberately silent here. A bump is heard on its contact frame, from the
 * board's blow (blows.ts), not from the event group.
 */
const SILENT = new Set(['pushEdge', 'dry', 'calm', 'bump']);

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
    // fx8: a shatter the unit survives still cracks like glass.
    expect(names(dmg('d1', ['shatter']))).toContain('death.shatter');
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

  describe('combat feel (feel7 §2(d))', () => {
    const cast = (ability: 'bolt' | 'gust' | 'draft' | 'rime'): GameEvent => ({
      type: 'cast',
      unit: 'hesper',
      ability,
      target: c(4, 2),
      dir: 'n' as never,
    });
    const names = (plan: { plays: Play[] }) => plan.plays.map((p) => p.sound);
    const dmg = (unit: string, amount: number, source = 'bolt', mods: string[] = []): GameEvent =>
      ({
        type: 'damage',
        unit,
        at: c(4, 2),
        source,
        base: amount,
        amount,
        hpBefore: 3,
        hpAfter: 3 - amount,
        mods,
      }) as unknown as GameEvent;

    it('D2: Rime casts with its own glass voice, not the undo whoosh', () => {
      expect(names(planCues([cast('rime')], state, still))).toEqual(['rime.cast', 'frost.crystal']);
    });

    it('D3: Gust breathes in at the cast and blasts at the impact', () => {
      const plan = planCues([cast('gust')], state, still);
      const inhale = plan.plays.find((p) => p.sound === 'gust.inhale')!;
      const blast = plan.plays.find((p) => p.sound === 'gust.blast')!;
      expect(inhale.delay).toBe(0);
      expect(blast.delay).toBeCloseTo(CAST_LEAD.gust, 5);
      expect(names(plan)).not.toContain('gust.whoosh');
    });

    it('D3: a bump that kills slams an octave lower on the contact', () => {
      const bump: GameEvent = {
        type: 'bump',
        unit: 'd1',
        at: c(4, 2),
        dir: 'e' as never,
        into: { kind: 'unit', unit: 'wren', at: c(5, 2) },
      };
      const death: GameEvent = {
        type: 'death',
        unit: 'd1',
        at: c(4, 2),
        side: 'drowned',
        def: 'beetle' as never,
      };
      expect(names(planCues([bump], state, still))).not.toContain('bump.thud');
      const slam = planCues([bump, death], state, still).plays.find(
        (p) => p.sound === 'bump.thud',
      )!;
      expect(slam.rate).toBeCloseTo(0.5, 1);
      expect(slam.delay).toBeCloseTo(BUMP_CONTACT, 5);
    });

    it('D4: every hero wind-up ducks the music −6 dB over the anticipation, back in 0.4 s', () => {
      for (const a of ['bolt', 'gust', 'draft', 'rime'] as const) {
        const plan = planCues([cast(a)], state, still);
        expect(plan.duck, a).toBe(WINDUP_DUCK);
        expect(1 - 0.7 * plan.duck).toBeCloseTo(0.5, 1);
        expect(plan.duckShape, a).toEqual({ attack: CAST_LEAD.bolt, hold: 0.25, release: 0.4 });
      }
      expect(planCues([cast('bolt')], state, still).length).toBe(CAST_LEAD.bolt);
      // A big event keeps the big duck's own shape.
      const won = planCues(
        [cast('bolt'), { type: 'battleWon', reason: 'x' as never }],
        state,
        still,
      );
      expect(won.duckShape).toBeUndefined();
    });

    it('the hit layer meets the board: lightning waits for its stroke, chained hits do not', () => {
      const plan = planCues(
        [
          { type: 'strike', at: c(4, 2), source: 'bolt', from: null },
          dmg('d1', 1),
          { type: 'chain', from: c(4, 2), to: c(4, 3), depth: 1, jump: false },
          dmg('d2', 1),
        ],
        state,
        still,
      );
      const hits = plan.plays.filter((p) => p.sound === 'hit.drowned');
      expect(hits[0]!.delay).toBeCloseTo(STRIKE_LAND, 5);
      expect(hits[1]!.delay).toBeLessThan(STRIKE_LAND);
    });

    it('D5: equal hits in one chain rise a semitone and fall 1.5 dB each', () => {
      const plan = planCues(
        [dmg('a', 1, 'attack'), dmg('b', 1, 'attack'), dmg('c', 1, 'attack')],
        state,
        still,
      );
      const hits = plan.plays.filter((p) => p.sound === 'hit.drowned');
      expect(hits).toHaveLength(3);
      for (let i = 1; i < hits.length; i++) {
        expect(hits[i]!.rate / hits[i - 1]!.rate).toBeCloseTo(2 ** (1 / 12), 4);
        expect(20 * Math.log10(hits[i]!.gain / hits[i - 1]!.gain)).toBeCloseTo(-1.5, 4);
      }
    });

    it('D5: a group sends at most six sfx, kills and hits first, a walk counting once', () => {
      const big: GameEvent[] = [
        { type: 'strike', at: c(4, 2), source: 'bolt', from: null },
        ...['a', 'b', 'c', 'd'].flatMap((u, i) => [
          { type: 'chain', from: c(4, 2), to: c(4, 3 + i), depth: i + 1, jump: false } as GameEvent,
          dmg(u, 3),
          { type: 'death', unit: u, at: c(4, 3 + i), side: 'drowned', def: 'beetle' } as GameEvent,
        ]),
      ];
      const plan = planCues(big, state, still);
      expect(plan.plays.length).toBeLessThanOrEqual(VOICE_CAP);
      expect(names(plan)).toContain('death.drowned');
      expect(names(plan)).toContain('sting.kill');
      expect(names(plan)).not.toContain('thunder.near');
      const walk: Play[] = Array.from({ length: 5 }, () => ({
        sound: 'wright.step',
        delay: 0,
        gain: 1,
        rate: 1,
        pan: 0,
      }));
      expect(capVoices(walk)).toHaveLength(5);
    });

    it('C1: deaths say how — sunk, shattered, blown off — and big Drowned sound lower', () => {
      const die = (def: string): GameEvent =>
        ({ type: 'death', unit: 'd1', at: c(4, 2), side: 'drowned', def }) as unknown as GameEvent;
      expect(names(planCues([die('beetle')], state, still))).toContain('death.drowned');
      const shatter = names(
        planCues([dmg('d1', 3, 'rime', ['shatter']), die('beetle')], state, still),
      );
      expect(shatter).toContain('death.shatter');
      expect(shatter).not.toContain('death.drowned');
      const blown = names(
        planCues([{ type: 'fall', unit: 'd1', at: c(4, 2) }, die('beetle')], state, still),
      );
      expect(blown).toContain('death.blown');
      expect(blown).toContain('fall.chasm');
      const rate = (def: string) =>
        planCues([die(def)], state, still).plays.find((p) => p.sound === 'death.drowned')!.rate;
      expect(rate('shellback')).toBeLessThan(rate('beetle'));
    });

    it('D6: a Drowned growls as it rears, then strikes', () => {
      const plan = planCues(
        [{ type: 'attack', unit: 'd1', intent: intent('melee'), tiles: [c(5, 5)] }],
        state,
        still,
      );
      expect(names(plan)).toEqual(['drowned.growl', 'attack.claw']);
    });
  });
});

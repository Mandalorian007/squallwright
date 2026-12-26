import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AlmanacCard, GameEvent, GameState, Intent } from '../rules/types';
import { BANK } from './bank';
import { EVENT_CUES, type EventType, GROUP_EXTRAS, UI_CUES } from './coverage';
import { LOUD_STAGGER, type Play, planCues, spreadLoud } from './cues';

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
const c = (x: number, y: number) => ({ x, y });
const card = (kind: AlmanacCard['kind']) => ({ kind, wide: false }) as unknown as AlmanacCard;
const intent = (kind: Intent['kind']) => ({ kind }) as unknown as Intent;

/**
 * A sample of every event type. A `Record` over the type union: a new GameEvent kind is a compile
 * error here until it gets a sample, and a test failure below until coverage.ts gives it a row.
 */
const SAMPLES: Record<EventType, GameEvent[]> = {
  step: [
    { type: 'step', step: 'player', turn: 1 },
    { type: 'step', step: 'drowned', turn: 1 } as GameEvent,
  ],
  battleStart: [{ type: 'battleStart', mapId: 'm' as never, turnLimit: 5 }],
  battleWon: [{ type: 'battleWon', reason: 'survived' as never }],
  battleLost: [{ type: 'battleLost', reason: 'glass' as never }],
  rewind: [{ type: 'rewind', rewindsLeft: 0 }],
  deploy: [{ type: 'deploy', unit: 'wren', at: c(1, 1) }],
  move: [{ type: 'move', unit: 'wren', path: [c(1, 1), c(2, 1), c(3, 1)] }],
  undoMove: [{ type: 'undoMove', unit: 'wren', from: c(3, 1), to: c(1, 1) }],
  cast: [{ type: 'cast', unit: 'hesper', ability: 'bolt', target: c(3, 3), dir: 'n' as never }],
  strike: [{ type: 'strike', at: c(3, 3), source: 'bolt', from: c(1, 6) }],
  chain: [{ type: 'chain', from: c(3, 3), to: c(3, 4), depth: 1, jump: false }],
  siphonFed: [{ type: 'siphonFed', unit: 'd1', at: c(4, 2), chargeBefore: 0, chargeAfter: 1 }],
  push: [
    { type: 'push', unit: 'd1', from: c(4, 2), to: c(5, 2), dir: 'e' as never, cause: 'gust' },
  ],
  pushResisted: [
    { type: 'pushResisted', unit: 'd1', at: c(4, 2), dir: 'e' as never, reason: 'braced' },
  ],
  pushEdge: [{ type: 'pushEdge', unit: 'd1', at: c(7, 2), dir: 'e' as never }],
  bump: [
    {
      type: 'bump',
      unit: 'd1',
      at: c(4, 2),
      dir: 'e' as never,
      into: { kind: 'unit', unit: 'wren', at: c(5, 2) },
    },
  ],
  fall: [{ type: 'fall', unit: 'd1', at: c(4, 2) }],
  eaten: [{ type: 'eaten', unit: 'd1', by: 'd2', from: c(4, 2) }],
  mired: [{ type: 'mired', unit: 'd1', at: c(4, 2) }],
  unmired: [{ type: 'unmired', unit: 'd1' }],
  damage: [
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
  ],
  death: [{ type: 'death', unit: 'd1', at: c(4, 2), side: 'drowned', def: 'grub' as never }],
  wrightDown: [{ type: 'wrightDown', unit: 'hesper' }],
  houseHit: [{ type: 'houseHit', at: c(6, 6), cause: 'attack', glassBefore: 5, glassAfter: 4 }],
  freeze: [{ type: 'freeze', unit: 'd1', at: c(4, 2), cause: 'rime' }],
  thaw: [{ type: 'thaw', unit: 'd1', at: c(4, 2), cause: 'roundEnd' }],
  tile: [
    { type: 'tile', at: c(2, 2), from: 'ground' as never, to: 'water' as never, cause: 'flood' },
  ],
  wet: [{ type: 'wet', tiles: [c(0, 1), c(1, 1)], turns: 2 }],
  dry: [{ type: 'dry', tiles: [c(0, 1)] }],
  almanacDraw: [{ type: 'almanacDraw', card: card('rain'), reshuffled: false }],
  weather: [{ type: 'weather', card: card('rain') }],
  calm: [{ type: 'calm', wideNext: true }],
  enemyMove: [{ type: 'enemyMove', unit: 'd1', path: [c(4, 2), c(4, 3)] }],
  intent: [{ type: 'intent', unit: 'd1', intent: intent('melee') }],
  attack: [{ type: 'attack', unit: 'd1', intent: intent('lob'), tiles: [c(5, 5)] }],
  attackSkipped: [
    { type: 'attackSkipped', unit: 'd1', reason: 'frozen' },
    { type: 'attackSkipped', unit: 'd1', reason: 'mired' },
  ],
  spawnMarked: [{ type: 'spawnMarked', marks: [{ x: 1, y: 1, hidden: false }] as never }],
  spawnBlocked: [{ type: 'spawnBlocked', at: c(1, 1), by: 'wren' }],
  surface: [{ type: 'surface', unit: 'd3', def: 'grub' as never, at: c(1, 1) }],
  bossPhase: [{ type: 'bossPhase', unit: 'd1', phase: 2, def: 'maelstrom' as never, hp: 6 }],
  bossDive: [{ type: 'bossDive', units: ['d1'], def: 'maelstrom' as never, marks: [] }],
  bossRise: [{ type: 'bossRise', units: ['d1'], def: 'maelstrom' as never }],
  glassRestored: [{ type: 'glassRestored', glassBefore: 4, glassAfter: 5 }],
  coreGained: [{ type: 'coreGained', cores: 1 }],
  upgradePicked: [{ type: 'upgradePicked', upgrade: 'u' as never }],
};

/** The `type:` names of the GameEvent union, read from the source (the type has no runtime). */
function unionTypes(): string[] {
  const src = readFileSync(new URL('../rules/types.ts', import.meta.url), 'utf8');
  const start = src.indexOf('export type GameEvent');
  expect(start, 'GameEvent union in rules/types.ts').toBeGreaterThan(0);
  const end = src.indexOf(';\n\n', src.indexOf('{ type:', start));
  const body = src.slice(start, end > 0 ? end : undefined);
  return [...body.matchAll(/\{\s*type:\s*'(\w+)'/g)].map((m) => m[1]!);
}

describe('audio coverage', () => {
  it('every GameEvent kind has a cue row or an explicit silent entry', () => {
    const kinds = unionTypes();
    expect(kinds.length).toBeGreaterThan(30);
    const missing = kinds.filter((k) => !(k in EVENT_CUES));
    expect(missing, 'add a row to src/audio/coverage.ts EVENT_CUES').toEqual([]);
    const stale = Object.keys(EVENT_CUES).filter((k) => !kinds.includes(k));
    expect(stale, 'rows for event kinds that no longer exist').toEqual([]);
  });

  it('every listed sound is in the bank', () => {
    const rows = [...Object.values(EVENT_CUES), ...Object.values(UI_CUES)];
    for (const row of rows) {
      const names = [...('sounds' in row ? row.sounds : []), ...(row.blow ?? [])];
      for (const n of names) if (!n.startsWith('theme:')) expect(BANK[n], n).toBeDefined();
    }
    for (const n of GROUP_EXTRAS) expect(BANK[n], n).toBeDefined();
  });

  it('planCues matches the table: silent rows play nothing, sounding rows play only their sounds', () => {
    for (const [kind, samples] of Object.entries(SAMPLES) as [EventType, GameEvent[]][]) {
      const row = EVENT_CUES[kind];
      for (const e of samples) {
        expect(e.type).toBe(kind);
        const plays = planCues([e], state, () => 0.5).plays.map((p) => p.sound);
        if ('silent' in row) {
          expect(plays, `${kind} is silent`).toEqual([]);
          expect(row.silent.length, `${kind} says why`).toBeGreaterThan(10);
        } else {
          expect(plays.length, `${kind} sounds`).toBeGreaterThan(0);
          for (const s of plays)
            expect([...row.sounds, ...GROUP_EXTRAS], `${kind} -> ${s}`).toContain(s);
        }
      }
    }
  });
});

describe('mix', () => {
  it('a fallen hero falls once (death + wrightDown is one sound)', () => {
    const plays = planCues(
      [
        { type: 'death', unit: 'hesper', at: c(1, 6), side: 'wright', def: 'hesper' as never },
        { type: 'wrightDown', unit: 'hesper' },
      ],
      state,
      () => 0.5,
    ).plays.filter((p) => p.sound === 'death.wright');
    expect(plays).toHaveLength(1);
  });

  it('loud onsets from fast groups are spread, never more than LOUD_MAX in a window', () => {
    const recent: number[] = [];
    const loud = (sound: string, delay = 0): Play =>
      ({ sound, delay, gain: 1, pan: 0, rate: 1 }) as Play;
    const a = spreadLoud(
      [loud('hit.drowned'), loud('death.drowned'), loud('house.hit')],
      recent,
      10,
    );
    expect(a.map((p) => p.delay)).toEqual([0, 0, 0]);
    const b = spreadLoud([loud('hit.wright'), loud('wright.step')], recent, 10.02);
    expect(b[0]!.delay).toBeGreaterThan(0);
    expect(b[0]!.delay).toBeLessThanOrEqual(2 * LOUD_STAGGER + 1e-9);
    expect(b[0]!.gain).toBeLessThan(1);
    expect(b[1]!.delay, 'quiet sounds are not moved').toBe(0);
    // well after the window, nothing moves
    const later = spreadLoud([loud('hit.wright')], recent, 12);
    expect(later[0]!.delay).toBe(0);
  });
});

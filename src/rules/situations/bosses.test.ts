// The region bosses (R-12.x proposals, docs/workstreams/bosses.md): their situations line by line,
// and unit tests for each new rule, against the real content.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../../content';
import { marksThisTurn, placeSpawnMarks } from '../drowned';
import { createRules } from '../index';
import { chainReach } from '../lightning';
import { createRng, nextInt } from '../rng';
import type { Ctx } from '../state';
import type { BattleState, GameEvent, GameState, Intent } from '../types';
import { BOSS_SITUATIONS } from './boss-fixtures';
import { type Situation, type SituationUnit, setupOf } from './fixtures';

const content = loadContent();
const rules = createRules(content);

/** Every listed field of `want` deep-equals the same field of `got`. */
function matches(got: GameEvent, want: Partial<GameEvent>): boolean {
  const g = got as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(want)) {
    if (JSON.stringify(g[k]) !== JSON.stringify(v)) return false;
  }
  return true;
}

const startOf = (s: Situation, li: number): GameState => ({
  version: 1,
  run: null,
  battle: rules.newBattle(setupOf(s, s.lines[li]!)),
});

/**
 * Lines whose hand-written outcome predates the casual rules (D-032: +1 ability damage, lightning
 * never hurts a wright, no wounded growth). They still run, action by action while legal, with the
 * preview and forecast checks; the outcome numbers wait for the fixtures to be re-authored.
 */
const STALE_D032 = new Set<string>([
  '101/Bolt the leat',
  '101/Freeze it first: the ice breaks the wire',
  '101/Bolt the leat, then freeze it',
  '102/Bolt it and let the chain land',
  '102/Stand Osric in the chain',
  '102/Gust the beetle into the chain',
  '103/Bolt the pool',
  '103/Freeze the house-singer first: the shatter thaws it',
  '103/Bolt the pool, then freeze the house-singer',
  '104/Just bolt it: both chains land',
  '104/Gust the beetle into the east chain',
  '104/Feed the east chain, and hold the west one with ice',
]);

describe('the boss situations', () => {
  it('telegraph what the content does: every line intent matches its unit (not wounded)', () => {
    for (const s of BOSS_SITUATIONS) {
      for (const u of s.units) {
        if (u.intent?.kind !== 'line') continue;
        const atk = content.units[u.def]!.attack;
        if (atk?.kind !== 'line') throw new Error(`${s.id} ${u.id}: ${u.def} has no line attack`);
        const { kind: _kind, dir: _dir, ...shape } = u.intent;
        const { kind: _k, ...want } = atk;
        expect(shape, `${s.id} ${u.id}`).toEqual(want);
      }
    }
  });

  for (const s of BOSS_SITUATIONS) {
    describe(`${s.id}. ${s.name}`, () => {
      s.lines.forEach((line, li) => {
        it(`${line.rating}: ${line.name}`, () => {
          let state = startOf(s, li);
          const events: GameEvent[] = [];
          const stale = STALE_D032.has(`${s.id}/${line.name}`);
          for (const a of line.actions) {
            const legal = rules.legalActions(state).map((x) => JSON.stringify(x));
            if (stale && !legal.includes(JSON.stringify(a))) break;
            expect(legal, 'legal').toContain(JSON.stringify(a));
            const p = rules.previewAction(state, a);
            if (a.type === 'endTurn') {
              const f = rules.forecastTurn(state);
              const r = rules.applyAction(state, a);
              const cut = r.events.findIndex((ev) => ev.type === 'step' && ev.step === 'roundEnd');
              const real = cut < 0 ? r.events : r.events.slice(0, cut);
              expect(JSON.stringify(f.events), 'forecast').toBe(JSON.stringify(real));
            }
            const r = rules.applyAction(state, a);
            expect(JSON.stringify(p.state), 'preview state').toBe(JSON.stringify(r.state));
            expect(JSON.stringify(p.events), 'preview events').toBe(JSON.stringify(r.events));
            state = r.state;
            events.push(...r.events);
          }
          if (stale) return;
          const b = state.battle!;
          const e = line.expect;
          expect(b.stats.kills, 'kills').toBe(e.kills);
          expect(s.glass - b.glass, 'glass lost').toBe(e.glassLost);
          expect(b.stats.wrightDamage, 'wright damage').toBe(e.wrightDamage);
          expect(b.stats.wrightsDown, 'wrights down').toBe(e.wrightsDown);
          expect(b.result?.outcome ?? null, 'outcome').toBe(e.outcome);
          for (const u of e.units ?? []) {
            const live = b.units.find((x) => x.id === u.id);
            expect(Boolean(live), `${u.id} alive`).toBe(u.alive);
            if (live && u.hp !== undefined) expect(live.hp, `${u.id} hp`).toBe(u.hp);
          }
          let from = 0;
          for (const want of e.events ?? []) {
            let found = -1;
            for (let i = from; i < events.length; i++) {
              if (matches(events[i]!, want)) {
                found = i;
                break;
              }
            }
            expect(found, `event ${JSON.stringify(want)} after #${from}`).toBeGreaterThanOrEqual(0);
            from = found + 1;
          }
        });
      });
    });
  }
});

// ---------------------------------------------------------------------------------------------
// Unit tests: one board, one boss, one rule.
// ---------------------------------------------------------------------------------------------

const BLANK = ['gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg'];

function board(
  rows: string[],
  units: SituationUnit[],
  turn = 1,
  wrights: SituationUnit[] = [
    { id: 'wren', def: 'wren', x: 0, y: 5 },
    { id: 'osric', def: 'osric', x: 1, y: 5 },
    { id: 'hesper', def: 'hesper', x: 2, y: 5 },
  ],
): Situation {
  return {
    id: 0,
    name: 'unit',
    appendix: '',
    map: {
      id: 'boss-unit',
      name: 'Boss unit',
      region: 'situations',
      kind: 'boss',
      rows,
      deploy: [],
      spawnZone: [],
      units: [],
      spawnSchedule: [0],
      turnLimit: 0,
    },
    turn,
    glass: 5,
    units: [...wrights, ...units],
    spawns: [],
    card: { kind: 'calm', wide: false, axis: null, bands: [], dir: null, marks: [], hide: 0 },
    lines: [{ name: 'end', rating: 'ok', actions: [], expect: {} as never }],
  };
}

const battleOf = (s: Situation): BattleState => startOf(s, 0).battle!;
const ctxOf = (b: BattleState): Ctx => ({ c: content, s: b, ev: [] });
const endTurn = (b: BattleState) =>
  rules.applyAction({ version: 1, run: null, battle: b }, { type: 'endTurn' });
const unitIn = (b: BattleState, id: string) => b.units.find((u) => u.id === id)!;

describe('R-12.x the Dredger', () => {
  it('conducts while it stands in water, and the chain runs on through it', () => {
    const b = battleOf(
      board(['gggggg', 'gwwwwg', ...BLANK.slice(2)], [{ id: 'D', def: 'dredger', x: 2, y: 1 }]),
    );
    const reach = chainReach(ctxOf(b), 1, 1, false).tiles;
    expect(reach).toContainEqual({ x: 2, y: 1 });
    expect(reach).toContainEqual({ x: 4, y: 1 });
  });

  it('does not conduct on dry ground (a bolt on it hits only it)', () => {
    const b = battleOf(board(BLANK, [{ id: 'D', def: 'dredger', x: 2, y: 1 }]));
    expect(chainReach(ctxOf(b), 2, 1, false).tiles).toEqual([{ x: 2, y: 1 }]);
  });

  it('the Maelstrom sits in the river and conducts (bossfeel15); the Engine breaks a chain', () => {
    const rows = ['gggggg', 'wwwwww', 'wwwwww', ...BLANK.slice(3)];
    const m = battleOf(board(rows, [{ id: 'M', def: 'maelstrom', x: 2, y: 1 }]));
    const reach = chainReach(ctxOf(m), 0, 1, false).tiles;
    expect(reach).toContainEqual({ x: 2, y: 1 });
    expect(reach).toContainEqual({ x: 5, y: 1 });
    const e = battleOf(board(rows, [{ id: 'E', def: 'engine', x: 2, y: 1 }]));
    const cut = chainReach(ctxOf(e), 0, 1, false).tiles;
    expect(cut).not.toContainEqual({ x: 2, y: 1 });
    expect(cut).not.toContainEqual({ x: 5, y: 1 }); // the Engine cuts the pool in two
  });

  it('digs a line of 4 at any health: a wounded Dredger no longer grows (D-032)', () => {
    for (const [hp, length] of [
      [5, 4],
      [3, 4],
      [2, 4],
    ] as const) {
      const b = battleOf(
        board(
          ['gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggh'],
          [{ id: 'D', def: 'dredger', x: 4, y: 0, hp }],
        ),
      );
      const { state } = endTurn(b);
      const d = unitIn(state.battle!, 'D');
      expect(d.intent, `hp ${hp}`).toMatchObject({ kind: 'line', length, damage: 1, dig: true });
    }
  });

  it('likes conducting tiles: it walks into its own water (R-11.4 +2, as the Siphon)', () => {
    // No wright or house in reach, so only the dig (+1 a tile) and the +2 count: from the water
    // tile (1,1) a line digs 4 like the best dry tiles, and the +2 decides.
    const b = battleOf(
      board(['gggggg', 'gwgggg', ...BLANK.slice(2)], [{ id: 'D', def: 'dredger', x: 0, y: 0 }], 1, [
        { id: 'wren', def: 'wren', x: 5, y: 5 },
        { id: 'osric', def: 'osric', x: 4, y: 5 },
        { id: 'hesper', def: 'hesper', x: 5, y: 4 },
      ]),
    );
    const { state } = endTurn(b);
    const d = unitIn(state.battle!, 'D');
    expect(state.battle!.tiles[d.y * 6 + d.x]!.kind).toBe('water');
  });
});

describe('R-12.2x the Anchor', () => {
  const ANCHOR_HP = content.units.anchor!.hp;
  /** The content chain, thrown both ways along the axis named by `dir`. */
  const content2 = (dir: 'N' | 'E'): Intent => ({
    kind: 'line',
    dir,
    length: 4,
    damage: 1,
    dig: false,
    drag: 2,
    both: true,
  });
  const chainW = (drag = 2): Intent => ({
    kind: 'line',
    dir: 'W',
    length: 4,
    damage: 0,
    dig: false,
    drag,
  });

  it("a size-2 line runs from the footprint's facing edges, both ways (as the board draws it)", () => {
    // Anchor at (1,1) covers (1..2, 1..2). East runs from x 3 along row 1, west from x 0; south
    // from y 3 along column 1, north from y 0.
    const b = battleOf(
      board(
        ['gggggg', 'gggggh', 'gggggg', 'gggggg', 'gggggg', 'gggggg'],
        [{ id: 'A', def: 'anchor', x: 1, y: 1 }],
      ),
    );
    const { state } = endTurn(b);
    const a = unitIn(state.battle!, 'A');
    // The house is in the east lane, so the east-west axis wins.
    expect(a.intent).toMatchObject({ kind: 'line', dir: 'E', both: true, damage: 1, drag: 2 });
    const ev = endTurn(state.battle!).events.find((e) => e.type === 'attack' && e.unit === 'A');
    const tiles = (ev as Extract<GameEvent, { type: 'attack' }>).tiles;
    expect(tiles).toEqual([...[3, 4, 5].map((x) => ({ x, y: 1 })), { x: 0, y: 1 }]);
  });

  it('throws both ways: each side catches its own first thing, dir first, then the other', () => {
    const b = battleOf(
      board(
        ['gggggggg', 'gggggggg', 'hggggggh', 'gggggggg', 'gggggggg', 'gggggggg'],
        [
          { id: 'A', def: 'anchor', x: 3, y: 2, intent: content2('E') },
          { id: 'B', def: 'beetle', x: 6, y: 2, hp: 2, intent: null },
        ],
      ),
    );
    const { state, events } = endTurn(b);
    // East: the beetle is caught (bitten, dragged 2 to (4,2)... into the Anchor: bump). West: the
    // house at (0,2) is hit.
    const i = events.findIndex((e) => e.type === 'damage' && e.unit === 'B');
    const j = events.findIndex((e) => e.type === 'houseHit');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(j).toBeGreaterThan(i);
    expect(state.battle!.glass).toBe(4);
    expect(unitIn(state.battle!, 'B')).toBeUndefined(); // 1 bite + 1 bump
    expect(unitIn(state.battle!, 'A').hp).toBe(ANCHOR_HP - 1);
  });

  it('the AI picks the axis by what both chains catch', () => {
    // North-south: a house to the south (+10) and nothing north. East-west: houses both ways (+20).
    const b = battleOf(
      board(
        ['gggggggg', 'gggggggg', 'hggggggh', 'gggggggg', 'gggggggg', 'gggggggg', 'ggghgggg'],
        [{ id: 'A', def: 'anchor', x: 3, y: 2 }],
        1,
        [
          { id: 'wren', def: 'wren', x: 0, y: 5 },
          { id: 'osric', def: 'osric', x: 1, y: 5 },
          { id: 'hesper', def: 'hesper', x: 7, y: 5 },
        ],
      ),
    );
    const { state } = endTurn(b);
    expect(unitIn(state.battle!, 'A').intent).toMatchObject({ dir: 'E', both: true });
  });

  it("can't be frozen, but the lance shatters it for 5 and freezes its chain (bossfeel15)", () => {
    const b = battleOf(
      board(BLANK, [{ id: 'A', def: 'anchor', x: 3, y: 2 }], 1, [
        { id: 'wren', def: 'wren', x: 0, y: 5 },
        { id: 'osric', def: 'osric', x: 1, y: 5 },
        { id: 'hesper', def: 'hesper', x: 2, y: 2 },
      ]),
    );
    const g: GameState = { version: 1, run: null, battle: b };
    const rime = rules
      .legalActions(g)
      .find((a) => a.type === 'ability' && a.ability === 'rime' && a.x === 3 && a.y === 2);
    expect(rime).toBeDefined();
    const { state } = rules.applyAction(g, rime!);
    const a = unitIn(state.battle!, 'A');
    expect(a.hp).toBe(ANCHOR_HP - 5);
    // bossfeel15: the chain stays frozen (it skips its yank) until the round ends.
    expect(a.frozen).toBe(true);
  });

  it('catches only the first thing on the line: a unit in front shields the house', () => {
    const b = battleOf(
      board(
        ['gggggg', 'gggggg', 'hggggg', 'gggggg', 'gggggg', 'gggggg'],
        [
          { id: 'A', def: 'anchor', x: 3, y: 2, intent: chainW() },
          {
            id: 'B',
            def: 'beetle',
            x: 1,
            y: 2,
            hp: 2,
            intent: { kind: 'melee', dx: 0, dy: -1, damage: 1 },
          },
        ],
      ),
    );
    const { state, events } = endTurn(b);
    expect(state.battle!.glass).toBe(5);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'push', unit: 'B', to: { x: 2, y: 2 }, cause: 'drag' }),
    );
    expect(unitIn(state.battle!, 'A').hp).toBe(ANCHOR_HP - 1); // bumped by the beetle
    // The bite (1) and its own bump (2 to a Drowned, R-6.2) kill the beetle.
    expect(state.battle!.units.some((u) => u.id === 'B')).toBe(false);
  });

  it('a unit far down the line is dragged without reaching the Anchor (no bump)', () => {
    const b = battleOf(
      board(BLANK, [
        { id: 'A', def: 'anchor', x: 4, y: 2, intent: chainW() },
        {
          id: 'B',
          def: 'beetle',
          x: 0,
          y: 2,
          hp: 2,
          intent: { kind: 'melee', dx: 0, dy: -1, damage: 1 },
        },
      ]),
    );
    const { state } = endTurn(b);
    expect(unitIn(state.battle!, 'B')).toMatchObject({ hp: 2 });
    expect(unitIn(state.battle!, 'A').hp).toBe(ANCHOR_HP);
  });

  it('drags across a chasm: whatever crosses it falls', () => {
    const b = battleOf(
      board(
        ['gggggg', 'gggggg', 'gcgggg', 'gggggg', 'gggggg', 'gggggg'],
        [
          { id: 'A', def: 'anchor', x: 3, y: 2, intent: chainW() },
          {
            id: 'B',
            def: 'beetle',
            x: 0,
            y: 2,
            intent: { kind: 'melee', dx: 0, dy: -1, damage: 1 },
          },
        ],
      ),
    );
    const { events } = endTurn(b);
    expect(events).toContainEqual(expect.objectContaining({ type: 'fall', unit: 'B' }));
  });

  it('a braced unit resists the drag; the catch still shields the house', () => {
    const b = battleOf(
      board(
        ['gggggg', 'gggggg', 'hggggg', 'gggggg', 'gggggg', 'gggggg'],
        [
          { id: 'A', def: 'anchor', x: 3, y: 2, intent: chainW() },
          {
            id: 'K',
            def: 'shellback',
            x: 2,
            y: 2,
            intent: { kind: 'melee', dx: 0, dy: 1, damage: 1 },
          },
        ],
      ),
    );
    const { state, events } = endTurn(b);
    expect(state.battle!.glass).toBe(5);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'pushResisted', unit: 'K', reason: 'braced' }),
    );
  });

  it('wounded (half HP or less) it drags the same as ever (D-032)', () => {
    const b = battleOf(
      board(
        ['gggggg', 'gggggg', 'hggggg', 'gggggg', 'gggggg', 'gggggg'],
        [{ id: 'A', def: 'anchor', x: 3, y: 2, hp: Math.floor(ANCHOR_HP / 2) }],
      ),
    );
    const { state } = endTurn(b);
    expect(unitIn(state.battle!, 'A').intent).toMatchObject({ kind: 'line', drag: 2, both: true });
  });

  it('the AI values only what the chain catches: a Drowned in front of a house is −10', () => {
    // West: a beetle shields the house (−10). Anything else is worth more.
    const b = battleOf(
      board(
        ['gggggg', 'gggggg', 'hggggg', 'gggggg', 'gggggg', 'gggggg'],
        [
          { id: 'A', def: 'anchor', x: 3, y: 2 },
          { id: 'B', def: 'beetle', x: 1, y: 2, intent: null },
        ],
        1,
        [
          { id: 'wren', def: 'wren', x: 3, y: 5 },
          { id: 'osric', def: 'osric', x: 0, y: 0 },
          { id: 'hesper', def: 'hesper', x: 5, y: 0 },
        ],
      ),
    );
    // Bosses telegraph first, so the beetle still stands in the way when the Anchor picks.
    const { state } = endTurn(b);
    const a = unitIn(state.battle!, 'A');
    // East-west: the beetle (−10) and nothing. North-south: Wren is caught to the south (+6).
    expect(a.intent).toMatchObject({ kind: 'line', dir: 'N', both: true });
  });
});

describe('R-12.x the Choir', () => {
  it('sings flood on odd turns and frost on even turns', () => {
    for (const [turn, frost] of [
      [1, true], // ends turn 1: telegraphs turn 2
      [2, false],
    ] as const) {
      const b = battleOf(
        board(
          ['gggggg', 'gwwwgg', 'gggggg', 'gggggg', 'gggggg', 'gggggg'],
          [{ id: 'C', def: 'singer', x: 2, y: 1 }],
          turn,
        ),
      );
      const { state } = endTurn(b);
      const c = unitIn(state.battle!, 'C');
      expect(c.intent?.kind).toBe('flood');
      expect(Boolean(c.intent?.kind === 'flood' && c.intent.frost), `turn ${turn + 1}`).toBe(frost);
    }
  });

  it('frost: water becomes ice, not under a singer; a wright on that water freezes', () => {
    const b = battleOf(
      board(
        ['gggggg', 'gwwggg', 'gwwggg', 'gggggg', 'gggggg', 'gggggg'],
        [
          {
            id: 'C',
            def: 'singer',
            x: 1,
            y: 1,
            intent: { kind: 'flood', x: 1, y: 1, frost: true },
          },
        ],
        2,
        [
          { id: 'wren', def: 'wren', x: 2, y: 2 },
          { id: 'osric', def: 'osric', x: 5, y: 5 },
          { id: 'hesper', def: 'hesper', x: 4, y: 5 },
        ],
      ),
    );
    const { state, events } = endTurn(b);
    const t = state.battle!.tiles;
    expect(t[1 * 6 + 1]!.kind).toBe('water'); // the singer's own tile
    expect([t[1 * 6 + 2]!.kind, t[2 * 6 + 1]!.kind, t[2 * 6 + 2]!.kind]).toEqual([
      'ice',
      'ice',
      'ice',
    ]);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'freeze', unit: 'wren', cause: 'frost' }),
    );
  });

  it('frost does not hit houses; flood does', () => {
    const s = (frost: boolean) =>
      board(
        ['hggggg', 'gwgggg', ...BLANK.slice(2)],
        [{ id: 'C', def: 'singer', x: 1, y: 1, intent: { kind: 'flood', x: 0, y: 0, frost } }],
      );
    expect(endTurn(battleOf(s(true))).state.battle!.glass).toBe(5);
    expect(endTurn(battleOf(s(false))).state.battle!.glass).toBe(4);
  });

  it('the battle is won when the last singer falls', () => {
    const s = board(
      ['gggggg', 'gwwwgg', ...BLANK.slice(2)],
      [
        { id: 'C1', def: 'singer', x: 1, y: 1, hp: 2 },
        { id: 'C2', def: 'singer', x: 3, y: 1, hp: 2 },
      ],
      1,
      [
        { id: 'wren', def: 'wren', x: 2, y: 4 },
        { id: 'osric', def: 'osric', x: 5, y: 5 },
        { id: 'hesper', def: 'hesper', x: 4, y: 5 },
      ],
    );
    const r = rules.applyAction(startOf(s, 0), {
      type: 'ability',
      unit: 'wren',
      ability: 'bolt',
      x: 2,
      y: 1,
    });
    expect(r.state.battle!.phase).toBe('won');
  });
});

describe('the real boss maps', () => {
  for (const id of ['mill-dam', 'blowhole', 'still-pool']) {
    it(`${id}: a seeded random walk keeps preview equal to apply, to an end`, () => {
      for (let i = 0; i < 4; i++) {
        let state: GameState = {
          version: 1,
          run: null,
          battle: rules.newBattle(setupForMap(content, id, { seed: `${id}/${i}` })),
        };
        const rng = createRng(`walk/${id}/${i}`);
        for (let n = 0; n < 300; n++) {
          const ph = state.battle?.phase;
          if (ph === 'won' || ph === 'lost') break;
          const legal = rules.legalActions(state).filter((a) => a.type !== 'rewind');
          const a = legal[nextInt(rng, 0, legal.length - 1)]!;
          const p = rules.previewAction(state, a);
          const r = rules.applyAction(state, a);
          expect(JSON.stringify(p.events)).toBe(JSON.stringify(r.events));
          state = r.state;
        }
      }
    });
  }
});

describe('spawn knobs (bosstune): spawnCycle and spawnCap', () => {
  const at = (turn: number, spawnSchedule: number[], spawnCycle?: number[]) =>
    marksThisTurn({ turn, kind: 'boss', spawnSchedule, ...(spawnCycle ? { spawnCycle } : {}) });

  it('past the schedule a boss map repeats its last entry, or its cycle if it has one', () => {
    expect([1, 2, 3, 4, 5].map((t) => at(t, [1]))).toEqual([1, 1, 1, 1, 1]);
    expect([1, 2, 3, 4, 5].map((t) => at(t, [1, 1, 0]))).toEqual([1, 1, 0, 0, 0]);
    // A Drowned every other turn, after two early ones.
    expect([1, 2, 3, 4, 5, 6].map((t) => at(t, [1, 1], [0, 1]))).toEqual([1, 1, 0, 1, 0, 1]);
    expect([1, 2, 3, 4, 5, 6, 7].map((t) => at(t, [1], [1, 1, 0]))).toEqual([1, 1, 1, 0, 1, 1, 0]);
    // Regular battles never repeat anything.
    expect(marksThisTurn({ turn: 6, kind: 'battle', spawnSchedule: [1, 1, 1, 1] })).toBe(0);
  });

  it('the cap counts living non-boss Drowned and placed marks; bosses never count', () => {
    const b = battleOf(
      board(BLANK, [
        { id: 'A', def: 'anchor', x: 3, y: 2 },
        { id: 'B', def: 'beetle', x: 0, y: 0 },
      ]),
    );
    b.spawnZone = [1, 2, 3, 4, 5].map((x) => ({ x, y: 0 }));
    b.enemyPool = [{ def: 'beetle', weight: 1 }];
    b.spawnSchedule = [3];
    b.spawnCap = 2;
    placeSpawnMarks(ctxOf(b));
    expect(b.spawns).toHaveLength(1); // the beetle is 1 of 2
    placeSpawnMarks(ctxOf(b));
    expect(b.spawns).toHaveLength(1); // the mark counts too
    b.spawns = [];
    b.units = b.units.filter((u) => u.id !== 'B');
    placeSpawnMarks(ctxOf(b));
    expect(b.spawns).toHaveLength(2);
  });

  it("a map's cap is carried into its battle (blowhole)", () => {
    const m = content.maps.blowhole!;
    expect(m.spawnCap).toBe(1);
    const s0 = rules.newBattle(setupForMap(content, 'blowhole', { seed: 'cap' }));
    expect(s0.spawnCap).toBe(1);
  });
});

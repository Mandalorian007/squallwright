// Gale Cliffs and Rime Fens (regions lane): the region entries and one invariant per map for the
// idea its blurb promises, so a later edit can't quietly take the lesson out of a board.

import { describe, expect, test } from 'vitest';
import { createRules } from '../rules';
import { createRng, nextFloat, type RngState } from '../rules/rng';
import type { Action, BattleState, GameState, Preview, RulesApi } from '../rules/types';
import { loadContent, mapStats } from './index';
import type { MapEntry } from './types';

const content = loadContent();
const map = (id: string): MapEntry => {
  const m = content.maps[id];
  if (!m) throw new Error(`no map ${id}`);
  return m;
};
const at = (m: MapEntry, x: number, y: number): string => m.rows[y]?.[x] ?? 'off';
const near = (x: number, y: number): [number, number][] => [
  [x, y - 1],
  [x + 1, y],
  [x, y + 1],
  [x - 1, y],
];

/**
 * Where a unit pushed one tile from (x, y) in (dx, dy) ends up, by terrain alone (R-6: ice slides
 * on, chasm falls, rock and houses stop it before the tile, the edge stops it).
 */
function pushEnd(m: MapEntry, x: number, y: number, dx: number, dy: number): string {
  let cx = x;
  let cy = y;
  for (;;) {
    const t = at(m, cx + dx, cy + dy);
    if (t === 'off') return 'edge';
    if (t === 'r' || t === 'M') return 'rock';
    if (t === 'h') return 'house';
    cx += dx;
    cy += dy;
    if (t === 'c') return 'fall';
    if (t !== 'i') return t;
  }
}

const REGIONS = {
  'gale-cliffs': {
    boss: 'blowhole',
    bossDef: 'anchor',
    bosses: 1,
    deck: { rain: 2, gust: 5, frost: 1 },
  },
  'rime-fens': {
    boss: 'still-pool',
    bossDef: 'singer',
    bosses: 3,
    deck: { rain: 2, gust: 2, frost: 4 },
  },
} as const;

describe('the new regions (D-013)', () => {
  for (const [id, want] of Object.entries(REGIONS)) {
    test(`${id}: 1 battle (D-032) drawn from its pool (regions2), a boss map and a three-card deck`, () => {
      const r = content.regions[id]!;
      expect(r).toMatchObject({ order: 'free', battles: 1, bossMap: want.boss });
      // change27: the pool is every battle map of the region (a new map file joins it).
      const own = Object.values(content.maps).filter((m) => m.region === id && m.kind === 'battle');
      expect([...r.mapPool].sort()).toEqual(own.map((m) => m.id).sort());
      expect(r.mapPool.length).toBeGreaterThanOrEqual(5);
      expect(Object.fromEntries(r.deck.map((d) => [d.kind, d.count]))).toEqual(want.deck);
      for (const mid of r.mapPool) expect(map(mid)).toMatchObject({ region: id, kind: 'battle' });
    });
    test(`${id}: the boss map is the region's own boss on new terrain (M3, bosses lane)`, () => {
      const b = map(want.boss);
      expect(b).toMatchObject({ region: id, kind: 'boss', turnLimit: 0 });
      expect(b.units.filter((u) => u.def === 'maelstrom')).toHaveLength(0);
      expect(b.units.filter((u) => u.def === want.bossDef)).toHaveLength(want.bosses);
      expect(b.rows.join('/')).not.toBe(map('the-eye').rows.join('/'));
    });
  }

  test('Gale Cliffs leans on shellbacks; Rime Fens on tidecallers; no Siphon anywhere (D-032)', () => {
    const pool = (id: string) => content.regions[id]!.enemyPool.map((e) => e.def);
    expect(pool('gale-cliffs')).toContain('shellback');
    expect(pool('rime-fens')).toContain('tidecaller');
    for (const id of Object.keys(content.regions)) expect(pool(id), id).not.toContain('siphon');
  });

  test('every new map is distinct and phone-sized (D-014: at most 9 Drowned a battle)', () => {
    const ids = Object.entries(REGIONS).flatMap(([id, r]) => [
      ...content.regions[id]!.mapPool,
      r.boss,
    ]);
    expect(new Set(ids.map((id) => map(id).rows.join('/'))).size).toBe(ids.length);
    for (const id of ids) {
      const s = mapStats(map(id));
      if (map(id).kind === 'battle') expect(s.drowned + s.spawns, id).toBeLessThanOrEqual(9);
      expect(s.deploy, id).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('Gale Cliffs: each map is about the wind and the edge', () => {
  test('sea-wall: the east side is cliff, and two houses stand on its edge', () => {
    const m = map('sea-wall');
    for (let y = 0; y < 8; y++) expect(at(m, 7, y), `row ${y}`).toBe('c');
    const onEdge = [
      [6, 1],
      [6, 5],
    ] as const;
    for (const [x, y] of onEdge) {
      expect(at(m, x, y)).toBe('h');
      expect(at(m, x + 1, y)).toBe('c');
    }
  });

  test('the-stair: the gorge is crossed only on two one-tile stairs with a drop either side', () => {
    const m = map('the-stair');
    for (const y of [2, 3]) {
      const open = [...m.rows[y]!].flatMap((t, x) => (t === 'c' ? [] : [x]));
      expect(open).toEqual([2, 6]);
      for (const x of open) {
        expect(pushEnd(m, x, y, 1, 0)).toBe('fall');
        expect(pushEnd(m, x, y, -1, 0)).toBe('fall');
      }
    }
  });

  test('windbreak: a stone wall with two gaps stands between the spawns and the houses', () => {
    const m = map('windbreak');
    const wall = [...m.rows[2]!].flatMap((t, x) => ('rM'.includes(t) ? [] : [x]));
    expect(wall).toEqual([2, 5]);
    expect(m.spawnZone.every((s) => s.y < 2)).toBe(true);
    expect(m.rows.slice(0, 2).join('')).not.toContain('h');
  });

  test('needles: lone holes all over the board, each one a fall from any side', () => {
    const m = map('needles');
    const holes: [number, number][] = [];
    m.rows.forEach((r, y) => {
      [...r].forEach((t, x) => {
        if (t === 'c') holes.push([x, y]);
      });
    });
    expect(holes.length).toBeGreaterThanOrEqual(6);
    for (const [x, y] of holes)
      for (const [nx, ny] of near(x, y)) expect(at(m, nx, ny), `(${x},${y})`).not.toBe('c');
  });

  test('the-light: the lighthouse is reached only by its neck, and the neck is a fall', () => {
    const m = map('the-light');
    expect(at(m, 1, 1)).toBe('h');
    const ways = near(1, 1).filter(([x, y]) => 'gdwi'.includes(at(m, x, y)));
    expect(ways).toEqual([[1, 2]]);
    expect(pushEnd(m, 1, 2, -1, 0)).toBe('fall');
    expect(pushEnd(m, 1, 2, 1, 0)).toBe('fall');
  });

  test('hook-gully: a one-tile crack north to south with one crossing, a Harpooner to start', () => {
    const m = map('hook-gully');
    const crossings = m.rows.flatMap((r, y) => (r[4] === 'c' ? [] : [y]));
    expect(crossings).toEqual([3]);
    for (let y = 0; y < 8; y++) {
      if (y === 3) continue;
      // A Drowned beside the crack falls when pushed into it; the crack is one tile wide.
      if ('gw'.includes(at(m, 3, y))) expect(pushEnd(m, 3, y, 1, 0), `row ${y}`).toBe('fall');
      expect(at(m, 3, y)).not.toBe('c');
      expect(at(m, 5, y)).not.toBe('c');
    }
    // Houses on both sides, so both banks matter.
    const houses = m.rows.flatMap((r, y) => [...r].flatMap((t, x) => (t === 'h' ? [[x, y]] : [])));
    expect(houses.some(([x]) => x! < 4) && houses.some(([x]) => x! > 4)).toBe(true);
    expect(m.units.some((u) => u.def === 'harpooner' && u.x > 4)).toBe(true);
  });

  test('the-spit: every house is on the spit, and a sideways push off its edge is a fall', () => {
    const m = map('the-spit');
    for (let y = 3; y < 7; y++) {
      expect(pushEnd(m, 2, y, -1, 0), `row ${y} west`).toBe('fall');
      expect(pushEnd(m, 5, y, 1, 0), `row ${y} east`).toBe('fall');
    }
    m.rows.forEach((r, y) => {
      [...r].forEach((t, x) => {
        if (t === 'h') expect(y >= 3 && x >= 2 && x <= 5, `house (${x},${y})`).toBe(true);
      });
    });
    expect(m.units.some((u) => u.def === 'harpooner')).toBe(true);
  });

  test('the-lip: the north row is a drop and every spawn stands on the lip beside it', () => {
    const m = map('the-lip');
    expect(m.rows[0]).toBe('cccccccc');
    for (const s of m.spawnZone) {
      expect(s.y).toBe(1);
      expect(pushEnd(m, s.x, s.y, 0, -1)).toBe('fall');
    }
    expect(m.rows.slice(0, 4).join('')).not.toContain('h');
  });

  test('blowhole: cliffs on the edges, the Anchor in the middle, a house on one chain line', () => {
    const m = map('blowhole');
    const boss = m.units.find((u) => u.def === 'anchor')!;
    expect(mapStats(m).chasm).toBeGreaterThanOrEqual(6);
    // The chain runs west along the Anchor's top row: the house there must be blocked each turn.
    expect(at(m, boss.x - 2, boss.y)).toBe('h');
    expect(at(m, boss.x - 1, boss.y)).toBe('g');
  });
});

describe('Rime Fens: each map is about frost, ice and freezing', () => {
  test('lantern-mere: the houses stand on isles in open water', () => {
    const m = map('lantern-mere');
    expect(mapStats(m).water).toBeGreaterThanOrEqual(20);
    for (const [x, y] of [
      [2, 2],
      [5, 3],
    ] as const) {
      expect(at(m, x, y)).toBe('h');
      for (const [nx, ny] of near(x, y)) expect(at(m, nx, ny)).toBe('w');
    }
  });

  test('ice-road: a push along either lane skates to a rock or off the cliff', () => {
    const m = map('ice-road');
    for (const y of [2, 5]) {
      expect(m.rows[y]!.slice(1, 7)).toBe('iiiiii');
      const ends = [pushEnd(m, 1, y, 1, 0), pushEnd(m, 6, y, -1, 0)].sort();
      expect(ends, `row ${y}`).toEqual(['fall', 'rock']);
    }
  });

  test('floodmeadow: dry ground and two Tidecallers to start', () => {
    const m = map('floodmeadow');
    expect(mapStats(m).ground).toBeGreaterThanOrEqual(50);
    expect(m.units.filter((u) => u.def === 'tidecaller')).toHaveLength(2);
  });

  test('reed-maze: three channels, each cut by ice plugs', () => {
    const m = map('reed-maze');
    for (const y of [1, 3, 5]) {
      const row = m.rows[y]!;
      expect(row, `row ${y}`).toContain('i');
      expect(row.split('i').filter((s) => s.includes('w')).length).toBeGreaterThanOrEqual(2);
    }
  });

  test('black-ice: a push toward the middle from the shore skates into the hole', () => {
    const m = map('black-ice');
    expect(pushEnd(m, 0, 3, 1, 0)).toBe('fall');
    expect(pushEnd(m, 7, 4, -1, 0)).toBe('fall');
    expect(pushEnd(m, 3, 1, 0, 1)).toBe('fall');
    expect(m.rows.slice(0, 6).join('')).not.toContain('h'); // the houses wait south of the pond
  });

  test('skating-pond: an ice sheet walled by rocks, so a push on it skates into the stones', () => {
    const m = map('skating-pond');
    for (let y = 2; y <= 4; y++)
      for (let x = 2; x <= 5; x++) {
        expect(at(m, x, y)).toBe('i');
        expect(pushEnd(m, x, y, 1, 0), `(${x},${y}) east`).toBe('rock');
        expect(pushEnd(m, x, y, -1, 0), `(${x},${y}) west`).toBe('rock');
      }
    expect(m.units.some((u) => u.def === 'raker')).toBe(true);
  });

  test('the-row: three houses wall to wall, so one Raker sweep in front would hit them all', () => {
    const m = map('the-row');
    const houses = m.rows.flatMap((r, y) => [...r].flatMap((t, x) => (t === 'h' ? [[x, y]] : [])));
    expect(houses).toEqual([
      [2, 6],
      [3, 6],
      [4, 6],
    ]);
    expect(m.units.some((u) => u.def === 'raker')).toBe(true);
    expect(m.enemyPool?.find((e) => e.def === 'raker')?.weight).toBeGreaterThanOrEqual(2);
  });

  test('still-pool: the Choir stands in the pool; two singers share water, one stands apart', () => {
    const m = map('still-pool');
    const singers = m.units.filter((u) => u.def === 'singer');
    for (const u of singers) expect(at(m, u.x, u.y), `(${u.x},${u.y})`).toBe('w');
    const [a, b] = singers;
    expect(a!.y).toBe(b!.y);
    for (let x = a!.x; x <= b!.x; x++) expect(at(m, x, a!.y)).toBe('w');
    expect(mapStats(m).ice).toBeGreaterThanOrEqual(4);
  });
});

// --- The route (R-14.1, D-024) -----------------------------------------------------------------

/** A seed the greedy test player wins a whole run with (see the whole-run test). */
const WINNING_SEED = 'route-1';

describe('the run route: three free regions, then the Bay', () => {
  const rules = createRules(content);
  const regions = Object.values(content.regions);
  const free = regions.filter((r) => r.order === 'free').map((r) => r.id);

  test('the Drowned Bay is last: no battles, the Eye as its final, and listed last', () => {
    const bay = content.regions['drowned-bay']!;
    expect(bay).toMatchObject({ order: 'last', battles: 0, mapPool: [], bossMap: 'the-eye' });
    expect(map('the-eye')).toMatchObject({ region: 'drowned-bay', kind: 'final' });
    expect(regions.filter((r) => r.order === 'last').map((r) => r.id)).toEqual(['drowned-bay']);
    expect(regions.at(-1)!.id).toBe('drowned-bay');
  });

  test('every free region ends at a boss, never the final, so a run goes on after it', () => {
    expect(free.sort()).toEqual(['gale-cliffs', 'reedwater', 'rime-fens']);
    for (const id of free) {
      const r = content.regions[id]!;
      // D-032: one fight and a boss; flow15: the Reedwater teaches over three (9 fights a run).
      expect(r.battles, id).toBe(id === 'reedwater' ? 3 : 1);
      expect(map(r.bossMap), id).toMatchObject({ region: id, kind: 'boss' });
    }
    const finals = Object.values(content.maps).filter((m) => m.kind === 'final');
    expect(finals.map((m) => m.id)).toEqual(['the-eye']);
  });

  test('every free region can be chosen first, and the Bay only once all three are held', () => {
    const run = rules.newRun({ seed: 'route', mode: 'standard', date: null });
    const open = (s: GameState) =>
      rules
        .legalActions(s)
        .flatMap((a) => (a.type === 'chooseRegion' ? [a.region] : []))
        .sort();
    expect(open(run)).toEqual([...free].sort());
    // Mark regions held one by one (as the run would after each boss): the Bay opens last.
    const s = structuredClone(run);
    for (const [i, id] of free.entries()) {
      s.run!.regionsDone.push(id);
      const left = free.slice(i + 1).sort();
      expect(open(s)).toEqual(left.length > 0 ? left : ['drowned-bay']);
    }
  });

  test('every region has a blurb, a boss name and a place on the valley map', () => {
    for (const r of regions) {
      expect(r.blurb, r.id).toMatch(/^[A-Z].*\.$/);
      const t = content.text.regions[r.id]!;
      expect(t.boss, r.id).toBeTruthy();
      expect(t.at, r.id).toBeTruthy();
    }
  });

  test('the Reedwater boss is the Dredger north of the leat, with the Drowned wading in behind', () => {
    const m = map('mill-dam');
    expect(m).toMatchObject({ region: 'reedwater', kind: 'boss', turnLimit: 0 });
    expect(m.units.filter((u) => u.def === 'dredger')).toHaveLength(1);
    expect(m.rows[4]).toBe('gwwwwwwg'); // the leat, one line of water across the board
    const boss = m.units.find((u) => u.def === 'dredger')!;
    // The Dredger starts north of the leat, a move away from wading into it.
    expect(boss.y).toBeLessThan(4);
    // The Drowned surface every turn while the Dredger lives (R-12.1x, tuned for D-022).
    expect(m.spawnSchedule).toEqual([1]);
  });

  test('a whole run through the rules reaches won (the route has a way through)', () => {
    // One fixed seed that this greedy one-ply player wins with. It never rearranges its deploy,
    // and the real bosses bite (D-022), so most seeds lose and a search here was slow and moved
    // with every content change. If a change to maps, units or balance makes this seed lose, find
    // a new one: loop `playRun(rules, `route-${i}`)` over i from 0 until `run.stage` is 'won',
    // and put that seed here. If no seed in a few hundred wins, the route may have no way
    // through, and that is the failure this test is for.
    const end = playRun(rules, WINNING_SEED);
    expect(end.run!.stage).toBe('won');
    expect(end.run!.regionsDone).toEqual(expect.arrayContaining([...free, 'drowned-bay']));
    expect(end.run!.totals.battlesWon).toBe(9);
  }, 10_000);
});

/**
 * A small greedy player, the controller bot's method in miniature (content tests may not import
 * the controller, scripts/check-boundaries.mjs rule 8): take the best ability by its preview and
 * the coming turn's forecast; else move a wright to where an ability scores best (a few sampled
 * moves); else end the turn. Run screens: the first region, then continue, then an upgrade.
 */
function playRun(rules: RulesApi, seed: string): GameState {
  let s = rules.newRun({ seed, mode: 'standard', date: null });
  const rng = createRng(`player/${seed}`);
  for (let n = 0; n < 6000; n++) {
    const stage = s.run!.stage;
    if (stage === 'won' || stage === 'lost') break;
    const a = choose(rules, s, rng);
    if (!a) break;
    s = rules.applyAction(s, a).state;
  }
  return s;
}

function threat(rules: RulesApi, s: GameState): number {
  if (s.battle?.phase !== 'player') return 0;
  const f = rules.forecastTurn(s);
  const lost = f.state.battle?.phase === 'lost' ? 1000 : 0;
  return 25 * f.summary.housesHit + 6 * f.summary.wrightDamage + 40 * f.summary.wrightsDown + lost;
}

function value(before: BattleState, p: Preview): number {
  const side = new Map(before.units.map((u) => [u.id, u.side]));
  let hurt = 0;
  for (const e of p.events)
    if (e.type === 'damage' && side.get(e.unit) === 'drowned') hurt += e.hpBefore - e.hpAfter;
  const lost = p.state.battle?.phase === 'lost' ? 1000 : 0;
  const t = p.summary;
  return (
    10 * t.kills + 2 * hurt - 25 * t.housesHit - 6 * t.wrightDamage - 40 * t.wrightsDown - lost
  );
}

function bestAbility(rules: RulesApi, s: GameState, legal: Action[]): [Action, number] | null {
  const b = s.battle!;
  const base = threat(rules, s);
  let best: [Action, number] | null = null;
  for (const a of legal) {
    if (a.type !== 'ability') continue;
    // A frozen boss takes no bolts: never Rime a size-2 unit while Wren can still act.
    if (a.ability === 'rime') {
      const hit = b.units.find(
        (u) => u.size === 2 && u.x <= a.x && a.x < u.x + 2 && u.y <= a.y && a.y < u.y + 2,
      );
      const wren = b.units.find((u) => u.id === 'wren');
      if (hit && wren && !wren.acted) continue;
    }
    const p = rules.previewAction(s, a);
    const score = value(b, p) + base - threat(rules, p.state);
    if (score > 0 && (!best || score > best[1])) best = [a, score];
  }
  return best;
}

function choose(rules: RulesApi, s: GameState, rng: RngState): Action | null {
  const legal = rules.legalActions(s);
  const first = (type: Action['type']) => legal.find((a) => a.type === type) ?? null;
  const b = s.battle;
  if (s.run!.stage !== 'battle' || !b) {
    return (
      first('chooseRegion') ??
      first('continue') ??
      first('mendGlass') ??
      first('pickUpgrade') ??
      first('skipUpgrade') ??
      legal[0] ??
      null
    );
  }
  if (b.phase === 'deploy') return first('confirmDeploy') ?? legal[0] ?? null;
  const now = bestAbility(rules, s, legal);
  if (now) return now[0];
  for (const id of ['wren', 'osric', 'hesper']) {
    const moves = legal.filter((a) => a.type === 'move' && a.unit === id);
    if (moves.length === 0) continue;
    const base = threat(rules, s);
    const hp = b.units.find((u) => u.id === id)?.hp ?? 0;
    let best: [Action, number] | null = null;
    for (let i = 0; i < 4; i++) {
      const m = moves[Math.floor(nextFloat(rng) * moves.length)]!;
      if (m.type !== 'move') continue;
      const p = rules.previewAction(s, m);
      const next = rules.legalActions(p.state).filter((a) => a.type === 'ability' && a.unit === id);
      const block = hp > 1 && b.spawns.some((k) => k.x === m.x && k.y === m.y) ? 8 : 0;
      const own = value(b, p) + base - threat(rules, p.state) + block;
      const score = own + (bestAbility(rules, p.state, next)?.[1] ?? 0) + nextFloat(rng) * 0.01;
      if (!best || score > best[1]) best = [m, score];
    }
    if (best) return best[0];
  }
  return first('endTurn') ?? legal[0] ?? null;
}

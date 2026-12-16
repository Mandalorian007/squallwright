// Gale Cliffs and Rime Fens (regions lane): the region entries and one invariant per map for the
// idea its blurb promises, so a later edit can't quietly take the lesson out of a board.

import { describe, expect, test } from 'vitest';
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
const DIRS: [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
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
    pool: ['sea-wall', 'the-stair', 'windbreak', 'needles', 'the-light'],
    deck: { rain: 2, gust: 5, frost: 1, squall: 2, fog: 1, calm: 2 },
  },
  'rime-fens': {
    boss: 'still-pool',
    pool: ['lantern-mere', 'ice-road', 'floodmeadow', 'reed-maze', 'black-ice'],
    deck: { rain: 2, gust: 2, frost: 4, squall: 1, fog: 2, calm: 2 },
  },
} as const;

describe('the new regions (D-013)', () => {
  for (const [id, want] of Object.entries(REGIONS)) {
    test(`${id}: 2 battles from a pool of 5, a boss map and the R-9.6 deck`, () => {
      const r = content.regions[id]!;
      expect(r).toMatchObject({ order: 'free', battles: 2, bossMap: want.boss });
      expect(r.mapPool).toEqual(want.pool);
      expect(Object.fromEntries(r.deck.map((d) => [d.kind, d.count]))).toEqual(want.deck);
      for (const mid of r.mapPool) expect(map(mid)).toMatchObject({ region: id, kind: 'battle' });
    });
    test(`${id}: the boss map is the Maelstrom on new terrain (stand-in until M3)`, () => {
      const b = map(want.boss);
      expect(b).toMatchObject({ region: id, kind: 'boss', turnLimit: 0 });
      expect(b.units.filter((u) => u.def === 'maelstrom')).toHaveLength(1);
      expect(b.rows.join('/')).not.toBe(map('the-eye').rows.join('/'));
    });
  }

  test('Gale Cliffs leans on shellbacks; Rime Fens on siphons and tidecallers (design.md)', () => {
    const pool = (id: string) => content.regions[id]!.enemyPool.map((e) => e.def);
    expect(pool('gale-cliffs')).toContain('shellback');
    expect(pool('rime-fens')).toEqual(expect.arrayContaining(['siphon', 'tidecaller']));
  });

  test('every new map is distinct and phone-sized (D-014: at most 9 Drowned a battle)', () => {
    const ids = Object.values(REGIONS).flatMap((r) => [...r.pool, r.boss]);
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

  test('blowhole: cliffs on the edges and the mouth in the middle, houses out of its ring', () => {
    const m = map('blowhole');
    const boss = m.units.find((u) => u.def === 'maelstrom')!;
    expect(mapStats(m).chasm).toBeGreaterThanOrEqual(6);
    m.rows.forEach((r, y) => {
      [...r].forEach((t, x) => {
        if (t !== 'h') return;
        const ring = x >= boss.x - 1 && x <= boss.x + 2 && y >= boss.y - 1 && y <= boss.y + 2;
        expect(ring, `house (${x},${y})`).toBe(false);
      });
    });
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

  test('still-pool: the ring is ice, so a push toward the mouth from the moat skates in', () => {
    const m = map('still-pool');
    const boss = m.units.find((u) => u.def === 'maelstrom')!;
    for (let y = boss.y - 1; y <= boss.y + 2; y++)
      for (let x = boss.x - 1; x <= boss.x + 2; x++) {
        const inner = x >= boss.x && x <= boss.x + 1 && y >= boss.y && y <= boss.y + 1;
        if (!inner) expect(at(m, x, y), `(${x},${y})`).toBe('i');
      }
    for (const [dx, dy] of DIRS) {
      // From the moat tile two out from the mouth's edge, one push carries a unit to the mouth.
      const x = dx === 0 ? boss.x : dx > 0 ? boss.x + 3 : boss.x - 2;
      const y = dy === 0 ? boss.y : dy > 0 ? boss.y + 3 : boss.y - 2;
      expect(pushEnd(m, x, y, -dx, -dy), `from (${x},${y})`).toBe('g'); // footprint ground
    }
  });
});

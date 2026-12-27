import { describe, expect, test } from 'vitest';
import { GLASS_MAX } from '../rules/run';
import {
  DEFAULT_GLASS_MAX,
  FIRST_MAP,
  finalPage,
  loadContent,
  mapStats,
  recordPage,
  resultLine,
  SANDBOX_MAP,
  setupForMap,
} from './index';
import type { MapEntry } from './types';

const content = loadContent();
const maps = Object.values(content.maps);
const at = (m: MapEntry, x: number, y: number) => m.rows[y]?.[x];
const near = (x: number, y: number) => [
  [x + 1, y],
  [x - 1, y],
  [x, y + 1],
  [x, y - 1],
];

describe('numbers match docs/rules.md', () => {
  test('wrights: 3 HP, move 3, their abilities', () => {
    for (const id of ['wren', 'osric', 'hesper'] as const) {
      expect(content.units[id]).toMatchObject({ side: 'wright', hp: 3, move: 3, size: 1 });
    }
    expect(content.units.wren!.abilities).toEqual(['bolt']);
    expect(content.units.osric!.abilities).toEqual(['gust']);
    expect(content.units.hesper!.abilities).toEqual(['rime']);
  });

  test('the Drowned', () => {
    const u = content.units;
    expect(u.beetle).toMatchObject({ hp: 3, move: 3, attack: { kind: 'melee', damage: 1 } });
    expect(u.spitter).toMatchObject({
      hp: 3,
      move: 2,
      attack: { kind: 'lob', damage: 1, minRange: 2, maxRange: 4 },
    });
    expect(u.shellback).toMatchObject({ hp: 3, move: 2, armor: 2, braced: true });
    expect(u.shellback!.attack).toMatchObject({ kind: 'melee', damage: 2 });
    expect(u.siphon).toMatchObject({ hp: 2, move: 3, flier: true, drinksLightning: true });
    expect(u.tidecaller).toMatchObject({ hp: 2, move: 2, attack: { kind: 'flood', size: 2 } });
    expect(u.maelstrom).toMatchObject({ hp: 10, size: 2, boss: true, nextPhase: 'engine' });
    expect(u.engine).toMatchObject({ hp: 10, size: 2, boss: true, braced: true });
  });

  test('abilities (D-032, kit11): Bolt 3, Gust hurls 1-3 and slams for 3, Rime lances 1-4 (3 + shatter); Draft is retired', () => {
    expect(content.abilities.bolt).toMatchObject({ minRange: 1, maxRange: 4, damage: 3 });
    expect(content.abilities.gust).toMatchObject({
      style: 'hurl',
      damage: 3,
      minRange: 1,
      maxRange: 3,
    });
    expect(content.abilities.draft).toMatchObject({ damage: 1, size: 2, minRange: 2, maxRange: 4 });
    expect(content.abilities.rime).toMatchObject({
      style: 'lance',
      damage: 2,
      minRange: 1,
      maxRange: 4,
    });
  });

  test('upgrades: two per wright, one extra each (unlocks21); Osric’s first is Headwind (D-013)', () => {
    const ups = Object.values(content.upgrades);
    expect(ups.filter((u) => !u.extra)).toHaveLength(6);
    expect(
      ups
        .filter((u) => u.extra)
        .map((u) => u.wright)
        .sort(),
    ).toEqual(['hesper', 'osric', 'wren']);
    expect(content.upgrades.headwind!.name).toBe('Headwind');
  });

  // flow15: three short battles (one lesson each: Wren, Osric, Hesper), then the boss.
  test('Reedwater: 3 battles and a boss (flow15), a three-card deck', () => {
    const r = content.regions.reedwater!;
    expect(r).toMatchObject({ order: 'free', battles: 3, bossMap: 'mill-dam' });
    expect(r.mapPool.length).toBeGreaterThanOrEqual(r.battles);
    expect(r.mapPool[0]).toBe(FIRST_MAP);
    const deck = Object.fromEntries(r.deck.map((d) => [d.kind, d.count]));
    expect(deck).toEqual({ rain: 4, gust: 3, frost: 2 });
  });
});

describe('setupForMap', () => {
  test('builds a BattleSetup with the map’s own deck and spawn table', () => {
    const s = setupForMap(content, FIRST_MAP, { seed: 'abc' });
    expect(s).toMatchObject({ seed: 'abc', glassMax: 10, glass: 10, upgrades: [] });
    expect(s.map.id).toBe(FIRST_MAP);
    expect(s.deck).toEqual(content.maps[FIRST_MAP]!.deck);
    expect(s.enemyPool).toEqual([{ def: 'beetle', weight: 1 }]);
  });
  test('passes options through', () => {
    const s = setupForMap(content, 'weir', { seed: 'x', glass: 3, upgrades: ['arc'] });
    expect(s).toMatchObject({ glass: 3, upgrades: ['arc'] });
  });
  test('an unknown map fails loudly', () => {
    expect(() => setupForMap(content, 'atlantis', { seed: 'x' })).toThrow(RangeError);
  });
});

describe('each map teaches what it says', () => {
  test('millrace (map 1, the tutorial): the mill is reached only through water', () => {
    const m = content.maps.millrace!;
    const [mx, my] = [3, 2];
    expect(at(m, mx, my)).toBe('h');
    const open = near(mx, my).filter(([x, y]) => 'gdi'.includes(at(m, x!, y!) ?? 'r'));
    expect(open, 'every dry approach to the mill must be blocked').toEqual([]);
    expect(near(mx, my).some(([x, y]) => at(m, x!, y!) === 'w')).toBe(true);
  });
  test('millrace: the farm sits on the chasm edge, so a push is the answer', () => {
    const m = content.maps.millrace!;
    expect(at(m, 6, 6)).toBe('h');
    expect(at(m, 7, 6)).toBe('c');
  });
  test('millrace: a short first battle (D-014), beetles only', () => {
    const m = content.maps.millrace!;
    const total = m.units.length + m.spawnSchedule.reduce((a, b) => a + b, 0);
    expect(total).toBeLessThanOrEqual(7);
    expect(m.units.every((u) => u.def === 'beetle')).toBe(true);
  });
  test('reedbeds has wet ground; sluice has ice that runs to a chasm; the-cut has chasms', () => {
    expect(mapStats(content.maps.reedbeds!).wet).toBeGreaterThanOrEqual(8);
    const sluice = content.maps.sluice!;
    expect(sluice.rows.some((r) => /i+c/.test(r))).toBe(true);
    expect(mapStats(content.maps['the-cut']!).chasm).toBeGreaterThanOrEqual(4);
  });
  test('weir defends the most houses', () => {
    expect(mapStats(content.maps.weir!).houses).toBe(5);
  });
  test('the sandbox has every tile type and every regular Drowned', () => {
    const s = content.maps[SANDBOX_MAP]!;
    expect(s.dev).toBe(true);
    for (const ch of 'gdwicrMh') expect(s.rows.join('')).toContain(ch);
    const defs = new Set(s.units.map((u) => u.def));
    for (const d of ['beetle', 'spitter', 'shellback', 'siphon', 'tidecaller']) {
      expect(defs.has(d)).toBe(true);
    }
  });
});

describe('map stats', () => {
  test('prints counts per map and keeps battles phone-sized (D-014)', () => {
    const rows = maps.map(mapStats);
    console.table(
      rows.map(({ id, houses, water, wet, ice, chasm, rock, deploy, drowned, spawns }) => ({
        id,
        houses,
        water,
        wet,
        ice,
        chasm,
        rock,
        deploy,
        drowned,
        spawns,
      })),
    );
    for (const s of rows) {
      expect(s.houses).toBeGreaterThanOrEqual(2);
      expect(s.houses).toBeLessThanOrEqual(5);
      const map = content.maps[s.id]!;
      if (map.kind === 'battle') expect(s.drowned + s.spawns, s.id).toBeLessThanOrEqual(9);
    }
  });
  test('no two maps share a layout', () => {
    const layouts = new Set(maps.map((m) => m.rows.join('/')));
    expect(layouts.size).toBe(maps.length);
  });
});

describe('run words', () => {
  test('resultLine is stable per seed and covers the lines', () => {
    const t = content.text;
    expect(resultLine(t, 'won', 'abc')).toBe(resultLine(t, 'won', 'abc'));
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) seen.add(resultLine(t, 'lost', `seed-${i}`));
    expect(seen.size).toBe(t.results.lost.length);
    for (const l of seen) expect(t.results.lost).toContain(l);
  });

  test('recordPage follows the order found, clamped', () => {
    const t = content.text;
    expect(recordPage(t, 1)).toBe(t.records[0]);
    expect(recordPage(t, 3)).toBe(t.records[2]);
    expect(recordPage(t, 0)).toBe(t.records[0]);
    expect(recordPage(t, 9)).toBe(t.records[2]);
    // The fourth page is the final's, never a region boss's.
    expect(finalPage(t)).toBe(t.records[3]);
  });

  test('every ability and upgrade has its HUD lines', () => {
    for (const a of Object.values(content.abilities)) {
      expect(a.action.split(' ').length).toBeLessThanOrEqual(6);
      expect(a.effect).toMatch(/\.$/);
    }
    for (const u of Object.values(content.upgrades)) expect(u.effect).toMatch(/\.$/);
  });

  test('every region in regions.json has an intro', () => {
    for (const id of Object.keys(content.regions)) expect(content.text.regions[id]).toBeDefined();
  });
});

describe('setupForMap hearts (D-032)', () => {
  test("a battle with no run starts on the rules' full hearts", () => {
    expect(DEFAULT_GLASS_MAX).toBe(GLASS_MAX);
    const s = setupForMap(loadContent(), SANDBOX_MAP, { seed: 'x' });
    expect(s.glassMax).toBe(GLASS_MAX);
    expect(s.glass).toBe(GLASS_MAX);
  });
});

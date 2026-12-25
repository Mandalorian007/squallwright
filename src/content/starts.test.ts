// Hero starts (length12, critic11): no hero may start where turn 1 can push or kill them before
// the player has done anything. critic11 began Gale battle 1 with a wright on a wind band one
// tile from a chasm: a "Falls!" chip on a hero before the first tap.
//
// Starts are chosen, not fixed: the map lists deploy tiles and auto-deploy (D-032,
// `autoDeployTiles` in src/rules/battle.ts) picks three of them. So every deploy tile must be
// safe, whichever three are picked and whichever way the first Gust card blows.

import { describe, expect, test } from 'vitest';
import { createRules } from '../rules';
import type { GameState } from '../rules/types';
import { loadContent } from './index';
import type { MapEntry } from './types';

const content = loadContent();
const rules = createRules(content);
const maps = Object.values(content.maps) as MapEntry[];
const at = (m: MapEntry, x: number, y: number): string => m.rows[y]?.[x] ?? 'off';
const DIRS: [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/** Where a wright pushed one tile from (x, y) ends up, by terrain alone (R-6; ice slides on). */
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

describe('hero starts', () => {
  test.each(maps.map((m) => [m.id, m] as const))(
    '%s: no deploy tile is a hazard or one wind push from a chasm or water',
    (_id, m) => {
      const bad: string[] = [];
      for (const p of m.deploy) {
        const here = at(m, p.x, p.y);
        if (here !== 'g' && here !== 'd') bad.push(`(${p.x},${p.y}) stands on "${here}"`);
        for (const [dx, dy] of DIRS) {
          const end = pushEnd(m, p.x, p.y, dx, dy);
          if (end === 'fall' || end === 'w')
            bad.push(
              `(${p.x},${p.y}) pushed ${dx},${dy} ends in ${end === 'w' ? 'water' : 'a chasm'}`,
            );
        }
      }
      expect(bad).toEqual([]);
    },
  );

  test.each(maps.map((m) => [m.id, m] as const))(
    '%s: deploy tiles are not crammed (no 2x2 block of them, 4+ rows or columns spanned)',
    (_id, m) => {
      const has = (x: number, y: number) => m.deploy.some((p) => p.x === x && p.y === y);
      const blocks = m.deploy.filter(
        (p) => has(p.x + 1, p.y) && has(p.x, p.y + 1) && has(p.x + 1, p.y + 1),
      );
      expect(blocks, 'a 2x2 block of deploy tiles').toEqual([]);
      const xs = m.deploy.map((p) => p.x);
      const ys = m.deploy.map((p) => p.y);
      const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      expect(span, 'the deploy tiles span').toBeGreaterThanOrEqual(3);
    },
  );

  // The rules' own check of the same promise: auto-deploy, then end turn 1 at once (the forecast).
  // No wright falls, drowns or goes down, on any seed tried.
  test.each(maps.map((m) => [m.id, m] as const))(
    '%s: ending turn 1 untouched never drops or downs a hero (20 seeds)',
    (_id, m) => {
      const bad: string[] = [];
      for (let i = 1; i <= 20; i++) {
        const b = rules.newBattle({
          map: m,
          seed: `starts/${i}`,
          glass: 7,
          glassMax: 7,
          upgrades: [],
        });
        const g = rules.autoDeploy({ version: 1, run: null, battle: b } as GameState);
        const wrights = new Set(
          g.battle?.units.filter((u) => u.side === 'wright').map((u) => u.id) ?? [],
        );
        const f = rules.forecastTurn(g);
        for (const e of f.events) {
          if ((e.type === 'fall' || e.type === 'death') && wrights.has(e.unit))
            bad.push(`seed ${i}: ${e.unit} ${e.type}`);
        }
      }
      expect(bad).toEqual([]);
    },
  );
});

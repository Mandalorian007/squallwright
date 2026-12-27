// flow23 (panel23 #8): every map's start shows every hero. Battle 3 (Reedbeds) began with the
// three heroes in a clump at the left tip, Osric hidden behind Hesper and Wren.
//
// The board is drawn as a 45° diamond: x runs down-right, y down-left, and the camera looks from
// the near (bottom) corner. So a thing on the tile one step nearer the camera (x+1, y+1, or both)
// is drawn over the lower part of the tile behind it. A hero straight in front (x+1, y+1) hides
// the body of the hero behind; heroes half in front on both sides box one in; and a clump of three
// in a line (Reedbeds) hides the middle one. A hill straight in front hides a hero too. The starts
// are what auto-deploy picks (D-032), with the full party and the tutorial's pair.
//
// The camera half (every tile, spawn mark and move tile on screen at 390x844, 375x667 and
// 844x390) is tests/e2e/flow23-fit.spec.ts. It holds for every map because the frame depends only
// on the board's size, and every map is 8x8 (checked here).

import { describe, expect, test } from 'vitest';
import { createRules } from '../rules';
import type { GameState, WrightId } from '../rules/types';
import { loadContent } from './index';
import type { MapEntry } from './types';

const content = loadContent();
const rules = createRules(content);
const maps = Object.values(content.maps) as MapEntry[];
/**
 * Tiles drawn tall enough to hide a hero standing just behind them. A house or a rock is drawn
 * lower than a hero's knees one tile in front at the board's pitch (measured on 390x844
 * screenshots), so only a hill counts.
 */
const TALL = new Set(['M']);
const PARTIES: WrightId[][] = [
  ['wren', 'osric', 'hesper'],
  ['wren', 'osric'],
];

function startOf(m: MapEntry, roster: WrightId[]) {
  const b = rules.newBattle({
    map: m,
    seed: 'visible/1',
    glass: 7,
    glassMax: 7,
    upgrades: [],
    roster,
  });
  const g = rules.autoDeploy({ version: 1, run: null, battle: b } as GameState);
  return g.battle!;
}

describe('map starts: every hero visible', () => {
  test('every map is 8x8 (the camera fit is checked per board size)', () => {
    for (const m of maps) {
      expect(m.rows.length, m.id).toBe(8);
      for (const r of m.rows) expect(r.length, m.id).toBe(8);
    }
  });

  test.each(maps.map((m) => [m.id, m] as const))(
    '%s: no hero starts behind another hero or a tall prop',
    (_id, m) => {
      const bad: string[] = [];
      for (const party of PARTIES) {
        const b = startOf(m, party);
        const heroes = b.units.filter((u) => u.side === 'wright');
        const tall = (x: number, y: number) => TALL.has(m.rows[y]?.[x] ?? '');
        const hero = (x: number, y: number) => heroes.find((o) => o.x === x && o.y === y);
        for (const h of heroes) {
          // Straight in front: a hero or a prop there covers the whole body.
          const front = hero(h.x + 1, h.y + 1);
          if (front) bad.push(`${h.id} (${h.x},${h.y}) is behind ${front.id}`);
          else if (tall(h.x + 1, h.y + 1))
            bad.push(`${h.id} (${h.x},${h.y}) is behind a "${m.rows[h.y + 1]?.[h.x + 1]}"`);
          // Half in front on both sides: the two halves cover all but the head.
          const right = hero(h.x + 1, h.y) ?? (tall(h.x + 1, h.y) ? 'prop' : null);
          const left = hero(h.x, h.y + 1) ?? (tall(h.x, h.y + 1) ? 'prop' : null);
          if (right && left) bad.push(`${h.id} (${h.x},${h.y}) is boxed in`);
          // Another hero half in front of a hero who already hides one: the clump of three.
          const half = hero(h.x + 1, h.y) ?? hero(h.x, h.y + 1);
          if (half && heroes.some((o) => o.x === h.x - 1 && o.y === h.y - 1))
            bad.push(`${h.id} (${h.x},${h.y}) is half behind ${half.id} with a hero behind`);
        }
      }
      expect(bad).toEqual([]);
    },
  );
});

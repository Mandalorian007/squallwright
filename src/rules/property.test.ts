// Property tests: seeded random-walk battles over legalActions (120, or 500 under DEEP=1). No
// action throws, HP is never negative, units never overlap, the glass stays in 0..7, and every
// battle ends.

import { describe, expect, it } from 'vitest';
import { footprint } from './state';
import { TEST_CONTENT } from './test/content';
import { depth } from './test/depth';
import { ALL_UPGRADES, walkBattle } from './test/walk';
import type { BattleState } from './types';

function invariants(b: BattleState) {
  expect(b.glass).toBeGreaterThanOrEqual(0);
  expect(b.glass).toBeLessThanOrEqual(7);
  const seen = new Set<number>();
  for (const u of b.units) {
    expect(u.hp, u.id).toBeGreaterThan(0);
    expect(u.hp, u.id).toBeLessThanOrEqual(u.maxHp);
    for (const p of footprint(u)) {
      expect(p.x >= 0 && p.y >= 0 && p.x < b.width && p.y < b.height, u.id).toBe(true);
      const k = p.y * b.width + p.x;
      expect(seen.has(k), `${u.id} overlaps at ${p.x},${p.y}`).toBe(false);
      seen.add(k);
    }
  }
  for (const t of b.tiles) expect(t.wet).toBeGreaterThanOrEqual(0);
}

describe('random walks', () => {
  const battles = depth(120, 500);
  it(`${battles} battles: no throw, invariants hold after every action, all end`, () => {
    const maps = Object.values(TEST_CONTENT.maps);
    const outcomes: Record<string, number> = {};
    for (let i = 0; i < battles; i++) {
      const map = maps[i % maps.length]!;
      const end = walkBattle(`prop/${i}`, map, {
        upgrades: i % 3 === 0 ? ALL_UPGRADES : [],
        greedy: i % 2 === 1,
        cap: 2000,
        onStep: ({ after }) => invariants(after.battle!),
      });
      const phase = end.battle!.phase;
      expect(['won', 'lost'], `battle ${i} on ${map.id} did not end`).toContain(phase);
      const k = `${map.kind}:${phase}`;
      outcomes[k] = (outcomes[k] ?? 0) + 1;
    }
    // Every kind of battle (regular, boss, final) was played to an end. (Random play loses
    // almost always; the win paths are covered in rules.test.ts.)
    const kinds = new Set(Object.keys(outcomes).map((k) => k.split(':')[0]));
    expect([...kinds].sort()).toEqual(['battle', 'boss', 'final']);
  }, 300_000);
});

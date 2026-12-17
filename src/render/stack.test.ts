import { describe, expect, test } from 'vitest';
import { loadContent } from '../content';
import { STACK_COVER, wrightCover, wrightsStack } from './stack';

describe('wrightsStack (readable1)', () => {
  test('one straight behind the other on screen stacks; side by side does not', () => {
    // Same screen column (x − y), two rows apart: the launch critic's Wren/Osric.
    expect(wrightsStack({ x: 0, y: 6 }, { x: 1, y: 7 })).toBe(true);
    expect(wrightsStack({ x: 1, y: 7 }, { x: 0, y: 6 })).toBe(true);
    // Orthogonal neighbours sit side by side on screen.
    expect(wrightsStack({ x: 0, y: 6 }, { x: 1, y: 6 })).toBe(false);
    expect(wrightsStack({ x: 1, y: 6 }, { x: 1, y: 7 })).toBe(false);
    // Two columns apart: clear.
    expect(wrightCover({ x: 2, y: 6 }, { x: 1, y: 7 })).toBe(0);
  });

  test("every map's default deploy (its first three deploy tiles) stacks no two wrights", () => {
    const maps = Object.values(loadContent().maps);
    expect(maps.length).toBeGreaterThan(10);
    for (const m of maps) {
      const t = m.deploy.slice(0, 3);
      for (let i = 0; i < t.length; i++) {
        for (let j = i + 1; j < t.length; j++) {
          const c = wrightCover(t[i]!, t[j]!);
          expect(c, `${m.id}: deploy ${i} and ${j}`).toBeLessThan(STACK_COVER);
        }
      }
    }
  });
});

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

describe('wrightsStack at the shown pitch (D-031)', () => {
  const steep = (62 * Math.PI) / 180;
  test("one row behind another stacks at landscape's 30° but stands clear at portrait's 62°", () => {
    expect(wrightsStack({ x: 0, y: 6 }, { x: 1, y: 7 }, Math.PI / 6)).toBe(true);
    expect(wrightsStack({ x: 0, y: 6 }, { x: 1, y: 7 }, steep)).toBe(false);
    expect(wrightCover({ x: 0, y: 6 }, { x: 1, y: 7 }, steep)).toBeLessThan(0.1);
  });

  test('the cover only falls as the camera steepens, so a portrait board misses no real stack', () => {
    let last = 1;
    for (let d = 30; d <= 62; d += 2) {
      const c = wrightCover({ x: 3, y: 3 }, { x: 4, y: 4 }, (d * Math.PI) / 180);
      expect(c).toBeLessThanOrEqual(last + 1e-9);
      last = c;
    }
  });

  test('no pitch keeps the worst of landscape (30° to 45°)', () => {
    expect(wrightCover({ x: 0, y: 6 }, { x: 1, y: 7 })).toBeCloseTo(
      wrightCover({ x: 0, y: 6 }, { x: 1, y: 7 }, Math.PI / 6),
    );
  });
});

// @vitest-environment happy-dom
// daily31 (panel23g-b: "the ⌂×2 threat badge sits on the near beetle's body"): a house threat
// badge keeps off a unit that stands behind its house.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type BoardBadge, BoardBadges } from './overlays-dom';

const W = 40;
const H = 24;
const sizes = { offsetWidth: W, offsetHeight: H, clientWidth: 400, clientHeight: 600 };
const saved = new Map<string, PropertyDescriptor | undefined>();

beforeAll(() => {
  for (const [k, v] of Object.entries(sizes)) {
    saved.set(k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k));
    Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: () => v });
  }
});
afterAll(() => {
  for (const [k, d] of saved) {
    if (d) Object.defineProperty(HTMLElement.prototype, k, d);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k];
  }
});

/** Where the one badge was put: its box's left and top. */
function place(units: number[] | null, badge: BoardBadge = house): [number, number] {
  const host = document.createElement('div');
  document.body.append(host);
  const b = new BoardBadges(host);
  b.frame([badge], () => ({ px: 200, py: 300 }), true, units);
  const el = host.querySelector<HTMLElement>('.sw-bdg')!;
  const m = /translate\((-?\d+)px, (-?\d+)px\)/.exec(el.style.transform)!;
  return [Number(m[1]), Number(m[2])];
}

const house: BoardBadge = { kind: 'threat', x: 3, y: 3, n: 2, house: true };
const AT: [number, number] = [200 - W / 2, 300 - H / 2];
const meets = (x: number, y: number, u: number[]) =>
  x < u[0]! + u[2]! - 3 && x + W > u[0]! + 3 && y < u[1]! + u[3]! - 3 && y + H > u[1]! + 3;

describe('daily31: a house threat badge keeps off units', () => {
  it('with no unit under it, it sits over its house as before', () => {
    expect(place(null)).toEqual(AT);
    expect(place([0, 0, 30, 40])).toEqual(AT);
    expect(place([0, 0, 0, 0])).toEqual(AT);
  });

  it('a beetle behind the house: the badge steps down its own house, off the beetle', () => {
    // The beetle's body ends a little into the badge's top.
    const beetle = [185, 262, 36, 34];
    expect(meets(AT[0], AT[1], beetle)).toBe(true);
    const [x, y] = place(beetle);
    expect(meets(x, y, beetle)).toBe(false);
    expect(y).toBeGreaterThan(AT[1]);
    expect(Math.abs(x - AT[0])).toBeLessThanOrEqual(W);
    expect(y - AT[1]).toBeLessThanOrEqual(H * 1.5);
  });

  it('a unit beside it as well: it takes a spot that covers neither', () => {
    const beetle = [185, 262, 36, 34];
    const hero = [196, 300, 30, 50];
    const [x, y] = place([...beetle, ...hero]);
    expect(meets(x, y, beetle)).toBe(false);
    expect(meets(x, y, hero)).toBe(false);
  });

  it('boxed in: it stays where it was', () => {
    expect(place([100, 200, 200, 200])).toEqual(AT);
  });

  it('a unit’s own damage diamond does not move for a body (it is on that unit)', () => {
    const diamond: BoardBadge = { kind: 'threat', x: 3, y: 3, n: 2 };
    const [x, y] = place([185, 262, 36, 60], diamond);
    expect([x, y]).toEqual(AT);
  });
});

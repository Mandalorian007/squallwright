// @vitest-environment happy-dom
// polish32 (panel23h-b: at 360 B2 T2 Wren's ✓ sat on Osric): a done check keeps off the other
// units' bodies, never minding its own wright's.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type BoardBadge, BoardBadges } from './overlays-dom';

const W = 20;
const H = 20;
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

function place(
  units: number[],
  badge: BoardBadge,
  plates: number[] | null = null,
): [number, number] {
  const host = document.createElement('div');
  document.body.append(host);
  const b = new BoardBadges(host);
  b.plates = plates;
  b.frame([badge], () => ({ px: 200, py: 300 }), true, units);
  const el = host.querySelector<HTMLElement>('.sw-bdg')!;
  const m = /translate\((-?\d+)px, (-?\d+)px\)/.exec(el.style.transform)!;
  return [Number(m[1]), Number(m[2])];
}

const AT: [number, number] = [200 - W / 2, 300 - H / 2];
const meets = (x: number, y: number, u: number[]) =>
  x < u[0]! + u[2]! - 3 && x + W > u[0]! + 3 && y < u[1]! + u[3]! - 3 && y + H > u[1]! + 3;
const done = (self: number): BoardBadge => ({ kind: 'done', x: 2, y: 2, self });

describe('polish32: a done check keeps off the other units', () => {
  it('on its own wright only, it stays at her feet', () => {
    const wren = [180, 240, 40, 70];
    expect(place(wren, done(0))).toEqual(AT);
  });

  it('on the wright in front of her, it steps aside off him', () => {
    const wren = [150, 220, 40, 70];
    const osric = [185, 270, 40, 60];
    expect(meets(AT[0], AT[1], osric)).toBe(true);
    const [x, y] = place([...wren, ...osric], done(0));
    expect(meets(x, y, osric)).toBe(false);
    expect(Math.abs(x - AT[0]) + Math.abs(y - AT[1])).toBeLessThanOrEqual(W * 2);
  });

  it('a check with no unit index keeps its old place', () => {
    const osric = [185, 270, 40, 60];
    expect(place(osric, { kind: 'done', x: 2, y: 2 })).toEqual(AT);
  });
});

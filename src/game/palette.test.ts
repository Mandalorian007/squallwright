import { describe, expect, it } from 'vitest';
import { linearRgb, PALETTE, WRIGHT_PALETTE } from './palette';

/** CIE L*a*b* (D65) of a hex colour, for perceptual distances. */
function lab(hex: string): [number, number, number] {
  const { r, g, b } = linearRgb(hex);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** CIE76 ΔE: about 2 is just noticeable; 20 is plainly a different colour. */
function deltaE(a: string, b: string): number {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

function chroma(hex: string): number {
  const [, a, b] = lab(hex);
  return Math.hypot(a, b);
}

/** WCAG contrast ratio. */
function contrast(a: string, b: string): number {
  const lum = (h: string) => {
    const { r, g, b: bl } = linearRgb(h);
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const LIGHTS = {
  lamp: PALETTE.lamp,
  charge: PALETTE.charge,
  signal: PALETTE.signal,
  rime: PALETTE.rime,
};
const WRIGHTS = Object.entries(WRIGHT_PALETTE);

describe('palette', () => {
  it('is fourteen six-digit hex colours', () => {
    const values = Object.values(PALETTE);
    expect(values).toHaveLength(14);
    for (const v of values) expect(v).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('converts sRGB hex to linear light', () => {
    expect(linearRgb('#000000')).toEqual({ r: 0, g: 0, b: 0 });
    expect(linearRgb('#ffffff')).toEqual({ r: 1, g: 1, b: 1 });
    const sea = linearRgb(PALETTE.deepSea);
    expect(sea.r).toBeCloseTo(0.0037, 4);
    expect(sea.g).toBeCloseTo(0.0091, 4);
    expect(sea.b).toBeCloseTo(0.0097, 4);
  });
});

describe('wright colours (three lights only)', () => {
  it('are plainly apart from every reserved light', () => {
    for (const [id, hex] of WRIGHTS)
      for (const [light, lhex] of Object.entries(LIGHTS))
        expect(deltaE(hex, lhex), `${id} vs ${light}`).toBeGreaterThanOrEqual(20);
  });

  it('are plainly apart from each other', () => {
    for (let i = 0; i < WRIGHTS.length; i++)
      for (let j = i + 1; j < WRIGHTS.length; j++) {
        const [a, ah] = WRIGHTS[i] as [string, string];
        const [b, bh] = WRIGHTS[j] as [string, string];
        expect(deltaE(ah, bh), `${a} vs ${b}`).toBeGreaterThanOrEqual(20);
      }
  });

  it('read as material, not light: dimmer than lamp, charge and rime, duller than signal', () => {
    const lightness = (h: string) => lab(h)[0];
    const dimmest = Math.min(
      lightness(LIGHTS.lamp),
      lightness(LIGHTS.charge),
      lightness(LIGHTS.rime),
    );
    for (const [id, hex] of WRIGHTS) {
      expect(lightness(hex), id).toBeLessThanOrEqual(dimmest - 10);
      expect(chroma(hex), id).toBeLessThan(chroma(LIGHTS.lamp));
      expect(chroma(hex), id).toBeLessThan(chroma(LIGHTS.signal));
    }
  });

  it('are legible on the slate HUD panels (WCAG AA, 4.5:1)', () => {
    for (const [id, hex] of WRIGHTS)
      expect(contrast(hex, PALETTE.slate), id).toBeGreaterThanOrEqual(4.5);
  });
});

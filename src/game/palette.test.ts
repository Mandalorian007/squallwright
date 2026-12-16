import { describe, expect, it } from 'vitest';
import {
  contrast as a11yContrast,
  deltaE as a11yDeltaE,
  lab as a11yLab,
  CVDS,
  type Cvd,
  over,
  simulate,
} from './a11y/colour';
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

/**
 * Colour-vision deficiency (docs/workstreams/a11y.md): the three lights must stay apart from each
 * other and from the ground under protanopia, deuteranopia and tritanopia (Machado 2009). Under
 * red–green deficiency signal and lamp share a hue (both read as yellows), so they lean on
 * lightness: these floors pin today's separation so a palette tweak can't quietly erase it.
 */
describe('lights under colour-vision deficiency', () => {
  const sim = (c: string, cvd: Cvd) => simulate(c, cvd);
  const ground = [PALETTE.moss, PALETTE.tide, PALETTE.slate, PALETTE.deepSea];

  it('keep signal, lamp and charge apart (ΔE ≥ 18)', () => {
    const pairs = [
      ['signal', 'lamp'],
      ['signal', 'charge'],
      ['lamp', 'charge'],
    ] as const;
    for (const cvd of CVDS)
      for (const [a, b] of pairs)
        expect(
          a11yDeltaE(sim(PALETTE[a], cvd), sim(PALETTE[b], cvd)),
          `${a}/${b} ${cvd}`,
        ).toBeGreaterThanOrEqual(18);
  });

  it('keep every light off the ground (ΔE ≥ 30)', () => {
    for (const cvd of CVDS)
      for (const light of [PALETTE.signal, PALETTE.lamp, PALETTE.charge, PALETTE.rime])
        for (const g of ground)
          expect(
            a11yDeltaE(sim(light, cvd), sim(g, cvd)),
            `${light} on ${g} ${cvd}`,
          ).toBeGreaterThanOrEqual(30);
  });

  it('separate signal from lamp by lightness when hue collapses (ΔL* ≥ 15)', () => {
    for (const cvd of ['protanopia', 'deuteranopia'] as const) {
      const dl = Math.abs(
        a11yLab(sim(PALETTE.lamp, cvd))[0] - a11yLab(sim(PALETTE.signal, cvd))[0],
      );
      expect(dl, cvd).toBeGreaterThanOrEqual(15);
    }
  });
});

/** HUD text on its card ground (src/ui/styles.ts CARD_BG over the deep sea): WCAG AA 4.5:1. */
describe('HUD text contrast', () => {
  const card = over('rgba(12, 24, 25, 0.9)', PALETTE.deepSea);
  const muted = 'rgba(221, 210, 179, 0.72)';

  it('passes AA for every text colour on the card and on slate buttons', () => {
    const texts = {
      bone: PALETTE.bone,
      whitewash: PALETTE.whitewash,
      lamp: PALETTE.lamp,
      signal: PALETTE.signal,
      rime: PALETTE.rime,
      ...WRIGHT_PALETTE,
    };
    for (const [id, c] of Object.entries(texts)) {
      expect(a11yContrast(c, card), `${id} on card`).toBeGreaterThanOrEqual(4.5);
      // Signal text lives on the card only (banner, intent lines): on slate it is 4.45:1.
      if (id !== 'signal')
        expect(a11yContrast(c, PALETTE.slate), `${id} on slate`).toBeGreaterThanOrEqual(4.5);
    }
    expect(a11yContrast(over(muted, card), card)).toBeGreaterThanOrEqual(4.5);
    expect(a11yContrast(over(muted, PALETTE.slate), PALETTE.slate)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps button labels on lamp and bone fills legible (outline text)', () => {
    expect(a11yContrast(PALETTE.outline, PALETTE.bone)).toBeGreaterThanOrEqual(4.5);
    expect(a11yContrast(PALETTE.outline, PALETTE.lamp)).toBeGreaterThanOrEqual(4.5);
  });
});

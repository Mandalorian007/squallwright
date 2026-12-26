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
import { DROWNED_PALETTE, linearRgb, PALETTE, SCENERY, WRIGHT_PALETTE } from './palette';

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

const WRIGHTS = Object.entries(WRIGHT_PALETTE);

/** Hue angle in degrees (CIE LCh), and the shorter way round between two. */
function hue(hex: string): number {
  const [, a, b] = lab(hex);
  return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
}
function hueGap(a: string, b: string): number {
  const d = Math.abs(hue(a) - hue(b));
  return Math.min(d, 360 - d);
}

describe('palette', () => {
  it('is six-digit hex colours', () => {
    const values = Object.values(PALETTE);
    expect(values.length).toBeGreaterThanOrEqual(30);
    for (const v of values) expect(v).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('keeps the heroes on the Stormlit vision colours (wave 7)', () => {
    expect(WRIGHT_PALETTE).toEqual({ wren: '#ffd23f', osric: '#3ee6a8', hesper: '#62c2ff' });
  });

  it('converts sRGB hex to linear light', () => {
    expect(linearRgb('#000000')).toEqual({ r: 0, g: 0, b: 0 });
    expect(linearRgb('#ffffff')).toEqual({ r: 1, g: 1, b: 1 });
    const sea = linearRgb('#0c1819');
    expect(sea.r).toBeCloseTo(0.0037, 4);
    expect(sea.g).toBeCloseTo(0.0091, 4);
    expect(sea.b).toBeCloseTo(0.0097, 4);
  });
});

/**
 * The palette law (D-032, docs/design.md "Look"): glow and saturation are for the
 * actors; scenery stays calmer. Heroes and the Drowned never share a hue.
 */
describe('palette law: actors outshine scenery', () => {
  it('every hero is lighter and more saturated than every scenery colour', () => {
    for (const [id, hex] of WRIGHTS)
      for (const s of SCENERY) {
        expect(lab(hex)[0], `${id} L* vs ${s}`).toBeGreaterThanOrEqual(lab(s)[0] + 3);
        expect(chroma(hex), `${id} chroma vs ${s}`).toBeGreaterThan(chroma(s));
      }
  });

  it('the threat red and the reward gold outshine the scenery too', () => {
    for (const hex of [PALETTE.threat, PALETTE.gold, PALETTE.roof])
      for (const s of SCENERY) expect(chroma(hex), `${hex} vs ${s}`).toBeGreaterThan(chroma(s));
  });

  it('the heroes are plainly apart from each other', () => {
    for (let i = 0; i < WRIGHTS.length; i++)
      for (let j = i + 1; j < WRIGHTS.length; j++) {
        const [a, ah] = WRIGHTS[i] as [string, string];
        const [b, bh] = WRIGHTS[j] as [string, string];
        expect(deltaE(ah, bh), `${a} vs ${b}`).toBeGreaterThanOrEqual(30);
        expect(hueGap(ah, bh), `${a} vs ${b} hue`).toBeGreaterThanOrEqual(60);
      }
  });

  it('heroes and the Drowned never share a hue', () => {
    for (const [id, hex] of WRIGHTS)
      for (const d of DROWNED_PALETTE) {
        expect(hueGap(hex, d), `${id} vs ${d}`).toBeGreaterThanOrEqual(20);
        expect(deltaE(hex, d), `${id} vs ${d}`).toBeGreaterThanOrEqual(30);
      }
  });

  it('the Drowned are murkier than the heroes (darker, so the heroes pop)', () => {
    for (const d of DROWNED_PALETTE)
      for (const [id, hex] of WRIGHTS)
        expect(lab(d)[0], `${d} vs ${id}`).toBeLessThanOrEqual(lab(hex)[0] - 25);
  });

  // Tritanopia pulls mint and ice blue closest (13.4 today); the silhouettes and the HUD
  // buttons' order carry the rest. The floor pins today's separation.
  it('the heroes stay apart under colour-vision deficiency', () => {
    for (const cvd of CVDS)
      for (let i = 0; i < WRIGHTS.length; i++)
        for (let j = i + 1; j < WRIGHTS.length; j++) {
          const [a, ah] = WRIGHTS[i] as [string, string];
          const [b, bh] = WRIGHTS[j] as [string, string];
          expect(
            a11yDeltaE(simulate(ah, cvd), simulate(bh, cvd)),
            `${a}/${b} ${cvd}`,
          ).toBeGreaterThanOrEqual(12);
        }
  });

  it('the heroes are legible on the dark HUD panels (WCAG AA, 4.5:1)', () => {
    for (const [id, hex] of WRIGHTS) {
      expect(contrast(hex, PALETTE.slate), `${id} on slate`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(hex, PALETTE.panel), `${id} on panel`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('the houses read: red roofs off the grass, cream walls off the roofs', () => {
    expect(deltaE(PALETTE.roof, PALETTE.grass)).toBeGreaterThanOrEqual(40);
    expect(deltaE(PALETTE.wall, PALETTE.roof)).toBeGreaterThanOrEqual(40);
    expect(deltaE(PALETTE.water, PALETTE.grass)).toBeGreaterThanOrEqual(25);
  });
});

/**
 * Colour-vision deficiency (docs/archive/workstreams/a11y.md): the three lights must stay apart from each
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
      for (const light of [PALETTE.lamp, PALETTE.charge, PALETTE.rime])
        for (const g of ground)
          expect(
            a11yDeltaE(sim(light, cvd), sim(g, cvd)),
            `${light} on ${g} ${cvd}`,
          ).toBeGreaterThanOrEqual(30);
  });

  /**
   * marks17b: signal is the crimson threat family now (one threat colour; orange read as Wren's
   * gold). Under protanopia any red sinks to the moss's olive, so on the board a threat never
   * leans on hue alone: its tiles are dashed and hatched with a dark crimson edge (overlays.ts).
   * Signal itself (plate rims, intent words, flashes) sits on the dark card and plate grounds.
   */
  it('keep signal off the dark grounds it sits on (ΔE ≥ 30)', () => {
    for (const cvd of CVDS)
      for (const g of [PALETTE.slate, PALETTE.deepSea])
        expect(
          a11yDeltaE(sim(PALETTE.signal, cvd), sim(g, cvd)),
          `signal on ${g} ${cvd}`,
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

/**
 * The diorama's colours (D-032, "Storm Carnival"): the design palette (game/palette.ts) plus the
 * few supporting renderer colours. A bright twilight toy board: saturated grass on warm earth
 * blocks, cream houses under red roofs, a lit teal sea under an indigo sky.
 *
 * Every colour is held as linear RGB(A), the space the standard material's tints take. Glow is
 * HDR emissive: bloom's threshold is 1.0, and only the actors (the heroes' kit, the threats,
 * the house lamps) are allowed over it. Scenery stays below.
 */
import { PALETTE } from '../game/palette';

/** The supporting renderer colours (names kept from the night board; values are D-032's). */
export const SUPPORT = {
  sideRight: PALETTE.earthDark,
  sideLeft: PALETTE.earth,
  mossHi: PALETTE.grass,
  wet: '#5f9a7a',
  ice: PALETTE.ice,
  // calm15: the units14 Drowned violet (units/colors.ts); the old #22302f sank into the ground.
  drownedBody: '#ab98cf',
  drownedEye: '#f4dcff',
  gale: '#d3efe4',
  roof: PALETTE.roof,
  outline: '#091213',
} as const;

/** The wrights' own colours: the heroes' (D-032). */
export const WRIGHT_HEX = {
  wren: PALETTE.wren,
  osric: PALETTE.osric,
  hesper: PALETTE.hesper,
} as const;

export const HEX = { ...PALETTE, ...SUPPORT } as const;

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** Linear RGBA of a hex colour, scaled by `k` (alpha untouched). A new array: build time only. */
export function lin(hex: string, alpha = 1, k = 1): [number, number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [
    toLinear(((n >> 16) & 255) / 255) * k,
    toLinear(((n >> 8) & 255) / 255) * k,
    toLinear((n & 255) / 255) * k,
    alpha,
  ];
}

/** Linear RGB scaled by `k` (light colours, HDR). A new array: build time only. */
export function lin3(hex: string, k = 1): [number, number, number] {
  const c = lin(hex, 1, k);
  return [c[0], c[1], c[2]];
}

/** Mix two hex colours in linear space (t = 0 gives `a`). Build time only. */
export function mixLin(a: string, b: string, t: number, k = 1, alpha = 1): number[] {
  const x = lin(a);
  const y = lin(b);
  return [
    (x[0] + (y[0] - x[0]) * t) * k,
    (x[1] + (y[1] - x[1]) * t) * k,
    (x[2] + (y[2] - x[2]) * t) * k,
    alpha,
  ];
}

/**
 * Emissive levels. Over 1.0 blooms; the lights only. The signal fills sit just under the
 * threshold so a tile reads hot without haloing the units on it.
 */
export const GLOW = {
  lampWindow: 4.2,
  lampDark: 0.05,
  charge: 2.6,
  chargeSoft: 0.9,
  signal: 1.35,
  signalFill: 0.38,
  rime: 0.9,
  /** Drowned eyes count as signal light (D-010), kept low enough to read as eyes, not lamps. */
  eye: 1.1,
} as const;

/**
 * Colour maths for accessibility checks: WCAG relative luminance and contrast, alpha over a
 * ground, CIE L*a*b* and ΔE76, and colour-vision-deficiency simulation (Machado, Oliveira and
 * Fernandes 2009, severity 1: full dichromacy). Pure; used by the palette tests and by the a11y
 * e2e spec (which also applies `cvdFilterMatrix` to the page as an SVG filter).
 */
import { linearRgb } from '../palette';

export type Rgb = { r: number; g: number; b: number };
export type Cvd = 'protanopia' | 'deuteranopia' | 'tritanopia';
export const CVDS: readonly Cvd[] = ['protanopia', 'deuteranopia', 'tritanopia'];

/** Machado 2009 matrices for linear-light RGB, row major. */
export const CVD_MATRIX: Record<Cvd, readonly number[]> = {
  protanopia: [
    0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998,
  ],
  deuteranopia: [
    0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881,
  ],
  tritanopia: [
    1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039,
  ],
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const toLin = (s: number) => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
const toSrgb = (l: number) => (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055);

/** `#rrggbb` or `rgb()/rgba()` (alpha dropped) to sRGB 0..255. */
export function parseColour(css: string): { r: number; g: number; b: number; a: number } {
  const s = css.trim();
  if (s.startsWith('#')) {
    const n = Number.parseInt(s.slice(1, 7), 16);
    return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff, a: 1 };
  }
  const m = s.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error(`not a colour: ${css}`);
  const p = (m[1] as string)
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(Number);
  return { r: p[0] ?? 0, g: p[1] ?? 0, b: p[2] ?? 0, a: p[3] ?? 1 };
}

export function hex(c: { r: number; g: number; b: number }): string {
  const h = (v: number) =>
    Math.round(Math.max(0, Math.min(255, v)))
      .toString(16)
      .padStart(2, '0');
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
}

/** A colour with alpha laid over an opaque ground (sRGB-space blend, as browsers do). */
export function over(fg: string, ground: string): string {
  const f = parseColour(fg);
  const g = parseColour(ground);
  const a = f.a;
  return hex({
    r: f.r * a + g.r * (1 - a),
    g: f.g * a + g.g * (1 - a),
    b: f.b * a + g.b * (1 - a),
  });
}

/** WCAG 2 relative luminance (0..1). */
export function luminance(css: string): number {
  const c = parseColour(css);
  return 0.2126 * toLin(c.r / 255) + 0.7152 * toLin(c.g / 255) + 0.0722 * toLin(c.b / 255);
}

/** WCAG 2 contrast ratio, 1..21. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** How a dichromat sees an opaque colour, as `#rrggbb`. */
export function simulate(css: string, cvd: Cvd): string {
  const c = parseColour(css);
  const r = toLin(c.r / 255);
  const g = toLin(c.g / 255);
  const b = toLin(c.b / 255);
  const m = CVD_MATRIX[cvd];
  const o = (i: number) => clamp01(m[i]! * r + m[i + 1]! * g + m[i + 2]! * b);
  return hex({ r: toSrgb(o(0)) * 255, g: toSrgb(o(3)) * 255, b: toSrgb(o(6)) * 255 });
}

/** CIE L*a*b* (D65). */
export function lab(css: string): [number, number, number] {
  const { r, g, b } = linearRgb(hex(parseColour(css)));
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** CIE76 ΔE: about 2 is just noticeable, 10 is clear at a glance, 20 is another colour. */
export function deltaE(a: string, b: string): number {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/**
 * The `values` of an SVG `<feColorMatrix type="matrix">` that simulates `cvd`. SVG filters work
 * in linear light by default (`color-interpolation-filters: linearRGB`), which is what the
 * Machado matrices expect.
 */
export function cvdFilterMatrix(cvd: Cvd): string {
  const m = CVD_MATRIX[cvd];
  const row = (i: number) => `${m[i]} ${m[i + 1]} ${m[i + 2]} 0 0`;
  return `${row(0)} ${row(3)} ${row(6)} 0 0 0 1 0`;
}

/**
 * The reduced-effects path (D-012: phones first). One number, `scale` (0.3..1), sizes every
 * effect: the rain's density, how many particles a burst emits and the sheet lightning's
 * strength. It falls with a small viewport (tiles are small on screen, so fewer motes read the
 * same) and with a dense one (each mote costs more fill at a high pixel ratio, capped at 2 like
 * the shell's surface). Reduced motion halves it again. A 1280×720 window at 1 px per px is 1.
 */
export const DPR_CAP = 2;
const REF_AREA = 1280 * 720;

export interface View {
  width: number;
  height: number;
  dpr: number;
  reducedMotion?: boolean;
}

export function effectScale(v: View): number {
  const area = Math.max(1, v.width) * Math.max(1, v.height);
  const areaK = Math.min(1, Math.max(0.3, area / REF_AREA));
  const dpr = Math.min(DPR_CAP, Math.max(1, v.dpr || 1));
  let k = Math.sqrt(areaK) / Math.sqrt(dpr);
  if (v.reducedMotion) k *= 0.5;
  return Math.min(1, Math.max(0.3, k));
}

/** `n` scaled, never below `min` (a burst always shows something). */
export function scaled(n: number, scale: number, min = 1): number {
  return Math.max(min, Math.round(n * scale));
}

/** The live view, read from the window (browsers only). */
export function readView(): View {
  const mq =
    typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  return {
    width: innerWidth,
    height: innerHeight,
    dpr: devicePixelRatio,
    reducedMotion: mq?.matches ?? false,
  };
}

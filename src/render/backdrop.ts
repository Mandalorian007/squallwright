/**
 * The far coast: a quiet horizon for a tall view (critic: at 390×844 the top third was empty
 * sky). A low line of drowned headlands out at sea behind the board, and a few flat cloud banks
 * over them, in the title diorama's slate (title-art CLOUD, CLOUD_LOW). Nothing here glows, and
 * nothing is lit by the lamps: dark shapes against the dark, so the HUD and the board keep the
 * eye.
 *
 * It sits along the view's back diagonal (world -x -z), so it shows only above the board. A
 * landscape view never reaches it at zoom 1, and it fades in with the camera's `tall` (portrait)
 * factor. Plain data; the draw is a fixed list of instances, no allocation.
 */
import type { Assets } from './assets';
import { HEX, mixLin } from './colors';
import type { Drawer, Rgba } from './draw';
import { SEA_Y } from './layout';

/** Headlands: [along the horizon (screen-right +), back distance, half-width, height, depth]. */
const HEADLANDS: readonly (readonly [number, number, number, number, number])[] = [
  [-7.4, 13.2, 1.6, 1.15, 1.2],
  [-5.2, 13.6, 1.1, 1.75, 1.0],
  [-3.6, 13.4, 1.4, 0.95, 1.1],
  [-0.6, 14.2, 2.2, 0.7, 1.3],
  [2.6, 13.5, 1.0, 1.45, 0.9],
  [3.9, 13.3, 1.7, 0.85, 1.2],
  [6.4, 13.8, 1.3, 1.95, 1.0],
  [8.2, 13.4, 1.2, 1.05, 1.0],
];

/** Cloud banks: [along, back, height above the sea, half-width, half-height]. */
const BANKS: readonly (readonly [number, number, number, number, number])[] = [
  [-5.8, 16.5, 4.6, 3.4, 0.42],
  [-1.6, 17.5, 5.4, 2.8, 0.36],
  [3.4, 16.8, 4.9, 3.6, 0.46],
  [7.6, 17.2, 5.8, 2.4, 0.34],
  [0.8, 18.6, 6.8, 4.2, 0.3],
];

const LAND: Rgba = mixLin(HEX.slate, HEX.deepSea, 0.5, 0.5);
const CLOUD: Rgba = mixLin(HEX.slate, HEX.deepSea, 0.25, 0.55, 0.55);

/** World (x, z) of a point `along` the horizon and `back` from the board's centre. */
const S = Math.SQRT1_2;
const wx = (along: number, back: number): number => (along - back) * S;
const wz = (along: number, back: number): number => (-along - back) * S;
/** Turn a box to face the camera (yaw π/4). */
const FACE = Math.PI / 4;

export class Backdrop {
  constructor(private readonly a: Assets) {}

  /** Draw at `tall` (0 landscape .. 1 portrait); nothing below 0.05. */
  draw(d: Drawer, tall: number): void {
    if (tall < 0.05) return;
    const a = this.a;
    const k = Math.min(1, tall);
    d.receiveShadow = false;
    // Headlands rise out of the sea fog; sunk a little in a half-tall view.
    const sink = (1 - k) * 2;
    for (let i = 0; i < HEADLANDS.length; i++) {
      // Index, not destructure: an array pattern runs the iterator protocol (a per-frame object).
      const r = HEADLANDS[i]!;
      const al = r[0];
      const back = r[1];
      const hw = r[2];
      const h = r[3];
      const dp = r[4];
      const y = SEA_Y - sink;
      d.mesh(
        a.cube,
        a.solid,
        wx(al, back),
        y + h / 2,
        wz(al, back),
        hw * 2,
        h + 0.5,
        dp,
        FACE,
        LAND,
        1,
        0,
        false,
      );
    }
    for (let i = 0; i < BANKS.length; i++) {
      const r = BANKS[i]!;
      const al = r[0];
      const back = r[1];
      const y = r[2];
      const hw = r[3];
      const hh = r[4];
      d.mesh(
        a.ball,
        a.ghost,
        wx(al, back),
        SEA_Y + y,
        wz(al, back),
        hw * 2,
        hh * 2,
        1.4,
        FACE,
        CLOUD,
        k,
        0,
        false,
      );
    }
    d.receiveShadow = true;
  }
}

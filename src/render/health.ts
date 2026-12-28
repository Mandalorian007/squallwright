/**
 * Health on the board: a small plate of pips over every unit, one pip per hit point, so the
 * hit count is countable at a glance (docs/archive/workstreams/readout.md).
 *
 * While a move, ability, weather card or the end-turn forecast is previewed, the pips the
 * preview will remove show slashed and blink, and a unit the preview removes from the board is
 * marked with a cross. The loss is read from the preview's own result state (the rules run on a
 * copy, R-13.3), never re-derived: lost = hp now − hp after, and a unit missing afterwards is a
 * kill.
 *
 * Palette law: the pips are plain bone on the outline colour. Nothing here glows.
 *
 * A DOM layer under the HUD, anchored through the camera projection. Plates and pips are
 * pooled; a still frame writes nothing to the DOM and allocates nothing. The layer and
 * everything in it take no pointer input.
 */
import { PALETTE, WRIGHT_PALETTE } from '../game/palette';
import type { Preview, Unit, UnitId } from '../rules/types';
import type { UnitView } from './model';

/** What a preview does to one unit's health. */
export interface Loss {
  /** Hit points the preview takes (0 when it heals or does nothing). */
  lose: number;
  /** The preview removes this unit from the board (or replaces its form). */
  kill: boolean;
  /**
   * truth15 (ITB critic: armor was invisible): the loss is less than the blow because of the
   * unit's armor; the number wears a small shield.
   */
  armor?: boolean;
}

/**
 * Per-unit loss between the units as they stand and a preview's result. Units the preview does
 * not hurt are left out. Fills and returns `out`.
 */
export function previewLoss(
  now: readonly Pick<Unit, 'id' | 'hp' | 'def'>[],
  after: readonly Pick<Unit, 'id' | 'hp' | 'def'>[],
  out: Map<UnitId, Loss> = new Map(),
): Map<UnitId, Loss> {
  out.clear();
  for (const u of now) {
    let a: Pick<Unit, 'id' | 'hp' | 'def'> | null = null;
    for (const v of after) {
      if (v.id === u.id) {
        a = v;
        break;
      }
    }
    // Gone, or a boss turned into its next form: every pip this unit shows is lost.
    if (!a || a.def !== u.def || a.hp <= 0) out.set(u.id, { lose: u.hp, kill: true });
    else if (a.hp < u.hp) out.set(u.id, { lose: u.hp - a.hp, kill: false });
  }
  return out;
}

/** Pips per row; a unit with more health wraps to a second row and adds its number. */
export const ROW = 8;

/**
 * Plate geometry, CSS px. A pip is 7 × 10 (6 × 8 past five pips), so a count reads at phone
 * size without a numeral (units4: at least about 6 px a pip at 844×390).
 */
const PIP_W = 7;
const PIP_H = 10;
const DENSE_W = 6;
const DENSE_H = 8;
const PIP_GAP = 1;
const PAD = 2;
const BORDER = 1;
/** The caret under a plate that points at its unit's head. */
const CARET = 4;
/**
 * The tag row over a plate (readable1): the previewed loss ("−2", the kill skull) and the picked
 * wright's name. It rides on the plate, so it is always over the unit the plate's caret points
 * at: never a world glyph that drifts onto the unit behind (launch critic). Height with its gap.
 * Its text is CSS content (`data-t`), not DOM text: the row overhangs the plate on purpose and is
 * aria-hidden like the plate, so the plate holds no text for the layout guard to call spilled.
 */
const TOP_H = 20;
/** marks15: a kill plate's outer size (the skull in place of the pips), CSS px. */
const SKULL_PLATE: [number, number] = [20, 16];
/** A compact boss plate's outer size (its number and one pip), CSS px. */
const COMPACT: [number, number] = [34, 19];
/**
 * hud17 (casual 145, 149: a boss's 21 pips in three rows hid Osric and floated off its head): a
 * unit with more health than one row shows its number and one slim bar, this wide outside.
 */
const BAR_PLATE: [number, number] = [70, 19];
/** Clear space kept between two plates. */
const CLEAR = 2;

/** A plate's outer size for `max` pips, CSS px: [width, height]. */
export function plateSize(max: number): [number, number] {
  const dense = max > 5;
  const cols = Math.max(1, Math.min(max, ROW));
  const rows = Math.max(1, Math.ceil(max / ROW));
  const pw = dense ? DENSE_W : PIP_W;
  const ph = dense ? DENSE_H : PIP_H;
  const edge = 2 * (PAD + BORDER);
  return [cols * pw + (cols - 1) * PIP_GAP + edge, rows * ph + (rows - 1) * PIP_GAP + edge];
}

/** The kill skull (assets.ts's glyph9 pixels), as a CSS mask: bone where '#'. */
const SKULL = ['.#####.', '#######', '#..#..#', '#..#..#', '###.###', '.#####.', '.#.#.#.'];
/** truth15: a small shield, for a loss its armor cut ("−2" + shield). */
export const SHIELD_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 9'><path d='M4 0 8 1.5V4.5C8 7 6 8.3 4 9 2 8.3 0 7 0 4.5V1.5Z'/></svg>",
)}")`;

export const SKULL_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 7 7' shape-rendering='crispEdges'>${SKULL.map(
    (row, y) =>
      [...row]
        .map((c, x) => (c === '#' ? `<rect x='${x}' y='${y}' width='1' height='1'/>` : ''))
        .join(''),
  ).join('')}</svg>`,
)}")`;

/**
 * What a plate's tag row says over a unit: one thing at most (refine3 #5, one overlay per unit).
 * A threat diamond on the unit outranks everything (the tag stays empty), then the previewed
 * loss, then a picked wright's name.
 */
export function plateTag(
  side: 'wright' | 'drowned',
  id: string,
  lose: number,
  kill: boolean,
  picked: boolean,
  threatened = false,
): { name: string | null; loss: 'kill' | null } {
  // marks15 (casual panel #3: pips, "-3" and a skull stacked on one unit): the pips say the
  // loss themselves (the lost ones hollow), so the only tag left is the kill, and a kill shows
  // as a skull in place of the pips (`data-skull`), never a row over them.
  void threatened;
  void lose;
  const loss = kill ? ('kill' as const) : null;
  // board13 (audit #14: a floating "OSRIC" tag over one hero): the hero bar and the selection
  // ring already say who is picked, so a plate never carries a name; its one tag is the loss.
  void side;
  void id;
  void picked;
  return { name: null, loss };
}

const STYLE_ID = 'sw-health-styles';
const BONE = PALETTE.bone;
const CSS = `
.sw-hpl { position: absolute; inset: 0; overflow: hidden; pointer-events: none; contain: strict; }
.sw-hpl * { pointer-events: none; }
.sw-hp { position: absolute; left: 0; top: 0; display: grid;
  grid-template-columns: repeat(var(--n, 3), ${PIP_W}px);
  gap: ${PIP_GAP}px; padding: ${PAD}px; border: ${BORDER}px solid ${PALETTE.outline}; border-radius: 3px;
  background: ${PALETTE.outline}d9; will-change: transform; }
.sw-hp[hidden] { display: none; }
.sw-hp[data-yield] { opacity: 0.3; }
.sw-hp[data-dense] { grid-template-columns: repeat(var(--n, 8), ${DENSE_W}px); }
.sw-hp i { display: block; height: ${PIP_H}px; box-sizing: border-box; border: 1px solid ${BONE};
  border-radius: 1px; background: ${BONE}; }
.sw-hp[data-dense] i { height: ${DENSE_H}px; }
.sw-hp::before { content: ''; position: absolute; top: 100%; left: var(--cx, 50%); margin-left: -${CARET}px;
  border: ${CARET}px solid transparent; border-bottom: 0; border-top-color: ${PALETTE.outline}; }
.sw-hp i[hidden] { display: none; }
.sw-hp i[data-s="off"] { background: none; border-color: ${BONE}66; }
.sw-hp i[data-s="lose"] { animation: sw-hp-lose 0.9s steps(1, end) infinite;
  background: linear-gradient(to top right, transparent 38%, ${BONE} 38% 62%, transparent 62%); }
@keyframes sw-hp-lose { 0% { background-color: ${BONE}; } 50% { background-color: transparent; } }
.sw-hp[data-lose] { border-color: ${BONE}; }
/* hearts18: a pip at risk is still health the unit has: it stays filled, ringed in threat red, so
   the plate counts the same as the hero's portrait (a hollow pip read as already lost). */
.sw-hp i[data-s="risk"] { border-color: ${PALETTE.signal}; border-width: 2px; }
.sw-hp[data-risk] { border-color: ${PALETTE.signal}; box-shadow: 0 0 0 1px ${PALETTE.outline}; }
.sw-hp[data-skull] { grid-template-columns: auto; padding: 1px 3px; }
.sw-hp[data-skull] i { display: none; }
.sw-hp[data-skull]::after { content: ''; display: block; width: 12px; height: 12px; background: ${BONE};
  -webkit-mask: ${SKULL_MASK} center / contain no-repeat; mask: ${SKULL_MASK} center / contain no-repeat; }
.sw-hp b { position: absolute; right: 100%; top: 50%; transform: translateY(-50%); margin-right: 2px;
  padding: 0 3px; border-radius: 3px; background: ${PALETTE.outline}d9; color: ${BONE};
  font: 700 13px/15px var(--sw-font-display, system-ui, sans-serif); font-variant-numeric: tabular-nums; }
.sw-hp b[hidden] { display: none; }
.sw-hp[data-compact] { grid-template-columns: auto; padding: 1px 2px; }
.sw-hp[data-compact] i { display: none; }
.sw-hp[data-compact] b { position: static; transform: none; margin: 0; padding: 0 2px; background: none;
  display: flex; align-items: center; gap: 3px; }
.sw-hp[data-compact] b::after { content: ''; width: 6px; height: 9px; border-radius: 1px; background: ${BONE}; }
.sw-hp[data-bar] { grid-template-columns: auto 1fr; align-items: center; gap: 3px; padding: 1px 3px;
  box-sizing: border-box; width: ${BAR_PLATE[0]}px; }
.sw-hp[data-bar] i { display: none; }
.sw-hp[data-bar] b { position: static; transform: none; margin: 0; padding: 0; background: none; }
.sw-hp[data-bar]::after { content: ''; display: block; height: 7px; box-sizing: border-box; border: 1px solid ${BONE};
  border-radius: 2px; background: linear-gradient(to right, ${BONE} 0 var(--a, 100%),
  ${PALETTE.signal} var(--a, 100%) var(--k, 100%), ${BONE}66 var(--k, 100%) var(--f, 100%), transparent var(--f, 100%)); }
/* hearts18 (casual panel 17: "whose 1/3 bar is whose?"): a hero's plate is the hero's own colour,
   rim, caret and pips, so it matches the figure under it and its portrait; a Drowned's plate stays
   plain bone on dark, square-cornered. */
.sw-hp[data-side="wright"] { border-color: var(--sw-w, ${BONE}); border-radius: 5px; }
.sw-hp[data-side="wright"]::before { border-top-color: var(--sw-w, ${BONE}); }
.sw-hp[data-side="wright"] i { background: var(--sw-w, ${BONE}); border-color: var(--sw-w, ${BONE}); border-radius: 50%; }
.sw-hp[data-side="wright"] i[data-s="off"] { background: none; border-color: ${BONE}66; }
.sw-hp[data-side="wright"] i[data-s="lose"] { background-color: transparent;
  background-image: linear-gradient(to top right, transparent 38%, var(--sw-w, ${BONE}) 38% 62%, transparent 62%);
  animation-name: sw-hp-lose-w; }
@keyframes sw-hp-lose-w { 0% { background-color: var(--sw-w, ${BONE}); } 50% { background-color: transparent; } }
.sw-hp[data-side="wright"] i[data-s="risk"] { border-color: ${PALETTE.signal}; }
.sw-hp[data-side="wright"][data-risk] { border-color: ${PALETTE.signal}; }
.sw-hp[data-side="drowned"] { border-radius: 1px; }
.sw-hp__top { position: absolute; left: 50%; bottom: calc(100% + 3px); transform: translateX(-50%);
  display: flex; gap: 3px; align-items: stretch; white-space: nowrap; }
.sw-hp__top[hidden], .sw-hp__top > [hidden] { display: none; }
.sw-hp__top > span { display: flex; align-items: center; height: 17px; box-sizing: border-box;
  padding: 0 4px; border-radius: 3px; background: ${PALETTE.outline}; border: 1px solid currentColor;
  font: 700 14px/1 var(--sw-font-display, system-ui, sans-serif); font-variant-numeric: tabular-nums; }
.sw-hp__top > span[data-t]::before { content: attr(data-t); }
.sw-hp__name { color: var(--sw-w, ${BONE}); letter-spacing: 0.06em; text-transform: uppercase;
  font-size: 12px !important; }
.sw-hp__loss { color: ${BONE}; }
.sw-hp[data-side="wright"] .sw-hp__loss { color: ${PALETTE.signal}; }
.sw-hp__loss[data-armor]::after { content: ''; width: 8px; height: 9px; margin-left: 2px;
  background: currentColor; -webkit-mask: ${SHIELD_MASK} center / contain no-repeat;
  mask: ${SHIELD_MASK} center / contain no-repeat; }
.sw-hp__loss em { display: block; width: 11px; height: 11px; background: currentColor;
  -webkit-mask: ${SKULL_MASK} center / contain no-repeat; mask: ${SKULL_MASK} center / contain no-repeat; }
@media (prefers-reduced-motion: reduce) { .sw-hp i[data-s="lose"] { animation: none; } }
`;

function ensureStyles(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const el = doc.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  doc.head.append(el);
}

/** Typed OM handles, where the browser has them: a move then allocates no string. */
export interface Typed {
  x: { value: number };
  y: { value: number };
  value: unknown;
  map: { set(name: string, value: unknown): void };
}

interface Plate {
  el: HTMLElement;
  num: HTMLElement;
  top: HTMLElement;
  name: HTMLElement;
  lossEl: HTMLElement;
  picked: boolean;
  /** Refine3 #5: a boss off the spotlight shows its number only; a threatened unit no tag. */
  compact: boolean;
  threat: boolean;
  /** marks15: pips the Drowned's telegraphed hits will take (-1: not threatened). */
  risk: number;
  pips: HTMLElement[];
  typed: Typed | null;
  /** What the plate last showed: written again only when one of these changes. */
  id: string;
  hp: number;
  max: number;
  lose: number;
  kill: boolean;
  armor: boolean;
  shown: boolean;
  /** hint32: faint, over the Hint's tile. */
  faint: boolean;
  /** hint32: its unit stands on the Hint's tile. */
  own: boolean;
  /** Where the plate sits now (its bottom centre), CSS px. */
  px: number;
  py: number;
  /** The caret's offset from the plate's left edge, CSS px, as last written. */
  cx: number;
  /** This frame: the unit's index in `frame`'s list (its box in `bodies`). */
  ui: number;
  /** This frame: shown, the anchor over the head, and the placed bottom centre. */
  want: boolean;
  ax: number;
  ay: number;
  x: number;
  y: number;
  /** Outer size (from the pip count, plus the tag row when shown) and the number's width. */
  w: number;
  h: number;
  left: number;
  right: number;
}

/** The screen box plates may show in (CSS px on the canvas): the board's own space. */
export interface HealthRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const NO_LOSS: Loss = { lose: 0, kill: false };
/** Gap between a unit's head and its plate's caret tip, CSS px. */
const GAP = 2;

/** How far a unit's plate reaches above its head, CSS px (gap, caret and plate): a preview
 * glyph over the unit sits just above this (ux10). */
export function plateReach(max: number): number {
  return GAP + CARET + plateSize(max)[1];
}
/** The share of another unit's body a plate may cover before it steps aside (daily31). */
export const PLATE_COVER = 0.06;

/**
 * The share of a body's screen box (x0..x1 across, y0 its top, y1 its feet) that a plate w by h
 * covers when its bottom centre is at (ax, ay). Pure.
 */
export function plateCover(
  ax: number,
  ay: number,
  w: number,
  h: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
): number {
  const iw = Math.min(ax + w / 2, x1) - Math.max(ax - w / 2, x0);
  const ih = Math.min(ay, y1) - Math.max(ay - h, y0);
  const area = (x1 - x0) * (y1 - y0);
  return iw <= 0 || ih <= 0 || area <= 0 ? 0 : (iw * ih) / area;
}

/**
 * daily31: how far a plate steps aside (CSS px, + right) so it clears another unit's body it
 * would cover more than PLATE_COVER of. It steps to the side its own head is on (to the right
 * when one stands straight behind the other), and no further than half its width, so its caret
 * still points down at its own head. Pure.
 */
export function plateDodge(
  ax: number,
  ay: number,
  w: number,
  h: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
): number {
  if (plateCover(ax, ay, w, h, x0, x1, y0, y1) <= PLATE_COVER) return 0;
  const right = ax >= (x0 + x1) / 2;
  const need = right ? x1 + CLEAR - (ax - w / 2) : x0 - CLEAR - (ax + w / 2);
  const cap = w / 2;
  return Math.max(-cap, Math.min(cap, need));
}

/** A step must beat a nearer one by this share of a body to be taken (no flicker on a tie). */
const STEP_WINS = 0.02;

/**
 * daily31 (panel23g-b #2: "Hesper stands directly in front of Wren. Her pip plate sits on Wren's
 * body"): the step aside (CSS px, + right) that takes a plate off the other units' bodies.
 * `bodies` is x, y, w, h per unit (w 0 for none) and `self` the plate's own unit. Of staying put
 * and of stepping clear of each body it covers, to either side, it takes the place where the
 * most-covered body is covered least; so a step never lands it on a third unit, and in a crowd
 * with no free side it stays where it does least harm. Pure.
 */
export function plateStep(
  ax: number,
  ay: number,
  w: number,
  h: number,
  bodies: readonly number[],
  self: number,
): number {
  const worst = (dx: number): number => {
    let m = 0;
    for (let i = 0; i * 4 + 3 < bodies.length; i++) {
      const bw = bodies[i * 4 + 2]!;
      if (i === self || bw <= 0) continue;
      const bx = bodies[i * 4]!;
      const by = bodies[i * 4 + 1]!;
      const c = plateCover(ax + dx, ay, w, h, bx, bx + bw, by, by + bodies[i * 4 + 3]!);
      if (c > m) m = c;
    }
    return m;
  };
  let best = 0;
  let least = worst(0);
  if (least <= PLATE_COVER) return 0;
  for (let i = 0; i * 4 + 3 < bodies.length; i++) {
    const bw = bodies[i * 4 + 2]!;
    if (i === self || bw <= 0) continue;
    const bx = bodies[i * 4]!;
    const by = bodies[i * 4 + 1]!;
    const d = plateDodge(ax, ay, w, h, bx, bx + bw, by, by + bodies[i * 4 + 3]!);
    if (d === 0) continue;
    // Its own side first, then the other way round the same body.
    const other = Math.max(
      -w / 2,
      Math.min(w / 2, d > 0 ? bx - CLEAR - (ax + w / 2) : bx + bw + CLEAR - (ax - w / 2)),
    );
    for (const dx of [d, other]) {
      const m = worst(dx);
      if (m < least - STEP_WINS || (m < least + 1e-9 && Math.abs(dx) < Math.abs(best))) {
        least = m;
        best = dx;
      }
    }
  }
  return best;
}

/** Most tries to clear one plate of the others before it settles where it is. */
const TRIES = 8;
/** How far past its own width a plate may step aside from its head before it goes up, px. */
const SIDE_SLACK = 12;

export class HealthPips {
  readonly host: HTMLElement;
  private readonly doc: Document;
  private readonly plates: Plate[] = [];
  private readonly loss = new Map<UnitId, Loss>();
  private readonly scr = { px: 0, py: 0 };
  /** Plate indices in placing order (nearest the camera first), reused. */
  private order = new Int32Array(16);
  /** The picked wright: her plate names her (readable1). */
  picked: UnitId | null = null;
  /**
   * Refine2 (critic-casual #3, one overlay stack per unit): a plate shows only where it says
   * something, on the picked wright, a hurt unit, a unit the preview hurts, and a boss. A unit
   * at full health carries no plate, so the board reads as units, not pips.
   */
  quiet = false;
  /**
   * Refine3 #5: units with a threat diamond on their tile this frame (overlays.ts), whose plate
   * then carries no tag, and the tiles the selection targets, whose units show their pips.
   */
  threatened: ReadonlySet<UnitId> | null = null;
  /**
   * marks15: damage each unit will take from the Drowned's telegraphed hits (overlays.ts
   * `threatDmg`; 0 a hit with no number). Such a unit shows its plate, red-rimmed, with the pips
   * the hits will take hollow: the one mark that replaces the red damage diamond on its tile.
   */
  threatDmg: ReadonlyMap<UnitId, number> | null = null;
  targetTiles: readonly { x: number; y: number }[] | null = null;
  /**
   * hint32 (panel23h-a #4: Wren's pips lay over the tile the Hint pointed at): the box of the
   * Hint's pin and tile. A plate over it goes faint, so the tile under it can be seen and found.
   */
  yieldTo: { x: number; y: number; w: number; h: number } | null = null;
  /** The Hint's tile: the plate of a unit standing on it does not go faint. */
  yieldTile: { x: number; y: number } | null = null;
  /** Screen centres (x, y pairs) of this frame's threat diamonds: a plate under one drops its tag. */
  diamonds: readonly number[] | null = null;

  /**
   * Polish5 (critic4 #4): every unit's screen box (x, y, w, h per unit, in the order `frame` gets
   * them). A picked wright's name tag that would cover another unit is dropped (HESPER's tag hid
   * Osric): the card rail and the selection ring already say who is picked.
   */
  bodies: readonly number[] | null = null;

  /** polish32: this frame's shown plates (x, y, w, h each, CSS px), for the floor words to keep off. */
  readonly boxes: number[] = [];

  /** A name tag over the plate anchored at (ax, ay) would cover a unit other than `self`. */
  private tagCovers(self: number, ax: number, ay: number): boolean {
    const b = this.bodies;
    if (!b) return false;
    // The tag row: about 60 by 20 px over the plate's pip row (16 px) that ends at the anchor.
    const x0 = ax - 32;
    const x1 = ax + 32;
    const y0 = ay - 16 - TOP_H - 2;
    const y1 = ay - 14;
    for (let i = 0; i * 4 + 3 < b.length; i++) {
      if (i === self) continue;
      const w = b[i * 4 + 2]!;
      if (w <= 0) continue;
      const bx = b[i * 4]!;
      const by = b[i * 4 + 1]!;
      const bh = b[i * 4 + 3]!;
      if (bx < x1 && bx + w > x0 && by < y1 && by + bh > y0) return true;
    }
    return false;
  }

  /**
   * fix26c: a plate of size `size` whose caret tip is at (ax, ay) would cover the head (the top
   * half of the screen box) of a hero other than `self`.
   */
  private onHeroHead(
    self: number,
    units: readonly UnitView[],
    ax: number,
    ay: number,
    size: readonly [number, number],
  ): boolean {
    const b = this.bodies;
    if (!b) return false;
    const x0 = ax - size[0] / 2;
    const x1 = ax + size[0] / 2;
    const y0 = ay - size[1];
    for (let i = 0; i * 4 + 3 < b.length && i < units.length; i++) {
      if (i === self || units[i]!.side !== 'wright' || units[i]!.gone) continue;
      const w = b[i * 4 + 2]!;
      if (w <= 0) continue;
      const bx = b[i * 4]!;
      const by = b[i * 4 + 1]!;
      const bh = b[i * 4 + 3]! / 2;
      if (bx < x1 && bx + w > x0 && by < ay && by + bh > y0) return true;
    }
    return false;
  }

  /** A threat diamond's box (26 px, overlays-dom) overlaps a name tag over this anchor. */
  private underDiamond(ax: number, ay: number): boolean {
    const d = this.diamonds;
    if (!d) return false;
    for (let i = 0; i + 1 < d.length; i += 2) {
      // The name tag is about 56 by 20 px, over a 16 px pip row that ends at the anchor; the
      // diamond is 26 px round its centre.
      const dy = d[i + 1]!;
      if (Math.abs(d[i]! - ax) < 28 + 13 && dy > ay - 36 - 13 && dy < ay - 16 + 13) {
        return true;
      }
    }
    return false;
  }

  /** Picked, or a Drowned on a tile the selection targets: the plate shows its pips (refine3 #5). */
  private spotlit(u: UnitView): boolean {
    if (u.id === this.picked) return true;
    const t = this.targetTiles;
    // A wright on a lit tile is not what the player aims at; a hurt one shows by its preview.
    if (!t || u.side === 'wright') return false;
    const ux = Math.round(u.x);
    const uy = Math.round(u.y);
    for (let i = 0; i < t.length; i++) {
      const p = t[i]!;
      if (p.x >= ux && p.x < ux + u.size && p.y >= uy && p.y < uy + u.size) return true;
    }
    return false;
  }

  /**
   * `parent` is the overlay layer the plates live in (the layer goes in first, under the HUD).
   * `project` writes the screen point (CSS px on the canvas) of the top of a unit's head into
   * `out`, or returns false when the unit has no place on the board right now.
   */
  constructor(
    parent: HTMLElement,
    private readonly project: (u: UnitView, out: { px: number; py: number }) => boolean,
  ) {
    this.doc = parent.ownerDocument;
    ensureStyles(this.doc);
    this.host = this.doc.createElement('div');
    this.host.className = 'sw-hpl';
    this.host.setAttribute('aria-hidden', 'true');
    parent.prepend(this.host);
  }

  /** Mark what `preview` would take from each unit as it stands now, or clear with null. */
  setPreview(preview: Preview | null, now: readonly UnitView[]): void {
    const after = preview?.state.battle?.units;
    if (after) previewLoss(now, after, this.loss);
    else this.loss.clear();
    for (const e of preview?.events ?? []) {
      if (e.type !== 'damage' || !e.mods.includes('armor')) continue;
      const l = this.loss.get(e.unit);
      if (l && !l.kill) l.armor = true;
    }
  }

  /** What the current preview takes from a unit (for tests and probes). */
  lossOf(id: UnitId): Loss {
    return this.loss.get(id) ?? NO_LOSS;
  }

  /**
   * Once a frame: one plate per unit on the board, over its head. `tuck` hides them all (the
   * see-through hold, where units fade so the tiles behind can be tapped). A plate whose anchor
   * leaves `rect` (zoomed in, under a rail or strip) hides too.
   */
  frame(units: readonly UnitView[], rect: HealthRect, tuck: boolean): void {
    let n = 0;
    for (let i = 0; i < units.length; i++) {
      const u = units[i]!;
      // bossfeel15: a Drowned at 0 is dying: no "0" plate left over its sinking body.
      if (u.gone || u.maxHp <= 0 || (u.hp <= 0 && u.side !== 'wright')) continue;
      let p = this.plates[n];
      if (!p) {
        p = this.newPlate();
        this.plates.push(p);
      }
      n++;
      // hint32: the unit the Hint points at keeps its own plate whole.
      const yt = this.yieldTile;
      p.own = !!yt && yt.x >= u.x && yt.x < u.x + u.size && yt.y >= u.y && yt.y < u.y + u.size;
      const l = this.loss.get(u.id) ?? NO_LOSS;
      let show = !tuck && u.alpha > 0.5;
      // Refine3 #5 (critic2: five overlays on one unit): pips only on the picked unit, a unit
      // the selection targets, and one the preview hurts. A boss keeps a small number plate.
      // marks15: a unit the Drowned will hit shows the pips at risk (unless a preview says more).
      const td = l.lose > 0 || l.kill ? undefined : this.threatDmg?.get(u.id);
      const risk = td === undefined ? -1 : Math.min(td, Math.max(0, u.hp));
      const lit = this.spotlit(u) || l.lose > 0 || l.kill || risk >= 0;
      const boss = u.size >= 2 || u.maxHp >= 5;
      if (show && this.quiet && !lit && !boss) show = false;
      const compact = this.quiet && !lit && boss;
      let threat = this.threatened?.has(u.id) ?? false;
      if (show && !this.project(u, this.scr)) show = false;
      if (show) {
        p.ax = Math.round(this.scr.px * 2) / 2;
        p.ay = Math.round(this.scr.py * 2) / 2 - GAP - CARET;
        // A neighbour's diamond over the name tag drops the name (a previewed loss stays).
        if (!threat && l.lose === 0 && !l.kill && this.underDiamond(p.ax, p.ay)) threat = true;
        // Nor may the name cover another unit (polish5); a previewed loss still shows.
        if (!threat && l.lose === 0 && !l.kill && this.tagCovers(i, p.ax, p.ay)) threat = true;
        show =
          p.ax >= rect.x &&
          p.ax <= rect.x + rect.width &&
          p.ay >= rect.y &&
          p.ay <= rect.y + rect.height;
        // fix26c (panel23d: Hesper's pips sat on Osric's head, the two read as one): the picked
        // hero's plate over another hero's head steps away when it says nothing new. Her card's
        // hearts already show her health; a previewed loss or a threat keeps the plate.
        if (
          show &&
          u.side === 'wright' &&
          u.id === this.picked &&
          l.lose === 0 &&
          !l.kill &&
          risk < 0 &&
          this.onHeroHead(i, units, p.ax, p.ay, plateSize(u.maxHp))
        ) {
          show = false;
        }
      }
      p.want = show;
      p.ui = i;
      // A preview is read against the unit at rest; mid-playback health never over-marks.
      const lose = Math.min(l.lose, u.hp);
      if (
        p.id !== u.id ||
        p.hp !== u.hp ||
        p.max !== u.maxHp ||
        p.lose !== lose ||
        p.kill !== l.kill ||
        p.armor !== !!l.armor ||
        p.picked !== (u.id === this.picked) ||
        p.compact !== compact ||
        p.threat !== threat ||
        p.risk !== risk
      ) {
        this.fill(p, u, lose, l.kill, compact, threat, risk, !!l.armor);
      }
    }
    this.place(n);
    this.boxes.length = 0;
    for (let i = 0; i < n; i++) {
      const p = this.plates[i]!;
      const show = p.want;
      // frame18: a unit on a side corner tile stands a quarter tile in from the screen's side;
      // its plate stays on screen (the caret still points at the head).
      if (show && p.w > 0) {
        p.x = Math.max(rect.x + p.w / 2 + 2, Math.min(rect.x + rect.width - p.w / 2 - 2, p.x));
      }
      if (show && (p.x !== p.px || p.y !== p.py)) this.move(p, p.x, p.y);
      if (show) {
        // The caret points at the head even when the plate had to step aside.
        const cx = Math.round(Math.max(CARET + 1, Math.min(p.w - CARET - 1, p.ax - p.x + p.w / 2)));
        if (cx !== p.cx) {
          p.cx = cx;
          p.el.style.setProperty('--cx', `${cx}px`);
        }
      }
      const y = this.yieldTo;
      const faint =
        show &&
        !!y &&
        !p.own &&
        p.x + p.w / 2 > y.x &&
        p.x - p.w / 2 < y.x + y.w &&
        p.y > y.y &&
        p.y - p.h < y.y + y.h;
      if (faint !== p.faint) {
        p.faint = faint;
        p.el.toggleAttribute('data-yield', faint);
      }
      if (show !== p.shown) {
        p.shown = show;
        p.el.hidden = !show;
      }
      if (show && p.w > 0)
        this.boxes.push(p.x - p.w / 2 - p.left, p.y - p.h, p.w + p.left + p.right, p.h);
    }
    for (let i = n; i < this.plates.length; i++) {
      const p = this.plates[i]!;
      if (p.shown) {
        p.shown = false;
        p.el.hidden = true;
      }
    }
  }

  /**
   * Lay the shown plates out so no two overlap (critic3: plates of adjacent units overlapped).
   * Plates nearest the camera (lowest on screen) keep their place over the head; each later one
   * takes the smallest step (left, right or up) that clears every plate already placed. No
   * allocation: an index array reused, plain number fields.
   */
  private place(n: number): void {
    if (this.order.length < n) this.order = new Int32Array(Math.max(n, this.order.length * 2));
    const ord = this.order;
    let m = 0;
    for (let i = 0; i < n; i++) {
      const p = this.plates[i]!;
      if (!p.want) continue;
      // Insertion sort by anchor height, lowest on screen first.
      let k = m++;
      while (k > 0 && this.plates[ord[k - 1]!]!.ay < p.ay) {
        ord[k] = ord[k - 1]!;
        k--;
      }
      ord[k] = i;
    }
    for (let a = 0; a < m; a++) {
      const p = this.plates[ord[a]!]!;
      p.x = p.ax + (this.bodies ? plateStep(p.ax, p.ay, p.w, p.h, this.bodies, p.ui) : 0);
      p.y = p.ay;
      for (let t = 0; t < TRIES; t++) {
        let hit: Plate | null = null;
        for (let b = 0; b < a; b++) {
          const q = this.plates[ord[b]!]!;
          if (HealthPips.overlap(p, q)) {
            hit = q;
            break;
          }
        }
        if (!hit) break;
        // Candidate steps from where it is now: beside the other plate, or above it.
        const toRight = hit.x + hit.w / 2 + hit.right + CLEAR + p.left + p.w / 2 - p.x;
        const toLeft = hit.x - hit.w / 2 - hit.left - CLEAR - p.right - p.w / 2 - p.x;
        const up = hit.y - hit.h - CLEAR - p.y;
        // Beside, not on top (critic5: a crab's plate stacked on Wren's read as hers): step to
        // the side the head is on, so plates stay on one row, each caret leaning to its own
        // head. Up only once a plate has been pushed a whole width aside already.
        const side = p.ax >= hit.ax ? toRight : toLeft;
        if (Math.abs(p.x + side - p.ax) <= p.w + SIDE_SLACK) p.x += side;
        else p.y += up;
      }
    }
  }

  /** Whether two placed plates (with their number and cross) come within CLEAR of each other. */
  private static overlap(p: Plate, q: Plate): boolean {
    const pl = p.x - p.w / 2 - p.left;
    const pr = p.x + p.w / 2 + p.right;
    const ql = q.x - q.w / 2 - q.left;
    const qr = q.x + q.w / 2 + q.right;
    if (pr + CLEAR <= ql || qr + CLEAR <= pl) return false;
    // y is the bottom edge; the plate rises h above it.
    return !(p.y + CLEAR <= q.y - q.h || q.y + CLEAR <= p.y - p.h);
  }

  dispose(): void {
    this.host.remove();
    this.plates.length = 0;
    this.loss.clear();
  }

  private newPlate(): Plate {
    const el = this.doc.createElement('div');
    el.className = 'sw-hp';
    el.hidden = true;
    const num = this.doc.createElement('b');
    num.hidden = true;
    const top = this.doc.createElement('div');
    top.className = 'sw-hp__top';
    top.hidden = true;
    const name = this.doc.createElement('span');
    name.className = 'sw-hp__name';
    const lossEl = this.doc.createElement('span');
    lossEl.className = 'sw-hp__loss';
    top.append(name, lossEl);
    el.append(num, top);
    this.host.append(el);
    return {
      el,
      num,
      top,
      name,
      lossEl,
      picked: false,
      compact: false,
      threat: false,
      risk: -1,
      pips: [],
      typed: typedOf(el),
      id: '',
      hp: -1,
      max: -1,
      lose: -1,
      kill: false,
      armor: false,
      shown: false,
      faint: false,
      own: false,
      px: Number.NaN,
      py: Number.NaN,
      cx: Number.NaN,
      ui: -1,
      want: false,
      ax: 0,
      ay: 0,
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      left: 0,
      right: 0,
    };
  }

  private move(p: Plate, px: number, py: number): void {
    p.px = px;
    p.py = py;
    const t = p.typed;
    if (t) {
      t.x.value = px;
      t.y.value = py;
      t.map.set('transform', t.value);
    } else {
      p.el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
    }
  }

  /** Rewrite a plate's pips. Runs only when the unit, its health or its previewed loss change. */
  private fill(
    p: Plate,
    u: UnitView,
    lose: number,
    kill: boolean,
    compact = false,
    threat = false,
    risk = -1,
    armor = false,
  ): void {
    const max = u.maxHp;
    const hp = Math.max(0, Math.min(max, u.hp));
    while (p.pips.length < max) {
      const pip = this.doc.createElement('i');
      p.pips.push(pip);
      p.el.append(pip);
    }
    for (let i = 0; i < p.pips.length; i++) {
      const pip = p.pips[i]!;
      pip.hidden = i >= max;
      if (i >= max) continue;
      pip.dataset.s =
        i >= hp ? 'off' : i >= hp - lose ? 'lose' : risk > 0 && i >= hp - risk ? 'risk' : 'on';
    }
    const d = p.el.dataset;
    p.el.style.setProperty('--n', String(Math.min(max, ROW)));
    flag(d, 'dense', max > 5);
    flag(d, 'lose', lose > 0 || kill);
    flag(d, 'kill', kill);
    flag(d, 'skull', kill && !compact);
    flag(d, 'risk', risk >= 0 && !kill);
    d.unit = u.id;
    d.side = u.side;
    d.hp = String(hp);
    d.max = String(max);
    d.losing = String(lose);
    // More health than one row counts: say the number beside the pips.
    flag(d, 'compact', compact);
    const bar = max > ROW && !compact && !kill;
    flag(d, 'bar', bar);
    if (bar) {
      // The bar's segments, as fractions of max: kept, at risk (red), the preview's loss, gone.
      const lo = hp - Math.min(hp, lose);
      const a = risk > 0 ? Math.max(0, Math.min(lo, hp - risk)) : lo;
      const pc = (n: number) => `${Math.round((n / max) * 1000) / 10}%`;
      p.el.style.setProperty('--a', pc(a));
      p.el.style.setProperty('--k', pc(lo));
      p.el.style.setProperty('--f', pc(hp));
    }
    p.num.hidden = (max <= ROW && !compact) || kill;
    if (max > ROW || compact) p.num.textContent = String(hp);
    const [w, h] = compact ? COMPACT : kill ? SKULL_PLATE : bar ? BAR_PLATE : plateSize(max);
    p.w = w;
    p.h = h;
    p.left = 0;
    p.right = 0;
    // The tag row: the previewed loss over its own unit, and the picked wright's name.
    const picked = u.id === this.picked;
    const tag = plateTag(u.side, u.id, lose, kill, picked, threat);
    // marks15: the kill is the skull in the plate itself; the tag row stays empty.
    p.top.hidden = !tag.name;
    p.name.hidden = !tag.name;
    if (tag.name) p.name.dataset.t = tag.name;
    // truth15 + marks15: pips carry the loss; only a loss the armor cut keeps its number, with a
    // shield, so the player sees why the blow came in under the card's figure.
    const armorCut = armor && !kill && lose > 0;
    p.lossEl.hidden = !armorCut;
    if (armorCut) {
      p.lossEl.replaceChildren();
      p.lossEl.dataset.t = `\u2212${lose}`;
      p.lossEl.dataset.armor = '';
      p.top.hidden = false;
    } else delete p.lossEl.dataset.armor;
    // The probe still reads the loss on the plate (tests): "kill" or "-N".
    const lossData = kill ? 'kill' : lose > 0 ? `-${lose}` : '';
    if (lossData) d.loss = lossData;
    else delete d.loss;
    if (u.side === 'wright') p.el.style.setProperty('--sw-w', WRIGHT_COLOURS[u.id] ?? BONE);
    if (!p.top.hidden) p.h += TOP_H;
    p.picked = picked;
    p.compact = compact;
    p.threat = threat;
    p.risk = risk;
    p.id = u.id;
    // daily31: whose plate this is (the e2e reads it against the bodies round it).
    p.el.dataset.u = u.id;
    p.hp = u.hp;
    p.max = max;
    p.lose = lose;
    p.kill = kill;
    p.armor = armor;
  }
}

const WRIGHT_COLOURS: Readonly<Record<string, string>> = WRIGHT_PALETTE;

function flag(d: DOMStringMap, name: string, on: boolean): void {
  if (on) d[name] = '';
  else delete d[name];
}

/** The plate's transform as Typed OM objects to mutate, or null where there is no Typed OM. */
export function typedOf(el: HTMLElement): Typed | null {
  const g = globalThis as unknown as {
    CSS?: { px?(n: number): { value: number }; percent?(n: number): unknown };
    CSSTranslate?: new (x: unknown, y: unknown) => unknown;
    CSSTransformValue?: new (parts: unknown[]) => unknown;
  };
  const map = (el as unknown as { attributeStyleMap?: Typed['map'] }).attributeStyleMap;
  if (!map || !g.CSS?.px || !g.CSS.percent || !g.CSSTranslate || !g.CSSTransformValue) return null;
  try {
    const x = g.CSS.px(0);
    const y = g.CSS.px(0);
    const value = new g.CSSTransformValue([
      new g.CSSTranslate(x, y),
      new g.CSSTranslate(g.CSS.percent(-50), g.CSS.percent(-100)),
    ]);
    return { x, y, value, map };
  } catch {
    return null;
  }
}

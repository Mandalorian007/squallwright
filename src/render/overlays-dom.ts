/**
 * Board badges as crisp DOM tags over the canvas (D-032, lane help): the shapes and numbers that
 * must read at a glance and without colour.
 *
 *  - **Threat badges**: only a house a Drowned will hit gets one (a house icon and the hearts it
 *    costs), over its roof. marks15: a threatened unit wears none; its HP plate shows the pips
 *    the hit will take (health.ts), and the attacker's line and the hatched tile show the aim.
 *  - **Outcome badges** on a preview: "Kills", "Saves house", "Hits house!", "Hurts Osric",
 *    each an icon and a word, hung under the target's tile (refine2: never over a plate).
 *  - **Spawn labels**: "Drowned / next turn" painted on the floor of each spawn tile (refine3 #5: never a
 *    floating pill). The words are fitted to the tile's projected diamond every frame, so they
 *    stay on the tile whatever the camera's zoom, pan, pitch or yaw.
 *
 * Refine2 (critic-casual #3): chips never overlap. Each frame the chips are laid out after the
 * diamonds: one that meets a placed badge steps down (or up) until it is clear, and every chip
 * is kept inside the layer (the board's safe area) with a small margin.
 *
 * Positions come from a projection the render layer gives each frame (canvas CSS px); the layer
 * sits in the HUD's layout layer like the health plates (health.ts), under the HUD's panels.
 */
import { t } from '../content/copy';
import { THREAT_STD } from '../game/a11y/cb';
import { SKULL_MASK } from './health';

export type BadgeKind =
  'threat' | 'kill' | 'save' | 'hit' | 'hurt' | 'down' | 'fell' | 'spawn' | 'done';

export interface BoardBadge {
  kind: BadgeKind;
  x: number;
  y: number;
  /** Threat: the damage (0 shows "!"). Kill: how many on this tile (shown when > 1). */
  n?: number;
  /** Outcome text ("Kills", "Saves house"...). */
  text?: string;
  /** Height above the tile top to anchor at, world units. */
  lift?: number;
  /** World offset from the tile's centre, tiles (x and z). */
  ox?: number;
  oz?: number;
  /** Hang under the anchor (its top edge there) instead of centred on it. */
  below?: boolean;
  /** Threat: the small diamond (polish5: a hit on an empty tile, read but not shouted). */
  mini?: boolean;
  /**
   * Threat on a house (board13, audit #12): a house badge with the hearts the hits cost, never
   * the damage diamond a unit wears, so "2" can't be read as damage or as hearts by mistake.
   */
  house?: boolean;
  /**
   * Threat: the attack aimed here won't land if the turn ends now (critic5 #2): the weather
   * freezes its Drowned first (a snowflake), or sinks or kills it first (a cross). A muted ice
   * diamond, never the red one, so the board agrees with End turn's "Houses safe".
   */
  stopped?: 'frozen' | 'gone';
  /** Stopped: a hero the weather freezes this turn (truth15), not a Drowned's attack stopped. */
  chill?: boolean;
  /**
   * hurl12 (critic11 P1: chips floated a tile off the unit they describe): stays at its anchor,
   * only kept on screen; it never steps aside for another chip or a unit.
   */
  pin?: boolean;
  /** done: its own unit's index in the frame's unit boxes (polish32: the check keeps off the others). */
  self?: number;
}

export type Project = (
  x: number,
  y: number,
  height: number,
  ox: number,
  oz: number,
) => { px: number; py: number };

/** A floor label's layout box, CSS px, before it is fitted to its tile. */
const FLOOR = 100;
/** polish32: a check's steps off another unit, in widths and heights: aside, then down, then up. */
const DONE_STEPS = [-1.1, 0, 1.1, 0, 0, 1.1, -1.1, 0.8, 1.1, 0.8, 0, -1.1] as const;
/**
 * daily31: where a house threat badge that covers a unit may step, nearest first: (dx, dy) pairs
 * in badge widths and heights. Down its own house first, then aside.
 */
const HOUSE_STEPS: readonly number[] = [
  0, 0.5, 0.4, 0.3, -0.4, 0.3, 0, 1, 0.6, 0, -0.6, 0, 0.6, 0.8, -0.6, 0.8, 0, 1.5,
];

/** Kept clear around each chip, and from the layer's edges, CSS px. */
const GAP = 3;
const EDGE = 6;
/** polish14: a floor label's words keep this many CSS px from the screen's sides (edges16: 10). */
const FLOOR_SAFE = 10;
/** A floor label's word sizes, tried in turn (a share of the tile); the small one is the least. */
const FLOOR_SIZES = [1, 0.62] as const;
const FLOOR_SMALL = FLOOR_SIZES[1];
/** fix26d: the least a floor label shrinks to keep its words off a screen side (then it slides). */
const FLOOR_KEEP = 0.85;
/** The share of a tile's width each side of the floor words (they fill about the middle). */
const FLOOR_WORDS = 0.03;

const CSS = `
.sw-bdg-layer { position: absolute; inset: 0; overflow: hidden; pointer-events: none; contain: strict; z-index: 1; }
.sw-bdg { position: absolute; left: 0; top: 0; will-change: transform; display: flex; align-items: center;
  justify-content: center; font: 800 15px/1 system-ui, -apple-system, "Segoe UI", sans-serif; white-space: nowrap; }
.sw-bdg[hidden] { display: none; }
.sw-bdg--threat { width: 23px; height: 23px; }
.sw-bdg--threat::before { content: ''; position: absolute; inset: 3px; transform: rotate(45deg); border-radius: 4px;
  background: repeating-linear-gradient(45deg, ${THREAT_STD.mark} 0 4px, ${THREAT_STD.stripe} 4px 7px); border: 2.5px solid #1a0d14;
  box-shadow: 0 2px 0 #1a0d14; }
.sw-bdg--threat span { position: relative; color: #fff; font-size: 14px; text-shadow: 0 1px 0 #1a0d14, 0 0 3px #1a0d14; }
.sw-bdg--done { width: 16px; height: 16px; border-radius: 50%; background: #e8e2cf; color: #0f1830;
  border: 2px solid #0f1830; box-sizing: border-box; font: 900 11px/1 system-ui, sans-serif;
  box-shadow: 0 2px 0 #0f1830; }
.sw-bdg--threat.sw-bdg--mini { width: 18px; height: 18px; }
.sw-bdg--mini::before { inset: 2px; border-width: 2px; box-shadow: 0 1px 0 #1a0d14; }
.sw-bdg--mini span { font-size: 11px; }
.sw-bdg--threat.sw-bdg--stopped::before { background: #cfe8f2; border-color: #22404f; box-shadow: 0 2px 0 #22404f; }
.sw-bdg--stopped span { color: #1d4d66; font-size: 13px; text-shadow: none; }
.sw-bdg--threat.sw-bdg--house { width: auto; min-width: 26px; height: 24px; padding: 0 5px; gap: 2px;
  background: #c8202c; border: 2.5px solid #1a0d14; border-radius: 7px; box-shadow: 0 2px 0 #1a0d14; box-sizing: border-box; }
.sw-bdg--house::before { display: none; }
.sw-bdg--house i { width: 15px; height: 14px; background: #fff;
  clip-path: polygon(50% 0, 100% 45%, 86% 45%, 86% 100%, 14% 100%, 14% 45%, 0 45%); }
.sw-bdg--house span { font-size: 12px; }
.sw-bdg--threat.sw-bdg--pill { width: auto; height: 22px; padding: 0 8px 0 6px; }
.sw-bdg--pill::before { inset: 0; transform: none; border-radius: 11px; }
.sw-bdg--pill span { font-size: 12px; font-weight: 900; letter-spacing: 0.02em; }
.sw-bdg--out { gap: 3px; padding: 3px 7px 3px 4px; border-radius: 12px; border: 2.5px solid #0f1830;
  box-shadow: 0 2px 0 #0f1830; font-size: 13px; letter-spacing: 0.01em; animation: sw-bdg-pop 0.22s ease-out; }
.sw-bdg--out i { font-style: normal; display: inline-flex; width: 17px; height: 17px; border-radius: 50%;
  align-items: center; justify-content: center; font-size: 11px; background: #0f1830; color: #fff; }
.sw-bdg--kill { background: #ffcf33; color: #2a1a00; }
.sw-bdg--save { background: #38d39f; color: #04281b; }
.sw-bdg--hit { background: #c62828; color: #fff; }
.sw-bdg--hit i { background: #fff; color: #c62828; }
/* chain18: a hero your own Bolt shocks: amber with a dark keyline and a warning triangle, never
   the Drowned's red (threat) or Wren's gold (the kill chip). Small: "−1" at the hero's feet. */
.sw-bdg--out.sw-bdg--hurt { background: #ff9d2e; color: #1f1000; font-size: 13px; font-weight: 900;
  padding: 1px 6px 1px 3px; gap: 2px; border-color: #1f1000; border-width: 2px; box-shadow: 0 2px 0 #1f1000; }
.sw-bdg--hurt i { width: 15px; height: 14px; border-radius: 0; background: #1f1000; color: #ff9d2e;
  clip-path: polygon(50% 0, 100% 100%, 0 100%); font-size: 10px; font-weight: 900; padding-top: 3px; box-sizing: border-box; }
.sw-bdg--out b { font-weight: 900; margin-left: 2px; }
.sw-bdg--spawn { width: ${FLOOR}px; height: ${FLOOR}px; transform-origin: 0 0; flex-direction: column;
  color: #e2d6ff; font: 900 ${FLOOR * 0.25}px/0.92 system-ui, -apple-system, "Segoe UI", sans-serif;
  text-transform: uppercase; letter-spacing: 0.02em; text-align: center; opacity: 0.9;
  text-shadow: 0 0 3px #22143a, 0 0 6px #22143a, 0 2px 0 #22143a; }
/* gatefix31 (i18n22 xx at 390x844): a long locale's "then move" line ran 112 px out of the 100 px
   box. cap38 (iPhone 667x375, Spanish: "AHOGADO / S"): the words wrap only at a space, never
   inside a word; a word wider than the box sets its line a little smaller (fitFloor). */
.sw-bdg--spawn span { max-width: 100%; white-space: normal; overflow-wrap: normal; word-break: normal; }
.sw-bdg--spawn span:first-child { font-size: ${FLOOR * 0.17}px; letter-spacing: 0; }
.sw-bdg--spawn span + span { font-size: ${FLOOR * 0.13}px; letter-spacing: 0; margin-top: ${FLOOR * 0.04}px; opacity: 0.9; }
.sw-bdg--out.sw-bdg--down { background: #d42a1f; color: #fff; font-size: 15px; font-weight: 900;
  letter-spacing: 0.05em; padding: 4px 9px 4px 4px; border-color: #1a0508; box-shadow: 0 2px 0 #1a0508;
  text-shadow: 0 1px 0 #5a0a06; animation: sw-bdg-pop 0.22s ease-out, sw-bdg-danger 0.9s ease-in-out 0.22s infinite; }
.sw-bdg--down i { width: 20px; height: 20px; background: #fff; }
.sw-bdg--down i::before { content: ''; width: 13px; height: 13px; background: #a3150c;
  -webkit-mask: ${SKULL_MASK} center / contain no-repeat; mask: ${SKULL_MASK} center / contain no-repeat; }
.sw-bdg--out.sw-bdg--fell { background: #1a0508; color: #fff; font-size: 14px; font-weight: 900;
  letter-spacing: 0.05em; padding: 3px 8px 3px 3px; border-color: #d42a1f; box-shadow: 0 2px 0 #000; }
.sw-bdg--fell i { width: 20px; height: 20px; background: #d42a1f; }
.sw-bdg--fell i::before { content: ''; width: 13px; height: 13px; background: #fff;
  -webkit-mask: ${SKULL_MASK} center / contain no-repeat; mask: ${SKULL_MASK} center / contain no-repeat; }
@keyframes sw-bdg-danger { 0%, 100% { box-shadow: 0 2px 0 #1a0508, 0 0 0 0 rgba(255, 70, 50, 0.0); }
  50% { box-shadow: 0 2px 0 #1a0508, 0 0 0 4px rgba(255, 70, 50, 0.55); } }
@keyframes sw-bdg-pop { from { transform: var(--t) scale(0.6); opacity: 0; } to { transform: var(--t) scale(1); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .sw-bdg--out, .sw-bdg--out.sw-bdg--down { animation: none; } }
`;

/** The icon each outcome badge leads with: shape, not colour, says what it is. */
const ICON: Record<Exclude<BadgeKind, 'threat' | 'spawn' | 'done'>, string> = {
  kill: '✕',
  save: '✓',
  hit: '!',
  // chain18: a warning triangle (the "!" in it); the words say the loss ("−1").
  hurt: '!',
  // ally8: the skull is a CSS mask on the icon (health.ts's pixels), not a glyph.
  down: '',
  // fall9: a Drowned a push sends to its death: the same skull, red on a dark chip.
  fell: '',
};

/**
 * cap38 (iPhone 667x375, Spanish: "AHOGADO / S" at 7 px): a floor label's line whose longest word
 * is wider than the label's box sets that line smaller until it fits, so no word is ever cut in
 * two. Run once per content (a write, then reads); a hidden label is shown for the measure.
 */
export function fitFloor(el: HTMLElement): void {
  const was = el.hidden;
  if (was) el.hidden = false;
  for (const s of el.querySelectorAll<HTMLElement>(':scope > span')) {
    s.style.fontSize = '';
    for (let k = 0; k < 4 && s.clientWidth > 0 && s.scrollWidth > s.clientWidth + 0.5; k++) {
      const px = Number.parseFloat(getComputedStyle(s).fontSize);
      if (!(px > 0)) break;
      s.style.fontSize = `${Math.floor(((px * s.clientWidth) / s.scrollWidth) * 10) / 10}px`;
    }
  }
  if (was) el.hidden = true;
}

export class BoardBadges {
  private readonly layer: HTMLDivElement;
  private readonly style: HTMLStyleElement;
  private readonly pool: HTMLDivElement[] = [];
  /** What each pooled element shows, so the DOM is written only on change. */
  private readonly shown: string[] = [];

  constructor(host: HTMLElement) {
    const doc = host.ownerDocument;
    this.style = doc.createElement('style');
    this.style.textContent = CSS;
    doc.head.append(this.style);
    this.layer = doc.createElement('div');
    this.layer.className = 'sw-bdg-layer';
    this.layer.dataset.testid = 'board-badges';
    host.prepend(this.layer);
  }

  /** Each pooled element's size (measured once per content), CSS px. */
  private readonly sizes: number[] = [];
  /** This frame's placed boxes: x, y, w, h per badge. */
  private box = new Float64Array(64);

  /** Place every badge for this frame; hide the rest. */
  frame(
    items: readonly BoardBadge[],
    project: Project,
    show = true,
    avoid: readonly number[] | null = null,
  ): void {
    this.avoid = avoid;
    let n = 0;
    if (show) {
      const lw = this.layer.clientWidth;
      const lh = this.layer.clientHeight;
      if (this.box.length < items.length * 4) this.box = new Float64Array(items.length * 8);
      const box = this.box;
      for (const b of items) {
        const el = this.el(n);
        const key = `${b.kind}|${b.n ?? ''}|${b.text ?? ''}|${b.mini ? 1 : 0}|${b.stopped ?? ''}|${b.house ? 1 : 0}`;
        // A floor label shows or hides itself (it may step aside for a unit), never both a frame.
        if (el.hidden && b.kind !== 'spawn') el.hidden = false;
        if (this.shown[n] !== key) {
          this.shown[n] = key;
          this.fill(el, b);
          // Measure once per content (a write-then-read, but only when the chip changes).
          this.sizes[n * 2] = el.offsetWidth;
          this.sizes[n * 2 + 1] = el.offsetHeight;
        }
        if (b.kind === 'spawn') {
          this.floor(el, b, project, n);
          n++;
          continue;
        }
        const w = this.sizes[n * 2] ?? 0;
        const h = this.sizes[n * 2 + 1] ?? 0;
        const p = project(
          b.x,
          b.y,
          b.lift ?? (b.kind === 'threat' ? 0.05 : 0.9),
          b.ox ?? 0,
          b.oz ?? 0,
        );
        let x = p.px - w / 2;
        let y = b.below ? p.py : p.py - h / 2;
        const chip = (b.kind !== 'threat' || !!b.text) && b.kind !== 'done';
        if (chip && b.pin && lw > 0 && lh > 0) {
          // board13 (audit #2): a pinned chip keeps its anchor, but never covers a threat badge
          // placed before it: it drops just under the one it meets.
          for (let tries = 0; tries < 4; tries++) {
            const hit = this.overlap(box, n, x, y, w, h);
            if (hit < 0) break;
            y = box[hit * 4 + 1]! + box[hit * 4 + 3]! + GAP;
          }
          x = Math.max(EDGE, Math.min(lw - EDGE - w, x));
          y = Math.max(EDGE, Math.min(lh - EDGE - h, y));
        } else if (chip && lw > 0 && lh > 0) {
          // Polish5 (critic4 #4): a chip never covers a unit or another badge. Try spots
          // round its anchor, nearest first (down, up, then aside), and take the first clear
          // one; if none is, the old rule: step clear of the badges, down first, then up.
          const spot = this.clearSpot(box, n, x, y, w, h, lw, lh);
          if (spot) {
            x = this.spotX;
            y = this.spotY;
          } else {
            for (let tries = 0; tries < 8; tries++) {
              const hit = this.overlap(box, n, x, y, w, h);
              if (hit < 0) break;
              const down = box[hit * 4 + 1]! + box[hit * 4 + 3]! + GAP;
              const up = box[hit * 4 + 1]! - h - GAP;
              y = down + h <= lh - EDGE || up < EDGE ? down : up;
            }
            x = Math.max(EDGE, Math.min(lw - EDGE - w, x));
            y = Math.max(EDGE, Math.min(lh - EDGE - h, y));
          }
        } else if (b.kind === 'done' && b.self !== undefined && lw > 0 && lh > 0) {
          // polish32 (panel23h-b: at 360 B2 T2 Wren's ✓ sat on Osric, a step in front of her): a
          // check over another unit's body moves to its nearest clear spot round her feet.
          if (this.onUnit(x, y, w, h, b.self)) {
            for (let c = 0; c < DONE_STEPS.length; c += 2) {
              const cx = x + DONE_STEPS[c]! * w;
              const cy = y + DONE_STEPS[c + 1]! * h;
              if (this.onUnit(cx, cy, w, h, b.self)) continue;
              x = cx;
              y = cy;
              break;
            }
          }
          x = Math.max(EDGE, Math.min(lw - EDGE - w, x));
          y = Math.max(EDGE, Math.min(lh - EDGE - h, y));
        } else if (lw > 0 && lh > 0) {
          // daily31 (panel23g-b: "the ⌂×2 threat badge sits on the near beetle's body"): a house
          // badge over a unit that stands behind its house steps down its own house, or aside,
          // to the nearest spot that covers no unit. It stays put when none is clear.
          if (b.house && this.onUnit(x, y, w, h)) {
            for (let c = 0; c < HOUSE_STEPS.length; c += 2) {
              const cx = x + HOUSE_STEPS[c]! * w;
              const cy = y + HOUSE_STEPS[c + 1]! * h;
              if (this.onUnit(cx, cy, w, h) || this.overlap(box, n, cx, cy, w, h) >= 0) continue;
              x = cx;
              y = cy;
              break;
            }
          }
          // A diamond stays whole on screen too (refine3 #5: nothing clipped at an edge).
          x = Math.max(EDGE, Math.min(lw - EDGE - w, x));
          y = Math.max(EDGE, Math.min(lh - EDGE - h, y));
        }
        box[n * 4] = x;
        box[n * 4 + 1] = y;
        box[n * 4 + 2] = w;
        box[n * 4 + 3] = h;
        const t = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        if (el.style.transform !== t) {
          el.style.transform = t;
          el.style.setProperty('--t', t);
        }
        n++;
      }
    }
    for (let i = n; i < this.pool.length; i++) {
      const el = this.pool[i]!;
      if (!el.hidden) el.hidden = true;
    }
  }

  /**
   * Fit a floor label to its tile: the box of the tile's four projected corners, the words
   * scaled into it, squashed as the floor is. Takes no room from the chips (it is on the floor).
   */
  private floor(el: HTMLDivElement, b: BoardBadge, project: Project, n: number): void {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let k = 0; k < 4; k++) {
      const p = project(b.x, b.y, b.lift ?? 0.02, k & 1 ? 0.5 : -0.5, k & 2 ? 0.5 : -0.5);
      x0 = Math.min(x0, p.px);
      x1 = Math.max(x1, p.px);
      y0 = Math.min(y0, p.py);
      y1 = Math.max(y1, p.py);
    }
    const sx = (x1 - x0) / FLOOR;
    const sy = (y1 - y0) / FLOOR;
    // A tile partly past a side edge (board3's cropped tips) keeps its words whole on screen: the
    // label slides in until its words (the middle of the tile) sit FLOOR_SAFE px inside the edge
    // (polish14: at 390 px "DROWNED" touched the screen's side). A tile wholly off screen keeps
    // its label with it.
    // edges16: but sliding takes the words off their ripple (sluice: the ring ran through
    // "HERE"). Where shrinking them about the tile's centre (no smaller than the small size
    // below) keeps them FLOOR_SAFE px in, they shrink and stay centred on the ripple instead.
    const lw = this.layer.clientWidth;
    let kMax = 1;
    if (lw > 0 && x1 > 0 && x0 < lw) {
      const half = (x1 - x0) * (0.5 - FLOOR_WORDS);
      const cx = (x0 + x1) / 2;
      const room = Math.min(cx, lw - cx) - FLOOR_SAFE;
      const fit = half > 0 ? room / half : 1;
      if (fit >= FLOOR_SMALL) {
        // fix26d (panel23d: Daily #13's right mark at 390 px): shrunk to fit, the words fell to
        // 3 px letters, read as cut off. They shrink no further than FLOOR_KEEP and slide the
        // few px left in, still on their ripple.
        kMax = Math.min(1, Math.max(fit, FLOOR_KEEP));
        const over = half * kMax - room;
        if (over > 0) {
          const dx = cx < lw - cx ? over : -over;
          x0 += dx;
          x1 += dx;
        }
      } else {
        const inset = (x1 - x0) * FLOOR_WORDS;
        const l = x0 + inset;
        const r = x1 - inset;
        const dx = l < FLOOR_SAFE ? FLOOR_SAFE - l : r > lw - FLOOR_SAFE ? lw - FLOOR_SAFE - r : 0;
        x0 += dx;
        x1 += dx;
      }
    }
    const box = this.box;
    box[n * 4] = 0;
    box[n * 4 + 1] = -1e6;
    box[n * 4 + 2] = 0;
    box[n * 4 + 3] = 0;
    // Polish5 (uxa11y #8): the words keep off units and badges. They shrink toward the tile's
    // middle first; if even small words would meet one, they go (the 3D spawn mark stays).
    const tw = x1 - x0;
    const th = y1 - y0;
    let k = 1;
    for (const k0 of FLOOR_SIZES) {
      const kk = Math.min(k0, kMax);
      // The words fill about the middle 70 % by 45 % of the diamond.
      const ww = tw * 0.7 * kk;
      const hh = th * 0.45 * kk;
      const wx = x0 + (tw - ww) / 2;
      const wy = y0 + (th - hh) / 2;
      k = kk;
      // polish32 (panel23h-a/b: Wren's pips on "DROWNED RISE HERE", Osric under "AHOGADOS SALEN
      // AQUÍ"): units and plates keep off the words' whole width; the first word runs wider than
      // the 70 % the chips use.
      const pw = tw * 0.9 * kk;
      if (this.overlap(box, n, wx, wy, ww, hh) < 0 && !this.onUnit(x0 + (tw - pw) / 2, wy, pw, hh))
        break;
      k = 0;
    }
    if (k === 0) {
      if (!el.hidden) el.hidden = true;
      return;
    }
    const ox = x0 + (tw * (1 - k)) / 2;
    const oy = y0 + (th * (1 - k)) / 2;
    const t = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px) scale(${(sx * k).toFixed(3)}, ${(sy * k).toFixed(3)})`;
    if (el.hidden) el.hidden = false;
    if (el.style.transform !== t) el.style.transform = t;
  }

  /** The unit boxes to keep chips and floor words off this frame (x, y, w, h each). */
  private avoid: readonly number[] | null = null;
  /**
   * polish32 (panel23h-a: landscape B1, Wren's pips sat on "Drowned rise here"): the shown HP
   * plates' boxes (x, y, w, h each), kept clear the same way. Set by the renderer each frame.
   */
  plates: readonly number[] | null = null;
  private spotX = 0;
  private spotY = 0;

  /**
   * (x, y, w, h) meets a unit's box (shrunk a little: a chip may touch a unit's edge), or a unit's
   * HP plate (polish32). `skip`: a unit index whose box doesn't count (a check's own wright).
   */
  private onUnit(x: number, y: number, w: number, h: number, skip = -1): boolean {
    if (this.onPlate(x, y, w, h)) return true;
    const a = this.avoid;
    if (!a) return false;
    for (let i = 0; i + 3 < a.length; i += 4) {
      if (i / 4 === skip) continue;
      const bw = a[i + 2]!;
      if (bw <= 0) continue;
      const bx = a[i]! + 3;
      const by = a[i + 1]! + 3;
      const bww = bw - 6;
      const bh = a[i + 3]! - 6;
      if (x < bx + bww && x + w > bx && y < by + bh && y + h > by) return true;
    }
    return false;
  }

  /** (x, y, w, h) comes within 2 px of a shown HP plate (polish32). */
  private onPlate(x: number, y: number, w: number, h: number): boolean {
    const pl = this.plates;
    if (!pl) return false;
    for (let i = 0; i + 3 < pl.length; i += 4) {
      const pw = pl[i + 2]!;
      if (pw <= 0) continue;
      const px = pl[i]!;
      const py = pl[i + 1]!;
      if (x < px + pw + 2 && x + w > px - 2 && y < py + pl[i + 3]! + 2 && y + h > py - 2)
        return true;
    }
    return false;
  }

  /**
   * The nearest spot round (x, y) where a w × h chip meets no placed badge and no unit, kept
   * inside the layer; written to spotX/spotY. False when every tried spot is taken.
   */
  private clearSpot(
    box: Float64Array,
    n: number,
    x: number,
    y: number,
    w: number,
    h: number,
    lw: number,
    lh: number,
  ): boolean {
    const sy = h * 0.75;
    const sx = w * 0.4;
    for (let k = 0; k <= 6; k++) {
      for (let c = 0; c < (k === 0 ? 1 : 6); c++) {
        const dx = c === 2 ? k * sx : c === 3 ? -k * sx : c === 4 ? k * sx : c === 5 ? -k * sx : 0;
        const dy = c === 0 ? k * sy : c === 1 ? -k * sy : c >= 4 ? k * sy : 0;
        const cx = Math.max(EDGE, Math.min(lw - EDGE - w, x + dx));
        const cy = Math.max(EDGE, Math.min(lh - EDGE - h, y + dy));
        if (this.overlap(box, n, cx, cy, w, h) >= 0 || this.onUnit(cx, cy, w, h)) continue;
        this.spotX = cx;
        this.spotY = cy;
        return true;
      }
    }
    return false;
  }

  /** The first of the `n` placed boxes that (x, y, w, h) meets with its gap, or -1. */
  private overlap(
    box: Float64Array,
    n: number,
    x: number,
    y: number,
    w: number,
    h: number,
  ): number {
    for (let i = 0; i < n; i++) {
      const bx = box[i * 4]!;
      const by = box[i * 4 + 1]!;
      const bw = box[i * 4 + 2]!;
      const bh = box[i * 4 + 3]!;
      if (x < bx + bw + GAP && x + w + GAP > bx && y < by + bh + GAP && y + h + GAP > by) return i;
    }
    return -1;
  }

  private el(i: number): HTMLDivElement {
    let el = this.pool[i];
    if (!el) {
      el = this.layer.ownerDocument.createElement('div');
      el.hidden = true;
      this.layer.append(el);
      this.pool.push(el);
      this.shown.push('');
    }
    return el;
  }

  private fill(el: HTMLDivElement, b: BoardBadge): void {
    el.replaceChildren();
    delete el.dataset.house;
    if (b.kind === 'threat' && b.stopped) {
      // hurl12 (critic11 P2: the flake sat on "skips"): with words it is a pill, not a diamond.
      el.className = b.text
        ? 'sw-bdg sw-bdg--threat sw-bdg--stopped sw-bdg--pill'
        : 'sw-bdg sw-bdg--threat sw-bdg--stopped';
      el.dataset.badge = 'stopped';
      const s = el.ownerDocument.createElement('span');
      // fx11: Rime's wake wears "❄ skips" (its attack won't happen); the forecast's, the flake.
      s.textContent =
        (b.stopped === 'frozen' ? '\u2744' : '\u2715') + (b.text ? `\u2009${b.text}` : '');
      el.append(s);
      el.setAttribute(
        'aria-label',
        t(
          b.chill
            ? 'juice.aria.freezes'
            : b.stopped === 'frozen'
              ? 'juice.aria.stoppedFrozen'
              : 'juice.aria.stoppedGone',
        ),
      );
      return;
    }
    if (b.kind === 'threat' && b.house) {
      // board13: a red house shape; one hit shows the house alone, more add "×N" (hearts).
      el.className = 'sw-bdg sw-bdg--threat sw-bdg--house';
      el.dataset.badge = 'threat';
      el.dataset.house = '1';
      const i = el.ownerDocument.createElement('i');
      el.append(i);
      const n = b.n ?? 0;
      if (n > 1) {
        const s = el.ownerDocument.createElement('span');
        s.textContent = `\u00d7${n}`;
        el.append(s);
      }
      el.setAttribute(
        'aria-label',
        n > 1 ? t('juice.aria.houseHits', { n }) : t('juice.aria.houseHit'),
      );
      return;
    }
    if (b.kind === 'threat') {
      el.className = b.mini ? 'sw-bdg sw-bdg--threat sw-bdg--mini' : 'sw-bdg sw-bdg--threat';
      el.dataset.badge = 'threat';
      const s = el.ownerDocument.createElement('span');
      s.textContent = b.n && b.n > 0 ? String(b.n) : '!';
      el.append(s);
      el.setAttribute(
        'aria-label',
        b.n ? t('juice.aria.attackN', { n: b.n }) : t('juice.aria.attack'),
      );
      return;
    }
    if (b.kind === 'done') {
      el.className = 'sw-bdg sw-bdg--done';
      el.dataset.badge = 'done';
      el.textContent = '\u2713';
      el.setAttribute('aria-label', t('juice.aria.done'));
      return;
    }
    if (b.kind === 'spawn') {
      el.className = 'sw-bdg sw-bdg--spawn';
      el.dataset.badge = 'spawn';
      // Polish5 (critic5 #3): it says what comes, not only when: "DROWNED" over a smaller
      // "next turn" ('|' splits the lines), so the tile reads as where the Drowned rise.
      for (const w of (b.text ?? t('words.spawnLabel')).split('|')) {
        const s = el.ownerDocument.createElement('span');
        s.textContent = w;
        el.append(s);
      }
      fitFloor(el);
      el.setAttribute('aria-label', t('juice.aria.spawn'));
      return;
    }
    // A pooled chip may have been a floor label or a diamond: drop its old name (hint9 saw a
    // FALLS! chip announced as "Drowned rise here next turn"); its words name it now.
    el.removeAttribute('aria-label');
    el.className = `sw-bdg sw-bdg--out sw-bdg--${b.kind}`;
    el.dataset.badge = b.kind;
    const i = el.ownerDocument.createElement('i');
    i.textContent = ICON[b.kind];
    el.append(i, b.text ?? '');
    if (b.n && b.n > 1) {
      const c = el.ownerDocument.createElement('b');
      c.textContent = `×${b.n}`;
      el.append(c);
    }
  }

  dispose(): void {
    this.layer.remove();
    this.style.remove();
  }
}

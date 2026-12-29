/**
 * Juice on the board (D-032, juice lane): floating damage numbers ("-2"), callouts ("SUNK!",
 * "COMBO!", "SAVED!", "BUMP!"), the turn ribbon ("Your turn", "The Drowned move"), and the
 * screen-level celebrations (`celebrate(stars)` confetti and star stamps, `rainOut()` on a loss).
 *
 * A DOM layer under the HUD, anchored through the camera projection like the health plates
 * (health.ts). Pops are pooled: a pop writes its text once when it starts; the rise, overshoot
 * and fade are a Web Animation made at that moment, so a frame only moves a pop when the camera
 * moved it (typed OM where the browser has it, so the move allocates no string). A still frame
 * writes nothing and allocates nothing. Nothing here takes pointer input.
 *
 * Reduced motion (a11y R4): the numbers and words stay (they are information), but they fade in
 * place with no overshoot or rise; the screen shake, ribbon sweep and confetti are dropped.
 */
import { sting } from '../audio/stings';
import { t } from '../content/copy';
import { THREAT_STD } from '../game/a11y/cb';
import { prefersReducedMotion } from '../game/a11y/motion';
import { FONT_DISPLAY } from '../game/fonts';
import { type Typed, typedOf } from './health';
import { impact } from './impact';

/**
 * impact7 (feel7 A4): a damage number's options. `size` 1/2/3+ sets 30/36/44 px; `kill` turns it
 * gold-tinted; `hit` pops it in and holds it at 1.35× through the hit-stop, then springs to 1.
 */
export interface PopOptions {
  size?: number;
  kill?: boolean;
  hit?: boolean;
  /** ally8: the word's colour (a hero's own, for "HESPER DOWN"); the kind's colour if unset. */
  colour?: string;
}

/** A damage number's font size by amount, CSS px (feel7 A4). */
export const DMG_PX = [30, 36, 44] as const;

/** What a pop says. Each has its own size and colour. */
export type PopKind =
  | 'dmg'
  | 'hurt'
  | 'heal'
  /** fx11: a small ice word under the stage (FROZEN over each Drowned in Rime's wake). */
  | 'frost'
  | 'sunk'
  | 'combo'
  | 'saved'
  | 'bump'
  | 'down'
  | 'shatter'
  | 'fell'
  | 'alarm'
  /** beat9: a house's damage ("-1"), big and red: the Drowned turn's main event. */
  | 'house';

/** Where a pop's anchor is on the screen: board tile coords plus a height in world units. */
export type Project = (x: number, y: number, h: number, out: { px: number; py: number }) => boolean;

/**
 * The casual palette (research/casual-visual.md §3.1); CSS vars from the skin win when set.
 * fx8: the callout words keep to four: gold (SUNK!, FELL!), cream (COMBO!, SAVED!), ice cyan
 * (SHATTER!) and threat red (`alarm`: a loss such as HERO DOWN). No pink: it read off-palette.
 */
export const JUICE_COLORS = {
  gold: '#ffc83d',
  threat: THREAT_STD.mark,
  heal: '#4fd18b',
  friendly: '#3aa0ff',
  cream: '#fff1cf',
  ice: '#8ff0ff',
  /** fx8: COMBO! is cream now (it was pink, off the palette). */
  combo: '#fff1cf',
  white: '#ffffff',
  outline: '#141a2e',
} as const;

/** How long each pop lives, seconds (the animation's length). */
export const POP_LIFE: Readonly<Record<PopKind, number>> = {
  dmg: 0.9,
  hurt: 1.0,
  heal: 0.9,
  frost: 1.0,
  sunk: 1.1,
  combo: 1.2,
  saved: 1.3,
  bump: 0.7,
  shatter: 1.2,
  fell: 1.1,
  alarm: 1.4,
  down: 1.5,
  house: 1.2,
};

/** Pops alive at once; past this the oldest is recycled. */
const POOL = 24;
/** Each pop's font size, CSS px (the CSS below): its box for the layout. */
const FONT_PX: Readonly<Record<PopKind, number>> = {
  dmg: 34,
  hurt: 34,
  heal: 30,
  frost: 24,
  bump: 26,
  sunk: 46,
  combo: 46,
  saved: 40,
  shatter: 36, // hurl12: "ICE SHATTERS! +2" is longer: it fits a 390 px phone
  fell: 46,
  alarm: 44,
  down: 40,
  house: 56,
};
/**
 * beat9 (critic8 P1): big words on screen at once. The callouts (the slammed words) and the turn
 * ribbon share one stage: one big word at a time, the next waits its turn in the order asked
 * (fx8 allowed two callouts, and the ribbon swept over them: WREN DOWN, THE DROWNED MOVE, SAVED!
 * and YOUR TURN piled up into one blur).
 */
export const MAX_CALLOUTS = 1;
/**
 * beat9: a big word holds the stage at least this long (s); a word waiting behind it then cuts it
 * to its fade, so a queue of three still reads in about two seconds.
 */
export const STAGE_MIN_SHOW = 0.55;
/** beat9: clear air between one big word's last frame and the next one's first, s. */
export const STAGE_GAP = 0.04;
/** beat9: a callout that waited this long for the stage (s) is stale: it is dropped. */
const STAGE_MAX_WAIT = 3.5;
/** Where SLAM (CALM under reduced motion) and RIBBON (RIBBON_CALM) begin their fade out. */
const SLAM_OUT = 0.84;
const CALM_OUT = 0.75;
const RIBBON_OUT = 0.78;
const RIBBON_CALM_OUT = 0.8;
/**
 * final5: pops near each other never start on the same beat. One that would start within this
 * long of another pop near it (seconds) waits until this long after that one, so a kill's "-1",
 * BUMP!, SUNK! and SAVED! land one, two, three, four instead of all at once.
 */
export const POP_STAGGER = 0.12;
/** Pops whose anchors are closer than this (board tiles) count as near, for the stagger. */
const NEAR_TILES = 2.5;
/** The longest a pop waits for a clear spot before it shows anyway, seconds. */
const MAX_WAIT = 0.45;
/** How far over its anchor a pop may stand on a stack before it tries beside it, CSS px. */
const MAX_CLIMB = 130;
/** Clear space between two placed pops, CSS px. */
const POP_GAP = 6;
/** A pop's box stays this far inside the layer's sides and bottom, CSS px. */
const EDGE_PAD = 6;
/**
 * A pop's top stays below this, CSS px from the layer's top: the HUD's top bar plus the rise its
 * animation still has to make, so a stack never climbs off the board into the corner.
 */
const TOP_PAD = 110;

const STYLE_ID = 'sw-juice-styles';
const C = JUICE_COLORS;
const OUT = `var(--sw-outline, ${C.outline})`;
const stroke = (px: number) =>
  `-webkit-text-stroke: ${px}px ${OUT}; paint-order: stroke fill; ` +
  `text-shadow: 0 ${Math.round(px * 1.2)}px 0 ${OUT}, 0 ${px * 2}px ${px * 3}px rgba(0,0,0,0.35);`;
const CSS = `
.sw-juice { position: absolute; inset: 0; overflow: hidden; pointer-events: none; contain: strict; }
.sw-juice * { pointer-events: none; }
.sw-pop { position: absolute; left: 0; top: 0; will-change: transform; }
.sw-pop[hidden] { display: none; }
.sw-pop > span { display: block; white-space: nowrap; font-family: ${FONT_DISPLAY}; font-weight: 900;
  line-height: 1; letter-spacing: 0.01em; transform-origin: 50% 100%; ${stroke(3)} }
.sw-pop[data-k="dmg"] > span { font-size: 34px; color: ${C.white}; }
.sw-pop[data-k="hurt"] > span { font-size: 34px; color: var(--sw-threat, ${C.threat}); }
.sw-pop[data-k="heal"] > span { font-size: 30px; color: var(--sw-heal, ${C.heal}); }
.sw-pop[data-k="frost"] > span { font-size: 24px; color: ${C.ice}; letter-spacing: 0.06em; }
.sw-pop[data-k="bump"] > span { font-size: 26px; color: ${C.white}; ${stroke(3)} }
.sw-pop[data-k="sunk"] > span { font-size: 46px; color: var(--sw-gold, ${C.gold}); ${stroke(4)} }
.sw-pop[data-k="fell"] > span { font-size: 46px; color: var(--sw-gold, ${C.gold}); ${stroke(4)} }
.sw-pop[data-k="combo"] > span { font-size: 46px; color: ${C.cream}; ${stroke(4)} }
.sw-pop[data-k="saved"] > span { font-size: 40px; color: ${C.cream}; ${stroke(4)} }
.sw-pop[data-k="shatter"] > span { font-size: 36px; color: ${C.ice}; ${stroke(4)} }
.sw-pop[data-k="alarm"] > span { font-size: 44px; color: var(--sw-threat, ${C.threat}); ${stroke(4)} }
.sw-pop[data-k="house"] > span { font-size: 56px; color: var(--sw-threat, ${C.threat}); ${stroke(5)} }
.sw-pop[data-k="down"] > span { font-size: 40px; color: var(--sw-down, ${C.white}); text-transform: uppercase;
  letter-spacing: 0.03em; ${stroke(5)} }
/* fx8: callouts stand on a soft dark plate (darker, never brighter, so it adds no flash), so a
   hero-coloured word (HESPER DOWN in blue) or ice cyan reads over sea, grass and glare alike. The
   plate is a pseudo-element: the word's box (the layout's popBox) does not change. */
.sw-pop[data-k="sunk"] > span, .sw-pop[data-k="fell"] > span, .sw-pop[data-k="combo"] > span,
.sw-pop[data-k="saved"] > span, .sw-pop[data-k="shatter"] > span, .sw-pop[data-k="alarm"] > span,
.sw-pop[data-k="down"] > span { position: relative; isolation: isolate; }
.sw-pop[data-k="sunk"] > span::before, .sw-pop[data-k="fell"] > span::before,
.sw-pop[data-k="combo"] > span::before, .sw-pop[data-k="saved"] > span::before,
.sw-pop[data-k="shatter"] > span::before, .sw-pop[data-k="alarm"] > span::before,
.sw-pop[data-k="down"] > span::before { content: ''; position: absolute; inset: -2px -12px -4px;
  z-index: -1; border-radius: 16px; background: rgba(7, 16, 26, 0.62);
  box-shadow: 0 0 14px 6px rgba(7, 16, 26, 0.42); -webkit-text-stroke: 0; }
.sw-pop[data-s="1"] > span { font-size: ${DMG_PX[0]}px; }
.sw-pop[data-s="2"] > span { font-size: ${DMG_PX[1]}px; }
.sw-pop[data-s="3"] > span { font-size: ${DMG_PX[2]}px; ${stroke(4)} }
.sw-pop[data-kill] > span { color: #ffe27a; }

.sw-ribbon { position: absolute; left: 0; right: 0; top: 30%; height: 76px; display: flex;
  align-items: center; justify-content: center; opacity: 0; will-change: transform, opacity;
  border-top: 4px solid ${OUT}; border-bottom: 4px solid ${OUT}; box-shadow: 0 6px 0 rgba(0,0,0,0.25); }
.sw-ribbon[data-tone="you"] { background: linear-gradient(180deg, #5ab8ff, var(--sw-friendly, ${C.friendly}) 55%, #1f6fd1); }
.sw-ribbon[data-tone="foe"] { background: linear-gradient(180deg, #ff5a64, var(--sw-threat, ${C.threat}) 55%, ${THREAT_STD.stripe}); }
.sw-ribbon[data-tone="gold"] { background: linear-gradient(180deg, #ffe07a, var(--sw-gold, ${C.gold}) 55%, #e08a00); }
/* feel27: the won battle's ribbon rides above the board, clear of the bonus-star stamp on it. */
.sw-ribbon[data-tone="win"] { top: 15.5%; background: linear-gradient(180deg, #ffe07a, var(--sw-gold, ${C.gold}) 55%, #e08a00); }
.sw-ribbon > span { font-family: ${FONT_DISPLAY}; font-weight: 900; font-size: 44px; color: #fff;
  text-transform: uppercase; letter-spacing: 0.04em; ${stroke(4)} }
.sw-ribbon[hidden] { display: none; }
/* harden5 P2.8: an intro card outranks the turn ribbon; no slab peeks out behind it. */
body:has([data-testid="intro-card"]) .sw-ribbon { visibility: hidden; }
/* label10 (critic9 P2): the enemy turn is announced once at a time: while THE DROWNED MOVE sweeps
   across, the top strip's same words wait under it (they stay up after it, as the turn's label). */
body:has(.sw-ribbon[data-tone="foe"]:not([hidden])) .sw-banner[data-step="drowned"] { visibility: hidden; }

.sw-party { position: fixed; inset: 0; overflow: hidden; pointer-events: none; z-index: 2147483000; contain: strict;
  /* refine1: the confetti fades out above the bottom bar, so it never covers Continue. */
  -webkit-mask-image: linear-gradient(180deg, #000 0, #000 70%, transparent 82%);
  mask-image: linear-gradient(180deg, #000 0, #000 70%, transparent 82%); }
.sw-party i { position: absolute; top: -24px; width: 10px; height: 16px; border-radius: 2px;
  will-change: transform, opacity; }
.sw-party i[data-r] { width: 2px; height: 26px; border-radius: 1px; background: #b9d4f0 !important; }
.sw-party .sw-party__dim { position: absolute; inset: 0; background: rgba(30, 40, 70, 0.0); }
.sw-stars { display: flex; gap: 10px; justify-content: center; }
.sw-stars b { display: block; width: 56px; height: 56px; opacity: 0.25; filter: grayscale(1);
  background: var(--sw-gold, ${C.gold}); clip-path: polygon(50% 2%, 62% 36%, 98% 37%, 69% 59%,
  80% 95%, 50% 74%, 20% 95%, 31% 59%, 2% 37%, 38% 36%); }
.sw-stars b[data-on] { opacity: 1; filter: none; }
`;

function ensureStyles(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const el = doc.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  doc.head.append(el);
}

// Keyframes and timings are made once: starting a pop allocates only its Animation.
const RISE: Keyframe[] = [
  { transform: 'translateY(0) scale(0.2)', opacity: 0, offset: 0 },
  { transform: 'translateY(-10px) scale(1.3)', opacity: 1, offset: 0.16 },
  { transform: 'translateY(-16px) scale(1)', opacity: 1, offset: 0.3 },
  { transform: 'translateY(-34px) scale(1)', opacity: 1, offset: 0.72 },
  { transform: 'translateY(-46px) scale(0.92)', opacity: 0, offset: 1 },
];
const SLAM: Keyframe[] = [
  { transform: 'translateY(-14px) scale(2.2) rotate(-8deg)', opacity: 0, offset: 0 },
  { transform: 'translateY(-14px) scale(0.9) rotate(-4deg)', opacity: 1, offset: 0.14 },
  { transform: 'translateY(-14px) scale(1.12) rotate(-4deg)', opacity: 1, offset: 0.24 },
  { transform: 'translateY(-18px) scale(1) rotate(-4deg)', opacity: 1, offset: 0.34 },
  { transform: 'translateY(-28px) scale(1) rotate(-4deg)', opacity: 1, offset: 0.84 },
  // fx8: a short fade in alpha alone, so the word never lingers half-seen (it read muddy).
  { transform: 'translateY(-32px) scale(1) rotate(-4deg)', opacity: 0, offset: 1 },
];
/**
 * impact7: a blow's number (feel7 A4). Linear overall, eased per segment: it snaps to 1.35× in
 * ~45 ms, holds there through the hit-stop (~70 ms), springs to 1, then rises and fades as RISE.
 */
const RISE_HIT: Keyframe[] = [
  { transform: 'translateY(0) scale(0.4)', opacity: 0, offset: 0, easing: 'ease-out' },
  { transform: 'translateY(-4px) scale(1.35)', opacity: 1, offset: 0.05, easing: 'linear' },
  {
    transform: 'translateY(-5px) scale(1.35)',
    opacity: 1,
    offset: 0.13,
    easing: 'cubic-bezier(.3,1.6,.5,1)',
  },
  { transform: 'translateY(-14px) scale(1)', opacity: 1, offset: 0.26, easing: 'ease-out' },
  { transform: 'translateY(-34px) scale(1)', opacity: 1, offset: 0.72, easing: 'ease-in' },
  { transform: 'translateY(-46px) scale(0.92)', opacity: 0, offset: 1 },
];
const CALM: Keyframe[] = [
  { opacity: 0, offset: 0 },
  { opacity: 1, offset: 0.12 },
  { opacity: 1, offset: 0.75 },
  { opacity: 0, offset: 1 },
];
const RIBBON: Keyframe[] = [
  // harden5 P2.8: the slab fades in and out at the ends, so its blank leading and trailing
  // edges never show as a bare colour block over the side HUD (landscape).
  { transform: 'translateX(-110%) skewX(-12deg)', opacity: 0, offset: 0 },
  { transform: 'translateX(-30%) skewX(-12deg)', opacity: 1, offset: 0.12 },
  { transform: 'translateX(4%) skewX(-12deg)', opacity: 1, offset: 0.2 },
  { transform: 'translateX(0) skewX(-12deg)', opacity: 1, offset: 0.28 },
  { transform: 'translateX(0) skewX(-12deg)', opacity: 1, offset: 0.78 },
  { transform: 'translateX(40%) skewX(-12deg)', opacity: 1, offset: 0.86 },
  { transform: 'translateX(110%) skewX(-12deg)', opacity: 0, offset: 1 },
];
const RIBBON_CALM: Keyframe[] = [
  { opacity: 0, offset: 0 },
  { opacity: 1, offset: 0.15 },
  { opacity: 1, offset: 0.8 },
  { opacity: 0, offset: 1 },
];
/**
 * label10 (critic9 P1): BUMP! is a word too: it takes the one-big-word stage in turn (it piled up
 * with COMBO!, -2 and SUNK! on the Drowned turn).
 */
const SLAMS = new Set<PopKind>([
  'sunk',
  'combo',
  'saved',
  'down',
  'shatter',
  'fell',
  'alarm',
  'bump',
]);

/** fx8: is this kind a callout (a slammed word, capped at MAX_CALLOUTS on screen)? */
export function isCallout(kind: PopKind): boolean {
  return SLAMS.has(kind);
}

/** [offset, rise px] along RISE and SLAM (their translateY, up as positive), for the layout. */
const RISE_PX: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.16, 10],
  [0.3, 16],
  [0.72, 34],
  [1, 46],
];
const SLAM_PX: readonly (readonly [number, number])[] = [
  [0, 14],
  [0.24, 14],
  [0.34, 18],
  [0.84, 28],
  [1, 32],
];

/** How far a pop's word has risen over its anchor `t` seconds into its animation, CSS px. */
export function riseAt(kind: PopKind, t: number, reduced = false): number {
  if (reduced) return 0;
  const k = SLAMS.has(kind) ? SLAM_PX : RISE_PX;
  const f = Math.min(1, Math.max(0, t / POP_LIFE[kind]));
  for (let i = 1; i < k.length; i++) {
    const [o1, v1] = k[i]!;
    const [o0, v0] = k[i - 1]!;
    if (f <= o1) return v0 + ((v1 - v0) * (f - o0)) / (o1 - o0);
  }
  return k[k.length - 1]![1];
}
const OPTS = {} as Record<PopKind, KeyframeAnimationOptions>;
const OPTS_HIT = {} as Record<PopKind, KeyframeAnimationOptions>;
for (const k of Object.keys(POP_LIFE) as PopKind[]) {
  OPTS[k] = { duration: POP_LIFE[k] * 1000, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' };
  OPTS_HIT[k] = { duration: POP_LIFE[k] * 1000, easing: 'linear', fill: 'both' };
}

interface Pop {
  el: HTMLElement;
  text: HTMLElement;
  typed: Typed | null;
  kind: PopKind;
  word: string;
  /** impact7: damage-number size (0: the kind's), gold kill tint, the hit-stop hold. */
  size: number;
  kill: boolean;
  hit: boolean;
  colour: string;
  active: boolean;
  started: boolean;
  delay: number;
  age: number;
  /** beat9: the layer clock when it asked for the stage (callouts; its delay ran out). */
  reqAt: number;
  x: number;
  y: number;
  h: number;
  /** Placed: `ox`, `oy` (CSS px off its anchor) were chosen on its first frame on screen. */
  placed: boolean;
  /** It has waited MAX_WAIT for a clear spot: it takes the best one there is. */
  late: boolean;
  ox: number;
  oy: number;
  /** Its box, CSS px: centred on `px`, standing on `py`. */
  bw: number;
  bh: number;
  px: number;
  py: number;
  anim: Animation | null;
}

/** A pop's box size, CSS px, from its word and kind (the display face is about half an em wide). */
export function popBox(kind: PopKind, word: string, size = 0): { w: number; h: number } {
  const fs = size > 0 ? DMG_PX[Math.min(3, size) - 1]! : FONT_PX[kind];
  const stroke = kind === 'house' ? 5 : SLAMS.has(kind) ? 4 : 3;
  // Slams also stand tilted (-4 deg): a little more height.
  return {
    w: Math.ceil(word.length * fs * 0.52 + stroke * 2 + 4),
    h: Math.ceil(fs + stroke * 2 + (SLAMS.has(kind) ? 6 : 0)),
  };
}

/** A ribbon's colour: you (blue), foe (red), gold (the weather), win (gold, over a won board). */
export type RibbonTone = 'you' | 'foe' | 'gold' | 'win';

/** The live layer: the module-level `ribbon()` and `shakeScreen()` speak to it. */
let live: Floaters | null = null;

export class Floaters {
  readonly host: HTMLElement;
  private readonly doc: Document;
  private readonly pops: Pop[] = [];
  private readonly scr = { px: 0, py: 0 };
  private ribbonEl: HTMLElement | null = null;
  private ribbonText: HTMLElement | null = null;
  private ribbonAnim: Animation | null = null;
  /** Reduced motion: numbers stay, motion goes. */
  reduced = false;
  /** beat9: the layer's clock, s (wall time, as the pops' ages). */
  private clock = 0;
  /** beat9, the stage: what holds it (a callout, the ribbon, nothing) and when it is free again. */
  private owner: Pop | 'ribbon' | null = null;
  private stageFree = 0;
  /** beat9: ribbons asked for and waiting for the stage, in order. */
  private readonly ribbonQ: { text: string; tone: RibbonTone; ms: number; at: number }[] = [];
  /** beat9: the ribbon on the stage: when it went up, when it goes, its length (s). */
  private ribbonStart = 0;
  private ribbonEnd = -1;
  private ribbonDur = 0;
  /** beat9: the top bar's banner ("Heads up") bottom, CSS px in the layer (0: none up). */
  private topPad = TOP_PAD;

  constructor(
    parent: HTMLElement,
    private readonly project: Project,
  ) {
    this.doc = parent.ownerDocument;
    ensureStyles(this.doc);
    this.host = this.doc.createElement('div');
    this.host.className = 'sw-juice';
    this.host.setAttribute('aria-hidden', 'true');
    parent.append(this.host);
    live = this;
  }

  /**
   * Pop `word` over board tile (x, y), `h` world units above the ground, after `delay` seconds.
   * A pop near another that would start on the same beat waits `POP_STAGGER` after it, and each
   * pop is placed clear of those on screen (final5).
   */
  pop(kind: PopKind, word: string, x: number, y: number, h = 1, delay = 0, opt?: PopOptions): void {
    let p: Pop | null = null;
    let oldest: Pop | null = null;
    for (const q of this.pops) {
      if (!q.active) {
        p = q;
        break;
      }
      if (!oldest || q.age > oldest.age) oldest = q;
    }
    if (!p) {
      if (this.pops.length < POOL) {
        p = this.newPop();
        this.pops.push(p);
      } else p = this.recycle(oldest!);
    }
    // final5: never on the same beat as a pop near it; each one waits its turn.
    for (let tries = 0; tries < POOL; tries++) {
      let moved = false;
      for (const q of this.pops) {
        if (q === p || !q.active) continue;
        if (Math.abs(q.x - x) >= NEAR_TILES || Math.abs(q.y - y) >= NEAR_TILES) continue;
        const qAt = q.delay - q.age;
        if (Math.abs(qAt - delay) < POP_STAGGER - 1e-6) {
          delay = qAt + POP_STAGGER;
          moved = true;
        }
      }
      if (!moved) break;
    }
    p.kind = kind;
    p.word = word;
    p.size = opt?.size ? Math.min(3, Math.max(1, Math.round(opt.size))) : 0;
    p.kill = opt?.kill === true;
    p.hit = opt?.hit === true;
    p.colour = opt?.colour ?? '';
    p.active = true;
    p.started = false;
    p.delay = delay;
    p.age = 0;
    p.x = x;
    p.y = y;
    p.h = h;
    p.placed = false;
  }

  /** Steps the pops' clocks: starts pops whose delay ran out, retires finished ones. */
  update(dt: number): void {
    this.clock += dt;
    for (let i = 0; i < this.pops.length; i++) {
      const p = this.pops[i]!;
      if (!p.active) continue;
      p.age += dt;
      if (!p.started && p.age >= p.delay) this.start(p);
      // final5: a pop with no clear spot yet waits (its life starts once it is placed).
      if (p.started && !p.placed) {
        // beat9: a callout that waited seconds for the stage is old news.
        if (SLAMS.has(p.kind) && this.clock - p.reqAt > STAGE_MAX_WAIT) {
          this.recycle(p);
          continue;
        }
        if (p.age - p.delay < MAX_WAIT) continue;
        p.late = true; // frame() places it anyway
        continue;
      }
      if (p.started && p.age - p.delay >= POP_LIFE[p.kind]) this.recycle(p);
    }
    this.stage();
  }

  /**
   * beat9: the stage's turn-taking, once a tick. The ribbon on stage goes when its time is up; a
   * big word with another waiting behind it is cut to its fade once it has held STAGE_MIN_SHOW;
   * and when the stage is free, a ribbon whose turn it is goes up (a callout takes its turn in
   * `place`, where it finds its spot).
   */
  private stage(): void {
    if (this.owner === 'ribbon' && this.clock >= this.ribbonEnd - 1e-9) {
      if (this.ribbonEl) this.ribbonEl.hidden = true;
      this.ribbonAnim = null;
      this.owner = null;
    }
    if (this.owner !== null && typeof this.owner !== 'string' && !this.owner.active)
      this.owner = null;
    const next = this.nextUp();
    if (next === null) return;
    if (this.owner !== null) this.cut();
    else if (next === 'ribbon' && this.clock >= this.stageFree - 1e-9) this.raiseRibbon();
  }

  /** beat9: who has the next turn on the stage: the oldest ask (a ribbon, a callout), or null. */
  private nextUp(): Pop | 'ribbon' | null {
    let best: Pop | 'ribbon' | null = null;
    let at = Number.POSITIVE_INFINITY;
    const r = this.ribbonQ[0];
    if (r) {
      best = 'ribbon';
      at = r.at;
    }
    for (const q of this.pops) {
      if (!q.active || !q.started || q.placed || !SLAMS.has(q.kind)) continue;
      if (q.reqAt < at) {
        at = q.reqAt;
        best = q;
      }
    }
    return best;
  }

  /** beat9: someone waits: the big word on stage goes to its fade once it has had its moment. */
  private cut(): void {
    const o = this.owner;
    if (o === 'ribbon') {
      const shown = this.clock - this.ribbonStart;
      const out = (this.reduced ? RIBBON_CALM_OUT : RIBBON_OUT) * this.ribbonDur;
      if (shown < Math.min(STAGE_MIN_SHOW, out) || shown >= out) return;
      if (this.ribbonAnim) this.ribbonAnim.currentTime = out * 1000;
      this.ribbonStart = this.clock - out;
      this.ribbonEnd = this.ribbonStart + this.ribbonDur;
      this.stageFree = this.ribbonEnd + STAGE_GAP;
      return;
    }
    if (o === null) return;
    const life = POP_LIFE[o.kind];
    const shown = o.age - o.delay;
    const out = (this.reduced ? CALM_OUT : SLAM_OUT) * life;
    if (shown < STAGE_MIN_SHOW || shown >= out) return;
    o.delay = o.age - out;
    if (o.anim) o.anim.currentTime = out * 1000;
    this.stageFree = this.clock + (life - out) + STAGE_GAP;
  }

  /** beat9: the next ribbon in line sweeps across now. */
  private raiseRibbon(): void {
    const r = this.ribbonQ.shift();
    if (!r) return;
    if (!this.ribbonEl) {
      this.ribbonEl = this.doc.createElement('div');
      this.ribbonEl.className = 'sw-ribbon';
      this.ribbonEl.dataset.ribbon = '';
      this.ribbonText = this.doc.createElement('span');
      this.ribbonEl.append(this.ribbonText);
      this.host.append(this.ribbonEl);
    }
    const el = this.ribbonEl;
    this.ribbonText!.textContent = r.text;
    el.dataset.tone = r.tone;
    el.hidden = false;
    this.owner = 'ribbon';
    this.ribbonStart = this.clock;
    this.ribbonDur = r.ms / 1000;
    this.ribbonEnd = this.clock + this.ribbonDur;
    this.stageFree = this.ribbonEnd + STAGE_GAP;
    this.ribbonAnim = null;
    // No cancel: the new sweep outranks the old one (and a cancel rejects its promise).
    if (typeof el.animate !== 'function') return;
    this.ribbonAnim = el.animate(this.reduced ? RIBBON_CALM : RIBBON, {
      duration: r.ms,
      easing: 'cubic-bezier(.25,.9,.3,1)',
      fill: 'forwards',
    });
  }

  /**
   * beat9: what holds the stage now, for tests and probes: the ribbon's text, a callout's word,
   * or null. A word in the last frames of its fade still holds it (no overlap, ever).
   */
  onStage(): string | null {
    if (this.owner === 'ribbon') return this.ribbonText?.textContent ?? '';
    if (this.owner && this.owner.active) return this.owner.word;
    return null;
  }

  /**
   * Once a frame, after the camera: move started pops to their anchors. A pop's first frame on
   * screen places it (final5): over its anchor if that is clear, else stepped up over the pops
   * already there, else to the side when the stack would climb under the HUD; and always inside the
   * layer. The offset holds for its life, so a pop never jumps when another one goes.
   */
  frame(): void {
    for (let i = 0; i < this.pops.length; i++) {
      const p = this.pops[i]!;
      if (!p.active || !p.started) continue;
      if (!this.project(p.x, p.y, p.h, this.scr)) {
        if (!p.el.hidden) p.el.hidden = true;
        continue;
      }
      if (!p.placed && !this.place(p, this.scr.px, this.scr.py)) continue;
      if (p.el.hidden) p.el.hidden = false;
      const px = Math.round(this.clampX(this.scr.px + p.ox, p.bw));
      const py = Math.round(this.clampY(this.scr.py + p.oy, p.bh));
      if (px !== p.px || py !== p.py) this.move(p, px, py);
    }
  }

  /** The layer's size, CSS px, read when a pop is placed (0 before layout: no clamp). */
  private hostW = 0;
  private hostH = 0;

  private clampX(px: number, w: number): number {
    const W = this.hostW;
    if (W <= 0) return px;
    const lo = w / 2 + EDGE_PAD;
    const hi = W - w / 2 - EDGE_PAD;
    return lo > hi ? W / 2 : Math.min(hi, Math.max(lo, px));
  }

  private clampY(py: number, h: number): number {
    const H = this.hostH;
    if (H <= 0) return py;
    const lo = Math.min(this.topPad, H / 3) + h;
    const hi = H - EDGE_PAD;
    return lo > hi ? hi : Math.min(hi, Math.max(lo, py));
  }

  /**
   * How much a box at (px, py) of `w`×`h` (centred on px, standing on py) overlaps the placed pops
   * (`p` itself aside), in px². An older pop has risen since it was placed: its box reaches up that
   * much further (less what the fresh pop's own start rises, `own`).
   */
  private overlap(p: Pop, px: number, py: number, w: number, h: number, own: number): number {
    let sum = 0;
    for (const q of this.pops) {
      if (q === p || !q.active || !q.placed || q.el.hidden || Number.isNaN(q.px)) continue;
      const up = Math.max(0, riseAt(q.kind, q.age - q.delay, this.reduced) - own);
      const ox = (q.bw + w) / 2 + POP_GAP - Math.abs(q.px - px);
      if (ox <= 0) continue;
      const oy = Math.min(py, q.py) - Math.max(py - h, q.py - q.bh - up) + POP_GAP;
      if (oy <= 0) continue;
      sum += ox * oy;
    }
    for (const a of this.avoid) {
      const ox = (a.w + w) / 2 + POP_GAP - Math.abs(a.px - px);
      if (ox <= 0) continue;
      const oy = Math.min(py, a.py) - Math.max(py - h, a.py - a.h) + POP_GAP;
      if (oy <= 0) continue;
      sum += ox * oy;
    }
    return sum;
  }

  /** Candidate spots off a pop's anchor, best first: [dx in widths, dy in heights (up < 0)]. */
  private static readonly SPOTS: readonly (readonly [number, number])[] = (() => {
    const out: [number, number][] = [];
    for (const i of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8])
      for (const j of [0, -1, -2, -3, -4, 1, 2]) out.push([i, j]);
    // Up is cheap (the words rise anyway), down costs more (it covers the unit), sideways between.
    const cost = ([i, j]: [number, number]) => Math.abs(i) * 1.6 + (j < 0 ? -j : j * 2.5);
    return out.sort((a, b) => cost(a) - cost(b));
  })();

  /**
   * polish9, label10: a callout's spots, best first. A slammed word belongs over its unit: when a
   * number already stands over the head, it lifts a line over it (then half a word aside, then a
   * second line), and only goes under the unit when nothing above is clear. Stamping under the
   * unit first (polish9) laid ZAPPED! over the board's middle and a spawn's "DROWNED NEXT TURN"
   * label (critic9 P1). At most two lines up, so it never reads as a stray word in the sky.
   */
  private static readonly SLAM_SPOTS: readonly (readonly [number, number])[] = (() => {
    // A line under steps a tenth further: the number over the head stands a few px under the
    // callout's own anchor, so an exact line under would touch it.
    const out = Floaters.SPOTS.filter(([, j]) => j >= -2).map(
      ([i, j]) => [i, j > 0 ? j * 1.1 : j] as [number, number],
    );
    const cost = ([i, j]: [number, number]) => Math.abs(i) * 1.6 + (j < 0 ? -j * 0.9 : j * j * 2.5);
    return out.sort((a, b) => cost(a) - cost(b));
  })();

  /**
   * label10 (critic9 P1): the board's spawn labels ("DROWNED / next turn") a big word keeps
   * clear of, as boxes in this layer (centred on px, standing on py). Read when a callout is placed.
   */
  private readonly avoid: { px: number; py: number; w: number; h: number }[] = [];
  private readAvoid(): void {
    this.avoid.length = 0;
    const els = this.doc.querySelectorAll('.sw-bdg--spawn');
    if (els.length === 0 || typeof this.host.getBoundingClientRect !== 'function') return;
    const top = this.host.getBoundingClientRect();
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      this.avoid.push({
        px: r.left + r.width / 2 - top.left,
        py: r.bottom - top.top,
        w: r.width,
        h: r.height,
      });
    }
  }

  /**
   * Choose a fresh pop's offset off its anchor (ax, ay): the nearest spot clear of every pop on
   * screen (over the anchor, stacked over it, half a word beside it), inside the layer and under
   * the HUD. False when none is clear: it waits a frame (update), up to MAX_WAIT, then takes the
   * nearest clear spot further out, else the one it overlaps least. Its animation starts once it is placed.
   */
  private place(p: Pop, ax: number, ay: number): boolean {
    this.hostW = this.host.clientWidth;
    this.hostH = this.host.clientHeight;
    const { bw: w, bh: h } = p;
    // beat9: a callout waits for the stage: free, and its own turn (the oldest ask).
    if (SLAMS.has(p.kind) && (this.owner !== null || this.clock < this.stageFree - 1e-9))
      return false;
    if (SLAMS.has(p.kind) && this.nextUp() !== p) return false;
    this.topPad = this.bannerPad();
    if (SLAMS.has(p.kind)) this.readAvoid();
    else this.avoid.length = 0;
    const own = riseAt(p.kind, 0, this.reduced);
    // A pop that waited for room still keeps the beat: never two near pops on the same frame.
    for (const q of this.pops) {
      if (q === p || !q.active || !q.placed || q.age - q.delay >= POP_STAGGER - 1e-6) continue;
      if (Math.abs(q.x - p.x) < NEAR_TILES && Math.abs(q.y - p.y) < NEAR_TILES) return false;
    }
    const late = p.late;
    let bx = ax;
    let by = ay;
    let least = Number.POSITIVE_INFINITY;
    const slam = SLAMS.has(p.kind);
    for (const [i, j] of slam ? Floaters.SLAM_SPOTS : Floaters.SPOTS) {
      // On time, only the spots near its anchor (over it, or half a word aside, up to two high):
      // a pop would rather wait a beat for its own spot than land far from its unit.
      // fx8: a callout may also go a full word aside or a line under its anchor on time (by the
      // unit's feet) rather than wait out a crowd of numbers over the head: a word that waits
      // half a second reads as a different event.
      if (!slam && j > 1) continue; // (two lines down: callouts only)
      if (!late && (Math.abs(i) > (slam ? 1.2 : 0.6) || j < -2 || j > (slam ? 2 : 0))) continue;
      // fx8: a callout stays by its event even late (never flung far up the stack: SLAM_SPOTS
      // climbs at most one line).
      if (late && slam && Math.abs(i) > 1.2) continue;
      const x = this.clampX(ax + i * w, w);
      const y = this.clampY(ay + j * (h + POP_GAP), h);
      if (ay - y > MAX_CLIMB) continue;
      const o = this.overlap(p, x, y, w, h, own);
      if (o < least) {
        least = o;
        bx = x;
        by = y;
        if (o === 0) break;
      }
    }
    if (least > 0 && !late) return false;
    p.placed = true;
    p.delay = p.age; // its life starts now
    if (slam) {
      this.owner = p;
      this.stageFree = this.clock + POP_LIFE[p.kind] + STAGE_GAP;
    }
    p.ox = bx - ax;
    p.oy = by - ay;
    if (typeof p.text.animate === 'function') {
      const hit = p.hit && !this.reduced;
      const frames = this.reduced ? CALM : hit ? RISE_HIT : SLAMS.has(p.kind) ? SLAM : RISE;
      p.anim = p.text.animate(frames, hit ? OPTS_HIT[p.kind] : OPTS[p.kind]);
    }
    return true;
  }

  /**
   * beat9: the top bar's banner ("Heads up", the Drowned's words) may hang under the HUD: a word
   * stays clear under it (and the rise its animation still makes), never across it.
   */
  private bannerPad(): number {
    const b = this.doc.querySelector('.sw-banner[data-on]');
    if (!b || typeof b.getBoundingClientRect !== 'function') return TOP_PAD;
    const r = b.getBoundingClientRect();
    if (r.height <= 0) return TOP_PAD;
    const host = this.host.getBoundingClientRect();
    const top = host.top;
    // integrate12: in phone portrait the banner sits under the board, over the help line: no pad.
    if (r.top > top + host.height / 2) return TOP_PAD;
    return Math.max(TOP_PAD, r.bottom - top + 40);
  }

  /** Callouts standing on screen now (tests and probes): placed, shown, still alive. */
  callouts(): number {
    let n = 0;
    for (const q of this.pops) {
      if (!q.active || !q.placed || !SLAMS.has(q.kind) || q.el.hidden) continue;
      if (q.age - q.delay < POP_LIFE[q.kind]) n++;
    }
    return n;
  }

  /** Drop every pop (a sync or a rewind). A ribbon on stage or waiting still sweeps. */
  clear(): void {
    for (const p of this.pops) if (p.active) this.recycle(p);
    if (this.owner !== 'ribbon') {
      this.owner = null;
      this.stageFree = this.clock;
    }
  }

  /** Live pops (tests and probes). */
  count(): number {
    let n = 0;
    for (const p of this.pops) if (p.active) n++;
    return n;
  }

  /**
   * A ribbon sweeps across the screen: `tone` you (blue), foe (red), gold. beat9: it takes the
   * stage in turn with the callouts (never over one); asked again while the same words wait, it
   * is one ask.
   */
  ribbon(text: string, tone: RibbonTone = 'you', ms = 1100): void {
    const last = this.ribbonQ[this.ribbonQ.length - 1];
    if (last && last.text === text) return;
    // A turn ribbon says whose turn it is now: one waiting for an older turn is dropped.
    if (tone !== 'gold') {
      for (let i = this.ribbonQ.length - 1; i >= 0; i--)
        if (this.ribbonQ[i]!.tone !== 'gold') this.ribbonQ.splice(i, 1);
    }
    this.ribbonQ.push({ text, tone, ms, at: this.clock });
    this.stage();
  }

  /**
   * A short kick of the board (none under reduced motion). impact7: no longer a CSS translate
   * of the canvas (that moved the pops' frame of reference); the camera kicks in view space.
   */
  shake(big = true): void {
    if (this.reduced) return;
    impact.kick(0, 1, big ? 7 : 3, big ? 200 : 140);
  }

  dispose(): void {
    this.clear();
    this.ribbonAnim = null;
    this.host.remove();
    this.pops.length = 0;
    if (live === this) live = null;
  }

  private start(p: Pop): void {
    p.started = true;
    p.reqAt = this.clock;
    p.el.dataset.k = p.kind;
    if (p.size > 0) p.el.dataset.s = String(p.size);
    else delete p.el.dataset.s;
    if (p.kill) p.el.dataset.kill = '';
    else delete p.el.dataset.kill;
    if (p.colour) p.el.style.setProperty('--sw-down', p.colour);
    else p.el.style.removeProperty('--sw-down');
    p.text.textContent = p.word;
    const box = popBox(p.kind, p.word, p.size);
    p.bw = box.w;
    p.bh = box.h;
    p.placed = false;
    p.late = false;
    p.px = Number.NaN;
    p.py = Number.NaN;
    p.el.hidden = true; // shown, and animated, by frame() once placed
  }

  private recycle(p: Pop): Pop {
    if (this.owner === p) {
      this.owner = null;
      this.stageFree = Math.min(this.stageFree, this.clock + STAGE_GAP);
    }
    // Hidden, then outranked by its next start: no cancel (that rejects the finished promise).
    p.anim = null;
    p.active = false;
    p.started = false;
    p.el.hidden = true;
    return p;
  }

  private move(p: Pop, px: number, py: number): void {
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

  private newPop(): Pop {
    const el = this.doc.createElement('div');
    el.className = 'sw-pop';
    el.hidden = true;
    const text = this.doc.createElement('span');
    el.append(text);
    this.host.append(el);
    return {
      el,
      text,
      typed: typedOf(el),
      kind: 'dmg',
      word: '',
      size: 0,
      kill: false,
      hit: false,
      colour: '',
      active: false,
      started: false,
      delay: 0,
      age: 0,
      reqAt: 0,
      x: 0,
      y: 0,
      h: 0,
      placed: false,
      late: false,
      ox: 0,
      oy: 0,
      bw: 0,
      bh: 0,
      px: Number.NaN,
      py: Number.NaN,
      anim: null,
    };
  }
}

/** Sweep a ribbon across the battle ("Your turn"). No-op when no board is up. */
export function ribbon(text: string, tone: RibbonTone = 'you', ms?: number): void {
  live?.ribbon(text, tone, ms);
}

/**
 * fix30a (panel23f-b #1): is a big word (OFF THE EDGE!, SHATTERED!) or a ribbon on the stage now,
 * or a callout still standing? The "Bonus ★ earned" stamp waits for this to clear, so it never
 * lands on the word it was earned by. False with no board.
 */
export function stageTaken(): boolean {
  return !!live && (live.onStage() !== null || live.callouts() > 0);
}

/** Shake the board (a kill, a big hit). No-op under reduced motion or with no board. */
export function shakeScreen(big = true): void {
  live?.shake(big);
}

// ── Screen-level celebration ─────────────────────────────────────────────────────────────

const CONFETTI = 70;
const CONFETTI_COLORS = [
  '#ffc83d',
  '#ff4d3a',
  '#3aa0ff',
  '#4fd18b',
  '#ff7ad9',
  '#ffffff',
  '#ffcf33',
  '#38d39f',
];
const STAR_STEP = 0.32;
/** Semitones each star rings above the first. */
const STAR_STEPS = [0, 2, 4];

const STAMP: Keyframe[] = [
  { transform: 'scale(2.6) rotate(-25deg)', opacity: 0 },
  { transform: 'scale(0.85) rotate(4deg)', opacity: 1, offset: 0.55 },
  { transform: 'scale(1.1) rotate(0deg)', opacity: 1, offset: 0.78 },
  { transform: 'scale(1) rotate(0deg)', opacity: 1 },
];

function reducedNow(): boolean {
  return prefersReducedMotion();
}

/** A full-screen, input-free overlay that removes itself after `ms`. */
function overlay(doc: Document, ms: number): HTMLElement {
  ensureStyles(doc);
  const el = doc.createElement('div');
  el.className = 'sw-party';
  el.setAttribute('aria-hidden', 'true');
  doc.body.append(el);
  setTimeout(() => el.remove(), ms);
  return el;
}

export interface CelebrateOptions {
  /** Stamp the stars into this element (it gets `.sw-stars` and `stars` children). */
  starsEl?: HTMLElement | null;
  /** The most stars (default 3). */
  of?: number;
  doc?: Document;
  /**
   * fix26a (panel23d #4): which star (0-based) the bonus goal paid, or null: it rings again,
   * brighter, as its shimmer starts (the star's own ping, then the combo chime).
   */
  bonusAt?: number | null;
}

/**
 * Victory: a confetti burst over everything, the win sting and one ping per star. With
 * `starsEl`, the stars stamp in one by one there (filled for earned, dim for not). Reduced
 * motion keeps the stars and the sound and drops the confetti.
 */
export function celebrate(stars: number, opts: CelebrateOptions = {}): void {
  const doc = opts.doc ?? (typeof document !== 'undefined' ? document : null);
  if (!doc) return;
  const reduced = reducedNow();
  const of = opts.of ?? 3;
  sting('sting.win', 0);
  // Each star rings a step higher (D, E, F#).
  for (let i = 0; i < Math.min(stars, of); i++)
    sting('sting.star', 0.45 + i * STAR_STEP, 2 ** ((STAR_STEPS[i] ?? 0) / 12));
  const bonus = opts.bonusAt;
  if (bonus != null && bonus < Math.min(stars, of))
    sting('sting.combo', 0.45 + bonus * STAR_STEP + 0.42, 1.12);
  if (opts.starsEl) stampStars(opts.starsEl, stars, of, reduced);
  if (reduced) return;
  const host = overlay(doc, 3600);
  const w = doc.documentElement.clientWidth || 390;
  const hgt = doc.documentElement.clientHeight || 844;
  for (let i = 0; i < CONFETTI; i++) {
    const c = doc.createElement('i');
    c.style.left = `${Math.random() * 100}%`;
    c.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length]!;
    host.append(c);
    if (typeof c.animate !== 'function') continue;
    // Bursts from two cannons on each side, above the bottom bar, then flutters down.
    const fromLeft = i % 2 === 0;
    const x0 = fromLeft ? -w * 0.45 : w * 0.45;
    const sx = (fromLeft ? 1 : -1) * (w * (0.2 + Math.random() * 0.5));
    const peak = hgt * (0.15 + Math.random() * 0.35);
    const spin = (Math.random() * 2 - 1) * 900;
    c.style.left = '50%';
    c.animate(
      [
        { transform: `translate(${x0}px, ${hgt * 0.62}px) rotate(0deg)`, opacity: 1 },
        {
          transform: `translate(${x0 + sx}px, ${peak}px) rotate(${spin * 0.4}deg)`,
          opacity: 1,
          offset: 0.35,
        },
        {
          transform: `translate(${x0 + sx * 1.3}px, ${hgt + 40}px) rotate(${spin}deg)`,
          opacity: 0.9,
        },
      ],
      {
        duration: 2400 + Math.random() * 1000,
        delay: Math.random() * 250,
        easing: 'cubic-bezier(.15,.7,.5,1)',
        fill: 'both',
      },
    );
  }
}

/** Fill `el` with `of` stars and stamp the earned ones in, one by one. */
export function stampStars(el: HTMLElement, stars: number, of = 3, reduced = reducedNow()): void {
  const doc = el.ownerDocument;
  ensureStyles(doc);
  el.classList.add('sw-stars');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', t('words.stars.ariaOf', { n: stars, of }));
  el.replaceChildren();
  for (let i = 0; i < of; i++) {
    const b = doc.createElement('b');
    el.append(b);
    if (i >= stars) continue;
    b.dataset.on = '';
    if (!reduced && typeof b.animate === 'function') {
      b.animate(STAMP, {
        duration: 420,
        delay: 450 + i * STAR_STEP * 1000,
        easing: 'cubic-bezier(.3,1.4,.5,1)',
        fill: 'backwards',
      });
    }
  }
}

/**
 * A loss: a soft rain that drifts down and fades, never harsh. Reduced motion: a brief, gentle
 * dim only.
 */
export function rainOut(
  doc: Document | null = typeof document !== 'undefined' ? document : null,
): void {
  if (!doc) return;
  sting('sting.rain', 0);
  const reduced = reducedNow();
  const host = overlay(doc, 3000);
  const dim = doc.createElement('div');
  dim.className = 'sw-party__dim';
  host.append(dim);
  if (typeof dim.animate === 'function') {
    dim.animate(
      [
        { background: 'rgba(30, 40, 70, 0)' },
        { background: 'rgba(30, 40, 70, 0.28)', offset: 0.3 },
        { background: 'rgba(30, 40, 70, 0)' },
      ],
      { duration: 2800, easing: 'ease-in-out', fill: 'both' },
    );
  }
  if (reduced) return;
  const hgt = doc.documentElement.clientHeight || 844;
  for (let i = 0; i < 46; i++) {
    const r = doc.createElement('i');
    r.dataset.r = '';
    r.style.left = `${Math.random() * 110 - 5}%`;
    host.append(r);
    if (typeof r.animate !== 'function') continue;
    r.animate(
      [
        { transform: 'translate(0, 0) rotate(12deg)', opacity: 0 },
        { opacity: 0.55, offset: 0.2 },
        { transform: `translate(-${hgt * 0.2}px, ${hgt + 60}px) rotate(12deg)`, opacity: 0 },
      ],
      {
        duration: 1100 + Math.random() * 500,
        delay: Math.random() * 1500,
        easing: 'linear',
        fill: 'both',
      },
    );
  }
}

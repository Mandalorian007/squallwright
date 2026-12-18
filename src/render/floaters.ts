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
import { FONT_DISPLAY } from '../game/fonts';
import { type Typed, typedOf } from './health';

/** What a pop says. Each has its own size and colour. */
export type PopKind = 'dmg' | 'hurt' | 'heal' | 'sunk' | 'combo' | 'saved' | 'bump';

/** Where a pop's anchor is on the screen: board tile coords plus a height in world units. */
export type Project = (x: number, y: number, h: number, out: { px: number; py: number }) => boolean;

/** The casual palette (research/casual-visual.md §3.1); CSS vars from the skin win when set. */
export const JUICE_COLORS = {
  gold: '#ffc83d',
  threat: '#ff4d3a',
  heal: '#4fd18b',
  friendly: '#3aa0ff',
  combo: '#ff7ad9',
  white: '#ffffff',
  outline: '#141a2e',
} as const;

/** How long each pop lives, seconds (the animation's length). */
export const POP_LIFE: Readonly<Record<PopKind, number>> = {
  dmg: 0.9,
  hurt: 1.0,
  heal: 0.9,
  sunk: 1.1,
  combo: 1.2,
  saved: 1.3,
  bump: 0.7,
};

/** Pops alive at once; past this the oldest is recycled. */
const POOL = 24;
/** Stacked pops at one spot step up this far, CSS px. */
const STACK_PX = 26;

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
.sw-pop[data-k="bump"] > span { font-size: 26px; color: ${C.white}; ${stroke(3)} }
.sw-pop[data-k="sunk"] > span { font-size: 46px; color: var(--sw-gold, ${C.gold}); ${stroke(4)} }
.sw-pop[data-k="combo"] > span { font-size: 50px; color: ${C.combo}; ${stroke(4)} }
.sw-pop[data-k="saved"] > span { font-size: 40px; color: var(--sw-heal, ${C.heal}); ${stroke(4)} }

.sw-ribbon { position: absolute; left: 0; right: 0; top: 30%; height: 76px; display: flex;
  align-items: center; justify-content: center; opacity: 0; will-change: transform, opacity;
  border-top: 4px solid ${OUT}; border-bottom: 4px solid ${OUT}; box-shadow: 0 6px 0 rgba(0,0,0,0.25); }
.sw-ribbon[data-tone="you"] { background: linear-gradient(180deg, #5ab8ff, var(--sw-friendly, ${C.friendly}) 55%, #1f6fd1); }
.sw-ribbon[data-tone="foe"] { background: linear-gradient(180deg, #ff7a5c, var(--sw-threat, ${C.threat}) 55%, #c22a1c); }
.sw-ribbon[data-tone="gold"] { background: linear-gradient(180deg, #ffe07a, var(--sw-gold, ${C.gold}) 55%, #e08a00); }
.sw-ribbon > span { font-family: ${FONT_DISPLAY}; font-weight: 900; font-size: 44px; color: #fff;
  text-transform: uppercase; letter-spacing: 0.04em; ${stroke(4)} }
.sw-ribbon[hidden] { display: none; }
/* harden5 P2.8: an intro card outranks the turn ribbon; no slab peeks out behind it. */
body:has([data-testid="intro-card"]) .sw-ribbon { visibility: hidden; }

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
  { transform: 'translateY(-30px) scale(1) rotate(-4deg)', opacity: 1, offset: 0.8 },
  { transform: 'translateY(-40px) scale(1.05) rotate(-4deg)', opacity: 0, offset: 1 },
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
const SHAKE: Keyframe[] = [
  { transform: 'translate(0, 0)' },
  { transform: 'translate(-7px, 3px)' },
  { transform: 'translate(6px, -4px)' },
  { transform: 'translate(-4px, -2px)' },
  { transform: 'translate(3px, 2px)' },
  { transform: 'translate(0, 0)' },
];
const SHAKE_SMALL: Keyframe[] = [
  { transform: 'translate(0, 0)' },
  { transform: 'translate(-3px, 2px)' },
  { transform: 'translate(3px, -2px)' },
  { transform: 'translate(0, 0)' },
];
const SHAKE_OPTS: KeyframeAnimationOptions = { duration: 240, easing: 'ease-out' };
const SHAKE_SMALL_OPTS: KeyframeAnimationOptions = { duration: 160, easing: 'ease-out' };

const SLAMS = new Set<PopKind>(['sunk', 'combo', 'saved']);
/** Two slam stamps closer than this (px, centre to centre) stack instead (polish5). */
const SLAM_W = 150;
const SLAM_H = 50;
const OPTS = {} as Record<PopKind, KeyframeAnimationOptions>;
for (const k of Object.keys(POP_LIFE) as PopKind[]) {
  OPTS[k] = { duration: POP_LIFE[k] * 1000, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' };
}

interface Pop {
  el: HTMLElement;
  text: HTMLElement;
  typed: Typed | null;
  kind: PopKind;
  word: string;
  active: boolean;
  started: boolean;
  delay: number;
  age: number;
  x: number;
  y: number;
  h: number;
  lift: number;
  px: number;
  py: number;
  anim: Animation | null;
}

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
  /** What shakes on a kill (the board canvas); null shakes nothing. */
  shakeTarget: HTMLElement | null = null;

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

  /** Screen spots (x, y pairs) of the slams placed so far this frame. */
  private readonly slamAt: number[] = [];

  /**
   * Pop `word` over board tile (x, y), `h` world units above the ground, after `delay` seconds.
   * Pops that start at the same spot together stack upward.
   */
  pop(kind: PopKind, word: string, x: number, y: number, h = 1, delay = 0): void {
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
    // Stack over pops that start at this spot within a beat of this one.
    let lift = 0;
    for (const q of this.pops) {
      if (q === p || !q.active) continue;
      if (
        Math.abs(q.x - x) < 0.5 &&
        Math.abs(q.y - y) < 0.5 &&
        Math.abs(q.delay - q.age - delay) < 0.35
      )
        lift = Math.max(lift, q.lift + STACK_PX);
    }
    p.kind = kind;
    p.word = word;
    p.active = true;
    p.started = false;
    p.delay = delay;
    p.age = 0;
    p.x = x;
    p.y = y;
    p.h = h;
    p.lift = lift;
  }

  /** Steps the pops' clocks: starts pops whose delay ran out, retires finished ones. */
  update(dt: number): void {
    for (let i = 0; i < this.pops.length; i++) {
      const p = this.pops[i]!;
      if (!p.active) continue;
      p.age += dt;
      if (!p.started && p.age >= p.delay) this.start(p);
      if (p.started && p.age - p.delay >= POP_LIFE[p.kind]) this.recycle(p);
    }
  }

  /** Once a frame, after the camera: move started pops to their anchors. */
  frame(): void {
    // Polish5 (critic4 #8): the big stamps (SUNK!, SAVED!, combo) on near tiles must not land on
    // each other at a win. Each slam steps up over any slam placed before it this frame.
    const slam = this.slamAt;
    slam.length = 0;
    for (let i = 0; i < this.pops.length; i++) {
      const p = this.pops[i]!;
      if (!p.active || !p.started) continue;
      if (!this.project(p.x, p.y, p.h, this.scr)) {
        if (!p.el.hidden) p.el.hidden = true;
        continue;
      }
      if (p.el.hidden) p.el.hidden = false;
      const px = Math.round(this.scr.px);
      let py = Math.round(this.scr.py - p.lift);
      if (SLAMS.has(p.kind)) {
        for (let tries = 0; tries < 6; tries++) {
          let hit = false;
          for (let k = 0; k + 1 < slam.length; k += 2) {
            if (Math.abs(slam[k]! - px) < SLAM_W && Math.abs(slam[k + 1]! - py) < SLAM_H) {
              py = slam[k + 1]! - SLAM_H;
              hit = true;
            }
          }
          if (!hit) break;
        }
        slam.push(px, py);
      }
      if (px !== p.px || py !== p.py) this.move(p, px, py);
    }
  }

  /** Drop every pop (a sync or a rewind). */
  clear(): void {
    for (const p of this.pops) if (p.active) this.recycle(p);
  }

  /** Live pops (tests and probes). */
  count(): number {
    let n = 0;
    for (const p of this.pops) if (p.active) n++;
    return n;
  }

  /** A ribbon sweeps across the screen: `tone` you (blue), foe (red), gold. */
  ribbon(text: string, tone: 'you' | 'foe' | 'gold' = 'you', ms = 1100): void {
    if (!this.ribbonEl) {
      this.ribbonEl = this.doc.createElement('div');
      this.ribbonEl.className = 'sw-ribbon';
      this.ribbonEl.dataset.ribbon = '';
      this.ribbonText = this.doc.createElement('span');
      this.ribbonEl.append(this.ribbonText);
      this.host.append(this.ribbonEl);
    }
    const el = this.ribbonEl;
    this.ribbonText!.textContent = text;
    el.dataset.tone = tone;
    el.hidden = false;
    // No cancel: the new sweep outranks the old one (and a cancel rejects its promise).
    if (typeof el.animate !== 'function') return;
    const a = el.animate(this.reduced ? RIBBON_CALM : RIBBON, {
      duration: ms,
      easing: 'cubic-bezier(.25,.9,.3,1)',
      fill: 'forwards',
    });
    this.ribbonAnim = a;
    a.onfinish = () => {
      if (this.ribbonAnim === a) el.hidden = true;
    };
  }

  /** A short screen shake (none under reduced motion). */
  shake(big = true): void {
    const t = this.shakeTarget;
    if (this.reduced || !t || typeof t.animate !== 'function') return;
    t.animate(big ? SHAKE : SHAKE_SMALL, big ? SHAKE_OPTS : SHAKE_SMALL_OPTS);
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
    p.el.dataset.k = p.kind;
    p.text.textContent = p.word;
    p.px = Number.NaN;
    p.py = Number.NaN;
    p.el.hidden = true; // shown by frame() once placed
    if (typeof p.text.animate === 'function') {
      const frames = this.reduced ? CALM : SLAMS.has(p.kind) ? SLAM : RISE;
      p.anim = p.text.animate(frames, OPTS[p.kind]);
    }
  }

  private recycle(p: Pop): Pop {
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
      active: false,
      started: false,
      delay: 0,
      age: 0,
      x: 0,
      y: 0,
      h: 0,
      lift: 0,
      px: Number.NaN,
      py: Number.NaN,
      anim: null,
    };
  }
}

/** Sweep a ribbon across the battle ("Your turn"). No-op when no board is up. */
export function ribbon(text: string, tone: 'you' | 'foe' | 'gold' = 'you', ms?: number): void {
  live?.ribbon(text, tone, ms);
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
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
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
  el.setAttribute('aria-label', `${stars} of ${of} stars`);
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

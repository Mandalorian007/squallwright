/**
 * clarity12: the chips over the Drowned a picked hero's ability can hit from where they stand
 * (src/scenes/peek.ts finds them). Each is the ability's icon and what the hit does ("Kills 2",
 * "−3") in the hero's colour, beside its target: right of the body, else left, else over its
 * plate, else at its feet (hud17: at the feet the chip sat on whoever stood in front, "−5" over
 * Wren read as a hit on her). It keeps off every unit's body, every plate and badge `avoid` gives,
 * and the other chip. They take no pointer input: the board's tap asks `hit` whether the finger
 * landed on one, and a tap on a chip aims at its Drowned (truth15: never a move to the tile under
 * it; truth18: with the ability already picked too, never the tile beside the target).
 */
import { t as copy } from '../content/copy';
import { abilityIcon, iconSvg, setIcon } from './glyphs';
import { WRIGHT_COLOR } from './words';

/** The kill chip's first word ("Kills", "Elimina"): kill chips sort first. */
const KILLS = copy('battle.peek.chip.kills');

const STYLE_ID = 'sw-peek-style';
const STYLE = `
.sw-peekl { position:absolute; inset:0; overflow:hidden; pointer-events:none; }
.sw-peek { position:absolute; left:0; top:0; pointer-events:none; z-index:1;
  display:none; align-items:center; gap:2px; padding:1px 6px 1px 3px; border-radius:999px;
  font: 800 12px/16px var(--sw-font-body, system-ui, sans-serif); letter-spacing:0.01em;
  color:#10181c; background:var(--sw-wright, #ffcf33); white-space:nowrap;
  border:1.5px solid rgba(16, 24, 28, 0.85); box-shadow:0 1px 3px rgba(0, 0, 0, 0.55);
  transform:translate(-9999px, 0); will-change:transform; }
.sw-peek[data-on="true"] { display:inline-flex; }
.sw-peek .sw-ico { width:14px; height:14px; }
.sw-peek .sw-peek-warn { display:none; margin-left:4px; padding:0 5px 0 3px; border-radius:7px;
  background:#ff9d2e; color:#1f1000; border:1.5px solid #1f1000; font-weight:900; }
.sw-peek .sw-peek-warn[data-on="true"] { display:inline-block; }
.sw-peek .sw-peek-warn::before { content:"\\26A0\\FE0E\\00A0"; }
.sw-peek .sw-ico path { fill:none; stroke:currentColor; stroke-width:2.4; stroke-linecap:round;
  stroke-linejoin:round; }
`;

export interface PeekChip {
  /** The action's target tile: a tap on the chip aims here. */
  x: number;
  y: number;
  ability: string;
  label: string;
  /**
   * truth18: the tile the chip stands beside, the Drowned the hit is about (scenes/peek `at`).
   * Absent: the target tile. A chip never sits by an empty tile or a hero while its words are
   * about a Drowned elsewhere.
   */
  ax?: number;
  ay?: number;
  /**
   * chain18: the heroes this hit hurts ("Hesper −1"), shown on the chip in amber, so a "Kills 2"
   * never reads as pure good when it shocks a friend in the water.
   */
  warn?: string;
}

/** A screen box, CSS px in the host. */
export interface PeekRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Tile → CSS px in the host, `height` world units above the tile's top. */
export type PeekProject = (x: number, y: number, height?: number) => { px: number; py: number };

export interface PeekChips {
  /** The chips to show for `hero`; an empty list hides them all. */
  set(hero: string | null, chips: readonly PeekChip[]): void;
  /**
   * Place the chips (each frame while any shows). `toScreen`: tile → CSS px in the host.
   * `avoid`: the boxes to keep off (unit bodies, plates, badges), asked only when a chip moves
   * or every REPLACE frames, since reading DOM boxes costs a layout.
   */
  tick(toScreen: PeekProject, avoid?: () => readonly PeekRect[]): void;
  /**
   * truth15: the chip under a tap at (px, py), CSS px in the host (the board's tap space), its
   * box grown to a 44 px tap target; null when none.
   */
  hit(px: number, py: number): PeekChip | null;
  dispose(): void;
}

/** How high a unit's body stands, in world units (the plate rides over it). */
const BODY_H = 0.9;
/** Gap between a chip and what it sits beside, CSS px. */
const GAP = 3;
/** fix26c: the clear space kept between two chips, CSS px. */
export const CHIP_GAP = 6;
/** Re-place a still chip set this often (frames), for plates and badges that came late. */
const REPLACE = 12;

const overlap = (a: PeekRect, b: PeekRect): number => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
};

/**
 * hud17: where a chip of size w×h goes for a target whose ground centre is `c` and head `top`,
 * `tw` px a tile wide: the first spot beside it that covers nothing in `avoid` and stays in
 * `bound`; failing all, the spot that covers least.
 */
export function placeChip(
  c: { px: number; py: number },
  top: { px: number; py: number },
  tw: number,
  w: number,
  h: number,
  avoid: readonly PeekRect[],
  bound: PeekRect | null,
): PeekRect {
  const mid = (c.py + top.py) / 2 - h / 2;
  const side = Math.max(10, tw * 0.3);
  const spots: [number, number][] = [
    [c.px + side + GAP, mid],
    [c.px - side - GAP - w, mid],
    [c.px - w / 2, top.py - h - GAP],
    [c.px - w / 2, c.py + GAP],
    [c.px + side + GAP, top.py - h / 2],
    [c.px - side - GAP - w, top.py - h / 2],
    [c.px + side + GAP, c.py],
    [c.px - side - GAP - w, c.py],
  ];
  let best: PeekRect | null = null;
  let bestCost = Number.POSITIVE_INFINITY;
  for (let i = 0; i < spots.length; i++) {
    const [sx, sy] = spots[i]!;
    const r = { x: Math.round(sx), y: Math.round(sy), w, h };
    let cost = 0;
    for (const o of avoid) cost += overlap(r, o);
    if (bound) {
      const inside = overlap(r, bound);
      cost += (w * h - inside) * 4;
    }
    // Earlier spots win a tie: a hair of order cost keeps the choice stable frame to frame.
    cost += i * 0.01;
    if (cost < bestCost) {
      bestCost = cost;
      best = r;
      if (cost < 1) break;
    }
  }
  return best!;
}

/** board13: the most chips shown at once. */
export const MAX_CHIPS = 2;

/** hud17: the boxes of `host`'s shown elements matching `sel`, in the host's CSS px. */
export function peekBoxes(host: HTMLElement, sel: string): PeekRect[] {
  const o = host.getBoundingClientRect();
  const out: PeekRect[] = [];
  for (const el of host.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0)
      out.push({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
  }
  return out;
}

export function createPeekChips(doc: Document, host: HTMLElement): PeekChips {
  if (!doc.getElementById(STYLE_ID)) {
    const st = doc.createElement('style');
    st.id = STYLE_ID;
    st.textContent = STYLE;
    doc.head.append(st);
  }
  const layer = doc.createElement('div');
  layer.className = 'sw-peekl';
  host.append(layer);
  const pool: {
    el: HTMLElement;
    ico: SVGSVGElement;
    txt: HTMLElement;
    warn: HTMLElement;
    at: string;
    box: { x: number; y: number; w: number; h: number } | null;
  }[] = [];
  let live: readonly PeekChip[] = [];
  let lastKey = '';
  let still = 0;
  const make = () => {
    const el = doc.createElement('div');
    el.className = 'sw-peek';
    el.setAttribute('aria-hidden', 'true');
    const ico = iconSvg('target');
    const txt = doc.createElement('span');
    const warn = doc.createElement('span');
    warn.className = 'sw-peek-warn';
    el.append(ico, txt, warn);
    layer.append(el);
    const c = { el, ico, txt, warn, at: '', box: null };
    pool.push(c);
    return c;
  };
  return {
    set(hero, all) {
      // board13 (audit #2, research "cap the chips"): at most MAX_CHIPS at once, kills first;
      // the hero-coloured rings on the board already mark every Drowned she can hit.
      const chips =
        all.length <= MAX_CHIPS
          ? all
          : [...all]
              .sort((a, b) => Number(b.label.startsWith(KILLS)) - Number(a.label.startsWith(KILLS)))
              .slice(0, MAX_CHIPS);
      live = chips;
      lastKey = '';
      const color = hero ? (WRIGHT_COLOR as Record<string, string>)[hero] : undefined;
      for (let i = 0; i < Math.max(pool.length, chips.length); i++) {
        const c = pool[i] ?? make();
        const p = chips[i];
        if (!p) {
          c.el.dataset.on = 'false';
          c.box = null;
          continue;
        }
        if (color) c.el.style.setProperty('--sw-wright', color);
        setIcon(c.ico, abilityIcon(p.ability));
        if (c.txt.textContent !== p.label) c.txt.textContent = p.label;
        // truth18: what a tap on the chip aims at (the action's tile), for tests and a11y tools.
        c.el.dataset.aim = `${p.ability}@${p.x},${p.y}`;
        const w = p.warn ?? '';
        if (c.warn.textContent !== w) c.warn.textContent = w;
        c.warn.dataset.on = w ? 'true' : 'false';
        c.el.dataset.on = 'true';
      }
    },
    tick(toScreen, avoid) {
      if (live.length === 0) return;
      // Only a moved anchor (or a new set, or a while) re-places the chips: the board holds
      // still between taps, and reading the plates' boxes costs a layout.
      let key = '';
      const anchors = live.map((p) => {
        const x = p.ax ?? p.x;
        const y = p.ay ?? p.y;
        const c = toScreen(x, y);
        const top = toScreen(x, y, BODY_H);
        const e = toScreen(x + 1, y);
        key += `${Math.round(c.px)},${Math.round(c.py)};`;
        return { c, top, tw: 2 * Math.abs(e.px - c.px) };
      });
      if (key === lastKey && ++still < REPLACE) return;
      lastKey = key;
      still = 0;
      const boxes: PeekRect[] = avoid ? [...avoid()] : [];
      const bound =
        host.clientWidth > 0 ? { x: 0, y: 0, w: host.clientWidth, h: host.clientHeight } : null;
      for (let i = 0; i < live.length; i++) {
        const c = pool[i];
        if (!c) continue;
        const a = anchors[i]!;
        const w = c.el.offsetWidth;
        const hh = c.el.offsetHeight;
        const r = placeChip(a.c, a.top, a.tw, w, hh, boxes, bound);
        c.box = r;
        // fix26c (panel23d: two "Kills" chips on neighbouring Drowned read as one stacked tag):
        // a placed chip keeps the next one CHIP_GAP px clear on every side, so they stagger.
        boxes.push({
          x: r.x - CHIP_GAP,
          y: r.y - CHIP_GAP,
          w: r.w + 2 * CHIP_GAP,
          h: r.h + 2 * CHIP_GAP,
        });
        // Only a moved chip is written.
        const at = `translate(${r.x}px, ${r.y}px)`;
        if (at !== c.at) {
          c.at = at;
          c.el.style.transform = at;
        }
      }
    },
    hit(px, py) {
      for (let i = 0; i < live.length; i++) {
        const b = pool[i]?.box;
        if (!b) continue;
        // A 44 px target: the chip's box, grown to 44 wide and tall about its centre.
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        const hw = Math.max(b.w, 44) / 2;
        const hh = Math.max(b.h, 44) / 2;
        if (Math.abs(px - cx) <= hw && Math.abs(py - cy) <= hh) return live[i]!;
      }
      return null;
    },
    dispose() {
      layer.remove();
      pool.length = 0;
      live = [];
    },
  };
}

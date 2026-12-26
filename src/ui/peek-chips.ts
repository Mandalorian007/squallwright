/**
 * clarity12: the chips over the Drowned a picked hero's ability can hit from where they stand
 * (src/scenes/peek.ts finds them). Each is the ability's icon and what the hit does ("Kills 2",
 * "−3") in the hero's colour, at the target's feet (toward the tile's front corner) so it never sits on a health plate
 * or a threat diamond. They take no pointer input: the board's tap asks `hit` whether the finger
 * landed on one, and a tap on a chip aims at its Drowned (truth15: never a move to the tile under
 * it).
 */
import { abilityIcon, iconSvg, setIcon } from './glyphs';
import { WRIGHT_COLOR } from './words';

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
.sw-peek .sw-ico path { fill:none; stroke:currentColor; stroke-width:2.4; stroke-linecap:round;
  stroke-linejoin:round; }
`;

export interface PeekChip {
  x: number;
  y: number;
  ability: string;
  label: string;
}

export interface PeekChips {
  /** The chips to show for `hero`; an empty list hides them all. */
  set(hero: string | null, chips: readonly PeekChip[]): void;
  /** Place the chips (each frame while any shows). `toScreen`: tile → CSS px in the host. */
  tick(toScreen: (x: number, y: number) => { px: number; py: number }): void;
  /**
   * truth15: the chip under a tap at (px, py), CSS px in the host (the board's tap space), its
   * box grown to a 44 px tap target; null when none.
   */
  hit(px: number, py: number): PeekChip | null;
  dispose(): void;
}

/**
 * How far toward the tile's front corner the chip sits, in tiles. integrate12: 0.2, as hurl12's
 * pinned outcome chips (overlays.ts CHIP_AT): on the target's own tile, just under its feet. At
 * 0.36 the chip's top sat on the corner, so beside an adjacent hero ("Kills" between Osric and
 * the Drowned) it read as describing whichever unit stood nearer.
 */
const FRONT = 0.2;
/** board13: the most chips shown at once. */
export const MAX_CHIPS = 2;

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
    at: string;
    box: { x: number; y: number; w: number; h: number } | null;
  }[] = [];
  let live: readonly PeekChip[] = [];
  const make = () => {
    const el = doc.createElement('div');
    el.className = 'sw-peek';
    el.setAttribute('aria-hidden', 'true');
    const ico = iconSvg('target');
    const txt = doc.createElement('span');
    el.append(ico, txt);
    layer.append(el);
    const c = { el, ico, txt, at: '', box: null };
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
              .sort(
                (a, b) => Number(b.label.startsWith('Kill')) - Number(a.label.startsWith('Kill')),
              )
              .slice(0, MAX_CHIPS);
      live = chips;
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
        c.el.dataset.on = 'true';
      }
    },
    tick(toScreen) {
      if (live.length === 0) return;
      for (let i = 0; i < live.length; i++) {
        const p = live[i]!;
        const c = pool[i];
        if (!c) continue;
        const s = toScreen(p.x + FRONT, p.y + FRONT);
        const w = c.el.offsetWidth;
        const x = Math.round(s.px - w / 2);
        const y = Math.round(s.py - 4);
        c.box = { x, y, w, h: c.el.offsetHeight };
        // Only a moved chip is written (the board holds still between taps).
        const at = `translate(${x}px, ${y}px)`;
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

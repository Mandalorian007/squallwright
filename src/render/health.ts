/**
 * Health on the board: a small plate of pips over every unit, one pip per hit point, so the
 * hit count is countable at a glance (docs/workstreams/readout.md).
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
import { PALETTE } from '../game/palette';
import type { Preview, Unit, UnitId } from '../rules/types';
import type { UnitView } from './model';

/** What a preview does to one unit's health. */
export interface Loss {
  /** Hit points the preview takes (0 when it heals or does nothing). */
  lose: number;
  /** The preview removes this unit from the board (or replaces its form). */
  kill: boolean;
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
 * How far over a unit's feet its plate sits (world units): just above each model's head
 * (render/units measured extents), so the plate reads as that unit's and stays off its body.
 */
const HEAD: Readonly<Record<string, number>> = {
  wren: 1.46,
  osric: 1.11,
  hesper: 1.75,
  beetle: 0.43,
  spitter: 0.66,
  shellback: 0.6,
  siphon: 0.81,
  tidecaller: 0.74,
  maelstrom: 0.86,
  engine: 0.88,
};

/** The height of a unit's head over its feet (world units). */
export function headOf(u: Pick<UnitView, 'def' | 'side' | 'size'>): number {
  return HEAD[u.def] ?? (u.side === 'wright' ? 1.4 : u.size === 2 ? 0.9 : 0.75);
}

/** The tallest head: what the camera leaves room for above the far corner of the land. */
export const HEAD_MAX = 1.75;

const STYLE_ID = 'sw-health-styles';
const BONE = PALETTE.bone;
const CSS = `
.sw-hpl { position: absolute; inset: 0; overflow: hidden; pointer-events: none; contain: strict; }
.sw-hpl * { pointer-events: none; }
.sw-hp { position: absolute; left: 0; top: 0; display: grid; grid-template-columns: repeat(var(--n, 3), 6px);
  gap: 1px; padding: 2px; border: 1px solid ${PALETTE.outline}; border-radius: 3px;
  background: ${PALETTE.outline}d9; will-change: transform; }
.sw-hp[hidden] { display: none; }
.sw-hp[data-dense] { grid-template-columns: repeat(var(--n, 8), 4px); }
.sw-hp i { display: block; height: 8px; box-sizing: border-box; border: 1px solid ${BONE};
  border-radius: 1px; background: ${BONE}; }
.sw-hp i[hidden] { display: none; }
.sw-hp i[data-s="off"] { background: none; border-color: ${BONE}66; }
.sw-hp i[data-s="lose"] { animation: sw-hp-lose 0.9s steps(1, end) infinite;
  background: linear-gradient(to top right, transparent 38%, ${BONE} 38% 62%, transparent 62%); }
@keyframes sw-hp-lose { 0% { background-color: ${BONE}; } 50% { background-color: transparent; } }
.sw-hp[data-lose] { border-color: ${BONE}; }
.sw-hp b { position: absolute; right: 100%; top: 50%; transform: translateY(-50%); margin-right: 2px;
  padding: 0 3px; border-radius: 3px; background: ${PALETTE.outline}d9; color: ${BONE};
  font: 700 13px/15px var(--sw-font-display, system-ui, sans-serif); font-variant-numeric: tabular-nums; }
.sw-hp b[hidden] { display: none; }
.sw-hp[data-kill]::after { content: ''; position: absolute; left: 100%; top: 50%; width: 12px; height: 12px;
  margin-left: 2px; transform: translateY(-50%); border-radius: 3px; border: 1px solid ${BONE};
  box-sizing: border-box;
  background:
    linear-gradient(45deg, transparent 43%, ${BONE} 43% 57%, transparent 57%),
    linear-gradient(-45deg, transparent 43%, ${BONE} 43% 57%, transparent 57%),
    ${PALETTE.outline}; }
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
interface Typed {
  x: { value: number };
  y: { value: number };
  value: unknown;
  map: { set(name: string, value: unknown): void };
}

interface Plate {
  el: HTMLElement;
  num: HTMLElement;
  pips: HTMLElement[];
  typed: Typed | null;
  /** What the plate last showed: written again only when one of these changes. */
  id: string;
  hp: number;
  max: number;
  lose: number;
  kill: boolean;
  shown: boolean;
  px: number;
  py: number;
}

/** The screen box plates may show in (CSS px on the canvas): the board's own space. */
export interface HealthRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const NO_LOSS: Loss = { lose: 0, kill: false };
/** Gap between a unit's head and its plate, CSS px. */
const GAP = 3;

export class HealthPips {
  readonly host: HTMLElement;
  private readonly doc: Document;
  private readonly plates: Plate[] = [];
  private readonly loss = new Map<UnitId, Loss>();
  private readonly scr = { px: 0, py: 0 };

  /**
   * `parent` is the overlay layer the plates live in (the layer goes in first, under the HUD).
   * `project` writes the screen point (CSS px on the canvas) of a unit's head into `out`.
   */
  constructor(
    parent: HTMLElement,
    private readonly project: (u: UnitView, out: { px: number; py: number }) => void,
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
      if (u.gone || u.maxHp <= 0) continue;
      let p = this.plates[n];
      if (!p) {
        p = this.newPlate();
        this.plates.push(p);
      }
      n++;
      let show = !tuck && u.alpha > 0.5;
      if (show) {
        this.project(u, this.scr);
        const px = Math.round(this.scr.px * 2) / 2;
        const py = Math.round(this.scr.py * 2) / 2 - GAP;
        show =
          px >= rect.x && px <= rect.x + rect.width && py >= rect.y && py <= rect.y + rect.height;
        if (show && (px !== p.px || py !== p.py)) this.move(p, px, py);
      }
      const l = this.loss.get(u.id) ?? NO_LOSS;
      // A preview is read against the unit at rest; mid-playback health never over-marks.
      const lose = Math.min(l.lose, u.hp);
      if (
        p.id !== u.id ||
        p.hp !== u.hp ||
        p.max !== u.maxHp ||
        p.lose !== lose ||
        p.kill !== l.kill
      ) {
        this.fill(p, u, lose, l.kill);
      }
      if (show !== p.shown) {
        p.shown = show;
        p.el.hidden = !show;
      }
    }
    for (let i = n; i < this.plates.length; i++) {
      const p = this.plates[i]!;
      if (p.shown) {
        p.shown = false;
        p.el.hidden = true;
      }
    }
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
    el.append(num);
    this.host.append(el);
    return {
      el,
      num,
      pips: [],
      typed: typedOf(el),
      id: '',
      hp: -1,
      max: -1,
      lose: -1,
      kill: false,
      shown: false,
      px: Number.NaN,
      py: Number.NaN,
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
  private fill(p: Plate, u: UnitView, lose: number, kill: boolean): void {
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
      pip.dataset.s = i >= hp ? 'off' : i >= hp - lose ? 'lose' : 'on';
    }
    const d = p.el.dataset;
    p.el.style.setProperty('--n', String(Math.min(max, ROW)));
    flag(d, 'dense', max > 5);
    flag(d, 'lose', lose > 0 || kill);
    flag(d, 'kill', kill);
    d.unit = u.id;
    d.side = u.side;
    d.hp = String(hp);
    d.max = String(max);
    d.losing = String(lose);
    // More health than one row counts: say the number beside the pips.
    p.num.hidden = max <= ROW;
    if (max > ROW) p.num.textContent = String(hp);
    p.id = u.id;
    p.hp = u.hp;
    p.max = max;
    p.lose = lose;
    p.kill = kill;
  }
}

function flag(d: DOMStringMap, name: string, on: boolean): void {
  if (on) d[name] = '';
  else delete d[name];
}

/** The plate's transform as Typed OM objects to mutate, or null where there is no Typed OM. */
function typedOf(el: HTMLElement): Typed | null {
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

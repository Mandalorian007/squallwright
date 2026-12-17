/**
 * Edge chevrons (D-031). Phone portrait crops the diamond's two side tips (D-030c-2), so the left
 * and right corner tiles sit half off the screen. When one of them holds something the player
 * must see (a unit, a threatened house, a lit tile), a small chevron on that screen edge says
 * "there is more here": a drag reveals it. It is plain parchment ink, never a light (three lights
 * only), and it takes no input.
 *
 * The maths is pure (`sideCorners`, `cornerHolds`, `overhang`) for the tests; `createEdgeHints`
 * owns the two DOM marks.
 */
import { intentTiles } from '../game/tutorial';
import type { BattleState, Coord } from '../rules/types';

/** The board's two side corner tiles: the left and right tips of the 45° diamond. */
export function sideCorners(b: Pick<BattleState, 'width' | 'height'>): [Coord, Coord] {
  return [
    { x: 0, y: b.height - 1 },
    { x: b.width - 1, y: 0 },
  ];
}

/** Whether tile `c` holds something worth a hint: a unit, a threatened house or a lit tile. */
export function cornerHolds(b: BattleState, c: Coord, lit: readonly Coord[]): boolean {
  for (const p of lit) if (p.x === c.x && p.y === c.y) return true;
  for (const u of b.units) {
    if (u.hp <= 0) continue;
    const s = u.size ?? 1;
    if (c.x >= u.x && c.x < u.x + s && c.y >= u.y && c.y < u.y + s) return true;
  }
  if (b.tiles[c.y * b.width + c.x]?.kind !== 'house') return false;
  for (const u of b.units) {
    if (u.side !== 'drowned' || !u.intent || u.hp <= 0) continue;
    for (const t of intentTiles(b, u)) if (t.x === c.x && t.y === c.y) return true;
  }
  return false;
}

/**
 * Which screen edge a tile centred at `px` with half-width `half` runs past: -1 the left, 1 the
 * right, 0 neither. "Partly off" means more than a sliver (a quarter of the half-width).
 */
export function overhang(px: number, half: number, width: number): -1 | 0 | 1 {
  const slack = half * 0.25;
  if (px - half < -slack) return -1;
  if (px + half > width + slack) return 1;
  return 0;
}

const STYLE = `
.sw-edge { position:fixed; width:14px; height:28px; margin-top:-14px; pointer-events:none;
  opacity:0.72; display:none; z-index:2; }
.sw-edge[data-on="true"] { display:block; }
.sw-edge::before { content:''; position:absolute; top:7px; width:10px; height:10px;
  border-top:3px solid rgba(221, 210, 179, 0.9); border-left:3px solid rgba(221, 210, 179, 0.9);
  filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.9)); }
.sw-edge[data-side="left"]::before { left:4px; transform:rotate(-45deg); }
.sw-edge[data-side="right"]::before { right:4px; transform:rotate(135deg); }
`;

export interface EdgeHints {
  /** Show a mark on `side` at client y `y`, or hide it (y null). */
  set(side: 'left' | 'right', y: number | null, x: number): void;
  dispose(): void;
}

/** The two chevron marks, under `parent`. */
export function createEdgeHints(doc: Document, parent: HTMLElement): EdgeHints {
  if (!doc.getElementById('sw-edge-style')) {
    const st = doc.createElement('style');
    st.id = 'sw-edge-style';
    st.textContent = STYLE;
    doc.head.append(st);
  }
  const make = (side: 'left' | 'right'): HTMLElement => {
    const el = doc.createElement('div');
    el.className = 'sw-edge';
    el.dataset.side = side;
    el.dataset.testid = 'edge-hint';
    el.setAttribute('aria-hidden', 'true');
    parent.append(el);
    return el;
  };
  const marks = { left: make('left'), right: make('right') };
  return {
    set(side, y, x) {
      const el = marks[side];
      const on = y !== null;
      if ((el.dataset.on === 'true') !== on) el.dataset.on = String(on);
      if (y === null) return;
      el.style.top = `${Math.round(y)}px`;
      el.style.left = side === 'left' ? `${Math.round(x)}px` : `${Math.round(x) - 14}px`;
    },
    dispose() {
      marks.left.remove();
      marks.right.remove();
    },
  };
}

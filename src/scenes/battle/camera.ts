/**
 * Edge hints (D-031): the board keeps one framing all battle (D-030c), so a side corner the crop
 * leaves partly off screen, holding something that matters, gets a chevron on that edge.
 */

import { highlightOf } from '../battle-model';
import { cornerHolds, overhang, sideCorners } from '../edge-hint';
import type { BattleCore } from './core';

export function mountCamera(scene: BattleCore): void {
  scene.edgeTick = edgeTick;

  /**
   * D-031: a side corner tile the crop (or a drag) leaves partly off the screen, holding a unit,
   * a threatened house or a lit tile, gets a chevron on that screen edge. Checked a few times a
   * second, not every frame: it is a hint, and the check allocates a little.
   */
  scene.edges = null;
  let edgeWait = 0;
  function edgeTick() {
    if (!scene.edges || --edgeWait > 0) return;
    edgeWait = 6;
    const b = scene.state().battle;
    const show = b && scene.render.camera.zoom <= 1.01 && b.phase !== 'won' && b.phase !== 'lost';
    const r = show ? scene.canvas.getBoundingClientRect() : null;
    let left: number | null = null;
    let right: number | null = null;
    if (b && r) {
      const hl = highlightOf(
        scene.legal(),
        scene.sel,
        scene.state(),
        scene.rangeOf,
        scene.render.camera.pitch,
      );
      const lit = hl ? [...hl.reach, ...hl.targets] : [];
      for (const c of sideCorners(b)) {
        const p = scene.render.toScreen(c.x, c.y);
        const n = scene.render.toScreen(c.x + (c.x === 0 ? 1 : -1), c.y);
        const side = overhang(p.px, Math.abs(n.px - p.px), r.width);
        if (side === 0 || !cornerHolds(b, c, lit)) continue;
        if (side < 0) left = r.top + p.py;
        else right = r.top + p.py;
      }
    }
    scene.edges.set('left', left, r ? r.left : 0);
    scene.edges.set('right', right, r ? r.right : 0);
  }
}

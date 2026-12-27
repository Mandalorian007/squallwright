// Lightning (R-7): strikes, chains, Arc jumps and Siphon feeding.

import { damage, feed } from './damage';
import { DIRS, DX, DY } from './geom';
import {
  type Ctx,
  conducts,
  defOf,
  hasUpgrade,
  inBounds,
  isDrinker,
  tileAt,
  unitAt,
} from './state';
import { BOLT_SHOCK } from './tuning';
import type { Coord, Unit } from './types';

export type LightningSource = 'bolt' | 'squall' | 'engine';

/**
 * kit17 (R-0.4): what Wren's Bolt does to another hero it reaches, struck or by chain. Squall
 * lightning still spares heroes; the Engine's strikes hit them in full.
 */
export { BOLT_SHOCK };

export interface ChainSegment {
  from: Coord;
  to: Coord;
  depth: number;
  jump: boolean;
}

export interface Reach {
  /** Reached tiles in reach order, the struck tile first. */
  tiles: Coord[];
  /** One segment per newly reached tile (not the struck tile). */
  segments: ChainSegment[];
}

/**
 * The tiles a strike at T would reach (R-7 steps 2-4), without changing anything. A non-conducting
 * T, or a T holding a drinking Siphon, reaches only itself.
 */
export function chainReach(ctx: Ctx, tx: number, ty: number, arc: boolean): Reach {
  const s = ctx.s;
  const tiles: Coord[] = [{ x: tx, y: ty }];
  const segments: ChainSegment[] = [];
  const first = unitAt(s, tx, ty);
  if (first && isDrinker(ctx.c, first)) return { tiles, segments };
  if (!conducts(ctx, tx, ty)) return { tiles, segments };

  const w = s.width;
  const depth = new Int16Array(s.width * s.height).fill(-1);
  depth[ty * w + tx] = 0;
  for (let qi = 0; qi < tiles.length; qi++) {
    const c = tiles[qi]!;
    // A Siphon's tile joins the chain but is never expanded (R-7 step 4).
    if (qi > 0) {
      const u = unitAt(s, c.x, c.y);
      if (u && isDrinker(ctx.c, u)) continue;
    }
    const dc = depth[c.y * w + c.x]!;
    for (const d of DIRS) {
      const nx = c.x + DX[d];
      const ny = c.y + DY[d];
      if (!inBounds(s, nx, ny)) continue;
      if (conducts(ctx, nx, ny)) {
        if (depth[ny * w + nx]! >= 0) continue;
        depth[ny * w + nx] = dc + 1;
        const to = { x: nx, y: ny };
        tiles.push(to);
        segments.push({ from: c, to, depth: dc + 1, jump: false });
        continue;
      }
      // Arc (R-4.5): jump one gap that isn't ice, a frozen unit or a Siphon.
      if (!arc) continue;
      const mx = nx + DX[d];
      const my = ny + DY[d];
      if (!inBounds(s, mx, my) || depth[my * w + mx]! >= 0) continue;
      if (tileAt(s, nx, ny).kind === 'ice') continue;
      const gapUnit = unitAt(s, nx, ny);
      if (gapUnit && (gapUnit.frozen || defOf(ctx.c, gapUnit).drinksLightning)) continue;
      if (!conducts(ctx, mx, my)) continue;
      depth[my * w + mx] = dc + 1;
      const to = { x: mx, y: my };
      tiles.push(to);
      segments.push({ from: c, to, depth: dc + 1, jump: true });
    }
  }
  return { tiles, segments };
}

/**
 * The units a strike at T would touch, in reach order (each once). Used by the Engine's aim.
 */
export function unitsReached(ctx: Ctx, tx: number, ty: number): Unit[] {
  const out: Unit[] = [];
  for (const t of chainReach(ctx, tx, ty, false).tiles) {
    const u = unitAt(ctx.s, t.x, t.y);
    if (u && !out.includes(u)) out.push(u);
  }
  return out;
}

/** `strike(T, damage, source)` exactly as R-7. */
export function strike(
  ctx: Ctx,
  tx: number,
  ty: number,
  dmg: number,
  source: LightningSource,
  from: Coord | null,
): void {
  const s = ctx.s;
  ctx.ev.push({ type: 'strike', at: { x: tx, y: ty }, source, from });
  const arc = source === 'bolt' && hasUpgrade(s, 'arc');
  const reach = chainReach(ctx, tx, ty, arc);
  for (const seg of reach.segments) {
    ctx.ev.push({ type: 'chain', from: seg.from, to: seg.to, depth: seg.depth, jump: seg.jump });
  }
  // The chain is fixed; now everyone on it, in reach order, once each.
  const hit: Unit[] = [];
  for (const t of reach.tiles) {
    const u = unitAt(s, t.x, t.y);
    if (!u || hit.includes(u)) continue;
    hit.push(u);
    if (isDrinker(ctx.c, u)) feed(ctx, u);
    else if (u.side === 'wright' && source === 'bolt') {
      // kit17 (R-0.4): Wren's own bolt never hurts her; any other hero it reaches takes a shock.
      // unlocks21: with Insulated it shocks no hero at all.
      const caster = from !== null && u.x === from.x && u.y === from.y;
      damage(ctx, u, caster || hasUpgrade(s, 'insulate') ? 0 : BOLT_SHOCK, source);
    } else damage(ctx, u, dmg, source);
    // bossfeel15: lightning that reaches a `mire` boss jams it: it is stuck (`mired`), skips its
    // attack this turn and doesn't move at the next telegraph. kit17: a strike on the boss itself
    // jams it too (the card said "Bolt it", and a direct hit used to leave the dig on).
    if (s.units.includes(u) && !u.submerged && !u.mired && defOf(ctx.c, u).exploit === 'mire') {
      u.mired = true;
      ctx.ev.push({ type: 'mired', unit: u.id, at: { x: u.x, y: u.y } });
    }
  }
}

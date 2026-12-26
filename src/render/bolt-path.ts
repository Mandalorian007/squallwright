/**
 * chain18 (ITB panel 17 #2: "Bolt chains aren't shown, a perfect-information failure"): what a
 * Bolt preview does on the board, read from the preview's own events (the rules run on a copy,
 * R-13.3), so the board shows exactly what Confirm does.
 *
 *  - `line`: the strike, Wren's tile to the struck tile, tile by tile (a straight line, R-4.4);
 *  - `reach`: the struck tile and every wet tile the chain spreads to (R-7 steps 2-4), the
 *    "charged puddle", in reach order;
 *  - `links`: the chain links on the way from the struck tile to each unit it touches (the rest
 *    of the puddle is lit but carries no stroke, so a two-wide channel isn't a lattice);
 *  - `hits`: each unit on a reached tile, once, with what it loses; `ally` marks another hero
 *    (friendly fire, BOLT_SHOCK), never Wren herself.
 *
 * Pure: no render state, so the unit tests hold it to what `resolve` does.
 */
import type { Coord, GameEvent, Side } from '../rules/types';

export interface BoltUnit {
  id: string;
  x: number;
  y: number;
  size?: number;
  side: Side;
}

export interface BoltLink {
  from: Coord;
  to: Coord;
  /** Arc's jump over a dry gap (R-4.5). */
  jump: boolean;
}

export interface BoltHit {
  id: string;
  at: Coord;
  side: Side;
  /** Hit points lost (0: Wren in her own chain, a drinking Siphon, a shield). */
  amount: number;
  /** Another hero the chain shocks (friendly fire). */
  ally: boolean;
}

export interface BoltPath {
  caster: string;
  from: Coord | null;
  strike: Coord;
  line: Coord[];
  reach: Coord[];
  links: BoltLink[];
  hits: BoltHit[];
}

const key = (c: Coord): number => c.y * 1024 + c.x;

/** The tiles from `a` to `b` along their shared row or column, both ends included. */
export function strikeLine(a: Coord, b: Coord): Coord[] {
  const dx = Math.sign(b.x - a.x);
  const dy = Math.sign(b.y - a.y);
  if (dx !== 0 && dy !== 0) return [a, b];
  const out: Coord[] = [{ x: a.x, y: a.y }];
  let x = a.x;
  let y = a.y;
  for (let guard = 0; (x !== b.x || y !== b.y) && guard < 64; guard++) {
    x += dx;
    y += dy;
    out.push({ x, y });
  }
  return out;
}

/**
 * The Bolt path of a preview, from its events and the units as they stand before it; null when
 * the preview casts no Bolt. Units are read before the action (a hero's move earlier in the same
 * preview has no events here: a Bolt preview is the Bolt alone).
 */
export function boltPath(
  events: readonly GameEvent[],
  units: readonly BoltUnit[],
): BoltPath | null {
  const cast = events.find(
    (e): e is Extract<GameEvent, { type: 'cast' }> => e.type === 'cast' && e.ability === 'bolt',
  );
  if (!cast) return null;
  const strike = events.find(
    (e): e is Extract<GameEvent, { type: 'strike' }> => e.type === 'strike' && e.source === 'bolt',
  );
  if (!strike) return null;
  const at = { x: strike.at.x, y: strike.at.y };
  const reach: Coord[] = [at];
  const seen = new Set<number>([key(at)]);
  const parent = new Map<number, Extract<GameEvent, { type: 'chain' }>>();
  for (const e of events) {
    if (e.type !== 'chain' || seen.has(key(e.to))) continue;
    seen.add(key(e.to));
    reach.push({ x: e.to.x, y: e.to.y });
    parent.set(key(e.to), e);
  }
  // Each unit standing on a reached tile, once, in reach order (as `strike` hits them).
  const lost = new Map<string, number>();
  for (const e of events) {
    if (e.type === 'damage' && e.source === 'bolt')
      lost.set(e.unit, (lost.get(e.unit) ?? 0) + e.amount);
  }
  const hits: BoltHit[] = [];
  const hitTile = new Map<string, Coord>();
  for (const t of reach) {
    for (const u of units) {
      const n = u.size ?? 1;
      if (t.x < u.x || t.x >= u.x + n || t.y < u.y || t.y >= u.y + n) continue;
      if (hitTile.has(u.id)) continue;
      hitTile.set(u.id, t);
      hits.push({
        id: u.id,
        at: { x: t.x, y: t.y },
        side: u.side,
        amount: lost.get(u.id) ?? 0,
        ally: u.side === 'wright' && u.id !== cast.unit,
      });
    }
  }
  // The links from the struck tile to each hit unit's tile (shared links once).
  const keep = new Set<Extract<GameEvent, { type: 'chain' }>>();
  for (const t of hitTile.values()) {
    let e = parent.get(key(t));
    for (let guard = 0; e && !keep.has(e) && guard < 512; guard++) {
      keep.add(e);
      e = parent.get(key(e.from));
    }
  }
  const links: BoltLink[] = [];
  for (const e of events) {
    if (e.type === 'chain' && keep.has(e))
      links.push({ from: { ...e.from }, to: { ...e.to }, jump: e.jump });
  }
  const from = strike.from ? { x: strike.from.x, y: strike.from.y } : null;
  return {
    caster: cast.unit,
    from,
    strike: at,
    line: from ? strikeLine(from, at) : [at],
    reach,
    links,
    hits,
  };
}

/**
 * Split one action's events into beats: the groups `play` takes, one after another. The rules
 * emit a flat list (C2); the eye wants a strike, then each chain depth, then the next force.
 *
 * - A new beat opens at a step, a cast, a move, a strike, an attack, a weather card, a surfacing,
 *   a boss phase, a fall, the battle's end, and at each new chain depth.
 * - A second push of the same unit (a slide, a gust then a draft) opens a beat, except a hurl's
 *   steps (cause 'gust', fx11): one throw, one beat.
 * - A cast is a beat of its own (vfx7): the hero's wind-up plays in it (`fxDuration('cast')`),
 *   and what the ability does lands in the next beat, once the wind-up is through.
 * - Results that the rules list after the whole chain (damage, death, siphon, house hits) join
 *   the beat in which lightning reached their tile, so a unit dies when the arc touches it.
 *
 * Proposed for the battle scene to share (it owns the event queue); pure, and allocates per call.
 */
import type { Coord, GameEvent } from '../rules/types';

const OPENS = new Set<GameEvent['type']>([
  'step',
  'cast',
  'move',
  'enemyMove',
  'strike',
  'attack',
  'almanacDraw',
  'weather',
  'surface',
  'bossPhase',
  'fall',
  'eaten',
  'deploy',
  // death7: the battle's end is its own beat, so the result panel waits for the last death to
  // finish (a boss's 1.4 s collapse, a blown-off Drowned's splash) instead of opening over it.
  'battleWon',
  'battleLost',
]);

const key = (c: Coord) => c.y * 1024 + c.x;

function resultAt(e: GameEvent): Coord | null {
  switch (e.type) {
    case 'damage':
      return e.source === 'bolt' || e.source === 'squall' || e.source === 'engine' ? e.at : null;
    case 'death':
    case 'siphonFed':
    case 'houseHit':
      return e.at;
    default:
      return null;
  }
}

export function beats(events: readonly GameEvent[]): GameEvent[][] {
  const out: GameEvent[][] = [];
  let cur: GameEvent[] = [];
  let depth = -1;
  // Where lightning landed this action, and in which beat.
  const lit = new Map<number, number>();
  const close = () => {
    if (cur.length) out.push(cur);
    cur = [];
  };
  for (const e of events) {
    const at = resultAt(e);
    if (at) {
      const b = lit.get(key(at));
      if (b !== undefined && b < out.length) {
        out[b]!.push(e);
        continue;
      }
      cur.push(e);
      continue;
    }
    let open = OPENS.has(e.type);
    if (e.type === 'chain') {
      open = e.depth !== depth;
      depth = e.depth;
    } else if (open) depth = -1;
    // fx11: a hurl (Gust, kit11) is one flight: its steps stay in one beat, played one after
    // another on the board, so the throw doesn't stall a beat per tile.
    if (
      e.type === 'push' &&
      e.cause !== 'gust' &&
      cur.some((x) => x.type === 'push' && x.unit === e.unit)
    )
      open = true;
    if (open) close();
    cur.push(e);
    if (e.type === 'cast') close();
    if (e.type === 'strike') lit.set(key(e.at), out.length);
    if (e.type === 'chain') lit.set(key(e.to), out.length);
  }
  close();
  return out;
}

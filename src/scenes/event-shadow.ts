/**
 * Dev check (architecture §4.1): "when the queue drains, the view ... must already match [the
 * state]; a mismatch is logged in dev builds (a P0: the events didn't tell the truth)".
 *
 * The layers keep their own drawn state privately, so the scene checks the stream itself: it
 * replays the events onto the state before the dispatch, tracking what a layer that only listens
 * to events could know (who stands where, HP, frozen, tile kinds, glass), and compares that with
 * the state after. Any difference means a layer that plays events faithfully would show the
 * wrong board until `sync` snaps it.
 */
import type { GameEvent, GameState, TileKind } from '../rules/types';

interface Shadow {
  units: Map<string, { x: number; y: number; hp: number; frozen: boolean }>;
  tiles: TileKind[];
  glass: number;
}

function shadowOf(state: GameState): Shadow | null {
  const b = state.battle;
  if (!b) return null;
  return {
    units: new Map(b.units.map((u) => [u.id, { x: u.x, y: u.y, hp: u.hp, frozen: u.frozen }])),
    tiles: b.tiles.map((t) => t.kind),
    glass: b.glass,
  };
}

/** Differences between what the events say and the state after; empty when they agree. */
export function eventMismatches(
  before: GameState,
  events: readonly GameEvent[],
  after: GameState,
): string[] {
  if (events.some((e) => e.type === 'rewind')) return [];
  const s = shadowOf(before);
  const b = after.battle;
  if (!s || !b) return [];
  const width = b.width;
  for (const e of events) {
    switch (e.type) {
      case 'move':
      case 'enemyMove': {
        const u = s.units.get(e.unit);
        const end = e.path[e.path.length - 1];
        if (u && end) Object.assign(u, { x: end.x, y: end.y });
        break;
      }
      case 'deploy':
      case 'surface': {
        const u = s.units.get(e.unit);
        if (u) Object.assign(u, { x: e.at.x, y: e.at.y });
        else {
          const real = b.units.find((v) => v.id === e.unit);
          s.units.set(e.unit, { x: e.at.x, y: e.at.y, hp: real?.maxHp ?? 0, frozen: false });
        }
        break;
      }
      case 'undoMove':
      case 'push': {
        const u = s.units.get(e.unit);
        if (u) Object.assign(u, { x: e.to.x, y: e.to.y });
        break;
      }
      case 'damage': {
        const u = e.unit ? s.units.get(e.unit) : undefined;
        if (u) u.hp = e.hpAfter;
        break;
      }
      case 'death':
        s.units.delete(e.unit);
        break;
      case 'bossPhase': {
        // A boss at 0 HP rises into its next phase (the Engine's phase 2) at full HP, no death.
        const u = s.units.get(e.unit);
        if (u) u.hp = e.hp;
        break;
      }
      case 'freeze':
      case 'thaw': {
        const u = s.units.get(e.unit);
        if (u) u.frozen = e.type === 'freeze';
        break;
      }
      case 'tile':
        s.tiles[e.at.y * width + e.at.x] = e.to;
        break;
      case 'houseHit':
        s.glass = e.glassAfter;
        break;
      default:
        break;
    }
  }
  const out: string[] = [];
  for (const u of b.units) {
    const v = s.units.get(u.id);
    if (!v) out.push(`${u.id} appeared without an event`);
    else {
      if (v.x !== u.x || v.y !== u.y)
        out.push(`${u.id} at (${v.x},${v.y}) by events, (${u.x},${u.y}) in state`);
      if (v.hp !== u.hp) out.push(`${u.id} hp ${v.hp} by events, ${u.hp} in state`);
      if (v.frozen !== u.frozen)
        out.push(`${u.id} frozen ${v.frozen} by events, ${u.frozen} in state`);
    }
  }
  for (const id of s.units.keys()) {
    if (!b.units.some((u) => u.id === id)) out.push(`${id} gone from state without a death event`);
  }
  b.tiles.forEach((t, i) => {
    if (s.tiles[i] !== t.kind)
      out.push(
        `tile ${i % width},${Math.floor(i / width)} ${s.tiles[i]} by events, ${t.kind} in state`,
      );
  });
  if (s.glass !== b.glass) out.push(`glass ${s.glass} by events, ${b.glass} in state`);
  return out;
}

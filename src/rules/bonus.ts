// depth24 (D-087): the bonus goal (each map's optional third star) and the peak moment.
//
// Pure. Everything is read from the battle's own events, never from the view:
//  - `killsOf(events)`: each Drowned death in an action's events, with how it died;
//  - `noteBonus(s, events, strike)`: fold one action's events into `s.bonus` (applyBattleAction
//    calls it after every ability and endTurn);
//  - `peakOf(events, mine)`: whether the action earned the set-piece (a double, a chain, a crush
//    or a weather kill).

import type { BattleState, BonusDef, BonusKind, Coord, GameEvent, UnitId } from './types';
import { WRIGHT_IDS } from './types';

/** How a Drowned died. One death can be several (a bump into another unit is bump and crush). */
export type KillCause = 'weather' | 'fall' | 'feed' | 'bump' | 'crush' | 'shatter' | 'chain';

export interface Kill {
  unit: UnitId;
  at: Coord;
  causes: ReadonlySet<KillCause>;
}

/** The counting kinds and the cause each counts. */
const CAUSE_OF: Partial<Record<BonusKind, KillCause>> = {
  weatherKill: 'weather',
  fallKill: 'fall',
  feedKill: 'feed',
  bumpKill: 'bump',
  crushKill: 'crush',
  shatterKill: 'shatter',
  chainKill: 'chain',
};

/** Every bonus kind, in the order the docs list them. */
export const BONUS_KINDS: readonly BonusKind[] = [
  'multiKill',
  'quick',
  'noHurt',
  'weatherKill',
  'fallKill',
  'bumpKill',
  'crushKill',
  'shatterKill',
  'chainKill',
  'feedKill',
];

/** The goal's count: `n`, else 2 for multiKill and 1 for the rest (0 for quick and noHurt). */
export function bonusCount(d: BonusDef): number {
  if (d.kind === 'quick' || d.kind === 'noHurt') return 0;
  return d.n ?? (d.kind === 'multiKill' ? 2 : 1);
}

const isWright = (id: UnitId): boolean => (WRIGHT_IDS as readonly string[]).includes(id);
const key = (c: Coord): number => c.x * 64 + c.y;

type Last = Extract<GameEvent, { type: 'damage' | 'fall' | 'eaten' }>;

/** Each Drowned death in `events`, in order, with its causes. */
export function killsOf(events: readonly GameEvent[]): Kill[] {
  const out: Kill[] = [];
  let weather = false;
  const strikes = new Set<number>();
  const crushed = new Set<UnitId>();
  const last = new Map<UnitId, Last>();
  for (const e of events) {
    switch (e.type) {
      case 'step':
        weather = e.step === 'weather';
        break;
      case 'strike':
        strikes.add(key(e.at));
        break;
      case 'bump':
        if (e.into.kind === 'unit') {
          crushed.add(e.unit);
          crushed.add(e.into.unit);
        }
        break;
      case 'damage':
      case 'fall':
      case 'eaten':
        last.set(e.unit, e);
        break;
      case 'death': {
        if (e.side !== 'drowned') break;
        const causes = new Set<KillCause>();
        if (weather) causes.add('weather');
        const l = last.get(e.unit);
        if (l?.type === 'fall') causes.add('fall');
        else if (l?.type === 'eaten') causes.add('feed');
        else if (l?.type === 'damage') {
          if (l.source === 'bump') {
            causes.add('bump');
            if (crushed.has(e.unit)) causes.add('crush');
          }
          if (l.mods.includes('shatter')) causes.add('shatter');
          if (l.source === 'bolt' && !strikes.has(key(l.at))) causes.add('chain');
        }
        out.push({ unit: e.unit, at: { x: e.at.x, y: e.at.y }, causes });
        break;
      }
      default:
        break;
    }
  }
  return out;
}

/**
 * Fold one action's events into the battle's bonus goal (in place on `s`, the rules' private
 * copy). `strike`: the action was a hero's ability (multiKill counts only those). Once met or
 * failed, the goal stays so.
 */
export function noteBonus(s: BattleState, events: readonly GameEvent[], strike: boolean): void {
  const p = s.bonus;
  if (!p || p.done || p.failed) return;
  switch (p.kind) {
    case 'quick':
      return;
    case 'noHurt':
      if (
        events.some(
          (e) =>
            (e.type === 'damage' && e.amount > 0 && isWright(e.unit)) || e.type === 'wrightDown',
        )
      )
        p.failed = true;
      return;
    case 'multiKill': {
      if (!strike) return;
      const n = killsOf(events).length;
      if (n > p.count) p.count = n;
      if (n >= bonusCount(p)) p.done = true;
      return;
    }
    default: {
      const cause = CAUSE_OF[p.kind];
      if (!cause) return;
      p.count += killsOf(events).filter((k) => k.causes.has(cause)).length;
      if (p.count >= bonusCount(p)) p.done = true;
    }
  }
}

/** The set-piece an action earned (depth24 #2). */
export type Peak =
  { kind: 'double' | 'chain'; n: number } | { kind: 'crush' | 'weather'; n: number };

/**
 * The peak moment, if any: the player's action killed 2 or more (`double` for 2, `chain` for 3+),
 * or anything killed a Drowned by pushing it into another unit (`crush`) or in the weather step
 * (`weather`). `mine`: the events are a hero's action (the Drowned's turn never counts as a chain).
 */
export function peakOf(events: readonly GameEvent[], mine: boolean): Peak | null {
  const kills = killsOf(events);
  if (kills.length === 0) return null;
  if (mine && kills.length >= 2)
    return { kind: kills.length === 2 ? 'double' : 'chain', n: kills.length };
  const crush = kills.filter((k) => k.causes.has('crush')).length;
  if (crush > 0) return { kind: 'crush', n: crush };
  const weather = kills.filter((k) => k.causes.has('weather')).length;
  if (weather > 0) return { kind: 'weather', n: weather };
  return null;
}

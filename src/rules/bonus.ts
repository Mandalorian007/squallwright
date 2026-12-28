// depth24 (D-087): the bonus goal (each map's optional third star) and the peak moment.
//
// Pure. Everything is read from the battle's own events, never from the view:
//  - `killsOf(events)`: each Drowned death in an action's events, with how it died;
//  - `noteBonus(s, events, strike)`: fold one action's events into `s.bonus` (applyBattleAction
//    calls it after every ability and endTurn);
//  - `bonusLive(b)`, `bonusShift(before, after)` (fix25a): whether the goal is still to play for,
//    and what one action does to it (the preview's tag, the Hint's tie-break);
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

type BonusBattle = Pick<BattleState, 'turn' | 'phase'> & Partial<Pick<BattleState, 'bonus'>>;

/**
 * fix25a (panel23c): the bonus goal is still to play for: set, not met, not missed (a quick goal
 * past its turn is missed), and the battle not over. The prompt's "Bonus ★: …" and the preview
 * tags read this; once it is false they say nothing more about the goal.
 */
export function bonusLive(b: BonusBattle | null | undefined): boolean {
  const p = b?.bonus;
  if (!b || !p || p.done || p.failed) return false;
  if (b.phase === 'won' || b.phase === 'lost') return false;
  return p.kind !== 'quick' || b.turn <= (p.turn ?? 0);
}

/** What one action does to a live bonus goal: meets it, adds one to its count, or loses it. */
export type BonusShift = 'earns' | 'plus' | 'loses';

/**
 * fix25a (panel23c): read an action's effect on the bonus goal from the battle before it and the
 * rules' own state after it (a preview's `state.battle`): nothing is re-derived from events.
 *  - `earns`: the goal is met (a counting goal's last kill; a win in time for quick; a win with no
 *    hero hurt for noHurt);
 *  - `plus`: a counting goal gains a kill short of its count (never multiKill: it wants them in
 *    one strike, so a lone kill is no progress);
 *  - `loses`: noHurt's hero hurt, quick's turn passing its limit, or the battle ending with the
 *    goal unmet (a win that is not the goal's last kill, any loss: fix26a);
 *  - null: no goal, a goal already met or missed, or no change.
 */
export function bonusShift(
  before: BonusBattle | null | undefined,
  after: BonusBattle | null | undefined,
): BonusShift | null {
  if (!before || !after || !bonusLive(before)) return null;
  const p0 = before.bonus!;
  const p = after.bonus;
  if (!p) return null;
  if (p.failed) return 'loses';
  // fix26a (panel23d bug 1): a battle that ends here ends the goal too. A lost battle loses any
  // goal; a won one loses every goal it does not meet on this very action (a counting goal short
  // of its count: the winning bolt that forfeits the edge drop). `noteBonus` never sets `failed`
  // for that, so it is read from the phase.
  if (after.phase === 'lost') return 'loses';
  if (p.kind === 'quick') {
    if (after.turn > (p.turn ?? 0)) return 'loses';
    return after.phase === 'won' ? 'earns' : null;
  }
  if (p.kind === 'noHurt') return after.phase === 'won' ? 'earns' : null;
  if (p.done) return 'earns';
  if (after.phase === 'won') return 'loses';
  if (p.kind !== 'multiKill' && p.count > p0.count) return 'plus';
  return null;
}

/**
 * fix25a: a shift as a rank for the Hint's tie-break among equally good lines: earning the goal
 * beats advancing it, which beats leaving it be, which beats losing it.
 */
export function bonusRank(shift: BonusShift | null): number {
  return shift === 'earns' ? 2 : shift === 'plus' ? 1 : shift === 'loses' ? -1 : 0;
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

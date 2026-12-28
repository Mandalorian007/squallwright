/**
 * hook28: "one more". At a run's end and on the Battles list the game names one concrete next
 * step: the cheapest star the player has not collected yet, on a battle they can replay now.
 *
 * Pure: it reads the Battles list (`battleList`, which already knows each won map's best stars
 * and, from `BattleRecord.met`, the goals still to earn). It never changes the star mapping
 * (D-087) or an unlock threshold; it only ranks what is there.
 *
 * "Cheapest" is a plain cost, lowest first:
 *   - the goal: a goal the record can name costs what `GOAL_COST`/`BONUS_COST` say (a kill the
 *     heroes make every battle is cheap, "no hero hurt" and a turn limit are dear); a star the
 *     record can't name (a save from before goals were kept) costs `UNKNOWN_COST`;
 *   - the place: each region further in adds `REGION_STEP`, a boss adds `BOSS_COST`.
 * A battle missing two stars offers its cheaper one. Ties keep the list's order.
 */
import type { GoalId } from '../rules/goals';
import type { BonusDef, BonusKind, MapId } from '../rules/types';
import type { ListBattle, ListRegion } from './battles';

export const GOAL_COST: Readonly<Record<GoalId, number>> = {
  houses: 2,
  bonus: 2,
  quick: 3,
  heroes: 3,
};

/** A bonus goal's cost by kind (for one; each further count adds `COUNT_STEP`). */
export const BONUS_COST: Readonly<Record<BonusKind, number>> = {
  shatterKill: 1,
  fallKill: 1,
  bumpKill: 1,
  weatherKill: 2,
  chainKill: 2,
  crushKill: 2,
  feedKill: 2,
  multiKill: 2,
  quick: 3,
  noHurt: 3.5,
};
export const COUNT_STEP = 0.5;
export const UNKNOWN_COST = 3;
export const REGION_STEP = 1;
export const BOSS_COST = 1.5;

export interface OneMore {
  mapId: MapId;
  /** The battle's name. */
  name: string;
  boss: boolean;
  /** Its best stars now (1 or 2). */
  best: 1 | 2;
  /** The goal that star is for; null when the record can't tell which is missing. */
  goal: GoalId | null;
  /** The map's bonus goal, when `goal` is `bonus` (to word it). */
  bonus?: BonusDef;
  /** The rank it won with (lower is cheaper): for tests and tuning. */
  cost: number;
}

/** What one goal costs on its own. */
export function goalCost(goal: GoalId, bonus?: BonusDef): number {
  if (goal !== 'bonus' || !bonus) return GOAL_COST[goal];
  const base = BONUS_COST[bonus.kind];
  const n = bonus.kind === 'quick' || bonus.kind === 'noHurt' ? 1 : (bonus.n ?? 1);
  // multiKill counts from two: "2 in one strike" is its base.
  const extra = bonus.kind === 'multiKill' ? Math.max(0, n - 2) : Math.max(0, n - 1);
  return base + extra * COUNT_STEP;
}

/** A battle's cheapest missing star: its goal (null: not known) and that goal's cost. */
function cheapest(b: ListBattle): { goal: GoalId | null; cost: number } {
  if (!b.missing?.length) return { goal: null, cost: UNKNOWN_COST };
  let goal = b.missing[0]!;
  let cost = goalCost(goal, b.bonus);
  for (let i = 1; i < b.missing.length; i++) {
    const g = b.missing[i]!;
    const c = goalCost(g, b.bonus);
    if (c < cost) {
      goal = g;
      cost = c;
    }
  }
  return { goal, cost };
}

/**
 * The one next step: the cheapest uncollected star on a won battle. Null when there is none (no
 * battle won yet, or every won battle has three stars). `skip` leaves one map out (the battle
 * just played, so "one more" is never "the same again" when there is another).
 */
export function pickOneMore(list: readonly ListRegion[], skip?: MapId | null): OneMore | null {
  let out: OneMore | null = null;
  let skipped: OneMore | null = null;
  for (let r = 0; r < list.length; r++) {
    for (const b of list[r]!.battles) {
      if (!b.unlocked || b.best >= 3 || b.best <= 0) continue;
      const c = cheapest(b);
      const cand: OneMore = {
        mapId: b.id,
        name: b.name,
        boss: b.boss,
        best: b.best as 1 | 2,
        goal: c.goal,
        cost: c.cost + r * REGION_STEP + (b.boss ? BOSS_COST : 0),
      };
      if (c.goal === 'bonus' && b.bonus) cand.bonus = b.bonus;
      if (b.id === skip) {
        if (!skipped || cand.cost < skipped.cost) skipped = cand;
      } else if (!out || cand.cost < out.cost) out = cand;
    }
  }
  return out ?? skipped;
}

/** Stars still to earn before the next unlock (null: none left to unlock). */
export function starsToUnlock(
  next: { got: number; need: number } | null | undefined,
): number | null {
  if (!next) return null;
  return Math.max(1, next.need - next.got);
}

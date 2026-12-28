// Battle goals and stars (battles13). Every battle has one win condition and at most two optional
// goals; a win earns 1 star plus 1 per goal met. Pure: reads only the battle state, so the HUD,
// the result panel, the reward screen and the run's marks all agree.
//
//  - Regular battles: "No house hit" and "Win by turn N" (N = the map's `starTurn`, else the turn
//    before the limit). Win = clear the shore once every wave has come, or hold it to the end.
//  - Boss and final battles: "No house hit" and "No hero down". Win = sink the boss.
//  - depth24 (D-087): a battle with a bonus goal (`b.bonus`, every map since depth24) has "No
//    house hit" and its bonus. The two above are the third star only of a battle saved before.

import { bonusCount } from './bonus';
import { lastWaveTurn, marksThisTurn, wavesLeft } from './state';
import type { BattleState, BonusDef, BonusKind } from './types';

export type GoalId = 'houses' | 'quick' | 'heroes' | 'bonus';
/** `open`: still possible; `met`: earned (the battle is won); `missed`: lost for this battle. */
export type GoalState = 'open' | 'met' | 'missed';

export interface BattleGoal {
  id: GoalId;
  /** Short, sentence case: "No house hit", "Win by turn 3". */
  text: string;
  state: GoalState;
  /** The quick goal's turn (i18n22: the UI words it from the copy table). */
  turn?: number;
  /** depth24: the bonus goal's kind and count (the UI words it from the copy table). */
  kind?: BonusKind;
  n?: number;
}

type GoalBattle = Pick<
  BattleState,
  'kind' | 'turn' | 'turnLimit' | 'phase' | 'stats' | 'spawnSchedule' | 'spawnCycle'
> &
  Partial<Pick<BattleState, 'starTurn' | 'easy' | 'bonus'>>;

/** The quick goal's turn for a regular battle (0 when it has none). */
export function starTurnOf(b: GoalBattle): number {
  if (b.kind !== 'battle' || b.turnLimit <= 0) return 0;
  const n = b.starTurn ?? b.turnLimit - 1;
  // A quick goal no one can meet (before the last wave lands) is no goal: use the turn after it.
  // calm16: turn 1 is the calm set-up turn (R-10.1b), so the earliest quick goal is turn 2.
  return Math.max(n, lastWaveTurn(b) + 1, 2);
}

/** The battle's optional goals (always two), with where each stands now. */
export function battleGoals(b: GoalBattle): BattleGoal[] {
  const won = b.phase === 'won';
  const over = won || b.phase === 'lost';
  const houses: BattleGoal = {
    id: 'houses',
    text: 'No house hit',
    state: b.stats.housesHit > 0 ? 'missed' : won ? 'met' : over ? 'missed' : 'open',
  };
  if (b.bonus) return [houses, bonusGoal(b)];
  if (b.kind !== 'battle') {
    return [
      houses,
      {
        id: 'heroes',
        text: 'No hero down',
        state: b.stats.wrightsDown > 0 ? 'missed' : won ? 'met' : over ? 'missed' : 'open',
      },
    ];
  }
  const n = starTurnOf(b);
  return [
    houses,
    {
      id: 'quick',
      text: `Win by turn ${n}`,
      turn: n,
      state: b.turn > n ? 'missed' : won ? 'met' : over ? 'missed' : 'open',
    },
  ];
}

/** English words for a bonus goal (tests, logs; the UI words it from the copy table). */
export function bonusText(d: BonusDef): string {
  const n = bonusCount(d);
  switch (d.kind) {
    case 'multiKill':
      return `Kill ${n} Drowned with one strike`;
    case 'quick':
      return `Win by turn ${d.turn ?? 0}`;
    case 'noHurt':
      return 'No hero takes damage';
    case 'weatherKill':
      return 'Let the weather finish a Drowned';
    case 'fallKill':
      return `Push ${n} Drowned into a chasm`;
    case 'bumpKill':
      return `Kill ${n} Drowned with a bump`;
    case 'crushKill':
      return 'Kill a Drowned by pushing it into another';
    case 'shatterKill':
      return 'Shatter a frozen Drowned';
    case 'chainKill':
      return 'Kill a Drowned with a bolt through water';
    case 'feedKill':
      return 'Feed a Drowned to the mouth';
  }
}

/** The bonus goal (depth24) with where it stands. Call only when `b.bonus` is set. */
function bonusGoal(b: GoalBattle): BattleGoal {
  const p = b.bonus!;
  const won = b.phase === 'won';
  const over = won || b.phase === 'lost';
  let state: GoalState;
  if (p.kind === 'quick') {
    const n = p.turn ?? 0;
    state = b.turn > n ? 'missed' : won ? 'met' : over ? 'missed' : 'open';
  } else if (p.failed) state = 'missed';
  else if (p.kind === 'noHurt' || p.done) state = won ? 'met' : over ? 'missed' : 'open';
  else state = over ? 'missed' : 'open';
  return {
    id: 'bonus',
    text: bonusText(p),
    state,
    kind: p.kind,
    ...(p.kind === 'quick' ? { turn: p.turn ?? 0 } : { n: bonusCount(p) }),
  };
}

/**
 * The bonus chip's state (depth24): `done` as soon as the goal is met (a kill goal can be met
 * mid-battle; it still pays only on the win), `failed` once it can't be, else `pending`. Null when
 * the battle has no bonus goal (a save from before depth24).
 */
export function bonusChip(b: GoalBattle): 'pending' | 'done' | 'failed' | null {
  if (!b.bonus) return null;
  const g = bonusGoal(b);
  if (g.state === 'met') return 'done';
  if (g.state === 'missed') return 'failed';
  return b.bonus.done ? 'done' : 'pending';
}

/** Stars for the battle: 0 unless won; then 1 plus 1 per goal met (1–3). */
export function battleStars(b: GoalBattle): 0 | 1 | 2 | 3 {
  if (b.phase !== 'won') return 0;
  let n = 1;
  for (const g of battleGoals(b)) if (g.state === 'met') n++;
  return n as 1 | 2 | 3;
}

/**
 * fix26a (panel23d #4): which of a won battle's stars (0-based) the bonus goal paid: the last lit
 * one, since the bonus counts after the win and the houses goal. Null when the bonus was not met
 * (no goal, missed, or the battle not won), so no star gets the bonus's shimmer.
 */
export function bonusStarAt(b: GoalBattle): number | null {
  if (b.phase !== 'won' || !b.bonus) return null;
  if (bonusGoal(b).state !== 'met') return null;
  return battleStars(b) - 1;
}

/** The most stars still possible (3 minus the goals missed so far); 0 once lost. */
export function starsInReach(b: GoalBattle): 0 | 1 | 2 | 3 {
  if (b.phase === 'lost') return 0;
  let n = 3;
  for (const g of battleGoals(b)) if (g.state === 'missed') n--;
  return n as 1 | 2 | 3;
}

/**
 * The battle's one-line aim, for the turn indicator: "Hold the shore" while waves are still
 * coming, "Clear the shore" once the last has surfaced, "Sink the boss" in a boss fight.
 */
export function battleAim(
  b: GoalBattle & Pick<BattleState, 'spawns'>,
): 'Hold the shore' | 'Clear the shore' | 'Sink the boss' {
  if (b.kind !== 'battle') return 'Sink the boss';
  return wavesLeft(b) > 0 ? 'Hold the shore' : 'Clear the shore';
}

/**
 * The same battle start on Easy (battles13, offered after a loss): every wave is halved
 * (`marksThisTurn`), and the marks already placed for this turn are trimmed to match. Pure: a
 * new state; a start already on Easy comes back unchanged. The turn limit, houses and goals stay.
 */
export function easyStart(b: BattleState): BattleState {
  if (b.easy) return b;
  const next: BattleState = { ...b, easy: true };
  // calm16: the opening marks (the map's starting Drowned, R-10.1b) are never trimmed.
  const opening = b.spawns.filter((m) => m.opening);
  const wave = b.spawns.filter((m) => !m.opening);
  const keep = b.phase === 'deploy' ? wave.length : marksThisTurn(next);
  next.spawns = [...opening, ...wave.slice(0, Math.min(wave.length, keep))];
  return next;
}

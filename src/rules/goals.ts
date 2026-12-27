// Battle goals and stars (battles13). Every battle has one win condition and at most two optional
// goals; a win earns 1 star plus 1 per goal met. Pure: reads only the battle state, so the HUD,
// the result panel, the reward screen and the run's marks all agree.
//
//  - Regular battles: "No house hit" and "Win by turn N" (N = the map's `starTurn`, else the turn
//    before the limit). Win = clear the shore once every wave has come, or hold it to the end.
//  - Boss and final battles: "No house hit" and "No hero down". Win = sink the boss.

import { lastWaveTurn, marksThisTurn, wavesLeft } from './state';
import type { BattleState } from './types';

export type GoalId = 'houses' | 'quick' | 'heroes';
/** `open`: still possible; `met`: earned (the battle is won); `missed`: lost for this battle. */
export type GoalState = 'open' | 'met' | 'missed';

export interface BattleGoal {
  id: GoalId;
  /** Short, sentence case: "No house hit", "Win by turn 3". */
  text: string;
  state: GoalState;
  /** The quick goal's turn (i18n22: the UI words it from the copy table). */
  turn?: number;
}

type GoalBattle = Pick<
  BattleState,
  'kind' | 'turn' | 'turnLimit' | 'phase' | 'stats' | 'spawnSchedule' | 'spawnCycle'
> &
  Partial<Pick<BattleState, 'starTurn' | 'easy'>>;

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

/** Stars for the battle: 0 unless won; then 1 plus 1 per goal met (1–3). */
export function battleStars(b: GoalBattle): 0 | 1 | 2 | 3 {
  if (b.phase !== 'won') return 0;
  let n = 1;
  for (const g of battleGoals(b)) if (g.state === 'met') n++;
  return n as 1 | 2 | 3;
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

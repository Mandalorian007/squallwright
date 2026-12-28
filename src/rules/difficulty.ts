// Difficulty (difficulty20, R-14.7): three levels the player picks at a new run and can change in
// Settings. The level lives on the run (`RunState.difficulty`); each run battle copies it when it
// starts (`BattleState.difficulty`), so a change made mid-run applies from the next battle.
//
// To make a level easier or harder, edit its row in DIFFICULTY below; nothing else holds these
// numbers. The player's words for each level are in src/content/data/text.json (`difficulty`).

import type { BattleState, DifficultyId, GameState, RunState } from './types';

export type { DifficultyId };

/** In the order the picker and Settings show them, gentlest first. */
export const DIFFICULTY_IDS: readonly DifficultyId[] = ['calm', 'squall', 'tempest'];

/** A run with no level (every save from before difficulty20) plays Squall. */
export const DEFAULT_DIFFICULTY: DifficultyId = 'squall';

export interface DifficultyDef {
  /**
   * The Easy path (battles13): every wave is halved, rounded down, and peek chips keep saying
   * "Kills" (depth18). The battle starts with `easy: true`, so "Try again on Easy" is not offered.
   */
  easyWaves: boolean;
  /** Extra max HP for regular Drowned in regular battles; stacks with a region's `hardy`. */
  drownedHp: number;
  /** Extra marks on every turn whose wave schedule places at least one (before Easy halves). */
  waveBonus: number;
}

/**
 * The one table. Squall is the game as tuned (D-055); keep it all zeros. Measured at difficulty20
 * (`node scripts/kit-stats.ts 40 --houses --bot=strong,casual --difficulty=<id>`): Calm casual
 * runs won 97%; Tempest strong runs won 98%, strong 3 stars on regular battles 26%. A Tempest
 * row with drownedHp 1 as well was too hard (strong runs won 55%).
 */
export const DIFFICULTY: Readonly<Record<DifficultyId, Readonly<DifficultyDef>>> = {
  calm: { easyWaves: true, drownedHp: 0, waveBonus: 0 },
  squall: { easyWaves: false, drownedHp: 0, waveBonus: 0 },
  tempest: { easyWaves: false, drownedHp: 0, waveBonus: 1 },
};

export const isDifficulty = (v: unknown): v is DifficultyId =>
  typeof v === 'string' && (DIFFICULTY_IDS as readonly string[]).includes(v);

/** A run's level: Squall when absent or unknown. */
export function runDifficulty(run: Pick<RunState, 'difficulty'> | null | undefined): DifficultyId {
  const d = run?.difficulty;
  return isDifficulty(d) ? d : DEFAULT_DIFFICULTY;
}

/** The row a battle plays by: Squall's when it has none. */
export function battleDifficulty(
  b: Partial<Pick<BattleState, 'difficulty'>> | null | undefined,
): Readonly<DifficultyDef> {
  const d = b?.difficulty;
  return DIFFICULTY[isDifficulty(d) ? d : DEFAULT_DIFFICULTY];
}

/**
 * Does the level reach this run battle? Not in the Daily (one squall for everyone) and not in the
 * tutorial run's first lessons, while the party is short (Wren alone, then Wren and Osric).
 */
export function difficultyApplies(run: RunState): boolean {
  if (run.mode === 'daily') return false;
  return !(Array.isArray(run.party) && run.party.length < 3);
}

/** polish32: all three heroes have joined the run (a full run, or the tutorial run's third battle on). */
export function partyFull(run: RunState): boolean {
  return !Array.isArray(run.party) || run.party.length >= 3;
}

/**
 * polish31 (panel23g-a #3: "Tempest set before battle 2 only began at battle 3"): will the run's
 * next battle, after `continue`, play by the run's level? Not while the tutorial run's party is
 * still short after the next hero joins (one hero joins per battle).
 */
export function nextBattleTakesLevel(run: RunState): boolean {
  if (run.mode === 'daily') return false;
  return !Array.isArray(run.party) || run.party.length + 1 >= 3;
}

/**
 * The state with the run set to `level` (pure: a new state, or the same one when nothing
 * changes). The battle under way, if any, keeps its own level. Daily runs are never changed.
 */
export function withDifficulty(g: GameState, level: DifficultyId): GameState {
  const run = g.run;
  if (!run || run.mode === 'daily' || runDifficulty(run) === level) return g;
  return { ...g, run: { ...run, difficulty: level } };
}

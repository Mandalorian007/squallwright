// The rules API (C2): `createRules(content)` binds the pure rules to a content pack (P-34).
//
// Every function is pure: inputs are never mutated, nothing reads a clock or Math.random, and all
// randomness comes from the seeded streams inside the state (R-15).

import {
  applyBattleAction,
  autoDeployActions as autoDeployBattleActions,
  canUndoBattle,
  forecastBattle,
  legalBattleActions,
  newBattle,
} from './battle';
import { applyRunAction, legalRunActions, newRun, settleBattle } from './run';
import { cloneGame, illegal, isWrightId } from './state';
import type {
  Action,
  ApplyResult,
  BattleSetup,
  CasualRulesApi,
  Content,
  CreateRules,
  GameEvent,
  GameState,
  Preview,
} from './types';

const BATTLE_ACTIONS = new Set<Action['type']>([
  'deploy',
  'confirmDeploy',
  'move',
  'undoMove',
  'ability',
  'endTurn',
  'undo',
  'rewind',
]);

/** Convenience totals over a list of events (C2 Preview.summary). */
export function summarize(events: GameEvent[]): Preview['summary'] {
  const summary = { housesHit: 0, kills: 0, wrightDamage: 0, wrightsDown: 0 };
  for (const e of events) {
    if (e.type === 'houseHit') summary.housesHit++;
    else if (e.type === 'death' && e.side === 'drowned') summary.kills++;
    else if (e.type === 'wrightDown') summary.wrightsDown++;
    else if (e.type === 'damage' && isWrightId(e.unit)) summary.wrightDamage += e.amount;
  }
  return summary;
}

function apply(c: Content, state: GameState, action: Action): ApplyResult {
  if (BATTLE_ACTIONS.has(action.type)) {
    if (!state.battle) throw illegal(action, 'no battle');
    if (state.run && state.run.stage !== 'battle') throw illegal(action, 'not in a battle');
    const r = applyBattleAction(c, state.battle, action);
    const g: GameState = {
      version: 1,
      run: state.run ? cloneGame({ version: 1, run: state.run, battle: null }).run : null,
      battle: r.state,
    };
    settleBattle(g, r.events);
    return { state: g, events: r.events };
  }
  return applyRunAction(c, state, action);
}

/**
 * Casual (D-032): is there a player action this turn to take back? Pure, needs no content. When
 * true, `{ type: 'undo' }` and `{ type: 'rewind' }` (restart turn) are both legal.
 */
export function canUndo(state: GameState): boolean {
  if (!state.battle || (state.run && state.run.stage !== 'battle')) return false;
  return canUndoBattle(state.battle);
}

/**
 * Casual (D-032): the actions that auto-deploy the battle in `state` (deploy swaps, then
 * confirmDeploy), or [] when it is not in its deploy phase. Pure, needs no content.
 */
export function autoDeployActions(state: GameState): Action[] {
  if (!state.battle || (state.run && state.run.stage !== 'battle')) return [];
  return autoDeployBattleActions(state.battle);
}

export const createRules: CreateRules = (content: Content): CasualRulesApi => ({
  newRun: (opts) => newRun(content, opts),
  newBattle: (setup: BattleSetup) => newBattle(content, setup),
  applyAction: (state, action) => apply(content, state, action),
  previewAction: (state, action) => {
    const r = apply(content, state, action);
    return { ...r, summary: summarize(r.events) };
  },
  forecastTurn: (state) => {
    if (!state.battle || (state.run && state.run.stage !== 'battle')) {
      return { state: cloneGame(state), events: [], summary: summarize([]) };
    }
    const r = forecastBattle(content, state.battle);
    const g: GameState = {
      version: 1,
      run: state.run ? cloneGame({ version: 1, run: state.run, battle: null }).run : null,
      battle: r.state,
    };
    return { state: g, events: r.events, summary: summarize(r.events) };
  },
  legalActions: (state) => {
    if (state.run && state.run.stage !== 'battle') return legalRunActions(content, state.run);
    if (!state.battle) return [];
    return legalBattleActions(content, state.battle);
  },
  autoDeploy: (state) => {
    let g = cloneGame(state);
    for (const a of autoDeployActions(state)) g = apply(content, g, a).state;
    return g;
  },
  undoAction: (state) =>
    canUndo(state) ? apply(content, state, { type: 'undo' }).state : cloneGame(state),
  canUndo,
});

export {
  BONUS_KINDS,
  bonusCount,
  type Kill,
  type KillCause,
  killsOf,
  noteBonus,
  type Peak,
  peakOf,
} from './bonus';
export {
  battleDifficulty,
  DEFAULT_DIFFICULTY,
  DIFFICULTY,
  DIFFICULTY_IDS,
  type DifficultyDef,
  type DifficultyId,
  difficultyApplies,
  isDifficulty,
  nextBattleTakesLevel,
  partyFull,
  runDifficulty,
  withDifficulty,
} from './difficulty';
export {
  type BattleGoal,
  battleAim,
  battleGoals,
  battleStars,
  bonusChip,
  bonusStarAt,
  bonusText,
  easyStart,
  type GoalId,
  type GoalState,
  starsInReach,
  starTurnOf,
} from './goals';
export {
  GLASS_MAX,
  MEND_CLEAN,
  MEND_CORE,
  MEND_WIN,
  offeredUpgrades,
  starsFor,
  UPGRADE_OFFER,
} from './run';
export { isCalmTurn, lastWaveTurn, marksThisTurn, wavesLeft } from './state';

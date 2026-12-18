/**
 * The casual push's helpers (D-032, lane help): the Hint's suggested action and the
 * undo-anything buttons, read from the state and the legal actions.
 *
 * SWAP POINTS (core lane, ws/core):
 *  - `suggestAction(state)` from `./bot`. Until core exports it, `suggest` falls back to the
 *    strong bot with its random undo and rewind switched off (`fallbackSuggest`). Once core's
 *    export exists, it is picked up automatically (the namespace lookup below); delete the
 *    fallback then.
 *  - Step undo. Core adds an action that takes back the last player action of this turn
 *    (contract: `undo`), and makes Restart turn unlimited (`restartTurn`, or `rewind` with no
 *    cap). `undoStep` and `restartTurn` look for those action types first and fall back to
 *    today's `undoMove` and `rewind`, so the buttons swap over by themselves when core lands.
 */
import { createRng } from '../../rules/rng';
import type { Action, GameState, RulesApi, UnitId } from '../../rules/types';
import * as bot from './bot';

type Suggest = (state: GameState) => Action | null;

/** Core's export, if it has landed (ws/core); undefined before. */
const coreSuggest = (bot as unknown as { suggestAction?: Suggest }).suggestAction;

/** Stand-in for core's `suggestAction`: the strong bot, no random undo, no random rewind. */
export function fallbackSuggest(rules: RulesApi, state: GameState): Action | null {
  const b = state.battle;
  if (!b || b.phase !== 'player') return null;
  const rng = createRng(`hint:${b.seq}`);
  const a = bot.chooseBotAction(rules, state, rng, { rewindChance: 0, undoChance: 0 });
  if (!a) return null;
  // The hint never suggests taking something back.
  const t = a.type as string;
  if (t === 'undo' || t === 'undoMove' || t === 'rewind' || t === 'restartTurn') return null;
  return a;
}

/** The action the Hint button shows: the strong bot's next pick for this state, or null. */
export function suggest(rules: RulesApi, state: GameState): Action | null {
  if (state.battle?.phase !== 'player') return null;
  const legal = rules.legalActions(state);
  const a = coreSuggest ? coreSuggest(state) : fallbackSuggest(rules, state);
  if (!a) return null;
  // Never show an action the rules would refuse (the board tells the truth).
  const k = JSON.stringify(a);
  return legal.find((l) => JSON.stringify(l) === k) ?? null;
}

const typed = (legal: readonly Action[], type: string): Action | undefined =>
  legal.find((a) => (a.type as string) === type);

/**
 * The action Undo dispatches: core's step undo when it exists, else today's `undoMove` for the
 * picked wright (or the latest mover), else null (nothing to take back).
 */
export function undoStep(
  _state: GameState,
  legal: readonly Action[],
  prefer: UnitId | null = null,
): Action | null {
  const step = typed(legal, 'undo');
  if (step) return step;
  const undos = legal.filter((a) => a.type === 'undoMove');
  if (undos.length === 0) return null;
  const pick = prefer ? undos.find((a) => a.type === 'undoMove' && a.unit === prefer) : undefined;
  if (pick) return pick;
  // The latest mover: the highest-numbered moved wright is not knowable from the state, so the
  // first legal one (core's step undo replaces this whole branch).
  return undos[0] ?? null;
}

/** The action Restart turn dispatches: core's `restartTurn`, else today's `rewind`. */
export function restartTurn(legal: readonly Action[]): Action | null {
  return typed(legal, 'restartTurn') ?? typed(legal, 'rewind') ?? null;
}

/** Has anything happened this player phase that a restart would take back? */
export function turnTouched(state: GameState): boolean {
  const b = state.battle;
  return !!b && b.phase === 'player' && b.turnStart !== null && b.turnStart.seq < b.seq;
}

// Replays (docs/architecture.md §5): a battle is reproducible from `(BattleSetup, actions[])`.

import type { Action, BattleSetup, GameEvent, GameState, RulesApi } from '../../rules/types';
import type { HistoryEntry } from './controller';

export interface ReplayResult {
  /** The state after the last action. */
  state: GameState;
  /** Every event, in order, across all actions. */
  events: GameEvent[];
  /** Per action: the action and its events (the same shape as `Controller.history`). */
  steps: HistoryEntry[];
}

/** A standalone battle (no run) as a GameState. */
export function battleState(rules: RulesApi, setup: BattleSetup): GameState {
  return { version: 1, run: null, battle: rules.newBattle(setup) };
}

/**
 * Play `actions` from a setup (a `BattleSetup` for a standalone battle, or any start state) and
 * return the final state and all events. Throws the rules' RangeError, with the step index, if
 * an action is illegal where it lands.
 */
export function replay(
  rules: RulesApi,
  setup: BattleSetup | GameState,
  actions: readonly Action[],
): ReplayResult {
  let state = 'map' in setup ? battleState(rules, setup) : setup;
  const events: GameEvent[] = [];
  const steps: HistoryEntry[] = [];
  actions.forEach((action, i) => {
    let r: ReturnType<RulesApi['applyAction']>;
    try {
      r = rules.applyAction(state, action);
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      throw new RangeError(`replay step ${i} (${JSON.stringify(action)}): ${why}`);
    }
    state = r.state;
    events.push(...r.events);
    steps.push({ action, events: r.events });
  });
  return { state, events, steps };
}

/**
 * The casual redesign's (D-032) contracts as the scenes read them: core's `starsFor`, and the
 * scene's entry to core's `autoDeploy`. Every caller imports from this file only.
 */
import type { CasualRulesApi, GameState, RulesApi } from '../rules/types';

export { starsFor } from '../rules/run';

export type Stars = 1 | 2 | 3;

/**
 * Auto-deploy (D-032): a battle still in its deploy phase is placed by core's `autoDeploy`
 * (deterministic: the same state always gives the same start) and begun, so it opens on turn 1.
 * A battle already past deploy is returned as it is. A rules object without `autoDeploy` (an old
 * test double) confirms the deploy where `newBattle` put the wrights.
 */
export function deployed(
  rules: Pick<RulesApi, 'applyAction'> & Partial<Pick<CasualRulesApi, 'autoDeploy'>>,
  state: GameState,
): GameState {
  if (state.battle?.phase !== 'deploy') return state;
  if (rules.autoDeploy) return rules.autoDeploy(state);
  try {
    return rules.applyAction(state, { type: 'confirmDeploy' }).state;
  } catch {
    return state;
  }
}

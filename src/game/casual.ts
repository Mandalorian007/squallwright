/**
 * The casual redesign's (D-032) contracts that the core lane provides, as the flow lane reads
 * them. Until ws/core merges these are local stubs with the same shapes.
 *
 * SWAP POINT (integrator): when core lands `starsFor` in `src/rules/run.ts` and `autoDeploy` in
 * the rules, replace the two stub bodies below with re-exports:
 *
 *   export { starsFor } from '../rules/run';
 *   // autoDeploy: wrap core's `autoDeploy(state)`; keep `deployed()` as the scene's entry.
 *
 * Every caller imports from this file only, so the swap is this file alone.
 */
import type { GameState, RulesApi } from '../rules/types';

export type Stars = 1 | 2 | 3;

/**
 * Stars for a won battle (D-032): no house hit → 3, one → 2, else 1.
 * STUB (SWAP POINT): core's `starsFor` in src/rules/run.ts.
 */
export function starsFor(housesHit: number): Stars {
  if (housesHit <= 0) return 3;
  if (housesHit === 1) return 2;
  return 1;
}

/**
 * Auto-deploy (D-032): a battle still in its deploy phase is placed and begun, so it opens on
 * turn 1. A battle already past deploy (core's `newBattle` may skip the phase itself) is returned
 * as it is. Deterministic: the same state always gives the same start.
 *
 * STUB (SWAP POINT): the wrights stay where `newBattle` put them (the map's deploy tiles in
 * order), and the deploy is confirmed. Core's `autoDeploy(state)` places them sensibly.
 */
export function deployed(rules: Pick<RulesApi, 'applyAction'>, state: GameState): GameState {
  if (state.battle?.phase !== 'deploy') return state;
  try {
    return rules.applyAction(state, { type: 'confirmDeploy' }).state;
  } catch {
    // A rules build with no confirmDeploy: leave the state as it is (the deploy UI still works).
    return state;
  }
}

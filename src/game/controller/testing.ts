// Test helpers shared by the controller's tests (and usable by the battle lane's): a rules API
// wrapper that counts calls and freezes every state it sees, and a deep freeze.

import type { GameState, RulesApi } from '../../rules/types';

/** Freeze an object graph in place, so any later mutation throws (in strict mode). */
export function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

export interface CountingRules extends RulesApi {
  calls: Record<'applyAction' | 'previewAction' | 'forecastTurn' | 'legalActions', number>;
}

/**
 * Wrap a rules API: count calls, and freeze every state going in and coming out, so a controller
 * (or a rules API) that mutates a state it doesn't own fails loudly.
 */
export function countingRules(inner: RulesApi): CountingRules {
  const calls = { applyAction: 0, previewAction: 0, forecastTurn: 0, legalActions: 0 };
  const frozen = (s: GameState) => deepFreeze(s);
  return {
    calls,
    newRun: (o) => frozen(inner.newRun(o)),
    newBattle: (setup) => inner.newBattle(setup),
    applyAction(s, a) {
      calls.applyAction++;
      const r = inner.applyAction(frozen(s), a);
      frozen(r.state);
      return r;
    },
    previewAction(s, a) {
      calls.previewAction++;
      return inner.previewAction(frozen(s), a);
    },
    forecastTurn(s) {
      calls.forecastTurn++;
      return inner.forecastTurn(frozen(s));
    },
    legalActions(s) {
      calls.legalActions++;
      return inner.legalActions(frozen(s));
    },
  };
}

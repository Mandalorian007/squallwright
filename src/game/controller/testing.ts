// Test helpers shared by the controller's tests (and usable by the battle lane's): a rules API
// wrapper that counts calls and freezes every state it sees, and a deep freeze.

import { nextFloat, type RngState } from '../../rules/rng';
import type { Action, GameState, Preview, RulesApi } from '../../rules/types';
import { type BotOptions, chooseBotAction } from './bot';
import { createController } from './controller';
import type { RunSave } from './save';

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

export interface SoakReport {
  steps: number;
  outcome: 'won' | 'lost' | null;
  /** Previews checked against a fresh `previewAction`. */
  previewsChecked: number;
  /** Dispatches whose events and state were checked against their own preview. */
  truthsChecked: number;
  actions: Action[];
  final: GameState;
}

export interface SoakOptions {
  /** Chance per step to check a random preview and the dispatched action's preview. */
  sample?: number;
  /** Fail if the battle takes more dispatches than this. */
  maxSteps?: number;
  save?: RunSave | null;
  bot?: BotOptions;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Play one battle (or run) to its end with the bot, through a controller, checking as it goes:
 * every bot action is legal; on sampled steps a cached preview equals a fresh `previewAction`
 * (asked twice, so the second answer is served from the cache), the forecast equals a fresh
 * `forecastTurn`, and the dispatched action's events and state equal its preview. Throws with a
 * description on the first failure. `stop` ends the play early (e.g. at the end of a battle).
 */
export function soak(
  rules: RulesApi,
  initial: GameState,
  rng: RngState,
  opts: SoakOptions = {},
  stop: (s: GameState) => boolean = (s) => s.battle?.phase === 'won' || s.battle?.phase === 'lost',
): SoakReport {
  const ctl = createController(rules, { initial, save: opts.save ?? null });
  const sample = opts.sample ?? 0.2;
  const maxSteps = opts.maxSteps ?? 2000;
  let previewsChecked = 0;
  let truthsChecked = 0;
  let steps = 0;
  while (!stop(ctl.state)) {
    if (steps >= maxSteps) throw new Error(`soak: no end after ${maxSteps} dispatches`);
    const action = chooseBotAction(rules, ctl.state, rng, opts.bot);
    if (!action) break;
    if (!ctl.isLegal(action))
      throw new Error(`soak: bot chose an illegal ${JSON.stringify(action)}`);
    let expected: Preview | null = null;
    if (nextFloat(rng) < sample) {
      const legal = ctl.legal();
      const probe = legal[Math.floor(nextFloat(rng) * legal.length)] as Action;
      for (const a of [probe, action]) {
        const cached = ctl.preview(a);
        if (ctl.preview(a) !== cached) throw new Error('soak: preview not cached');
        if (!same(cached, rules.previewAction(ctl.state, a))) {
          throw new Error(`soak: stale preview for ${JSON.stringify(a)} at step ${steps}`);
        }
        previewsChecked++;
      }
      if (ctl.state.battle?.phase === 'player') {
        if (!same(ctl.forecast(), rules.forecastTurn(ctl.state))) {
          throw new Error(`soak: stale forecast at step ${steps}`);
        }
      }
      expected = ctl.preview(action);
    }
    const events = ctl.dispatch(action);
    steps++;
    if (expected) {
      if (!same(events, expected.events) || !same(ctl.state, expected.state)) {
        throw new Error(`soak: ${JSON.stringify(action)} differs from its preview (P0)`);
      }
      truthsChecked++;
    }
  }
  const b = ctl.state.battle;
  return {
    steps,
    outcome: b?.phase === 'won' ? 'won' : b?.phase === 'lost' ? 'lost' : null,
    previewsChecked,
    truthsChecked,
    actions: ctl.history.map((h) => h.action),
    final: ctl.state,
  };
}

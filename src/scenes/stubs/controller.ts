/**
 * STUB (Phase A): C10 (docs/architecture.md §5) until the controller lane lands. Same surface:
 * dispatch applies through the rules and records history; preview, forecast and legal are cached
 * and the cache is dropped on every dispatch. No save (the real one writes through the engine
 * save store). Delete once `src/game/controller.ts` is in.
 */

import type { Action, GameEvent, GameState, Preview, RulesApi, UnitId } from '../../rules/types';
import type { Controller } from '../battle-model';

export interface StubControllerOptions {
  initial: GameState;
}

export interface HistoryEntry {
  action: Action;
  events: GameEvent[];
}

export function createStubController(
  rules: RulesApi,
  opts: StubControllerOptions,
): Controller & { readonly history: readonly HistoryEntry[] } {
  let state = opts.initial;
  let legal: Action[] | null = null;
  let forecast: Preview | null = null;
  const previews = new Map<string, Preview>();
  const subs = new Set<(events: GameEvent[], state: GameState) => void>();
  const history: HistoryEntry[] = [];

  const drop = () => {
    legal = null;
    forecast = null;
    previews.clear();
  };

  return {
    get state() {
      return state;
    },
    history,
    dispatch(action) {
      const r = rules.applyAction(state, action);
      state = r.state;
      drop();
      history.push({ action, events: r.events });
      for (const fn of subs) fn(r.events, state);
      return r.events;
    },
    preview(action) {
      const k = `${state.battle?.seq ?? 0}|${JSON.stringify(action)}`;
      let p = previews.get(k);
      if (!p) {
        p = rules.previewAction(state, action);
        previews.set(k, p);
      }
      return p;
    },
    forecast() {
      forecast ??= rules.forecastTurn(state);
      return forecast;
    },
    legal() {
      legal ??= rules.legalActions(state);
      return legal;
    },
    canUndoMove(unit: UnitId) {
      return this.legal().some((a) => a.type === 'undoMove' && a.unit === unit);
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

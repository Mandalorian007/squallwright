// The battle and run controller (C10, docs/architecture.md §5). It holds the one true `GameState`,
// sends actions to the rules, keeps the history, caches previews, saves after every dispatch and
// tells subscribers. It has no DOM and draws nothing: the scene plays the events it returns.
//
// Undo is never a controller pop: `undoMove` and `rewind` are rule actions (R-13), dispatched,
// recorded and saved like any other.

import type { Action, GameEvent, GameState, Preview, RulesApi, UnitId } from '../../rules/types';
import { type RunSave, resume, writeSave } from './save';

/** One dispatched action and the events it produced. */
export interface HistoryEntry {
  action: Action;
  events: GameEvent[];
}

export type Listener = (events: GameEvent[], state: GameState) => void;

/** C10. The signatures of docs/architecture.md §5, plus the optional extras below them. */
export interface Controller {
  readonly state: GameState;
  /** Apply, record history, save; returns the events. Throws (state unchanged) if illegal. */
  dispatch(action: Action): GameEvent[];
  /** `previewAction` on the current state, cached until the next dispatch. */
  preview(action: Action): Preview;
  /** `forecastTurn` on the current state, cached until the next dispatch. */
  forecast(): Preview;
  /** `legalActions` on the current state, cached until the next dispatch. */
  legal(): Action[];
  /** True if `undoMove` for this unit is in `legal()`. */
  canUndoMove(unit: UnitId): boolean;
  /** Called after every dispatch with its events and the new state. Returns an unsubscribe. */
  subscribe(fn: Listener): () => void;

  // Extras beside the contract (optional to use; nothing in C10 depends on them).
  /** Every `(action, events)` since the controller was made (or since `reset`), oldest first. */
  readonly history: readonly HistoryEntry[];
  /** True if `action` is in `legal()` (compared as JSON). */
  isLegal(action: Action): boolean;
  /** Replace the state wholesale (a new run or battle). Clears history and caches, saves. */
  reset(state: GameState): void;
}

export interface ControllerOptions {
  /** Where to save after every dispatch. Null or absent: no saving (tests, situations). */
  save?: RunSave | null;
  /** The state to start from. Absent: resume from `save`, else an empty state. */
  initial?: GameState;
  /** Dev warnings (save problems). Defaults to `console.warn` in dev builds only. */
  warn?: (msg: string) => void;
}

/** A state with neither a run nor a battle: nothing to play until `reset`. */
export const EMPTY_STATE: GameState = { version: 1, run: null, battle: null };

export function createController(rules: RulesApi, opts: ControllerOptions = {}): Controller {
  const save = opts.save ?? null;
  let state: GameState =
    opts.initial ?? (save ? resume(save, { warn: opts.warn }) : null) ?? EMPTY_STATE;
  let history: HistoryEntry[] = [];
  const listeners = new Set<Listener>();

  // Caches. All of them belong to one state object: they are dropped on every dispatch and also
  // checked against the state they were made for, so they can never serve another state (seq
  // alone is not enough: undoMove keeps it and rewind takes it back).
  let cacheFor: GameState = state;
  let previews = new Map<string, Preview>();
  let forecastCache: Preview | null = null;
  let legalCache: Action[] | null = null;
  let legalKeys: Set<string> | null = null;

  const clear = () => {
    cacheFor = state;
    previews = new Map();
    forecastCache = null;
    legalCache = null;
    legalKeys = null;
  };
  const fresh = () => {
    if (cacheFor !== state) clear();
  };
  const keyOf = (state: GameState, action: Action) =>
    `${state.battle?.seq ?? -1}|${JSON.stringify(action)}`;

  const persist = () => {
    if (save && !writeSave(save, state)) {
      const msg = `squallwright save: write failed (${save.status.error ?? 'unknown'})`;
      if (opts.warn) opts.warn(msg);
      else if (import.meta.env.DEV) console.warn(msg);
    }
  };

  const legal = (): Action[] => {
    fresh();
    if (!legalCache) {
      legalCache = rules.legalActions(state);
      legalKeys = new Set(legalCache.map((a) => JSON.stringify(a)));
    }
    return legalCache;
  };

  const isLegal = (action: Action): boolean => {
    legal();
    return legalKeys?.has(JSON.stringify(action)) ?? false;
  };

  const notify = (events: GameEvent[]) => {
    let first: unknown = null;
    for (const fn of [...listeners]) {
      try {
        fn(events, state);
      } catch (e) {
        first ??= e;
      }
    }
    if (first !== null) throw first;
  };

  return {
    get state() {
      return state;
    },
    get history() {
      return history;
    },
    dispatch(action) {
      const { state: next, events } = rules.applyAction(state, action);
      state = next;
      history.push({ action: structuredClone(action), events });
      clear();
      persist();
      notify(events);
      return events;
    },
    preview(action) {
      fresh();
      const key = keyOf(state, action);
      let p = previews.get(key);
      if (!p) {
        p = rules.previewAction(state, action);
        previews.set(key, p);
      }
      return p;
    },
    forecast() {
      fresh();
      forecastCache ??= rules.forecastTurn(state);
      return forecastCache;
    },
    legal,
    isLegal,
    canUndoMove(unit) {
      return legal().some((a) => a.type === 'undoMove' && a.unit === unit);
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    reset(next) {
      state = next;
      history = [];
      clear();
      persist();
    },
  };
}

import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it, vi } from 'vitest';
import type { Action, GameState } from '../../rules/types';
import { createController, EMPTY_STATE } from './controller';
import { createRunSave, resume } from './save';
import { realRules, seededBattle } from './test/fixtures';
import { countingRules } from './testing';

const setup = (seed = 'c1') => {
  const rules = countingRules(realRules());
  const initial = seededBattle(rules, seed);
  return { rules, initial, ctl: createController(rules, { initial }) };
};

/** Deploy and start turn 1. */
const start = (ctl: ReturnType<typeof setup>['ctl']) => ctl.dispatch({ type: 'confirmDeploy' });
const firstOf = (xs: Action[], type: Action['type'], unit?: string) =>
  xs.find((a) => a.type === type && (!unit || ('unit' in a && a.unit === unit))) as Action;

describe('createController', () => {
  it('starts from the initial state, else the save, else empty', () => {
    const { ctl, initial } = setup();
    expect(ctl.state).toBe(initial);
    expect(ctl.history).toEqual([]);
    expect(createController(realRules()).state).toEqual(EMPTY_STATE);
    expect(createController(realRules(), { save: null }).state).toEqual(EMPTY_STATE);
  });

  it('dispatch applies, records history, returns the events and tells subscribers', () => {
    const { ctl, initial } = setup();
    const seen: [number, GameState][] = [];
    const off = ctl.subscribe((events, state) => seen.push([events.length, state]));
    const events = start(ctl);
    expect(events.some((e) => e.type === 'battleStart')).toBe(true);
    expect(ctl.state).not.toBe(initial);
    expect(ctl.state.battle?.phase).toBe('player');
    expect(initial.battle?.phase).toBe('deploy'); // never mutated (it is frozen, too)
    expect(ctl.history).toEqual([{ action: { type: 'confirmDeploy' }, events }]);
    expect(seen).toEqual([[events.length, ctl.state]]);
    off();
    ctl.dispatch({ type: 'endTurn' });
    expect(seen).toHaveLength(1);
    expect(ctl.history).toHaveLength(2);
  });

  it('an illegal action throws and leaves state, history and subscribers alone', () => {
    const { ctl } = setup();
    const fn = vi.fn();
    ctl.subscribe(fn);
    const before = ctl.state;
    expect(() => ctl.dispatch({ type: 'endTurn' })).toThrow(RangeError);
    expect(ctl.state).toBe(before);
    expect(ctl.history).toEqual([]);
    expect(fn).not.toHaveBeenCalled();
  });

  it('every subscriber hears a dispatch even if one throws; the first error is rethrown', () => {
    const { ctl } = setup();
    const after = vi.fn();
    ctl.subscribe(() => {
      throw new Error('view broke');
    });
    ctl.subscribe(after);
    expect(() => start(ctl)).toThrow('view broke');
    expect(after).toHaveBeenCalledOnce();
    expect(ctl.state.battle?.phase).toBe('player'); // the dispatch itself stands
  });

  it('caches legal, preview and forecast until the next dispatch', () => {
    const { ctl, rules } = setup();
    start(ctl);
    const n = { ...rules.calls };
    const legal = ctl.legal();
    expect(ctl.legal()).toBe(legal);
    const move = firstOf(legal, 'move', 'wren');
    const p = ctl.preview(move);
    expect(ctl.preview(structuredClone(move))).toBe(p); // keyed by value, not identity
    const f = ctl.forecast();
    expect(ctl.forecast()).toBe(f);
    expect(ctl.canUndoMove('wren')).toBe(false);
    expect(ctl.isLegal(move)).toBe(true);
    expect(rules.calls.legalActions - n.legalActions).toBe(1);
    expect(rules.calls.previewAction - n.previewAction).toBe(1);
    expect(rules.calls.forecastTurn - n.forecastTurn).toBe(1);

    ctl.dispatch(move);
    expect(ctl.legal()).not.toBe(legal);
    expect(ctl.forecast()).not.toBe(f);
    expect(ctl.canUndoMove('wren')).toBe(true);
    expect(ctl.isLegal(move)).toBe(false);
  });

  it('never serves a preview, forecast or legal list made for another state (rewind, undoMove)', () => {
    // The cache belongs to one state object, not to its seq: rewind and undoMove return to an
    // earlier position, and every answer after them must be the rules' answer for the new state.
    const { ctl, rules } = setup('stale');
    start(ctl);
    const end: Action = { type: 'endTurn' };
    const before = ctl.preview(end);
    const forecastBefore = ctl.forecast();
    const move = firstOf(ctl.legal(), 'move', 'wren');
    ctl.dispatch(move);
    const moved = ctl.preview(end);
    expect(moved).not.toBe(before);
    expect(moved).toEqual(rules.previewAction(ctl.state, end));
    ctl.dispatch({ type: 'rewind' });
    const after = ctl.preview(end);
    expect(after).not.toBe(before);
    expect(after).not.toBe(moved);
    expect(after).toEqual(rules.previewAction(ctl.state, end));
    expect(ctl.forecast()).not.toBe(forecastBefore);
    expect(ctl.forecast()).toEqual(rules.forecastTurn(ctl.state));
    expect(ctl.canUndoMove('wren')).toBe(false);

    // undoMove: the state is new; the cache must follow the state.
    const m2 = firstOf(ctl.legal(), 'move', 'osric');
    ctl.dispatch(m2);
    const legalMoved = ctl.legal();
    const previewMoved = ctl.preview(end);
    ctl.dispatch({ type: 'undoMove', unit: 'osric' });
    expect(ctl.legal()).not.toBe(legalMoved);
    expect(ctl.legal()).toEqual(rules.legalActions(ctl.state));
    expect(ctl.preview(end)).not.toBe(previewMoved);
    expect(ctl.preview(end)).toEqual(rules.previewAction(ctl.state, end));
  });

  it('reset replaces the state, clears history and saves', () => {
    const save = createRunSave({ storage: new MemoryStorage(), debounceMs: 0, autoFlush: false });
    const rules = realRules();
    const ctl = createController(rules, { save, initial: seededBattle(rules, 'a') });
    ctl.dispatch({ type: 'confirmDeploy' });
    const other = seededBattle(rules, 'b');
    ctl.reset(other);
    expect(ctl.state).toBe(other);
    expect(ctl.history).toEqual([]);
    expect(resume(save)).toEqual(other);
  });
});

describe('saving through the controller (C8)', () => {
  const open = (storage: MemoryStorage) =>
    createRunSave({ storage, debounceMs: 0, autoFlush: false });

  it('writes { version: 1, state } after every dispatch and resumes exactly', () => {
    const storage = new MemoryStorage();
    const save = open(storage);
    const rules = realRules();
    const ctl = createController(rules, { save, initial: seededBattle(rules, 's') });
    ctl.dispatch({ type: 'confirmDeploy' });
    const move = firstOf(ctl.legal(), 'move', 'hesper');
    ctl.dispatch(move);
    save.flush();
    const raw = JSON.parse(storage.getItem('thunderclap:squallwright:run') ?? 'null');
    expect(raw.d).toEqual({ version: 1, state: ctl.state });

    // A reload: a new store on the same storage, a controller with no initial state.
    const again = createController(rules, { save: open(storage) });
    expect(again.state).toEqual(ctl.state);
    expect(again.legal()).toEqual(ctl.legal());
    expect(again.canUndoMove('hesper')).toBe(true); // mid-turn, undo still there
    // Both play on identically.
    expect(again.dispatch({ type: 'endTurn' })).toEqual(ctl.dispatch({ type: 'endTurn' }));
    expect(again.state).toEqual(ctl.state);
  });

  it('a failing write warns and never throws', () => {
    const storage = new MemoryStorage();
    const save = open(storage);
    const warn = vi.fn();
    const rules = realRules();
    const ctl = createController(rules, { save, initial: seededBattle(rules, 'w'), warn });
    vi.spyOn(save, 'set').mockReturnValue(false);
    expect(() => ctl.dispatch({ type: 'confirmDeploy' })).not.toThrow();
    expect(warn).toHaveBeenCalledOnce();
  });
});

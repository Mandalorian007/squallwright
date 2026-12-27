/**
 * guide17 (casual panel 16, problem #1: "the guide text sometimes tells you to do the wrong
 * thing"): every prompt that points at a hero or a tile must point at a move that helps.
 *
 * A move "helps" when its own preview hits no house and does something for the shore: it hurts,
 * kills, freezes or shoves a Drowned, or blocks a rise (`touchesFoe`), or it takes a house off
 * the Drowned's list for this turn (the end-turn forecast hits fewer houses after it).
 *
 * Pure: it reads the rules' legal list and previews only (the same code the board's chips run).
 */
import type { Action, GameEvent, GameState, RulesApi, UnitId } from '../rules/types';
import { touchesFoe } from './battle-model';

/** Events that can change what the Drowned's turn hits. */
const SHIFTS = new Set<string>(['push', 'pushEdge', 'fall', 'move', 'tile']);

type Rules = Pick<RulesApi, 'legalActions' | 'previewAction' | 'forecastTurn'>;

/** Houses this preview's own events hit (our own action, before the Drowned's turn). */
export const ownHouseHits = (events: readonly GameEvent[]): number =>
  events.reduce((n, e) => n + (e.type === 'houseHit' ? 1 : 0), 0);

/** Houses the Drowned's turn would hit from `state`. */
function forecastHits(rules: Rules, state: GameState): number {
  return ownHouseHits(rules.forecastTurn(state).events);
}

/**
 * Is this ability preview a good one (the contract): no house hit by our own action, and at
 * least one Drowned touched or one house saved from the coming turn. `baseHits` is the end-turn
 * forecast's house hits before the action; leave it out to skip the "saves a house" check.
 */
export function goodPreview(
  rules: Rules,
  before: GameState,
  p: { state: GameState; events: readonly GameEvent[] },
  baseHits?: number,
): boolean {
  if (ownHouseHits(p.events) > 0) return false;
  if (touchesFoe(before, p.events)) return true;
  if (baseHits === undefined || baseHits === 0 || p.state.battle?.phase !== 'player') return false;
  // Only a hit that moves something or changes a tile can change the Drowned's turn (a zap on
  // empty grass can't): the forecast runs only for those, so this stays cheap per hero.
  if (!p.events.some((e) => SHIFTS.has(e.type))) return false;
  return forecastHits(rules, p.state) < baseHits;
}

/** One good line for a hero: an ability, after an optional move. */
export interface GoodLine {
  move: Action | null;
  act: Action;
}

/**
 * The good lines open to `unit` now: its abilities from where it stands, then after each legal
 * move. Stops at the first `limit` found (1 is enough to know a hero is worth naming).
 */
export function goodLines(rules: Rules, state: GameState, unit: UnitId, limit = 1): GoodLine[] {
  const b = state.battle;
  if (b?.phase !== 'player') return [];
  const out: GoodLine[] = [];
  const legal = rules.legalActions(state);
  let base: number | undefined;
  const baseHits = () => {
    base ??= forecastHits(rules, state);
    return base;
  };
  const tryFrom = (s: GameState, acts: readonly Action[], move: Action | null) => {
    for (const a of acts) {
      if (a.type !== 'ability' || a.unit !== unit) continue;
      const p = rules.previewAction(s, a);
      if (goodPreview(rules, s, p, baseHits())) {
        out.push({ move, act: a });
        if (out.length >= limit) return true;
      }
    }
    return false;
  };
  if (tryFrom(state, legal, null)) return out;
  for (const m of legal) {
    if (m.type !== 'move' || m.unit !== unit) continue;
    const after = rules.previewAction(state, m).state;
    if (tryFrom(after, rules.legalActions(after), m)) return out;
  }
  return out;
}

/** Can `unit` do some good this turn (from here or after a move)? */
export const canHelp = (rules: Rules, state: GameState, unit: UnitId): boolean =>
  goodLines(rules, state, unit, 1).length > 0;

/** Can `unit` do some good from where it stands, without moving? */
export function helpsFromHere(rules: Rules, state: GameState, unit: UnitId): boolean {
  const legal = rules.legalActions(state);
  let base: number | undefined;
  for (const a of legal) {
    if (a.type !== 'ability' || a.unit !== unit) continue;
    base ??= forecastHits(rules, state);
    if (goodPreview(rules, state, rules.previewAction(state, a), base)) return true;
  }
  return false;
}

/**
 * fix23a (panel23 bug 1: "Osric has no target there" beside a "Kills, hits house" tag): does
 * some ability of `unit` from here touch a Drowned, even though each one also hits a house?
 * `helpsFromHere` rejects such a line, but the board still tags it, so the banner must not say
 * there is no target.
 */
export function reachesFoeAtACost(rules: Rules, state: GameState, unit: UnitId): boolean {
  for (const a of rules.legalActions(state)) {
    if (a.type !== 'ability' || a.unit !== unit) continue;
    const p = rules.previewAction(state, a);
    if (ownHouseHits(p.events) > 0 && touchesFoe(state, p.events)) return true;
  }
  return false;
}

/**
 * A per-state cache of `canHelp`, for the scene: the tutorial and the help line ask about the
 * same heroes many times between two dispatches.
 */
export function helpCache(rules: Rules): (state: GameState, unit: UnitId) => boolean {
  let last: GameState | null = null;
  const memo = new Map<UnitId, boolean>();
  return (state, unit) => {
    if (state !== last) {
      last = state;
      memo.clear();
    }
    let v = memo.get(unit);
    if (v === undefined) {
      v = canHelp(rules, state, unit);
      memo.set(unit, v);
    }
    return v;
  };
}

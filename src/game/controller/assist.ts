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
import type { Action, GameState, Preview, RulesApi, UnitId } from '../../rules/types';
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

// ---- The Hint's plan (refine2, hint2: critic-casual #1) -----------------------------------------

/**
 * What the Hint shows. It never goes quiet while a house is about to be hit: either a concrete
 * first step (`step`), or the reason there is none (`helpless`: nothing stops that hit this
 * turn), or the all-clear (`safe`: nothing is threatened, End turn).
 */
export interface HintPlan {
  kind: 'step' | 'safe' | 'helpless';
  /** The move or ability to show. null for `safe` and `helpless` (End turn). */
  action: Action | null;
  /** After a suggested move: the ability it sets up for the same wright, or null. */
  follow: Action | null;
  /** Hearts the coming Drowned turn costs if the turn ended now (houses hit). */
  risk: number;
  /** Hearts it costs after the step (and its follow-up). */
  after: number;
  /** Drowned the step (and its follow-up) kills. */
  kills: number;
}

/** Houses the coming Drowned turn hits if the turn ended in `state` (0 once the battle is over). */
export function housesAtRisk(rules: RulesApi, state: GameState): number {
  if (state.battle?.phase !== 'player') return 0;
  return rules.forecastTurn(state).summary.housesHit;
}

const isStep = (a: Action | null): a is Action => a?.type === 'move' || a?.type === 'ability';

/** The rescue search's time box: enough for every move and follow-up on a phone, most turns. */
export const RESCUE_BUDGET_MS = 35;

const clock = (): number =>
  typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

interface Line {
  action: Action;
  follow: Action | null;
  after: number;
  kills: number;
  score: number;
}

/**
 * The line that leaves the fewest houses hit: every ability from where the wrights stand, then
 * every move of every wright that can still move, each with that wright's best ability after it.
 * Ties go to more kills. Stops looking after `budget` ms (the best line so far stands).
 */
function rescue(rules: RulesApi, state: GameState, budget = RESCUE_BUDGET_MS): Line | null {
  const b = state.battle;
  if (!b || b.phase !== 'player') return null;
  const t0 = clock();
  const legal = rules.legalActions(state);
  let best: Line | null = null;
  const better = (l: Line) =>
    !best ||
    l.after < best.after ||
    (l.after === best.after && l.kills > best.kills) ||
    (l.after === best.after && l.kills === best.kills && l.score > best.score);
  const lineOf = (action: Action, follow: Action | null, end: Preview, kills: number): Line => ({
    action,
    follow,
    after: housesAtRisk(rules, end.state) + end.summary.housesHit,
    kills,
    score: -end.summary.wrightDamage - 10 * end.summary.wrightsDown,
  });
  for (const a of legal) {
    if (a.type !== 'ability') continue;
    const p = rules.previewAction(state, a);
    const l = lineOf(a, null, p, p.summary.kills);
    if (better(l)) best = l;
  }
  for (const u of b.units) {
    if (u.side !== 'wright' || u.moved || u.frozen) continue;
    for (const m of legal) {
      if (m.type !== 'move' || m.unit !== u.id) continue;
      if (clock() - t0 > budget) return best;
      const pm = rules.previewAction(state, m);
      const lm = lineOf(m, null, pm, 0);
      if (better(lm)) best = lm;
      for (const a of rules.legalActions(pm.state)) {
        if (a.type !== 'ability' || a.unit !== u.id) continue;
        const pa = rules.previewAction(pm.state, a);
        const l = lineOf(m, a, pa, pa.summary.kills);
        // A move with a follow-up must beat the same move alone (or the follow-up adds nothing).
        if (better(l)) best = l;
      }
    }
  }
  return best;
}

/** The follow-up ability a suggested move sets up: the best that wright can do from there. */
function followUp(
  rules: RulesApi,
  state: GameState,
  move: Action,
): { p: Preview; a: Action } | null {
  if (move.type !== 'move') return null;
  const pm = rules.previewAction(state, move);
  const risk = housesAtRisk(rules, pm.state);
  let best: { p: Preview; a: Action; key: number } | null = null;
  for (const a of rules.legalActions(pm.state)) {
    if (a.type !== 'ability' || a.unit !== move.unit) continue;
    const p = rules.previewAction(pm.state, a);
    const after = housesAtRisk(rules, p.state) + p.summary.housesHit;
    const key = (risk - after) * 100 + p.summary.kills * 10 - p.summary.wrightDamage;
    if (key > 0 && (!best || key > best.key)) best = { p, a, key };
  }
  return best ? { p: best.p, a: best.a } : null;
}

/**
 * The Hint's plan for `state` (null outside the player phase): the strong bot's suggestion,
 * checked against the houses. When a house is threatened and the suggestion does not lower the
 * hits (or there is none), every line is searched for one that does; if none does, the plan
 * says so (`helpless`) instead of going quiet.
 */
export function hintPlan(rules: RulesApi, state: GameState): HintPlan | null {
  if (state.battle?.phase !== 'player') return null;
  const risk = housesAtRisk(rules, state);
  const pick = suggest(rules, state);
  let line: Line | null = null;
  if (isStep(pick)) {
    const p = rules.previewAction(state, pick);
    const f = pick.type === 'move' ? followUp(rules, state, pick) : null;
    const end = f?.p ?? p;
    line = {
      action: pick,
      follow: f?.a ?? null,
      after: housesAtRisk(rules, end.state) + p.summary.housesHit + (f ? f.p.summary.housesHit : 0),
      kills: p.summary.kills + (f ? f.p.summary.kills : 0),
      score: 0,
    };
  }
  if (risk > 0 && (!line || line.after >= risk)) {
    const r = rescue(rules, state);
    if (r && r.after < risk && (!line || r.after < line.after)) line = r;
  }
  if (line && (risk === 0 || line.after < risk || line.kills > 0)) {
    return {
      kind: 'step',
      action: line.action,
      follow: line.follow,
      risk,
      after: line.after,
      kills: line.kills,
    };
  }
  // Nothing helps: say why rather than go quiet.
  return {
    kind: risk > 0 ? 'helpless' : 'safe',
    action: null,
    follow: null,
    risk,
    after: risk,
    kills: 0,
  };
}

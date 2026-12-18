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

/** What a hint step costs a wright: the health it loses, from the step or the turn after. */
export interface HintCost {
  /** The wright's id (wren, osric, hesper). */
  unit: string;
  /** Health it loses because of this step that it would not lose if the turn ended now. */
  damage: number;
}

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
  /**
   * refine3 #4: the health each wright pays for the step (and its follow-up), counting the
   * step's own hits and what it adds to the coming Drowned turn, against ending the turn now.
   * Only wrights that pay are listed; empty when the step is free. Set on `step` plans.
   */
  cost?: HintCost[];
}

/** Houses the coming Drowned turn hits if the turn ended in `state` (0 once the battle is over). */
export function housesAtRisk(rules: RulesApi, state: GameState): number {
  if (state.battle?.phase !== 'player') return 0;
  return rules.forecastTurn(state).summary.housesHit;
}

/**
 * How much one point of wright health weighs against one house hit when the Hint ranks its
 * steps (refine3 #4: "about as much"). A wright knocked out costs WRIGHT_DOWN on top.
 */
export const HURT_WEIGHT = 1;
export const WRIGHT_DOWN = 2;
/**
 * What a step's progress is worth in the same units, so a hint still pays a little health for a
 * real gain: a Drowned sunk about a house, each point of damage dealt a little under half.
 */
export const KILL_WORTH = 1;
export const HIT_WORTH = 0.4;

const isStep = (a: Action | null): a is Action => a?.type === 'move' || a?.type === 'ability';

/** The rescue search's time box: enough for every move and follow-up on a phone, most turns. */
export const RESCUE_BUDGET_MS = 35;

const clock = (): number =>
  typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

type Hurt = Map<string, number>;

/** Health each wright loses in `events` (damage events on wrights only). */
function hurtIn(
  events: Preview['events'],
  wrights: ReadonlySet<string>,
  into: Hurt = new Map(),
): Hurt {
  for (const e of events) {
    if (e.type !== 'damage' || !wrights.has(e.unit)) continue;
    into.set(e.unit, (into.get(e.unit) ?? 0) + (e.hpBefore - e.hpAfter));
  }
  return into;
}

/** The houses hit and wright health lost if the turn ended in `state` (none once it is over). */
function forecastOf(
  rules: RulesApi,
  state: GameState,
  wrights: ReadonlySet<string>,
): { houses: number; hurt: Hurt } {
  if (state.battle?.phase !== 'player') return { houses: 0, hurt: new Map() };
  const f = rules.forecastTurn(state);
  return { houses: f.summary.housesHit, hurt: hurtIn(f.events, wrights) };
}

/** Where the Hint starts from: the wrights, and the coming turn if it ended now. */
interface Base {
  wrights: ReadonlySet<string>;
  drowned: ReadonlySet<string>;
  /** HP of each wright now (a cost can't exceed it). */
  hp: ReadonlyMap<string, number>;
  houses: number;
  hurt: Hurt;
}

function baseOf(rules: RulesApi, state: GameState): Base {
  const units = state.battle?.units ?? [];
  const ws = units.filter((u) => u.side === 'wright');
  const wrights = new Set(ws.map((u) => u.id));
  const f = forecastOf(rules, state, wrights);
  const drowned = new Set(units.filter((u) => u.side === 'drowned').map((u) => u.id));
  return {
    wrights,
    drowned,
    hp: new Map(ws.map((u) => [u.id, u.hp])),
    houses: f.houses,
    hurt: f.hurt,
  };
}

interface Line {
  action: Action;
  follow: Action | null;
  /** Houses hit by the step itself plus the coming turn after it. */
  after: number;
  kills: number;
  /** Health the steps take from the Drowned (bosses included). */
  hits: number;
  cost: HintCost[];
  /** after + the weighted cost: lower is better. */
  load: number;
}

/**
 * Judge a line: `steps` are the previews of the step and its follow-up, in order (the last one's
 * state is where the turn would end). The cost is per wright: what the steps and the coming
 * turn take from it, less what the coming turn takes if the turn ended now.
 */
function judge(
  rules: RulesApi,
  base: Base,
  action: Action,
  follow: Action | null,
  steps: Preview[],
): Line {
  const last = steps[steps.length - 1] as Preview;
  const f = forecastOf(rules, last.state, base.wrights);
  const paid: Hurt = new Map();
  let houses = f.houses;
  let kills = 0;
  let hits = 0;
  for (const p of steps) {
    hurtIn(p.events, base.wrights, paid);
    for (const e of p.events) {
      if (e.type === 'damage' && base.drowned.has(e.unit)) hits += e.hpBefore - e.hpAfter;
    }
    houses += p.summary.housesHit;
    kills += p.summary.kills;
  }
  for (const [id, n] of f.hurt) paid.set(id, (paid.get(id) ?? 0) + n);
  const cost: HintCost[] = [];
  let load = houses;
  for (const id of base.wrights) {
    const hp = base.hp.get(id) ?? 0;
    const was = Math.min(hp, base.hurt.get(id) ?? 0);
    const now = Math.min(hp, paid.get(id) ?? 0);
    const damage = now - was;
    if (damage <= 0) continue;
    cost.push({ unit: id, damage });
    load += HURT_WEIGHT * damage + (now >= hp && was < hp ? WRIGHT_DOWN : 0);
  }
  return { action, follow, after: houses, kills, hits, cost, load };
}

/** A line's net cost: its load less what its kills and hits are worth. Lower is better. */
const net = (l: Line) => l.load - KILL_WORTH * l.kills - HIT_WORTH * l.hits;

/**
 * Is line `a` better than `b`: a lower net cost, then less load, then more kills, then more
 * damage to the Drowned, then fewer houses, then less hurt.
 */
function better(a: Line, b: Line | null): boolean {
  if (!b) return true;
  const na = net(a);
  const nb = net(b);
  if (Math.abs(na - nb) > 1e-9) return na < nb;
  if (a.load !== b.load) return a.load < b.load;
  if (a.kills !== b.kills) return a.kills > b.kills;
  if (a.hits !== b.hits) return a.hits > b.hits;
  if (a.after !== b.after) return a.after < b.after;
  return paidOf(a) < paidOf(b);
}

const paidOf = (l: Line) => l.cost.reduce((n, c) => n + c.damage, 0);

/**
 * The line that leaves the least load (houses hit plus wright health lost, weighed about the
 * same): every ability from where the wrights stand, then every move of every wright that can
 * still move, each with each of that wright's abilities after it. Ties go to more kills. Stops
 * looking after `budget` ms (the best line so far stands).
 */
function rescue(
  rules: RulesApi,
  state: GameState,
  base: Base,
  budget = RESCUE_BUDGET_MS,
): Line | null {
  const b = state.battle;
  if (!b || b.phase !== 'player') return null;
  const t0 = clock();
  const legal = rules.legalActions(state);
  let best: Line | null = null;
  for (const a of legal) {
    if (a.type !== 'ability') continue;
    const l = judge(rules, base, a, null, [rules.previewAction(state, a)]);
    if (better(l, best)) best = l;
  }
  for (const u of b.units) {
    if (u.side !== 'wright' || u.moved || u.frozen) continue;
    for (const m of legal) {
      if (m.type !== 'move' || m.unit !== u.id) continue;
      if (clock() - t0 > budget) return best;
      const pm = rules.previewAction(state, m);
      const lm = judge(rules, base, m, null, [pm]);
      if (better(lm, best)) best = lm;
      for (const a of rules.legalActions(pm.state)) {
        if (a.type !== 'ability' || a.unit !== u.id) continue;
        const l = judge(rules, base, m, a, [pm, rules.previewAction(pm.state, a)]);
        if (better(l, best)) best = l;
      }
    }
  }
  return best;
}

/** The follow-up ability a suggested move sets up: the best that wright can do from there. */
function followUp(rules: RulesApi, state: GameState, base: Base, move: Action): Line | null {
  if (move.type !== 'move') return null;
  const pm = rules.previewAction(state, move);
  const alone = judge(rules, base, move, null, [pm]);
  let best: Line | null = null;
  for (const a of rules.legalActions(pm.state)) {
    if (a.type !== 'ability' || a.unit !== move.unit) continue;
    const l = judge(rules, base, move, a, [pm, rules.previewAction(pm.state, a)]);
    // The follow-up must add something: less load, or a kill or a hit at no extra load.
    if (
      l.load > alone.load ||
      (l.load === alone.load && l.kills + l.hits <= alone.kills + alone.hits)
    )
      continue;
    if (better(l, best)) best = l;
  }
  return best ?? alone;
}

/**
 * The Hint's plan for `state` (null outside the player phase): the strong bot's suggestion,
 * checked against the houses and the wrights' health (refine3 #4: a hint never hurts a wright
 * silently). When a house is threatened and the suggestion does not lower the hits, or the
 * suggestion costs a wright health, every line is searched for one that leaves less load
 * (houses hit plus wright health, weighed about the same). If nothing helps, the plan says so
 * (`helpless`) instead of going quiet. Whatever health the chosen step still costs is in `cost`.
 */
export function hintPlan(rules: RulesApi, state: GameState): HintPlan | null {
  if (state.battle?.phase !== 'player') return null;
  const base = baseOf(rules, state);
  const risk = base.houses;
  const pick = suggest(rules, state);
  let line: Line | null = null;
  if (isStep(pick)) {
    line =
      pick.type === 'move'
        ? followUp(rules, state, base, pick)
        : judge(rules, base, pick, null, [rules.previewAction(state, pick)]);
  }
  // A step does something: saves a house, sinks a Drowned or hurts one.
  const useful = (l: Line) => l.after < risk || l.kills > 0 || l.hits > 0;
  const saves = !!line && line.after < risk;
  const paid = !!line && line.cost.length > 0;
  if ((risk > 0 && !saves) || paid) {
    const r = rescue(rules, state, base);
    if (r && useful(r)) {
      // Saving a house the pick does not save always wins (refine2). A pick that costs health
      // gives way to a line that is better on the whole and saves at least as many houses.
      if (r.after < (line?.after ?? risk)) line = r;
      else if (paid && line && r.after <= line.after && better(r, line)) line = r;
    }
  }
  // A step that only hurts a wright is no hint at all.
  if (line && line.cost.length > 0 && !useful(line)) line = null;
  // A step shows when nothing is threatened, or when it saves, sinks or at least hurts a Drowned
  // (a boss fight keeps going while a hit can't be stopped).
  if (line && (risk === 0 || useful(line))) {
    return {
      kind: 'step',
      action: line.action,
      follow: line.follow,
      risk,
      after: line.after,
      kills: line.kills,
      cost: line.cost,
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

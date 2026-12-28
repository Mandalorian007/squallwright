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
import { type BonusShift, bonusLive, bonusRank, bonusShift } from '../../rules/bonus';
import { bonusChip } from '../../rules/goals';
import { createRng } from '../../rules/rng';
import type { Action, BattleState, GameState, Preview, RulesApi, UnitId } from '../../rules/types';
import * as bot from './bot';
import { isBossUnit } from './bot';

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

// ---- The Hint's plan (refine2 hint2, refine3 #4, refine4 hint4) --------------------------------

/** What a hint step costs a wright: the health it loses, from the step or the turn after. */
export interface HintCost {
  /** The wright's id (wren, osric, hesper). */
  unit: string;
  /** Health it loses because of this step that it would not lose if the turn ended now. */
  damage: number;
  /**
   * skip12 (critic11 P1): all of it lands in the coming Drowned turn, not from the step itself
   * (kit17: Rime no longer targets a boss but the Anchor, whose chain stays frozen).
   */
  next?: boolean;
  /** With `next`: the def of the Drowned whose attack takes it (anchor, beetle), if one does. */
  by?: string;
}

/**
 * refine4 #4: a boss's own rule, the one its intro card teaches, that a step plays.
 *  - `dredger`: a Bolt into the water reaches the conductive Dredger ("Bolt the water it dug");
 *  - `choir`: a Bolt through the pool zaps singers ("Bolt the pool to zap them all");
 *  - `maelstrom`: a Drowned pushed into the Maelstrom or its ring is eaten ("Push the Drowned in");
 *  - `anchor`: the Anchor's chain catches a Drowned put in its way ("Put a Drowned in the way").
 */
export type BossRule = 'dredger' | 'choir' | 'maelstrom' | 'anchor';

/**
 * refine4 #5: what the plan does, counted the way the board counts it, so the Hint's words never
 * claim what the chips don't show. Kills, hits, houses hit and the win are read from the step's
 * own preview events exactly as the ability card's chips are (`outcomeChips`, src/ui/outcome.ts);
 * `saved` is the board's "Saves house" badge (a house every coming attack is taken off, as
 * src/render/hit-diff.ts counts it).
 */
export interface HintGain {
  /** The plan wins the battle. */
  win: boolean;
  /** Houses every coming attack is taken off (one "Saves house" badge each). */
  saved: number;
  /** Houses the steps themselves hit. */
  housesHit: number;
  /** Drowned the steps sink (the skull chip). */
  kills: number;
  /**
   * fix30a: Drowned the coming Drowned turn sinks because of the plan (frozen in water, knocked
   * into a hazard), beyond the steps' own. No chip shows them, so the words say "Sets up a kill",
   * never "Kills one". Optional: absent reads as none.
   */
  setsUp?: number;
  /** Damage the steps deal to Drowned that live (the sword chip). */
  hits: number;
  /** Health the plan spares a wright in the coming Drowned turn (a shield, a step aside). */
  shields: HintCost[];
  /** The boss rule the plan plays, or null. */
  rule: BossRule | null;
  /**
   * fix26a (panel23d bugs 1, 6): what the plan does to the bonus goal, `bonusShift` over the
   * whole line: the same source as the preview's "Earns ★" / "Loses ★" tag. Optional: absent
   * reads as no change.
   */
  bonus?: BonusShift | null;
  /** How many the rule touches: singers zapped, Drowned eaten or caught. */
  ruleCount: number;
  /**
   * hint34 (panel23i-a #1: "Saves a house." under a chip reading "⚠ Osric −1"): the health each
   * hero loses to the steps themselves, gross, counted as the board's chip counts it (each
   * `damage` event's amount; a hero downed with no damage event, its whole health). `cost` is
   * net of the coming Drowned turn, so a hit that takes the place of one the hero would have
   * taken anyway nets to 0 there; the words must still name it, because the chip does.
   * Optional: absent reads as none.
   */
  hurt?: HintCost[];
  /**
   * words36 (panel23k-a nit: "Bolt the dredger. Kills one." when the beetle died): the def of the
   * one Drowned the steps kill, when it is not the unit the ability was aimed at. Optional.
   */
  killedOther?: string | null;
}

/**
 * What the Hint shows. It never goes quiet while a house is about to be hit: either a concrete
 * first step (`step`), or the reason there is none (`helpless`: nothing stops that hit this
 * turn), or the all-clear (`safe`: nothing is threatened, End turn). refine4 #1: it says End turn
 * only when no hero who can still act has a step that helps (useful damage included).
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
  /** Drowned the step (and its follow-up) kills, now or in the coming turn. */
  kills: number;
  /**
   * refine3 #4: the health each wright pays for the step (and its follow-up), counting the
   * step's own hits and what it adds to the coming Drowned turn, against ending the turn now.
   * Only wrights that pay are listed; empty when the step is free. Set on `step` plans.
   */
  cost?: HintCost[];
  /** refine4 #5: what the plan does, as the board's chips count it. Set on `step` plans. */
  gain?: HintGain;
  /**
   * refine4 #2: on a move with a follow-up, what the follow-up alone does once the move is taken
   * (houses hit after, kills, hits). Step 2 is kept while it still does at least this much.
   */
  expect?: { after: number; kills: number; hits: number } | null;
  /** refine4 #2: 2 when this step is the second half of the plan the last hint made. */
  part?: 1 | 2;
  /** A free step closer to the Drowned, when nothing can be hit this turn and nothing threatens. */
  approach?: boolean;
  /**
   * critic5 #10: on `safe` and `helpless`, the heroes who could still act but have nothing that
   * helps, so the Hint can name them rather than leave "End turn" looking like a mistake.
   */
  idle?: string[];
  /**
   * hint9: on `safe` and `helpless`, the heroes ending the turn now would lose (weather or the
   * Drowned). Non-empty means the Hint must never say "safe": it says who falls and points at
   * Undo / Restart turn instead of End turn.
   */
  doomed?: HintDoom[];
  /**
   * daily31: the plan reaches for the bonus goal beyond its own step. `setup`: it sets the goal up
   * for another hero this turn (or the coming weather); `keeps`: it is the line after which the
   * goal can still be met next turn; `hold` (on `safe`): end the turn with the Drowned left
   * standing, because the goal can be met next turn and winning now would lose it.
   */
  route?: BonusRoute;
  /**
   * daily31: the bonus goal is still open, and the Hint sees no way to it that costs the town and
   * the heroes nothing. It plays the safe line and says so, once, early.
   */
  bonusOut?: boolean;
}

/** Houses the coming Drowned turn hits if the turn ended in `state` (0 once the battle is over). */
export function housesAtRisk(rules: RulesApi, state: GameState): number {
  if (state.battle?.phase !== 'player') return 0;
  return rules.forecastTurn(state).summary.housesHit;
}

/**
 * How much one point of wright health weighs against one house hit when the Hint ranks its
 * steps (refine3 #4: "about as much"). A wright knocked out costs WRIGHT_DOWN on top.
 *
 * hint9 (critic8 P0): losing a hero outweighs every house on the glass (7) and any kills a step
 * can make, so a line that downs a hero is never suggested while one that keeps everyone up
 * exists (ending the turn included). Only a win (WIN_WORTH) is worth more.
 */
export const HURT_WEIGHT = 1;
export const WRIGHT_DOWN = 20;
/**
 * What a step's progress is worth in the same units, so a hint still pays a little health for a
 * real gain: a Drowned sunk about a house, each point of damage dealt a little under half.
 */
export const KILL_WORTH = 1;
export const HIT_WORTH = 0.4;
/** Damage to a boss is worth twice that: it is how a boss fight ends (hint-only boss lengths). */
export const BOSS_HIT_WORTH = 0.8;
/** refine4 #4: playing a boss's own rule is worth about a kill, so the hint teaches it. */
export const RULE_WORTH = 1;
/**
 * Rough5: feeding the Maelstrom is worth two (per Drowned eaten), on top of the kill. kit11: a
 * Gust that hurls a Drowned into the eye (3) outranks bolting the eye (2.4) and a plain kill
 * (2.2), so the Hint names the boss's own move, as its banner asks ("Push the Drowned in"). A
 * (kit17: Rime can no longer target the eye.)
 */
export const MAELSTROM_WORTH = 2;
/** Winning the battle outweighs everything else a step can do. */
export const WIN_WORTH = 50;

/**
 * daily31: the Hint's work box. The search and the bonus plan count the rule calls they make (a
 * preview, a turn end, a forecast: one each) and stop at these counts, not at a time, so the
 * same board gives the same Hint on a slow phone, a fast desktop and a loaded test machine.
 * `SEARCH_WORK`: the main search's share; `PLAN_WORK`: the whole call's, the bonus plan included.
 * Sized on 240 dailies played by the Hint: the plain search never needs more than 330 calls, and
 * at 450/900 the Hint earns the same stars as with no box at all (134), at about 5 ms p95 on a
 * desktop; at 300/600 it earns 129.
 */
export const SEARCH_WORK = 450;
export const PLAN_WORK = 900;
/** The last-resort hit's own box (`strike`). */
export const STRIKE_WORK = 450;
/**
 * A safety net only: a call that has somehow run this long stops looking. Set far above what the
 * work box costs anywhere (a few ms on a desktop), so no test and no real phone meets it.
 */
export const WALL_CAP_MS = 1500;

/** The rule calls a Hint call has made, and when it began. */
interface Work {
  n: number;
  t0: number;
}
const newWork = (): Work => ({ n: 0, t0: clock() });
/** Is the box used up? (The clock is read only now and then: it is the safety net.) */
const spent = (w: Work, cap: number): boolean =>
  w.n >= cap || ((w.n & 63) === 0 && w.n > 0 && clock() - w.t0 > WALL_CAP_MS);

const clock = (): number =>
  typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

type Hurt = Map<string, number>;
type Events = Preview['events'];

/**
 * Health each wright loses in `events`: damage, and all of it when it is eaten or goes down any
 * other way. hint9 (critic8 P0): a fall into a chasm (wind sliding a hero off a stripe) emits
 * `fall`, `death`, `wrightDown` with no `damage`, so it used to cost nothing and the Hint walked
 * Wren onto a wind stripe by a chasm. Any `wrightDown` now costs the hero's whole health.
 */
function hurtIn(
  events: Events,
  wrights: ReadonlySet<string>,
  hp: ReadonlyMap<string, number>,
  into: Hurt = new Map(),
): Hurt {
  for (const e of events) {
    if (e.type === 'damage' && wrights.has(e.unit)) {
      into.set(e.unit, (into.get(e.unit) ?? 0) + (e.hpBefore - e.hpAfter));
    } else if (e.type === 'eaten' && wrights.has(e.unit)) {
      into.set(e.unit, (into.get(e.unit) ?? 0) + (hp.get(e.unit) ?? 0));
    } else if (e.type === 'wrightDown' && wrights.has(e.unit)) {
      into.set(e.unit, Math.max(into.get(e.unit) ?? 0, hp.get(e.unit) ?? 0));
    }
  }
  return into;
}

/** A hero the coming turn takes off the board if the turn ended now (hint9). */
export interface HintDoom {
  unit: string;
  /** Into a chasm ("falls"), else downed by a blow or eaten ("goes down"). */
  falls: boolean;
}

/** The heroes the coming Drowned + weather turn downs if the turn ended in `state`. */
export function doomedHeroes(rules: RulesApi, state: GameState): HintDoom[] {
  if (state.battle?.phase !== 'player') return [];
  const out: HintDoom[] = [];
  const fell = new Set<string>();
  for (const e of rules.forecastTurn(state).events) {
    if (e.type === 'fall') fell.add(e.unit);
    else if (e.type === 'wrightDown' && !out.some((d) => d.unit === e.unit))
      out.push({ unit: e.unit, falls: fell.has(e.unit) });
  }
  return out;
}

/** What the coming Drowned turn does if the turn ended in a state. */
interface Coming {
  houses: number;
  hurt: Hurt;
  /** Attacks landing on each tile (row-major), as the board's hit diff counts them. */
  attacks: Uint8Array | null;
  /** Drowned that die in it. */
  deaths: number;
  /** Drowned the Maelstrom eats in it. */
  eaten: number;
  /** Drowned the Anchor's chain catches in it. */
  caught: number;
  /** skip12: each wright's first attacker in it (the Drowned def), when an attack hurts it. */
  by: Map<string, string>;
  /** daily31: the battle as the coming turn leaves it (its bonus goal, for a weather kill). */
  end: BattleState | null;
}

const NOTHING: Coming = {
  houses: 0,
  hurt: new Map(),
  attacks: null,
  deaths: 0,
  eaten: 0,
  caught: 0,
  by: new Map(),
  end: null,
};

function comingOf(
  rules: RulesApi,
  state: GameState,
  wrights: ReadonlySet<string>,
  hp: ReadonlyMap<string, number>,
  defs: ReadonlyMap<string, string>,
): Coming {
  const b = state.battle;
  if (b?.phase !== 'player') return NOTHING;
  const f = rules.forecastTurn(state);
  const attacks = new Uint8Array(b.width * b.height);
  let deaths = 0;
  let eaten = 0;
  let caught = 0;
  /** The unit whose attack is resolving (events after its `attack`, until the next one). */
  let attacker: string | null = null;
  const caughtIds = new Set<string>();
  const by = new Map<string, string>();
  for (const e of f.events) {
    if (e.type === 'attack') {
      attacker = defs.get(e.unit) ?? null;
      for (const t of e.tiles) {
        if (t.x < 0 || t.y < 0 || t.x >= b.width || t.y >= b.height) continue;
        const i = t.y * b.width + t.x;
        attacks[i] = Math.min(255, (attacks[i] ?? 0) + 1);
      }
      continue;
    }
    if (e.type === 'step') attacker = null;
    if (attacker && e.type === 'damage' && e.amount > 0 && wrights.has(e.unit) && !by.has(e.unit))
      by.set(e.unit, attacker);
    if (e.type === 'death' && e.side === 'drowned') deaths++;
    if (e.type === 'eaten' && defs.get(e.by) === 'maelstrom' && !wrights.has(e.unit)) eaten++;
    if (
      attacker === 'anchor' &&
      (e.type === 'damage' || e.type === 'fall' || e.type === 'push') &&
      !wrights.has(e.unit) &&
      defs.get(e.unit) !== 'anchor' &&
      defs.has(e.unit)
    )
      caughtIds.add(e.unit);
  }
  caught = caughtIds.size;
  return {
    houses: f.summary.housesHit,
    hurt: hurtIn(f.events, wrights, hp),
    attacks,
    deaths,
    eaten,
    caught,
    by,
    end: f.state.battle,
  };
}

/** Where the Hint starts from: the wrights, and the coming turn if it ended now. */
interface Base {
  wrights: ReadonlySet<string>;
  drowned: ReadonlySet<string>;
  /** The bosses on the board (size 2, or a kind the battle never spawns: bot.ts's isBossUnit). */
  bosses: ReadonlySet<string>;
  /** Each unit's def, by id (the Drowned's, for the boss rules). */
  defs: ReadonlyMap<string, string>;
  /** HP of each wright now (a cost can't exceed it). */
  hp: ReadonlyMap<string, number>;
  /** The wrights who can still act: not acted, not frozen (the HUD's `canStillAct`). */
  free: ReadonlySet<string>;
  coming: Coming;
}

function baseOf(rules: RulesApi, state: GameState): Base {
  const b = state.battle;
  const units = b?.units ?? [];
  const ws = units.filter((u) => u.side === 'wright');
  const wrights = new Set(ws.map((u) => u.id));
  const hp = new Map(ws.map((u) => [u.id, u.hp]));
  const defs = new Map(units.filter((u) => u.side === 'drowned').map((u) => [u.id, u.def]));
  return {
    wrights,
    drowned: new Set(defs.keys()),
    bosses: new Set(units.filter((u) => b && isBossUnit(b, u)).map((u) => u.id)),
    defs,
    hp,
    free: new Set(ws.filter((u) => !u.acted && !u.frozen).map((u) => u.id)),
    coming: comingOf(rules, state, wrights, hp, defs),
  };
}

export interface Line {
  action: Action;
  follow: Action | null;
  /** The previews of the step and its follow-up, in order. */
  steps: Preview[];
  /** Houses hit by the steps themselves plus the coming turn after them. */
  after: number;
  /** Drowned the steps kill, plus those the coming turn now kills that it would not have. */
  kills: number;
  /** Health the steps take from the Drowned (bosses included). */
  hits: number;
  /** The part of `hits` taken from bosses. */
  bossHits: number;
  cost: HintCost[];
  /** Wright health the coming turn no longer takes. */
  spared: HintCost[];
  won: boolean;
  rule: BossRule | null;
  ruleCount: number;
  /** The coming turn after the line. */
  coming: Coming;
  /** after + the weighted cost (less what is spared): lower is better. */
  load: number;
  /**
   * fix25a (panel23c #4): what the steps do to the bonus goal (`bonusRank`): only a tie-break
   * among lines of equal net cost, so the Hint never trades a house or a hero for it.
   */
  bonus: number;
  /**
   * daily31: the bonus is met or advanced by the coming turn after the line, not by its own steps
   * (the weather finishes a Drowned the line left in its way). Counted in `bonus`.
   */
  bonusNext: boolean;
}

/** The boss rule a line plays (refine4 #4), and how many it touches. */
function ruleOf(
  state: GameState,
  base: Base,
  steps: readonly Preview[],
  coming: Coming,
): { rule: BossRule | null; count: number } {
  const b = state.battle;
  if (!b) return { rule: null, count: 0 };
  for (const p of steps) {
    let cast: Extract<Events[number], { type: 'cast' }> | null = null;
    const zapped = new Map<string, string>();
    for (const e of p.events) {
      if (e.type === 'cast') cast = e;
      else if (e.type === 'damage' && cast?.ability === 'bolt' && e.amount > 0) {
        const d = base.defs.get(e.unit);
        if (d === 'dredger' || d === 'singer') zapped.set(e.unit, d);
      } else if (
        e.type === 'eaten' &&
        base.defs.get(e.by) === 'maelstrom' &&
        base.drowned.has(e.unit)
      )
        return { rule: 'maelstrom', count: 1 };
    }
    if (!cast || zapped.size === 0) continue;
    const at = cast.target;
    const onTarget = (id: string) => {
      const u = b.units.find((x) => x.id === id);
      return !!u && at.x >= u.x && at.x < u.x + u.size && at.y >= u.y && at.y < u.y + u.size;
    };
    const ids = [...zapped.keys()];
    if (ids.some((id) => zapped.get(id) === 'dredger' && !onTarget(id)))
      return { rule: 'dredger', count: 1 };
    const singers = ids.filter((id) => zapped.get(id) === 'singer');
    if (singers.length > 1 || singers.some((id) => !onTarget(id)))
      return { rule: 'choir', count: singers.length };
  }
  if (coming.eaten > base.coming.eaten)
    return { rule: 'maelstrom', count: coming.eaten - base.coming.eaten };
  if (coming.caught > base.coming.caught)
    return { rule: 'anchor', count: coming.caught - base.coming.caught };
  return { rule: null, count: 0 };
}

/**
 * Judge a line: `steps` are the previews of the step and its follow-up, in order (the last one's
 * state is where the turn would end). The cost is per wright: what the steps and the coming
 * turn take from it, less what the coming turn takes if the turn ended now.
 */
function judge(
  rules: RulesApi,
  base: Base,
  state: GameState,
  action: Action,
  follow: Action | null,
  steps: Preview[],
): Line {
  const last = steps[steps.length - 1] as Preview;
  const coming = comingOf(rules, last.state, base.wrights, base.hp, base.defs);
  const paid: Hurt = new Map();
  let houses = coming.houses;
  // The coming turn's deaths count against ending now (a Drowned it would sink anyway is no kill).
  let kills = coming.deaths - base.coming.deaths;
  let hits = 0;
  let bossHits = 0;
  let won = false;
  for (const p of steps) {
    hurtIn(p.events, base.wrights, base.hp, paid);
    for (const e of p.events) {
      if (e.type === 'damage' && base.drowned.has(e.unit)) {
        hits += e.hpBefore - e.hpAfter;
        if (base.bosses.has(e.unit)) bossHits += e.hpBefore - e.hpAfter;
      } else if (e.type === 'battleWon') won = true;
    }
    houses += p.summary.housesHit;
    kills += p.summary.kills;
  }
  const stepPaid: Hurt = new Map(paid);
  for (const [id, n] of coming.hurt) paid.set(id, (paid.get(id) ?? 0) + n);
  const cost: HintCost[] = [];
  const spared: HintCost[] = [];
  let load = houses;
  for (const id of base.wrights) {
    const hp = base.hp.get(id) ?? 0;
    const was = Math.min(hp, base.coming.hurt.get(id) ?? 0);
    const now = Math.min(hp, paid.get(id) ?? 0);
    const damage = now - was;
    if (damage === 0) continue;
    if (damage > 0) {
      const next = (stepPaid.get(id) ?? 0) === 0;
      const by = next ? coming.by.get(id) : undefined;
      cost.push(
        by
          ? { unit: id, damage, next, by }
          : next
            ? { unit: id, damage, next }
            : { unit: id, damage },
      );
    } else spared.push({ unit: id, damage: -damage });
    const downNow = hp > 0 && now >= hp ? 1 : 0;
    const downWas = hp > 0 && was >= hp ? 1 : 0;
    load += HURT_WEIGHT * damage + WRIGHT_DOWN * (downNow - downWas);
  }
  kills = Math.max(0, kills);
  const { rule, count } = ruleOf(state, base, steps, coming);
  // daily31: what the steps do to the bonus goal, and what the coming turn then does (a weather
  // kill lands there). A goal the steps lose stays lost; a battle the turn limit ends is no loss
  // of this line's (every line shares it).
  const own = bonusRank(bonusShift(state.battle, last.state.battle));
  const next = own < 0 || won ? own : Math.max(0, bonusRank(bonusShift(state.battle, coming.end)));
  return {
    action,
    follow,
    steps,
    after: houses,
    kills,
    hits,
    bossHits,
    cost,
    spared,
    won,
    rule,
    ruleCount: count,
    coming,
    load,
    bonus: Math.max(own, next),
    bonusNext: own >= 0 && next > own,
  };
}

/** `bonusRank` of a line that meets the bonus goal, and of one that adds a kill to it. */
const BONUS_EARNS = 2;
const BONUS_PLUS = 1;

/** A line's net cost: its load less what its kills, hits, rule and win are worth. Lower wins. */
const net = (l: Line) =>
  l.load -
  KILL_WORTH * l.kills -
  HIT_WORTH * (l.hits - l.bossHits) -
  BOSS_HIT_WORTH * l.bossHits -
  (l.rule === 'maelstrom' ? MAELSTROM_WORTH * l.ruleCount : l.rule ? RULE_WORTH : 0) -
  (l.won ? WIN_WORTH : 0);

/**
 * Is line `a` better than `b`: a lower net cost, then one step over two (an ability from where
 * the wright stands over a walk), then less load, then more kills, then more damage to the
 * Drowned, then fewer houses, then less hurt.
 */
export function better(a: Line, b: Line | null): boolean {
  if (!b) return true;
  const na = net(a);
  const nb = net(b);
  // fix26a (panel23d bug 1): two lines that both win and cost the town and the heroes the same:
  // the one that also earns the bonus goal wins, whatever else its kills are worth (the battle
  // ends either way, so a kill more is worth nothing, and the third star is).
  if (a.won && b.won && a.bonus !== b.bonus && Math.abs(a.load - b.load) < 1e-9)
    return a.bonus > b.bonus;
  // fix30a (panel23f-b #5, the daily's Hint never earned the bonus): between two winning lines,
  // the one that costs the town and the heroes less wins outright. Damage dealt is worth nothing
  // once the battle is over, and weighing it let a bigger finishing hit that also hurt a hero beat
  // the cleaner line, and so (as `better` is not transitive) the line that earned the bonus.
  if (a.won && b.won && Math.abs(a.load - b.load) > 1e-9) return a.load < b.load;
  // hero29 (panels 23d, 23e: "Hint never sets up a chasm drop"): the same holds short of a win.
  // Between two lines that cost the town and the heroes the same, the one that meets the bonus
  // goal (the chasm drop, the shatter) is the step, even over a plain win or a bigger hit: the
  // goal is the one thing a later step may not bring back, and the win is still there after it.
  // A line that only advances the goal (1 of 2) beats any line that does not win. The load is
  // equal, so the Hint still never trades a house or a hero for a star.
  if (a.bonus !== b.bonus && Math.abs(a.load - b.load) < 1e-9) {
    const top = Math.max(a.bonus, b.bonus);
    if (top === BONUS_EARNS) return a.bonus > b.bonus;
    if (top === BONUS_PLUS && !a.won && !b.won) return a.bonus > b.bonus;
  }
  // daily31 (panel23g-b #7: on B3 T2 the Hint threw a beetle into a house, Town −1, when a Gust
  // from where Osric stood killed it for Hesper −1): at the same load, the line the town pays
  // less for wins, whatever else the other's hits are worth. A house is a star; a heart is not
  // (a hero going down weighs WRIGHT_DOWN, so that line's load is not the same).
  if (a.after !== b.after && Math.abs(a.load - b.load) < 1e-9) return a.after < b.after;
  if (Math.abs(na - nb) > 1e-9) return na < nb;
  if (a.bonus !== b.bonus) return a.bonus > b.bonus;
  if (a.steps.length !== b.steps.length) return a.steps.length < b.steps.length;
  if (a.load !== b.load) return a.load < b.load;
  if (a.kills !== b.kills) return a.kills > b.kills;
  if (a.hits !== b.hits) return a.hits > b.hits;
  if (a.after !== b.after) return a.after < b.after;
  return paidOf(a) < paidOf(b);
}

const paidOf = (l: Line) => l.cost.reduce((n, c) => n + c.damage, 0);

/** Does the line help at all: is it better than ending the turn now? */
const helps = (l: Line, base: Base) => net(l) < base.coming.houses - 1e-9;

/**
 * The best line for the wrights who can still act (`base.free`): every ability from where they
 * stand, then every move of every one that has not moved, alone and with each of that wright's
 * abilities after it. Stops looking once `cap` rule calls are spent (the best line so far stands;
 * daily31: a count, not a time, so every device names the same step), except that
 * a search with nothing that helps yet goes on until it finds a step that does (refine4 #1: the
 * Hint never says End turn while a hero can still deal useful damage).
 */
function search(
  rules: RulesApi,
  state: GameState,
  base: Base,
  work: Work,
  keep: Line[] | null = null,
  cap = SEARCH_WORK,
): Line | null {
  const b = state.battle;
  if (!b || b.phase !== 'player') return null;
  const legal = rules.legalActions(state);
  let best: Line | null = null;
  for (const a of legal) {
    if (a.type !== 'ability' || !base.free.has(a.unit) || bot.freezesReadyAlly(b, a)) continue;
    const l = judge(rules, base, state, a, null, [rules.previewAction(state, a)]);
    work.n++;
    keep?.push(l);
    if (better(l, best)) best = l;
  }
  for (const u of b.units) {
    if (u.side !== 'wright' || u.moved || !base.free.has(u.id)) continue;
    for (const m of legal) {
      if (m.type !== 'move' || m.unit !== u.id) continue;
      if (best && spent(work, cap) && helps(best, base)) return best;
      const pm = rules.previewAction(state, m);
      work.n++;
      const lm = judge(rules, base, state, m, null, [pm]);
      if (better(lm, best)) best = lm;
      for (const a of rules.legalActions(pm.state)) {
        if (a.type !== 'ability' || a.unit !== u.id) continue;
        if (pm.state.battle && bot.freezesReadyAlly(pm.state.battle, a)) continue;
        const l = judge(rules, base, state, m, a, [pm, rules.previewAction(pm.state, a)]);
        work.n++;
        keep?.push(l);
        if (better(l, best)) best = l;
      }
    }
  }
  return best;
}

// ---- daily31: the Hint plans toward the bonus goal --------------------------------------------
//
// panel23g-b #1: a player who followed the Hint got ★★☆ on every daily. `search` weighs one hero's
// line at a time, so it only ever took a bonus kill that happened to be lying there. The goals want
// a set-up: a Drowned gusted into the water for Wren's bolt, two worn down for one strike, the last
// one left standing for the weather. `routeBonus` looks for that, in three widening steps, each
// held to the same rule as before: the plan may not cost the town or the heroes more than the best
// plain line does (`ref`), so a house or a hero is never traded for the star.
//
//  1. a line already judged that meets or advances the goal at no extra cost;
//  2. this turn, two heroes: one line that sets up, another hero's line that then meets the goal;
//  3. next turn: among the lines that cost no more, one after which the goal can be met next turn
//     (the turn is really ended on a copy and looked at); ending the turn now counts as a line, so
//     the Hint can hold the last Drowned back for the star rather than win without it.
//
// All of it is work-boxed (`PLAN_WORK` rule calls for the whole Hint call): past that it falls
// back to the plain line, which is the old Hint. The box counts work, not time, so every device
// names the same step.

/** Set-up lines tried for a two-hero plan, and lines tried for next turn. */
const PAIR_TRIES = 8;
const NEXT_TRIES = 4;

/** How a plan reaches for the bonus goal (HintPlan.route). */
export type BonusRoute = 'setup' | 'keeps' | 'hold';

/** The goals a kill counts toward (quick and noHurt are won or lost with the battle itself). */
const counting = (b: BattleState | null | undefined): boolean =>
  !!b?.bonus && b.bonus.kind !== 'quick' && b.bonus.kind !== 'noHurt' && bonusLive(b);

/** The Drowned as a line leaves them: who, where, how hurt, frozen or not; and the goal's count. */
function shoreKey(b: BattleState | null | undefined): string {
  if (!b) return '';
  let k = `${b.bonus?.count ?? 0}`;
  for (const u of b.units)
    if (u.side === 'drowned') k += `|${u.id},${u.x},${u.y},${u.hp},${u.frozen ? 1 : 0}`;
  return k;
}

const heroCount = (b: BattleState): number =>
  b.units.reduce((n, u) => n + (u.side === 'wright' ? 1 : 0), 0);

interface Found {
  action: Action;
  follow: Action | null;
  steps: Preview[];
  /** `bonusRank`: 2 meets the goal, 1 adds a kill to it. */
  rank: number;
}

/**
 * The first line of `heroes` in `state` that meets the bonus goal (else the first that adds a kill
 * to it) and that `accept` lets through. `weather`: the goal is a weather kill, which lands in the
 * coming turn, so each line's forecast is read too.
 */
function bonusScan(
  rules: RulesApi,
  state: GameState,
  heroes: ReadonlySet<string>,
  weather: boolean,
  work: Work,
  accept: (f: Found) => boolean,
): Found | null {
  const b = state.battle;
  if (!b || b.phase !== 'player') return null;
  let best: Found | null = null;
  const rankOf = (p: Preview): number => {
    const own = bonusRank(bonusShift(b, p.state.battle));
    if (!weather || own !== 0 || p.state.battle?.phase !== 'player') return own;
    work.n++;
    return Math.max(0, bonusRank(bonusShift(b, rules.forecastTurn(p.state).state.battle)));
  };
  const take = (action: Action, follow: Action | null, steps: Preview[]): boolean => {
    const rank = rankOf(steps[steps.length - 1] as Preview);
    if (rank < 1 || (best && best.rank >= rank)) return false;
    const f: Found = { action, follow, steps, rank };
    if (!accept(f)) return false;
    best = f;
    return rank >= BONUS_EARNS;
  };
  const legal = rules.legalActions(state);
  for (const a of legal) {
    if (a.type !== 'ability' || !heroes.has(a.unit) || bot.freezesReadyAlly(b, a)) continue;
    work.n++;
    if (take(a, null, [rules.previewAction(state, a)])) return best;
  }
  for (const m of legal) {
    if (m.type !== 'move' || !heroes.has(m.unit)) continue;
    if (spent(work, PLAN_WORK)) return best;
    const pm = rules.previewAction(state, m);
    work.n++;
    for (const a of rules.legalActions(pm.state)) {
      if (a.type !== 'ability' || a.unit !== m.unit) continue;
      if (pm.state.battle && bot.freezesReadyAlly(pm.state.battle, a)) continue;
      work.n++;
      if (take(m, a, [pm, rules.previewAction(pm.state, a)])) return best;
    }
  }
  return best;
}

/**
 * Can the bonus goal be met next turn if this one ends in `state`? 2: it can (or the coming turn
 * meets it by itself); 1: a kill can be added to it; 0: no, or the battle ends first. The turn is
 * ended on a copy, so the Drowned stand where they really will. A turn end that loses a hero, or
 * a goal line that would get one downed, does not count; what waiting costs the town is weighed
 * apart (`threat`).
 */
function nextTurn(rules: RulesApi, state: GameState, work: Work): number {
  const b = state.battle;
  if (!b || b.phase !== 'player') return 0;
  const end = rules.legalActions(state).find((a) => a.type === 'endTurn');
  if (!end) return 0;
  const after = rules.applyAction(state, end).state;
  work.n++;
  const nb = after.battle;
  if (!nb || heroCount(nb) < heroCount(b)) return 0;
  const came = bonusRank(bonusShift(b, nb));
  if (came >= BONUS_EARNS) return came;
  if (came < 0 || nb.phase !== 'player' || !bonusLive(nb)) return 0;
  const heroes = new Set<string>();
  for (const u of nb.units) if (u.side === 'wright' && !u.frozen) heroes.add(u.id);
  const found = bonusScan(rules, after, heroes, nb.bonus?.kind === 'weatherKill', work, (f) => {
    work.n++;
    const f2 = rules.forecastTurn((f.steps[f.steps.length - 1] as Preview).state);
    return !f2.events.some((e) => e.type === 'wrightDown');
  });
  return Math.max(came, found?.rank ?? 0);
}

/**
 * What ending the turn in `state` leaves the town facing: the houses hit and heroes lost as the
 * turn really ends (on a copy), then the houses the turn after would hit, and the heroes it would
 * down, if nobody did a thing about it. A line that reaches for the star may not leave more of
 * this than the plain line does.
 */
function threat(rules: RulesApi, state: GameState, work: Work): number {
  const b = state.battle;
  if (!b || b.phase !== 'player') return 0;
  const end = rules.legalActions(state).find((a) => a.type === 'endTurn');
  if (!end) return 0;
  const nb = rules.applyAction(state, end).state.battle;
  work.n += 2;
  if (!nb) return 0;
  let t = (nb.stats.housesHit - b.stats.housesHit + heroCount(b) - heroCount(nb)) * 100;
  if (nb.phase !== 'player') return t + (nb.phase === 'lost' ? 1e6 : 0);
  const f = rules.forecastTurn({ ...state, battle: nb });
  t += f.summary.housesHit * 10;
  for (const e of f.events) if (e.type === 'wrightDown') t += 10;
  return t;
}

const endOf = (l: Line): GameState => (l.steps[l.steps.length - 1] as Preview).state;

interface Routed {
  /** The line to show; null for `hold` (End turn). */
  line: Line | null;
  route: BonusRoute;
}

/**
 * The line that reaches for the bonus goal, when `pick` (the plain best line, or null when nothing
 * helps) does not already. null: no safe way seen; the plain line stands. `seen.out` is set when
 * the search ran to its end and found nothing (not when the work box cut it short).
 */
function routeBonus(
  rules: RulesApi,
  state: GameState,
  base: Base,
  pick: Line | null,
  kept: readonly Line[],
  work: Work,
  seen: { out: boolean },
): Routed | null {
  const b = state.battle;
  if (!b || !counting(b) || b.calm) return null;
  if (pick && pick.bonus >= BONUS_EARNS) return null;
  // A battle with no last turn (a boss) is never slowed down for the star.
  const waits = b.turnLimit > 0 && b.turn < b.turnLimit;
  // Ending the turn now costs the houses the coming turn hits; a line may cost no more than the
  // plain line does, or than that when nothing helps.
  const idle = base.coming.houses;
  const ref = (pick ? pick.load : idle) + 1e-9;
  const now = shoreKey(b);
  const weather = b.bonus?.kind === 'weatherKill';
  const heroOf = (l: Line): string => (l.action as { unit: string }).unit;

  // What the plain line leaves the town facing: no plan toward the star may leave it more.
  let bar = -1;
  const safe = (end: GameState): boolean => {
    if (bar < 0) bar = threat(rules, pick ? endOf(pick) : state, work);
    return threat(rules, end, work) <= bar;
  };

  // 1. A judged line that meets the goal at no extra cost (`better` is not transitive, so the
  // search's winner can pass one by).
  let direct: Line | null = null;
  for (const l of kept)
    if (l.bonus >= BONUS_EARNS && l.load <= ref && (!direct || better(l, direct))) direct = l;
  if (direct && (direct === pick || safe(endOf(direct)))) return { line: direct, route: 'setup' };
  if (pick && pick.bonus >= BONUS_PLUS) return null;

  // The lines that cost no more and change the shore, best first, one per outcome.
  const byShore = new Map<string, Line>();
  for (const l of kept) {
    if (l.load > ref || l.bonus < 0 || l.won) continue;
    const end = endOf(l).battle;
    if (end?.phase !== 'player') continue;
    const k = shoreKey(end);
    if (k === now) continue;
    const key = `${heroOf(l)}|${k}`;
    const had = byShore.get(key);
    if (!had || better(l, had)) byShore.set(key, l);
  }
  const cands = [...byShore.values()].sort((x, y) => (better(x, y) ? -1 : better(y, x) ? 1 : 0));

  // 2. Two heroes this turn: X sets up, Y meets the goal.
  let pair: Line | null = null;
  let tries = 0;
  for (const x of cands) {
    if (tries++ >= PAIR_TRIES || spent(work, PLAN_WORK)) break;
    const others = new Set<string>();
    for (const id of base.free) if (id !== heroOf(x)) others.add(id);
    if (others.size === 0) break;
    bonusScan(rules, endOf(x), others, weather, work, (f) => {
      const both = judge(rules, base, state, x.action, x.follow, [...x.steps, ...f.steps]);
      if (both.load > ref || both.bonus < 1) return false;
      if (pair && pair.bonus >= both.bonus) return false;
      // hint32 (daily 12-25: Hesper iced a far raker for the bump while the one at the houses
      // walked in): `load` weighs a hero's scratch like a house, so a pair could trade the house
      // the plain line saves. The pair, like every other route, may leave the town no worse.
      if (!safe(endOf(both))) return false;
      pair = both;
      return true;
    });
    if (pair && (pair as Line).bonus >= BONUS_EARNS) break;
  }
  if (pair) {
    const p = pair as Line;
    // The plan shown is X's own line; Y's follows from the next Hint.
    const first = kept.find((l) => l.action === p.action && l.follow === p.follow);
    if (first) return { line: first, route: 'setup' };
  }
  if (spent(work, PLAN_WORK) || !waits) return null;

  // 3. Next turn: the plain line if the goal is still there after it, else the best line that
  // costs no more and keeps it, else holding still.
  if (pick && nextTurn(rules, endOf(pick), work) > 0) return null;
  let keeps: Line | null = null;
  let top = 0;
  tries = 0;
  const tried = new Set<string>();
  for (const x of cands) {
    if (x === pick) continue;
    if (tries >= NEXT_TRIES || spent(work, PLAN_WORK)) break;
    const k = shoreKey(endOf(x).battle);
    if (tried.has(k)) continue;
    tried.add(k);
    tries++;
    const end = endOf(x);
    const r = nextTurn(rules, end, work);
    if (r > top && safe(end)) {
      top = r;
      keeps = x;
      if (r >= BONUS_EARNS) break;
    }
  }
  if (keeps) return { line: keeps, route: 'keeps' };
  if (spent(work, PLAN_WORK)) return null;
  // Holding still: only when it costs no more than the plain line, and no hero falls for it.
  if (
    pick &&
    idle <= ref &&
    base.coming.hurt.size === 0 &&
    nextTurn(rules, state, work) > 0 &&
    safe(state)
  )
    return { line: null, route: 'hold' };
  if (!spent(work, PLAN_WORK)) seen.out = true;
  return null;
}

/**
 * Steps from a wright on (x, y) to the nearest Drowned tile. hint32 (panels 23h: B2 Sluice, "close
 * in" walked Wren to a far corner and a house fell): with no Drowned up, the marks where they will
 * rise are what a hero closes in on. Infinity when there is neither.
 */
function gap(state: GameState, x: number, y: number): number {
  let best = Infinity;
  let foes = 0;
  for (const u of state.battle?.units ?? []) {
    if (u.side !== 'drowned') continue;
    foes++;
    const dx = Math.max(0, u.x - x, x - (u.x + u.size - 1));
    const dy = Math.max(0, u.y - y, y - (u.y + u.size - 1));
    best = Math.min(best, dx + dy);
  }
  if (foes > 0) return best;
  for (const m of state.battle?.spawns ?? []) {
    if (m.hidden) continue;
    best = Math.min(best, Math.abs(m.x - x) + Math.abs(m.y - y));
  }
  return best;
}

/**
 * The free move that brings a wright furthest toward the Drowned (at least 2 steps, never next
 * to one), for a turn where nothing can be hit and nothing is threatened.
 */
function approach(rules: RulesApi, state: GameState, base: Base): Line | null {
  const b = state.battle;
  if (!b) return null;
  let best: Line | null = null;
  let bestGain = 1;
  for (const m of rules.legalActions(state)) {
    if (m.type !== 'move' || !base.free.has(m.unit)) continue;
    const u = b.units.find((x) => x.id === m.unit);
    if (!u || u.moved) continue;
    const to = gap(state, m.x, m.y);
    // hint32: nothing to close in on (no Drowned, no mark showing) is no step at all. The
    // difference of two infinities is NaN, which no test below refused: the Hint then named the
    // last legal move, whichever corner that was.
    if (!Number.isFinite(to)) return null;
    const g = gap(state, u.x, u.y) - to;
    if (g <= bestGain || to < 2) continue;
    const l = judge(rules, base, state, m, null, [rules.previewAction(state, m)]);
    if (l.cost.length || l.after > base.coming.houses) continue;
    best = l;
    bestGain = g;
  }
  return best;
}

/**
 * teach5 (critic4 #21): nothing beats ending the turn, yet a hero who can still act may land a
 * hit. Rather than "Tap End turn" with heroes unused and the boss in reach, offer the best hit
 * that adds no house hit and costs at most 1 health, cheapest in health first, then the most boss damage,
 * then the most damage. Work-boxed like the search; null when no hero can deal damage.
 */
function strike(rules: RulesApi, state: GameState, base: Base): Line | null {
  const b = state.battle;
  if (!b) return null;
  const work = newWork();
  const risk = base.coming.houses;
  let best: Line | null = null;
  const take = (l: Line) => {
    if (l.hits + l.kills <= 0 || l.after > risk) return;
    // At most 1 health, and never a hero down: a hit is worth a scratch, not a hero.
    if (paidOf(l) > 1 || l.cost.some((c) => c.damage >= (base.hp.get(c.unit) ?? 0))) return;
    if (!best) {
      best = l;
      return;
    }
    const pa = paidOf(l);
    const pb = paidOf(best);
    if (
      pa !== pb
        ? pa < pb
        : l.bossHits !== best.bossHits
          ? l.bossHits > best.bossHits
          : l.hits + l.kills > best.hits + best.kills
    )
      best = l;
  };
  const legal = rules.legalActions(state);
  for (const a of legal) {
    if (a.type !== 'ability' || !base.free.has(a.unit) || bot.freezesReadyAlly(b, a)) continue;
    take(judge(rules, base, state, a, null, [rules.previewAction(state, a)]));
  }
  for (const u of b.units) {
    if (u.side !== 'wright' || u.moved || !base.free.has(u.id)) continue;
    for (const m of legal) {
      if (m.type !== 'move' || m.unit !== u.id) continue;
      if (best && spent(work, STRIKE_WORK)) return best;
      const pm = rules.previewAction(state, m);
      work.n++;
      for (const a of rules.legalActions(pm.state)) {
        if (a.type !== 'ability' || a.unit !== u.id) continue;
        if (pm.state.battle && bot.freezesReadyAlly(pm.state.battle, a)) continue;
        work.n++;
        take(judge(rules, base, state, m, a, [pm, rules.previewAction(pm.state, a)]));
      }
    }
  }
  return best;
}

/** The house tiles every coming attack is taken off: the board's "Saves house" badges. */
function savedHouses(state: GameState, before: Coming, after: Coming, hitNow: Set<number>): number {
  const b = state.battle;
  if (!b || !before.attacks) return 0;
  let n = 0;
  for (let i = 0; i < b.tiles.length; i++) {
    if (b.tiles[i]?.kind !== 'house' || hitNow.has(i)) continue;
    if ((before.attacks[i] ?? 0) > 0 && (after.attacks?.[i] ?? 0) === 0) n++;
  }
  return n;
}

/**
 * What a line does, counted as the chips count it (refine4 #5): kills, hits and houses hit from
 * the steps' own events (`outcomeChips`), houses saved from the coming attacks (the hit diff).
 */
function gainOf(state: GameState, base: Base, line: Line): HintGain {
  const b = state.battle;
  const w = b?.width ?? 0;
  const dead = new Set<string>();
  const hurt = new Map<string, number>();
  const hitNow = new Set<number>();
  let housesHit = 0;
  let win = false;
  for (const p of line.steps) {
    for (const e of p.events) {
      if (e.type === 'houseHit') {
        housesHit++;
        hitNow.add(e.at.y * w + e.at.x);
      } else if (e.type === 'battleWon') win = true;
      else if (e.type === 'damage' && e.amount > 0 && base.drowned.has(e.unit))
        hurt.set(e.unit, (hurt.get(e.unit) ?? 0) + e.amount);
      else if ((e.type === 'death' || e.type === 'eaten') && base.drowned.has(e.unit))
        dead.add(e.unit);
    }
  }
  let hits = 0;
  for (const [id, n] of hurt) if (!dead.has(id)) hits += n;
  // hint34: what the steps take from each hero, as the chip shows it (never netted).
  const own = new Map<string, number>();
  for (const p of line.steps) {
    for (const e of p.events) {
      if (!base.wrights.has((e as { unit?: string }).unit ?? '')) continue;
      if (e.type === 'damage' && e.amount > 0) own.set(e.unit, (own.get(e.unit) ?? 0) + e.amount);
      else if (e.type === 'wrightDown' || e.type === 'eaten')
        own.set(e.unit, Math.max(own.get(e.unit) ?? 0, base.hp.get(e.unit) ?? 0));
    }
  }
  // In event order, as the chip lists them ("Hesper −1, Osric −1").
  const heroHurt: HintCost[] = [];
  for (const [unit, damage] of own) if (damage > 0) heroHurt.push({ unit, damage });
  return {
    killedOther: dead.size === 1 ? killedOther(state, line, [...dead][0]!) : null,
    win,
    saved: line.won ? 0 : savedHouses(state, base.coming, line.coming, hitNow),
    housesHit,
    kills: dead.size,
    setsUp: Math.max(0, line.kills - dead.size),
    hits,
    shields: line.spared,
    rule: line.rule,
    ruleCount: line.ruleCount,
    bonus: bonusShift(b, line.steps.at(-1)?.state.battle),
    hurt: heroHurt,
  };
}

/** words36: the def of the Drowned killed, when the line's ability was aimed at another unit. */
function killedOther(state: GameState, line: Line, dead: string): string | null {
  const ab =
    line.action.type === 'ability'
      ? { a: line.action, at: state }
      : line.follow?.type === 'ability'
        ? { a: line.follow, at: line.steps[0]?.state }
        : null;
  if (!ab?.at?.battle) return null;
  const { x, y } = ab.a;
  const aimed = ab.at.battle.units.find(
    (u) => x >= u.x && x < u.x + u.size && y >= u.y && y < u.y + u.size,
  );
  // Aimed at an empty tile ("Bolt the water"): "Kills one." already reads right.
  if (!aimed || aimed.id === dead) return null;
  return state.battle?.units.find((u) => u.id === dead)?.def ?? null;
}

const sameAction = (a: Action | null | undefined, b: Action | null | undefined) =>
  !!a && !!b && JSON.stringify(a) === JSON.stringify(b);

function planOf(
  rules: RulesApi,
  state: GameState,
  base: Base,
  line: Line,
  part: 1 | 2 = 1,
): HintPlan {
  let expect: HintPlan['expect'] = null;
  const pm = line.steps[0];
  if (line.action.type === 'move' && line.follow && pm) {
    // What the follow-up alone does once the move is taken: step 2 is held to it.
    const b2 = baseOf(rules, pm.state);
    const f = judge(rules, b2, pm.state, line.follow, null, [line.steps[1] as Preview]);
    expect = { after: f.after, kills: f.kills, hits: f.hits };
  }
  return {
    kind: 'step',
    action: line.action,
    follow: line.follow,
    risk: base.coming.houses,
    after: line.after,
    kills: line.kills,
    cost: line.cost,
    gain: gainOf(state, base, line),
    expect,
    part,
  };
}

/** `hintPlan`'s switches. */
export interface HintOptions {
  /** false: the plain Hint, with no plan toward the bonus goal (daily31; tests compare the two). */
  bonus?: boolean;
}

/**
 * The Hint's plan for `state` (null outside the player phase). Only the wrights who can still act
 * (not acted, not frozen: the cards' own `canStillAct`) are planned for (refine4 #5). Every line
 * of one wright (an ability, a move, a move then an ability) is weighed by what it leaves: houses
 * hit plus wright health (refine3 #4), less what its kills, damage, a boss's own rule (refine4 #4)
 * and a win are worth. The best line that beats ending the turn is the step; with none, the plan
 * says why (`helpless`) or gives the all-clear (`safe`), and only then points at End turn
 * (refine4 #1).
 *
 * `prev` (refine4 #2) is the plan the last hint gave, when its move was the last thing done. Its
 * follow-up is step 2 while it is still legal and still does what it promised.
 *
 * `only` (truth18, casual panel 17: the banner said "Tap Osric…" while Hint said "Try Wren"): the
 * hero a tutorial line is teaching right now. The plan is that hero's best step when it has one
 * (a step that helps, a hit, or a step closer); only a hero with nothing at all falls back to the
 * whole squad.
 */
export function hintPlan(
  rules: RulesApi,
  state: GameState,
  prev: HintPlan | null = null,
  only: string | null = null,
  opts: HintOptions = {},
): HintPlan | null {
  if (state.battle?.phase !== 'player') return null;
  const work = newWork();
  if (only) {
    const all = baseOf(rules, state);
    if (all.free.has(only)) {
      const base: Base = { ...all, free: new Set([only]) };
      const line = search(rules, state, base, work);
      if (line && helps(line, base)) return planOf(rules, state, base, line);
      const hit = strike(rules, state, base);
      if (hit) return planOf(rules, state, base, hit);
      const near = approach(rules, state, base);
      if (near) return { ...planOf(rules, state, base, near), approach: true };
    }
  }
  const base = baseOf(rules, state);
  const risk = base.coming.houses;
  const f = prev?.action?.type === 'move' ? prev.follow : null;
  if (f?.type === 'ability' && base.free.has(f.unit) && prev?.expect) {
    const legal = rules.legalActions(state);
    if (legal.some((a) => sameAction(a, f))) {
      const l = judge(rules, base, state, f, null, [rules.previewAction(state, f)]);
      const e = prev.expect;
      if (l.after <= e.after && l.kills >= e.kills && l.hits >= e.hits && helps(l, base))
        return planOf(rules, state, base, l, 2);
    }
  }
  const kept: Line[] | null =
    opts.bonus !== false && counting(state.battle) && !state.battle.calm ? [] : null;
  // daily31: with no Drowned up and nothing coming (the calm first turn) no line can help or
  // hit, and the search, which only stops early once something helps, ran its whole course for
  // nothing (the slowest Hint calls there were, 20 ms and more on a desktop). Skip to closing in.
  const quiet =
    base.drowned.size === 0 && risk === 0 && base.coming.hurt.size === 0 && !!state.battle.calm;
  const line = quiet ? null : search(rules, state, base, work, kept);
  const pick = line && helps(line, base) ? line : null;
  const seen = { out: false };
  const routed = kept ? routeBonus(rules, state, base, pick, kept, work, seen) : null;
  if (routed?.line) return { ...planOf(rules, state, base, routed.line), route: routed.route };
  if (routed?.route === 'hold')
    return {
      kind: 'safe',
      action: null,
      follow: null,
      risk,
      after: risk,
      kills: 0,
      idle: [],
      doomed: [],
      route: 'hold',
    };
  const out = seen.out ? { bonusOut: true } : null;
  if (pick) return { ...planOf(rules, state, base, pick), ...out };
  // Nothing helps this turn and nothing is threatened: close in, so the next turn can strike
  // (a hint that only ever says End turn stalls a boss fight; hint-only bot, still-pool).
  // First, though: a hero who can still hit something says so (teach5, critic4 #21).
  const hit = quiet ? null : strike(rules, state, base);
  if (hit) return { ...planOf(rules, state, base, hit), ...out };
  // Even with a hit nobody can stop, a hero who can close in safely says so rather than idle
  // (teach5, critic4 #21: "Nothing can stop that hit" with heroes unused and the boss up).
  const near = approach(rules, state, base);
  if (near) return { ...planOf(rules, state, base, near), approach: true, ...out };
  // Nothing helps: say why rather than go quiet.
  return {
    kind: risk > 0 ? 'helpless' : 'safe',
    action: null,
    follow: null,
    risk,
    after: risk,
    kills: 0,
    idle: [...base.free],
    doomed: doomedHeroes(rules, state),
    ...out,
  };
}

/**
 * guard35 (panel23j-a #1: "Wren and Osric: nothing useful left." then End turn's "2 can act", a
 * second tap on about 8 turns a session): the one meaning of "a hero with something useful to
 * do", shared by the Hint's line, End turn's confirm and the command line. A hero has something
 * useful exactly when the Hint would point at them: the plan is a step, and it is theirs. A plan
 * that is not a step (`safe`, `helpless`, a `hold`, the calm turn's "All set") says nobody has:
 * null. With no plan (no Hint here: Tempest, a bot, not the player's go) there is no verdict:
 * undefined, and callers keep their own reading.
 */
export function usefulHero(plan: HintPlan | null | undefined): string | null | undefined {
  if (plan == null) return undefined;
  if (plan.kind !== 'step' || !plan.action) return null;
  const a = plan.action;
  return a.type === 'move' || a.type === 'ability' ? a.unit : null;
}

/** hint32: the most Hint plans one outlook reads (a daily is 5 turns of some 7 plans). */
export const OUTLOOK_PLANS = 90;

/**
 * hint32 (panel23h-a #2, panel23h-b: "★ needs a water bolt: Hint plays safe" came on turn 2,
 * after the Hint had spent two heroes on dry kills): where following the Hint from `state` leads.
 * The calm first turn has no Drowned to judge, and a busy turn's planner often spends its work box
 * before it can say "no safe way" (`bonusOut`), so the first tap could not be honest about the
 * star. This plays the battle on a copy, every step the Hint's own and End turn when it has none,
 * and reads the result: true when that wins without the bonus goal, false when it earns it, null
 * when there is no kill goal to speak of, the battle is not won that way, or `OUTLOOK_PLANS`
 * plans did not reach the end. Counted in plans, never in time: the same answer on every device.
 */
export function hintOutlook(
  rules: RulesApi,
  state: GameState,
  prev: HintPlan | null = null,
): boolean | null {
  const run = outlookRun(rules, state, prev);
  while (!run.step());
  return run.result;
}

/**
 * gap33b: `hintOutlook` one plan at a time, so the battle scene can read it ahead in idle time
 * (after the Drowned turn, before the first Hint tap) and the tap finds it done. The steps are
 * the very loop `hintOutlook` runs, counted in plans: however it is sliced, the answer is the
 * same. `first` is the plan for `state` itself (with `prev`), the one a Hint tap there shows.
 */
export interface OutlookRun {
  readonly state: GameState;
  readonly prev: HintPlan | null;
  /** Take one step (one plan or one End turn); true once the answer is known. */
  step(): boolean;
  readonly done: boolean;
  /** The answer once `done` (see `hintOutlook`). */
  readonly result: boolean | null;
  /** The plan for `state` with `prev`, once the first step has run (undefined before). */
  readonly first: HintPlan | null | undefined;
}

export function outlookRun(
  rules: RulesApi,
  state: GameState,
  prev: HintPlan | null = null,
): OutlookRun {
  let s = state;
  let last = prev;
  let n = 0;
  let done = false;
  let result: boolean | null = null;
  let first: HintPlan | null | undefined;
  const finish = (r: boolean | null): boolean => {
    done = true;
    result = r;
    return true;
  };
  if (state.battle?.phase !== 'player' || !counting(state.battle)) finish(null);
  return {
    state,
    prev,
    get done() {
      return done;
    },
    get result() {
      return result;
    },
    get first() {
      return first;
    },
    step(): boolean {
      if (done) return true;
      if (n >= OUTLOOK_PLANS) return finish(null);
      n++;
      const b = s.battle;
      if (!b || b.phase === 'lost') return finish(null);
      if (b.phase === 'won') return finish(bonusChip(b) !== 'done');
      if (b.phase !== 'player') return finish(null);
      const plan = hintPlan(rules, s, last);
      if (first === undefined) first = plan;
      if (plan?.kind === 'step' && plan.action) {
        last = plan;
        s = rules.applyAction(s, plan.action).state;
      } else {
        const end = rules.legalActions(s).find((a) => a.type === 'endTurn');
        if (!end) return finish(null);
        last = null;
        s = rules.applyAction(s, end).state;
      }
      return n >= OUTLOOK_PLANS ? finish(null) : false;
    },
  };
}

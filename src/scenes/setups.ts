/**
 * hero29 (panels 23d and 23e: nobody ever lined up Gust's chasm drop, and the frozen Drowned's
 * shatter was found by luck): the picked hero's **set-ups**. Among the tiles the hero can walk to,
 * the ones from which their ability would land a signature move:
 *  - `drop`: the push sends a Drowned into a chasm (Gust's own kill, the fallKill goal's);
 *  - `shatter`: the hit lands on a frozen Drowned (Rime's combo: freeze, then shatter for more).
 * hero30 (six panels with the Hero axis under 8: only Osric's drop and Hesper's follow-up had a
 * tile to plan around; "Wren sweeps tiles a lot because Bolt targets only show after moving")
 * gives the other two heroes their own:
 *  - `sink`: Wren's Bolt from there sinks a Drowned (or more of them than it can from where she
 *    stands), so her kill is a tile to walk to, not a sweep of the board;
 *  - `guard`: Hesper's Rime from there freezes a Drowned that would otherwise hit a house this
 *    turn (a frozen Drowned skips its attack), read from the rules' own end-of-turn forecast.
 * The board marks those tiles and the help line names them, so the move is planned, not stumbled
 * on. `comboOf` reads the drop and the shatter from one action's events.
 *
 * Pure: every set-up is the rules' own preview of the move and then the ability, so a marked tile
 * does what its mark says (the board tells the truth).
 */
import type {
  AbilityId,
  Action,
  Coord,
  Dir,
  GameEvent,
  GameState,
  RulesApi,
  UnitId,
} from '../rules/types';

export type SetupKind = 'drop' | 'sink' | 'guard' | 'shatter';

/** Which set-up a tile shows when it sets several up, and which the help line names: best first. */
const RANK: Record<SetupKind, number> = { drop: 0, sink: 1, guard: 2, shatter: 3 };

/** One walkable tile that sets a signature move up. */
export interface Setup {
  /** The tile to walk to. */
  x: number;
  y: number;
  kind: SetupKind;
  ability: AbilityId;
  /** The ability's target tile from there. */
  target: Coord;
  /** drop: where the Drowned stands now, the chasm tile it falls into, and the push's way. */
  from?: Coord;
  into?: Coord;
  dir?: Dir;
  /** sink: how many Drowned the one cast sinks. */
  n?: number;
}

type Sided = { id: UnitId; side: string };

/** How many Drowned one cast sinks. */
export function sinkCount(events: readonly GameEvent[]): number {
  let n = 0;
  for (const e of events) if (e.type === 'death' && e.side === 'drowned') n++;
  return n;
}

/**
 * What signature move an action's events land on the Drowned: a `drop` (a Drowned falls into a
 * chasm), else a `shatter` (a frozen Drowned takes the shatter's extra damage), else null. (A
 * `sink` and a `guard` need more than one cast's events: see `setupsFor`.)
 */
export function comboOf(units: readonly Sided[], events: readonly GameEvent[]): SetupKind | null {
  const drowned = (id: UnitId) => units.find((u) => u.id === id)?.side === 'drowned';
  let shatter = false;
  for (const e of events) {
    if (e.type === 'fall' && drowned(e.unit)) return 'drop';
    if (e.type === 'damage' && e.amount > 0 && e.mods.includes('shatter') && drowned(e.unit))
      shatter = true;
  }
  return shatter ? 'shatter' : null;
}

/** How many houses the events hit. */
function houseHits(events: readonly GameEvent[]): number {
  let n = 0;
  for (const e of events) if (e.type === 'houseHit') n++;
  return n;
}

/** Could any set-up exist at all? No Drowned, or the hero has moved or acted: skip the search. */
function worthLooking(state: GameState, unit: UnitId): boolean {
  const b = state.battle;
  if (!b || b.phase !== 'player') return false;
  const u = b.units.find((x) => x.id === unit);
  if (!u || u.side !== 'wright' || u.moved || u.acted || u.frozen) return false;
  const foes = b.units.filter((x) => x.side === 'drowned' && x.hp > 0);
  return foes.length > 0;
}

/**
 * The picked hero's set-ups: each legal move of `unit` whose tile lets one of their abilities
 * drop a Drowned into a chasm, sink one with Bolt, freeze one off a house or shatter a frozen one,
 * and that hurts no house and no hero doing it. One per tile (the best by `RANK`). Empty once the
 * hero has moved or acted: from where they stand, the peek chips already say what each hit does.
 * A `guard` is only looked for with `forecastTurn` given, and only while a house is in danger.
 */
export function setupsFor(
  rules: Pick<RulesApi, 'previewAction' | 'legalActions'> & Partial<Pick<RulesApi, 'forecastTurn'>>,
  state: GameState,
  legal: readonly Action[],
  unit: UnitId,
): Setup[] {
  if (!worthLooking(state, unit)) return [];
  const units = state.battle?.units ?? [];
  // From where the hero stands the peek chips speak: a combo already in reach needs no walk.
  const here = new Set<SetupKind>();
  const calm = state.battle?.calm === true;
  const forecast = rules.forecastTurn;
  // A guard is worth the forecasts only while the Drowned are about to hit a house.
  const danger = forecast ? houseHits(forecast(state).events) > 0 : false;
  /** Does this cast freeze a Drowned and so spare a house the turn would otherwise cost? */
  const guards = (before: GameState, after: GameState, ev: readonly GameEvent[]): boolean => {
    if (!forecast || !danger) return false;
    if (
      !ev.some((e) => e.type === 'freeze' && units.find((u) => u.id === e.unit)?.side === 'drowned')
    )
      return false;
    return houseHits(forecast(after).events) < houseHits(forecast(before).events);
  };
  /** A cast that costs a heart or hurts a hero is never a set-up: a marked tile means "good". */
  const clean = (ev: readonly GameEvent[]): boolean => {
    for (const e of ev) {
      if (e.type === 'houseHit' || e.type === 'wrightDown') return false;
      if (
        e.type === 'damage' &&
        e.amount > 0 &&
        units.find((u) => u.id === e.unit)?.side === 'wright'
      )
        return false;
    }
    return true;
  };
  // The most Drowned a clean Bolt sinks from where the hero stands: a tile must beat it.
  let sunkHere = 0;
  for (const a of legal) {
    if (a.type !== 'ability' || a.unit !== unit) continue;
    const p = rules.previewAction(state, a);
    const k = comboOf(units, p.events) ?? (guards(state, p.state, p.events) ? 'guard' : null);
    if (k) here.add(k);
    if (a.ability === 'bolt' && clean(p.events)) sunkHere = Math.max(sunkHere, sinkCount(p.events));
  }
  const out: Setup[] = [];
  for (const m of legal) {
    if (m.type !== 'move' || m.unit !== unit) continue;
    const moved = rules.previewAction(state, m).state;
    let best: Setup | null = null;
    for (const a of rules.legalActions(moved)) {
      if (a.type !== 'ability' || a.unit !== unit) continue;
      const cast = rules.previewAction(moved, a);
      const ev = cast.events;
      let kind = comboOf(units, ev);
      if (kind && here.has(kind)) kind = null;
      const sunk = a.ability === 'bolt' ? sinkCount(ev) : 0;
      // Not on a calm practice turn: its Drowned is there for one hero's lesson, not for Bolt.
      if (!kind && sunk > sunkHere && !calm) kind = 'sink';
      // A shatter that also saves a house is still a shatter; a plain freeze that saves one guards.
      if (!kind && !here.has('guard') && (!best || RANK[best.kind] > RANK.guard))
        kind = guards(moved, cast.state, ev) ? 'guard' : null;
      if (!kind) continue;
      // The best kind a tile sets up; of two sinks, the one that sinks more.
      if (best && (RANK[best.kind] < RANK[kind] || (best.kind === kind && (best.n ?? 0) >= sunk)))
        continue;
      if (!clean(ev)) continue;
      best = { x: m.x, y: m.y, kind, ability: a.ability, target: { x: a.x, y: a.y } };
      if (kind === 'sink') best.n = sunk;
      if (kind === 'drop') {
        const fall = ev.find((e) => e.type === 'fall');
        const push = ev.find(
          (e) => e.type === 'push' && fall?.type === 'fall' && e.unit === fall.unit,
        );
        if (fall?.type === 'fall' && push?.type === 'push') {
          best.from = { x: push.from.x, y: push.from.y };
          best.into = { x: fall.at.x, y: fall.at.y };
          best.dir = push.dir;
        }
      }
    }
    if (best) out.push(best);
  }
  return out;
}

/** The kind the help line names: the best any tile sets up (drop, sink, guard, shatter). */
export function setupKind(setups: readonly Setup[]): SetupKind | null {
  let best: SetupKind | null = null;
  for (const s of setups) if (best === null || RANK[s.kind] < RANK[best]) best = s.kind;
  return best;
}

/** The board's marks for a set of set-ups: the tiles, and each drop's throw once (deduped). */
export function setupMarks(setups: readonly Setup[]): {
  tiles: { x: number; y: number; kind: 'drop' | 'shatter' }[];
  throws: { from: Coord; into: Coord }[];
} {
  const throws: { from: Coord; into: Coord }[] = [];
  for (const s of setups) {
    if (s.kind !== 'drop' || !s.from || !s.into) continue;
    const { from, into } = s;
    if (
      throws.some(
        (w) =>
          w.from.x === from.x && w.from.y === from.y && w.into.x === into.x && w.into.y === into.y,
      )
    )
      continue;
    throws.push({ from, into });
  }
  // Two colours, one per reading: gold for a kill to line up (drop, sink), ice blue for Rime's
  // (guard, shatter). The help line says which.
  return {
    tiles: setups.map(({ x, y, kind }) => ({
      x,
      y,
      kind: kind === 'drop' || kind === 'sink' ? ('drop' as const) : ('shatter' as const),
    })),
    throws,
  };
}

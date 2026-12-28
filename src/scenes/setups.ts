/**
 * hero29 (panels 23d and 23e: nobody ever lined up Gust's chasm drop, and the frozen Drowned's
 * shatter was found by luck): the picked hero's **set-ups**. Among the tiles the hero can walk to,
 * the ones from which their ability would land a signature move:
 *  - `drop`: the push sends a Drowned into a chasm (Gust's own kill, the fallKill goal's);
 *  - `shatter`: the hit lands on a frozen Drowned (Rime's combo: freeze, then shatter for more).
 * The board marks those tiles and the help line names them, so the move is planned, not stumbled
 * on. `comboOf` reads the same two from one action's events (the peek chip's "Drops").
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

export type SetupKind = 'drop' | 'shatter';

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
}

type Sided = { id: UnitId; side: string };

/**
 * What signature move an action's events land on the Drowned: a `drop` (a Drowned falls into a
 * chasm), else a `shatter` (a frozen Drowned takes the shatter's extra damage), else null.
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

/** Could any set-up exist at all? No chasm and nothing frozen: skip the search. */
function worthLooking(state: GameState, unit: UnitId): boolean {
  const b = state.battle;
  if (!b || b.phase !== 'player') return false;
  const u = b.units.find((x) => x.id === unit);
  if (!u || u.side !== 'wright' || u.moved || u.acted || u.frozen) return false;
  const foes = b.units.filter((x) => x.side === 'drowned' && x.hp > 0);
  if (foes.length === 0) return false;
  return foes.some((x) => x.frozen) || b.tiles.some((t) => t.kind === 'chasm');
}

/**
 * The picked hero's set-ups: each legal move of `unit` whose tile lets one of their abilities
 * drop a Drowned into a chasm or shatter a frozen one, and that hurts no house and no hero doing
 * it. One per tile (a drop before a shatter). Empty once the hero has moved or acted: from where
 * they stand, the peek chips already say what each hit does.
 */
export function setupsFor(
  rules: Pick<RulesApi, 'previewAction' | 'legalActions'>,
  state: GameState,
  legal: readonly Action[],
  unit: UnitId,
): Setup[] {
  if (!worthLooking(state, unit)) return [];
  const units = state.battle?.units ?? [];
  // From where the hero stands the peek chips speak: a combo already in reach needs no walk.
  const here = new Set<SetupKind>();
  for (const a of legal) {
    if (a.type !== 'ability' || a.unit !== unit) continue;
    const k = comboOf(units, rules.previewAction(state, a).events);
    if (k) here.add(k);
  }
  const out: Setup[] = [];
  for (const m of legal) {
    if (m.type !== 'move' || m.unit !== unit) continue;
    const moved = rules.previewAction(state, m).state;
    let best: Setup | null = null;
    for (const a of rules.legalActions(moved)) {
      if (a.type !== 'ability' || a.unit !== unit) continue;
      const ev = rules.previewAction(moved, a).events;
      const kind = comboOf(units, ev);
      if (!kind || here.has(kind) || (best && (best.kind === 'drop' || kind === 'shatter')))
        continue;
      // Never mark a tile whose move costs a heart or hurts a hero: gold means "good".
      if (ev.some((e) => e.type === 'houseHit' || e.type === 'wrightDown')) continue;
      if (
        ev.some(
          (e) =>
            e.type === 'damage' &&
            e.amount > 0 &&
            units.find((u) => u.id === e.unit)?.side === 'wright',
        )
      )
        continue;
      best = { x: m.x, y: m.y, kind, ability: a.ability, target: { x: a.x, y: a.y } };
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

/** The kind the help line names: a drop if any tile sets one up, else a shatter, else null. */
export function setupKind(setups: readonly Setup[]): SetupKind | null {
  if (setups.some((s) => s.kind === 'drop')) return 'drop';
  return setups.length > 0 ? 'shatter' : null;
}

/** The board's marks for a set of set-ups: the tiles, and each drop's throw once (deduped). */
export function setupMarks(setups: readonly Setup[]): {
  tiles: { x: number; y: number; kind: SetupKind }[];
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
  return { tiles: setups.map(({ x, y, kind }) => ({ x, y, kind })), throws };
}

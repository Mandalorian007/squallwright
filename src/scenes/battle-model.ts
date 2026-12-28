/**
 * The battle scene's input model: pure functions over the state and the legal actions, with no
 * DOM, engine or timing. The scene asks this module what a tap means; it never builds an action
 * itself, so every action it dispatches is one `controller.legal()` listed (CLAUDE.md: "the
 * board tells the truth"; architecture §3 C2: an illegal action is a bug).
 */
import { t } from '../content/copy';
import { heroOf } from '../content/registry';
import type { Pick } from '../game/view';
import { wrightsStack } from '../render/stack';
import { SPAWN_BLOCK_DAMAGE } from '../rules/drowned';
import type {
  AbilityId,
  Action,
  Coord,
  GameEvent,
  GameState,
  Preview,
  Unit,
  UnitId,
} from '../rules/types';
import { theUnit, unitShort } from '../ui/words';

/** C10 (docs/architecture.md §5), exactly. The scene talks to the controller through this. */
export interface Controller {
  readonly state: GameState;
  dispatch(action: Action): GameEvent[];
  preview(action: Action): Preview;
  forecast(): Preview;
  legal(): Action[];
  canUndoMove(unit: UnitId): boolean;
  subscribe(fn: (events: GameEvent[], state: GameState) => void): () => void;
}

/**
 * What the player has picked so far. `armed`: an ability target waiting for its second tap (touch),
 * or a step the Hint set up (a move there is one tap on its glow, taps2).
 */
export interface Selection {
  unit: UnitId | null;
  ability: AbilityId | null;
  armed: Action | null;
  /** True when `settle` chose the ability, not the player: a tap on another wright selects it. */
  auto?: boolean;
}

export const NO_SELECTION: Selection = Object.freeze({ unit: null, ability: null, armed: null });

export type Device = 'mouse' | 'touch' | 'pen';

/** What a tap means. The scene applies it. */
export type TapResult =
  /** The selection changed (select, deselect, cancel an ability). */
  | { kind: 'select'; sel: Selection; cue: 'select' | 'cancel' }
  /**
   * A tap the aimed ability cannot reach, or (`ability: null`, input3) an empty tile the picked
   * wright cannot walk to: nothing changes, and the scene says why. `on`: the unit tapped, if
   * any. `why` (input12): `unlit`, an empty tile or the sea the aimed ability can't take: the
   * aim holds (a waiting target too) and the scene says "Pick a lit tile".
   */
  | { kind: 'miss'; ability: AbilityId | null; on?: UnitId; why?: 'unlit' }
  /** Touch first tap on an ability target: show its preview and wait for a second tap. */
  | { kind: 'arm'; sel: Selection; action: Action }
  /** Do it. `sel` is the selection after the action resolves. */
  | { kind: 'dispatch'; action: Action; sel: Selection }
  /** Show what is there (a Drowned, a tile). The selection is kept. */
  | { kind: 'inspect'; pick: Pick }
  | { kind: 'none' };

export const actionKey = (a: Action): string => JSON.stringify(a);

export const sameAction = (a: Action | null, b: Action | null): boolean =>
  a !== null && b !== null && actionKey(a) === actionKey(b);

export function unitById(state: GameState, id: UnitId | null): Unit | undefined {
  if (id === null) return undefined;
  return state.battle?.units.find((u) => u.id === id);
}

/** The unit standing on (x, y), size-2 footprints included. */
export function unitOn(state: GameState, x: number, y: number): Unit | undefined {
  return state.battle?.units.find(
    (u) => x >= u.x && x < u.x + u.size && y >= u.y && y < u.y + u.size,
  );
}

/** Where `unit` may move (or, in the deploy phase, be placed). Canonical order. */
export function reachOf(legal: readonly Action[], unit: UnitId): Coord[] {
  const out: Coord[] = [];
  for (const a of legal) {
    if ((a.type === 'move' || a.type === 'deploy') && a.unit === unit) out.push({ x: a.x, y: a.y });
  }
  return out;
}

/** The tiles `unit` may aim `ability` at. */
export function targetsOf(legal: readonly Action[], unit: UnitId, ability: AbilityId): Coord[] {
  const out: Coord[] = [];
  for (const a of legal) {
    if (a.type === 'ability' && a.unit === unit && a.ability === ability) {
      out.push({ x: a.x, y: a.y });
    }
  }
  return out;
}

/** Abilities `unit` can use right now (at least one legal target), in legal order. */
export function abilitiesOf(legal: readonly Action[], unit: UnitId): AbilityId[] {
  const out: AbilityId[] = [];
  for (const a of legal) {
    if (a.type === 'ability' && a.unit === unit && !out.includes(a.ability)) out.push(a.ability);
  }
  return out;
}

/** The legal move or deploy of `unit` to (x, y), if there is one. */
export function moveTo(legal: readonly Action[], unit: UnitId, x: number, y: number) {
  return legal.find(
    (a) => (a.type === 'move' || a.type === 'deploy') && a.unit === unit && a.x === x && a.y === y,
  );
}

export function abilityAt(
  legal: readonly Action[],
  unit: UnitId,
  ability: AbilityId,
  x: number,
  y: number,
) {
  return legal.find(
    (a) =>
      a.type === 'ability' && a.unit === unit && a.ability === ability && a.x === x && a.y === y,
  );
}

/**
 * The legal `ability` of `unit` aimed at the unit `on`. A pick names a unit by its origin tile,
 * but a size-2 boss stands on four, and a wright lined up with its far row or column has its
 * legal targets there and none at the origin. So: the origin when that is legal, else the
 * footprint tile that is, in reading order. (Every footprint tile hits the boss the same way.)
 */
export function abilityOn(legal: readonly Action[], unit: UnitId, ability: AbilityId, on: Unit) {
  for (let dy = 0; dy < on.size; dy++) {
    for (let dx = 0; dx < on.size; dx++) {
      const a = abilityAt(legal, unit, ability, on.x + dx, on.y + dy);
      if (a) return a;
    }
  }
  return undefined;
}

/** The legal action of this exact shape, or undefined (never build one that isn't listed). */
export function findLegal(legal: readonly Action[], action: Action): Action | undefined {
  const k = actionKey(action);
  return legal.find((a) => actionKey(a) === k);
}

/**
 * The selection the scene should hold for a wright with nothing else chosen: once it can no
 * longer move and it has exactly one usable ability, that ability is picked for it, so a moved
 * Wren is one tap from her Bolt.
 */
export function settle(legal: readonly Action[], sel: Selection): Selection {
  if (sel.unit === null) return NO_SELECTION;
  if (sel.ability !== null) {
    // An ability with no targets left (it acted, it froze) falls back to the bare unit.
    if (targetsOf(legal, sel.unit, sel.ability).length === 0) {
      return { unit: sel.unit, ability: null, armed: null };
    }
    // An ability the game picked holds only while the wright cannot move: undo the move and
    // the wright is back to choosing a tile (input2).
    if (sel.auto && reachOf(legal, sel.unit).length > 0) {
      return { unit: sel.unit, ability: null, armed: null };
    }
    return sel;
  }
  if (reachOf(legal, sel.unit).length > 0) return sel;
  const abilities = abilitiesOf(legal, sel.unit);
  if (abilities.length === 1) {
    return { unit: sel.unit, ability: abilities[0]!, armed: null, auto: true };
  }
  return sel;
}

const select = (unit: UnitId | null, ability: AbilityId | null = null): Selection =>
  unit === null ? NO_SELECTION : { unit, ability, armed: null };

/**
 * D-032 tap the target directly: with a wright picked and no ability aimed, a tap on a Drowned
 * that exactly one of her abilities can hit from here means that ability on it (no ability
 * chip first). Two or more would be a guess, so none. Touch still previews before it fires.
 */
export function directAbility(
  legal: readonly Action[],
  unit: UnitId,
  on: Unit,
): Action | undefined {
  if (on.side !== 'drowned') return undefined;
  let found: Action | undefined;
  for (const ability of abilitiesOf(legal, unit)) {
    const a = abilityOn(legal, unit, ability, on);
    if (!a) continue;
    if (found) return undefined;
    found = a;
  }
  return found;
}

/** What stays selected once `action` is done: the wright after a move, nothing otherwise. */
export function selectionAfter(action: Action): Selection {
  return action.type === 'move' ? select(action.unit) : NO_SELECTION;
}

/**
 * A tap on the board. `pick` is what lies under the finger (null: the sea or the sky); touch
 * taps need two taps on the same target to act (design: "the first tap previews, the second
 * confirms"); a mouse click acts at once, because hovering already showed the preview.
 */
export function resolveTap(
  state: GameState,
  legal: readonly Action[],
  sel: Selection,
  pick: Pick | null,
  device: Device,
  chip: { x: number; y: number; ability: string } | null = null,
): TapResult {
  const b = state.battle;
  if (!b || (b.phase !== 'player' && b.phase !== 'deploy')) return { kind: 'none' };
  if (pick === null) {
    if (sel.unit === null) return { kind: 'none' };
    // input12 (critic11 P1): an aim (an ability, or a waiting move) is only dropped by Cancel,
    // the ability again, or the aiming wright; a stray tap on the sea keeps it and says so.
    if (sel.ability !== null) return { kind: 'miss', ability: sel.ability, why: 'unlit' };
    if (sel.armed) return { kind: 'miss', ability: null };
    return { kind: 'select', sel: NO_SELECTION, cue: 'cancel' };
  }
  const there = pick.kind === 'unit' ? unitById(state, pick.unit) : unitOn(state, pick.x, pick.y);
  const tile =
    there && pick.kind === 'unit' ? { x: there.x, y: there.y } : { x: pick.x, y: pick.y };
  const own = there?.side === 'wright' ? there : undefined;

  const act = (action: Action, after: Selection): TapResult =>
    // A deploy places a wright at once, and a move commits on one tap (taps2, D-032: Undo is
    // unlimited). Only an ability previews on a touch first tap.
    device === 'touch' && action.type === 'ability' && !sameAction(sel.armed, action)
      ? { kind: 'arm', sel: { ...sel, armed: action }, action }
      : { kind: 'dispatch', action, sel: after };

  if (sel.unit !== null && sel.ability !== null) {
    // truth18 (casual 24-zapice, 91-bzap2: "Bolt: tap “Kills”" then "No effect"): the chip sits
    // beside its target, so with the ability picked the tile under the finger was the target's
    // neighbour (an empty tile Bolt can zap). A chip is its target, whatever lies under it.
    if (chip && chip.ability === sel.ability) {
      const c = abilityAt(legal, sel.unit, sel.ability, chip.x, chip.y);
      if (c) return act(c, selectionAfter(c));
    }
    // An ability the game picked never swallows a tap on another wright: that changes who acts.
    if (sel.auto && own && own.id !== sel.unit && !sel.armed) {
      return { kind: 'select', sel: select(own.id), cue: 'select' };
    }
    const a =
      abilityAt(legal, sel.unit, sel.ability, tile.x, tile.y) ??
      (there && pick.kind === 'unit' ? abilityOn(legal, sel.unit, sel.ability, there) : undefined);
    if (a) return act(a, selectionAfter(a));
    // input12 (critic11 P1, replaces hud5's "Cancel first"): another wright that isn't a target
    // of the aim switches to her, the aim dropped cleanly. (One that is a target, a friendly
    // hurl, was taken just above.)
    if (own && own.id !== sel.unit) return { kind: 'select', sel: select(own.id), cue: 'select' };
    // A unit out of reach (a Drowned, a house-bound boss): say why, and keep any waiting target.
    if (there && !own) return { kind: 'miss', ability: sel.ability, on: there.id };
    // The aiming wright itself steps back to the bare wright (one level of cancel).
    if (own) return { kind: 'select', sel: select(sel.unit), cue: 'cancel' };
    // Any other tile is unlit: the aim holds, a waiting target too, and the scene says so
    // (input12: an unlit tap used to drop the target without a word).
    return { kind: 'miss', ability: sel.ability, why: 'unlit' };
  }

  if (sel.unit !== null) {
    // truth15 (ITB critic shot 38z: a tap on the "Kills" chip walked Wren onto the tile under
    // it): a tap on a target's chip is a tap on that target, the attack, before any move. It
    // previews first, as a direct tap on the Drowned does.
    if (chip) {
      const c = abilityAt(legal, sel.unit, chip.ability as AbilityId, chip.x, chip.y);
      if (c?.type === 'ability') {
        return { kind: 'arm', sel: { unit: sel.unit, ability: c.ability, armed: c }, action: c };
      }
    }
    const a = moveTo(legal, sel.unit, tile.x, tile.y);
    if (a) return act(a, selectionAfter(a));
    if (own) {
      if (own.id === sel.unit) return { kind: 'select', sel: NO_SELECTION, cue: 'cancel' };
      return { kind: 'select', sel: select(own.id), cue: 'select' };
    }
    // D-032: a Drowned one ability can hit is aimed at directly (the chip step is skipped).
    if (there) {
      const direct = directAbility(legal, sel.unit, there);
      // It always previews first, mouse too: the player never picked the ability, so a stray
      // click must not fire it (and a hit on a house waits for Confirm, D-032).
      if (direct && direct.type === 'ability') {
        return {
          kind: 'arm',
          sel: { unit: sel.unit, ability: direct.ability, armed: direct },
          action: direct,
        };
      }
    }
    if (there) return { kind: 'inspect', pick };
    // A miss while the Hint's move is set up keeps it set up and says so (input12).
    if (sel.armed) return { kind: 'miss', ability: null };
    // An unlit tile, and the wright still has something to do: keep them and say why (input3:
    // the wright used to drop without a word). A spent wright lets go, as before.
    if (reachOf(legal, sel.unit).length > 0 || abilitiesOf(legal, sel.unit).length > 0) {
      return { kind: 'miss', ability: null };
    }
    return { kind: 'select', sel: NO_SELECTION, cue: 'cancel' };
  }

  if (own) return { kind: 'select', sel: select(own.id), cue: 'select' };
  return { kind: 'inspect', pick };
}

/** An ability's reach, as content gives it (`minRange`..`maxRange`, in one of the 4 lines). */
export interface AbilityRange {
  min: number;
  max: number;
}

/**
 * Why `unit`'s `ability` can't be aimed at any of `tiles` (a unit's footprint, or one tile), in
 * a few words for the help line (hud5): "not in a line", "out of range (4)", "too close (2 to
 * 3)", or, in reach but refused by the rules, why: Gust, Rime and Draft take the first thing in
 * their line, so a nearer one blocks the line (polish11, critic10; "the beetle in the way takes
 * the gust first"; rime17: "the beetle is first in line"); an empty tile is "nothing to freeze
 * there" or "nothing to hurl there".
 */
export function reachWhy(
  state: GameState,
  unit: UnitId,
  ability: AbilityId,
  tiles: readonly Coord[],
  range: AbilityRange,
): string {
  return reachReason(state, unit, ability, tiles, range).text;
}

/**
 * Which reason `reachWhy` gives, as a code (copykeys2): `refusalLine` picks its sentence by the
 * code, so rewording a `model.why.*` line in text.json never changes which sentence shows.
 */
export type ReachCode =
  | 'notInLine'
  | 'outOfRange'
  | 'tooClose'
  | 'firstInLine'
  | 'inTheWay'
  | 'nothingToFreeze'
  | 'nothingToHurl'
  | 'refused'
  | 'blocked';

/** A reach refusal: its code and its words (`reachWhy`'s text). */
export interface ReachReason {
  code: ReachCode;
  text: string;
}

/** `reachWhy` with its reason code. */
export function reachReason(
  state: GameState,
  unit: UnitId,
  ability: AbilityId,
  tiles: readonly Coord[],
  range: AbilityRange,
): ReachReason {
  const why = (code: ReachCode, text: string): ReachReason => ({ code, text });
  const u = unitById(state, unit);
  if (!u || tiles.length === 0) return why('blocked', 'blocked');
  // The in-line tile nearest the reach: in range beats too far beats too close.
  const off = (d: number) =>
    d > range.max ? d - range.max : d < range.min ? range.min - d + 0.5 : 0;
  let best = Number.POSITIVE_INFINITY;
  let to: Coord | null = null;
  for (const t of tiles) {
    if (t.x !== u.x && t.y !== u.y) continue;
    const d = Math.abs(t.x - u.x) + Math.abs(t.y - u.y);
    if (best === Number.POSITIVE_INFINITY || off(d) < off(best)) {
      best = d;
      to = t;
    }
  }
  if (best === Number.POSITIVE_INFINITY || !to) return why('notInLine', t('model.why.notInLine'));
  if (best > range.max) return why('outOfRange', t('model.why.outOfRange', { max: range.max }));
  if (best < range.min) {
    const span =
      range.min === range.max
        ? `${range.min}`
        : t('model.range', { min: range.min, max: range.max });
    return why('tooClose', t('model.why.tooClose', { range: span }));
  }
  // kit17: Rime, the hurl and Draft all take the first unit of any side (rime17: a hero in the
  // way is frozen, or, if it can't be, blocks the line). Water and terrain let them through.
  if (ability === 'rime' || ability === 'draft' || ability === 'gust') {
    const block = blockerOf(state, u, to, false);
    if (block) {
      if (ability === 'rime') return why('firstInLine', t('model.why.firstInLine', { who: block }));
      return why(
        'inTheWay',
        t(ability === 'gust' ? 'model.why.inTheWayGust' : 'model.why.inTheWayPull', { who: block }),
      );
    }
  }
  if (ability === 'rime') {
    const refused = rimeRefusal(state, u, to);
    return refused !== null
      ? why('refused', refused)
      : why('nothingToFreeze', t('model.why.nothingToFreeze'));
  }
  if (ability === 'gust') return why('nothingToHurl', t('model.why.nothingToHurl'));
  return why('blocked', 'blocked');
}

/**
 * truth18: the first refused Drowned in Rime's four lines (1–4 ahead, R-4.4k), in words, or null.
 */
function lanceRefusal(state: GameState, u: Unit): string | null {
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    for (let k = 1; k <= 4; k++) {
      const v = unitOn(state, u.x + dx * k, u.y + dy * k);
      if (!v || v.id === u.id) continue;
      if (v.side !== 'drowned') break;
      const why = rimeRefusal(state, u, { x: u.x + dx * k, y: u.y + dy * k });
      if (why) return why;
      break;
    }
  }
  return null;
}

/**
 * truth18 (panel 17: Rime "just didn't work" on the boss): why the lance won't take the unit at
 * `to`, first in line (lanceFreezable, R-4.4k): it is frozen already, under water, or a boss (the
 * Anchor's chain is the one boss the ice takes, and then it is legal, so never asked here).
 * null when no unit stands there.
 */
export function rimeRefusal(state: GameState, u: Unit, to: Coord): string | null {
  const b = state.battle;
  const v = unitOn(state, to.x, to.y);
  if (!b || !v || v.id === u.id) return null;
  const short = unitShort(v.def);
  // guard35: a name with its own article keeps it ("la draga", never "el la draga").
  const name = v.side === 'wright' ? short : theUnit(short);
  if (v.frozen) return t('model.why.frozen', { who: name });
  if (v.submerged) return t('model.why.underWater', { who: name });
  const boss =
    v.side === 'drowned' &&
    (v.size === 2 || (b.kind !== 'battle' && !b.enemyPool.some((p) => p.def === v.def)));
  if (boss) return t('model.why.boss');
  return null;
}

/**
 * The first thing on the straight line from `u` to `to` (both ends left out) that takes a
 * first-in-line ability: any unit, or only a Drowned when `drownedOnly` (kit17: no caller now). In plain
 * words ("the shellback", "Osric"), or null when the line is clear.
 */
function blockerOf(state: GameState, u: Unit, to: Coord, drownedOnly: boolean): string | null {
  const b = state.battle;
  if (!b) return null;
  const dx = Math.sign(to.x - u.x);
  const dy = Math.sign(to.y - u.y);
  const n = Math.abs(to.x - u.x) + Math.abs(to.y - u.y);
  for (let k = 1; k < n; k++) {
    const x = u.x + dx * k;
    const y = u.y + dy * k;
    const v = unitOn(state, x, y);
    if (v && v.id !== u.id && (!drownedOnly || v.side === 'drowned')) {
      const name = unitShort(v.def);
      return v.side === 'wright' ? name : theUnit(name);
    }
  }
  return null;
}

/**
 * The target tile to flash when a tap misses (refine2 #2: "tapping an unreachable enemy flashes
 * the nearest working tile"): of `unit`'s `ability` targets, one whose action touches `on` (the
 * Drowned tapped) when `touches` says so, else the one nearest the tapped tiles. null: no target.
 */
export function nearestTarget(
  legal: readonly Action[],
  unit: UnitId,
  ability: AbilityId,
  near: readonly Coord[],
  touches?: (a: Action) => boolean,
): Coord | null {
  let best: Coord | null = null;
  let bestKey = Number.POSITIVE_INFINITY;
  for (const a of legal) {
    if (a.type !== 'ability' || a.unit !== unit || a.ability !== ability) continue;
    let d = Number.POSITIVE_INFINITY;
    for (const t of near) d = Math.min(d, Math.abs(t.x - a.x) + Math.abs(t.y - a.y));
    if (!Number.isFinite(d)) d = 0;
    // A target that does something to the tapped Drowned always beats one that merely sits near.
    const key = (touches?.(a) ? 0 : 1000) + d;
    if (key < bestKey) {
      bestKey = key;
      best = { x: a.x, y: a.y };
    }
  }
  return best;
}

/**
 * The aim line: the ability's one name, its verb and its straight-line reach, then what to tap
 * ("Bolt zaps in a straight line, 1-4 tiles. Tap a lit tile."). Taught every time an ability is
 * picked, so the rule is never a surprise ("Can't reach: not in a line").
 */
export function aimLine(
  name: string,
  _ability: AbilityId,
  range: AbilityRange | null,
  who: string,
  tap: string,
  foesOnly = false,
): string {
  // flow15: at most 10 words, present tense, naming only what is on screen. guide17: the hero's
  // name leads and the ability's second ("Bolt" alone read as a fourth hero).
  const span = (r: AbilityRange) =>
    r.min === r.max ? `${r.min}` : t('model.reach.span', { min: r.min, max: r.max });
  const reach = !range
    ? t('model.reach.line')
    : range.max <= 1
      ? t('model.reach.next')
      : t('model.reach.tiles', { range: span(range) });
  const target = foesOnly ? t('model.aimFoes') : t('model.aimTile');
  return t('model.aim', { who, name, reach, tap, target });
}

/**
 * onboard13 (audit #10: "Tap a lit tile" with nothing lit): every tile the aimed ability can
 * take is a Drowned (Rime's lance only aims at Drowned). The board marks those Drowned with a
 * chip, not a lit tile, so the line says "a marked Drowned". tidy18: targets on our own heroes
 * are left out (Gust and Rime take the first unit, a hero too), so Gust reads "a marked
 * Drowned" everywhere it has one, as the tutorial's throw line does; Bolt (tiles) stays "a lit
 * tile".
 */
export function aimsFoesOnly(
  state: GameState,
  legal: readonly Action[],
  unit: UnitId,
  ability: AbilityId,
): boolean {
  const b = state.battle;
  if (!b) return false;
  let any = false;
  const on = (a: { x: number; y: number }, side: 'drowned' | 'wright') =>
    b.units.some(
      (u) =>
        u.side === side &&
        u.hp > 0 &&
        a.x >= u.x &&
        a.y >= u.y &&
        a.x < u.x + u.size &&
        a.y < u.y + u.size,
    );
  for (const a of legal) {
    if (a.type !== 'ability' || a.unit !== unit || a.ability !== ability) continue;
    // tidy18: Gust and Rime take a unit, never a bare tile. One that would take a fellow hero
    // (a nudge, a shield) doesn't make the line say "a lit tile": the player taps the Drowned.
    if (on(a, 'drowned')) any = true;
    else if (!on(a, 'wright')) return false;
  }
  return any;
}

/** The tile a hover or an armed tap points at, as the action it would be (or undefined). */
export function actionUnder(
  legal: readonly Action[],
  sel: Selection,
  state: GameState,
  pick: Pick | null,
): Action | undefined {
  if (pick === null || sel.unit === null) return undefined;
  const there = pick.kind === 'unit' ? unitById(state, pick.unit) : undefined;
  const x = there ? there.x : pick.x;
  const y = there ? there.y : pick.y;
  if (sel.ability !== null) {
    return (
      abilityAt(legal, sel.unit, sel.ability, x, y) ??
      (there ? abilityOn(legal, sel.unit, sel.ability, there) : undefined)
    );
  }
  // D-032: hovering a Drowned the picked wright can hit directly previews that hit.
  const on = there ?? unitOn(state, x, y);
  return moveTo(legal, sel.unit, x, y) ?? (on ? directAbility(legal, sel.unit, on) : undefined);
}

/**
 * An ability's whole reach, marked dim under its targets (rime1): every on-board tile in the 4
 * lines from `unit`, `range.min`..`range.max` away, less the targets themselves. An empty line
 * still shows where the ability reaches, so "nothing there" reads as a fact, not a bug.
 */
export function laneOf(
  state: GameState,
  unit: UnitId,
  range: AbilityRange,
  targets: readonly Coord[] = [],
): Coord[] {
  const u = unitById(state, unit);
  const b = state.battle;
  if (!u || !b) return [];
  const out: Coord[] = [];
  const steps = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ] as const;
  for (const [dx, dy] of steps) {
    for (let k = Math.max(1, range.min); k <= range.max; k++) {
      const x = u.x + dx * k;
      const y = u.y + dy * k;
      if (x < 0 || y < 0 || x >= b.width || y >= b.height) break;
      if (targets.some((t) => t.x === x && t.y === y)) continue;
      out.push({ x, y });
    }
  }
  return out;
}

/** Events that touch a unit: a hit, a push, a freeze, a fall or a death. */
const TOUCH = new Set<GameEvent['type']>([
  'damage',
  'death',
  'push',
  'pushResisted',
  'pushEdge',
  'fall',
  'eaten',
  'mired',
  'freeze',
]);

/**
 * Does a previewed action do anything to the Drowned (rime1): hit, push, freeze or kill one, or
 * block a spawn mark? Freezing your own Wren or bolting empty sand does not count.
 */
export function touchesFoe(state: GameState, events: readonly GameEvent[]): boolean {
  for (const e of events) {
    if (e.type === 'spawnBlocked') return true;
    if (!TOUCH.has(e.type) || !('unit' in e)) continue;
    const v = unitById(state, e.unit);
    if (v?.side === 'drowned') return true;
  }
  return false;
}

/**
 * The abilities of `unit` with at least one target that does something to the Drowned
 * (`touchesFoe` on its preview). An ability with targets that is not listed only touches
 * friends, houses or empty tiles from here: the HUD says so ("No Drowned in reach").
 */
export function foesOf(
  state: GameState,
  legal: readonly Action[],
  unit: UnitId,
  preview: (a: Action) => { events: readonly GameEvent[] },
): AbilityId[] {
  const out: AbilityId[] = [];
  for (const a of legal) {
    if (a.type !== 'ability' || a.unit !== unit || out.includes(a.ability)) continue;
    const ev = preview(a).events;
    // kit17: Rime's ice on a hero (a shield) is a use too, so the strip doesn't say "no Drowned".
    const shields = ev.some(
      (e) =>
        e.type === 'freeze' &&
        state.battle?.units.some((u) => u.id === e.unit && u.side === 'wright'),
    );
    if (touchesFoe(state, ev) || shields) out.push(a.ability);
  }
  return out;
}

/**
 * What `render.select` should draw for a selection. With `state` and `rangeOf`, an aimed
 * ability also gets its `lane`: the in-reach tiles that are not targets, drawn dim.
 */
export function highlightOf(
  legal: readonly Action[],
  sel: Selection,
  state?: GameState,
  rangeOf?: (a: AbilityId) => AbilityRange | null,
  pitch?: number,
) {
  if (sel.unit === null) return null;
  if (sel.ability !== null) {
    return aimHighlight(legal, sel.unit, sel.ability, state, rangeOf);
  }
  const reach = reachOf(legal, sel.unit);
  const crowded = state?.battle?.phase === 'deploy' ? crowdedOf(state, sel.unit, reach, pitch) : [];
  return {
    unit: sel.unit,
    reach,
    targets: [],
    ...(crowded.length > 0 ? { crowded } : {}),
  };
}

/**
 * Deploy tiles where `unit` would stand stacked with another wright on screen (polish1): one
 * would hide most of the other (`wrightsStack`, readable1). A placement onto a wright swaps the
 * two, so the swapped wright's new spot counts too. These are a soft warning, drawn dim, never
 * forbidden: a crowded start is still a legal one, and the hidden wright still shows through.
 */
export function crowdedOf(
  state: GameState,
  unit: UnitId,
  reach: readonly Coord[],
  pitch?: number,
): Coord[] {
  const ws = state.battle?.units.filter((u) => u.side === 'wright') ?? [];
  const me = ws.find((u) => u.id === unit);
  if (!me) return [];
  const out: Coord[] = [];
  for (const t of reach) {
    const swap = ws.find((u) => u.id !== unit && u.x === t.x && u.y === t.y);
    const at = (u: Unit): Coord =>
      u === me ? t : u === swap ? { x: me.x, y: me.y } : { x: u.x, y: u.y };
    let bad = false;
    for (const u of ws) {
      if (u === me) continue;
      if (wrightsStack(at(me), at(u), pitch)) bad = true;
      else if (swap && u !== swap && wrightsStack(at(swap), at(u), pitch)) bad = true;
      if (bad) break;
    }
    if (bad) out.push(t);
  }
  return out;
}

/** The first two wrights that stand stacked on screen, or null (polish1: the deploy help line). */
export function stackedPair(state: GameState, pitch?: number): [Unit, Unit] | null {
  const ws = state.battle?.units.filter((u) => u.side === 'wright') ?? [];
  for (let i = 0; i < ws.length; i++)
    for (let j = i + 1; j < ws.length; j++)
      if (wrightsStack(ws[i]!, ws[j]!, pitch)) return [ws[i]!, ws[j]!];
  return null;
}

/** An aimed (or hovered) ability's marks: its targets bright, the rest of its lines dim. */
export function aimHighlight(
  legal: readonly Action[],
  unit: UnitId,
  ability: AbilityId,
  state?: GameState,
  rangeOf?: (a: AbilityId) => AbilityRange | null,
) {
  const targets = targetsOf(legal, unit, ability);
  const range = state && rangeOf ? rangeOf(ability) : null;
  const lane = state && range ? laneOf(state, unit, range, targets) : [];
  return { unit, reach: [] as Coord[], targets, lane };
}

/** One step back, as Cancel and Back take it: the waiting tap, then the ability, then the wright. */
export function stepBack(legal: readonly Action[], sel: Selection): Selection {
  if (sel.unit === null) return NO_SELECTION;
  if (sel.armed) return { ...sel, armed: null };
  // An ability the player chose steps back to the bare wright, unless `settle` would only pick
  // it again (nothing else to choose): then the wright goes too.
  if (sel.ability !== null) {
    const bare = settle(legal, select(sel.unit));
    return bare.ability === null ? bare : NO_SELECTION;
  }
  return NO_SELECTION;
}

/**
 * Wrights with a legal move or ability left this turn. With `state` (refine2 #9), a wright that
 * has used its ability counts as done even if it may still step: that is what its card's tick
 * and the ready glow say, so the coach line never names a wright the cards show as done.
 */
export function canStillAct(legal: readonly Action[], state?: GameState): UnitId[] {
  const out: UnitId[] = [];
  for (const a of legal) {
    if ((a.type === 'move' || a.type === 'ability') && !out.includes(a.unit)) out.push(a.unit);
  }
  if (!state?.battle) return out;
  return out.filter((id) => {
    const u = unitById(state, id);
    return !u || (!u.acted && !u.frozen);
  });
}

/**
 * guide17: what the scene knows about each hero that the legal list alone can't say, so the
 * command line only ever points at a move that helps (scenes/guide-truth).
 */
export interface FlowTruth {
  /** The hero can do some good this turn, from here or after a move (`canHelp`). */
  helps?: (unit: UnitId) => boolean;
  /** The hero can do some good from where it stands (`helpsFromHere`). */
  helpsHere?: (unit: UnitId) => boolean;
  /** From here the hero's only hits on a Drowned also hit a house (`reachesFoeAtACost`). */
  costlyHere?: (unit: UnitId) => boolean;
  /** Heroes the end of the turn would hurt now (the end-turn forecast), with the damage. */
  hurt?: readonly { unit: UnitId; damage: number }[];
  /**
   * guard35: the Hint says nobody has anything useful left (`usefulHero` null): `helps` is false
   * for every hero, and a hero just set says "Tap End turn", never "or use another hero".
   */
  none?: () => boolean;
  /** guard35: the houses ending the turn now would hit (the end-turn forecast), named first. */
  houses?: number;
}

/** "Wren takes 1 if you tap Ready.": the forecast's price, in place of "All set". */
function hurtLine(
  hurt: FlowTruth['hurt'],
  wrightOf: (unit: UnitId) => string,
  button: string,
): string | null {
  const h = hurt?.find((x) => x.damage > 0);
  if (!h) return null;
  return t('model.hurt', { who: wrightOf(h.unit), n: h.damage, button });
}

/**
 * The command line: what the next tap does, in plain words, for the selection as it stands
 * (input2; critic2 C3: nothing said a wright can act without moving). null: not the player's go.
 * The scene shows it when no tutorial cue is up; the wording is the words lane's to change.
 */
export function flowHint(
  state: GameState,
  legal: readonly Action[],
  sel: Selection,
  device: Device,
  nameOf: (ability: AbilityId) => string,
  wrightOf: (unit: UnitId) => string = titleCase,
  rangeOf?: (ability: AbilityId) => AbilityRange | null,
  truth: FlowTruth = {},
): string | null {
  if (state.battle?.phase !== 'player') return null;
  const tap = device === 'mouse' ? t('model.click') : t('model.tap');
  const allSet = () =>
    hurtLine(truth.hurt, wrightOf, t('model.ready')) ?? t('model.calm.allSet', { tap });
  const ready = canStillAct(legal, state);
  const foes = state.battle.units.some((u) => u.side === 'drowned' && u.hp > 0);
  // guide17: with Drowned on the board, the line names only heroes with a move that helps.
  // guard35: when the Hint says nobody has anything useful left, nobody is named, Drowned or not.
  const helps = (id: UnitId) => !truth.none?.() && (!foes || (truth.helps?.(id) ?? true));
  // calm16 (R-10.1b): the calm opening turn. No one to hit yet: the line says what the rings
  // mean and that the turn is for getting ready (End turn reads Ready on it). pace17 (R-10.1c):
  // an ability picked on it (a practice target) gets its usual aim line below.
  if (state.battle.calm && sel.ability === null) {
    const free = state.battle.units.filter((u) => u.side === 'wright' && !u.moved && !u.frozen);
    // pace17's practice Drowned (R-10.1c) are not a boss standing: the tutorial cue speaks for them.
    const boss = state.battle.units.some((u) => u.side === 'drowned' && u.hp > 0 && !u.practice);
    // guide17 (casual 084: "They rise next turn" with the boss already standing): a boss map's
    // calm turn says the boss waits, and that it can be hit now if a hero can reach it.
    if (boss && sel.unit === null) {
      if (ready.some(helps)) return t('model.calm.bossHit');
      return free.length > 0 ? t('model.calm.bossWait') : allSet();
    }
    if (!boss) {
      if (sel.unit === null) {
        return free.length > 0 ? t('model.calm.rise') : allSet();
      }
      if (reachOf(legal, sel.unit).length > 0)
        return t('model.moveTo', { tap, who: wrightOf(sel.unit) });
      // guard35: never "Tap Wren next." over the Hint's "All set": a hero it says has nothing
      // useful is not the next one.
      const next = truth.none?.() ? [] : free.filter((u) => u.id !== sel.unit).map((u) => u.id);
      return next.length > 0
        ? t('model.calm.isSet', { who: wrightOf(sel.unit), tap, names: nameList(next, wrightOf) })
        : allSet();
    }
    // A boss to hit and a hero picked: the usual lines below (aim, "is set").
  }
  if (sel.unit === null) {
    if (ready.length === 0) return withHouses(t('model.noneCanAct'), truth.houses);
    // An empty shore with only Fog-hidden marks: no one to hit and nowhere known to block, so
    // naming who can still act says nothing useful (osric9, critic P3).
    if (onlyHiddenSpawns(state)) return t('model.hidden');
    // guide17: never "Tap Osric" when Osric has nothing that helps this turn.
    const useful = ready.filter(helps);
    if (useful.length === 0) return withHouses(t('model.noneCanHit'), truth.houses);
    const names = nameList(useful, wrightOf);
    // fix25b (panel23c bug 8): a free hero with nothing that helps is still free, so the line
    // never says "still free" or "both" about the others: it says who can help now.
    if (useful.length < ready.length)
      return useful.length === 1
        ? t('model.onlyHelps', { tap, names })
        : t('model.theyHelp', { tap, names });
    // Once a wright is spent, the line names who is left (input3).
    return useful.length < wrightsAlive(state)
      ? useful.length === 1
        ? t('model.stillFree', { tap, names })
        : t('model.bothCan', { tap, names })
      : t('model.pickHero', { tap });
  }
  if (sel.armed) {
    if (device === 'mouse') return null;
    return sel.armed.type === 'ability'
      ? t('model.confirmTo', { verb: nameOf(sel.armed.ability) })
      : t('model.glowing', { tap });
  }
  const abilities = abilitiesOf(legal, sel.unit);
  const me = state.battle.units.find((u) => u.id === sel.unit);
  // guide17 (casual 090: "Hesper is set" with nothing in reach; ITB 10z): moved, not acted, and
  // nothing it can do from here hits a Drowned (Wren can always zap empty grass, which helps
  // no one). Checked before the aim line: after a move the ability is auto-picked, and
  // "Tap a lit tile" would point at a zap that helps no one. Moving never spends the action (R-0.2): say so, and the way back.
  const idleHere =
    abilities.length === 0 || (foes && truth.helpsHere ? !truth.helpsHere(sel.unit) : false);
  // fix24a (panel23b N5): a hero moved onto a spawn mark with nothing to hit from there (or no
  // Drowned up yet) is blocking it on purpose (END TURN already says "takes 1"): the line says
  // what the tile does, not "Undo to move back".
  const blocking =
    me?.moved &&
    !me.acted &&
    !me.frozen &&
    (idleHere || !foes) &&
    state.battle.spawns.some((m) => !m.hidden && m.x === me.x && m.y === me.y);
  if (blocking)
    return t('model.blocksSpawn', { who: wrightOf(sel.unit), damage: SPAWN_BLOCK_DAMAGE });
  if (idleHere && me?.moved && !me.acted && !me.frozen) {
    const next = ready.filter((id) => id !== sel.unit && helps(id));
    // truth18 (visual 60, "Hesper has no target there" beside the boss): when Rime's line meets a
    // Drowned it refuses (a boss, frozen, under water), the line says why instead.
    const why = me.def === heroOf('rime') ? lanceRefusal(state, me) : null;
    const costly = !why && !!truth.costlyHere?.(sel.unit);
    // hint32 (panel23h-a #1: 11 times across personas, mostly right after the Hint's own "Move
    // Osric to the arrow to close in"): a move that reaches nothing is a move, not a mistake.
    // "Osric has no target there. Undo to move back." scolded the player for following the Hint.
    // The line now says the hero is set and what comes next; Undo stays on its button. Only a
    // real surprise (the lance refused, the one hit costs a house) still names the way back.
    if (!why && !costly) {
      const who = wrightOf(sel.unit);
      if (next.length > 0)
        return t('model.calm.isSet', { who, tap, names: nameList(next, wrightOf) });
      return t(
        ready.some((id) => id !== sel.unit) && !truth.none?.() ? 'model.setEnd' : 'model.setLast',
        { who },
      );
    }
    const lead = why
      ? `${why.charAt(0).toUpperCase()}${why.slice(1)}.`
      : t('model.costlyHere', { who: wrightOf(sel.unit) });
    if (next.length === 1)
      return t('model.undoOr', { lead, tap: tap.toLowerCase(), who: wrightOf(next[0]!) });
    return t(next.length > 1 ? 'model.undoPick' : 'model.undoBack', { lead });
  }
  if (sel.ability !== null) {
    return aimLine(
      nameOf(sel.ability),
      sel.ability,
      rangeOf?.(sel.ability) ?? null,
      wrightOf(sel.unit),
      tap,
      aimsFoesOnly(state, legal, sel.unit, sel.ability),
    );
  }
  const moves = reachOf(legal, sel.unit).length > 0;
  // flow15: the portrait flow is tap hero, tap target, Confirm. The line never names a control
  // the phone does not show ("Bolt to act here" pointed at no button); the scene's peekHint adds
  // the marked Drowned when the board marks some.
  if (moves) return t('model.moveTo', { tap, who: wrightOf(sel.unit) });
  if (abilities.length > 1)
    return t('model.pickTarget', { who: wrightOf(sel.unit), tap: tap.toLowerCase() });
  if (abilities.length === 1) return t('model.targetConfirm', { tap });
  // Nothing left for this one (it acted, it froze, nothing in reach): name who is next.
  const next = ready.filter(helps);
  return next.length > 0
    ? t('model.next', { tap, names: nameList(next, wrightOf) })
    : withHouses(t(ready.length > 0 ? 'model.noneCanHit' : 'model.noneCanAct'), truth.houses);
}

/**
 * guard35 (panel23j-b, boss T4: "No hero can act. Tap End turn." over End turn's "1 house hit"):
 * a "Tap End turn" line says first what ending the turn costs the town.
 */
function withHouses(line: string, houses: number | undefined): string {
  return houses && houses > 0 ? `${t('model.leaves', { n: houses })} ${line}` : line;
}

const titleCase = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1);

function nameList(units: readonly UnitId[], wrightOf: (unit: UnitId) => string): string {
  const names = units.map(wrightOf);
  if (names.length <= 1) return names[0] ?? '';
  return t('model.or', { list: names.slice(0, -1).join(', '), last: names[names.length - 1]! });
}

/** No Drowned on the board, and every mark that will surface is hidden by Fog. */
function onlyHiddenSpawns(state: GameState): boolean {
  const b = state.battle;
  if (!b || b.spawns.length === 0) return false;
  for (const m of b.spawns) if (!m.hidden) return false;
  for (const u of b.units) if (u.side === 'drowned') return false;
  return true;
}

function wrightsAlive(state: GameState): number {
  let n = 0;
  for (const u of state.battle?.units ?? []) if (u.side === 'wright') n++;
  return n;
}

/**
 * The next wright to point at (input3): the first that can still move or act, when the player
 * holds none, or holds one with nothing left. null: someone useful is in hand, or no one is left.
 */
export function nextWright(
  legal: readonly Action[],
  sel: Selection,
  state?: GameState,
): UnitId | null {
  const ready = canStillAct(legal, state);
  if (sel.unit !== null && ready.includes(sel.unit)) return null;
  return ready[0] ?? null;
}

/** What the help line needs to know about the tutorial's cue. */
export interface HelpCue {
  id: string;
  text: string;
  dismiss: 'onAction' | 'onTap';
  /** tidy18: a practice line's step once its hero is picked (`TutorialCue.step`). */
  step?: 'aim' | 'yield';
}

export interface HelpInput {
  /** Rewind waits for its second tap. */
  rewind: boolean;
  /** Why the last tap did nothing. */
  note: string | null;
  /** `flowHint` for the selection. */
  hint: string | null;
  cue: HelpCue | null;
  /** The cue arrived with the last change, and the player has not tapped the board since. */
  fresh: boolean;
  sel: Selection;
  /** The picked wright can still move or act. */
  live: boolean;
  /** The deploy line, while deploying. */
  deploy: string | null;
  device: Device;
  /**
   * integrate12: the picked hero has Drowned marked on the board (clarity12's peek), and `hint`
   * names both the move and the marked target. Optional: absent means none.
   */
  marked?: boolean;
}

/**
 * The one help line (D-014), and whether a tap on it brings the next (a tutorial note). The
 * player is never left without an instruction (input3): a tutorial note has the line when it
 * arrives and while no wright is in hand; once the player taps on with a wright picked, the
 * command line returns and the note waits. An instruction cue keeps the line, except while a
 * tap waits for its Confirm, and "end the turn" yields while a wright with something left is
 * in hand.
 */
export function helpLine(i: HelpInput): { text: string | null; more: boolean } {
  if (i.rewind) return { text: t('model.rewind'), more: false };
  if (i.note !== null) return { text: i.note, more: false };
  const c = i.cue;
  if (!c) return { text: i.deploy ?? i.hint, more: false };
  const fallback = i.deploy ?? i.hint;
  if (c.dismiss === 'onTap') {
    // hud5: a note keeps the line until Next or an action, even with a wright picked: any action
    // sends it away, so a note hidden under the command line was lost unread, and with it the
    // rest of the tutorial seemed to end at the first Next. Only a tap waiting for Confirm (on a
    // finger) takes the line from it; the Move and ability buttons carry the command meanwhile.
    // Deploying with a wright in hand, the placing line wins as before.
    const waiting =
      !i.fresh &&
      ((i.sel.armed !== null && i.device !== 'mouse') ||
        (i.deploy !== null && i.sel.unit !== null));
    return fallback !== null && waiting
      ? { text: fallback, more: false }
      : { text: c.text, more: true };
  }
  const waiting = i.sel.armed !== null && i.device !== 'mouse';
  // tidy18: a practice line whose hero is picked with nothing in reach yet gives the line to
  // the command line (where to move); never "Tap Osric" over Osric already picked.
  if (c.step === 'yield' && i.hint !== null) return { text: i.hint, more: false };
  // refine2 #2: once an ability is aimed, its straight-line rule (the aim line) beats the
  // tutorial's general "tap an ability" line: the first pick is where the rule is learned.
  // onboard13: the later lessons' aim lines (Gust, Rime) yield the same way, and so do pace17's
  // calm-turn practice lines (R-10.1c): aimed, the ability's own rule says where to tap.
  // rime17: the move cue ("Tap a lit tile to move Wren") yields too: with Bolt picked, a lit
  // tile is a target, and the move line sent the player the wrong way.
  const aiming =
    (c.id === 'ability' ||
      c.id === 'move' ||
      c.id === 'throwAim' ||
      c.id === 'lanceAim' ||
      // tidy18: except a practice line at its aim step: it already says where to tap.
      ((c.id === 'throwPractice' || c.id === 'lancePractice') && c.step !== 'aim')) &&
    i.sel.ability !== null;
  // integrate12: the move cue on a pick whose hero has a marked Drowned yields to the line that
  // names both ("tap a lit tile to move, or the marked Drowned to Bolt it"): the tutorial's
  // "Tap a lit tile to move" hid the target the board was marking.
  const marked = c.id === 'move' && i.marked === true && i.sel.unit !== null;
  if (
    i.hint !== null &&
    (waiting || aiming || marked || (c.id === 'endTurn' && i.sel.unit !== null && i.live))
  ) {
    return { text: i.hint, more: false };
  }
  return { text: c.text, more: false };
}

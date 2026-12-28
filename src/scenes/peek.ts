/**
 * clarity12 (owner playtest: "it should be obvious when a character is selected what they can
 * do"): the moment a hero is picked, before any ability is tapped, the board marks every Drowned
 * their ability can hit from where they stand, with a chip that says what that hit does ("Kills",
 * "Kills 2", "−3"). A tap on a marked Drowned aims at it (`directAbility`), so the marks are both
 * the answer to "what can she do?" and the way to do it.
 *
 * Pure: it reads the legal list and each target's own preview, so the chip equals the result.
 */
import { t as copy } from '../content/copy';
import { FIRST_REGION } from '../content/registry';
import type {
  AbilityId,
  Action,
  BattleState,
  Coord,
  GameEvent,
  GameState,
  UnitId,
} from '../rules/types';
import { WRIGHT_NAME } from '../ui/words';
import { touchesFoe } from './battle-model';

/** One marked target of the picked hero's ability. */
export interface PeekTarget {
  x: number;
  y: number;
  ability: AbilityId;
  /** Drowned the hit kills (falls, drowns and slams included). */
  kills: number;
  /** Damage to the Drowned it leaves alive. */
  dmg: number;
  /** depth18: all the damage it deals the Drowned, the ones it sinks included. */
  hit?: number;
  /** Drowned it freezes and leaves alive. */
  frozen: number;
  /**
   * guide17 (casual 031/032: a "Kills" chip on a throw that slammed into a house): houses this
   * hit strikes itself. The chip says so; a chip never reads as pure good when it costs a heart.
   */
  houses?: number;
  /**
   * truth18 (panel 17: "Kills 2" over Wren, chips over empty edge tiles): where the chip stands,
   * the Drowned the hit is about. The target tile itself when a Drowned holds it; for an empty
   * tile (a puddle Bolt chains from) or a hero (a throw), the first Drowned it kills, else hurts.
   * Absent: the target tile.
   */
  at?: Coord;
  /**
   * chain18 (ITB panel 17 #2: "Kills 2" said nothing of the Bolt shocking Hesper in the water):
   * the other heroes this hit hurts, and by how much. The chip carries an amber warning for them.
   */
  allies?: { id: UnitId; n: number }[];
  /**
   * hero30 (panel23f-a: a chip read "−3" over a hit whose preview said "Kills the raker · battle
   * won"): this hit wins the battle. Its chip says "Kills" in every act, so the winning move is
   * never the one the board undersells.
   */
  wins?: boolean;
}

/** chain18: the chip's friendly-fire warning, "Hesper −1" ("Osric −1, Hesper −1"); "" if none. */
export function peekWarn(t: Pick<PeekTarget, 'allies'>): string {
  return (t.allies ?? [])
    .map((a) => `${(WRIGHT_NAME as Record<string, string>)[a.id] ?? a.id} \u2212${a.n}`)
    .join(', ');
}

/**
 * depth18 (ITB panel 17: "Kills badges hand out the answer"): whether the chips name kills. Act I
 * (the Reedwater, where the tutorial lives) and Easy (the assist offered after a loss) keep
 * "Kills"; every other battle shows the damage ("−3") and leaves the sum to the player, who
 * reads it against the target's pips.
 */
export function chipsNameKills(
  b: Pick<BattleState, 'regionId' | 'easy'> | null | undefined,
): boolean {
  if (!b) return true;
  return b.regionId === FIRST_REGION || b.easy === true;
}

/**
 * The chip's words: "Kills 2", "Kills", "−3", "Freezes"; "Kills, hits house" (guide17). With
 * `kills` false (depth18, after Act I) a hit that sinks says its damage ("−3"), or "Falls" for a
 * drop that deals none.
 */
export function peekLabel(
  t: Pick<PeekTarget, 'kills' | 'dmg' | 'frozen' | 'houses' | 'hit' | 'wins'>,
  kills = true,
): string {
  const base = kills || (t.wins === true && t.kills > 0) ? baseLabel(t) : damageLabel(t);
  return (t.houses ?? 0) > 0 ? copy('battle.peek.chip.hitsHouse', { base }) : base;
}

function damageLabel(t: Pick<PeekTarget, 'kills' | 'dmg' | 'frozen' | 'hit'>): string {
  const hit = Math.max(t.hit ?? 0, t.dmg);
  if (hit > 0) return `\u2212${hit}`;
  if (t.kills > 0) return copy('battle.peek.chip.falls');
  if (t.frozen > 0) return copy('battle.peek.chip.freezes');
  return copy('battle.peek.chip.hits');
}

function baseLabel(t: Pick<PeekTarget, 'kills' | 'dmg' | 'frozen'>): string {
  if (t.kills > 1) return copy('battle.peek.chip.killsN', { n: t.kills });
  if (t.kills === 1)
    return t.dmg > 0
      ? copy('battle.peek.chip.killsPlus', { n: t.dmg })
      : copy('battle.peek.chip.kills');
  if (t.dmg > 0) return `\u2212${t.dmg}`;
  if (t.frozen > 0) return copy('battle.peek.chip.freezes');
  return copy('battle.peek.chip.hits');
}

/** What one previewed hit does to the Drowned, from its own events. */
function tally(
  state: GameState,
  events: readonly GameEvent[],
): Omit<PeekTarget, 'x' | 'y' | 'ability' | 'at'> & { foes: string; first: UnitId | null } {
  const units = state.battle?.units ?? [];
  const drowned = (id: UnitId) => units.find((u) => u.id === id)?.side === 'drowned';
  // chain18: what the hit costs the other heroes (the caster's own Bolt never hurts her).
  let caster: UnitId | null = null;
  const allies = new Map<UnitId, number>();
  for (const e of events) {
    if (e.type === 'cast') caster = e.unit;
    else if (e.type === 'damage' && e.amount > 0 && e.unit !== caster) {
      if (units.find((u) => u.id === e.unit)?.side === 'wright')
        allies.set(e.unit, (allies.get(e.unit) ?? 0) + e.amount);
    }
  }
  const dead = new Set<UnitId>();
  const hurt = new Map<UnitId, number>();
  const iced = new Set<UnitId>();
  for (const e of events) {
    if (!('unit' in e) || !drowned(e.unit)) continue;
    if (e.type === 'death' || e.type === 'eaten') dead.add(e.unit);
    else if (e.type === 'damage' && e.amount > 0)
      hurt.set(e.unit, (hurt.get(e.unit) ?? 0) + e.amount);
    else if (e.type === 'freeze') iced.add(e.unit);
  }
  let dmg = 0;
  let hit = 0;
  for (const [id, n] of hurt) {
    hit += n;
    if (!dead.has(id)) dmg += n;
  }
  let frozen = 0;
  for (const id of iced) if (!dead.has(id)) frozen++;
  const foes = [...new Set([...dead, ...hurt.keys(), ...iced])].sort().join(',');
  const houses = events.reduce((n, e) => n + (e.type === 'houseHit' ? 1 : 0), 0);
  const first = [...dead][0] ?? [...hurt.keys()][0] ?? [...iced][0] ?? null;
  const out = { kills: dead.size, dmg, hit, frozen, houses, foes, first };
  if (allies.size === 0) return out;
  return { ...out, allies: [...allies].map(([id, n]) => ({ id, n })) };
}

/**
 * Every target of `unit`'s abilities that does something to the Drowned, one per tile. A tile
 * with a Drowned on it always counts; an empty tile (Bolt into a puddle that chains) counts only
 * when no Drowned-held target already hits the same Drowned, so one pool is one mark, not six.
 */
export function peekTargets(
  state: GameState,
  legal: readonly Action[],
  unit: UnitId,
  preview: (a: Action) => { events: readonly GameEvent[] },
): PeekTarget[] {
  const b = state.battle;
  if (!b || b.phase !== 'player') return [];
  const on = (x: number, y: number) =>
    b.units.some((u) => {
      if (u.side !== 'drowned' || u.hp <= 0) return false;
      const s = u.size ?? 1;
      return x >= u.x && x < u.x + s && y >= u.y && y < u.y + s;
    });
  const held: PeekTarget[] = [];
  const loose: (PeekTarget & { foes: string })[] = [];
  const seen = new Set<string>();
  const heldFoes = new Set<string>();
  for (const a of legal) {
    if (a.type !== 'ability' || a.unit !== unit) continue;
    const k = `${a.x},${a.y}`;
    if (seen.has(k)) continue;
    const ev = preview(a).events;
    if (!touchesFoe(state, ev)) continue;
    seen.add(k);
    const t = tally(state, ev);
    const out: PeekTarget = {
      x: a.x,
      y: a.y,
      ability: a.ability,
      kills: t.kills,
      dmg: t.dmg,
      hit: t.hit,
      frozen: t.frozen,
      houses: t.houses,
      ...(t.allies ? { allies: t.allies } : {}),
      ...(ev.some((e) => e.type === 'battleWon') ? { wins: true } : {}),
    };
    if (!on(a.x, a.y)) {
      const f = t.first ? b.units.find((u) => u.id === t.first) : undefined;
      if (f) {
        const n = f.size ?? 1;
        out.at = { x: f.x + (n - 1) / 2, y: f.y + (n - 1) / 2 };
      }
    }
    if (on(a.x, a.y)) {
      held.push(out);
      heldFoes.add(t.foes);
    } else loose.push({ ...out, foes: t.foes });
  }
  const looseFoes = new Set<string>();
  for (const t of loose) {
    if (heldFoes.has(t.foes) || looseFoes.has(t.foes)) continue;
    looseFoes.add(t.foes);
    const { foes: _f, ...chip } = t;
    held.push(chip);
  }
  return held;
}

/**
 * hero30 (panel23f-a #3: "Kills" stood beside a beetle a Bolt reaches through water, and a tap on
 * the beetle's body answered "Bolt only goes straight"): the hit of `unit` that reaches the
 * Drowned `foe` without being aimed at it, a puddle the Bolt chains from or a hurl that lands on
 * it. A tap on that Drowned's body means this hit, exactly as a tap on its chip does. Of several,
 * the one that kills most, then hurts most, and never one that strikes a house when another does
 * not. With `ability` set (the player is aiming it) only that ability counts.
 */
export function aimThrough(
  state: GameState,
  legal: readonly Action[],
  unit: UnitId,
  ability: AbilityId | null,
  foe: UnitId,
  preview: (a: Action) => { events: readonly GameEvent[] },
): PeekTarget | null {
  const b = state.battle;
  const f = b?.units.find((u) => u.id === foe);
  if (!b || b.phase !== 'player' || !f || f.side !== 'drowned' || f.hp <= 0) return null;
  let best: PeekTarget | null = null;
  let bestScore = -1;
  for (const a of legal) {
    if (a.type !== 'ability' || a.unit !== unit) continue;
    if (ability !== null && a.ability !== ability) continue;
    const ev = preview(a).events;
    let reaches = false;
    for (const e of ev) {
      if (!('unit' in e) || e.unit !== foe) continue;
      if (e.type === 'death' || e.type === 'eaten' || e.type === 'freeze') reaches = true;
      else if (e.type === 'damage' && e.amount > 0) reaches = true;
      if (reaches) break;
    }
    if (!reaches) continue;
    const t = tally(state, ev);
    const score = ((t.houses ?? 0) > 0 ? 0 : 10000) + t.kills * 100 + (t.hit ?? 0) * 4 + t.frozen;
    if (score <= bestScore) continue;
    bestScore = score;
    best = {
      x: a.x,
      y: a.y,
      ability: a.ability,
      kills: t.kills,
      dmg: t.dmg,
      hit: t.hit,
      frozen: t.frozen,
      houses: t.houses,
      ...(t.allies ? { allies: t.allies } : {}),
    };
  }
  return best;
}

/** The tiles alone, for the board's marks. */
export const peekTiles = (ts: readonly PeekTarget[]): Coord[] =>
  ts.map((t) => ({ x: t.x, y: t.y }));

/**
 * What one action would do, unit by unit, in the words of the armed ability's panel (input3):
 * "Hits the beetle for 2 · kills the spitter · pushes the crab up-right". This is the one place
 * the action's own outcome is said (where the thumb is); the readout line (`readout.ts`) keeps
 * to the board after it: houses at risk and wrights in harm's way. Read only from the
 * preview's events, which are the rules' own result (R-13.3): nothing is re-derived.
 */

import { t } from '../content/copy';
import { type BonusShift, bonusShift } from '../rules/bonus';
import type { BattleState, Dir, GameEvent, UnitId } from '../rules/types';
import { dirWord, phaseWords, theUnit, unitShort } from './words';

export interface OutcomePart {
  text: string;
  /** bad: a wright or a house is hurt. */
  tone: 'good' | 'bad' | 'plain';
}

/** The verb for a forced step: Draft pulls, everything else pushes. */
export type ForceVerb = 'pushes' | 'pulls';

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function outcomeParts(
  b: BattleState,
  ev: readonly GameEvent[],
  verb: ForceVerb = 'pushes',
): OutcomePart[] {
  // words36 (panel23k-b #3: "elimina a it"): a Drowned the action itself brings up (the Dredger's
  // dig) is not on the board before it; its def comes from the events that name it.
  const defs = new Map<UnitId, string>();
  for (const e of ev) if (e.type === 'surface' || e.type === 'death') defs.set(e.unit, e.def);
  const name = (id: UnitId): string => {
    const u = b.units.find((x) => x.id === id);
    const def = u?.def ?? defs.get(id);
    if (!def) return t('outcome.someone');
    const n = unitShort(def);
    return u?.side === 'wright' ? n : theUnit(n);
  };
  const friend = (id: UnitId): boolean => b.units.find((x) => x.id === id)?.side === 'wright';
  const tone = (id: UnitId): OutcomePart['tone'] => (friend(id) ? 'bad' : 'good');

  const order: UnitId[] = [];
  const seen = (id: UnitId) => {
    if (!order.includes(id)) order.push(id);
  };
  const hurt = new Map<UnitId, number>();
  const dead = new Set<UnitId>();
  const frozen = new Set<UnitId>();
  // A hit on a frozen Drowned shatters it (+2): the panel names it (ux10, critic9).
  const shattered = new Set<UnitId>();
  const bumpShattered = new Set<UnitId>();
  const moved = new Map<UnitId, Dir>();
  // Tiles each unit travels, slides on ice included, and who slid past the first tile.
  const steps = new Map<UnitId, number>();
  const slid = new Set<UnitId>();
  const held = new Set<UnitId>();
  // A push that ran into a rock or a unit: what the bump cost, kept apart from the blow itself.
  const bumped = new Map<UnitId, number>();
  // A push that met the board edge at once.
  const edged = new Set<UnitId>();
  // fix26a (panel23d bug 2): a unit pushed into a chasm (a drop, the fallKill goal's kill).
  const fell = new Set<UnitId>();
  // The blow that breaks a boss and wakes its next shape (the Maelstrom, then the Engine).
  let phase: Extract<GameEvent, { type: 'bossPhase' }> | null = null;
  let houses = 0;
  let iced = 0;
  for (const e of ev) {
    if (e.type === 'damage' && e.amount > 0) {
      const into = e.source === 'bump' ? bumped : hurt;
      into.set(e.unit, (into.get(e.unit) ?? 0) + e.amount);
      if (e.mods.includes('shatter')) (e.source === 'bump' ? bumpShattered : shattered).add(e.unit);
      seen(e.unit);
    } else if (e.type === 'bossPhase') {
      phase = e;
      seen(e.unit);
    } else if (e.type === 'pushEdge') {
      edged.add(e.unit);
      seen(e.unit);
    } else if (e.type === 'death' || e.type === 'eaten' || e.type === 'wrightDown') {
      dead.add(e.unit);
      seen(e.unit);
    } else if (e.type === 'fall') {
      fell.add(e.unit);
      seen(e.unit);
    } else if (e.type === 'freeze') {
      frozen.add(e.unit);
      seen(e.unit);
    } else if (e.type === 'push') {
      if (!moved.has(e.unit)) moved.set(e.unit, e.dir);
      steps.set(e.unit, (steps.get(e.unit) ?? 0) + 1);
      if (e.cause === 'slide') slid.add(e.unit);
      seen(e.unit);
    } else if (e.type === 'pushResisted') {
      held.add(e.unit);
      seen(e.unit);
    } else if (e.type === 'houseHit') houses++;
    else if (e.type === 'tile' && e.to === 'ice') iced++;
  }

  const out: OutcomePart[] = [];
  if (houses > 0) {
    out.push({
      text: houses === 1 ? t('outcome.hitsHouse') : t('outcome.hitsHouses', { n: houses }),
      tone: 'bad',
    });
  }
  let stuck = 0;
  for (const id of order) {
    const who = name(id);
    if (dead.has(id)) {
      // fix26a (panel23d bug 2): a drop into a chasm and a slam into the board's rim are told
      // apart, so a throw at the edge never reads like the bonus's edge drop.
      out.push({
        text: friend(id)
          ? t('outcome.goesDown', { who })
          : fell.has(id)
            ? t('outcome.dropsChasm', { who })
            : shattered.has(id) || bumpShattered.has(id)
              ? t('outcome.shattersKills', { who })
              : edged.has(id) && bumped.has(id)
                ? t('outcome.rimKills', { who })
                : t('outcome.kills', { who }),
        tone: tone(id),
      });
      continue;
    }
    const woke = phase && phase.unit === id ? phaseWords(phase.def) : null;
    const n = hurt.get(id);
    if (woke) {
      out.push({ text: woke.breaks, tone: 'good' });
      out.push({ text: woke.wakes, tone: 'bad' });
    } else if (n) {
      const key = shattered.has(id) && !friend(id) ? 'outcome.shattersFor' : 'outcome.hitsFor';
      out.push({ text: t(key, { who, n }), tone: tone(id) });
    }
    // rime17 (kit17): Rime on a hero is a shield (it takes 0 this turn), not a threat.
    if (frozen.has(id)) {
      out.push(
        friend(id)
          ? { text: t('outcome.shields', { who }), tone: 'plain' }
          : { text: t('outcome.freezes', { who }), tone: 'good' },
      );
    }
    const dir = moved.get(id);
    if (dir) {
      // One tile needs no number; a longer trip says how far, and that the ice did it.
      const far = steps.get(id) ?? 1;
      const pull = verb === 'pulls';
      const key =
        far > 1
          ? pull
            ? 'outcome.pullsFar'
            : 'outcome.pushesFar'
          : pull
            ? 'outcome.pulls'
            : 'outcome.pushes';
      const line = t(key, { who, n: far, dir: dirWord(dir) });
      out.push({ text: slid.has(id) ? t('outcome.onIce', { line }) : line, tone: 'plain' });
    } else if (held.has(id)) out.push({ text: t('outcome.wontMove', { who }), tone: 'plain' });
    const bump = bumped.get(id);
    if (bump) {
      const key =
        bumpShattered.has(id) && !friend(id)
          ? 'outcome.bumpsShatters'
          : edged.has(id)
            ? 'outcome.rimBumps'
            : 'outcome.bumps';
      out.push({ text: t(key, { who, n: bump }), tone: tone(id) });
    } else if (!dir && edged.has(id)) {
      out.push({ text: t('outcome.atEdge', { who }), tone: 'plain' });
      stuck++;
    }
  }
  // A push that only met the board edge: nothing happens, and the panel says so.
  if (stuck > 0 && out.length === stuck) {
    out.length = 0;
    out.push({ text: t('outcome.nothingMoves'), tone: 'plain' });
  }
  if (iced > 0) out.push({ text: t('outcome.iced'), tone: 'plain' });
  if (out.length === 0) out.push({ text: t('outcome.touchesNone'), tone: 'plain' });
  // The blow that ends the battle says so where the thumb is (polish11, critic10).
  if (ev.some((e) => e.type === 'battleWon'))
    out.push({ text: t('outcome.battleWon'), tone: 'good' });
  merged(out);
  const first = out[0];
  if (first) first.text = cap(first.text);
  return out;
}

/**
 * Two Drowned of one kind read as one clause, not twice (critic-casual #9: "Kills the beetle ·
 * kills the beetle"): "kills 2 beetles", "pushes 2 beetles up-right". A clause that does not
 * lead with a verb and "the" keeps its words and gains a count ("the beetle bumps, takes 1 ×2").
 * In place, first place kept.
 */
function merged(out: OutcomePart[]): void {
  const counts = new Map<string, number>();
  for (const p of out) counts.set(p.text, (counts.get(p.text) ?? 0) + 1);
  if (![...counts.values()].some((n) => n > 1)) return;
  const kept: OutcomePart[] = [];
  const done = new Set<string>();
  for (const p of out) {
    const n = counts.get(p.text) ?? 1;
    if (n === 1) {
      kept.push(p);
      continue;
    }
    if (done.has(p.text)) continue;
    done.add(p.text);
    const m =
      /^((?:\w+ and )?\w+) the ([a-z][a-z ]*?)((?: for \d+| \d+ tiles| up-| down-).*)?$/.exec(
        p.text,
      );
    const text = m ? `${m[1]} ${n} ${m[2]}s${m[3] ?? ''}` : `${p.text} ×${n}`;
    kept.push({ ...p, text });
  }
  out.length = 0;
  out.push(...kept);
}

export function outcomeWords(b: BattleState, ev: readonly GameEvent[], verb?: ForceVerb): string {
  return outcomeParts(b, ev, verb)
    .map((p) => p.text)
    .join(' · ');
}

/**
 * One chip of an action's outcome on a phone's ability card (refine3 #8, critic2: "Hits the
 * anchor for …" truncated): an icon and a number, never a sentence. The words stay in the
 * button's label (`outcomeWords`).
 */
export interface OutcomeChip {
  /** The icon's name in glyphs.ts, or null for a word chip ("No effect"). */
  icon: 'house' | 'heart' | 'skull' | 'sword' | 'rime' | 'gust' | 'star' | null;
  text: string;
  tone: OutcomePart['tone'];
  /** What the chip means, for its title and tests: "kills", "hits", "house", "hero". */
  kind:
    | 'win'
    | 'house'
    | 'hero'
    | 'kills'
    | 'hits'
    | 'freezes'
    | 'shields'
    | 'moves'
    | 'ice'
    | 'none';
}

/**
 * The outcome as chips, most important first, at most `max`: the win, then any cost (houses hit,
 * hero health lost, a minus), then kills, damage to the Drowned, freezes and pushes. Read from the
 * same events as `outcomeParts`.
 */
export function outcomeChips(b: BattleState, ev: readonly GameEvent[], max = 3): OutcomeChip[] {
  const side = (id: UnitId) => b.units.find((x) => x.id === id)?.side;
  let houses = 0;
  let heroLoss = 0;
  let heroDown = 0;
  let kills = 0;
  let iced = 0;
  let won = false;
  const hurt = new Map<UnitId, number>();
  const dead = new Set<UnitId>();
  const frozen = new Set<UnitId>();
  /** Wrights a Rime freezes: frozen, they take no hit in the Drowned turn (hint4: "Shields"). */
  const shielded = new Set<UnitId>();
  const moved = new Set<UnitId>();
  for (const e of ev) {
    if (e.type === 'houseHit') houses++;
    else if (e.type === 'battleWon') won = true;
    else if (e.type === 'damage' && e.amount > 0) {
      if (side(e.unit) === 'wright') heroLoss += e.amount;
      else hurt.set(e.unit, (hurt.get(e.unit) ?? 0) + e.amount);
    } else if (e.type === 'death' || e.type === 'eaten' || e.type === 'wrightDown') {
      if (dead.has(e.unit)) continue;
      dead.add(e.unit);
      if (side(e.unit) === 'wright') heroDown++;
      else kills++;
    } else if (e.type === 'freeze') (side(e.unit) === 'wright' ? shielded : frozen).add(e.unit);
    else if (e.type === 'push') moved.add(e.unit);
    else if (e.type === 'tile' && e.to === 'ice') iced++;
  }
  let dmg = 0;
  for (const [id, n] of hurt) if (!dead.has(id)) dmg += n;
  const out: OutcomeChip[] = [];
  if (won) out.push({ icon: 'star', text: t('outcome.chip.win'), tone: 'good', kind: 'win' });
  if (houses > 0) out.push({ icon: 'house', text: `−${houses}`, tone: 'bad', kind: 'house' });
  // ally8: a hero the action downs reads "Down" with the skull, never a bare "−2" (the cold
  // critic's Hesper fell into a chasm under a chip that only said she lost two).
  if (heroLoss > 0 || heroDown > 0)
    out.push({
      icon: heroDown > 0 ? 'skull' : 'heart',
      text: heroDown > 0 ? t('outcome.chip.down') : `−${heroLoss}`,
      tone: 'bad',
      kind: 'hero',
    });
  if (kills > 0) out.push({ icon: 'skull', text: String(kills), tone: 'good', kind: 'kills' });
  if (dmg > 0) out.push({ icon: 'sword', text: String(dmg), tone: 'good', kind: 'hits' });
  if (frozen.size > 0)
    out.push({ icon: 'rime', text: String(frozen.size), tone: 'good', kind: 'freezes' });
  if (shielded.size > 0)
    out.push({ icon: 'rime', text: t('outcome.chip.shields'), tone: 'good', kind: 'shields' });
  if (moved.size > 0)
    out.push({ icon: 'gust', text: String(moved.size), tone: 'plain', kind: 'moves' });
  if (out.length === 0 && iced > 0)
    out.push({ icon: 'rime', text: t('outcome.chip.ice'), tone: 'plain', kind: 'ice' });
  if (out.length === 0)
    out.push({ icon: null, text: t('outcome.noEffect'), tone: 'plain', kind: 'none' });
  return out.slice(0, Math.max(1, max));
}

/** A hero an action would take off the board (ally8): who, and how. */
export interface HeroDown {
  id: UnitId;
  /** Where the hero stands now (the preview's danger mark goes there). */
  x: number;
  y: number;
  /** Pushed into a chasm ("FALLS!"), else downed by damage or eaten ("DOWN!"). */
  falls: boolean;
}

/**
 * The heroes a previewed action downs, in event order, read only from the preview's own events
 * (the rules' result, R-13.3): a `wrightDown`, and a `fall` before it for a chasm. `units` are
 * the board's units as they stand, before the action (the rules' or the render model's).
 */
export function heroDowns(
  units: readonly { id: UnitId; x: number; y: number; side: string }[],
  ev: readonly GameEvent[],
): HeroDown[] {
  const out: HeroDown[] = [];
  const fell = new Set<UnitId>();
  for (const e of ev) {
    if (e.type === 'fall') fell.add(e.unit);
    else if (e.type === 'wrightDown' && !out.some((d) => d.id === e.unit)) {
      const u = units.find((x) => x.id === e.unit);
      if (!u || u.side !== 'wright') continue;
      out.push({ id: e.unit, x: Math.round(u.x), y: Math.round(u.y), falls: fell.has(e.unit) });
    }
  }
  return out;
}

/** The danger chip's word over a downed hero: "FALLS!" or "DOWN!". */
export const downWord = (d: Pick<HeroDown, 'falls'>): string =>
  t(d.falls ? 'juice.falls' : 'juice.tag.down');

/**
 * The aim card's red warning line (ally8): "Hesper falls!", "Wren goes down!", or both names.
 * Null when no hero goes down. `name` gives a hero's display name.
 */
export function heroDownLine(
  downs: readonly HeroDown[],
  name: (id: UnitId) => string,
): string | null {
  if (downs.length === 0) return null;
  if (downs.length === 1) {
    const d = downs[0]!;
    return t(d.falls ? 'outcome.heroFalls' : 'outcome.heroDown', { name: name(d.id) });
  }
  const names = downs.map((d) => name(d.id));
  return t('outcome.heroesDown', {
    names: names.slice(0, -1).join(', '),
    last: names[names.length - 1]!,
  });
}

/** fix25a (panel23c #4): a preview's bonus tag ("Earns ★", "★ +1", "Loses ★"). */
export interface BonusTag {
  shift: BonusShift;
  text: string;
  tone: 'good' | 'bad';
}

/**
 * fix26b (panel23d #5: the landscape card wrapped a lone "★"): the tag's space before its star
 * made unbreakable, so "Earns ★" and "★ +1" wrap as one word in a narrow card.
 */
export function keepStar(text: string): string {
  return text.replace(/ (?=\u2605)|(?<=\u2605) /g, '\u00a0');
}

/**
 * What an action does to the bonus goal, as the tag the preview shows: read by `bonusShift` from
 * the battle before it and the preview's own state after it. null: no goal, no change, or a goal
 * already met or missed.
 */
export function bonusTag(
  before: BattleState | null | undefined,
  after: BattleState | null | undefined,
): BonusTag | null {
  const shift = bonusShift(before, after);
  if (!shift) return null;
  return { shift, text: t(`battle.bonus.tag.${shift}`), tone: shift === 'loses' ? 'bad' : 'good' };
}

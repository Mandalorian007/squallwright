/**
 * What one action would do, unit by unit, in the words of the armed ability's panel (input3):
 * "Hits the beetle for 2 · kills the spitter · pushes the crab up-right". This is the one place
 * the action's own outcome is said (where the thumb is); the readout line (`readout.ts`) keeps
 * to the board after it: houses at risk and wrights in harm's way. Read only from the
 * preview's events, which are the rules' own result (R-13.3): nothing is re-derived.
 */
import type { BattleState, Dir, GameEvent, UnitId } from '../rules/types';
import { dirWord, phaseWords, unitShort } from './words';

export interface OutcomePart {
  text: string;
  /** bad: a wright or a house is hurt. */
  tone: 'good' | 'bad' | 'plain';
}

/** The verb for a forced step: Draft pulls, everything else pushes. */
export type ForceVerb = 'pushes' | 'pulls';

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

export function outcomeParts(
  b: BattleState,
  ev: readonly GameEvent[],
  verb: ForceVerb = 'pushes',
): OutcomePart[] {
  const name = (id: UnitId): string => {
    const u = b.units.find((x) => x.id === id);
    if (!u) return 'it';
    const n = unitShort(u.def);
    return u.side === 'wright' || n.startsWith('the ') ? n : `the ${n}`;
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
    out.push({ text: houses === 1 ? 'hits a house' : `hits ${houses} houses`, tone: 'bad' });
  }
  let stuck = 0;
  for (const id of order) {
    const who = name(id);
    if (dead.has(id)) {
      out.push({
        text: friend(id)
          ? `${who} goes down`
          : shattered.has(id) || bumpShattered.has(id)
            ? `shatters and kills ${who}`
            : `kills ${who}`,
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
      const verb = shattered.has(id) && !friend(id) ? 'shatters' : 'hits';
      out.push({ text: `${verb} ${who} for ${n}`, tone: tone(id) });
    }
    if (frozen.has(id)) out.push({ text: `freezes ${who}`, tone: tone(id) });
    const dir = moved.get(id);
    if (dir) {
      // One tile needs no number; a longer trip says how far, and that the ice did it.
      const far = steps.get(id) ?? 1;
      const dist = far > 1 ? ` ${far} tiles` : '';
      const ice = slid.has(id) ? ' on ice' : '';
      out.push({ text: `${verb} ${who}${dist} ${dirWord(dir)}${ice}`, tone: 'plain' });
    } else if (held.has(id)) out.push({ text: `${who} won't move`, tone: 'plain' });
    const bump = bumped.get(id);
    if (bump) {
      const how = bumpShattered.has(id) && !friend(id) ? 'bumps and shatters' : 'bumps';
      out.push({ text: `${who} ${how}, takes ${bump}`, tone: tone(id) });
    } else if (!dir && edged.has(id)) {
      out.push({ text: `${who} is at the edge`, tone: 'plain' });
      stuck++;
    }
  }
  // A push that only met the board edge: nothing happens, and the panel says so.
  if (stuck > 0 && out.length === stuck) {
    out.length = 0;
    out.push({ text: 'nothing moves', tone: 'plain' });
  }
  if (iced > 0) out.push({ text: 'water turns to ice', tone: 'plain' });
  if (out.length === 0) out.push({ text: 'touches no one', tone: 'plain' });
  // The blow that ends the battle says so where the thumb is (polish11, critic10).
  if (ev.some((e) => e.type === 'battleWon')) out.push({ text: 'battle won', tone: 'good' });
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

/**
 * What one action would do, unit by unit, in the words of the armed ability's panel (input3):
 * "Hits the beetle for 2 · kills the spitter · pushes the crab up-right". The readout line
 * (`readout.ts`) counts and weighs the turn; this names who is touched. Read only from the
 * preview's events, which are the rules' own result (R-13.3): nothing is re-derived.
 */
import type { BattleState, Dir, GameEvent, UnitId } from '../rules/types';
import { dirWord, unitShort } from './words';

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
  const moved = new Map<UnitId, Dir>();
  const held = new Set<UnitId>();
  let houses = 0;
  let iced = 0;
  for (const e of ev) {
    if (e.type === 'damage' && e.amount > 0) {
      hurt.set(e.unit, (hurt.get(e.unit) ?? 0) + e.amount);
      seen(e.unit);
    } else if (e.type === 'death' || e.type === 'eaten' || e.type === 'wrightDown') {
      dead.add(e.unit);
      seen(e.unit);
    } else if (e.type === 'freeze') {
      frozen.add(e.unit);
      seen(e.unit);
    } else if (e.type === 'push') {
      if (!moved.has(e.unit)) moved.set(e.unit, e.dir);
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
  for (const id of order) {
    const who = name(id);
    if (dead.has(id)) {
      out.push({ text: friend(id) ? `${who} goes down` : `kills ${who}`, tone: tone(id) });
      continue;
    }
    const n = hurt.get(id);
    if (n) out.push({ text: `hits ${who} for ${n}`, tone: tone(id) });
    if (frozen.has(id)) out.push({ text: `freezes ${who}`, tone: tone(id) });
    const dir = moved.get(id);
    if (dir) out.push({ text: `${verb} ${who} ${dirWord(dir)}`, tone: 'plain' });
    else if (held.has(id)) out.push({ text: `${who} won't move`, tone: 'plain' });
  }
  if (iced > 0) out.push({ text: 'water turns to ice', tone: 'plain' });
  if (out.length === 0) out.push({ text: 'touches no one', tone: 'plain' });
  const first = out[0];
  if (first) first.text = cap(first.text);
  return out;
}

export function outcomeWords(b: BattleState, ev: readonly GameEvent[], verb?: ForceVerb): string {
  return outcomeParts(b, ev, verb)
    .map((p) => p.text)
    .join(' · ');
}

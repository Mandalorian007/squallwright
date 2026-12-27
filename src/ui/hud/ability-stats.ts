/**
 * An ability's live numbers (damage, reach, with this battle's upgrades) as the HUD shows them:
 * `liveRange`, `liveHit`, `abilityStat`, `liveAbilityWords`, `aimedShort`, and the stat chips.
 */

import { loadContent } from '../../content';
import { t } from '../../content/copy';
import { HEADWIND_IMPACT, HOARFROST_BITE, reachBonus } from '../../rules/abilities';
import type { AbilityId } from '../../rules/types';
import { ABILITY_SHORT } from '../words';
import type { LineChip, Ups } from './types';

const ABILITY_DEFS = loadContent().abilities;

/**
 * The armed panel's short line for an ability that takes the first thing in its line (polish11,
 * critic10: "range 1–4" promised a beetle past the water). The stat line keeps its numbers.
 */
function firstInLine(a: AbilityId): string | null {
  if (a === 'gust') return t('hud.firstInLine.gust');
  if (a === 'rime') return t('hud.firstInLine.rime');
  if (a === 'draft') return t('hud.firstInLine.draft');
  return null;
}

/**
 * An ability's reach as the rules play it now, upgrades included (refine3 #8, critic2: Bolt
 * still said "range 1–4" with Long reach lighting 6 tiles). The same sum as the rules' targets
 * (`reachBonus`: Long reach on Bolt, Gale on Gust).
 */
export function liveRange(a: AbilityId, b: Ups | null): { min: number; max: number } | null {
  const d = ABILITY_DEFS[a];
  if (!d) return null;
  return { min: d.minRange, max: d.maxRange + reachBonus(a, b?.upgrades ?? []) };
}

/**
 * The hit an ability deals as the rules play it now (kit17: the lance hits 2 and freezes, no
 * shatter); Headwind makes Gust's slam 4, Hoarfrost the lance 3. The number on the button and
 * in the stat line.
 */
export function liveHit(a: AbilityId, b: Ups | null): number {
  const d = ABILITY_DEFS[a];
  if (!d) return 0;
  if (d.style === 'hurl' && b?.upgrades.includes('headwind')) return d.damage + HEADWIND_IMPACT;
  if (d.style === 'lance' && b?.upgrades.includes('hoarfrost')) return d.damage + HOARFROST_BITE;
  return d.damage;
}

/** "1–6", "1": a reach in numbers. */
const rangeText = (r: { min: number; max: number }): string =>
  r.min === r.max ? String(r.max) : `${r.min}–${r.max}`;

/**
 * "Hits 2 · range 1–4", "Range 2–3": the numbers of an ability, from its definition and the
 * run's upgrades. Short enough for one line of the narrowest landscape column (88 px of 11 px).
 */
export function abilityStat(a: AbilityId, b: Ups | null = null): string {
  const d = ABILITY_DEFS[a];
  const r = liveRange(a, b);
  if (!d || !r) return '';
  // Both ends, always (ux10, critic9: Rime's "range 4" read as exactly 4).
  const range = t('hud.abil.stat.range', { r: rangeText(r) });
  const hit = liveHit(a, b);
  const out = hit > 0 ? t('hud.abil.stat.hits', { n: hit, range }) : range;
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/**
 * An ability's words with its reach as played now: content says "1 to 4 away" and "within 4";
 * Long reach makes both 6 (refine3 #8).
 */
/** The content's range joiner ("1 to 4", "1 a 4"), as validate.ts fills `{range}`. */
const TO = t('system.rangeTo');

export function liveAbilityWords(a: AbilityId, words: string, b: Ups | null): string {
  const d = ABILITY_DEFS[a];
  const r = liveRange(a, b);
  if (!d || !r || r.max === d.maxRange) return words;
  return words
    .replace(`${d.minRange} ${TO} ${d.maxRange}`, `${r.min} ${TO} ${r.max}`)
    .replace(t('system.within', { n: d.maxRange }), t('system.within', { n: r.max }));
}

/** The card's numbers as chips: damage, then reach ("⚔3 ◎1–6"). */
export function statChips(a: AbilityId, b: Ups | null): LineChip[] {
  const d = ABILITY_DEFS[a];
  const r = liveRange(a, b);
  const out: LineChip[] = [];
  const hit = d ? liveHit(a, b) : 0;
  if (hit > 0) out.push({ icon: 'sword', text: String(hit), tone: 'plain' });
  if (r) out.push({ icon: 'target', text: rangeText(r), tone: 'plain' });
  return out;
}

/**
 * The short line under an armed ability's numbers, less what the numbers already say (ux10,
 * critic9: Draft read "Hits 1 · range 2–4 / Hits 1, pulls 2 tiles"). "Pulls 2 tiles".
 */
export function aimedShort(a: AbilityId): string {
  const first = firstInLine(a);
  if (first) return first;
  const s = ABILITY_SHORT[a];
  const rest = s.replace(/^hits (for )?\d+(,| and)\s*/i, '');
  return rest === s ? s : rest.charAt(0).toUpperCase() + rest.slice(1);
}

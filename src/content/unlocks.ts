/**
 * unlocks21: the star unlocks, as data (`data/unlocks.json`). The total stars in the best-stars
 * record (game/battles.ts `starSum`) earns each unlock at its threshold, for good:
 *
 *   upgrade  an extra upgrade (upgrades.json `extra: true`) joins the pool of runs started after
 *   scheme   an alternate hero colour scheme: a tint over the heroes' models (render/units), no new
 *            art; chosen on the Records page
 *
 * Thresholds rise strictly. The first is reachable in one good run (a run is 9 battles, 27 stars
 * at most); the last is below the 57 the 19 battles hold (a test pins both). Names: an upgrade's
 * from upgrades.json, a scheme's from text.json `unlocks.schemes.<id>`. `validateUnlocks` runs in
 * `src/content/unlocks.test.ts`, and once at load (a bad table is an empty one, never a crash).
 */
import type { UpgradeId } from '../rules/types';
import raw from './data/unlocks.json' with { type: 'json' };

/** An RGB multiply over a hero's model colours (linear, about 1). */
export type Tint = readonly [number, number, number];

export interface UnlockDef {
  id: string;
  /** Total stars that earn it. */
  stars: number;
  upgrade?: UpgradeId;
  scheme?: string;
}

export interface UnlockTable {
  version: 1;
  schemes: Record<string, { tint: Tint }>;
  unlocks: UnlockDef[];
}

/** How far a scheme's tint may push a channel either way (keeps each hero's identity hue). */
export const TINT_MIN = 0.6;
export const TINT_MAX = 1.25;

/** Problems with a table, given the upgrades it may name (empty: it is good). */
export function validateUnlocks(
  t: unknown,
  upgrades: Readonly<Record<string, { extra?: boolean }>>,
): string[] {
  const out: string[] = [];
  const tb = t as Partial<UnlockTable> | null;
  if (!tb || typeof tb !== 'object') return ['unlocks is not an object'];
  if (tb.version !== 1) out.push('version must be 1');
  const schemes = tb.schemes ?? {};
  for (const [id, s] of Object.entries(schemes)) {
    const tint = s?.tint;
    if (
      !Array.isArray(tint) ||
      tint.length !== 3 ||
      tint.some((n) => typeof n !== 'number' || n < TINT_MIN || n > TINT_MAX)
    )
      out.push(`schemes.${id}.tint: 3 numbers from ${TINT_MIN} to ${TINT_MAX}`);
  }
  const list = Array.isArray(tb.unlocks) ? tb.unlocks : [];
  if (list.length === 0) out.push('unlocks: needs at least one');
  const ids = new Set<string>();
  const upgradesNamed = new Set<string>();
  const schemesNamed = new Set<string>();
  let last = 0;
  for (const [i, u] of list.entries()) {
    const p = `unlocks[${i}]`;
    if (typeof u?.id !== 'string' || u.id === '') out.push(`${p}.id: must be a non-empty string`);
    else if (ids.has(u.id)) out.push(`${p}.id: "${u.id}" twice`);
    else ids.add(u.id);
    if (!Number.isInteger(u?.stars) || u.stars <= last)
      out.push(`${p}.stars: a whole number above the one before (${last})`);
    else last = u.stars;
    const hasUp = u?.upgrade !== undefined;
    const hasScheme = u?.scheme !== undefined;
    if (hasUp === hasScheme) out.push(`${p}: needs exactly one of upgrade or scheme`);
    if (hasUp) {
      const def = upgrades[u.upgrade as string];
      if (!def) out.push(`${p}.upgrade: no upgrade "${u.upgrade}"`);
      else if (def.extra !== true) out.push(`${p}.upgrade: "${u.upgrade}" is not an extra`);
      if (upgradesNamed.has(u.upgrade as string)) out.push(`${p}.upgrade: unlocked twice`);
      upgradesNamed.add(u.upgrade as string);
    }
    if (hasScheme) {
      if (!schemes[u.scheme as string]) out.push(`${p}.scheme: no scheme "${u.scheme}"`);
      schemesNamed.add(u.scheme as string);
    }
  }
  for (const [id, def] of Object.entries(upgrades))
    if (def.extra === true && !upgradesNamed.has(id))
      out.push(`upgrades.${id} is an extra no unlock earns`);
  for (const id of Object.keys(schemes))
    if (!schemesNamed.has(id)) out.push(`schemes.${id}: no unlock earns it`);
  return out;
}

const EMPTY: UnlockTable = { version: 1, schemes: {}, unlocks: [] };

/** The table as shipped. */
export const UNLOCKS_RAW: unknown = raw;

/** The table, checked against `upgrades` (empty if it fails, so the game never breaks on it). */
export function unlockTable(upgrades: Readonly<Record<string, { extra?: boolean }>>): UnlockTable {
  const bad = validateUnlocks(raw, upgrades);
  if (bad.length > 0) {
    console.warn(`unlocks.json: ${bad.join('; ')}`);
    return EMPTY;
  }
  return raw as unknown as UnlockTable;
}

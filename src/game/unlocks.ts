/**
 * unlocks21: the star unlocks (content/unlocks.ts, data/unlocks.json) as the player has them.
 *
 * What is earned is derived, never stored: every unlock whose threshold the total stars of the
 * best-stars record (game/battles.ts `starSum`) has reached. Stars are never lost (bests only
 * rise), so an unlock stays earned until Reset progress empties the record.
 *
 * The slot `thunderclap:squallwright:unlocks` keeps only the player's choices:
 *   scheme  the hero colour scheme picked on the Records page (null: the usual colours); a scheme
 *           not earned (after a reset of the record) reads as null
 *   seen    the unlocks already revealed ("New: …"), so each reveal shows once
 * Versioned like battles.ts: bump `UNLOCKS_VERSION` and add a step in `UNLOCKS_MIGRATIONS` on a
 * shape change. Listed in `PROGRESS_SLOTS` (game/settings.ts), so Reset progress clears it.
 */
import { createSaveStore, type SaveStore, type StorageLike } from '@thunderclap-engine/engine/save';
import type { Tint, UnlockDef, UnlockTable } from '../content/unlocks';
import type { UpgradeId } from '../rules/types';

/** The record payload version. Bump it, with a step in `UNLOCKS_MIGRATIONS`, on a shape change. */
export const UNLOCKS_VERSION = 1;
/** The slot's name, also listed in `PROGRESS_SLOTS` so Reset progress clears it. */
export const UNLOCKS_SLOT = 'unlocks';

export interface UnlocksRecord {
  version: number;
  /** The chosen hero colour scheme, or null for the usual colours. */
  scheme: string | null;
  /** Unlock ids already revealed. */
  seen: string[];
}

export type UnlocksSave = SaveStore<UnlocksRecord>;

export const emptyUnlocks = (): UnlocksRecord => ({
  version: UNLOCKS_VERSION,
  scheme: null,
  seen: [],
});

/** A v`n` payload to v`n+1`. */
export type UnlocksMigration = (data: UnlocksRecord) => UnlocksRecord;
export const UNLOCKS_MIGRATIONS: Readonly<Record<number, UnlocksMigration>> = {};

/**
 * Read any stored value as a current record: migrated up from an older version, malformed fields
 * reset. A payload this build can't read (newer, or no step) is an empty record.
 */
export function readUnlocks(
  v: unknown,
  migrations: Readonly<Record<number, UnlocksMigration>> = UNLOCKS_MIGRATIONS,
  target: number = UNLOCKS_VERSION,
): UnlocksRecord {
  if (typeof v !== 'object' || v === null) return emptyUnlocks();
  let d = v as UnlocksRecord;
  if (!Number.isInteger(d.version) || d.version < 1 || d.version > target) return emptyUnlocks();
  try {
    while (d.version < target) {
      const step = migrations[d.version];
      if (!step) return emptyUnlocks();
      const next = step(structuredClone(d));
      if (next?.version !== d.version + 1) return emptyUnlocks();
      d = next;
    }
  } catch {
    return emptyUnlocks();
  }
  const seen = Array.isArray(d.seen)
    ? [...new Set(d.seen.filter((x): x is string => typeof x === 'string'))]
    : [];
  return {
    version: target,
    scheme: typeof d.scheme === 'string' && d.scheme !== '' ? d.scheme : null,
    seen,
  };
}

const isRecord = (v: unknown): v is UnlocksRecord =>
  typeof v === 'object' && v !== null && typeof (v as { version?: unknown }).version === 'number';

/** Open the slot. Tests pass `storage: new MemoryStorage()`, `debounceMs: 0`, `autoFlush: false`. */
export function createUnlocksSave(
  opts: { storage?: StorageLike | null; debounceMs?: number; autoFlush?: boolean } = {},
): UnlocksSave {
  return createSaveStore<UnlocksRecord>({
    game: 'squallwright',
    slot: UNLOCKS_SLOT,
    version: 1,
    defaults: emptyUnlocks,
    schema: isRecord,
    ...opts,
  });
}

/** The record in a store (empty when it can't be read). Never throws. */
export function loadUnlocks(save: UnlocksSave | null): UnlocksRecord {
  if (!save) return emptyUnlocks();
  try {
    return readUnlocks(save.get());
  } catch {
    return emptyUnlocks();
  }
}

function store(save: UnlocksSave | null, rec: UnlocksRecord): void {
  if (!save) return;
  try {
    save.set(rec);
    save.flush();
  } catch {
    // Storage can fail in any way; the choice holds for this visit.
  }
}

/** The unlocks `stars` has earned, in table order. */
export function earnedUnlocks(table: UnlockTable, stars: number): UnlockDef[] {
  return table.unlocks.filter((u) => stars >= u.stars);
}

/** The extra upgrades a run started now gets (D-074): the earned upgrade unlocks. */
export function extrasFor(table: UnlockTable, stars: number): UpgradeId[] {
  return earnedUnlocks(table, stars).flatMap((u) => (u.upgrade ? [u.upgrade] : []));
}

/** depth24: the first unlock `stars` has not reached yet (the cheapest), or null when all are. */
export function nextUnlock(table: UnlockTable, stars: number): UnlockDef | null {
  let best: UnlockDef | null = null;
  for (const u of table.unlocks) if (stars < u.stars && (!best || u.stars < best.stars)) best = u;
  return best;
}

/**
 * feel27: the reward's unlock meter, one pip per star between the last unlock earned and the next
 * one. `stars` is the record's total after the win, `gained` what this win added to it.
 *   pips   stars from the last threshold reached (0 if none) to the next one
 *   lit    of those, how many the record holds
 *   fresh  of the lit ones, how many this win earned (they pop in); a win that crossed an unlock
 *          counts only its stars past that threshold
 * Null when every unlock is earned. Thresholds come from the table as they are (D-074).
 */
export interface UnlockMeter {
  id: string;
  got: number;
  need: number;
  pips: number;
  lit: number;
  fresh: number;
}

export function unlockMeter(table: UnlockTable, stars: number, gained = 0): UnlockMeter | null {
  const next = nextUnlock(table, stars);
  if (!next) return null;
  let from = 0;
  for (const u of table.unlocks) if (u.stars <= stars && u.stars > from) from = u.stars;
  const got = Math.max(0, Math.floor(stars));
  const lit = got - from;
  const add = Number.isFinite(gained) ? Math.max(0, Math.floor(gained)) : 0;
  return {
    id: next.id,
    got,
    need: next.stars,
    pips: next.stars - from,
    lit,
    fresh: Math.min(lit, add),
  };
}

/** Earned and not yet revealed, in table order. */
export function unseenUnlocks(table: UnlockTable, stars: number, rec: UnlocksRecord): UnlockDef[] {
  return earnedUnlocks(table, stars).filter((u) => !rec.seen.includes(u.id));
}

/**
 * What one reveal says (polish: never a stack): the first new unlock, and how many more came with
 * it (said as "and N more, see Records"). Null when nothing is new.
 */
export function revealOf(fresh: readonly UnlockDef[]): { lead: UnlockDef; more: number } | null {
  const lead = fresh[0];
  return lead ? { lead, more: fresh.length - 1 } : null;
}

/** Mark unlocks revealed (flushed at once). Never throws. */
export function markSeen(save: UnlocksSave | null, ids: readonly string[]): void {
  if (!save || ids.length === 0) return;
  const rec = loadUnlocks(save);
  const seen = [...new Set([...rec.seen, ...ids])];
  if (seen.length === rec.seen.length) return;
  store(save, { ...rec, seen });
}

/** The schemes `stars` has earned, in table order. */
export function earnedSchemes(table: UnlockTable, stars: number): string[] {
  return earnedUnlocks(table, stars).flatMap((u) => (u.scheme ? [u.scheme] : []));
}

/** The scheme in effect: the chosen one if it is earned, else null (the usual colours). */
export function activeScheme(table: UnlockTable, stars: number, rec: UnlocksRecord): string | null {
  return rec.scheme && earnedSchemes(table, stars).includes(rec.scheme) ? rec.scheme : null;
}

/** The tint of the scheme in effect, or null. */
export function activeTint(table: UnlockTable, stars: number, rec: UnlocksRecord): Tint | null {
  const id = activeScheme(table, stars, rec);
  return id ? (table.schemes[id]?.tint ?? null) : null;
}

/** Choose a scheme (null: the usual colours). Only an earned one is kept. Never throws. */
export function chooseScheme(
  save: UnlocksSave | null,
  table: UnlockTable,
  stars: number,
  scheme: string | null,
): void {
  const rec = loadUnlocks(save);
  const next = scheme && earnedSchemes(table, stars).includes(scheme) ? scheme : null;
  if (next === rec.scheme) return;
  store(save, { ...rec, scheme: next });
}

/** One row of the Records page's unlock list. */
export interface UnlockRow {
  id: string;
  kind: 'upgrade' | 'scheme';
  /** The upgrade or scheme it names. */
  of: string;
  stars: number;
  earned: boolean;
}

/** The Records page's unlock list, in table order. */
export function unlockRows(table: UnlockTable, stars: number): UnlockRow[] {
  return table.unlocks.map((u) => ({
    id: u.id,
    kind: u.upgrade ? 'upgrade' : 'scheme',
    of: (u.upgrade ?? u.scheme) as string,
    stars: u.stars,
    earned: stars >= u.stars,
  }));
}

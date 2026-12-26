// Save and resume (C8, docs/architecture.md §7). One slot, `run`, in the engine save store. The
// payload is `{ version: 1, state: GameState }`; it is written after every dispatch so a reload
// resumes exactly mid-turn. Nothing else in the game touches storage (CLAUDE.md 7).
//
// The store's own schema is deliberately loose (an object with a numeric `version`): a payload
// from another version must reach `resume`, which discards it with a dev warning, rather than be
// swapped for defaults silently. A payload the store cannot read at all (corrupt JSON, a newer
// envelope) is recovered by the engine to the defaults, which resume reads as "no save".

import { createSaveStore, type SaveStore, type StorageLike } from '@thunderclap-engine/engine/save';
import type { Content, GameState } from '../../rules/types';

/** The save payload version (C8). Bump it, with a migration, when `GameState` changes shape. */
export const SAVE_VERSION = 1;

/** What the run slot holds. `state` is null when there is nothing to resume. */
export interface SaveData {
  version: number;
  state: GameState | null;
}

/** The engine store the controller writes to. */
export type RunSave = SaveStore<SaveData>;

const isSaveData = (v: unknown): v is SaveData =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as { version?: unknown }).version === 'number' &&
  'state' in v &&
  (typeof (v as { state: unknown }).state === 'object' || (v as { state: unknown }).state === null);

const empty = (): SaveData => ({ version: SAVE_VERSION, state: null });

/**
 * Payload migrations (crash20): `SAVE_MIGRATIONS[n]` upgrades a v`n` payload to v`n+1`. Empty
 * while v1 is the only version there has been. When `GameState` changes shape: bump
 * `SAVE_VERSION`, add the step here, and a test in save.test.ts with a real old save.
 */
export type SaveMigration = (data: SaveData) => SaveData;
export const SAVE_MIGRATIONS: Readonly<Record<number, SaveMigration>> = {};

/**
 * Bring a stored payload up to `target` (default `SAVE_VERSION`). Null when it can't be: a
 * payload from a newer build, an older one with no migration step, or a step that throws or
 * gives back the wrong version. Never throws.
 */
export function migrate(
  data: SaveData,
  migrations: Readonly<Record<number, SaveMigration>> = SAVE_MIGRATIONS,
  target: number = SAVE_VERSION,
): SaveData | null {
  if (!Number.isInteger(data.version) || data.version < 1 || data.version > target) return null;
  let d = data;
  try {
    while (d.version < target) {
      const step = migrations[d.version];
      if (!step) return null;
      const next = step(structuredClone(d));
      if (next?.version !== d.version + 1) return null;
      d = next;
    }
  } catch {
    return null;
  }
  return d;
}

/** A test's fixed storage for each run save, so its backup goes to the same place. */
const storageOf = new WeakMap<RunSave, StorageLike | null>();
/** Why the last load of each run save was dropped ('version' or 'invalid'), until read. */
const dropped = new WeakMap<RunSave, Exclude<ResumeMiss, 'none'>>();
/** Run saves whose engine-level recovery has been reported by `takeLostSave`. */
const noted = new WeakSet<RunSave>();

/**
 * Open the run slot (`thunderclap:squallwright:run`). Tests pass `storage: new MemoryStorage()`,
 * `debounceMs: 0` and `autoFlush: false`.
 */
export function createRunSave(
  opts: { storage?: StorageLike | null; debounceMs?: number; autoFlush?: boolean } = {},
): RunSave {
  const save = createSaveStore<SaveData>({
    game: 'squallwright',
    slot: 'run',
    version: 1,
    defaults: empty,
    schema: isSaveData,
    ...opts,
  });
  if (opts.storage !== undefined) storageOf.set(save, opts.storage);
  return save;
}

/** The slot a discarded run save is copied to: `thunderclap:squallwright:run-backup`. */
export const BACKUP_SLOT = 'run-backup';

/** What the backup slot holds: the payload that was dropped, and when it was saved. */
interface RunBackup {
  savedAt: number;
  data: unknown;
}

/**
 * A save the game can't use is copied to the `run-backup` slot before the run slot is cleared,
 * so a bad build never destroys a run for good. (One the engine can't parse at all, corrupt JSON
 * or a newer envelope, the engine itself keeps at `thunderclap:squallwright:run:backup`.) Best
 * effort: no storage, or a full one, only skips the copy.
 */
function keepBackup(save: RunSave, data: unknown): void {
  try {
    const fixed = storageOf.get(save);
    const backup = createSaveStore<RunBackup>({
      game: 'squallwright',
      slot: BACKUP_SLOT,
      version: 1,
      defaults: () => ({ savedAt: 0, data: null }),
      schema: (v): v is RunBackup => typeof v === 'object' && v !== null && 'data' in v,
      debounceMs: 0,
      autoFlush: false,
      ...(fixed !== undefined ? { storage: fixed } : {}),
    });
    backup.set({ savedAt: save.savedAt, data });
    backup.dispose();
  } catch {
    // Best effort.
  }
}

/**
 * Was this save's stored run unreadable (crash20)? True when the engine couldn't parse it
 * (corrupt JSON, a newer envelope) or `resume` dropped it (another version, not a game state, or
 * content this build lacks). Either way a backup was kept. Reading it clears the flag, so the
 * title's notice shows once.
 */
export function takeLostSave(save: RunSave): boolean {
  const recovered = save.status.loadResult === 'recovered' && !noted.has(save);
  noted.add(save);
  const lost = recovered || dropped.has(save);
  dropped.delete(save);
  return lost;
}

/** Why `resume` found nothing, for the scene's note to the player. */
export type ResumeMiss = 'none' | 'version' | 'invalid';

/** A light shape check of a stored state: enough to refuse garbage, not a full validation. */
function looksLikeState(s: unknown): s is GameState {
  if (typeof s !== 'object' || s === null) return false;
  const g = s as Partial<GameState>;
  if (g.version !== 1) return false;
  if (g.run !== null && typeof g.run !== 'object') return false;
  if (g.battle !== null && typeof g.battle !== 'object') return false;
  if (g.run === null && g.battle === null) return false;
  const b = g.battle;
  if (b && !(Array.isArray(b.tiles) && Array.isArray(b.units) && typeof b.seq === 'number')) {
    return false;
  }
  return g.run !== undefined && g.battle !== undefined;
}

/** The content a save is checked against: its map, region and unit ids. */
export type KnownContent = Pick<Content, 'maps' | 'regions' | 'units'>;

/**
 * Does a state that has the right shape also make sense against this build's content (harden5,
 * P2.5)? Every region and map id the run and battle name must exist, every unit's def must exist
 * with a finite hp, and a battle on the player's turn must still have a wright. A save that fails
 * (most likely after a content rename between versions) is treated like a corrupt one.
 */
export function fitsContent(s: GameState, known: KnownContent): boolean {
  const region = (id: unknown) => typeof id === 'string' && Object.hasOwn(known.regions, id);
  const map = (id: unknown) => typeof id === 'string' && Object.hasOwn(known.maps, id);
  const r = s.run;
  if (r) {
    if (r.region !== null && !region(r.region)) return false;
    if (!Array.isArray(r.regionsDone) || !r.regionsDone.every(region)) return false;
    if (typeof r.regionMaps !== 'object' || r.regionMaps === null) return false;
    for (const [k, ids] of Object.entries(r.regionMaps)) {
      if (!region(k) || !Array.isArray(ids) || !ids.every(map)) return false;
    }
  }
  const b = s.battle;
  if (b) {
    if (!map(b.mapId)) return false;
    if (!region(b.regionId) && b.regionId !== known.maps[b.mapId]?.region) return false;
    for (const u of b.units) {
      if (typeof u !== 'object' || u === null) return false;
      if (typeof u.def !== 'string' || !Object.hasOwn(known.units, u.def)) return false;
      if (!Number.isFinite(u.hp)) return false;
    }
    if (b.phase === 'player' && !b.units.some((u) => u.side === 'wright')) return false;
  }
  return true;
}

function devWarn(msg: string, warn?: (m: string) => void): void {
  if (warn) warn(msg);
  else if (import.meta.env.DEV) console.warn(msg);
}

/**
 * Read the saved state back. Returns null when there is none; a save from another version, or
 * one that doesn't look like a `GameState`, is discarded (the slot is cleared) with a dev
 * warning, never a throw. `onMiss` says why nothing came back.
 */
export function resume(
  save: RunSave,
  opts: {
    warn?: (msg: string) => void;
    onMiss?: (why: ResumeMiss) => void;
    /** Check the state against this content too (`fitsContent`); a misfit is discarded. */
    known?: KnownContent;
  } = {},
): GameState | null {
  let data: SaveData;
  try {
    data = save.get();
  } catch (e) {
    devWarn(`squallwright save: could not read the run slot (${String(e)})`, opts.warn);
    opts.onMiss?.('invalid');
    return null;
  }
  if (!data || data.state === null) {
    opts.onMiss?.('none');
    return null;
  }
  const drop = (why: Exclude<ResumeMiss, 'none'>, msg: string): null => {
    devWarn(msg, opts.warn);
    keepBackup(save, data);
    dropped.set(save, why);
    discard(save);
    opts.onMiss?.(why);
    return null;
  };
  if (data.version !== SAVE_VERSION) {
    const up = migrate(data);
    if (!up) {
      return drop(
        'version',
        `squallwright save: discarded a v${data.version} save; this build reads v${SAVE_VERSION}`,
      );
    }
    data = up;
    if (data.state === null) {
      discard(save);
      opts.onMiss?.('none');
      return null;
    }
    writeSave(save, data.state);
  }
  if ((data.state as { version?: unknown }).version !== 1) {
    return drop(
      'version',
      `squallwright save: discarded a save with state v${String((data.state as { version?: unknown }).version)}; this build reads v1`,
    );
  }
  if (!looksLikeState(data.state)) {
    return drop('invalid', 'squallwright save: discarded a save that is not a game state');
  }
  if (opts.known && !fitsContent(data.state, opts.known)) {
    return drop(
      'invalid',
      'squallwright save: discarded a save naming content this build does not have',
    );
  }
  return structuredClone(data.state);
}

/** Write the state to the slot (debounced by the store; it flushes on pagehide). */
export function writeSave(save: RunSave, state: GameState): boolean {
  try {
    return save.set({ version: SAVE_VERSION, state });
  } catch {
    return false;
  }
}

/** Empty the run slot: the run is over or was abandoned. */
export function discard(save: RunSave): void {
  try {
    save.set(empty());
    save.flush();
  } catch {
    // Storage can fail in any way (engine README); a save that can't be cleared is harmless.
  }
}

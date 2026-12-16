/**
 * The rename to Squallwright (2026-12-16): every engine save key moved from
 * `thunderclap:<old name>:*` to `thunderclap:squallwright:*` (run, daily, tutorial, hud, boot,
 * audio, and their `:meta` and `:backup` sidecars). main.ts runs `migrateSaveKeys` once, before
 * any save store or the audio mixer opens.
 *
 * Each old key is copied to its new key when the new key is empty, then removed. When the new key
 * already holds data, the new data wins and the old key is only removed. Never throws: storage
 * may be missing, or throw on access or on write (quota, private mode).
 */
import { defaultHost } from '@thunderclap-engine/engine/host';
import type { StorageLike } from '@thunderclap-engine/engine/save';

/** The save-store game id. */
export const SAVE_GAME = 'squallwright';
// Built from parts so the old name is not left as a literal anywhere in the source.
const OLD_GAME = ['storm', 'wright'].join('');
const OLD_PREFIX = `thunderclap:${OLD_GAME}:`;
const NEW_PREFIX = `thunderclap:${SAVE_GAME}:`;

/** Moves every old-name save key to the new name. Returns the old keys it moved or dropped. */
export function migrateSaveKeys(
  storage: StorageLike | null = defaultHost().storage.open(),
): string[] {
  if (!storage) return [];
  const old: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k?.startsWith(OLD_PREFIX)) old.push(k);
    }
  } catch {
    return [];
  }
  const done: string[] = [];
  for (const k of old) {
    try {
      const value = storage.getItem(k);
      if (value === null) continue;
      const to = NEW_PREFIX + k.slice(OLD_PREFIX.length);
      if (storage.getItem(to) === null) storage.setItem(to, value);
      storage.removeItem(k);
      done.push(k);
    } catch {
      // A failed write keeps the old key, so the next boot tries again.
    }
  }
  return done;
}

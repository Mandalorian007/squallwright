/**
 * STUB (Phase A): the C8 save slot until the controller lane lands (it owns the store and
 * `resume()`). One slot, `{ version: 1, state }`, through the engine save store, written
 * synchronously after every dispatch so a reload resumes exactly. Delete once the controller's
 * save is in.
 */
import { createSaveStore, type SaveStore } from '@thunderclap-engine/engine/save';
import type { GameState } from '../../rules/types';

export interface SavePayload {
  version: 1;
  state: GameState | null;
}

const isPayload = (v: unknown): v is SavePayload => {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as { version?: unknown; state?: unknown };
  if (p.version !== 1) return false;
  if (p.state === null) return true;
  const s = p.state as { version?: unknown; battle?: unknown } | undefined;
  return typeof s === 'object' && s !== null && s.version === 1 && typeof s.battle === 'object';
};

export type RunSave = SaveStore<SavePayload>;

let store: RunSave | null = null;

export function openStubSave(): RunSave {
  store ??= createSaveStore<SavePayload>({
    game: 'stormwright',
    slot: 'run',
    version: 1,
    defaults: () => ({ version: 1, state: null }),
    schema: isPayload,
    debounceMs: 0,
  });
  return store;
}

/**
 * The HUD's own save slot (`thunderclap:squallwright:hud`): the Drowned-act speed.
 */

import { createSaveStore, type SaveStore, type StorageLike } from '@thunderclap-engine/engine/save';
import type { HudSettings } from './types';

/** The HUD's save slot: `thunderclap:squallwright:hud`. */
export const HUD_SAVE = { game: 'squallwright', slot: 'hud' } as const;

const isHudSettings = (v: unknown): v is HudSettings =>
  typeof v === 'object' &&
  v !== null &&
  ((v as HudSettings).speed === 1 || (v as HudSettings).speed === 2);

export function openSettings(storage: StorageLike | null | undefined): SaveStore<HudSettings> {
  return createSaveStore<HudSettings>({
    ...HUD_SAVE,
    version: 1,
    defaults: () => ({ speed: 1 }),
    schema: isHudSettings,
    debounceMs: 0,
    ...(storage !== undefined ? { storage, autoFlush: false } : {}),
  });
}

/**
 * The player's settings (settings20): reduce motion, text size and haptics, in the engine's
 * settings store at `thunderclap:squallwright:settings` (version 1), beside the run save and the
 * audio mixer's own slot (volumes and mute live there, `audio/index.ts`). Applied at boot by
 * main.ts and again on every change from the Settings screen (ui/settings.ts).
 *
 * Also here: "Reset progress", which empties the progress slots (run, daily record, tutorial,
 * story and intro cards seen, retry offers) and keeps the player's choices (settings, audio, the
 * enemy speed) and the hub identity.
 */
import { defaultHost } from '@thunderclap-engine/engine/host';
import {
  createSettingsStore,
  type SettingsStore,
  type StorageLike,
} from '@thunderclap-engine/engine/save';
import { activeLocale, htmlLang, isPlayerLocale, type PlayerLocale } from '../content/locale';
import { DEFAULT_DIFFICULTY, type DifficultyId, isDifficulty } from '../rules/difficulty';
import { setColourBlind } from './a11y/cb';
import { installCssPrefs, setCssMotion, setTextScale } from './a11y/css-prefs';
import { type MotionChoice, setMotionChoice } from './a11y/motion';
import { SAVE_GAME } from './save-migration';

/** a11y23: a third step, `larger` (130 %), for the panel's low-vision player. */
export type TextSize = 'normal' | 'large' | 'larger';

export interface Settings {
  /** `auto` follows the OS (prefers-reduced-motion); `reduce` and `full` override it. */
  motion: MotionChoice;
  /** `large` and `larger` scale the HUD, panel and story text (`TEXT_SCALE`). */
  text: TextSize;
  /** A short buzz on a refused tap, where the phone has one. */
  haptics: boolean;
  /**
   * difficulty20: the level new runs start at, and the run under way plays from its next battle
   * (main.ts stamps it on the run). A slot from before difficulty20 has none: Squall.
   */
  difficulty: DifficultyId;
  /**
   * difficulty20: the "How stormy?" sheet has been answered (or the level set in Settings). It is
   * asked once, at the first new run after a run has been played; absent in old slots: not yet.
   * Reset progress clears it.
   */
  seenPicker: boolean;
  /**
   * i18n (wave 22): the language the player chose (English / Español). Absent: the browser's
   * (content/locale.ts reads this field straight from the slot, before any module reads copy).
   */
  lang?: PlayerLocale;
  /**
   * a11y23: the colour-blind palette (threats in magenta, game/a11y/cb.ts). Absent in older
   * slots: off.
   */
  colourBlind?: boolean;
}

/** The slot: `thunderclap:squallwright:settings`. */
export const SETTINGS_SAVE = { game: SAVE_GAME, slot: 'settings', version: 1 } as const;

/** Text scale factor per size (engine `--tc-text-scale`; display type grows less, see engine). */
export const TEXT_SCALE: Record<TextSize, number> = { normal: 1, large: 1.2, larger: 1.3 };

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  motion: 'auto',
  text: 'normal',
  haptics: true,
  difficulty: DEFAULT_DIFFICULTY,
  seenPicker: false,
});

/**
 * change27: the on/off settings added after the slot's first version. Absent in an older slot is
 * fine (readSettings fills the default); anything but a boolean is not. A new toggle: add its
 * field to Settings (optional), its default (if not off) and its name here.
 */
export const SETTING_FLAGS = [
  'seenPicker',
  'colourBlind',
] as const satisfies readonly (keyof Settings)[];

const MOTIONS: readonly MotionChoice[] = ['auto', 'reduce', 'full'];
const SIZES: readonly TextSize[] = ['normal', 'large', 'larger'];

export function isSettings(v: unknown): v is Settings {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Partial<Settings>;
  return (
    MOTIONS.includes(s.motion as MotionChoice) &&
    SIZES.includes(s.text as TextSize) &&
    typeof s.haptics === 'boolean' &&
    // difficulty20 added this field without a version bump: absent is fine (readSettings fills it).
    (s.difficulty === undefined || isDifficulty(s.difficulty)) &&
    (s.lang === undefined || isPlayerLocale(s.lang)) &&
    SETTING_FLAGS.every((k) => s[k] === undefined || typeof s[k] === 'boolean')
  );
}

export type SettingsSave = SettingsStore<Settings>;

/** Open the settings slot. Tests pass a `MemoryStorage` (or `null` for memory only). */
export function openSettings(storage?: StorageLike | null): SettingsSave {
  return createSettingsStore<Settings>({
    game: SETTINGS_SAVE.game,
    slot: SETTINGS_SAVE.slot,
    version: SETTINGS_SAVE.version,
    defaults: () => ({ ...DEFAULT_SETTINGS }),
    schema: isSettings,
    ...(storage !== undefined ? { storage, autoFlush: false } : {}),
  });
}

let shared: SettingsSave | null = null;

/** The page's one settings store (opened on first use). */
export function settingsStore(): SettingsSave {
  shared ??= openSettings();
  return shared;
}

/** Tests: swap the page's store (null drops it, so the next read opens the real one). */
export function useSettingsStore(store: SettingsSave | null): void {
  shared = store;
}

/** The current settings; the defaults if the store can't be read. */
export function readSettings(store: SettingsSave = settingsStore()): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...store.get() };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Put settings into effect: motion for code and CSS, the colour-blind palette, the text scale on
 * the document root, and the
 * page's language as `<html lang>` (the language itself is fixed per page load: locale.ts).
 */
export function applySettings(s: Settings, doc: Document | null = globalDoc()): void {
  setMotionChoice(s.motion);
  setColourBlind(s.colourBlind === true, doc);
  if (!doc) return;
  setCssMotion(doc, s.motion);
  setTextScale(doc, TEXT_SCALE[s.text]);
  doc.documentElement.lang = htmlLang(activeLocale());
  // i18n22: the CSS lets longer words wrap where English stays on one line.
  doc.documentElement.dataset.locale = activeLocale();
}

/** Change some settings, save them at once and apply them. Returns the new settings. */
export function updateSettings(
  patch: Partial<Settings>,
  store: SettingsSave = settingsStore(),
  doc: Document | null = globalDoc(),
): Settings {
  const next = { ...readSettings(store), ...patch };
  try {
    store.set(next);
    store.flush();
  } catch {
    // Storage can fail in any way; the choice still holds for this page.
  }
  applySettings(next, doc);
  return next;
}

/** Boot: watch the page's stylesheets, then apply the saved settings. */
export function bootSettings(doc: Document | null = globalDoc()): Settings {
  if (doc) installCssPrefs(doc);
  const s = readSettings();
  applySettings(s, doc);
  return s;
}

/** A short buzz, if haptics are on and the device has a vibrator. */
export function haptic(ms: number, store?: SettingsSave): void {
  if (!readSettings(store).haptics) return;
  if (typeof navigator === 'undefined') return;
  navigator.vibrate?.(ms);
}

/**
 * The slots "Reset progress" empties (with their `:meta` and `:backup` sidecars). levels21:
 * `battles` is the best-stars record (`game/battles.ts` `BATTLES_SLOT`). records21: `records` is
 * the lifetime record (`game/records.ts` `RECORDS_SLOT`). unlocks21: `unlocks` is the colour
 * scheme choice and the revealed set (`game/unlocks.ts` `UNLOCKS_SLOT`).
 */
export const PROGRESS_SLOTS = [
  'run',
  'daily',
  'tutorial',
  'intros',
  'story',
  'retry',
  'battles',
  'records',
  'unlocks',
] as const;

/** The storage keys that hold progress, from what is in `storage` now. */
export function progressKeys(storage: StorageLike): string[] {
  const prefix = `thunderclap:${SAVE_GAME}:`;
  const out: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k?.startsWith(prefix)) continue;
    const slot = k.slice(prefix.length).split(':')[0];
    if ((PROGRESS_SLOTS as readonly string[]).includes(slot ?? '')) out.push(k);
  }
  return out;
}

/**
 * Empty every progress slot. Returns the keys removed. The caller reloads the page after, so no
 * store still open in memory writes its old data back. Never throws.
 */
export function resetProgress(
  storage: StorageLike | null = defaultHost().storage.open(),
): string[] {
  if (!storage) return [];
  let keys: string[];
  try {
    keys = progressKeys(storage);
  } catch {
    return [];
  }
  const done: string[] = [];
  for (const k of keys) {
    try {
      storage.removeItem(k);
      done.push(k);
    } catch {
      // A key that won't go stays; the rest still reset.
    }
  }
  forgetPicker(storage);
  return done;
}

/**
 * difficulty20: Reset progress keeps the settings but asks "How stormy?" again: clear
 * `seenPicker` in the settings slot's stored payload, leaving every other field as it is.
 */
function forgetPicker(storage: StorageLike): void {
  const key = `thunderclap:${SAVE_GAME}:${SETTINGS_SAVE.slot}`;
  try {
    const raw = storage.getItem(key);
    if (!raw) return;
    const env = JSON.parse(raw) as { d?: Record<string, unknown> };
    if (!env.d || typeof env.d !== 'object' || env.d.seenPicker !== true) return;
    env.d = { ...env.d, seenPicker: false };
    storage.setItem(key, JSON.stringify(env));
  } catch {
    // A slot that can't be read or written keeps its flag; the reset still happened.
  }
}

function globalDoc(): Document | null {
  return typeof document === 'undefined' ? null : document;
}

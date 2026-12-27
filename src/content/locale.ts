// The locale layer (i18n, wave 22). English is the source: text.json and the content files. A
// second language is two overlay files beside them:
//
//   data/text.es.json      the copy table, the same keys as text.json (any key left out shows
//                          the English, and a dev build warns with the list)
//   data/content.es.json   the player words inside the content files, by file and id:
//                          units / abilities / upgrades / regions (names, blurbs), maps (name,
//                          blurb) and story (scenes, acts, barks; a scene line is `{ "text" }`,
//                          the speaker and mood stay the English entry's)
//
// The overlay is merged onto the English raw data before the pack is validated and the rule
// numbers are filled, so every reader (t(), the pack's names, the story) sees one language and a
// balance change still edits one number. `xx` is a pseudo-locale for fit tests only: every
// English string accented and padded by 30%, holes kept. See docs/cookbook.md "Translate".
//
// The locale is picked once per page load (copy is read at module load in many places), from:
// `?lang=` (en, es, xx), else the Settings slot's `lang`, else navigator.language (es* → es).
// Changing it in Settings saves it and reloads the page.

import contentEs from './data/content.es.json' with { type: 'json' };
import textEs from './data/text.es.json' with { type: 'json' };

/** The languages a player can pick. */
export const LOCALES = ['en', 'es'] as const;
export type PlayerLocale = (typeof LOCALES)[number];
/** Every locale the game can run in: the player's two, and the pseudo-locale for fit tests. */
export type Locale = PlayerLocale | 'xx';

const ALL: readonly Locale[] = ['en', 'es', 'xx'];
export const isLocale = (v: unknown): v is Locale => ALL.includes(v as Locale);
export const isPlayerLocale = (v: unknown): v is PlayerLocale =>
  LOCALES.includes(v as PlayerLocale);

/** The settings slot's storage key (game/settings.ts SETTINGS_SAVE): content may not import it. */
const SETTINGS_KEY = 'thunderclap:squallwright:settings';

/** A browser language tag → the player locale it gets. */
export function fromNavigator(tag: string | undefined | null): PlayerLocale {
  return typeof tag === 'string' && /^es\b/i.test(tag) ? 'es' : 'en';
}

export interface LocaleSources {
  /** `location.search`. */
  search?: string;
  /** The settings slot's `lang`, if the player chose one. */
  saved?: unknown;
  /** `navigator.language`. */
  navigator?: string | null;
}

/** Pure: which locale a page with these sources runs in. */
export function pickLocale(src: LocaleSources): Locale {
  const q = /[?&]lang=([a-z]+)/i.exec(src.search ?? '')?.[1]?.toLowerCase();
  if (isLocale(q)) return q;
  if (isPlayerLocale(src.saved)) return src.saved;
  return fromNavigator(src.navigator);
}

function savedLang(): unknown {
  try {
    const raw = globalThis.localStorage?.getItem(SETTINGS_KEY);
    if (!raw) return undefined;
    return (JSON.parse(raw) as { d?: { lang?: unknown } }).d?.lang;
  } catch {
    return undefined;
  }
}

/** Under vitest the browser's language is ignored, so a test machine's language changes nothing. */
/** Vite's env, typed loosely: content/ also builds under the rules tsconfig, without Vite's types. */
const viteEnv = (): { MODE?: string; DEV?: boolean } | undefined =>
  (import.meta as { env?: { MODE?: string; DEV?: boolean } }).env;

const inTest = (): boolean => viteEnv()?.MODE === 'test';

let active: Locale | null = null;

/** The page's locale, worked out on first use and fixed for the page's life. */
export function activeLocale(): Locale {
  if (active) return active;
  if (inTest()) {
    active = 'en';
    return active;
  }
  active = pickLocale({
    search: globalThis.location?.search,
    saved: savedLang(),
    navigator: globalThis.navigator?.language,
  });
  return active;
}

/** Tests (and the dev probe): run in another locale. Copy already read keeps its words. */
export function setActiveLocale(l: Locale | null): void {
  active = l;
}

/** The `<html lang>` value for a locale (the pseudo-locale reads as English to the browser). */
export const htmlLang = (l: Locale): string => (l === 'xx' ? 'en' : l);

// --- overlays -------------------------------------------------------------------------------

export interface ContentOverlay {
  units?: unknown;
  abilities?: unknown;
  upgrades?: unknown;
  regions?: unknown;
  maps?: unknown;
  story?: unknown;
}

const OVERLAYS: Record<'es', { text: unknown; content: ContentOverlay }> = {
  es: { text: textEs, content: contentEs as ContentOverlay },
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * `base` with `over` laid on it: objects merge key by key, arrays index by index (so a story line
 * `{ text }` keeps its speaker), strings replace. A key only in `over` is dropped: the overlay
 * can translate, never add.
 */
export function overlay(base: unknown, over: unknown): unknown {
  if (over === undefined || over === null) return base;
  if (typeof base === 'string') return typeof over === 'string' ? over : base;
  if (Array.isArray(base)) {
    if (!Array.isArray(over)) return base;
    return base.map((b, i) => overlay(b, over[i]));
  }
  if (isObj(base)) {
    if (!isObj(over)) return base;
    const out: Obj = {};
    for (const [k, v] of Object.entries(base)) out[k] = overlay(v, over[k]);
    return out;
  }
  return base;
}

/** Every dotted path to a string (or a plural) in `t` that `over` does not translate. */
export function missingKeys(base: unknown, over: unknown, path = ''): string[] {
  if (typeof base === 'string') return typeof over === 'string' ? [] : [path];
  if (Array.isArray(base)) {
    if (!Array.isArray(over)) return [path];
    return base.flatMap((b, i) => missingKeys(b, over[i], `${path}[${i}]`));
  }
  if (isObj(base)) {
    const o = isObj(over) ? over : {};
    return Object.entries(base).flatMap(([k, v]) =>
      missingKeys(v, o[k], path ? `${path}.${k}` : k),
    );
  }
  return [];
}

/** Every dotted path in `over` that `base` has no string, list or object at. */
export function unknownKeys(base: unknown, over: unknown, path = ''): string[] {
  if (over === undefined) return [];
  if (typeof over === 'string') return typeof base === 'string' ? [] : [path];
  if (Array.isArray(over)) {
    if (!Array.isArray(base)) return [path];
    return over.flatMap((o, i) =>
      i < base.length ? unknownKeys(base[i], o, `${path}[${i}]`) : [`${path}[${i}]`],
    );
  }
  if (isObj(over)) {
    if (!isObj(base)) return [path];
    return Object.entries(over).flatMap(([k, v]) =>
      unknownKeys(base[k], v, path ? `${path}.${k}` : k),
    );
  }
  return [path];
}

// --- the pseudo-locale ----------------------------------------------------------------------

const ACCENT: Record<string, string> = Object.fromEntries(
  [...'aeiouncyAEIOUNCY'].map((c, i) => [c, [...'áéíóúñçýÁÉÍÓÚÑÇÝ'][i]!]),
);

function accentRun(s: string): string {
  let out = '';
  for (const ch of s) out += ACCENT[ch] ?? ch;
  return out;
}

/** Accent the words of a template, leaving hole names and plural syntax alone. */
function accentTemplate(s: string): string {
  let out = '';
  let i = 0;
  while (i < s.length) {
    const open = s.indexOf('{', i);
    if (open < 0) return out + accentRun(s.slice(i));
    out += accentRun(s.slice(i, open));
    let depth = 0;
    let close = -1;
    for (let j = open; j < s.length; j++) {
      if (s[j] === '{') depth++;
      else if (s[j] === '}' && --depth === 0) {
        close = j;
        break;
      }
    }
    if (close < 0) return out + s.slice(open);
    const inner = s.slice(open + 1, close);
    const m = /^(\s*[\w.]+\s*,\s*plural\s*,)(.*)$/s.exec(inner);
    if (m) {
      // `one {…} other {…}`: keep the keys, accent each branch.
      out += `{${m[1]}${m[2]!.replace(/\{([^{}]*)\}/g, (_x, b: string) => `{${accentTemplate(b)}}`)}}`;
    } else out += s.slice(open, close + 1);
    i = close + 1;
  }
  return out;
}

/** One pseudo-locale string: accented, 30% longer (padding before the closing stop). */
export function pseudo(s: string): string {
  if (!s.trim()) return s;
  const pad = '·'.repeat(Math.max(1, Math.ceil(s.length * 0.3)));
  const m = /^(.*?)([.!?…:]*)$/s.exec(s)!;
  return `${accentTemplate(m[1]!)}${pad}${m[2]}`;
}

/** Fields that hold ids, not words (a story line's speaker and mood). */
const ID_KEYS = new Set(['who', 'mood', 'id', 'version']);

/** Every string under `v` through `pseudo`, ids left alone. */
export function pseudoAll(v: unknown): unknown {
  if (typeof v === 'string') return pseudo(v);
  if (Array.isArray(v)) return v.map(pseudoAll);
  if (isObj(v)) {
    const out: Obj = {};
    for (const [k, x] of Object.entries(v)) out[k] = ID_KEYS.has(k) ? x : pseudoAll(x);
    return out;
  }
  return v;
}

/** Player words only: the fields an overlay may carry, picked out of a content table. */
const WORD_FIELDS = new Set(['name', 'text', 'action', 'effect', 'blurb', 'fullName', 'title']);

function pseudoFields(table: unknown): unknown {
  if (!isObj(table)) return undefined;
  const out: Obj = {};
  for (const [id, e] of Object.entries(table)) {
    if (!isObj(e)) continue;
    const o: Obj = {};
    for (const [k, v] of Object.entries(e))
      if (WORD_FIELDS.has(k) && typeof v === 'string') o[k] = pseudo(v);
    out[id] = o;
  }
  return out;
}

/** The text table for a locale, English filling any gap. */
export function localText(en: unknown, l: Locale): unknown {
  if (l === 'en') return en;
  if (l === 'xx') return pseudoAll(en);
  const over = OVERLAYS[l].text;
  if (viteEnv()?.DEV) {
    const gaps = missingKeys(en, over);
    if (gaps.length) console.warn(`[i18n] text.${l}.json is missing ${gaps.length} key(s):`, gaps);
  }
  return overlay(en, over);
}

/** One content table (`units`, `maps`...) for a locale. `maps` is keyed by map id. */
export function localTable(name: keyof ContentOverlay, en: unknown, l: Locale): unknown {
  if (l === 'en') return en;
  if (l === 'xx') return overlay(en, name === 'story' ? pseudoAll(en) : pseudoFields(en));
  return overlay(en, OVERLAYS[l].content[name]);
}

/** The raw overlay files, for checks. */
export const overlayFiles = (l: 'es') => OVERLAYS[l];

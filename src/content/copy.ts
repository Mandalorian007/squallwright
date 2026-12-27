// The copy table's accessor (copykeys, wave 19). Every player-facing word lives in
// src/content/data/text.json, in sections; game code reads it with
//
//   t('settings.reset')                          → "Reset progress"
//   t('hint.hits', { n: 3 })                     → "Hits for 3."
//   t('run.turns', { n })                        → "1 turn" / "2 turns" (an ICU-style plural)
//
// Rule numbers in copy (`{bolt.damage}`) are filled when the content loads, from abilities.json
// and units.json, so a balance change is one number (see template.ts and docs/cookbook.md).
//
// Keys are typed from the JSON: a typo or a key that is gone fails `pnpm typecheck`.
//
// i18n (wave 22): the table is the page's locale (locale.ts): text.es.json laid over text.json,
// English filling any gap. A plural's `one`/`other` are per language, picked by the count.

import raw from './data/text.json' with { type: 'json' };
import { loadContent } from './index';
import { activeLocale, localText } from './locale';
import { type CopyVars, fill } from './template';

export type { CopyVars } from './template';
export { fill } from './template';

type RawText = typeof raw;
type Plural = { one: string; other: string };

/** Every dotted path to a string (or a `{ one, other }` pair) in text.json. Arrays are skipped. */
type Paths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${P}${K}`
    : T[K] extends readonly unknown[]
      ? never
      : T[K] extends Plural
        ? `${P}${K}`
        : T[K] extends object
          ? Paths<T[K], `${P}${K}.`>
          : never;
}[keyof T & string];

export type CopyKey = Paths<RawText>;

/** Every dotted path to a list of strings in text.json (`results.won`, `howto.cards`...). */
type ListPaths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends readonly string[]
    ? `${P}${K}`
    : T[K] extends readonly unknown[]
      ? never
      : T[K] extends object
        ? ListPaths<T[K], `${P}${K}.`>
        : never;
}[keyof T & string];

export type CopyListKey = ListPaths<RawText>;

export interface Copy {
  /** The words at `key`, holes filled from `vars`. A missing key returns the key itself. */
  t(key: CopyKey, vars?: CopyVars): string;
  /** The same for a key built at run time (`kit.${id}.verb`): unchecked by the compiler. */
  tx(key: string, vars?: CopyVars): string;
  /** A list of lines at `key`, each filled. */
  list(key: CopyListKey, vars?: CopyVars): string[];
  /** True if `key` names words in the table. */
  has(key: string): boolean;
}

function lookup(table: unknown, key: string): unknown {
  let v: unknown = table;
  for (const part of key.split('.')) {
    if (v === null || typeof v !== 'object') return undefined;
    v = (v as Record<string, unknown>)[part];
  }
  return v;
}

/** A `{ one, other, =N }` object: only plural keys, `other` among them. */
function isPlural(v: unknown): v is Plural & Record<string, string> {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !('other' in v)) return false;
  return Object.keys(v).every((k) => /^(one|other|=\d+)$/.test(k));
}

function render(v: unknown, key: string, vars?: CopyVars): string {
  if (typeof v === 'string') return fill(v, vars);
  if (isPlural(v)) {
    const p = v;
    const n = Number(vars?.n ?? vars?.count);
    const pick = p[`=${n}`] ?? (n === 1 ? p.one : p.other);
    return fill(pick.replaceAll('#', String(n)), vars);
  }
  return key;
}

/**
 * fix23a (panel23 P5: "Elimina a escarabajo"): a locale's grammar step on a filled line. Spanish
 * contracts "a el" to "al" and "de el" to "del", which only appear once a hole is filled with an
 * articled name ("elimina a {who}" with "el escarabajo salobre").
 */
const FINISH: Record<string, (s: string) => string> = {
  es: (s) => s.replace(/(^|[^\p{L}])(a|de) el(?![\p{L}])/gu, '$1$2l'),
};

/** An accessor over one text table (a validated pack's `text`, or a test's clone). */
export function createCopy(table: unknown, locale = 'en'): Copy {
  const finish = FINISH[locale] ?? ((s: string) => s);
  const tx = (key: string, vars?: CopyVars) => finish(render(lookup(table, key), key, vars));
  return {
    t: tx,
    tx,
    list(key, vars) {
      const v = lookup(table, key);
      return Array.isArray(v) ? v.map((s) => fill(String(s), vars)) : [];
    },
    has: (key) => {
      const v = lookup(table, key);
      return typeof v === 'string' || isPlural(v);
    },
  };
}

let shared: Copy | null = null;
let sharedLocale = '';

/**
 * The shipped table in the page's locale: the validated pack's text (rule numbers filled). If the
 * content fails to load (the crash screen still needs words), the raw JSON, holes and all.
 */
function copy(): Copy {
  const locale = activeLocale();
  if (!shared || sharedLocale !== locale) {
    let table: unknown;
    try {
      table = loadContent(locale).text;
    } catch {
      // keep the raw table: words with unfilled rule numbers beat a blank crash screen
      try {
        table = localText(raw, locale);
      } catch {
        table = raw;
      }
    }
    shared = createCopy(table, locale);
    sharedLocale = locale;
  }
  return shared;
}

export const t = (key: CopyKey, vars?: CopyVars): string => copy().t(key, vars);
export const tx = (key: string, vars?: CopyVars): string => copy().tx(key, vars);
export const tList = (key: CopyListKey, vars?: CopyVars): string[] => copy().list(key, vars);
export const hasCopy = (key: string): boolean => copy().has(key);

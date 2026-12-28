// The content validator (C6). It reads the raw JSON as `unknown`, checks every field and every
// reference, and either returns a typed `ContentPack` or throws one `ContentError` that lists every
// problem with the path to the bad field. Unknown keys are errors too, so a typo fails loudly.

import {
  type AttackDef,
  BOLT_SHOCK,
  BUMP_DROWNED,
  BUMP_HERO,
  GALE_REACH,
  GROUNDED_REACH,
  HEADWIND_IMPACT,
  HOARFROST_BITE,
  SHATTER_BONUS,
  SPAWN_BLOCK_DAMAGE,
  SPLINTER_DAMAGE,
  SQUALL_DAMAGE,
} from '../rules/types';
import { fillRuleNumbers, holes, ruleRefs, ruleVars } from './template';
import type { MapEntry } from './types';
import {
  ABILITY_IDS,
  type ContentPack,
  DAILY_LABEL_IDS,
  DIFFICULTY_LEVELS,
  LEVELS_TEXT_KEYS,
  LIFETIME_STAT_KEYS,
  LIFETIME_TEXT_KEYS,
  type RawContent,
  STORY_REGION_IDS,
  TUTORIAL_IDS,
  UI_TAG_IDS,
  UPGRADE_IDS,
  WEATHER_KINDS,
  WRIGHT_IDS,
} from './types';

/** Board size for every content map (R-1.1). Situations are 6×6 but live in rules fixtures. */
export const BOARD = 8;
/** Houses per map: enough to matter, few enough to guard. */
export const MIN_HOUSES = 2;
export const MAX_HOUSES = 5;
/** Regular battles last this many turns (P-40): the calm set-up turn plus four (calm16). */
export const BATTLE_TURNS = 5;
/** The legal tile codes of a map row (MapDef.rows). */
export const TILE_CODES = 'gdwicrMh';
/** Longest player-facing ability, upgrade or card line, in characters. */
export const MAX_COPY = 140;
/** An ability's button line: this many words (HUD, phone ability bar). */
export const ACTION_WORDS = { min: 3, max: 6 } as const;
/** Longest ability effect and upgrade-screen line, in characters (one line on a phone). */
export const MAX_EFFECT = 100;
/** A tutorial cue: one sentence of at most this many words (D-014: one line of help). */
export const MAX_CUE_WORDS = 12;
/** A tutorial cue's length: the help line holds about two short lines at 667×375. */
export const MAX_CUE_CHARS = 75;
/** "How to play": this many cards, each MAX_EFFECT characters at most. */
export const HOWTO_CARDS = { min: 3, max: 7 } as const;
/** A record page's length, in words, across its paragraphs (one phone screen). */
export const RECORD_WORDS = { min: 40, max: 60 } as const;
/** Longest record or epilogue paragraph, in characters. */
export const MAX_PARAGRAPH = 320;
/** Result screen flavor: at least this many lines per kind, each at most MAX_FLAVOR characters. */
export const MIN_FLAVOR = 6;
export const MAX_FLAVOR = 48;
/** Weather cut from play (D-032): no copy needed. */
const CUT_WEATHER: ReadonlySet<string> = new Set(['fog', 'calm']);
/** Result kinds with their own flavor lines. */
export const RESULT_KINDS = ['clean', 'won', 'lost'] as const;
/** Between-battle screens with headings. */
export const SCREEN_IDS = ['record', 'upgrade', 'mend'] as const;
/** The screens with a line under the heading. The others are a title only. */
const SCREEN_NOTES: readonly string[] = ['upgrade'];
const LOST_REASONS = ['glassEmpty', 'wrightsDown'] as const;
const END_REASONS = [
  'survived',
  'shoreCleared',
  'bossDefeated',
  'engineBroken',
  ...LOST_REASONS,
] as const;

const words = (s: string): number => s.trim().split(/\s+/).length;
const sentences = (s: string): number => (s.match(/[.!?](\s|$)/g) ?? []).length;

const WALKABLE = 'gdwi';
const GROUND = 'gd';

export class ContentError extends Error {
  readonly issues: readonly string[];
  constructor(issues: string[]) {
    super(
      `Content is invalid (${issues.length} problem${issues.length === 1 ? '' : 's'}):\n  ${issues.join('\n  ')}`,
    );
    this.name = 'ContentError';
    this.issues = issues;
  }
}

type Obj = Record<string, unknown>;

/**
 * i18n: the length and casing rules are a fit proxy written for English. A translation is held to
 * every other rule; its fit is proved by the layout-overflow e2e instead (docs/cookbook.md).
 */
const STYLE_RULE =
  /characters|\bwords?\b|too long|must start with a capital|sentence case|is a (button|chip|nudge)/;

class Check {
  readonly issues: string[] = [];

  constructor(private readonly lenient = false) {}

  fail(path: string, msg: string): false {
    if (!(this.lenient && STYLE_RULE.test(msg))) this.issues.push(`${path}: ${msg}`);
    return false;
  }

  obj(v: unknown, path: string): Obj | null {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) {
      this.fail(path, 'must be an object');
      return null;
    }
    return v as Obj;
  }

  arr(v: unknown, path: string, min = 0): unknown[] | null {
    if (!Array.isArray(v)) {
      this.fail(path, 'must be an array');
      return null;
    }
    if (v.length < min) this.fail(path, `must have at least ${min} entr${min === 1 ? 'y' : 'ies'}`);
    return v;
  }

  /** Every key in `required` present, every key in `obj` known. */
  keys(o: Obj, path: string, required: readonly string[], optional: readonly string[] = []): void {
    for (const k of required) if (!(k in o)) this.fail(`${path}.${k}`, 'is missing');
    for (const k of Object.keys(o))
      if (!required.includes(k) && !optional.includes(k))
        this.fail(`${path}.${k}`, 'is not a known field');
  }

  str(v: unknown, path: string): v is string {
    if (typeof v !== 'string' || v.trim() === '')
      return this.fail(path, 'must be a non-empty string');
    return true;
  }

  bool(v: unknown, path: string): v is boolean {
    return typeof v === 'boolean' || this.fail(path, 'must be true or false');
  }

  int(v: unknown, path: string, min: number, max = Number.MAX_SAFE_INTEGER): v is number {
    if (typeof v !== 'number' || !Number.isInteger(v))
      return this.fail(path, 'must be a whole number');
    if (v < min || v > max)
      return this.fail(
        path,
        max === Number.MAX_SAFE_INTEGER ? `must be ${min} or more` : `must be ${min}–${max}`,
      );
    return true;
  }

  oneOf<T extends string | number>(v: unknown, path: string, allowed: readonly T[]): v is T {
    return allowed.includes(v as T) || this.fail(path, `must be one of ${allowed.join(', ')}`);
  }

  /** Player-facing copy: plain, short, sentence case, a full stop at the end. */
  copy(v: unknown, path: string, max = MAX_COPY): void {
    if (!this.str(v, path)) return;
    if (v !== v.trim() || /\s{2}/.test(v)) this.fail(path, 'has stray spaces');
    if (!/^[A-Z0-9]/.test(v)) this.fail(path, 'must start with a capital (sentence case)');
    if (!/[.!?]$/.test(v)) this.fail(path, 'must end with a full stop');
    if (v.length > max) this.fail(path, `is ${v.length} characters; keep it to ${max}`);
    if (/[—–]/.test(v)) this.fail(path, 'uses a dash; write two sentences instead');
  }

  /** An object whose keys are exactly `ids` (all present, none unknown). */
  exact(v: unknown, path: string, ids: readonly string[]): Obj | null {
    const o = this.obj(v, path);
    if (o) this.keys(o, path, ids);
    return o;
  }

  /** A list of paragraphs or lines, each checked as copy. */
  lines(v: unknown, path: string, min: number, max: number): string[] {
    const list = this.arr(v, path, min);
    if (!list) return [];
    list.forEach((s, i) => {
      this.copy(s, `${path}[${i}]`, max);
    });
    return list.filter((s): s is string => typeof s === 'string');
  }

  /** A short label (names, titles): sentence case, no full stop. */
  label(v: unknown, path: string): void {
    if (!this.str(v, path)) return;
    if (!/^[A-Z]/.test(v)) this.fail(path, 'must start with a capital');
    if (/\.$/.test(v)) this.fail(path, 'is a label: no full stop');
    if (v.length > 32) this.fail(path, 'is too long for a label (32 characters)');
  }
}

const inBounds = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < BOARD && y < BOARD;

/** Validate raw content and return the typed pack, or throw a `ContentError` listing every issue. */
export function validateContent(source: RawContent, opts: { locale?: string } = {}): ContentPack {
  const c = new Check((opts.locale ?? 'en') !== 'en');
  const raw = withRuleNumbers(c, source);

  // --- units ---------------------------------------------------------------------------------
  const units = c.obj(raw.units, 'units') ?? {};
  for (const [id, v] of Object.entries(units)) checkUnit(c, id, v);
  for (const [id, v] of Object.entries(units)) {
    const like = (v as Obj | undefined)?.looksLike;
    if (like === undefined) continue;
    const to = typeof like === 'string' ? (units[like] as Obj | undefined) : undefined;
    if (to?.side !== 'drowned' || to.looksLike !== undefined || (v as Obj).side !== 'drowned')
      c.fail(`units.${id}.looksLike`, 'must name another Drowned that has its own model');
  }
  for (const w of WRIGHT_IDS) {
    const u = units[w] as Obj | undefined;
    if (!u) c.fail(`units.${w}`, 'is missing (every wright needs a unit)');
    else if (u.side !== 'wright') c.fail(`units.${w}.side`, 'must be "wright"');
  }
  for (const [id, v] of Object.entries(units)) {
    const u = v as Obj;
    if (u.side === 'wright' && !(WRIGHT_IDS as readonly string[]).includes(id))
      c.fail(`units.${id}`, `is a wright but not one of ${WRIGHT_IDS.join(', ')}`);
    const called = (u.dive as Obj | undefined)?.def;
    if (called !== undefined) {
      const cd = units[called as string] as Obj | undefined;
      if (!cd || cd.side !== 'drowned' || cd.boss === true)
        c.fail(`units.${id}.dive.def`, `"${String(called)}" is not a plain Drowned`);
    }
    if (u.nextPhase != null) {
      const next = units[u.nextPhase as string] as Obj | undefined;
      const p = `units.${id}.nextPhase`;
      if (!next) c.fail(p, `"${String(u.nextPhase)}" is not a unit`);
      else {
        if (u.nextPhase === id) c.fail(p, 'cannot be the unit itself');
        if (u.boss !== true) c.fail(p, 'only bosses have a next phase');
        if (next.boss !== true) c.fail(p, `"${String(u.nextPhase)}" must be a boss`);
        if (next.size !== u.size) c.fail(p, `"${String(u.nextPhase)}" must have the same size`);
      }
    }
  }

  // --- abilities -----------------------------------------------------------------------------
  const abilities = c.obj(raw.abilities, 'abilities') ?? {};
  for (const id of ABILITY_IDS) if (!(id in abilities)) c.fail(`abilities.${id}`, 'is missing');
  for (const [id, v] of Object.entries(abilities)) {
    const p = `abilities.${id}`;
    if (!c.oneOf(id, p, ABILITY_IDS)) continue;
    const a = c.obj(v, p);
    if (!a) continue;
    c.keys(
      a,
      p,
      [
        'id',
        'wright',
        'name',
        'text',
        'minRange',
        'maxRange',
        'damage',
        'size',
        'action',
        'effect',
      ],
      ['style'],
    );
    if (a.id !== id) c.fail(`${p}.id`, `must match its key "${id}"`);
    // kit11: the hurl is Gust's, the lance is Rime's.
    if (a.style !== undefined && a.style !== { gust: 'hurl', rime: 'lance' }[id as string])
      c.fail(`${p}.style`, `is not a style ${id} can take`);
    if (c.oneOf(a.wright, `${p}.wright`, WRIGHT_IDS)) {
      const owner = units[a.wright] as Obj | undefined;
      const list = Array.isArray(owner?.abilities) ? (owner.abilities as unknown[]) : [];
      // Draft is retired from Osric's kit (D-032); its data stays for a later hard mode.
      if (!list.includes(id) && id !== 'draft')
        c.fail(`${p}.wright`, `${a.wright} does not list "${id}" in its abilities`);
    }
    c.label(a.name, `${p}.name`);
    c.copy(a.text, `${p}.text`);
    c.label(a.action, `${p}.action`);
    if (typeof a.action === 'string') {
      const n = words(a.action);
      if (n < ACTION_WORDS.min || n > ACTION_WORDS.max)
        c.fail(`${p}.action`, `is ${n} words; keep it to ${ACTION_WORDS.min}–${ACTION_WORDS.max}`);
    }
    c.copy(a.effect, `${p}.effect`, MAX_EFFECT);
    if (typeof a.effect === 'string' && sentences(a.effect) !== 1)
      c.fail(`${p}.effect`, 'must be one sentence');
    const minOk = c.int(a.minRange, `${p}.minRange`, 1, BOARD - 1);
    const maxOk = c.int(a.maxRange, `${p}.maxRange`, 1, BOARD - 1);
    if (minOk && maxOk && (a.minRange as number) > (a.maxRange as number))
      c.fail(`${p}.minRange`, 'must not be more than maxRange');
    // Bolt must hit; Gust, Draft and Rime may (R-4.4).
    if (c.int(a.damage, `${p}.damage`, 0)) {
      if (id === 'bolt' && (a.damage as number) <= 0)
        c.fail(`${p}.damage`, 'Bolt must deal damage');
    }
    c.int(a.size, `${p}.size`, 1, BOARD);
  }
  for (const [uid, v] of Object.entries(units)) {
    const list = (v as Obj).abilities;
    if (!Array.isArray(list)) continue;
    list.forEach((ab, i) => {
      const p = `units.${uid}.abilities[${i}]`;
      const def = abilities[ab as string] as Obj | undefined;
      if (!def) c.fail(p, `"${String(ab)}" is not an ability`);
      else if (def.wright !== uid) c.fail(p, `"${String(ab)}" belongs to ${String(def.wright)}`);
    });
  }

  // --- upgrades ------------------------------------------------------------------------------
  const upgrades = c.obj(raw.upgrades, 'upgrades') ?? {};
  for (const id of UPGRADE_IDS) if (!(id in upgrades)) c.fail(`upgrades.${id}`, 'is missing');
  const perWright: Record<string, number> = {};
  for (const [id, v] of Object.entries(upgrades)) {
    const p = `upgrades.${id}`;
    if (!c.oneOf(id, p, UPGRADE_IDS)) continue;
    const u = c.obj(v, p);
    if (!u) continue;
    c.keys(u, p, ['id', 'wright', 'name', 'text', 'effect'], ['extra']);
    if (u.id !== id) c.fail(`${p}.id`, `must match its key "${id}"`);
    // unlocks21: an extra upgrade (unlocked by stars, unlocks.json) is past the two per hero.
    if (u.extra !== undefined && u.extra !== true) c.fail(`${p}.extra`, 'must be true or absent');
    if (c.oneOf(u.wright, `${p}.wright`, WRIGHT_IDS) && u.extra !== true)
      perWright[u.wright] = (perWright[u.wright] ?? 0) + 1;
    c.label(u.name, `${p}.name`);
    c.copy(u.text, `${p}.text`);
    c.copy(u.effect, `${p}.effect`, MAX_EFFECT);
    if (typeof u.effect === 'string' && sentences(u.effect) !== 1)
      c.fail(`${p}.effect`, 'must be one sentence');
  }
  for (const w of WRIGHT_IDS)
    if ((perWright[w] ?? 0) !== 2)
      c.fail(`upgrades`, `${w} must have exactly 2 upgrades (has ${perWright[w] ?? 0})`);

  // --- maps ----------------------------------------------------------------------------------
  const maps: Record<string, MapEntry> = {};
  for (const file of raw.maps) {
    const p = `maps/${file.path}`;
    const m = c.obj(file.data, p);
    if (!m) continue;
    if (!c.str(m.id, `${p}.id`)) continue;
    const id = m.id;
    if (id in maps) {
      c.fail(`${p}.id`, `"${id}" is used by another map`);
      continue;
    }
    const expected = `${String(m.region)}/${id}.json`;
    if (file.path !== expected) c.fail(p, `must live at maps/${expected}`);
    checkMap(c, p, m, units);
    maps[id] = m as unknown as MapEntry;
  }

  // --- regions -------------------------------------------------------------------------------
  const regions = c.obj(raw.regions, 'regions') ?? {};
  if (Object.keys(regions).length === 0) c.fail('regions', 'must have at least one region');
  let lastCount = 0;
  const pooled = new Set<string>();
  for (const [id, v] of Object.entries(regions)) {
    const p = `regions.${id}`;
    const r = c.obj(v, p);
    if (!r) continue;
    c.keys(
      r,
      p,
      ['id', 'name', 'order', 'battles', 'mapPool', 'bossMap', 'enemyPool', 'deck'],
      ['blurb', 'hardy'],
    );
    if ('hardy' in r) {
      const hardy = c.arr(r.hardy, `${p}.hardy`);
      hardy?.forEach((d, i) => {
        const u = units[d as string] as { side?: unknown; boss?: unknown } | undefined;
        if (!u || u.side !== 'drowned' || u.boss)
          c.fail(`${p}.hardy[${i}]`, `"${String(d)}" is not a non-boss Drowned`);
      });
    }
    if (r.id !== id) c.fail(`${p}.id`, `must match its key "${id}"`);
    c.label(r.name, `${p}.name`);
    if ('blurb' in r) c.copy(r.blurb, `${p}.blurb`);
    if (c.oneOf(r.order, `${p}.order`, ['free', 'last'] as const) && r.order === 'last')
      lastCount++;
    if (c.int(r.battles, `${p}.battles`, 0)) {
      if (r.order === 'last' && r.battles !== 0)
        c.fail(`${p}.battles`, 'the last region has no regular battles');
      if (r.order === 'free' && r.battles === 0)
        c.fail(`${p}.battles`, 'a free region needs battles');
    }
    const pool = c.arr(r.mapPool, `${p}.mapPool`);
    if (pool) {
      const seen = new Set<unknown>();
      pool.forEach((mid, i) => {
        const q = `${p}.mapPool[${i}]`;
        if (seen.has(mid)) c.fail(q, `"${String(mid)}" is listed twice`);
        seen.add(mid);
        const m = maps[mid as string];
        if (!m) {
          c.fail(q, `"${String(mid)}" is not a map`);
          return;
        }
        pooled.add(m.id);
        if (m.region !== id) c.fail(q, `"${m.id}" belongs to region "${m.region}"`);
        if (m.kind !== 'battle') c.fail(q, `"${m.id}" is a ${m.kind} map, not a battle`);
        if (m.dev) c.fail(q, `"${m.id}" is a dev map`);
      });
      if (typeof r.battles === 'number' && pool.length < r.battles)
        c.fail(`${p}.mapPool`, `has ${pool.length} maps for ${r.battles} battles`);
    }
    const boss = maps[r.bossMap as string];
    if (!boss) c.fail(`${p}.bossMap`, `"${String(r.bossMap)}" is not a map`);
    else {
      pooled.add(boss.id);
      if (boss.region !== id)
        c.fail(`${p}.bossMap`, `"${boss.id}" belongs to region "${boss.region}"`);
      if (boss.kind === 'battle') c.fail(`${p}.bossMap`, `"${boss.id}" is a regular battle map`);
    }
    checkPool(c, `${p}.enemyPool`, r.enemyPool, units);
    checkDeck(c, `${p}.deck`, r.deck);
  }
  if (lastCount > 1) c.fail('regions', 'only one region can be played last');
  for (const m of Object.values(maps)) {
    if (!(m.region in regions))
      c.fail(`maps/${m.region}/${m.id}.json.region`, `"${m.region}" is not a region`);
    else if (!m.dev && !pooled.has(m.id))
      c.fail(
        `maps/${m.region}/${m.id}.json`,
        'is in no map pool and is no boss map (mark it dev?)',
      );
  }

  // --- text ----------------------------------------------------------------------------------
  const text = c.obj(raw.text, 'text');
  if (text) {
    c.keys(
      text,
      'text',
      [
        'units',
        'weather',
        'regions',
        'records',
        'run',
        'screens',
        'results',
        'tutorial',
        'howto',
        'daily',
        'difficulty',
      ],
      ['ui', 'levels', 'lifetime', ...Object.keys(text).filter((k) => !CHECKED_SECTIONS.has(k))],
    );
    checkDifficultyText(c, text.difficulty);
    // copykeys: every other section is free-form player copy, checked for shape and holes.
    for (const k of Object.keys(text))
      if (!CHECKED_SECTIONS.has(k)) checkCopySection(c, text[k], `text.${k}`);
    if ('ui' in text) checkUiText(c, text.ui);
    if ('lifetime' in text) checkLifetimeText(c, text.lifetime);
    if ('levels' in text) checkLevelsText(c, text.levels);
    const ut = c.obj(text.units, 'text.units') ?? {};
    for (const id of Object.keys(units)) if (!(id in ut)) c.fail(`text.units.${id}`, 'is missing');
    for (const [id, v] of Object.entries(ut)) {
      const p = `text.units.${id}`;
      if (!(id in units)) c.fail(p, `"${id}" is not a unit`);
      const t = c.obj(v, p);
      if (!t) continue;
      c.keys(t, p, ['fullName', 'title', 'lore', 'tip']);
      c.label(t.fullName, `${p}.fullName`);
      c.label(t.title, `${p}.title`);
      c.copy(t.lore, `${p}.lore`);
      c.copy(t.tip, `${p}.tip`);
    }
    const wt = c.obj(text.weather, 'text.weather') ?? {};
    // D-032: Fog and Calm are cut from play, so they need no words.
    for (const k of WEATHER_KINDS)
      if (!CUT_WEATHER.has(k) && !(k in wt)) c.fail(`text.weather.${k}`, 'is missing');
    for (const [k, v] of Object.entries(wt)) {
      const p = `text.weather.${k}`;
      c.oneOf(k, p, WEATHER_KINDS);
      const t = c.obj(v, p);
      if (!t) continue;
      c.keys(t, p, ['name', 'text', 'tip']);
      c.label(t.name, `${p}.name`);
      c.copy(t.text, `${p}.text`);
      c.copy(t.tip, `${p}.tip`);
    }
    checkStory(c, text, regions);
    checkScreens(c, text);
  }

  if (c.issues.length > 0) throw new ContentError(c.issues);
  return {
    units,
    abilities,
    upgrades,
    maps,
    regions,
    text,
  } as unknown as ContentPack;
}

/** The text sections with their own checks below; any other section is free-form copy. */
const CHECKED_SECTIONS = new Set([
  'units',
  'weather',
  'regions',
  'records',
  'lifetime',
  'run',
  'screens',
  'results',
  'tutorial',
  'howto',
  'daily',
  'ui',
  'levels',
  'difficulty',
]);

/**
 * copykeys: fill the rule numbers into the copy before anything is checked, so the lengths and the
 * game see the real words. `{bolt.damage}` anywhere in text, abilities or upgrades; `{damage}` in an
 * ability's or unit's own prose. A dotted hole that names no number fails here.
 */
/**
 * D-082: the rules' own tunables (src/rules/tuning.ts) as `{rules.<name>}`, and the upgraded
 * numbers the upgrade cards state (`{bolt.longReach}`, `{gust.headwind}`).
 */
export function tuningRefs(raw: Pick<RawContent, 'abilities'>): Record<string, number> {
  const ab = (raw.abilities ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const num = (v: unknown) => (typeof v === 'number' ? v : 0);
  return {
    'rules.shatter': SHATTER_BONUS,
    'rules.spawnBlock': SPAWN_BLOCK_DAMAGE,
    'rules.squall': SQUALL_DAMAGE,
    'rules.boltShock': BOLT_SHOCK,
    'rules.bumpDrowned': BUMP_DROWNED,
    'rules.bumpHero': BUMP_HERO,
    'rules.splinter': SPLINTER_DAMAGE,
    'bolt.longReach': num(ab.bolt?.maxRange) + GROUNDED_REACH,
    'gust.headwind': num(ab.gust?.damage) + HEADWIND_IMPACT,
    'gust.galeReach': num(ab.gust?.maxRange) + GALE_REACH,
    'rime.hoarfrost': num(ab.rime?.damage) + HOARFROST_BITE,
  };
}

/**
 * i18n: a range reads "1 to 4" (ruleVars); the copy table's `system.rangeTo` puts the locale's
 * own word between the numbers ("1 a 4").
 */
function localRanges<T extends Record<string, string | number>>(vars: T, to: string): T {
  if (to === 'to') return vars;
  const out: Record<string, string | number> = { ...vars };
  for (const [k, v] of Object.entries(out))
    if (typeof v === 'string') out[k] = v.replace(/^(\d+) to (\d+)$/, `$1 ${to} $2`);
  return out as T;
}

function withRuleNumbers(c: Check, raw: RawContent): RawContent {
  const sys = (raw.text as { system?: { rangeTo?: unknown } } | null)?.system;
  const to = typeof sys?.rangeTo === 'string' ? sys.rangeTo : 'to';
  const refs = localRanges({ ...ruleRefs(raw.abilities, raw.units), ...tuningRefs(raw) }, to);
  const bad = (path: string) => (name: string) => c.fail(path, `{${name}} names no rule number`);
  const own = (table: unknown, path: string): unknown => {
    if (!table || typeof table !== 'object' || Array.isArray(table)) return table;
    const out: Record<string, unknown> = {};
    for (const [id, e] of Object.entries(table as Record<string, unknown>)) {
      const vars =
        e && typeof e === 'object' ? localRanges(ruleVars(e as Record<string, unknown>), to) : null;
      out[id] = fillRuleNumbers(e, refs, vars, bad(`${path}.${id}`));
    }
    return out;
  };
  return {
    ...raw,
    units: own(raw.units, 'units'),
    abilities: own(raw.abilities, 'abilities'),
    upgrades: fillRuleNumbers(raw.upgrades, refs, null, bad('upgrades')),
    text: fillRuleNumbers(raw.text, refs, null, bad('text')),
  };
}

/** A free-form copy section: nested objects of strings, string lists or `{ one, other }` plurals. */
function checkCopySection(c: Check, v: unknown, path: string): void {
  if (typeof v === 'string') {
    if (!c.str(v, path)) return;
    if (v.length > MAX_PARAGRAPH)
      c.fail(path, `is ${v.length} characters; keep it to ${MAX_PARAGRAPH}`);
    let depth = 0;
    for (const ch of v) {
      if (ch === '{') depth++;
      else if (ch === '}' && --depth < 0) break;
    }
    if (depth !== 0) c.fail(path, 'has an unbalanced { }');
    for (const h of holes(v))
      if (!/^[A-Za-z]\w*$/.test(h)) c.fail(path, `{${h}} is not a value name`);
    return;
  }
  if (Array.isArray(v)) {
    v.forEach((x, i) => {
      checkCopySection(c, x, `${path}[${i}]`);
    });
    return;
  }
  const o = c.obj(v, path);
  if (!o) return;
  // A plural is an object of only `one`, `other` and `=N` keys; `other` is required.
  const ks = Object.keys(o);
  if (ks.length > 0 && ks.every((k) => /^(one|other|=\d+)$/.test(k)) && !('other' in o))
    c.fail(path, 'a plural needs an `other` case');
  for (const [k, x] of Object.entries(o)) checkCopySection(c, x, `${path}.${k}`);
}

// ---------------------------------------------------------------------------------------------

/** Region intros, the record pages and the run's end words. */
function checkStory(c: Check, text: Obj, regions: Obj): void {
  const known = new Set<string>([...STORY_REGION_IDS, ...Object.keys(regions)]);
  const rt = c.obj(text.regions, 'text.regions') ?? {};
  for (const id of known) if (!(id in rt)) c.fail(`text.regions.${id}`, 'is missing');
  for (const [id, v] of Object.entries(rt)) {
    const p = `text.regions.${id}`;
    if (!known.has(id)) c.fail(p, `"${id}" is not a region`);
    const r = c.obj(v, p);
    if (!r) continue;
    c.keys(r, p, ['intro'], ['boss', 'at']);
    c.copy(r.intro, `${p}.intro`);
    if ('boss' in r) c.label(r.boss, `${p}.boss`);
    if ('at' in r) {
      const at = c.obj(r.at, `${p}.at`);
      if (at) {
        c.keys(at, `${p}.at`, ['x', 'y']);
        c.int(at.x, `${p}.at.x`, 0, 100);
        c.int(at.y, `${p}.at.y`, 0, 64);
      }
    }
    if (typeof r.intro === 'string' && sentences(r.intro) > 2)
      c.fail(`${p}.intro`, 'is more than two sentences');
  }

  // One page per region boss (every region but the Bay), then the final's page.
  const bosses = STORY_REGION_IDS.length;
  const pages = c.arr(text.records, 'text.records', bosses);
  if (pages && pages.length !== bosses)
    c.fail(
      'text.records',
      `needs exactly ${bosses} pages, one per region boss and one for the final`,
    );
  pages?.forEach((v, i) => {
    const p = `text.records[${i}]`;
    const page = c.exact(v, p, ['title', 'body', 'hand']);
    if (!page) return;
    c.label(page.title, `${p}.title`);
    const body = c.lines(page.body, `${p}.body`, 1, MAX_PARAGRAPH);
    const n = body.reduce((sum, para) => sum + words(para), 0);
    if (n < RECORD_WORDS.min || n > RECORD_WORDS.max)
      c.fail(`${p}.body`, `is ${n} words; a page is ${RECORD_WORDS.min}–${RECORD_WORDS.max}`);
    if (c.str(page.hand, `${p}.hand`)) {
      if (!/^[A-Z]/.test(page.hand)) c.fail(`${p}.hand`, 'must start with a capital');
      if (/[.!?]$/.test(page.hand)) c.fail(`${p}.hand`, 'is a signature: no full stop');
      if (page.hand.length > 80) c.fail(`${p}.hand`, 'is too long (80 characters)');
    }
  });

  const run = c.exact(text.run, 'text.run', ['epilogue', 'won', 'lostTitle', 'lost', 'again']);
  if (run) {
    c.lines(run.epilogue, 'text.run.epilogue', 1, MAX_PARAGRAPH);
    c.label(run.won, 'text.run.won');
    c.label(run.lostTitle, 'text.run.lostTitle');
    const lost = c.exact(run.lost, 'text.run.lost', LOST_REASONS);
    if (lost) for (const k of LOST_REASONS) c.copy(lost[k], `text.run.lost.${k}`);
    c.copy(run.again, 'text.run.again');
  }
}

/** Screen headings, result flavor, tutorial cues and the Daily Squall. */
function checkScreens(c: Check, text: Obj): void {
  const screens = c.exact(text.screens, 'text.screens', SCREEN_IDS);
  if (screens)
    for (const id of SCREEN_IDS) {
      const p = `text.screens.${id}`;
      const noted = SCREEN_NOTES.includes(id);
      const s = c.exact(screens[id], p, noted ? ['title', 'note'] : ['title']);
      if (!s) continue;
      c.label(s.title, `${p}.title`);
      if (noted) c.copy(s.note, `${p}.note`, MAX_EFFECT);
    }

  const results = c.exact(text.results, 'text.results', RESULT_KINDS);
  if (results)
    for (const k of RESULT_KINDS) {
      const p = `text.results.${k}`;
      const lines = c.lines(results[k], p, MIN_FLAVOR, MAX_FLAVOR);
      const seen = new Set<string>();
      lines.forEach((l, i) => {
        if (seen.has(l)) c.fail(`${p}[${i}]`, 'is listed twice');
        seen.add(l);
      });
    }

  const tut = c.exact(text.tutorial, 'text.tutorial', TUTORIAL_IDS);
  if (tut)
    for (const id of TUTORIAL_IDS) {
      const p = `text.tutorial.${id}`;
      const v = tut[id];
      c.copy(v, p);
      if (typeof v !== 'string') continue;
      if (words(v) > MAX_CUE_WORDS)
        c.fail(p, `is ${words(v)} words; a cue is ${MAX_CUE_WORDS} at most`);
      if (v.length > MAX_CUE_CHARS)
        c.fail(p, `is ${v.length} characters; a cue is ${MAX_CUE_CHARS} at most`);
      if (sentences(v) !== 1) c.fail(p, 'must be one sentence');
    }

  const howto = c.exact(text.howto, 'text.howto', ['title', 'cards']);
  if (howto) {
    c.label(howto.title, 'text.howto.title');
    const cards = Array.isArray(howto.cards) ? howto.cards : [];
    if (cards.length < HOWTO_CARDS.min || cards.length > HOWTO_CARDS.max)
      c.fail('text.howto.cards', `must be ${HOWTO_CARDS.min} to ${HOWTO_CARDS.max} cards`);
    cards.forEach((card, i) => {
      const p = `text.howto.cards[${i}]`;
      const o = c.exact(card, p, ['title', 'text']);
      if (!o) return;
      c.label(o.title, `${p}.title`);
      c.copy(o.text, `${p}.text`, MAX_EFFECT);
    });
  }

  const daily = c.exact(text.daily, 'text.daily', [
    'title',
    'note',
    'labels',
    'outcomes',
    'streak',
    'share',
    'copied',
    'manual',
    'retry',
    'done',
  ]);
  if (!daily) return;
  c.label(daily.title, 'text.daily.title');
  c.copy(daily.note, 'text.daily.note');
  const labels = c.exact(daily.labels, 'text.daily.labels', DAILY_LABEL_IDS);
  if (labels) for (const k of DAILY_LABEL_IDS) c.label(labels[k], `text.daily.labels.${k}`);
  const outcomes = c.exact(daily.outcomes, 'text.daily.outcomes', END_REASONS);
  if (outcomes) for (const k of END_REASONS) c.label(outcomes[k], `text.daily.outcomes.${k}`);
  const STREAK_KEYS = ['none', 'one', 'many', 'won', 'lostOne', 'lostMany'] as const;
  const streak = c.exact(daily.streak, 'text.daily.streak', STREAK_KEYS);
  if (streak)
    for (const k of STREAK_KEYS) {
      const p = `text.daily.streak.${k}`;
      c.copy(streak[k], p, MAX_FLAVOR);
      const counted = k === 'many' || k === 'won' || k === 'lostMany';
      if (typeof streak[k] === 'string' && counted !== streak[k].includes('{n}'))
        c.fail(p, counted ? 'must carry {n} for the count' : 'has no count: drop {n}');
    }
  c.label(daily.share, 'text.daily.share');
  c.copy(daily.manual, 'text.daily.manual');
  c.copy(daily.copied, 'text.daily.copied');
  c.label(daily.retry, 'text.daily.retry');
  c.copy(daily.done, 'text.daily.done');
}

const UNIT_KEYS = [
  'id',
  'name',
  'side',
  'hp',
  'move',
  'size',
  'armor',
  'braced',
  'flier',
  'boss',
  'drinksLightning',
  'freezable',
  'attack',
  'abilities',
  'nextPhase',
] as const;

/** Every attack kind's keys. Typed by `AttackDef['kind']`, so a new kind fails tsc until listed. */
const ATTACK_KEYS: Record<AttackDef['kind'], readonly string[]> = {
  melee: ['damage'],
  sweep: ['damage'],
  lob: ['damage', 'minRange', 'maxRange'],
  flood: ['size', 'reach'],
  pull: [],
  line: ['length', 'damage', 'dig'],
  strikes: ['count', 'damage'],
  none: [],
};

/** Optional attack keys (bosses lane, R-12.x proposals): the Choir's frost, the Anchor's drag. */
const ATTACK_OPTIONAL: Record<string, readonly string[]> = {
  flood: ['frost'],
  line: ['drag', 'both'],
};

function checkUnit(c: Check, id: string, v: unknown): void {
  const p = `units.${id}`;
  const u = c.obj(v, p);
  if (!u) return;
  // `conductive` (bosses lane, R-12.x proposal) and `dive` (bosses14): optional.
  // `exploit` (bossfeel15): optional, a boss only.
  // `looksLike` (change27): optional, another Drowned whose model this one borrows.
  c.keys(u, p, UNIT_KEYS, ['conductive', 'dive', 'exploit', 'looksLike']);
  if (u.exploit !== undefined) {
    c.oneOf(u.exploit, `${p}.exploit`, ['mire', 'chainFreeze'] as const);
    if (u.boss !== true) c.fail(`${p}.exploit`, 'only a boss has an exploit');
  }
  if (u.dive !== undefined) {
    const d = c.obj(u.dive, `${p}.dive`);
    if (d) {
      c.keys(d, `${p}.dive`, ['calls'] as const, ['def']);
      c.int(d.calls, `${p}.dive.calls`, 0, 4);
      if (u.boss !== true) c.fail(`${p}.dive`, 'only a boss dives');
    }
  }
  if (u.id !== id) c.fail(`${p}.id`, `must match its key "${id}"`);
  c.label(u.name, `${p}.name`);
  c.oneOf(u.side, `${p}.side`, ['wright', 'drowned'] as const);
  c.int(u.hp, `${p}.hp`, 1);
  c.int(u.move, `${p}.move`, 0, BOARD);
  c.oneOf(u.size, `${p}.size`, [1, 2] as const);
  c.int(u.armor, `${p}.armor`, 0);
  for (const f of ['braced', 'flier', 'boss', 'drinksLightning'] as const)
    c.bool(u[f], `${p}.${f}`);
  if (u.freezable !== undefined) c.bool(u.freezable, `${p}.freezable`);
  if (u.conductive !== undefined && c.bool(u.conductive, `${p}.conductive`))
    if (u.conductive === true && u.boss !== true)
      c.fail(`${p}.conductive`, 'only bosses are marked conductive');
  if (u.nextPhase !== null && typeof u.nextPhase !== 'string')
    c.fail(`${p}.nextPhase`, 'must be a unit id or null');

  const atk = c.obj(u.attack, `${p}.attack`);
  if (atk && c.oneOf(atk.kind, `${p}.attack.kind`, Object.keys(ATTACK_KEYS))) {
    const q = `${p}.attack`;
    c.keys(
      atk,
      q,
      ['kind', ...((ATTACK_KEYS as Record<string, readonly string[]>)[atk.kind] ?? [])],
      ATTACK_OPTIONAL[atk.kind] ?? [],
    );
    switch (atk.kind) {
      case 'melee':
        c.int(atk.damage, `${q}.damage`, 1);
        break;
      case 'sweep':
        // The Raker's swing: front tile plus both beside it, from a 1-tile footprint only.
        c.int(atk.damage, `${q}.damage`, 1);
        if (u.size !== 1) c.fail(`${p}.size`, 'a sweep attacker is size 1');
        break;
      case 'lob':
        c.int(atk.damage, `${q}.damage`, 1);
        if (
          c.int(atk.minRange, `${q}.minRange`, 1, BOARD) &&
          c.int(atk.maxRange, `${q}.maxRange`, 1, BOARD)
        )
          if ((atk.minRange as number) > (atk.maxRange as number))
            c.fail(`${q}.minRange`, 'must not be more than maxRange');
        break;
      case 'flood':
        c.oneOf(atk.size, `${q}.size`, [2] as const);
        c.int(atk.reach, `${q}.reach`, 1, BOARD);
        if (atk.frost !== undefined) c.bool(atk.frost, `${q}.frost`);
        break;
      case 'line':
        c.int(atk.length, `${q}.length`, 1, BOARD);
        c.int(atk.damage, `${q}.damage`, 0);
        c.bool(atk.dig, `${q}.dig`);
        if (atk.drag !== undefined) c.int(atk.drag, `${q}.drag`, 0, BOARD);
        // `both` (bosstune): a chain thrown both ways along one axis; it needs `drag`.
        if (atk.both !== undefined && c.bool(atk.both, `${q}.both`))
          if (atk.both === true && atk.drag === undefined)
            c.fail(`${q}.both`, 'only a dragging chain is thrown both ways');
        break;
      case 'strikes':
        c.int(atk.count, `${q}.count`, 1);
        c.int(atk.damage, `${q}.damage`, 1);
        break;
    }
  }

  const abilities = c.arr(u.abilities, `${p}.abilities`);
  if (u.side === 'wright') {
    if (atk && atk.kind !== 'none')
      c.fail(`${p}.attack`, 'wrights act through abilities, not attacks');
    if (abilities && abilities.length === 0) c.fail(`${p}.abilities`, 'a wright needs an ability');
    if (u.size !== 1) c.fail(`${p}.size`, 'wrights are size 1');
    if (u.boss === true) c.fail(`${p}.boss`, 'wrights are never bosses');
  } else if (u.side === 'drowned') {
    if (atk && atk.kind === 'none') c.fail(`${p}.attack`, 'every Drowned attacks');
    if (abilities && abilities.length > 0) c.fail(`${p}.abilities`, 'only wrights have abilities');
  }
  if (u.size === 2 && u.boss !== true) c.fail(`${p}.size`, 'only bosses are size 2');
  if (u.drinksLightning === true && u.boss === true)
    c.fail(`${p}.drinksLightning`, 'bosses never drink lightning');
}

function checkPool(c: Check, p: string, v: unknown, units: Obj): void {
  const pool = c.arr(v, p, 1);
  if (!pool) return;
  const seen = new Set<unknown>();
  pool.forEach((e, i) => {
    const q = `${p}[${i}]`;
    const o = c.obj(e, q);
    if (!o) return;
    c.keys(o, q, ['def', 'weight']);
    c.int(o.weight, `${q}.weight`, 1);
    if (seen.has(o.def)) c.fail(`${q}.def`, `"${String(o.def)}" is listed twice`);
    seen.add(o.def);
    const u = units[o.def as string] as Obj | undefined;
    if (!u) c.fail(`${q}.def`, `"${String(o.def)}" is not a unit`);
    else if (u.side !== 'drowned' || u.boss === true)
      c.fail(`${q}.def`, `"${String(o.def)}" can't surface (only regular Drowned can)`);
  });
}

function checkDeck(c: Check, p: string, v: unknown): void {
  const deck = c.arr(v, p, 1);
  if (!deck) return;
  const seen = new Set<unknown>();
  deck.forEach((e, i) => {
    const q = `${p}[${i}]`;
    const o = c.obj(e, q);
    if (!o) return;
    c.keys(o, q, ['kind', 'count']);
    c.oneOf(o.kind, `${q}.kind`, WEATHER_KINDS);
    c.int(o.count, `${q}.count`, 1);
    if (seen.has(o.kind)) c.fail(`${q}.kind`, `"${String(o.kind)}" is listed twice`);
    seen.add(o.kind);
  });
}

function checkCoords(c: Check, p: string, v: unknown, min: number): { x: number; y: number }[] {
  const list = c.arr(v, p, min);
  const out: { x: number; y: number }[] = [];
  if (!list) return out;
  const seen = new Set<string>();
  list.forEach((e, i) => {
    const q = `${p}[${i}]`;
    const o = c.obj(e, q);
    if (!o) return;
    c.keys(o, q, ['x', 'y']);
    if (!c.int(o.x, `${q}.x`, 0, BOARD - 1) || !c.int(o.y, `${q}.y`, 0, BOARD - 1)) return;
    const key = `${o.x},${o.y}`;
    if (seen.has(key)) c.fail(q, `(${key}) is listed twice`);
    seen.add(key);
    out.push({ x: o.x as number, y: o.y as number });
  });
  return out;
}

const MAP_KEYS = [
  'id',
  'name',
  'region',
  'kind',
  'rows',
  'deploy',
  'spawnZone',
  'units',
  'spawnSchedule',
  'turnLimit',
  'blurb',
  'teaches',
] as const;

function checkMap(c: Check, p: string, m: Obj, units: Obj): void {
  // `spawnCycle` and `spawnCap` (bosstune): finer spawn knobs for boss and final maps.
  c.keys(m, p, MAP_KEYS, [
    'enemyPool',
    'deck',
    'dev',
    'spawnCycle',
    'spawnCap',
    'starTurn',
    'bonus',
  ]);
  c.label(m.name, `${p}.name`);
  c.str(m.region, `${p}.region`);
  c.oneOf(m.kind, `${p}.kind`, ['battle', 'boss', 'final'] as const);
  c.copy(m.blurb, `${p}.blurb`);
  c.str(m.teaches, `${p}.teaches`);
  if ('dev' in m) c.bool(m.dev, `${p}.dev`);
  if ('enemyPool' in m) checkPool(c, `${p}.enemyPool`, m.enemyPool, units);
  if ('deck' in m) checkDeck(c, `${p}.deck`, m.deck);

  // Rows: 8×8, legal codes, 2–5 houses.
  const rows = c.arr(m.rows, `${p}.rows`);
  let grid: string[] | null = null;
  if (rows) {
    if (rows.length !== BOARD) c.fail(`${p}.rows`, `must have ${BOARD} rows (has ${rows.length})`);
    let ok = rows.length === BOARD;
    rows.forEach((r, y) => {
      const q = `${p}.rows[${y}]`;
      if (typeof r !== 'string') {
        ok = c.fail(q, 'must be a string');
        return;
      }
      if (r.length !== BOARD) ok = c.fail(q, `must be ${BOARD} tiles wide (is ${r.length})`);
      [...r].forEach((ch, x) => {
        if (!TILE_CODES.includes(ch))
          ok = c.fail(q, `has "${ch}" at x=${x}; legal codes are ${TILE_CODES}`);
      });
    });
    if (ok) {
      grid = rows as string[];
      const houses = grid
        .join('')
        .split('')
        .filter((ch) => ch === 'h').length;
      if (houses < MIN_HOUSES || houses > MAX_HOUSES)
        c.fail(`${p}.rows`, `has ${houses} houses; a map needs ${MIN_HOUSES}–${MAX_HOUSES}`);
    }
  }
  const tile = (x: number, y: number): string => grid?.[y]?.[x] ?? '?';

  // Deploy: 3+ distinct walkable tiles.
  const deploy = checkCoords(c, `${p}.deploy`, m.deploy, 3);
  const deploySet = new Set(deploy.map((d) => `${d.x},${d.y}`));
  if (grid)
    deploy.forEach((d, i) => {
      if (!WALKABLE.includes(tile(d.x, d.y)))
        c.fail(
          `${p}.deploy[${i}]`,
          `(${d.x},${d.y}) is "${tile(d.x, d.y)}"; wrights deploy on ${WALKABLE}`,
        );
    });

  // Spawn zone: ground or wet ground, never a deploy tile.
  const zone = checkCoords(c, `${p}.spawnZone`, m.spawnZone, 1);
  zone.forEach((s, i) => {
    const q = `${p}.spawnZone[${i}]`;
    if (grid && !GROUND.includes(tile(s.x, s.y)))
      c.fail(
        q,
        `(${s.x},${s.y}) is "${tile(s.x, s.y)}"; the Drowned surface only on ${GROUND} (R-11.3)`,
      );
    if (deploySet.has(`${s.x},${s.y}`)) c.fail(q, `(${s.x},${s.y}) is also a deploy tile`);
  });

  // Starting Drowned: real defs, on legal tiles, no overlaps.
  const taken = new Map<string, number>();
  const list = c.arr(m.units, `${p}.units`);
  let bosses = 0;
  let phased = 0;
  list?.forEach((e, i) => {
    const q = `${p}.units[${i}]`;
    const o = c.obj(e, q);
    if (!o) return;
    c.keys(o, q, ['def', 'x', 'y'], ['practice']);
    if (o.practice !== undefined && o.practice !== true)
      c.fail(`${q}.practice`, 'is true or absent (R-10.1c)');
    const def = units[o.def as string] as Obj | undefined;
    if (!def) {
      c.fail(`${q}.def`, `"${String(o.def)}" is not a unit`);
      return;
    }
    if (def.side !== 'drowned') {
      c.fail(`${q}.def`, `"${String(o.def)}" is a wright; wrights deploy`);
      return;
    }
    if (def.boss === true) bosses++;
    if (typeof def.nextPhase === 'string') phased++;
    if (!c.int(o.x, `${q}.x`, 0, BOARD - 1) || !c.int(o.y, `${q}.y`, 0, BOARD - 1)) return;
    const size = def.size === 2 ? 2 : 1;
    for (let dy = 0; dy < size; dy++)
      for (let dx = 0; dx < size; dx++) {
        const x = (o.x as number) + dx;
        const y = (o.y as number) + dy;
        const key = `${x},${y}`;
        if (!inBounds(x, y)) {
          c.fail(q, `footprint (${key}) is off the board`);
          continue;
        }
        const t = tile(x, y);
        const standable = WALKABLE.includes(t) || (t === 'c' && def.flier === true);
        if (grid && !standable) c.fail(q, `stands on (${key}), which is "${t}"`);
        if (taken.has(key)) c.fail(q, `overlaps units[${taken.get(key)}] at (${key})`);
        taken.set(key, i);
        if (deploySet.has(key)) c.fail(q, `stands on deploy tile (${key})`);
      }
  });

  // Turns and spawns.
  const sched = c.arr(m.spawnSchedule, `${p}.spawnSchedule`);
  sched?.forEach((n, i) => {
    c.int(n, `${p}.spawnSchedule[${i}]`, 0, BOARD);
  });
  let cycle: unknown[] | null = null;
  if (m.spawnCycle !== undefined) {
    cycle = c.arr(m.spawnCycle, `${p}.spawnCycle`);
    cycle?.forEach((n, i) => {
      c.int(n, `${p}.spawnCycle[${i}]`, 0, BOARD);
    });
    if (cycle && cycle.length === 0) c.fail(`${p}.spawnCycle`, 'needs at least 1 entry');
    if (m.kind === 'battle') c.fail(`${p}.spawnCycle`, 'only boss and final maps repeat a cycle');
  }
  if (m.spawnCap !== undefined) c.int(m.spawnCap, `${p}.spawnCap`, 0, BOARD * BOARD);
  if (m.starTurn !== undefined) c.int(m.starTurn, `${p}.starTurn`, 1, 9);
  const most = Math.max(
    0,
    ...[...(sched ?? []), ...(cycle ?? [])].filter((n): n is number => typeof n === 'number'),
  );
  if (most > zone.length)
    c.fail(`${p}.spawnZone`, `has ${zone.length} tiles but a turn marks ${most}`);
  checkBonus(c, p, m, sched, units);
  if (m.kind === 'battle') {
    // calm16: a regular battle is the calm set-up turn plus four (5); the tutorial keeps 4.
    if (
      c.oneOf(m.turnLimit, `${p}.turnLimit`, [BATTLE_TURNS - 1, BATTLE_TURNS]) &&
      sched &&
      sched.length !== m.turnLimit - 1
    )
      c.fail(`${p}.spawnSchedule`, `needs ${m.turnLimit - 1} entries (no marks on the last turn)`);
    if (bosses > 0) c.fail(`${p}.units`, 'a regular battle has no bosses');
  } else if (m.kind === 'boss' || m.kind === 'final') {
    c.oneOf(m.turnLimit, `${p}.turnLimit`, [0]);
    if (sched && sched.length === 0) c.fail(`${p}.spawnSchedule`, 'needs at least 1 entry');
    if (bosses === 0) c.fail(`${p}.units`, `a ${m.kind} map needs a boss`);
    if (m.kind === 'final' && phased === 0)
      c.fail(`${p}.units`, 'the final map needs a boss with a second phase');
  }
}

/** depth24 (D-087): the bonus goal kinds and the counts each may ask for. */
const BONUS_KINDS = [
  'multiKill',
  'quick',
  'noHurt',
  'weatherKill',
  'fallKill',
  'bumpKill',
  'crushKill',
  'shatterKill',
  'chainKill',
  'feedKill',
] as const;

/**
 * depth24 (D-087): every map a player can meet has one bonus goal (its third star), and its
 * numbers fit the map: a quick turn after the last wave and inside the limit, a count of 2–3 for
 * one strike and 1–3 otherwise, a fall needs a drop on the board, a feed needs the Maelstrom, a
 * bolt through water needs water (or wet ground).
 */
function checkBonus(c: Check, p: string, m: Obj, sched: unknown[] | null, units: Obj): void {
  const q = `${p}.bonus`;
  if (m.bonus === undefined) {
    if (m.dev !== true) c.fail(q, 'is missing: every battle has a bonus goal (depth24)');
    return;
  }
  const b = c.obj(m.bonus, q);
  if (!b) return;
  const kind = b.kind;
  if (!c.oneOf(kind, `${q}.kind`, BONUS_KINDS)) return;
  const rows = Array.isArray(m.rows) ? m.rows.join('') : '';
  if (kind === 'quick') {
    c.keys(b, q, ['kind', 'turn']);
    const limit = typeof m.turnLimit === 'number' ? m.turnLimit : 0;
    let lastWave = 0;
    sched?.forEach((n, i) => {
      if (typeof n === 'number' && n > 0) lastWave = i + 1;
    });
    const min = Math.max(2, lastWave + 1);
    c.int(b.turn, `${q}.turn`, min, limit > 0 ? limit : 12);
    return;
  }
  if (kind === 'noHurt') {
    c.keys(b, q, ['kind']);
    return;
  }
  c.keys(b, q, ['kind'], ['n']);
  if (b.n !== undefined) c.int(b.n, `${q}.n`, kind === 'multiKill' ? 2 : 1, 3);
  if (kind === 'fallKill' && !rows.includes('c')) c.fail(q, 'a fall needs a chasm on the board');
  if (kind === 'chainKill' && !/[wd]/.test(rows))
    c.fail(q, 'a bolt through water needs water or wet ground');
  if (kind === 'feedKill') {
    const list = Array.isArray(m.units) ? (m.units as Obj[]) : [];
    const mouth = list.some((u) => u.def === 'maelstrom' && u.def in units);
    if (!mouth) c.fail(q, 'feeding needs the Maelstrom on the board');
  }
}

/** difficulty20: the level picker and the Settings row; a level's name is a button. */
function checkDifficultyText(c: Check, v: unknown): void {
  const p = 'text.difficulty';
  const d = c.exact(v, p, ['title', 'note', 'label', 'change', 'changeNow', 'back', 'levels']);
  if (!d) return;
  for (const k of ['title', 'label', 'back'] as const) c.label(d[k], `${p}.${k}`);
  c.copy(d.note, `${p}.note`, 75);
  c.copy(d.change, `${p}.change`, 75);
  c.copy(d.changeNow, `${p}.changeNow`, 75);
  const levels = c.exact(d.levels, `${p}.levels`, DIFFICULTY_LEVELS);
  if (!levels) return;
  for (const id of DIFFICULTY_LEVELS) {
    const l = c.exact(levels[id], `${p}.levels.${id}`, ['name', 'line']);
    if (!l) continue;
    c.label(l.name, `${p}.levels.${id}.name`);
    if (typeof l.name === 'string' && l.name.length > 10)
      c.fail(`${p}.levels.${id}.name`, 'is a button: 10 characters at most');
    c.copy(l.line, `${p}.levels.${id}.line`, 60);
  }
}

/** levels21: the Battles list words; `note` and `empty` are sentences, the rest labels. */
function checkLevelsText(c: Check, v: unknown): void {
  const t = c.exact(v, 'text.levels', LEVELS_TEXT_KEYS);
  if (!t) return;
  for (const k of LEVELS_TEXT_KEYS) {
    if (k === 'note' || k === 'empty') c.copy(t[k], `text.levels.${k}`, 90);
    else c.label(t[k], `text.levels.${k}`);
  }
}

/** records21: the Records page words; `note` and each how-to line are sentences. */
function checkLifetimeText(c: Check, v: unknown): void {
  const t = c.exact(v, 'text.lifetime', LIFETIME_TEXT_KEYS);
  if (!t) return;
  for (const k of LIFETIME_TEXT_KEYS) {
    if (k === 'stats') {
      const st = c.exact(t[k], 'text.lifetime.stats', LIFETIME_STAT_KEYS);
      if (st) for (const s of LIFETIME_STAT_KEYS) c.label(st[s], `text.lifetime.stats.${s}`);
    } else if (k === 'achievements') {
      const a = c.obj(t[k], 'text.lifetime.achievements') ?? {};
      for (const [id, line] of Object.entries(a))
        c.copy(line, `text.lifetime.achievements.${id}`, 60);
    } else if (k === 'note') c.copy(t[k], 'text.lifetime.note', 90);
    else c.label(t[k], `text.lifetime.${k}`);
  }
}

/** `text.ui` (hud4): End turn's spoken names, and the inspect panel's tag chips. */
function checkUiText(c: Check, v: unknown): void {
  const ui = c.obj(v, 'text.ui');
  if (!ui) return;
  c.keys(ui, 'text.ui', ['endTurn', 'tags'], ['idle']);
  if ('idle' in ui) {
    const idle = c.exact(ui.idle, 'text.ui.idle', ['act', 'end']);
    if (idle)
      for (const k of ['act', 'end'] as const) {
        const p = `text.ui.idle.${k}`;
        c.copy(idle[k], p, 75);
        if (typeof idle[k] === 'string' && idle[k].trim().split(/\s+/).length > 12)
          c.fail(p, 'is a nudge: 12 words at most');
      }
  }
  const end = c.exact(ui.endTurn, 'text.ui.endTurn', ['skip', 'confirm']);
  if (end) for (const k of ['skip', 'confirm'] as const) c.label(end[k], `text.ui.endTurn.${k}`);
  const tags = c.exact(ui.tags, 'text.ui.tags', UI_TAG_IDS);
  if (!tags) return;
  for (const k of UI_TAG_IDS) {
    const p = `text.ui.tags.${k}`;
    const t = c.exact(tags[k], p, ['label', 'tip']);
    if (!t) continue;
    c.label(t.label, `${p}.label`);
    if (typeof t.label === 'string' && t.label.length > 18)
      c.fail(`${p}.label`, 'is a chip: 18 characters at most');
    c.copy(t.tip, `${p}.tip`, 90);
  }
}

/**
 * The story (story13, docs/design/story13.md): "The Drowning Coast", as data in
 * ./data/story.json, validated here, plus the pure rules for which scene a state is due.
 *
 *   scenes   2–4 lines between battles: the prologue before a run's first battle, a boss's own
 *            meeting before its fight (story17, `meet:<region>`), one after each region boss, "The Eye" before the final battle, the ending (and its "The End" card)
 *            after the Engine breaks
 *   barks    in-battle one-liners (≤10 words) per trigger and hero (src/ui/barks.ts picks them)
 *
 * Kept apart from the content pack (index.ts) so the rules never see it. No DOM.
 */

import type { GameState, WrightId } from '../rules/types';
import raw from './data/story.json' with { type: 'json' };
import { activeLocale, type Locale, localTable } from './locale';
import { FIRST_HERO, STORY_REGION_IDS, WRIGHT_IDS } from './registry';

export const WRIGHTS: readonly WrightId[] = WRIGHT_IDS;

export const BARK_TRIGGERS = [
  'overboard',
  'firstKill',
  'kill',
  'combo',
  'triple',
  'saved',
  'hurt',
  'allyHurt',
  'frozen',
  'slam',
  'won',
  'lowHp',
] as const;
export type BarkTrigger = (typeof BARK_TRIGGERS)[number];

/** Most lines a scene may hold: four fit a 390 × 844 phone with room to spare. */
export const MAX_SCENE_LINES = 4;
/** Longest bark, in words. */
export const MAX_BARK_WORDS = 10;
/** Longest scene line, in characters (two lines of text on a phone). */
export const MAX_LINE_CHARS = 80;
/** story17: longest scene line, in words (a glance, not a paragraph). */
export const MAX_LINE_WORDS = 14;
/**
 * story17: the one bark placeholder, the hurt hero's name. Only `allyHurt` may use it (another
 * hero reacting: "Steady, {name}.").
 */
export const NAME_SLOT = '{name}';

/**
 * portraits16: who may speak in a scene. The three wrights, plus the narration (the old bell, no
 * name shown), a Saltby villager, the Drowned and the bosses. Every one has a portrait of its own
 * (src/ui/portraits.ts); none falls back to a generic face.
 */
export const SPEAKERS = [
  ...WRIGHT_IDS,
  'narrator',
  'villager',
  'drowned',
  'dredger',
  'anchor',
  'choir',
  'engine',
] as const;
export type SpeakerId = (typeof SPEAKERS)[number];

/** A line's expression: the portrait's eyes, brows and mouth. Neutral when left out. */
export const MOODS = ['neutral', 'happy', 'worried'] as const;
export type Mood = (typeof MOODS)[number];

export interface StoryLine {
  who: SpeakerId;
  text: string;
  mood?: Mood;
}
export interface StoryScene {
  kicker: string;
  title: string;
  lines: StoryLine[];
  /** The ending's last card. */
  end?: { title: string; line: string };
}
export interface Story {
  version: 1;
  title: string;
  scenes: Record<string, StoryScene>;
  /** A kicker that replaces a boss scene's own, by regions held after it ("1": Act I ends). */
  acts: Record<string, string>;
  barks: Record<BarkTrigger, Partial<Record<WrightId, string[]>>>;
}

/** Scene ids the game asks for. A region boss scene is `boss:<region>`. */
export const SCENE_IDS = [
  'prologue',
  'prologue:wren',
  'join:osric',
  'join:hesper',
  'meet:reedwater',
  'meet:gale-cliffs',
  'meet:rime-fens',
  'boss:reedwater',
  'boss:gale-cliffs',
  'boss:rime-fens',
  'arrive:gale-cliffs',
  'arrive:rime-fens',
  'lost:reedwater',
  'lost:gale-cliffs',
  'lost:rime-fens',
  'lost:drowned-bay',
  'eye',
  'ending',
  'next-storm',
] as const;

/**
 * story21: a scene that plays straight after another in the same break (the ending's closing
 * beat, "Same time next storm?", after "The End"). Any other scene plays alone.
 */
export const STORY_FOLLOWS: Readonly<Record<string, string>> = { ending: 'next-storm' };

/**
 * polish22: a scene that plays after a battle (a boss's, a loss beat, the ending and its closing
 * beat) leads to a screen, not a fight, so its last tap reads "Tap to continue", never "Tap to play".
 */
export function playsAfterBattle(id: string): boolean {
  return (
    id.startsWith('boss:') ||
    id.startsWith('lost:') ||
    id === 'ending' ||
    id === STORY_FOLLOWS.ending
  );
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** i18n: the length rules are written for English; a translation's fit is the overflow e2e's. */
const STORY_LENGTH_RULE = /chars \(max|words \(max|over 10 words/;

/**
 * Every problem with a story, as readable strings; empty when it is sound. `lenient` (a
 * translation) skips the English length rules.
 */
export function validateStory(s: unknown, lenient = false): string[] {
  if (lenient) return validateStory(s).filter((e) => !STORY_LENGTH_RULE.test(e));
  const out: string[] = [];
  const st = s as Partial<Story> | null;
  if (!st || typeof st !== 'object') return ['story is not an object'];
  if (st.version !== 1) out.push('version must be 1');
  const scenes = st.scenes ?? {};
  for (const id of SCENE_IDS) if (!scenes[id]) out.push(`scene "${id}" is missing`);
  for (const [id, sc] of Object.entries(scenes)) {
    if (!sc.kicker || !sc.title) out.push(`${id}: needs a kicker and a title`);
    if (!Array.isArray(sc.lines) || sc.lines.length < 2 || sc.lines.length > MAX_SCENE_LINES)
      out.push(`${id}: needs 2–${MAX_SCENE_LINES} lines`);
    for (const [i, l] of (sc.lines ?? []).entries()) {
      if (!(SPEAKERS as readonly string[]).includes(l.who))
        out.push(`${id}[${i}]: unknown speaker "${l.who}"`);
      if (l.mood !== undefined && !(MOODS as readonly string[]).includes(l.mood))
        out.push(`${id}[${i}]: unknown mood "${l.mood}"`);
      if (!l.text?.trim()) out.push(`${id}[${i}]: empty line`);
      else if (l.text.length > MAX_LINE_CHARS)
        out.push(`${id}[${i}]: ${l.text.length} chars (max ${MAX_LINE_CHARS})`);
      else if (words(l.text) > MAX_LINE_WORDS)
        out.push(`${id}[${i}]: ${words(l.text)} words (max ${MAX_LINE_WORDS})`);
    }
    if (sc.end && (!sc.end.title || !sc.end.line)) out.push(`${id}: its end card needs words`);
  }
  if (!scenes.ending?.end) out.push('the ending needs a "The End" card');
  // story21: every story region has its own loss beat (a new region needs one too).
  for (const r of STORY_REGION_IDS)
    if (!scenes[`lost:${r}`]) out.push(`scene "lost:${r}" is missing (the loss line there)`);
  for (const [from, to] of Object.entries(STORY_FOLLOWS))
    if (scenes[from] && !scenes[to]) out.push(`${from}: the scene after it, "${to}", is missing`);
  const barks = st.barks ?? ({} as Story['barks']);
  for (const t of BARK_TRIGGERS) {
    const per = barks[t];
    if (!per || Object.keys(per).length === 0) {
      out.push(`barks.${t} is missing`);
      continue;
    }
    for (const [who, lines] of Object.entries(per)) {
      if (!WRIGHTS.includes(who as WrightId)) out.push(`barks.${t}: unknown hero "${who}"`);
      if (!Array.isArray(lines) || lines.length < 2)
        out.push(`barks.${t}.${who}: needs 2+ variants`);
      for (const l of lines ?? []) {
        if (words(l) > MAX_BARK_WORDS) out.push(`barks.${t}.${who}: "${l}" is over 10 words`);
        if (!l.trim()) out.push(`barks.${t}.${who}: empty bark`);
        if (t === 'allyHurt' ? !l.includes(NAME_SLOT) : l.includes('{'))
          out.push(
            `barks.${t}.${who}: "${l}" ${t === 'allyHurt' ? 'needs' : 'may not use'} ${NAME_SLOT}`,
          );
      }
      if (new Set(lines).size !== lines.length) out.push(`barks.${t}.${who}: a repeated line`);
    }
  }
  return out;
}

const cached = new Map<Locale, Story>();
/** The story in the page's locale (content.<l>.json `story` over story.json), validated once. */
export function loadStory(locale: Locale = activeLocale()): Story {
  const hit = cached.get(locale);
  if (hit) return hit;
  const story = localTable('story', raw, locale);
  const errs = validateStory(story, locale !== 'en');
  if (errs.length) throw new Error(`story.json (${locale}): ${errs.join('; ')}`);
  cached.set(locale, story as Story);
  return story as Story;
}

const standard = (g: GameState | null | undefined) => g?.run?.mode === 'standard';

/**
 * The scenes that may play before the battle `g` opens on, most important first (storyDue plays
 * the first one not yet seen, and only one): the prologue for a run's very first battle (at its
 * first turn; Wren's own in the tutorial run), a hero's join scene before the battle they join
 * (roster16), a region boss's meeting before its fight (story17), "The Eye" before the final,
 * and (story21) a region's arrival beat before its first battle. Empty for anything else.
 */
export function scenesBeforeBattle(g: GameState | null | undefined): string[] {
  const run = g?.run;
  const b = g?.battle;
  if (!standard(g) || !run || !b || run.stage !== 'battle') return [];
  if (b.phase === 'won' || b.phase === 'lost') return [];
  if (b.turn > 1) return [];
  const out: string[] = [];
  // roster16: the tutorial run (a short party) opens on Wren alone, and each hero who joins
  // introduces themselves before their first battle.
  const party = Array.isArray(run.party) ? run.party : null;
  if (run.regionsDone.length === 0 && run.battleIndex === 0) {
    out.push(party && party.length === 1 ? `prologue:${FIRST_HERO}` : 'prologue');
  }
  if (party && run.regionsDone.length === 0 && party.length === run.battleIndex + 1) {
    const joined = party[run.battleIndex];
    if (joined && joined !== FIRST_HERO) out.push(`join:${joined}`);
  }
  // story17: a region boss gets a beat of its own as it appears (the boss may speak).
  if (b.kind === 'boss' && run.region) out.push(`meet:${run.region}`);
  if (b.kind === 'final') out.push('eye');
  // story21: the whole party arriving in a region (never the tutorial's short party).
  if (b.kind === 'battle' && run.region && run.battleIndex === 0 && !party)
    out.push(`arrive:${run.region}`);
  return out;
}

/** The first of `scenesBeforeBattle`, or null. */
export function sceneBeforeBattle(g: GameState | null | undefined): string | null {
  return scenesBeforeBattle(g)[0] ?? null;
}

/**
 * The scenes that may play after the battle that left the run at `g`: a region boss's; the
 * ending and its closing beat; or (story21) the loss beat of the region the run was lost in.
 */
export function scenesAfterBattle(g: GameState | null | undefined): string[] {
  const run = g?.run;
  if (!standard(g) || !run) return [];
  if (run.stage === 'won') return ['ending', STORY_FOLLOWS.ending!];
  if (run.stage === 'lost') return run.region ? [`lost:${run.region}`] : [];
  const b = g?.battle;
  if (run.stage === 'reward' && b && b.kind === 'boss' && b.phase === 'won' && run.region)
    return [`boss:${run.region}`];
  return [];
}

/** The first of `scenesAfterBattle`, or null. */
export function sceneAfterBattle(g: GameState | null | undefined): string | null {
  return scenesAfterBattle(g)[0] ?? null;
}

/** The kicker a scene shows: a boss scene names the act it closes, when it closes one. */
export function kickerFor(story: Story, id: string, g: GameState | null | undefined): string {
  const sc = story.scenes[id];
  if (!sc) return '';
  if (id.startsWith('boss:')) {
    const act = story.acts[String(g?.run?.regionsDone.length ?? 0)];
    if (act) return act;
  }
  return sc.kicker;
}

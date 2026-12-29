/**
 * The title: the name in Big Shoulders Display over the deep-sea field, a lamp-gold rule, the
 * one line of what the game is, then the ways in (D-014): Continue (when a run is saved), New
 * run (Start when nothing is saved), and the Daily Squall. A small "Replay the tutorial" sits in
 * the corner. DOM in the overlay's panels layer; the canvas only clears to deep sea.
 *
 * The title plays the title theme (music.md), and when a new build is waiting (R-O1) a small
 * "Update ready · Restart" line in the top corner restarts into it. Only the title listens: an
 * update never interrupts a battle.
 *
 * Behind it all, the title-art backdrop (scenes/title-art): a DOM veil at once, so the buttons
 * paint first, then the diorama of the drowned coast fades in a few frames later.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { createSaveStore } from '@thunderclap-engine/engine/save';
import { createAudio, type SwAudio } from '../audio';
import { loadContent } from '../content';
import { t } from '../content/copy';
import { FLAME_CSS, flameSvg } from '../game/daily/flame';
import type { SwCtx } from '../game/engine';
import { FONT_BODY } from '../game/fonts';
import { mountInstallChip } from '../game/install';
import { onUpdateReady } from '../game/offline/register';
import { linearRgb, PALETTE as P } from '../game/palette';
import { discordUi, watchDiscordUi } from '../stormwatch/ui';
import { ensureCarnivalShell } from '../ui/carnival';
import { openHowTo } from '../ui/howto';
import { openSettings } from '../ui/settings';
import { mountTitleBackdrop, type TitleBackdrop } from './title-art';

// flow15: two short lines a first-time player reads at a glance (was 20 words).
export const TAGLINE = t('title.tagline');

const SEA = linearRgb(P.deepSea);
const MUTED = 'rgba(221, 210, 179, 0.72)';

/** The title's own additions to the shell's `.sw-screen` / `.sw-btn` (game/styles.ts). */
const CSS = `
.sw-title__actions { display: flex; flex-direction: column; align-items: stretch; gap: 10px;
  width: min(100%, 360px); }
.sw-title__actions .sw-btn { width: 100%; }
.sw-title__discord[hidden] { display: none; }
.sw-title__pair { display: flex; gap: 10px; }
.sw-title__pair > .sw-btn { flex: 1 1 0; min-width: 0; padding: 0 12px; }
/* Continue is two lines at every size: the word, then the saved place under it in smaller
   plain letters that may wrap. The button grows to hold them, so nothing is ever cut off. */
.sw-title__actions [data-testid='continue'] { display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 3px; height: auto; padding: 7px 12px;
  line-height: 1.05; }
.sw-title__dot { display: none; }
.sw-title__where { display: block; max-width: 100%; font-family: ${FONT_BODY}; font-weight: 600;
  font-size: 14px; line-height: 1.2; letter-spacing: 0.01em; text-transform: none;
  overflow-wrap: anywhere; text-wrap: balance; }
/* The paired buttons share a row on one line each ("Daily Squall #3" wrapped to two at 1280x720:
   critic, launch1): a slightly smaller face, and a wider column where the screen has room. */
.sw-title__pair > .sw-btn { padding-top: 4px; padding-bottom: 4px; line-height: 1.05;
  white-space: nowrap; font-size: clamp(16px, 2.8vmin, 24px); letter-spacing: 0.05em; }
/* fix29a (panel23e #4): a label too long for its half ("↻ REPETIR BORRASCA #14", 187 px in a
   168 px button) takes two balanced lines rather than run past the border; one that fits stays one. */
.sw-title__pair > .sw-btn { white-space: normal; text-wrap: balance; }
@media (min-width: 700px) { .sw-title__actions { width: min(100%, 440px); } }
/* fix26b: Larger text scales this face too (to 21-31 px), so a pair label may take two lines. */
:root[data-sw-text] .sw-title__pair > .sw-btn { white-space: normal; text-wrap: balance; overflow-wrap: anywhere; }
/* A short landscape phone has no height for two-line pair labels: there the pair keeps its own
   size (the menu's capped chrome, as D-086 caps the battle's). */
@media (max-height: 460px) {
  :root[data-sw-text] .sw-title__pair > .sw-btn { --tc-text-scale: 1; white-space: nowrap; }
  /* One line here, clear of the badge on its own: the words stay centred. */
  .sw-title__pair > .sw-btn.sw-title__daily--streak { padding-top: 4px; padding-bottom: 4px; }
}
/* tidy36 (667x375 and 844x390, Spanish, Larger, a streak): "✓ REPETIR BORRASCA #13" on its one
   line was 9 px wider than its half of the row and ran past the border. On a short landscape
   phone the pair's labels keep closer letters and a slimmer inner margin, with room left for a
   three-digit squall number. */
@media (orientation: landscape) and (max-height: 460px) {
  .sw-title__pair > .sw-btn { padding-left: 4px; padding-right: 4px; letter-spacing: 0.01em; }
  .sw-title__pair .sw-title__tick { margin-right: 0.25em; }
}
/* Today's squall already played: still there to replay, but quieter, with a tick. */
.sw-btn.sw-title__daily--done { color: rgba(221, 210, 179, 0.78); border-style: dashed; }
.sw-title__tick { color: ${P.lamp}; margin-right: 0.35em; }
/* fix23a: played but not won: no tick, a plain retry mark in the button's own colour. */
.sw-title__tick--lost { color: inherit; }
/* hook28: the daily streak: a flame and the days, a pill on the Daily button's top corner. */
.sw-btn.sw-title__daily--streak { position: relative; overflow: visible; }
.sw-title__streak { position: absolute; top: -12px; right: 8px; z-index: 1; display: inline-flex;
  align-items: center; gap: 3px; padding: 2px 8px 2px 5px; border-radius: 999px;
  font-family: ${FONT_BODY}; font-weight: 800; font-size: 15px; line-height: 1.2; letter-spacing: 0;
  color: #ffe9a8; background: #2a1a0c; border: 2px solid #060f12;
  box-shadow: inset 0 0 0 1px rgba(255, 170, 60, 0.7), 0 2px 0 rgba(2, 8, 10, 0.7);
  text-shadow: none; pointer-events: none; font-variant-numeric: tabular-nums; }
.sw-title__streak .sw-flame { font-size: 16px; }
/* focus35 (panel23j-a/b): a label on two lines (Larger text, or Spanish) ran its first line under
   the badge ("✓ REPLAY" / "✓ REPETIR"). The badge rides higher, and the words start below it. */
.sw-title__pair > .sw-btn.sw-title__daily--streak { padding-top: 18px; padding-bottom: 8px; }
.sw-title__pair > .sw-btn.sw-title__daily--streak > .sw-title__streak { top: -15px; }
/* es37 (panel23l-b #4, 667x375, Spanish, Larger, a daily-only player: no run, so the Daily button
   stands alone under Play): its one line ran under the badge ("…#1[🔥3]"). On a short screen the
   lone Daily button's words start below the badge, as the pair's do. */
@media (max-height: 460px) {
  .sw-title__actions > .sw-btn.sw-title__daily--streak { padding-top: 20px; padding-bottom: 2px; }
}
.sw-title__streak[data-state='risk'] { color: #d8cdb0; background: #1c2528;
  box-shadow: inset 0 0 0 1px rgba(221, 210, 179, 0.45), 0 2px 0 rgba(2, 8, 10, 0.7); }
.sw-title__streak[data-state='safe'] .sw-flame { animation: sw-flame-lick 1.6s ease-in-out infinite;
  transform-origin: 50% 90%; }
@keyframes sw-flame-lick { 0%, 100% { transform: scale(1, 1); } 50% { transform: scale(0.94, 1.1); } }
@media (prefers-reduced-motion: reduce) { .sw-title__streak .sw-flame { animation: none; } }
${FLAME_CSS}
.sw-title__stars { margin-left: 0.5em; color: var(--sc-gold, ${P.lamp}); white-space: nowrap; }
.sw-title__ask { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px;
  background: ${P.deepSea}; border: 2px solid ${P.moss}; border-radius: 3px; }
.sw-title__ask p { margin: 0; font-size: clamp(15px, 2.6vmin, 20px); line-height: 1.3;
  color: ${P.whitewash}; }
.sw-btn.sw-btn--quiet { color: ${P.bone}; background: ${P.deepSea}; border-color: ${P.moss}; }
/* Opaque over the title art (critic, launch1: the board's houses showed through the words). */
.sw-title .sw-disc-entry { background: ${P.deepSea}; }
@media (hover: hover) {
  .sw-btn.sw-btn--quiet:hover { background: ${P.slate}; }
}
.sw-btn.sw-btn--quiet:active { background: ${P.slate}; }
.sw-title__corner {
  position: absolute;
  left: max(clamp(4px, 1.2vmin, 14px), var(--sw-safe-left));
  bottom: max(clamp(0px, 0.6vmin, 10px), var(--sw-safe-bottom));
  display: flex; align-items: center; gap: 6px;
  /* fix23a (panel23): clear of the version in the right corner; a third link (Replay the
     tutorial) wraps to its own row instead of running under the version. */
  right: max(104px, var(--sw-safe-right));
  flex-wrap: wrap; row-gap: 0;
}
.sw-title__link { min-height: 44px; min-width: 44px; padding: 0 10px; background: none; border: 0;
  font: 13px/1 inherit; font-family: inherit; color: ${MUTED}; text-decoration: underline;
  text-underline-offset: 3px; cursor: pointer; touch-action: manipulation; pointer-events: auto; }
.sw-title__link:focus-visible { outline: 2px solid ${P.whitewash}; outline-offset: 2px; }
.sw-title__link:disabled { text-decoration: none; cursor: default; }
.sw-title__update {
  position: absolute;
  top: max(clamp(0px, 0.6vmin, 10px), var(--sw-safe-top));
  right: max(clamp(4px, 1.2vmin, 14px), var(--sw-safe-right));
  color: ${P.bone};
}
@media (orientation: landscape) and (max-height: 500px) {
  /* Clear of the corner's "How to play" (about 100 px) on both sides: at 667 px a 520 px column
     ran over it (discord e2e). */
  .sw-title__actions { width: min(100%, 520px, calc(100% - 208px)); gap: 8px; }
  .sw-title__actions .sw-btn { min-height: 46px; }
  /* With the Discord entry (D-028) as a fourth row, a saved run's title stays one screen. */
  .sw-title__actions:has(> .sw-title__discord:not([hidden])) { gap: 6px; }
  .sw-title__actions:has(> .sw-title__discord:not([hidden])) [data-testid='continue'] {
    padding-top: 4px; padding-bottom: 4px; }
}
`;

function ensureStyle(doc: Document) {
  if (doc.getElementById('sw-title-style')) return;
  const st = doc.createElement('style');
  st.id = 'sw-title-style';
  st.textContent = CSS + CARNIVAL_TITLE;
  doc.head.append(st);
  ensureCarnivalShell(doc);
}

/**
 * The title in the casual skin (D-032 layout, wave 7 "Stormlit" colour): a chunky bone name lit
 * by the lantern, one big lantern-gold Start, glass for the rest. Kept after the title's own
 * rules so it wins.
 */
const CARNIVAL_TITLE = `
.sw-title__name { color: var(--sc-text); font-size: clamp(48px, min(17vmin, 12.5vw), 184px); letter-spacing: 0.01em;
  -webkit-text-stroke: 8px var(--sc-line); paint-order: stroke fill;
  text-shadow: 0 6px 0 var(--sc-line), 0 0 28px rgba(255, 179, 71, 0.35), 0 10px 24px rgba(6, 15, 18, 0.55); }
.sw-title__rule { height: 6px; border-radius: 3px; background: var(--sc-gold);
  box-shadow: 0 3px 0 var(--sc-line), 0 0 14px rgba(243, 227, 189, 0.45); }
.sw-title__tag { color: var(--sc-text); font-weight: 600; text-shadow: 0 2px 0 var(--sc-line), 0 0 12px rgba(6, 15, 18, 0.8);
  font-size: clamp(16px, 2.6vmin, 22px); }
.sw-title__actions { gap: 14px; }
.sw-title__actions > .sw-btn:first-child { min-height: 72px; font-size: clamp(30px, 5vmin, 40px); }
.sw-btn.sw-title__daily--done { color: var(--sc-soft); border-style: solid; }
.sw-title__tick { color: var(--sc-heal); }
.sw-title__tick.sw-title__tick--lost { color: inherit; }
.sw-title__ask { background: var(--sc-glass-solid); border: 3px solid var(--sc-line); border-radius: 14px;
  box-shadow: var(--sc-glass-shadow); }
.sw-title__ask p { color: var(--sc-text); }
.sw-title .sw-disc-entry { background: var(--sc-glass); border-radius: 14px; }
.sw-title__link { color: var(--sc-text); font-size: 15px; text-shadow: 0 1px 0 var(--sc-line), 0 0 6px var(--sc-line); }
.sw-title__version { color: var(--sc-soft); text-shadow: 0 1px 0 var(--sc-line); }
@media (orientation: landscape) and (max-height: 500px) {
  .sw-title__actions > .sw-btn:first-child { min-height: 56px; font-size: 28px; }
  .sw-title__name { -webkit-text-stroke-width: 6px; }
}
/* screens5 (critic4 #13, uxa11y #22/#23): in portrait the name sits in the upper third and the
   buttons stop above the heroes on the island; in landscape the column stays narrow enough to
   leave Hesper, on the right, in view. */
@media (orientation: portrait) {
  .sw-screen.sw-title { justify-content: flex-start;
    padding-top: max(clamp(48px, 11vh, 120px), var(--sw-safe-top)); }
  .sw-title__actions { gap: 10px; }
  .sw-title__actions > .sw-btn:first-child { min-height: 64px; }
}
@media (orientation: portrait) and (max-height: 800px) {
  .sw-screen.sw-title { padding-top: max(72px, 9vh, var(--sw-safe-top)); gap: 10px; }
  .sw-title__tag { font-size: 16px; }
  .sw-title__actions > .sw-btn:first-child { min-height: 58px; }
}
@media (orientation: landscape) and (max-height: 500px) {
  .sw-title__actions { width: min(100%, 380px, calc(100% - 208px)); }
  .sw-title .sw-disc-entry__why { white-space: normal; font-size: 12px; }
  /* settings20: How to play and Settings stack in the corner, clear of the Link Discord line. */
  .sw-title__corner { flex-direction: column; align-items: flex-start; }
  /* fit34 (panel23i-b, 667x375 at Larger text): "Cómo se juega" and "Ajustes" grew to 172 px and
     lay over New run and the "Start over?" box, and the name was cut at the top. The corner now
     keeps to the gutter the button column leaves (its labels wrap inside it), the name and the
     tagline take less height, and while "Start over?" asks, the rows under it step aside. */
  .sw-screen.sw-title { --sw-title-col: min(380px, calc(100vw - 238px)); gap: 6px;
    padding-top: max(8px, var(--sw-safe-top)); padding-bottom: max(8px, var(--sw-safe-bottom)); }
  .sw-title__actions { width: min(100%, var(--sw-title-col)); }
  .sw-title__name { font-size: clamp(40px, 13vmin, 60px); }
  :root[data-sw-text] .sw-title__tag { --tc-text-scale: 1.1; }
  .sw-title__corner { right: auto; flex-wrap: nowrap; row-gap: 2px;
    max-width: calc((100vw - var(--sw-title-col)) / 2 - 8px - max(clamp(4px, 1.2vmin, 14px), var(--sw-safe-left))); }
  .sw-title__corner > .sw-title__link { max-width: 100%; white-space: normal; overflow-wrap: anywhere;
    line-height: 1.1; text-align: left; }
}
/* fit34: on a short screen (360x640 too: there Battles slid under "How to play") the rows under
   "Start over?" step aside while it asks, so the question and its two answers have the room. */
@media (max-height: 700px) {
  .sw-title__actions:has(> .sw-title__ask) > .sw-title__pair,
  .sw-title__actions:has(> .sw-title__ask) > .sw-title__discord { display: none; }
}
/* focus35 (panel23j-b, 360x640, Spanish, Larger, a returning player with Discord): the corner's
   "Cómo se juega" lay over the Link Discord line. On a short portrait screen the corner joins the
   column, under everything else (it can't lie over any of it), and the name sits higher to make
   the room. */
@media (orientation: portrait) and (max-height: 700px) {
  .sw-screen.sw-title { padding-top: max(24px, var(--sw-safe-top)); gap: 8px;
    padding-bottom: max(2px, var(--sw-safe-bottom)); }
  .sw-title__actions { gap: 8px; }
  .sw-title__corner { position: static; margin-top: auto; align-self: stretch;
    margin-left: calc(max(clamp(4px, 1.2vmin, 14px), var(--sw-safe-left)) - clamp(12px, 4vmin, 48px));
    margin-right: calc(100px - clamp(12px, 4vmin, 48px)); row-gap: 2px; }
}
/* flow15 (panel: Discord outweighed Start and Daily): one primary CTA. Link Discord is a quiet
   line under the buttons, no rim and no fill: still a real 44 px target, never greyed out. */
.sw-title .sw-disc-entry:not([data-linked]) { flex-direction: row; flex-wrap: wrap; gap: 2px 8px;
  min-height: 44px; padding: 2px 8px; color: var(--sc-text); background: none; border: 0; box-shadow: none; }
.sw-title .sw-disc-entry:not([data-linked]) .sw-disc-entry__name { font-family: inherit; font-size: 15px;
  font-weight: 700; letter-spacing: 0; text-transform: none; color: var(--sc-text); white-space: nowrap; flex: none;
  text-decoration: underline; text-underline-offset: 3px; text-shadow: 0 1px 0 var(--sc-line), 0 0 6px var(--sc-line); }
.sw-title .sw-disc-entry:not([data-linked]) .sw-disc-entry__why { font-size: 13px; color: var(--sc-soft);
  text-shadow: 0 1px 0 var(--sc-line); }
/* How to play: a small glass chip, so the way to learn reads as a button, below Daily in weight. */
.sw-title__corner > [data-testid='how-to-play'], .sw-title__corner > [data-testid='title-settings'] { min-height: 44px; padding: 0 16px; border-radius: 22px;
  background: var(--sc-glass); border: 2px solid var(--sc-line); text-decoration: none; font-weight: 700; }
@media (orientation: landscape) and (max-height: 500px) {
  .sw-title__corner > [data-testid='how-to-play'], .sw-title__corner > [data-testid='title-settings'] { padding: 3px 12px; }
}
.sw-title .sw-disc-entry[data-linked] .sw-disc-entry__name { color: var(--sc-soft); }
`;

export interface TitleOptions {
  version: string;
  onStart(): void;
  /**
   * When a run is saved (D-014): the first button reads "Continue · <label>" and calls
   * `onContinue`; Start becomes the second ("New run").
   */
  continueLabel?: string | null;
  onContinue?(): void;
  /** The Daily Squall (D-014): a button after New run, labelled `dailyLabel`. */
  onDaily?(): void;
  dailyLabel?: string | null;
  /**
   * Today's squall is already in the record: the button reads "✓ Replay <dailyLabel>"-style
   * (`dailyPlayedLabel`), dimmer, and still plays it (the best try counts).
   */
  dailyPlayed?: boolean;
  /** fix23a: today's best try was a win. Played but lost shows a retry mark, never the tick. */
  dailyWon?: boolean;
  dailyPlayedLabel?: string | null;
  /**
   * hook28: the daily streak (played days in a row), a flame and the count on the Daily button.
   * `safe`: today is played, lit. `risk`: it reaches yesterday and today is not played; the
   * flame is an ember and the line under the name says to play today. Absent or 0 days: nothing.
   */
  streak?: { days: number; state: 'none' | 'risk' | 'safe'; ended?: number } | null;
  /** "Replay the tutorial": forget the tutorial's progress, so the next run's first battle teaches. */
  onReplayTutorial?(): void;
  /**
   * levels21: the Battles list (replay a won battle for stars), offered once a battle is won.
   * The button reads "Battles ★ 12": `stars` is the record's total. `openNow` opens the list as
   * the title comes up (Back from a replay).
   */
  battles?: {
    label: string;
    stars: number;
    starsLabel: string;
    openNow?: boolean;
    /** fix25b: `instant` (Back from a replay) opens the list with no fade over the title. */
    onOpen(o?: { instant?: boolean }): void;
  };
  /**
   * records21: the Records page (lifetime counts and achievements), offered once a battle has
   * ended. Beside Battles when both show, as quiet.
   */
  records?: { label: string; onOpen(): void };
  /**
   * story21: "Same time next storm?" after a won run (scenes/story.ts nextStormNudge). Replaces
   * the tagline while no run is saved.
   */
  nudge?: string | null;
}

/**
 * The one-shot note, kept across a language reload, that Settings should come back open: when
 * the change was made, in the engine save store (slot `langback`; never web storage by hand,
 * CLAUDE.md non-negotiable 7). A note older than a minute is stale and is dropped.
 */
interface LangBack {
  at: number;
}
const LANG_BACK_MS = 60_000;
function langRefocus(set: boolean): boolean {
  try {
    const store = createSaveStore<LangBack>({
      game: 'squallwright',
      slot: 'langback',
      version: 1,
      defaults: () => ({ at: 0 }),
      schema: (v: unknown): v is LangBack =>
        typeof v === 'object' && v !== null && typeof (v as LangBack).at === 'number',
      debounceMs: 0,
    });
    if (set) {
      store.set({ at: Date.now() });
      store.flush();
      return true;
    }
    const { at } = store.get();
    if (at === 0) return false;
    store.set({ at: 0 });
    store.flush();
    return Date.now() - at < LANG_BACK_MS;
  } catch {
    return false;
  }
}

export function createTitleScene(ctx: SwCtx, opts: TitleOptions): Scene<unknown, Frame, Camera> {
  let el: HTMLElement | null = null;
  let audio: SwAudio | null = null;
  let backdrop: TitleBackdrop | null = null;
  let offUpdate: (() => void) | null = null;
  let offDiscord: (() => void) | null = null;
  let offInstall: (() => void) | null = null;
  let offStack: (() => void) | null = null;
  // Enter on the focused button is both a click and a `confirm`: start once.
  let started = false;
  /** Settings, opened for the player with focus on the language (after a language reload). */
  let reopenSettings: (() => void) | null = null;
  const once = (fn: () => void) => () => {
    if (started) return;
    started = true;
    fn();
  };
  const start = once(() => opts.onStart());
  // What Enter does with nothing focused: Continue when a run is saved, never a silent New run.
  let enterKey: () => void = start;
  return {
    name: 'title',
    enter() {
      const doc = ctx.ui.layers.panels.ownerDocument;
      ensureStyle(doc);
      const btn = (text: string, testid: string, run: () => void, quiet = false) => {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = quiet ? 'sw-btn sw-btn--quiet' : 'sw-btn';
        b.dataset.testid = testid;
        b.textContent = text;
        b.addEventListener('click', run);
        return b;
      };
      el = doc.createElement('section');
      el.className = 'sw-screen sw-title';
      el.dataset.testid = 'title';
      const name = doc.createElement('h1');
      name.className = 'sw-title__name';
      name.textContent = 'Squallwright'; // copy-ok: the game's name, the same in every language
      const rule = doc.createElement('div');
      rule.className = 'sw-title__rule';
      const tag = doc.createElement('p');
      tag.className = 'sw-title__tag';
      // story21: after a won run, with none saved, the line nudges a new one.
      const nudge = opts.continueLabel == null ? (opts.nudge ?? null) : null;
      // hook28: a streak that ends tonight outranks both: it says so, and what to do.
      const streak = opts.onDaily && opts.streak && opts.streak.days > 0 ? opts.streak : null;
      const streakDays = streak ? t('hook.streak.days', { n: streak.days }) : '';
      const atRisk = streak?.state === 'risk';
      // fix29a (panel23e #5): a streak a missed day just ended says so, and to start again (until
      // a new one starts), rather than vanish without a word. fix30a: a 1-day streak too, in its
      // own gentler words ("ended at 1 day" reads like a scold).
      const ended = opts.onDaily && !streak ? (opts.streak?.ended ?? 0) : 0;
      tag.textContent = atRisk
        ? t('hook.streak.risk', { days: streakDays })
        : ended === 1
          ? t('hook.streak.endedOne')
          : ended
            ? t('hook.streak.ended', { days: t('hook.streak.days', { n: ended }) })
            : (nudge ?? TAGLINE);
      if (atRisk) tag.dataset.testid = 'streak-risk';
      else if (ended) tag.dataset.testid = 'streak-ended';
      else if (nudge) tag.dataset.testid = 'next-storm';

      const actions = doc.createElement('div');
      actions.className = 'sw-title__actions';
      const label = opts.continueLabel;
      const resume = label != null && opts.onContinue ? opts.onContinue : null;
      // New run over a saved run asks first (it ends that run): the row under Continue turns
      // into "Start over? Your current run ends." with the two answers, and back again.
      let pair: HTMLElement | null = null;
      let ask: HTMLElement | null = null;
      const askNewRun = () => {
        if (started || !pair || ask) return;
        const box = doc.createElement('div');
        box.className = 'sw-title__ask';
        box.dataset.testid = 'new-run-ask';
        box.setAttribute('role', 'alertdialog');
        box.setAttribute('aria-label', t('title.ask.label'));
        const line = doc.createElement('p');
        line.textContent = t('title.ask.line');
        const row = doc.createElement('div');
        row.className = 'sw-title__pair';
        const keep = btn(t('title.ask.keep'), 'new-run-keep', () => {
          box.replaceWith(pair as HTMLElement);
          ask = null;
          startBtn.focus();
        });
        row.append(keep, btn(t('title.ask.go'), 'new-run-confirm', start, true));
        box.append(line, row);
        pair.replaceWith(box);
        ask = box;
        keep.focus();
      };
      const startBtn = btn(
        t(resume ? 'title.newRun' : 'title.start'),
        'start',
        resume ? askNewRun : start,
        !!resume,
      );
      enterKey = resume ? once(resume) : start;
      const dailyBtn = opts.onDaily
        ? btn(
            opts.dailyPlayed
              ? (opts.dailyPlayedLabel ?? opts.dailyLabel ?? t('daily.title'))
              : (opts.dailyLabel ?? t('daily.title')),
            'daily',
            once(() => opts.onDaily?.()),
            true,
          )
        : null;
      if (dailyBtn && opts.dailyPlayed) {
        // Played today: a mark before the words, and the button says why it looks done.
        // fix23a (panel23 P7): the green tick is for a won day only; a lost day gets a retry
        // mark and says it is not won yet.
        const won = opts.dailyWon !== false;
        const words = dailyBtn.textContent?.trim() ?? '';
        dailyBtn.classList.add(won ? 'sw-title__daily--done' : 'sw-title__daily--lost');
        dailyBtn.dataset.played = 'true';
        dailyBtn.dataset.won = String(won);
        const tick = doc.createElement('span');
        tick.className = won ? 'sw-title__tick' : 'sw-title__tick sw-title__tick--lost';
        tick.setAttribute('aria-hidden', 'true');
        tick.textContent = won ? '✓' : '↻';
        dailyBtn.prepend(tick);
        dailyBtn.setAttribute(
          'aria-label',
          t(won ? 'title.playedToday' : 'title.playedNotWon', { label: words }),
        );
      }
      if (dailyBtn && streak) {
        // hook28: the flame and the day count ride the button's corner (no width taken from its
        // words). The button's name says the streak and what keeps it.
        const badge = doc.createElement('span');
        badge.className = 'sw-title__streak';
        badge.dataset.testid = 'title-streak';
        badge.dataset.days = String(streak.days);
        badge.dataset.state = streak.state;
        badge.setAttribute('aria-hidden', 'true');
        badge.append(flameSvg(doc), String(streak.days));
        dailyBtn.classList.add('sw-title__daily--streak');
        const said = dailyBtn.getAttribute('aria-label') ?? dailyBtn.textContent?.trim() ?? '';
        dailyBtn.append(badge);
        dailyBtn.setAttribute(
          'aria-label',
          `${said}. ${t(atRisk ? 'hook.streak.ariaRisk' : 'hook.streak.ariaSafe', { days: streakDays })}`,
        );
      }
      if (resume) {
        // Continue leads; New run and the Daily Squall share the row under it.
        const cont = btn(t('words.go.continue'), 'continue', once(resume));
        if (label) {
          // "Continue · The Reedwater, battle 2 of 3": the place drops to its own smaller line
          // where the row is narrow (portrait).
          const dot = doc.createElement('span');
          dot.className = 'sw-title__dot';
          dot.textContent = ' · ';
          const where = doc.createElement('span');
          where.className = 'sw-title__where';
          where.textContent = label;
          cont.append(dot, where);
        }
        actions.append(cont);
        pair = doc.createElement('div');
        pair.className = 'sw-title__pair';
        pair.append(startBtn);
        if (dailyBtn) pair.append(dailyBtn);
        actions.append(pair);
      } else {
        actions.append(startBtn);
        if (dailyBtn) actions.append(dailyBtn);
      }

      // levels21: "Battles ★ 12", under the ways in, as quiet as the Daily Squall. records21:
      // Records shares its row.
      const quietRow: HTMLElement[] = [];
      let openBattles: ((instant?: boolean) => void) | null = null;
      let battlesBtn: HTMLElement | null = null;
      if (opts.battles) {
        const bt = opts.battles;
        openBattles = (instant = false) => {
          if (!started && !ctx.ui.stack.hasModal) bt.onOpen({ instant });
        };
        const b = btn(bt.label, 'battles', () => openBattles?.(), true);
        b.classList.add('sw-title__battles');
        const stars = doc.createElement('span');
        stars.className = 'sw-title__stars';
        stars.dataset.testid = 'title-stars';
        stars.dataset.stars = String(bt.stars);
        stars.textContent = `★ ${bt.stars}`;
        b.append(stars);
        b.setAttribute('aria-label', `${bt.label}. ${bt.starsLabel}`);
        battlesBtn = b;
        quietRow.push(b);
      }
      if (opts.records) {
        const rec = opts.records;
        quietRow.push(
          btn(
            rec.label,
            'title-records',
            () => {
              if (!started && !ctx.ui.stack.hasModal) rec.onOpen();
            },
            true,
          ),
        );
      }
      if (quietRow.length > 1) {
        const row = doc.createElement('div');
        row.className = 'sw-title__pair';
        row.append(...quietRow);
        actions.append(row);
      } else actions.append(...quietRow);

      // Last, and quietest: Link Discord (or "✓ Linked as X"), only when a hub is on (D-028).
      // Nothing at all in the shipped build: no hub, no slot.
      const discord = doc.createElement('div');
      discord.className = 'sw-title__discord';
      const fillDiscord = () => {
        const ui = discordUi();
        const entry = ui?.titleEntry() ?? null;
        discord.replaceChildren(...(entry ? [entry] : []));
        discord.hidden = !entry;
        ui?.setCalm({});
      };
      actions.append(discord);
      fillDiscord();
      offDiscord = watchDiscordUi(fillDiscord);

      const version = doc.createElement('p');
      version.className = 'sw-title__version';
      version.textContent = `v${opts.version}`;
      el.append(name, rule, tag, actions, version);

      // Always reachable: the how-to cards, and (when offered) the tutorial again.
      const corner = doc.createElement('div');
      corner.className = 'sw-title__corner';
      const how = doc.createElement('button');
      how.type = 'button';
      how.className = 'sw-title__link';
      how.dataset.testid = 'how-to-play';
      how.textContent = t('howto.title');
      how.addEventListener('click', () => {
        if (!started) openHowTo(ctx.ui.stack, doc, loadContent().text.howto);
      });
      // settings20: Settings (sound, motion, text size, About, Reset progress), beside How to play.
      const gear = doc.createElement('button');
      gear.type = 'button';
      gear.className = 'sw-title__link';
      gear.dataset.testid = 'title-settings';
      gear.textContent = t('title.settings');
      const settings = () =>
        openSettings({
          stack: ctx.ui.stack,
          doc,
          from: 'title',
          audio,
          onLanguage: () => {
            langRefocus(true);
            doc.defaultView?.location.reload();
          },
        });
      gear.addEventListener('click', () => {
        if (!started) settings();
      });
      reopenSettings = () => {
        lastControl = gear;
        settings();
        const pick = doc.querySelector<HTMLElement>(
          '[data-testid^="set-lang-"][aria-pressed="true"]',
        );
        pick?.focus();
      };
      corner.append(how, gear);
      el.append(corner);
      if (opts.onReplayTutorial) {
        const replay = opts.onReplayTutorial;
        const link = doc.createElement('button');
        link.type = 'button';
        link.className = 'sw-title__link';
        link.dataset.testid = 'replay-tutorial';
        link.textContent = t('title.replay');
        link.addEventListener('click', () => {
          replay();
          link.textContent = t('title.replayed');
          link.disabled = true;
        });
        corner.append(link);
      }
      ctx.ui.layers.panels.append(el);
      started = false;
      // cont34 (panel23i-b #2): the title sits beside the panel stack, not in it, so a modal over
      // it (the Battles list Back from a replay opens, How to play, Settings) left its buttons
      // live underneath: screen readers still read "Continue · The Reedwater, battle 2 of 4" and
      // a tap aimed at Continue landed on the list's top row (a replay). Under a modal it is inert.
      // focus35 (panel23j-a #2): the button that opened the panel gets focus back when it closes.
      // The stack can't do it: it restores focus before telling its listeners, while the title is
      // still inert, so it sends focus to its home (the canvas) instead. And by the time this
      // listener hears of the open, the panel has already taken focus. So the title remembers its
      // last focused or pressed control itself, and after the close takes focus back from wherever
      // the stack left it (the canvas, or nothing), never from a panel still open.
      let opener: HTMLElement | null = null;
      let lastControl: HTMLElement | null = null;
      const noteControl = (e: Event) => {
        const c = (e.target as Element | null)?.closest?.('button, a[href], [tabindex]');
        if (c instanceof HTMLElement && el?.contains(c)) lastControl = c;
      };
      el.addEventListener('focusin', noteControl);
      el.addEventListener('pointerdown', noteControl, true);
      const syncInert = () => {
        const screen = el;
        if (!screen) return;
        const covered = ctx.ui.stack.hasModal;
        if (covered === screen.inert) return;
        if (covered) {
          const a = doc.activeElement;
          opener = a instanceof HTMLElement && screen.contains(a) ? a : lastControl;
        }
        screen.inert = covered;
        screen.toggleAttribute('inert', covered);
        if (!covered) {
          const back = opener;
          opener = null;
          const a = doc.activeElement;
          const lost =
            !a ||
            a === doc.body ||
            a === doc.documentElement ||
            !(screen.contains(a) || a.closest('.tc-panel-host'));
          if (back?.isConnected && lost) back.focus({ preventScroll: true });
        }
      };
      offStack = ctx.ui.stack.onChange(syncInert);
      syncInert();

      // A new build is waiting (offline.md R-O1): offer it here, never mid-battle.
      const host = el;
      offUpdate = onUpdateReady((restart) => {
        if (host.querySelector('[data-testid="update-ready"]')) return;
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'sw-title__link sw-title__update';
        b.dataset.testid = 'update-ready';
        b.textContent = t('title.update');
        b.addEventListener('click', () => restart());
        host.append(b);
      });
      // pwa20: "Add to home screen", once, after a won battle, on a phone (game/install.ts).
      offInstall = mountInstallChip(host);

      audio = createAudio(ctx);
      audio.setTheme('title');
      backdrop = mountTitleBackdrop(ctx);
      // fix25b (panel23c N6): Back from a replay lands on the list itself, not a title flash.
      if (opts.battles?.openNow) {
        // Opened for the player (Back from a replay): Battles is the button it belongs to.
        lastControl = battlesBtn;
        openBattles?.(true);
      } else if (langRefocus(false)) {
        // title36 (panel23k-b): a language change reloads the page into the new words, and focus
        // fell to the page itself. Settings comes back open, in the new words, with focus on the
        // language the player just picked; closing it gives focus back to Settings.
        reopenSettings?.();
      }
    },
    exit() {
      offStack?.();
      offStack = null;
      offDiscord?.();
      offDiscord = null;
      discordUi()?.setCalm(false);
      backdrop?.dispose();
      backdrop = null;
      offUpdate?.();
      offUpdate = null;
      offInstall?.();
      offInstall = null;
      audio?.dispose();
      audio = null;
      el?.remove();
      el = null;
    },
    update(dt) {
      audio?.update(dt);
      backdrop?.update(dt);
      // Enter on a focused button is already its click; with nothing focused it starts.
      // A panel over the title (How to play, Link Discord?) keeps its own Enter.
      // focus35: "nothing focused" is the page itself, never the canvas or any other element: a
      // panel's close once left focus on the canvas, and Enter there started battle 1.
      const a = el?.ownerDocument.activeElement ?? null;
      if (
        ctx.input.pressed('confirm') &&
        !ctx.ui.stack.hasModal &&
        (!a || a === a.ownerDocument.body || a === a.ownerDocument.documentElement)
      )
        enterKey();
    },
    render(frame) {
      frame.clearColor.r = SEA.r;
      frame.clearColor.g = SEA.g;
      frame.clearColor.b = SEA.b;
      // The backdrop sets its own clear colour once it draws.
      backdrop?.render(frame);
    },
  };
}

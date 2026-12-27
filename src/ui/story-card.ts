/**
 * The story between battles (story13): a short scene of 2–4 lines, one at a time. Each line is a
 * speaker's portrait (portraits16), their name in their colour and what they say; earlier lines stay above, so the
 * whole scene is on screen by its last tap. story17: the top of the card is a stage, the place
 * (src/ui/backdrops.ts) with whoever is speaking standing in it as a big lit bust. A tap anywhere shows the next line; "Skip" (top right,
 * always there) ends the scene at once. The ending adds a "The End" card after its last line.
 *
 * Each scene shows once per profile, remembered in the engine save store (slot
 * `thunderclap:squallwright:story`); replays skip it.
 *
 *   showStoryCard({ doc, host, scene, kicker, onDone })   the DOM card
 *   openStoryStore() / storySeen(store, id) / markStorySeen(store, id)
 *   storyWins(store) / noteStoryWin(store, level)   story21: levels won on, for the title nudge
 */
import { createSaveStore, type SaveStore, type StorageLike } from '@thunderclap-engine/engine/save';
import { t } from '../content/copy';
import type { StoryScene } from '../content/story';
import { type Backdrop, backdrop } from './backdrops';
import { ensureCarnivalShell } from './carnival';
import { portrait, SPEAKER_COLOR, SPEAKER_NAME } from './portraits';

// ---- the store -------------------------------------------------------------------------------

export interface StoryRecord {
  version: 1;
  /** Scene ids already shown, oldest first. */
  seen: string[];
  /** story21: the difficulty levels a run has been won on (the title's "Same time next storm?"). */
  won?: string[];
}

const isRecord = (v: unknown): v is StoryRecord =>
  typeof v === 'object' &&
  v !== null &&
  (v as { version?: unknown }).version === 1 &&
  Array.isArray((v as { seen?: unknown }).seen);

export type StoryStore = SaveStore<StoryRecord>;

/** The save slot's options (`thunderclap:squallwright:story`). */
export function storyStoreOptions(
  opts: { storage?: StorageLike | null; debounceMs?: number; autoFlush?: boolean } = {},
) {
  return {
    game: 'squallwright',
    slot: 'story',
    version: 1,
    defaults: (): StoryRecord => ({ version: 1, seen: [] }),
    schema: isRecord,
    ...opts,
  };
}

let shared: StoryStore | null | undefined;
/** The page's story store, opened once; null where storage is unavailable. */
export function openStoryStore(): StoryStore | null {
  if (shared !== undefined) return shared;
  try {
    shared = createSaveStore<StoryRecord>(storyStoreOptions());
  } catch {
    shared = null;
  }
  return shared;
}

export function storySeen(store: StoryStore | null, id: string): boolean {
  if (!store) return false;
  try {
    return store.get().seen.includes(id);
  } catch {
    return false;
  }
}

export function markStorySeen(store: StoryStore | null, id: string): void {
  if (!store) return;
  try {
    const r = store.get();
    if (r.seen.includes(id)) return;
    store.set({ ...r, version: 1, seen: [...r.seen, id] });
    store.flush();
  } catch {
    // Storage can fail in any way; the scene was still shown.
  }
}

/** story21: the levels a run has been won on, as remembered. */
export function storyWins(store: StoryStore | null): string[] {
  if (!store) return [];
  try {
    const won = store.get().won;
    return Array.isArray(won) ? won.filter((w) => typeof w === 'string') : [];
  } catch {
    return [];
  }
}

/** story21: remember a run won on `level` (once each). */
export function noteStoryWin(store: StoryStore | null, level: string): void {
  if (!store) return;
  try {
    const r = store.get();
    const won = storyWins(store);
    if (won.includes(level)) return;
    store.set({ ...r, version: 1, won: [...won, level] });
    store.flush();
  } catch {
    // Best effort: the nudge just stays as it was.
  }
}

// ---- the card --------------------------------------------------------------------------------

const CSS = `
.sw-story { position: fixed; inset: 0; z-index: 70; display: flex; flex-direction: column;
  justify-content: flex-end; box-sizing: border-box;
  padding: max(16px, env(safe-area-inset-top)) 16px max(28px, calc(env(safe-area-inset-bottom) + 20px));
  background: radial-gradient(120% 70% at 50% 18%, #1d3a42 0%, #0d1d22 55%, #060f12 100%);
  color: var(--sc-text, #f3ecdc); font-family: var(--sw-font-body, system-ui, sans-serif);
  pointer-events: auto; touch-action: manipulation; cursor: pointer; user-select: none;
  -webkit-tap-highlight-color: transparent; animation: sw-story-in 240ms ease-out; }
@keyframes sw-story-in { from { opacity: 0; } to { opacity: 1; } }
.sw-story__skip { position: absolute; top: max(12px, env(safe-area-inset-top)); right: 12px;
  min-width: 72px; min-height: 44px; padding: 0 16px; border-radius: 22px; cursor: pointer;
  background: rgba(16, 28, 32, 0.8); border: 2px solid var(--sc-line, #060f12);
  color: var(--sc-soft, #b9cdca); font: inherit; font-weight: 800; font-size: 16px; }
/* story17: the stage. The top of the card is a scene, not empty dark: the place's backdrop
   (src/ui/backdrops.ts) with the speaker standing in it as a big lit bust, rising from the
   stage's floor, on the side that speaker took when they first spoke. A fixed height at the top,
   so the bust never jumps; the lines fill in below it toward the tap hint. */
.sw-story__stage { position: relative; flex: none; height: max(220px, min(46vh, 400px));
  margin: 0 -16px 12px; overflow: hidden; border-bottom: 2px solid var(--sc-line, #060f12);
  margin-top: calc(-1 * max(16px, env(safe-area-inset-top))); }
.sw-story__stage .sw-backdrop { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.sw-story__bust { position: absolute; bottom: -2px; height: min(200px, calc(100% - 92px));
  aspect-ratio: 92 / 72; transition: transform 260ms ease-out, opacity 200ms ease-out; }
.sw-story__bust svg { display: block; width: 100%; height: 100%; overflow: visible; }
.sw-story__bust[data-side="left"] { left: max(0px, calc(50% - 200px)); }
.sw-story__bust[data-side="right"] { right: max(0px, calc(50% - 200px)); }
.sw-story__bust[data-side="right"] svg { transform: scaleX(-1); }
.sw-story__bust[data-in] { animation: sw-story-bust 320ms cubic-bezier(.2,.9,.3,1.15); }
@keyframes sw-story-bust { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: none; } }
.sw-story__head { position: absolute; left: 0; right: 0; top: max(14px, env(safe-area-inset-top));
  margin: 0 auto; padding: 0 92px; text-align: center; max-width: 360px; box-sizing: border-box; }
.sw-story__kicker { margin: 0; font-size: 13px; font-weight: 800; letter-spacing: 0.14em;
  text-transform: uppercase; color: var(--sc-soft, #b9cdca); }
.sw-story__kicker { text-shadow: 0 1px 0 var(--sc-line, #060f12); color: #dfe8f4; }
.sw-story__title { margin: 6px 0 0; font-family: var(--sw-font-display, inherit); font-weight: 900;
  font-size: 32px; line-height: 1.05; color: var(--sc-gold, #f7b538); text-shadow: 0 2px 0 var(--sc-line, #060f12); }
.sw-story__lines { list-style: none; margin: 0 auto; padding: 0; width: min(100%, 380px);
  display: flex; flex-direction: column; gap: 10px; }
.sw-story__line { display: flex; gap: 12px; align-items: flex-start; animation: sw-story-line 260ms ease-out; }
.sw-story__line[data-old] { opacity: 0.55; }
@keyframes sw-story-line { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
/* portraits16: the speaker's portrait is the line's anchor. story17: the big bust on the stage
   shows who is talking now, so every line's badge is the same 44 px tag. */
.sw-story__face { flex: none; width: 44px; height: 44px; border-radius: 50%; box-sizing: border-box;
  border: 3px solid var(--sc-line, #060f12); overflow: hidden; background: var(--sc-hero);
  box-shadow: 0 3px 0 rgba(2, 8, 10, 0.6), 0 0 14px -4px var(--sc-hero);
  transition: width 200ms ease, height 200ms ease, margin 200ms ease; }
.sw-story__line[data-old] .sw-story__face { box-shadow: none; }
.sw-story__face svg { display: block; width: 100%; height: 100%; }
.sw-story__bubble { position: relative; flex: 1; min-width: 0; padding: 9px 14px 11px; border-radius: 16px;
  background: var(--sc-glass-solid, rgba(22, 38, 43, 0.95)); border: 2px solid var(--sc-line, #060f12);
  box-shadow: inset 0 0 0 1px rgba(156, 214, 214, 0.14); }
/* A small tail toward the face, at its eye line. */
.sw-story__bubble::before { content: ""; position: absolute; left: -9px; top: 12px; width: 14px; height: 14px;
  background: #1f3439; border-left: 2px solid var(--sc-line, #060f12); border-bottom: 2px solid var(--sc-line, #060f12);
  transform: rotate(45deg); border-radius: 0 0 0 3px; }
.sw-story__line[data-old] .sw-story__bubble::before { top: 12px; }
.sw-story__name { display: block; font-family: var(--sw-font-display, inherit); font-weight: 900;
  font-size: 18px; line-height: 1.1; letter-spacing: 0.01em; color: var(--sc-hero);
  text-shadow: 0 2px 0 var(--sc-line, #060f12); }
.sw-story__text { display: block; margin-top: 3px; font-size: 17px; line-height: 1.32; font-weight: 600; }
/* Narration: the bell speaks without a name, in italics. */
.sw-story__line[data-who="narrator"] .sw-story__text { margin-top: 0; font-style: italic; color: var(--sc-soft, #b9cdca); }
.sw-story__tap { margin: auto auto 0; padding-top: 14px; font-size: 14px; font-weight: 700; color: var(--sc-soft, #b9cdca);
  opacity: 0.8; text-align: center; }
.sw-story__end { margin: auto auto 0; text-align: center; max-width: 340px; animation: sw-story-in 600ms ease-out; }
.sw-story__end h2 { margin: 0; font-family: var(--sw-font-display, inherit); font-weight: 900; font-size: 52px;
  color: var(--sc-gold, #f7b538); text-shadow: 0 3px 0 var(--sc-line, #060f12); }
.sw-story__end p { margin: 12px 0 0; font-size: 18px; line-height: 1.35; font-weight: 600; }
.sw-story__share { margin-top: 18px; min-width: 160px; pointer-events: auto; }
.sw-story__end .sw-story__note { min-height: 1.35em; margin-top: 8px; font-size: 15px; color: var(--sc-soft, #b9cdca); }
@media (max-height: 700px) { .sw-story__stage { height: max(180px, 38vh); } }
@media (orientation: landscape) and (max-height: 500px) {
  .sw-story { padding-top: 10px; padding-bottom: max(12px, env(safe-area-inset-bottom)); }
  .sw-story__stage { height: 34vh; margin-top: -10px; }
  .sw-story__bust { display: none; }
  .sw-story__head { top: 8px; display: flex; align-items: baseline;
    justify-content: center; gap: 12px; max-width: none; }
  .sw-story__title { margin: 0; font-size: 24px; }
  .sw-story__lines { gap: 6px; width: min(100%, 600px); }
  .sw-story__line { align-items: center; }
  .sw-story__face, .sw-story__line[data-old] .sw-story__face { width: 40px; height: 40px; margin: 0;
    border-width: 2px; }
  .sw-story__bubble::before { display: none; }
  .sw-story__bubble { padding: 6px 12px; }
  .sw-story__name { display: inline; font-size: 15px; margin-right: 8px; }
  .sw-story__text { display: inline; font-size: 15px; }
  .sw-story__tap { padding-top: 8px; }
  /* flow23 (panel23 #10): a 34vh strip cut the scene to its middle and hid the bust. Landscape
     sets the stage beside the lines instead: the whole scene, the speaker standing in it, on the
     left; the lines and the tap hint on the right. */
  .sw-story { display: grid; grid-template-columns: minmax(0, 44%) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) auto; column-gap: 16px; padding-left: 0; }
  .sw-story__stage { grid-column: 1; grid-row: 1 / span 2; height: auto; margin: -10px 0
    calc(-1 * max(12px, env(safe-area-inset-bottom))); border-bottom: none;
    border-right: 2px solid var(--sc-line, #060f12); }
  .sw-story__bust { display: block; height: min(180px, calc(100% - 110px)); }
  .sw-story__bust[data-side="left"] { left: 6%; }
  .sw-story__bust[data-side="right"] { right: 6%; }
  .sw-story__head { display: block; padding: 0 12px; }
  .sw-story__lines, .sw-story__end { grid-column: 2; grid-row: 1; align-self: end; margin: 0;
    width: 100%; max-height: 100%; overflow: hidden; justify-content: flex-end; }
  .sw-story__end { align-self: center; }
  .sw-story__tap { grid-column: 2; grid-row: 2; }
}
@media (prefers-reduced-motion: reduce) { .sw-story, .sw-story__line, .sw-story__end,
  .sw-story__bust[data-in] { animation: none; } }
`;

function ensureCss(doc: Document): void {
  ensureCarnivalShell(doc);
  if (doc.getElementById('sw-story-css')) return;
  const s = doc.createElement('style');
  s.id = 'sw-story-css';
  s.textContent = CSS;
  doc.head.append(s);
}

export interface StoryCard {
  /** Show the next line (or the end card, or finish). */
  next(): void;
  /** End the scene now. */
  skip(): void;
  readonly el: HTMLElement;
  /** Lines shown so far. */
  readonly shown: number;
  dispose(): void;
}

/** A tap that lands within this long of the last one is ignored (no double-tap skipping a line). */
const TAP_GAP_MS = 180;

/** The bosses: in their own scenes they hold the stage while the narrator speaks. */
const STAGE_BOSSES: ReadonlySet<string> = new Set(['dredger', 'anchor', 'choir', 'engine']);
/**
 * flow15: a tap within this long of the card opening is ignored too. The last tap of the battle
 * (or the result screen's Continue) used to land on the fresh card and skip its first line, so
 * a quick player never saw the act-end scene start.
 */
export const OPEN_GUARD_MS = 350;

export function showStoryCard(opts: {
  doc: Document;
  host: HTMLElement;
  scene: StoryScene;
  kicker: string;
  /** story17: the place the scene is set in (src/ui/backdrops.ts backdropFor). */
  backdrop?: Backdrop;
  /**
   * pwa20: a share button on the end card ("The End"): `label` on the button, `run()` shares and
   * resolves to the line shown under it (null: nothing to say, e.g. the sheet was closed).
   */
  share?: { label: string; run(): Promise<string | null> } | null;
  /** audiopass: a line (or the end card) came up: the scene plays its page cue. */
  onLine?(): void;
  /** polish22: a battle follows the scene, so its last line says "Tap to play" (default true). */
  leadsToPlay?: boolean;
  onDone(): void;
}): StoryCard {
  const { doc, host, scene } = opts;
  ensureCss(doc);
  const root = doc.createElement('section');
  root.className = 'sw-story';
  root.dataset.testid = 'story';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', scene.title);

  const skipBtn = doc.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'sw-story__skip';
  skipBtn.dataset.testid = 'story-skip';
  skipBtn.textContent = t('story.skip');

  const head = doc.createElement('header');
  head.className = 'sw-story__head';
  const k = doc.createElement('p');
  k.className = 'sw-story__kicker';
  k.textContent = opts.kicker;
  const titleEl = doc.createElement('h2');
  titleEl.className = 'sw-story__title';
  titleEl.textContent = scene.title;
  head.append(k, titleEl);

  // story17: the stage, the place with the speaker standing in it.
  const stage = doc.createElement('div');
  stage.className = 'sw-story__stage';
  stage.dataset.testid = 'story-stage';
  stage.append(backdrop(opts.backdrop ?? 'village'), head);
  const bust = doc.createElement('div');
  bust.className = 'sw-story__bust';
  bust.dataset.testid = 'story-bust';
  stage.append(bust);
  /** Each speaker keeps the side they first spoke from: first on the left, the next right. */
  const sides = new Map<string, 'left' | 'right'>();
  /**
   * boss18 (visual panel: the Dredger's meeting opened on the narrator's bell): in a scene a
   * boss speaks in, the boss stands on the stage through the narration too, so the first big
   * picture of a boss is the monster itself. The line's own face chip still says who speaks.
   */
  const boss = scene.lines.find((l) => STAGE_BOSSES.has(l.who))?.who;
  const showBust = (
    speaker: StoryScene['lines'][number]['who'],
    mood: StoryScene['lines'][number]['mood'],
  ) => {
    const who = speaker === 'narrator' && boss ? boss : speaker;
    let side = sides.get(who);
    if (!side) {
      side = sides.size % 2 === 0 ? 'left' : 'right';
      sides.set(who, side);
    }
    const changed = bust.dataset.who !== who;
    bust.replaceChildren(portrait(who, { mood, bust: true }));
    bust.dataset.who = who;
    bust.dataset.side = side;
    if (changed) {
      delete bust.dataset.in;
      void bust.offsetWidth; // restart the rise for a new speaker
      bust.dataset.in = '';
    }
  };

  const list = doc.createElement('ol');
  list.className = 'sw-story__lines';
  const tap = doc.createElement('p');
  tap.className = 'sw-story__tap';
  tap.textContent = t('story.tap.continue');
  root.append(stage, skipBtn, list, tap);
  host.append(root);

  let shown = 0;
  let ended = false;
  let atEnd = false;
  let lastTap = performance.now() + OPEN_GUARD_MS - TAP_GAP_MS;

  const finish = () => {
    if (ended) return;
    ended = true;
    root.remove();
    opts.onDone();
  };
  const addLine = () => {
    const l = scene.lines[shown]!;
    for (const old of list.children) (old as HTMLElement).dataset.old = '';
    const li = doc.createElement('li');
    li.className = 'sw-story__line';
    li.dataset.who = l.who;
    li.style.setProperty('--sc-hero', SPEAKER_COLOR[l.who]);
    const face = doc.createElement('span');
    face.className = 'sw-story__face';
    face.dataset.testid = 'story-face';
    face.append(portrait(l.who, { mood: l.mood }));
    const bubble = doc.createElement('span');
    bubble.className = 'sw-story__bubble';
    const name = doc.createElement('span');
    name.className = 'sw-story__name';
    name.textContent = SPEAKER_NAME[l.who];
    name.hidden = !SPEAKER_NAME[l.who];
    const text = doc.createElement('span');
    text.className = 'sw-story__text';
    text.textContent = l.text;
    bubble.append(name, text);
    li.append(face, bubble);
    list.append(li);
    showBust(l.who, l.mood);
    shown++;
    opts.onLine?.();
    if (shown === scene.lines.length && !scene.end && opts.leadsToPlay !== false)
      tap.textContent = t('story.tap.play');
  };
  const next = () => {
    if (ended) return;
    if (shown < scene.lines.length) return addLine();
    if (scene.end && !atEnd) {
      atEnd = true;
      head.remove();
      bust.remove();
      list.remove();
      skipBtn.textContent = t('story.done');
      const end = doc.createElement('div');
      end.className = 'sw-story__end';
      end.dataset.testid = 'story-end';
      const h = doc.createElement('h2');
      h.textContent = scene.end.title;
      const p = doc.createElement('p');
      p.textContent = scene.end.line;
      end.append(h, p);
      if (opts.share) {
        const spec = opts.share;
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'sw-btn sw-btn--quiet sw-story__share';
        btn.dataset.testid = 'story-share';
        btn.textContent = spec.label;
        const note = doc.createElement('p');
        note.className = 'sw-story__note';
        note.dataset.testid = 'story-share-note';
        note.setAttribute('role', 'status');
        btn.addEventListener('click', (e) => {
          // Sharing is not "tap to continue".
          e.stopPropagation();
          void spec.run().then((line) => {
            if (!ended) note.textContent = line ?? '';
          });
        });
        end.append(btn, note);
      }
      root.insertBefore(end, tap);
      tap.textContent = t('story.tap.continue');
      opts.onLine?.();
      return;
    }
    finish();
  };

  root.addEventListener('click', (e) => {
    if (e.target === skipBtn) return;
    const now = performance.now();
    if (now - lastTap < TAP_GAP_MS) return;
    lastTap = now;
    next();
  });
  skipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    finish();
  });
  addLine();

  return {
    next,
    skip: finish,
    el: root,
    get shown() {
      return shown;
    },
    dispose() {
      ended = true;
      root.remove();
    },
  };
}

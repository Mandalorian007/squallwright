/**
 * The Settings screen, the About screen and the "Reset progress?" ask (settings20). Each is one
 * storm-glass sheet on the engine's panel stack, in the How to play card's style (cream primary
 * button, slate glass), so they look the same over the title and over the pause sheet.
 *
 * Settings: sound (title only: the pause sheet under it already has the switch and sliders),
 * reduce motion (Auto follows the device), text size (a11y23: three steps), colour-blind, haptics (only where the device can
 * vibrate), About, and Reset progress (title only: a battle's open stores would write their
 * data back). Every change is saved at once and applied live (game/settings.ts).
 *
 * Difficulty (difficulty20): a row here (Calm / Squall / Tempest, applies from the next battle)
 * and the picker a new run opens with (`openDifficultyPicker`). Words: text.json `difficulty`.
 *
 * About: the build, credits, a privacy placeholder (the policy text is the owner's: see
 * docs/privacy-draft.md) and the bundled packages' licences (src/content/licences.json, made by
 * scripts/licences.mjs).
 */
import type { DifficultyText } from '../content';
import { t, tList } from '../content/copy';
import licences from '../content/licences.json' with { type: 'json' };
import { activeLocale, isPlayerLocale, LOCALES, type PlayerLocale } from '../content/locale';
import {
  readSettings,
  resetProgress,
  type Settings,
  type SettingsSave,
  settingsStore,
  updateSettings,
} from '../game/settings';
import { DIFFICULTY_IDS, type DifficultyId } from '../rules/difficulty';
import { TOKENS } from './carnival';

export type SettingsBus = 'music' | 'sfx';

/** What the Settings screen needs of the audio layer (the HUD's `HudAudio` fits). */
export interface SettingsAudio {
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  volume(bus: SettingsBus): number;
  setVolume(bus: SettingsBus, volume: number): void;
}

interface StackLike {
  push(opts: {
    content: HTMLElement;
    label: string;
    modal: boolean;
    dismissible: boolean;
    closeOnBackdrop?: boolean;
    className?: string;
    onClose?: () => void;
  }): { close(): void };
}

export interface SettingsOptions {
  stack: StackLike;
  doc: Document;
  /** Where it opened: the title offers sound and Reset progress; the pause sheet does not. */
  from: 'title' | 'pause';
  audio?: SettingsAudio | null;
  /** After a reset: reload, so the title reads the empty save (default `location.reload`). */
  onReset?: () => void;
  /** After a language change: reload into the new words (default `location.reload`). */
  onLanguage?: () => void;
  /**
   * fix23a (panel23 P5): the pause sheet offers the language too, but only where a reload loses
   * nothing (a run battle, saved after every move). A daily or a replay is not saved partway.
   */
  runSaved?: boolean;
  /** Tests pass their own store. */
  store?: SettingsSave;
  onClose?: () => void;
  /**
   * polish32 (panel23h-a): the run's three heroes have all joined, so the level note drops its
   * "once all three heroes have joined" (said on battle 3's card, it read as wrong).
   */
  partyFull?: boolean;
}

/** Player-facing words, in one place (text.json `settings`). */
export const SETTINGS_WORDS = {
  title: t('settings.title'),
  sound: t('settings.sound'),
  music: t('settings.music'),
  effects: t('settings.effects'),
  motion: t('settings.motion'),
  motionNote: t('settings.motionNote'),
  text: t('settings.text'),
  haptics: t('settings.haptics'),
  about: t('settings.about'),
  reset: t('settings.reset'),
  done: t('settings.done'),
  resetTitle: t('settings.resetTitle'),
  resetBody: t('settings.resetBody'),
  resetKeep: t('settings.resetKeep'),
  resetGo: t('settings.resetGo'),
  aboutTitle: t('settings.aboutTitle'),
  version: t('settings.version'),
  credits: t('settings.credits'),
  creditLines: tList('settings.creditLines'),
  privacy: t('settings.privacy'),
  privacyLine: t('settings.privacyLine'),
  licences: t('settings.licences'),
  on: t('settings.on'),
  off: t('settings.off'),
  auto: t('settings.auto'),
  normal: t('settings.normal'),
  large: t('settings.large'),
  larger: t('settings.larger'),
  colourBlind: t('settings.colourBlind'),
  colourBlindNote: t('settings.colourBlindNote'),
  language: t('settings.language'),
  languageNote: t('settings.languageNote'),
  languageNoteRun: t('settings.languageNoteRun'),
} as const;

const CSS = `
.tc-panel:has(> .sw-set), .tc-panel:has(.sw-set) { ${TOKENS}
  background: var(--sc-glass-solid); border: 3px solid var(--sc-line); border-radius: 20px; color: var(--sc-text);
  box-shadow: inset 0 0 0 1px var(--sc-rim), inset 0 1px 0 rgba(225, 245, 240, 0.22),
    inset 0 0 28px rgba(120, 190, 195, 0.1), 0 5px 0 rgba(2, 8, 10, 0.8), 0 18px 40px rgba(0, 0, 0, 0.5); }
.tc-panel-host:has(.sw-set) .tc-backdrop { background: var(--sc-scrim); }
/* focus35 (panel23j-a, 844x390 Larger): the sheet was taller than the panel, so the panel scrolled
   as well as the list, and Done (the footer) sat over the list's last rows: Larger was half under
   it. The panel is a column the sheet shrinks into, so only the list scrolls, Done stays below it,
   and a control focused or opened in the list is scrolled clear of the edges. */
.tc-panel:has(> .sw-set) { display: flex; flex-direction: column; overflow: hidden; }
.tc-panel > .sw-set { flex: 0 1 auto; min-height: 0; max-width: 100%; }
.sw-set__list { scroll-padding-block: 8px; }
/* words36 (panel23k-a #4, 844x390: Text size and the rows below sat clipped under the list's edge
   with no sign of them): while more of the list is below, its bottom edge fades and a chevron
   sits on it; both go once the list is scrolled to its end. The chevron takes no room and no taps. */
.sw-set__list[data-more] { -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 40px), rgba(0, 0, 0, 0.45));
  mask-image: linear-gradient(to bottom, #000 calc(100% - 40px), rgba(0, 0, 0, 0.45)); }
.sw-set__list[data-more]::after { content: '\\25BC'; position: sticky; bottom: 0; align-self: center; height: 0;
  margin-top: -10px; overflow: visible; pointer-events: none; font: 900 20px/1 var(--sc-font); color: var(--sc-gold);
  transform: translateY(-24px); text-shadow: 0 2px 0 var(--sc-line); }
.sw-set { ${TOKENS}
  font-family: var(--sw-font-body); color: var(--sc-text); display: flex; flex-direction: column;
  gap: 12px; width: min(calc(100vw - 64px), 460px); text-align: left; max-height: 86vh; }
/* difficulty20: 64 px leaves room for the panel's padding, so the sheet never scrolls sideways. */
.sw-set__kicker { margin: 0; font-family: var(--sc-font); font-weight: 900; font-size: 30px;
  line-height: 1; text-transform: uppercase; letter-spacing: 0.02em; color: var(--sc-text);
  text-shadow: 0 3px 0 var(--sc-line); }
.sw-set__list { display: flex; flex-direction: column; gap: 10px; overflow-y: auto; overflow-x: hidden;
  min-height: 0; padding: 2px; }
/* difficulty20: when the list scrolls (large text, short phone), rows keep their height. */
.sw-set__list > * { flex-shrink: 0; }
.sw-set__row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 10px; min-height: 44px; }
.sw-set__label { flex: 1 1 auto; min-width: 0; font-family: var(--sc-font); font-weight: 800; font-size: 18px;
  letter-spacing: 0.02em; color: var(--sc-text); }
.sw-set__note { margin: -6px 0 0; font-size: 14px; line-height: 1.3; color: var(--sc-soft); }
/* es37 (panel23l-b #1, 360x640 Spanish at Larger: "Más grande" and "Tempestad" ran off the list's
   edge): the choices drop under their label when the row is short of room, and wrap among
   themselves if one line still can't hold them. Each keeps its 44 px target. */
.sw-set__seg { display: flex; flex-wrap: wrap; gap: 4px; flex: 0 1 auto; min-width: 0; max-width: 100%; }
.sw-set__opt, .sw-set__btn { min-height: 44px; min-width: 44px; padding: 4px 12px; border-radius: 12px;
  font-family: var(--sc-font); font-weight: 800; font-size: 17px; letter-spacing: 0.02em; cursor: pointer;
  touch-action: manipulation; color: var(--sc-text);
  background: linear-gradient(180deg, rgba(50, 76, 82, 0.94) 0%, rgba(28, 46, 51, 0.94) 100%);
  border: 3px solid var(--sc-line); box-shadow: inset 0 0 0 1px var(--sc-rim), 0 3px 0 rgba(2, 8, 10, 0.75); }
.sw-set__opt[aria-pressed='true'], .sw-set__opt[aria-checked='true'] { color: var(--sc-ink);
  background: var(--sc-gold-bg); }
.sw-set__opt[aria-checked='false'] { color: var(--sc-soft); background: rgba(16, 28, 32, 0.94); }
.sw-set__vol { flex: 1 1 140px; max-width: 200px; min-width: 120px; min-height: 44px; accent-color: var(--sc-gold); cursor: pointer; }
.sw-set__rule { height: 2px; background: var(--sc-rim); border: 0; margin: 2px 0; flex: none; }
.sw-set__btn--wide { width: 100%; text-align: left; }
.sw-set__btn--danger { color: var(--sc-text); border-color: var(--sc-threat-lo); }
.sw-set__level { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-height: 64px;
  padding: 8px 14px; }
.sw-set__level > b { font-size: 22px; line-height: 1.1; }
.sw-set__level > span { font-family: var(--sw-font-body); font-weight: 600; font-size: 15px; line-height: 1.25;
  color: inherit; opacity: 0.85; letter-spacing: 0; }
/* i18n2: the lit level keeps its own height; .sw-set__main's footer flex (1 1 0, 56 px) squeezed a
   two-line description out of the button in a column. */
.sw-set__level.sw-set__main { color: var(--sc-ink); flex: none; min-height: 64px; }
.sw-set__foot { display: flex; gap: 8px; padding-bottom: 4px; flex: none; }
.sw-set__main { flex: 1 1 0; min-height: 56px; font-size: 24px; color: var(--sc-ink); background: var(--sc-gold-bg);
  box-shadow: var(--sc-gold-shadow); }
.sw-set__foot > .sw-set__btn:not(.sw-set__main) { flex: 1 1 0; min-height: 56px; font-size: 20px; }
.sw-set__opt:active, .sw-set__btn:active { transform: translateY(3px); }
.sw-set__opt:focus-visible, .sw-set__btn:focus-visible, .sw-set__vol:focus-visible,
.sw-set summary:focus-visible { outline: 3px solid var(--sc-text); outline-offset: 3px; }
.sw-set__h { margin: 4px 0 0; font-family: var(--sc-font); font-weight: 800; font-size: 20px; line-height: 1.1;
  letter-spacing: 0.02em; color: var(--sc-gold); }
.sw-set__p { margin: 0; font-size: 15px; line-height: 1.35; color: var(--sc-soft); }
.sw-set__p strong { color: var(--sc-text); }
.sw-set details { border: 2px solid var(--sc-line); border-radius: 12px; background: var(--sc-panel-lo); }
.sw-set summary { min-height: 44px; display: flex; align-items: center; gap: 8px; padding: 4px 12px; cursor: pointer;
  font-size: 15px; color: var(--sc-text); }
.sw-set summary small { color: var(--sc-soft); font-size: 13px; }
.sw-set pre { margin: 0; padding: 8px 12px 12px; max-height: 40vh; overflow: auto; white-space: pre-wrap;
  font: 12px/1.4 ui-monospace, monospace; color: var(--sc-soft); }
@media (orientation: landscape) and (max-height: 500px) {
  .sw-set { width: min(92vw, 640px); gap: 8px; max-height: 92vh; }
  .sw-set__kicker { font-size: 24px; }
  .sw-set__main, .sw-set__foot > .sw-set__btn:not(.sw-set__main) { min-height: 48px; font-size: 20px; }
}
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById('sw-settings-style')) return;
  const st = doc.createElement('style');
  st.id = 'sw-settings-style';
  st.textContent = CSS;
  doc.head.append(st);
}

type Kid = Node | string | null | false;

function el(
  doc: Document,
  tag: string,
  attrs: Record<string, string> = {},
  ...kids: Kid[]
): HTMLElement {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else e.setAttribute(k, v);
  }
  for (const k of kids) if (k) e.append(k);
  return e;
}

function button(
  doc: Document,
  label: string,
  cls: string,
  testid: string,
  run: () => void,
  attrs: Record<string, string> = {},
): HTMLButtonElement {
  const b = el(
    doc,
    'button',
    { class: cls, type: 'button', 'data-testid': testid, ...attrs },
    label,
  );
  b.addEventListener('click', run);
  return b as HTMLButtonElement;
}

/** A row of choices, one pressed: Auto / On / Off, Normal / Large. */
function segmented<T extends string>(
  doc: Document,
  label: string,
  testid: string,
  options: readonly (readonly [T, string])[],
  current: T,
  pick: (v: T) => void,
): HTMLElement {
  const group = el(doc, 'div', { class: 'sw-set__seg', role: 'group', 'aria-label': label });
  const btns = options.map(([value, text]) =>
    button(
      doc,
      text,
      'sw-set__opt',
      `${testid}-${value}`,
      () => {
        for (const b of btns) b.setAttribute('aria-pressed', String(b.dataset.value === value));
        pick(value);
      },
      { 'aria-pressed': String(value === current), 'data-value': value },
    ),
  );
  group.append(...btns);
  return el(
    doc,
    'div',
    { class: 'sw-set__row' },
    el(doc, 'span', { class: 'sw-set__label' }, label),
    group,
  );
}

/** An On / Off switch that reads as one (role switch, the state as its words). */
function switchRow(
  doc: Document,
  label: string,
  testid: string,
  on: () => boolean,
  flip: (next: boolean) => void,
): HTMLElement {
  const sw = button(
    doc,
    '',
    'sw-set__opt',
    testid,
    () => {
      flip(!on());
      show();
    },
    { role: 'switch', 'aria-label': label },
  );
  const show = () => {
    sw.textContent = on() ? SETTINGS_WORDS.on : SETTINGS_WORDS.off;
    sw.setAttribute('aria-checked', String(on()));
  };
  show();
  return el(
    doc,
    'div',
    { class: 'sw-set__row' },
    el(doc, 'span', { class: 'sw-set__label' }, label),
    sw,
  );
}

function slider(
  doc: Document,
  label: string,
  testid: string,
  audio: SettingsAudio,
  bus: SettingsBus,
) {
  const input = el(doc, 'input', {
    class: 'sw-set__vol',
    type: 'range',
    min: '0',
    max: '100',
    step: '5',
    value: String(Math.round(audio.volume(bus) * 100)),
    'aria-label': label,
    'data-testid': testid,
  }) as HTMLInputElement;
  input.addEventListener('input', () => audio.setVolume(bus, Number(input.value) / 100));
  return el(
    doc,
    'label',
    { class: 'sw-set__row' },
    el(doc, 'span', { class: 'sw-set__label' }, label),
    input,
  );
}

const canVibrate = (): boolean =>
  typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

/** Open the Settings sheet. Returns its close. */
export function openSettings(opts: SettingsOptions): () => void {
  const { doc, stack } = opts;
  ensureStyle(doc);
  const store = opts.store ?? settingsStore();
  let s: Settings = readSettings(store);
  const set = (patch: Partial<Settings>) => {
    s = updateSettings(patch, store, doc);
  };
  let handle: { close(): void } | null = null;
  const close = () => handle?.close();
  const W = SETTINGS_WORDS;
  const list = el(doc, 'div', { class: 'sw-set__list' });
  keepInView(list);
  const audio = opts.from === 'title' ? opts.audio : null;
  if (audio) {
    list.append(
      switchRow(
        doc,
        W.sound,
        'set-sound',
        () => !audio.muted,
        (on) => audio.setMuted(!on),
      ),
      slider(doc, W.music, 'set-music', audio, 'music'),
      slider(doc, W.effects, 'set-effects', audio, 'sfx'),
      el(doc, 'hr', { class: 'sw-set__rule' }),
    );
  }
  list.append(
    segmented(
      doc,
      W.motion,
      'set-motion',
      [
        ['auto', W.auto],
        ['reduce', W.on],
        ['full', W.off],
      ] as const,
      s.motion,
      (motion) => set({ motion }),
    ),
    el(doc, 'p', { class: 'sw-set__note' }, W.motionNote),
    segmented(
      doc,
      W.text,
      'set-text',
      [
        ['normal', W.normal],
        ['large', W.large],
        ['larger', W.larger],
      ] as const,
      s.text,
      (text) => set({ text }),
    ),
    // a11y23: the colour-blind palette, applied live (game/a11y/cb.ts).
    segmented(
      doc,
      W.colourBlind,
      'set-cb',
      [
        ['off', W.off],
        ['on', W.on],
      ] as const,
      s.colourBlind ? 'on' : 'off',
      (v) => set({ colourBlind: v === 'on' }),
    ),
    el(doc, 'p', { class: 'sw-set__note' }, W.colourBlindNote),
  );
  // difficulty20: the level, with its one line and when a change takes effect.
  const D = difficultyWords();
  const levelNote = el(doc, 'p', { class: 'sw-set__note', 'data-testid': 'set-difficulty-note' });
  const showLevel = (d: DifficultyId) => {
    levelNote.textContent = `${D.levels[d].line} ${opts.partyFull ? D.changeNow : D.change}`;
  };
  showLevel(s.difficulty);
  list.append(
    segmented(
      doc,
      D.label,
      'set-difficulty',
      DIFFICULTY_IDS.map((id) => [id, D.levels[id].name] as const),
      s.difficulty,
      (difficulty) => {
        // Choosing here answers the one-time ask too.
        set({ difficulty, seenPicker: true });
        showLevel(difficulty);
      },
    ),
    levelNote,
  );
  if (canVibrate()) {
    list.append(
      switchRow(
        doc,
        W.haptics,
        'set-haptics',
        () => s.haptics,
        (haptics) => set({ haptics }),
      ),
    );
  }
  list.append(
    el(doc, 'hr', { class: 'sw-set__rule' }),
    button(doc, W.about, 'sw-set__btn sw-set__btn--wide', 'set-about', () =>
      openAbout({ stack, doc }),
    ),
  );
  if (opts.from === 'title' || opts.runSaved) {
    // i18n (wave 22): copy is read once per page, so a change saves and reloads into the new
    // words. fix23a: the pause sheet too, in a run battle: the stores flush on pagehide and the
    // run saves after every move, so the reload comes back to the same turn (and says so).
    list.append(
      el(doc, 'hr', { class: 'sw-set__rule' }),
      segmented(
        doc,
        W.language,
        'set-lang',
        LOCALES.map((l) => [l, t(`settings.languages.${l}`)] as const),
        isPlayerLocale(activeLocale()) ? (activeLocale() as PlayerLocale) : 'en',
        (lang) => {
          if (lang === activeLocale()) return;
          set({ lang });
          (opts.onLanguage ?? (() => doc.defaultView?.location.reload()))();
        },
      ),
      el(
        doc,
        'p',
        { class: 'sw-set__note' },
        opts.from === 'title' ? W.languageNote : W.languageNoteRun,
      ),
    );
  }
  if (opts.from === 'title') {
    list.append(
      button(doc, W.reset, 'sw-set__btn sw-set__btn--wide sw-set__btn--danger', 'set-reset', () =>
        askReset(stack, doc, () => {
          resetProgress();
          close();
          (opts.onReset ?? (() => doc.defaultView?.location.reload()))();
        }),
      ),
    );
  }
  const content = el(
    doc,
    'div',
    { class: 'sw-set', 'data-testid': 'settings' },
    el(doc, 'h2', { class: 'sw-set__kicker' }, W.title),
    list,
    el(
      doc,
      'div',
      { class: 'sw-set__foot' },
      button(doc, W.done, 'sw-set__btn sw-set__main', 'set-done', close),
    ),
  );
  handle = stack.push({
    content,
    label: W.title,
    modal: true,
    dismissible: true,
    closeOnBackdrop: true,
    className: 'sw-panel-host',
    onClose: () => opts.onClose?.(),
  });
  return close;
}

/** words36: how long after a pointer event a focus is the pointer's, not the keyboard's. */
const POINTER_FOCUS_MS = 1000;

/**
 * focus35: a control focused in the scrolling list (Tab, the arrow keys) or a section opened in it
 * (a `<details>`) is scrolled wholly into the list's view, never left under its edge.
 */
function keepInView<T extends HTMLElement>(list: T): T {
  const show = (e: Element | null) => e?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  // words36 (panel23k-b #2: a tap on "On" at the list's clip edge focused it, the list scrolled
  // 33px, and the click landed on the row, so the setting stayed off): focus that a tap or click
  // gives is never scrolled. A touch focuses on the compatibility mousedown, after touchend, so
  // any focus soon after a pointer event counts as the pointer's.
  let pointerAt = Number.NEGATIVE_INFINITY;
  const pointed = () => {
    pointerAt = performance.now();
  };
  list.addEventListener('pointerdown', pointed, true);
  list.addEventListener('pointerup', pointed, true);
  // A key pressed after the tap (Tab, the arrows) moves focus by keyboard: that focus is shown.
  const doc = list.ownerDocument;
  let shown = false;
  const keyed = () => {
    pointerAt = Number.NEGATIVE_INFINITY;
    if (list.isConnected) shown = true;
    else if (shown) doc.removeEventListener('keydown', keyed, true); // the sheet has closed
  };
  doc.addEventListener('keydown', keyed, true);
  // The browser's own focus-on-press may scroll too: a pressed button takes focus here, unscrolled.
  list.addEventListener(
    'mousedown',
    (e) => {
      const b = (e.target as Element | null)?.closest?.('button');
      if (!b || !list.contains(b)) return;
      pointed();
      e.preventDefault();
      b.focus({ preventScroll: true });
    },
    true,
  );
  list.addEventListener('focusin', (e) => {
    if (performance.now() - pointerAt < POINTER_FOCUS_MS) return;
    show(e.target as Element | null);
  });
  ownTap(list);
  list.addEventListener(
    'toggle',
    (e) => {
      show(e.target as Element | null);
      moreCue(list);
    },
    true,
  );
  watchMore(list);
  return list;
}

/** edge36: how long after the finger lifts its click may arrive and still be that tap's. */
const TAP_CLICK_MS = 700;

/**
 * edge36: a tap that goes down and comes up on one button acts on that button. A touch's click is
 * aimed afresh after the finger lifts, so if the list moved under the finger (a scroll, a sheet
 * still settling) the click lands on a row or a neighbour and the tapped setting stays as it was.
 * Such a stray click is stopped and given to the tapped button instead: one tap, one action.
 * Keyboard and screen-reader activation click the button itself and pass straight through.
 */
export function ownTap(list: HTMLElement): void {
  const control = (e: Event) => {
    const c = (e.target as Element | null)?.closest?.('button, summary') ?? null;
    return c && list.contains(c) ? (c as HTMLElement) : null;
  };
  let down: { el: HTMLElement; id: number } | null = null;
  let tapped: { el: HTMLElement; at: number } | null = null;
  list.addEventListener(
    'pointerdown',
    (e) => {
      const c = control(e);
      down = c ? { el: c, id: e.pointerId } : null;
      tapped = null;
    },
    true,
  );
  list.addEventListener(
    'pointerup',
    (e) => {
      const c = control(e);
      tapped =
        c && down?.el === c && down.id === e.pointerId ? { el: c, at: performance.now() } : null;
      down = null;
    },
    true,
  );
  list.addEventListener(
    'pointercancel',
    () => {
      down = null;
      tapped = null;
    },
    true,
  );
  list.addEventListener(
    'click',
    (e) => {
      const tap = tapped;
      tapped = null;
      if (!tap || !e.isTrusted || performance.now() - tap.at > TAP_CLICK_MS) return;
      if (tap.el.contains(e.target as Node | null) || !tap.el.isConnected) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      tap.el.click();
    },
    true,
  );
}

/** words36: marks a list with more rows below its edge (`data-more`), for the scroll cue. */
export function moreCue(list: HTMLElement): boolean {
  const more = list.scrollHeight - list.scrollTop - list.clientHeight > 4;
  if (more) list.setAttribute('data-more', '');
  else list.removeAttribute('data-more');
  return more;
}

/** words36: keeps `data-more` true to the list as it scrolls, resizes and fills. */
function watchMore(list: HTMLElement): void {
  const check = () => moreCue(list);
  list.addEventListener('scroll', check, { passive: true });
  const win = list.ownerDocument.defaultView;
  const RO = (win as (Window & { ResizeObserver?: typeof ResizeObserver }) | null)?.ResizeObserver;
  if (RO) new RO(check).observe(list);
  // Checked once the sheet is laid out (it is built before it is shown).
  win?.requestAnimationFrame?.(() => win.requestAnimationFrame?.(check));
}

/** The difficulty words (text.json `difficulty`). */
export const difficultyWords = (): DifficultyText => ({
  title: t('difficulty.title'),
  note: t('difficulty.note'),
  label: t('difficulty.label'),
  change: t('difficulty.change'),
  changeNow: t('difficulty.changeNow'),
  back: t('difficulty.back'),
  levels: {
    calm: { name: t('difficulty.levels.calm.name'), line: t('difficulty.levels.calm.line') },
    squall: { name: t('difficulty.levels.squall.name'), line: t('difficulty.levels.squall.line') },
    tempest: {
      name: t('difficulty.levels.tempest.name'),
      line: t('difficulty.levels.tempest.line'),
    },
  },
});

export interface DifficultyPickerOptions {
  stack: StackLike;
  doc: Document;
  /** A level was tapped: it is saved as the setting first. */
  onPick: (level: DifficultyId) => void;
  /** Back: no run starts. */
  onBack: () => void;
  /** Tests pass their own store. */
  store?: SettingsSave;
}

/**
 * The picker a new run opens with (difficulty20): three big buttons, gentlest first, each a name
 * and one line; the saved level (Squall the first time) is the lit one and has the focus, so
 * Enter keeps it. One tap saves the level and starts the run. Back returns to where it opened.
 */
export function openDifficultyPicker(opts: DifficultyPickerOptions): () => void {
  const { doc, stack } = opts;
  ensureStyle(doc);
  const store = opts.store ?? settingsStore();
  const D = difficultyWords();
  const current = readSettings(store).difficulty;
  let handle: { close(): void } | null = null;
  let done = false;
  const finish = (fn: () => void) => {
    if (done) return;
    done = true;
    handle?.close();
    fn();
  };
  const levels = DIFFICULTY_IDS.map((id) => {
    const lit = id === current;
    const b = button(
      doc,
      '',
      `sw-set__btn sw-set__btn--wide sw-set__level${lit ? ' sw-set__main' : ''}`,
      `difficulty-${id}`,
      () =>
        finish(() => {
          updateSettings({ difficulty: id, seenPicker: true }, store, doc);
          opts.onPick(id);
        }),
      { 'aria-pressed': String(lit), 'aria-label': `${D.levels[id].name}. ${D.levels[id].line}` },
    );
    b.append(el(doc, 'b', {}, D.levels[id].name), el(doc, 'span', {}, D.levels[id].line));
    return b;
  });
  const content = el(
    doc,
    'div',
    { class: 'sw-set', 'data-testid': 'difficulty-picker', role: 'dialog', 'aria-label': D.title },
    el(doc, 'h2', { class: 'sw-set__kicker' }, D.title),
    el(doc, 'p', { class: 'sw-set__p' }, D.note),
    keepInView(
      el(doc, 'div', { class: 'sw-set__list', role: 'group', 'aria-label': D.label }, ...levels),
    ),
    el(
      doc,
      'div',
      { class: 'sw-set__foot' },
      button(doc, D.back, 'sw-set__btn', 'difficulty-back', () => finish(opts.onBack)),
    ),
  );
  handle = stack.push({
    content,
    label: D.title,
    modal: true,
    dismissible: true,
    closeOnBackdrop: false,
    className: 'sw-panel-host',
    // Escape (dismissible) is Back too.
    onClose: () => {
      if (done) return;
      done = true;
      opts.onBack();
    },
  });
  levels[DIFFICULTY_IDS.indexOf(current)]?.focus();
  return () => finish(opts.onBack);
}

/** The in-game "Reset progress?" ask (never `window.confirm`). */
export function askReset(stack: StackLike, doc: Document, confirm: () => void): void {
  ensureStyle(doc);
  const W = SETTINGS_WORDS;
  let handle: { close(): void } | null = null;
  const keep = button(doc, W.resetKeep, 'sw-set__btn sw-set__main', 'reset-keep', () =>
    handle?.close(),
  );
  const go = button(doc, W.resetGo, 'sw-set__btn sw-set__btn--danger', 'reset-confirm', () => {
    handle?.close();
    confirm();
  });
  const content = el(
    doc,
    'div',
    {
      class: 'sw-set',
      'data-testid': 'reset-ask',
      role: 'alertdialog',
      'aria-label': W.resetTitle,
    },
    el(doc, 'h2', { class: 'sw-set__kicker' }, W.resetTitle),
    el(doc, 'p', { class: 'sw-set__p' }, W.resetBody),
    el(doc, 'div', { class: 'sw-set__foot' }, keep, go),
  );
  handle = stack.push({
    content,
    label: W.resetTitle,
    modal: true,
    dismissible: true,
    closeOnBackdrop: true,
    className: 'sw-panel-host',
  });
  keep.focus();
}

export interface Licence {
  name: string;
  version: string;
  license: string;
  copyright: string;
  text: string;
}

/** The bundled packages' licences (generated; see scripts/licences.mjs). */
export const LICENCES: readonly Licence[] = licences;

/** The build, as the title shows it ("0.0.1+abc1234"). */
export const appVersion = (): string =>
  typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

/** Open the About sheet. */
export function openAbout(opts: { stack: StackLike; doc: Document; onClose?: () => void }): void {
  const { doc, stack } = opts;
  ensureStyle(doc);
  const W = SETTINGS_WORDS;
  let handle: { close(): void } | null = null;
  const list = el(
    doc,
    'div',
    { class: 'sw-set__list' },
    el(doc, 'h3', { class: 'sw-set__h' }, W.version),
    el(doc, 'p', { class: 'sw-set__p', 'data-testid': 'about-version' }, `v${appVersion()}`),
    el(doc, 'h3', { class: 'sw-set__h' }, W.credits),
    ...W.creditLines.map((line) => el(doc, 'p', { class: 'sw-set__p' }, line)),
    el(doc, 'h3', { class: 'sw-set__h' }, W.privacy),
    el(doc, 'p', { class: 'sw-set__p', 'data-testid': 'about-privacy' }, W.privacyLine),
    el(doc, 'h3', { class: 'sw-set__h' }, W.licences),
    ...LICENCES.map((l) =>
      el(
        doc,
        'details',
        { 'data-testid': 'about-licence' },
        el(doc, 'summary', {}, `${l.name} ${l.version}`, el(doc, 'small', {}, l.license)),
        el(doc, 'pre', {}, l.text),
      ),
    ),
  );
  keepInView(list);
  const content = el(
    doc,
    'div',
    { class: 'sw-set', 'data-testid': 'about' },
    el(doc, 'h2', { class: 'sw-set__kicker' }, W.aboutTitle),
    list,
    el(
      doc,
      'div',
      { class: 'sw-set__foot' },
      button(doc, W.done, 'sw-set__btn sw-set__main', 'about-done', () => handle?.close()),
    ),
  );
  handle = stack.push({
    content,
    label: W.aboutTitle,
    modal: true,
    dismissible: true,
    closeOnBackdrop: true,
    className: 'sw-panel-host',
    onClose: () => opts.onClose?.(),
  });
}

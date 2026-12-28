/**
 * Intro cards (refine2 #5, #6; refine3 #7): the first time a kind of Drowned or a boss is on the
 * board, or a kind of weather is on the chip, a short friendly card says what it is and the one
 * thing to know about it. One tap anywhere closes it. Each kind is shown once per profile,
 * remembered in the engine save store (slot `thunderclap:squallwright:intros`). Weather kinds are
 * keyed `weather:<kind>` (rain, gust, frost, squall, fog, calm).
 *
 *   showIntroCard('dredger')                  one card now, whatever the store says
 *   showIntroCard(['dredger', 'weather:rain']) one card with a section for each kind
 *   createIntros({ doc, host }).check(state)  cards for kinds on the board not yet seen: never two
 *                                             at once; at most PER_TURN kinds a player turn,
 *                                             merged into one card with one "Got it" (intro9)
 *
 * Pure DOM, no canvas. While a card is up a see-through backdrop takes every tap, so the tap that
 * closes it never reaches the board. hud8 (critic8): the backdrop only shades the foot of the
 * screen behind the card; the board stays undimmed. intro9 (critic8 P1): a tap that lands while
 * the card is still popping in (or whose press began before the card was there) is swallowed and
 * does not close it: a tap meant for the board is never taken as "Got it".
 */
import { createSaveStore, type SaveStore, type StorageLike } from '@thunderclap-engine/engine/save';
import { loadContent } from '../content';
import { hasCopy, t, tx } from '../content/copy';
import type { GameState } from '../rules/types';

export interface IntroCopy {
  /** "New Drowned", "Boss" or "New weather". */
  kicker: string;
  name: string;
  /** The one thing to know, one short sentence or two. */
  line: string;
  /** A boss's second line: there is no clock. */
  foot: string | null;
  boss: boolean;
  /** A weather card (`weather:<kind>`). */
  weather?: boolean;
  /** fix25b: a mode card (`mode:daily`), shown the first time that mode is played. */
  mode?: boolean;
}

/**
 * Kinds a player turn may introduce (final5, critic5 #1): a boss and the weather it opens under
 * both matter on turn 1. intro9 (critic8 P1: the boss stacked two cards back to back): kinds due
 * together share one card, a section each, one "Got it". A third kind waits a turn.
 */
export const PER_TURN = 2;

const BOSS_FOOT = t('intro.bossFoot');

/** Kinds with a card, and how each reads. The words live in text.json (`intro.*`). */
const KINDS: Readonly<
  Record<string, { key: string; boss: boolean; weather?: boolean; mode?: boolean }>
> = {
  // fix25b (panel23c P7: "no ramp for a first daily"): the first Daily Squall says what it is and
  // how its stars are won, on the battle's first card (with its weather, if that is new too).
  'mode:daily': { key: 'intro.mode.daily', boss: false, mode: true },
  // The weather (refine3 #7): one line on first sight. It all lands when you end the turn.
  ...Object.fromEntries(
    ['rain', 'gust', 'frost', 'squall', 'fog', 'calm'].map((w) => [
      `weather:${w}`,
      { key: `intro.weather.${w}`, boss: false, weather: true },
    ]),
  ),
  // enemies21: every Drowned with words under text.json `intro.unit.<id>` has a card, so a new
  // Drowned needs no edit here.
  ...Object.fromEntries(
    Object.values(loadContent().units)
      .filter((u) => u.side === 'drowned' && hasCopy(`intro.unit.${u.id}.name`))
      .map((u) => [u.id, { key: `intro.unit.${u.id}`, boss: u.boss }]),
  ),
};

/** The words, by unit def. Kept short: a card is read in two seconds. */
/**
 * fix26b (panel23d #3: "doesn't warn that all 3 heroes arrive at once, or that the weather goes
 * Rain → Frost → Wind"): a mode card's second line, with the weather named as its own cards name
 * it. Every daily map's deck holds all three (gale-cliffs and rime-fens decks); the deck is
 * shuffled, so the line names them without promising an order.
 */
const modeFoot = (key: string): string | null =>
  hasCopy(`${key}.foot`)
    ? tx(`${key}.foot`, {
        rain: t('intro.weather.rain.name'),
        frost: t('intro.weather.frost.name'),
        wind: t('intro.weather.gust.name'),
      })
    : null;

const COPY: Readonly<
  Record<string, Omit<IntroCopy, 'kicker' | 'foot'> & { modeFoot?: string | null }>
> = Object.fromEntries(
  Object.entries(KINDS).map(([kind, k]) => [
    kind,
    {
      name: tx(`${k.key}.name`),
      line: tx(`${k.key}.line`),
      boss: k.boss,
      ...(k.weather ? { weather: true } : {}),
      ...(k.mode ? { mode: true, modeFoot: modeFoot(k.key) } : {}),
    },
  ]),
);

/** The card's words for a unit def, or null for a hero or a kind with no card. */
export function introCopy(kind: string, met = false): IntroCopy | null {
  const c = COPY[kind];
  if (!c) return null;
  // flow15: a weather already played under (its card held back then) is not "new" any more.
  const kicker = t(
    c.boss
      ? 'intro.kicker.boss'
      : c.mode
        ? 'intro.kicker.mode'
        : c.weather
          ? met
            ? 'intro.kicker.weather'
            : 'intro.kicker.newWeather'
          : 'intro.kicker.newDrowned',
  );
  const { modeFoot: mf, ...rest } = c;
  return { ...rest, kicker, foot: c.boss ? BOSS_FOOT : (mf ?? null) };
}

/** Every kind that has a card. */
export const INTRO_KINDS: readonly string[] = Object.keys(COPY);

/** The weather kind on the chip (`weather:<kind>`), or null. */
const weatherKey = (state: GameState | null | undefined): string | null => {
  const w = state?.battle?.almanac?.current?.kind;
  return w ? `weather:${w}` : null;
};

/**
 * The kinds on the board that still need a card: bosses first, then the weather on the chip (it
 * only lasts a turn or two; critic3 #3), then Drowned in board order. `seen` holds the kinds
 * already shown (or queued).
 */
export function introsDue(
  state: GameState | null | undefined,
  seen: ReadonlySet<string>,
  modes: readonly string[] = [],
): string[] {
  const b = state?.battle;
  if (!b) return [];
  const out: string[] = [];
  // fix25b: the mode being played (`mode:daily`) opens the first card, ahead of everything.
  const lead = modes.filter((k) => COPY[k] && !seen.has(k));
  for (const u of b.units) {
    if (u.side !== 'drowned' || u.hp <= 0) continue;
    if (seen.has(u.def) || out.includes(u.def) || !COPY[u.def]) continue;
    out.push(u.def);
  }
  out.sort((a, b) => Number(!!COPY[b]?.boss) - Number(!!COPY[a]?.boss));
  const wk = weatherKey(state);
  if (wk && COPY[wk] && !seen.has(wk)) out.splice(out.filter((k) => COPY[k]?.boss).length, 0, wk);
  return [...lead, ...out];
}

// ---- the store -------------------------------------------------------------------------------

export interface IntroRecord {
  version: 1;
  /** Kinds already shown, oldest first. */
  seen: string[];
}

const emptyRecord = (): IntroRecord => ({ version: 1, seen: [] });

const isRecord = (v: unknown): v is IntroRecord =>
  typeof v === 'object' &&
  v !== null &&
  (v as { version?: unknown }).version === 1 &&
  Array.isArray((v as { seen?: unknown }).seen);

export type IntroStore = SaveStore<IntroRecord>;

/** The save slot's options (`thunderclap:squallwright:intros`). */
export function introStoreOptions(
  opts: { storage?: StorageLike | null; debounceMs?: number; autoFlush?: boolean } = {},
) {
  return {
    game: 'squallwright',
    slot: 'intros',
    version: 1,
    defaults: emptyRecord,
    schema: isRecord,
    ...opts,
  };
}

let shared: IntroStore | null | undefined;
/** The page's intro store, opened once; null where storage is unavailable. */
export function openIntroStore(): IntroStore | null {
  if (shared !== undefined) return shared;
  try {
    shared = createSaveStore<IntroRecord>(introStoreOptions());
  } catch {
    shared = null;
  }
  return shared;
}

function readSeen(store: IntroStore | null): Set<string> {
  if (!store) return new Set();
  try {
    return new Set(store.get().seen);
  } catch {
    return new Set();
  }
}

function markSeen(store: IntroStore | null, kind: string): void {
  if (!store) return;
  try {
    const r = store.get();
    if (r.seen.includes(kind)) return;
    store.set({ version: 1, seen: [...r.seen, kind] });
    store.flush();
  } catch {
    // Storage can fail in any way; the card was still shown.
  }
}

// ---- the card --------------------------------------------------------------------------------

const CSS = `
.sw-intro { position: fixed; inset: 0; z-index: 60; display: flex; align-items: flex-end;
  justify-content: center; padding: 16px 16px max(28px, calc(env(safe-area-inset-bottom) + 20px));
  background: linear-gradient(0deg, rgba(2, 8, 10, 0.5) 0%, rgba(2, 8, 10, 0.18) 34%, rgba(2, 8, 10, 0) 58%);
  pointer-events: auto; touch-action: manipulation;
  cursor: pointer; -webkit-tap-highlight-color: transparent; animation: sw-intro-fade 160ms ease-out; }
.sw-intro__card { width: min(100%, 360px); box-sizing: border-box; background: var(--sc-glass-solid);
  border: 3px solid var(--sc-line); border-radius: 14px; box-shadow: var(--sc-glass-shadow), 0 10px 24px rgba(0,0,0,0.35);
  padding: 14px 16px 12px; color: var(--sc-text); font-family: var(--sw-font-body, system-ui, sans-serif);
  text-align: left; animation: sw-intro-pop 220ms cubic-bezier(.2,1.4,.4,1); }
.sw-intro__kicker { display: inline-block; margin: 0 0 6px; padding: 2px 10px; border-radius: 20px;
  font-family: var(--sw-font-display, inherit); font-weight: 900; font-size: 14px; letter-spacing: 0.08em;
  text-transform: uppercase; color: var(--sc-ink); background: var(--sc-osric); }
.sw-intro[data-boss] .sw-intro__kicker { background: var(--sc-panel-hi); color: var(--sc-text); }
.sw-intro[data-weather] .sw-intro__kicker { background: var(--sc-hesper); color: var(--sc-ink); }
.sw-intro__name { margin: 0; font-family: var(--sw-font-display, inherit); font-weight: 900; font-size: 26px;
  line-height: 1.1; color: var(--sc-gold); text-shadow: 0 2px 0 var(--sc-line); }
.sw-intro__line { margin: 6px 0 0; font-size: 17px; line-height: 1.3; font-weight: 600; }
.sw-intro__foot { margin: 6px 0 0; font-size: 15px; line-height: 1.3; color: var(--sc-soft); }
.sw-intro__go { display: block; margin: 12px 0 0 auto; min-height: 44px; min-width: 96px; padding: 4px 18px;
  border-radius: 12px; border: 3px solid var(--sc-line); background: var(--sc-gold-bg); color: var(--sc-ink); font: inherit;
  font-weight: 900; font-size: 17px; box-shadow: inset 0 2px 0 rgba(255, 246, 220, 0.6), 0 3px 0 var(--sc-gold-lo),
  0 0 16px rgba(243, 227, 189, 0.28); cursor: pointer; }
.sw-intro__sec + .sw-intro__sec { margin-top: 10px; padding-top: 10px; border-top: 2px solid var(--sc-line); }
.sw-intro[data-many] .sw-intro__name { font-size: 22px; }
.sw-intro[data-many] .sw-intro__line { font-size: 16px; }
.sw-intro__sec[data-boss] .sw-intro__kicker { background: var(--sc-panel-hi); color: var(--sc-text); }
.sw-intro__sec[data-weather] .sw-intro__kicker { background: var(--sc-hesper); color: var(--sc-ink); }
.sw-intro__go:focus-visible { outline: 3px solid var(--sc-text); outline-offset: 2px; }
@keyframes sw-intro-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes sw-intro-pop { from { transform: translateY(-10px) scale(0.96); opacity: 0; } to { transform: none; opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .sw-intro, .sw-intro__card { animation: none; } }
/* teach5 (critic4 #15): the card sits where the help line is; the line hides while it is up, so
   its top never peeks out above the card. It is back, unchanged, when the card goes. */
:root:has(.sw-intro) .sw-read { visibility: hidden; }
@media (orientation: landscape) and (max-height: 500px) { .sw-intro { padding-bottom: 12px; } }
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById('sw-intro-style')) return;
  const st = doc.createElement('style');
  st.id = 'sw-intro-style';
  st.textContent = CSS;
  doc.head.append(st);
}

export interface IntroCardHandle {
  el: HTMLElement;
  close(): void;
}

export interface ShowIntroOptions {
  doc?: Document;
  /** Where the card goes; the document's body by default. */
  host?: HTMLElement;
  /** Fires once, when the card closes. */
  onDone?: () => void;
  /** flow15: weather kinds already played under; their kicker says "Weather", not "New weather". */
  met?: ReadonlySet<string>;
}

/**
 * intro9 (critic8 P1): a tap is only "Got it" when its press began on the card and the card has
 * finished popping in. A tap meant for the board that lands as the card arrives is swallowed.
 */
export const INTRO_GUARD_MS = 200;

const nowMs = (doc: Document): number => doc.defaultView?.performance?.now() ?? Date.now();

/**
 * Show the card for `kind` now (whatever the store says), or null when the kind has none. A list
 * of kinds makes one card with a section each (intro9), in the order given. One tap anywhere,
 * Enter, Space or Escape closes it.
 */
export function showIntroCard(
  kinds: string | readonly string[],
  opts: ShowIntroOptions = {},
): IntroCardHandle | null {
  const list = (typeof kinds === 'string' ? [kinds] : kinds).filter((k) => introCopy(k));
  const copies = list.map((k) => introCopy(k, !!opts.met?.has(k))!);
  const first = copies[0];
  if (!first) return null;
  const doc = opts.doc ?? document;
  ensureStyle(doc);
  const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => {
    const el = doc.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    return el;
  };
  const root = mk('div', 'sw-intro');
  root.dataset.testid = 'intro-card';
  root.dataset.kind = list[0]!;
  root.dataset.kinds = list.join(' ');
  if (first.boss) root.dataset.boss = '';
  if (first.weather) root.dataset.weather = '';
  if (copies.length > 1) root.dataset.many = '';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', copies.map((c) => `${c.kicker}: ${c.name}`).join('. '));
  const card = mk('div', 'sw-intro__card');
  for (let i = 0; i < copies.length; i++) {
    const copy = copies[i]!;
    const sec = mk('section', 'sw-intro__sec');
    sec.dataset.kind = list[i]!;
    if (copy.boss) sec.dataset.boss = '';
    if (copy.weather) sec.dataset.weather = '';
    sec.append(
      mk('p', 'sw-intro__kicker', copy.kicker),
      mk('h2', 'sw-intro__name', copy.name),
      mk('p', 'sw-intro__line', copy.line),
    );
    if (copy.foot) sec.append(mk('p', 'sw-intro__foot', copy.foot));
    card.append(sec);
  }
  const go = mk('button', 'sw-intro__go', t('intro.gotIt'));
  go.type = 'button';
  go.dataset.testid = 'intro-go';
  card.append(go);
  root.append(card);

  let open = true;
  const openedAt = nowMs(doc);
  const settled = () => nowMs(doc) - openedAt >= INTRO_GUARD_MS;
  /** The press that began on the card (a tap whose press began on the board never closes it). */
  let pressed = false;
  const close = () => {
    if (!open) return;
    open = false;
    doc.removeEventListener('keydown', onKey, true);
    root.remove();
    opts.onDone?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      // A key held or pressed for the board as the card arrives does not close it.
      if (!e.repeat && settled()) close();
    }
  };
  // The whole card is the button: the tap that closes it stops here, never on the board.
  root.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    pressed = settled();
  });
  root.addEventListener('pointerup', (e) => e.stopPropagation());
  root.addEventListener('click', (e) => {
    e.stopPropagation();
    // A pointer click (detail > 0) counts only if its press began on the settled card; a
    // synthetic click (detail 0: a screen reader, or el.click()) always does.
    if (e.detail > 0 && !pressed) return;
    pressed = false;
    close();
  });
  doc.addEventListener('keydown', onKey, true);
  (opts.host ?? doc.body).append(root);
  go.focus({ preventScroll: true });
  return { el: root, close };
}

export interface Intros {
  /**
   * The state settled (or the board went quiet): queue cards for kinds not yet seen, and show the
   * next one if no card is up and none has shown this player turn yet. So two cards never stack,
   * and a queued card waits for a later turn (or battle) instead of following the last one.
   */
  check(state: GameState | null | undefined): void;
  /** A card is up. */
  open(): boolean;
  /**
   * final5: would `check(state)` open a card now? (No card up, none yet this player turn, and a
   * kind due.) The battle holds the player's input through the turn sweep while one is coming, so
   * a card opens before the first tap of the turn, never just after it.
   */
  wouldShow(state: GameState | null | undefined): boolean;
  /** The first kind on the card that is up (`weather:<kind>` for a weather card), or null. */
  current(): string | null;
  /** intro9: every kind on the card that is up (a merged card has more than one), or []. */
  kinds(): readonly string[];
  /**
   * polish9: kinds that must wait for now (still queued, shown on a later check once released);
   * null releases them all. The taught battle holds its Drowned cards through the hands-on cues
   * while the weather's card still opens at the turn's start, before the first tap.
   */
  hold(wait: ((kind: string) => boolean) | null): void;
  /** Kinds waiting for a settle (tests and probes). */
  pending(): readonly string[];
  /**
   * onboard13: these kinds were taught another way (the first battle's red-badge line points at
   * the beetles): remember them as seen and never show their card.
   */
  taughtHere(kinds: readonly string[]): void;
  /**
   * The battle is over (uxa11y #1, P0): close the card that is up and drop every queued one, so
   * no card ever covers the result panel. Kinds never shown stay due for a later battle.
   */
  flush(): void;
  dispose(): void;
}

/**
 * Is a queued card still about the board? A weather card only while that weather is on the chip
 * (critic3 #3: a card queued behind another showed a turn late, describing the weather you had
 * just left); a Drowned or boss card only while one is alive. A state with no battle (tests) keeps
 * everything.
 */
function stillDue(kind: string, state: GameState | null | undefined): boolean {
  const b = state?.battle;
  if (!b) return true;
  if (kind.startsWith('mode:')) return true;
  if (kind.startsWith('weather:')) return weatherKey(state) === kind;
  return b.units.some((u) => u.def === kind && u.hp > 0);
}

/** The battle's intro cards: each kind once per profile, remembered in `store`. */
export function createIntros(opts: {
  doc: Document;
  host?: HTMLElement;
  store?: IntroStore | null;
  /** fix25b: the mode this battle is played in (`mode:daily`), carded once per profile. */
  modes?: readonly string[];
}): Intros {
  const store = opts.store === undefined ? openIntroStore() : opts.store;
  /** Shown before (the store) or queued on this page. */
  const known = readSeen(store);
  const queue: string[] = [];
  let current: IntroCardHandle | null = null;
  /** The turn the last card showed on, and how many showed on it (PER_TURN at most). */
  let shownFor: unknown;
  let shownCount = 0;
  /** The battle's turn number; a state with no turn (tests) counts as its own turn. */
  const turnOf = (state: GameState | null | undefined): unknown => state?.battle?.turn ?? state;
  let disposed = false;
  /** polish9: kinds held back for now (see `Intros.hold`). */
  let wait: ((kind: string) => boolean) | null = null;
  /**
   * onboard13 (audit #9: the boss fight showed a new weather card every turn): a weather card only
   * ever rides on a battle's first card. Once any card has shown, the weather that turns over is
   * told on the board (the "Now: Frost" ribbon and the chip), and its card waits for a later battle.
   * pace17 (casual +2: each new weather in its own battle, with its one line): one weather card a
   * battle, not only on the first card. The boss fight that brings Wind in mid-battle tells it on
   * the turn it comes; a second new weather in the same battle still waits.
   */
  let weatherShown = false;
  const free = (kind: string) => !wait?.(kind) && !(weatherShown && kind.startsWith('weather:'));
  /**
   * flow15 (panel: "NEW WEATHER: Rain" after a whole battle of rain): a weather the player has
   * already played under is never news again. Its card, if the board moved past it unshown, is
   * dropped for good: remembered as seen, unless only the tutorial held it back (it may show on
   * the next battle's first card). Rain stays known for this battle either way.
   */
  const played = (kind: string) => {
    if (!kind.startsWith('weather:')) return false;
    markSeen(store, `played:${kind}`);
    if (!wait?.(kind)) markSeen(store, kind);
    return true;
  };
  /** Drop queued cards the board has moved past; a Drowned's is due again when one returns. */
  const prune = (state: GameState | null | undefined) => {
    for (let i = queue.length - 1; i >= 0; i--) {
      const kind = queue[i]!;
      if (stillDue(kind, state)) continue;
      queue.splice(i, 1);
      if (!played(kind)) known.delete(kind);
    }
  };
  const show = (kinds: readonly string[], state: GameState | null | undefined): boolean => {
    if (over(state)) return false;
    const h = showIntroCard(kinds, {
      doc: opts.doc,
      host: opts.host,
      met: new Set(
        [...readSeen(store)].filter((k) => k.startsWith('played:')).map((k) => k.slice(7)),
      ),
      onDone: () => {
        if (current !== h) return;
        current = null;
      },
    });
    if (!h) return false;
    current = h;
    if (kinds.some((k) => k.startsWith('weather:'))) weatherShown = true;
    if (turnOf(state) !== shownFor) shownCount = 0;
    shownFor = turnOf(state);
    shownCount += kinds.length;
    // Seen once it is on screen (a card queued but never shown stays due next time).
    for (const kind of kinds) markSeen(store, kind);
    return true;
  };
  const flush = () => {
    for (const kind of queue) if (!played(kind)) known.delete(kind);
    queue.length = 0;
    const c = current;
    current = null;
    c?.close();
  };
  /** Won or lost: no card belongs on the board any more. */
  const over = (state: GameState | null | undefined) => {
    const p = state?.battle?.phase;
    return p === 'won' || p === 'lost';
  };
  /**
   * The most urgent due kinds, PER_TURN at most, on one card (intro9, critic8 P1: two cards back
   * to back over the boss's first turn): a boss first (it opens the fight), then the weather that
   * is on now (it may be gone next turn), then the Drowned in the order they came. The rest wait
   * a turn.
   */
  const showNext = (state: GameState | null | undefined) => {
    if (disposed || current) return;
    prune(state);
    const rank = (k: string) =>
      k.startsWith('mode:') ? -1 : introCopy(k)?.boss ? 0 : k === weatherKey(state) ? 1 : 2;
    const picks = queue
      .map((k, i) => ({ k, i }))
      .filter(({ k }) => free(k))
      .sort((a, b) => rank(a.k) - rank(b.k) || a.i - b.i)
      .slice(0, Math.max(0, PER_TURN - (turnOf(state) === shownFor ? shownCount : 0)))
      .map(({ k }) => k);
    if (picks.length === 0) return;
    for (const k of picks) queue.splice(queue.indexOf(k), 1);
    show(picks, state);
  };
  return {
    check(state) {
      if (disposed) return;
      if (over(state)) return flush();
      for (const kind of introsDue(state, known, opts.modes)) {
        known.add(kind);
        queue.push(kind);
      }
      if (current) return;
      if (turnOf(state) !== shownFor) showNext(state);
    },
    open: () => current !== null,
    wouldShow(state) {
      if (disposed || current || over(state) || turnOf(state) === shownFor) return false;
      return (
        queue.some((k) => free(k) && stillDue(k, state)) ||
        introsDue(state, known, opts.modes).some(free)
      );
    },
    hold(w) {
      wait = w;
    },
    current: () => (current ? (current.el.dataset.kind ?? null) : null),
    kinds: () => (current ? (current.el.dataset.kinds ?? '').split(' ').filter(Boolean) : []),
    pending: () => [...queue],
    taughtHere(kinds) {
      for (const kind of kinds) {
        known.add(kind);
        const i = queue.indexOf(kind);
        if (i >= 0) queue.splice(i, 1);
        markSeen(store, kind);
      }
    },
    flush,
    dispose() {
      disposed = true;
      queue.length = 0;
      const c = current;
      current = null;
      c?.close();
    },
  };
}

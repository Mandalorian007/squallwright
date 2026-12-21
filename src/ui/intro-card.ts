/**
 * Intro cards (refine2 #5, #6; refine3 #7): the first time a kind of Drowned or a boss is on the
 * board, or a kind of weather is on the chip, a short friendly card says what it is and the one
 * thing to know about it. One tap anywhere closes it. Each kind is shown once per profile,
 * remembered in the engine save store (slot `thunderclap:squallwright:intros`). Weather kinds are
 * keyed `weather:<kind>` (rain, gust, frost, squall, fog, calm).
 *
 *   showIntroCard('dredger')                  one card now, whatever the store says
 *   createIntros({ doc, host }).check(state)  cards for kinds on the board not yet seen: never two
 *                                             at once; at most PER_TURN a player turn, the
 *                                             second right after the first's "Got it"
 *
 * Pure DOM, no canvas. While a card is up a see-through backdrop takes every tap, so the tap that
 * closes it never reaches the board. hud8 (critic8): the backdrop only shades the foot of the
 * screen behind the card; the board stays undimmed.
 */
import { createSaveStore, type SaveStore, type StorageLike } from '@thunderclap-engine/engine/save';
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
}

/**
 * Cards a player turn may open (final5, critic5 #1): a boss and the weather it opens under both
 * matter on turn 1, so the second follows the first back to back. A third waits a turn.
 */
export const PER_TURN = 2;

const BOSS_FOOT = 'No turn limit. Take your time.';

/** The words, by unit def. Kept short: a card is read in two seconds. */
const COPY: Readonly<Record<string, Omit<IntroCopy, 'kicker' | 'foot'>>> = {
  // The weather (refine3 #7): one line on first sight. It all lands when you end the turn.
  'weather:rain': {
    name: 'Rain',
    line: 'When you end the turn, the striped tiles get wet. Wet ground carries Bolt.',
    boss: false,
    weather: true,
  },
  'weather:gust': {
    name: 'Wind',
    line: 'When you end the turn, everyone on the stripes slides 1 tile. Let it shove the Drowned.',
    boss: false,
    weather: true,
  },
  'weather:frost': {
    name: 'Frost',
    line: 'When you end the turn, water on the stripes freezes, with anyone standing in it.',
    boss: false,
    weather: true,
  },
  'weather:squall': {
    name: 'Squall',
    line: 'When you end the turn, lightning hits the marked tiles. Push the Drowned onto them.',
    boss: false,
    weather: true,
  },
  'weather:fog': {
    name: 'Fog',
    line: 'Fog hides where some Drowned will come up next turn. Guard the houses.',
    boss: false,
    weather: true,
  },
  'weather:calm': {
    name: 'Calm',
    line: 'A quiet turn: no weather. The next weather covers twice as much.',
    boss: false,
    weather: true,
  },
  beetle: {
    name: 'Brine beetle',
    line: 'It bites the tile next to it. Push it away and it bites nothing.',
    boss: false,
  },
  spitter: {
    name: 'Spitter',
    line: 'It lobs a blob over walls. Its aim stays put, even if you move it.',
    boss: false,
  },
  shellback: {
    name: 'Shellback',
    line: 'Tough, and too heavy to push. Freeze it with Rime to stop its attack.',
    boss: false,
  },
  siphon: {
    name: 'Siphon',
    line: 'It drinks lightning. Push it out of the water, then hit it.',
    boss: false,
  },
  tidecaller: {
    name: 'Tidecaller',
    line: 'It floods tiles. The new water helps your Bolt.',
    boss: false,
  },
  dredger: {
    name: 'The Dredger',
    line: 'It digs ground into water. Bolt that water to zap it.',
    boss: true,
  },
  anchor: {
    name: 'The Anchor',
    line: 'Its chain yanks the first thing in line. Put a Drowned in the way.',
    boss: true,
  },
  singer: {
    name: 'The Choir',
    line: 'Three singers share one pool. Bolt the pool to zap them all.',
    boss: true,
  },
  maelstrom: {
    name: 'The Maelstrom',
    line: 'It swallows anything next to it. Push the Drowned in and keep your heroes clear.',
    boss: true,
  },
  engine: {
    name: 'The Engine',
    line: 'Its lightning runs through water. Break it and the storm is over.',
    boss: true,
  },
};

/** The card's words for a unit def, or null for a hero or a kind with no card. */
export function introCopy(kind: string): IntroCopy | null {
  const c = COPY[kind];
  if (!c) return null;
  const kicker = c.boss ? 'Boss' : c.weather ? 'New weather' : 'New Drowned';
  return { ...c, kicker, foot: c.boss ? BOSS_FOOT : null };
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
): string[] {
  const b = state?.battle;
  if (!b) return [];
  const out: string[] = [];
  for (const u of b.units) {
    if (u.side !== 'drowned' || u.hp <= 0) continue;
    if (seen.has(u.def) || out.includes(u.def) || !COPY[u.def]) continue;
    out.push(u.def);
  }
  out.sort((a, b) => Number(!!COPY[b]?.boss) - Number(!!COPY[a]?.boss));
  const wk = weatherKey(state);
  if (wk && COPY[wk] && !seen.has(wk)) out.splice(out.filter((k) => COPY[k]?.boss).length, 0, wk);
  return out;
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
.sw-intro[data-boss] .sw-intro__kicker { background: var(--sc-threat-lo); color: var(--sc-text); }
.sw-intro[data-weather] .sw-intro__kicker { background: var(--sc-hesper); color: var(--sc-ink); }
.sw-intro__name { margin: 0; font-family: var(--sw-font-display, inherit); font-weight: 900; font-size: 26px;
  line-height: 1.1; color: var(--sc-gold); text-shadow: 0 2px 0 var(--sc-line); }
.sw-intro__line { margin: 6px 0 0; font-size: 17px; line-height: 1.3; font-weight: 600; }
.sw-intro__foot { margin: 6px 0 0; font-size: 15px; line-height: 1.3; color: var(--sc-soft); }
.sw-intro__go { display: block; margin: 12px 0 0 auto; min-height: 44px; min-width: 96px; padding: 4px 18px;
  border-radius: 12px; border: 3px solid var(--sc-line); background: var(--sc-gold-bg); color: var(--sc-ink); font: inherit;
  font-weight: 900; font-size: 17px; box-shadow: inset 0 2px 0 rgba(255, 246, 220, 0.6), 0 3px 0 var(--sc-gold-lo),
  0 0 16px rgba(255, 170, 60, 0.28); cursor: pointer; }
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
}

/**
 * Show the card for `kind` now (whatever the store says), or null when the kind has none. One
 * tap anywhere, Enter, Space or Escape closes it.
 */
export function showIntroCard(kind: string, opts: ShowIntroOptions = {}): IntroCardHandle | null {
  const copy = introCopy(kind);
  if (!copy) return null;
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
  root.dataset.kind = kind;
  if (copy.boss) root.dataset.boss = '';
  if (copy.weather) root.dataset.weather = '';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', `${copy.kicker}: ${copy.name}`);
  const card = mk('div', 'sw-intro__card');
  card.append(
    mk('p', 'sw-intro__kicker', copy.kicker),
    mk('h2', 'sw-intro__name', copy.name),
    mk('p', 'sw-intro__line', copy.line),
  );
  if (copy.foot) card.append(mk('p', 'sw-intro__foot', copy.foot));
  const go = mk('button', 'sw-intro__go', 'Got it');
  go.type = 'button';
  go.dataset.testid = 'intro-go';
  card.append(go);
  root.append(card);

  let open = true;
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
      close();
    }
  };
  // The whole card is the button: the tap that closes it stops here, never on the board.
  const swallow = (e: Event) => e.stopPropagation();
  root.addEventListener('pointerdown', swallow);
  root.addEventListener('pointerup', swallow);
  root.addEventListener('click', (e) => {
    e.stopPropagation();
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
  /** The kind of the card that is up (`weather:<kind>` for a weather card), or null. */
  current(): string | null;
  /**
   * polish9: kinds that must wait for now (still queued, shown on a later check once released);
   * null releases them all. The taught battle holds its Drowned cards through the hands-on cues
   * while the weather's card still opens at the turn's start, before the first tap.
   */
  hold(wait: ((kind: string) => boolean) | null): void;
  /** Kinds waiting for a settle (tests and probes). */
  pending(): readonly string[];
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
  if (kind.startsWith('weather:')) return weatherKey(state) === kind;
  return b.units.some((u) => u.def === kind && u.hp > 0);
}

/** The battle's intro cards: each kind once per profile, remembered in `store`. */
export function createIntros(opts: {
  doc: Document;
  host?: HTMLElement;
  store?: IntroStore | null;
}): Intros {
  const store = opts.store === undefined ? openIntroStore() : opts.store;
  /** Shown before (the store) or queued on this page. */
  const known = readSeen(store);
  const queue: string[] = [];
  let current: IntroCardHandle | null = null;
  /** The turn the last card showed on, and how many showed on it (PER_TURN at most). */
  let shownFor: unknown;
  let shownCount = 0;
  /** The last state checked: a second card on the same turn follows the first one's "Got it". */
  let last: GameState | null | undefined;
  /** The battle's turn number; a state with no turn (tests) counts as its own turn. */
  const turnOf = (state: GameState | null | undefined): unknown => state?.battle?.turn ?? state;
  let disposed = false;
  /** polish9: kinds held back for now (see `Intros.hold`). */
  let wait: ((kind: string) => boolean) | null = null;
  const free = (kind: string) => !wait?.(kind);
  /** Drop queued cards the board has moved past; they are due again when their kind returns. */
  const prune = (state: GameState | null | undefined) => {
    for (let i = queue.length - 1; i >= 0; i--) {
      const kind = queue[i]!;
      if (stillDue(kind, state)) continue;
      queue.splice(i, 1);
      known.delete(kind);
    }
  };
  const show = (kind: string, state: GameState | null | undefined): boolean => {
    if (over(state)) return false;
    const h = showIntroCard(kind, {
      doc: opts.doc,
      host: opts.host,
      onDone: () => {
        if (current !== h) return;
        current = null;
        // final5 (critic5 #1): one card a turn made the next ones late (the Rain card came after
        // the rain, the Squall card never). A second due card follows at once, the most urgent
        // first; a third waits a turn (harden5 #2: never a wall of cards).
        if (!disposed && shownCount < PER_TURN && turnOf(last) === shownFor && !over(last)) {
          showNext(last);
        }
      },
    });
    if (!h) return false;
    current = h;
    if (turnOf(state) !== shownFor) shownCount = 0;
    shownFor = turnOf(state);
    shownCount++;
    // Seen once it is on screen (a card queued but never shown stays due next time).
    markSeen(store, kind);
    return true;
  };
  const flush = () => {
    for (const kind of queue) known.delete(kind);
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
   * The most urgent due card: a boss first (it opens the fight), then the weather that is on now
   * (it may be gone next turn), then the Drowned in the order they came. The rest wait a turn.
   */
  const showNext = (state: GameState | null | undefined) => {
    prune(state);
    const rank = (k: string) => (introCopy(k)?.boss ? 0 : k === weatherKey(state) ? 1 : 2);
    while (!disposed && !current) {
      let i = -1;
      for (let j = 0; j < queue.length; j++) {
        if (!free(queue[j]!)) continue;
        if (i < 0 || rank(queue[j]!) < rank(queue[i]!)) i = j;
      }
      if (i < 0) break;
      show(queue.splice(i, 1)[0]!, state);
    }
  };
  return {
    check(state) {
      if (disposed) return;
      if (over(state)) return flush();
      last = state;
      for (const kind of introsDue(state, known)) {
        known.add(kind);
        queue.push(kind);
      }
      if (current) return;
      if (turnOf(state) !== shownFor) showNext(state);
    },
    open: () => current !== null,
    wouldShow(state) {
      if (disposed || current || over(state) || turnOf(state) === shownFor) return false;
      return queue.some((k) => free(k) && stillDue(k, state)) || introsDue(state, known).some(free);
    },
    hold(w) {
      wait = w;
    },
    current: () => (current ? (current.el.dataset.kind ?? null) : null),
    pending: () => [...queue],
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

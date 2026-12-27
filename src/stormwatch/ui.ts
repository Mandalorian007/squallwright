/**
 * Discord linking and Stormwatch rewards, as the player sees them (D-028, docs/hub.md
 * "Game-side UX"). Built on the seam (`StormwatchClient`, client.ts) and nothing else, so it works
 * the same over the no-op, fake and real clients.
 *
 * What it gives the game:
 *   - the title's last entry: "Link Discord" with one line on why, or "✓ Linked as X", which opens
 *     a small Discord panel (name, one line, Unlink behind a confirm). The game has no Settings.
 *   - "Link Discord?": a confirm before the page leaves; the save is flushed, then the redirect.
 *   - the run-end line: "Rewards go to your Stormwatch wardrobe." + Link, or "Linked as X.", or
 *     what this run earned ("X added to Stormwatch.").
 *   - toasts for items and achievements (XP is silent), more than two at once as one line, and
 *     only on a calm screen: a grant that comes back during a battle or the run's end waits for
 *     the next calm screen (`setCalm`), and the run-end card says its own run's rewards itself.
 *   - the "reward waiting" note for a signed-out player, as the title entry's second line: at most
 *     once per new set of waiting rewards or every 3 days, and never right after a sign-in that
 *     came back cancelled or failed.
 *
 * Quiet by design: with no client, or a client that is not `enabled` (the kill switch:
 * `STORMWATCH_HUB_URL` set to null), every view is null and nothing is drawn, stored or said. No
 * method throws into the game; a failing client call is never the player's problem.
 *
 * Mounting (the integrator, in main.ts, once `ctx` exists):
 *   installDiscordUi(installStormwatch(...), { ui: ctx.ui, flush: () => runSave?.flush() });
 * The title (scenes/title.ts) and the run-end card (scenes/run/flow.ts) read `discordUi()` and
 * redraw through `watchDiscordUi` when it changes, so the order of the two calls does not matter.
 */
import { defaultHost } from '@thunderclap-engine/engine/host';
import type { StorageLike } from '@thunderclap-engine/engine/save';
import type { BootResult, Grant, StormwatchClient } from './client';
import { rewardsLine, SW_COPY } from './copy';

// ---------------------------------------------------------------------------------------------
// Pure helpers

/** What the player is told about: wardrobe pieces and achievements. XP is silent. */
export const shown = (grants: readonly Grant[]): Grant[] => grants.filter((g) => g.kind !== 'xp');

/** Grants as one line's worth of titles (see `rewardsLine`). */
export const summarise = (grants: readonly Grant[]) => ({
  items: grants.filter((g) => g.kind === 'item').map((g) => g.title),
  achievements: grants.filter((g) => g.kind === 'achievement').map((g) => g.title),
});

/** One grant's own toast line. */
export const grantLine = (g: Grant): string =>
  g.kind === 'item' ? SW_COPY.added(g.title) : SW_COPY.achievement(g.title);

/** More grants than this arriving together become one summary line. */
export const TOAST_EACH_MAX = 2;

/** The toast lines for grants said together: one each, or one summary when there are more than two. */
export function grantLines(grants: readonly Grant[]): string[] {
  const g = shown(grants);
  if (g.length === 0) return [];
  if (g.length > TOAST_EACH_MAX) return [rewardsLine(summarise(g), false) ?? ''];
  return g.map(grantLine);
}

/** Where the "reward waiting" note records what it last showed, and when. */
export const NOTE_KEY = 'thunderclap:squallwright:sw-noted';
/** The same waiting rewards are mentioned again after this long. */
export const NOTE_AGAIN_MS = 3 * 24 * 60 * 60 * 1000;

/** What the note last told the player: the waiting grant ids, and when (Unix ms). */
export interface NoteSeen {
  readonly ids: readonly string[];
  readonly at: number;
}

/** Whether the note is due: never shown, something new is waiting, or 3 days have passed. */
export function noteDue(seen: NoteSeen | null, ids: readonly string[], now: number): boolean {
  if (ids.length === 0) return false;
  if (!seen) return true;
  const known = new Set(seen.ids);
  if (ids.some((id) => !known.has(id))) return true;
  return now - seen.at >= NOTE_AGAIN_MS;
}

/** Parses a stored `NoteSeen`; anything malformed counts as never shown. */
export function parseNoteSeen(raw: string | null): NoteSeen | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<NoteSeen>;
    if (!Array.isArray(v.ids) || typeof v.at !== 'number') return null;
    return { ids: v.ids.filter((x): x is string => typeof x === 'string'), at: v.at };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// The UI

type Tone = 'info' | 'success' | 'warn';

/** The parts of the engine overlay (`ctx.ui`) this needs. */
export interface DiscordUiHost {
  readonly toasts: {
    show(
      message: string | Node,
      opts?: { duration?: number; tone?: Tone },
    ): {
      readonly element: HTMLElement;
      dismiss(): void;
    };
    /** The toast stack (`.tc-toasts`): placed clear of the screen's header while calm. */
    readonly element?: HTMLElement;
  };
  readonly stack: {
    push(opts: {
      content: Node;
      label?: string;
      modal?: boolean;
      dismissible?: boolean;
      closeOnBackdrop?: boolean;
      className?: string;
      initialFocus?: HTMLElement | string;
      role?: 'dialog' | 'alertdialog';
      onClose?: (reason: string) => void;
    }): { close(reason?: 'programmatic'): void; readonly open: boolean };
  };
}

export interface DiscordUiDeps {
  readonly ui: DiscordUiHost;
  /** Writes the run's save now: called before the page leaves for Discord. */
  readonly flush?: () => void;
  /** Where the waiting note remembers itself. Default: the engine host's storage. */
  readonly storage?: Pick<StorageLike, 'getItem' | 'setItem'> | null;
  /** Clock for the note's "again after 3 days". Default `Date.now`. */
  readonly now?: () => number;
  /** The document views are built in. Default: the toasts' document, else `document`. */
  readonly doc?: Document;
  /** Delay before queued toasts show on a screen that just turned calm, ms. Default 450. */
  readonly settleMs?: number;
}

/** How a calm screen wants its toasts: below its header (`below`), else at the very top. */
export interface CalmScreen {
  readonly below?: HTMLElement | null;
}

export interface DiscordUi {
  /** A hub client is on: the views draw. (Always true for a UI from `installDiscordUi`.) */
  readonly enabled: boolean;
  /** Once at startup: finish a sign-in that just came back, then see if a reward is waiting. */
  boot(): Promise<void>;
  /** "Link Discord": the confirm, then (save flushed) the sign-in redirect. */
  link(): void;
  /** The Discord panel for a linked player: name, one line, Unlink (behind a confirm). */
  openPanel(): void;
  /** The title's last entry. Updates itself. Null when disabled. */
  titleEntry(): HTMLElement | null;
  /**
   * The run-end card's line (won or lost), for the run `key` (its seed): the rewards this run's
   * end brought are said here rather than as toasts. Updates itself. Null when disabled.
   */
  endCard(key: string): HTMLElement | null;
  /** The screen is calm (title, between battles) or not (`false`: a battle, the run's end). */
  setCalm(screen: CalmScreen | false): void;
  dispose(): void;
}

const ENTRY_CLASS = 'sw-disc-entry';

export function createDiscordUi(client: StormwatchClient, deps: DiscordUiDeps): DiscordUi {
  const enabled = client.enabled;
  const doc: Document = deps.doc ?? deps.ui.toasts.element?.ownerDocument ?? document;
  const now = deps.now ?? Date.now;
  const settleMs = deps.settleMs ?? 450;
  const storage = (() => {
    if (deps.storage !== undefined) return deps.storage;
    try {
      return defaultHost().storage.open();
    } catch {
      return null;
    }
  })();
  if (enabled) ensureDiscordStyles(doc);

  const name = (): string | null => {
    try {
      return client.name();
    } catch {
      return null;
    }
  };

  /** Grant ids already said (toast or end card) this session: each is said once. */
  const said = new Set<string>();
  /** Rewards held for a signed-out player (from `pending()` and grants that came back). */
  let waiting: Grant[] = [];
  /** The title's second line says a reward is waiting (decided once a session, or on news). */
  let noteOn = false;
  /** The boot handled a cancelled or failed sign-in: don't ask again this session. */
  let quietNote = false;

  type Said = { text: string; tone: Tone; duration: number };
  /** Lines waiting for a calm screen, in order. */
  let queue: Said[] = [];
  /** Grants waiting for a calm screen (said together, so more than two collapse). */
  let queuedGrants: Grant[] = [];
  let calm: CalmScreen | false = false;
  let settle: ReturnType<typeof setTimeout> | null = null;
  const live: { dismiss(): void }[] = [];

  /** The run end whose card is up, and the rewards it says. */
  let end: { key: string; grants: Grant[] } | null = null;

  const views = new Set<() => void>();
  const refresh = () => {
    for (const fn of [...views]) fn();
  };

  // ---- toasts ----

  const el = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    cls?: string,
    text?: string,
  ): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  /** Put the toast stack clear of the calm screen's header (CSS px into the layer's units). */
  const place = () => {
    const stackEl = deps.ui.toasts.element;
    if (!stackEl) return;
    if (!calm) {
      delete stackEl.dataset.swCalm;
      stackEl.style.removeProperty('top');
      return;
    }
    stackEl.dataset.swCalm = '';
    const below = calm.below;
    // `top` counts from the stack's containing block (its offset parent), not its parent.
    const layer = (stackEl.offsetParent as HTMLElement | null) ?? stackEl.parentElement;
    if (!below?.isConnected || !layer) {
      stackEl.style.removeProperty('top');
      return;
    }
    const lr = layer.getBoundingClientRect();
    const scale = layer.offsetHeight > 0 ? lr.height / layer.offsetHeight : 1;
    const top = (below.getBoundingClientRect().bottom - lr.top) / (scale || 1) + 6;
    stackEl.style.top = `${Math.max(0, Math.round(top))}px`;
  };

  const toastNow = (s: Said) => {
    try {
      place();
      const span = el('span', 'sw-disc-toast', s.text);
      const handle = deps.ui.toasts.show(span, { tone: s.tone, duration: s.duration });
      live.push(handle);
    } catch {
      // A toast that can't show is never the player's problem.
    }
  };

  const flushQueue = () => {
    if (!calm) return;
    const lines = queue;
    queue = [];
    const grants = queuedGrants;
    queuedGrants = [];
    for (const s of lines) toastNow(s);
    const text = grantLines(grants);
    for (const t of text)
      toastNow({
        text: t,
        tone: 'success',
        duration: text.length === 1 && grants.length > 1 ? 8000 : 7000,
      });
  };

  const say = (text: string, tone: Tone, duration: number) => {
    queue.push({ text, tone, duration });
    if (calm && !settle) flushQueue();
  };

  // ---- grants ----

  const fresh = (grants: readonly Grant[]) => shown(grants).filter((g) => !said.has(g.id));

  const addWaiting = (grants: readonly Grant[]) => {
    const known = new Set(waiting.map((g) => g.id));
    const added = shown(grants).filter((g) => !known.has(g.id));
    if (added.length === 0) return;
    waiting = [...waiting, ...added];
    decideNote();
  };

  const readSeen = (): NoteSeen | null => {
    try {
      return parseNoteSeen(storage?.getItem(NOTE_KEY) ?? null);
    } catch {
      return null;
    }
  };

  /** Turn the title's waiting line on when it is due, and remember that it was shown. */
  const decideNote = () => {
    if (quietNote || name() || waiting.length === 0) return;
    const ids = waiting.map((g) => g.id);
    if (!noteDue(readSeen(), ids, now())) return;
    noteOn = true;
    try {
      storage?.setItem(NOTE_KEY, JSON.stringify({ ids, at: now() } satisfies NoteSeen));
    } catch {
      // Storage full or blocked: the note may show again next visit, which is harmless.
    }
  };

  let offGrants: (() => void) | null = null;
  if (enabled) {
    try {
      offGrants = client.onGrants((all) => {
        try {
          onGrants(all);
        } catch {
          // Never into the game.
        }
      });
    } catch {
      offGrants = null;
    }
  }

  function onGrants(all: readonly Grant[]): void {
    const grants = fresh(all);
    if (grants.length === 0) return;
    if (!name()) {
      addWaiting(grants);
      refresh();
      return;
    }
    for (const g of grants) said.add(g.id);
    // The run's end card is up: it says them (no toast over the ending).
    if (end && endConnected()) {
      end.grants.push(...grants);
      refresh();
      return;
    }
    queuedGrants.push(...grants);
    if (calm && !settle) flushQueue();
    refresh();
  }

  // ---- link and unlink ----

  const button = (cls: string, text: string, onTap: () => void): HTMLButtonElement => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', onTap);
    return b;
  };

  let confirmOpen = false;

  function link(): void {
    if (!enabled || confirmOpen) return;
    const box = el('div', 'sw-disc');
    box.dataset.testid = 'discord-confirm';
    const no = button('sw-disc__btn', SW_COPY.notNow, () => handle.close('programmatic'));
    no.dataset.testid = 'discord-not-now';
    let reset: ReturnType<typeof setTimeout> | null = null;
    const go = button('sw-disc__btn sw-disc__btn--main', SW_COPY.confirmGo, () => {
      if (go.disabled) return;
      go.disabled = true;
      no.disabled = true;
      go.textContent = SW_COPY.confirmGoing;
      try {
        deps.flush?.();
      } catch {
        // A failed flush still leaves the last autosave; the sign-in goes on.
      }
      const fail = () => {
        if (reset) clearTimeout(reset);
        handle.close('programmatic');
        say(SW_COPY.error('unreachable'), 'warn', 9000);
      };
      try {
        void client.signIn().catch(fail);
      } catch {
        fail();
        return;
      }
      // The page should be gone by now; if it is still here, let the player try again.
      reset = setTimeout(() => {
        go.disabled = false;
        no.disabled = false;
        go.textContent = SW_COPY.confirmGo;
      }, 10_000);
    });
    go.dataset.testid = 'discord-go';
    const row = el('div', 'sw-disc__row');
    row.append(no, go);
    box.append(
      el('h2', 'sw-disc__title', SW_COPY.confirmTitle),
      el('p', 'sw-disc__text', SW_COPY.confirmBody),
      row,
    );
    confirmOpen = true;
    const handle = deps.ui.stack.push({
      content: box,
      label: SW_COPY.confirmTitle,
      modal: true,
      dismissible: true,
      closeOnBackdrop: true,
      className: 'sw-disc-host',
      initialFocus: go,
      onClose: () => {
        confirmOpen = false;
        if (reset) clearTimeout(reset);
      },
    });
  }

  function openPanel(): void {
    const who = name();
    if (!enabled) return;
    if (!who) {
      link();
      return;
    }
    const box = el('div', 'sw-disc');
    box.dataset.testid = 'discord-panel';
    const show = (view: 'main' | 'ask') => {
      box.replaceChildren();
      if (view === 'main') {
        const close = button('sw-disc__btn', SW_COPY.close, () => handle.close('programmatic'));
        close.dataset.testid = 'discord-close';
        const unlink = button('sw-disc__btn', SW_COPY.unlink, () => show('ask'));
        unlink.dataset.testid = 'discord-unlink';
        const row = el('div', 'sw-disc__row');
        row.append(close, unlink);
        box.append(
          el('h2', 'sw-disc__title', SW_COPY.panelTitle),
          el('p', 'sw-disc__name', SW_COPY.linkedAs(who)),
          el('p', 'sw-disc__text sw-disc__muted', SW_COPY.panelWhy),
          row,
        );
        close.focus();
        return;
      }
      const keep = button('sw-disc__btn', SW_COPY.unlinkKeep, () => show('main'));
      keep.dataset.testid = 'discord-keep';
      const yes = button('sw-disc__btn sw-disc__btn--warn', SW_COPY.unlink, () => {
        if (yes.disabled) return;
        yes.disabled = true;
        keep.disabled = true;
        yes.textContent = SW_COPY.unlinking;
        const done = (ok: boolean) => {
          handle.close('programmatic');
          if (ok) {
            waiting = [];
            noteOn = false;
            say(SW_COPY.unlinkedToast, 'info', 6000);
          } else say(SW_COPY.unlinkError, 'warn', 8000);
          refresh();
        };
        try {
          client.unlink().then(done, () => done(false));
        } catch {
          done(false);
        }
      });
      yes.dataset.testid = 'discord-unlink-confirm';
      const row = el('div', 'sw-disc__row');
      row.append(keep, yes);
      box.append(
        el('h2', 'sw-disc__title', SW_COPY.unlinkTitle),
        el('p', 'sw-disc__text', SW_COPY.unlinkBody),
        row,
      );
      keep.focus();
    };
    const handle = deps.ui.stack.push({
      content: box,
      label: SW_COPY.panelTitle,
      modal: true,
      dismissible: true,
      closeOnBackdrop: true,
      className: 'sw-disc-host',
    });
    show('main');
  }

  // ---- boot ----

  function announce(r: BootResult): void {
    if (r.kind === 'linked') {
      waiting = [];
      noteOn = false;
      const claimed = fresh(r.claimed);
      for (const g of claimed) said.add(g.id);
      const got = claimed.length > 0 ? rewardsLine(summarise(claimed), false) : null;
      say(SW_COPY.linkedToast(r.name) + (got ? ` ${got}` : ''), 'success', got ? 8000 : 6000);
    } else if (r.kind === 'ended') {
      say(SW_COPY.endedToast, 'info', 8000);
    } else if (r.kind === 'error') {
      quietNote = true;
      say(SW_COPY.error(r.code), 'warn', 9000);
    }
  }

  async function boot(): Promise<void> {
    if (!enabled) return;
    let r: BootResult = { kind: 'none' };
    try {
      r = await client.boot();
    } catch {
      r = { kind: 'none' };
    }
    announce(r);
    if (!name()) {
      try {
        addWaiting(await client.pending());
      } catch {
        // A failed read is never the player's problem.
      }
    }
    refresh();
  }

  // ---- views ----

  /** A view that rebuilds on every change while it is in the page. */
  const view = (root: HTMLElement, draw: () => void): HTMLElement => {
    const run = () => {
      if (!root.isConnected && root.dataset.drawn !== undefined) {
        views.delete(run);
        return;
      }
      root.dataset.drawn = '';
      draw();
    };
    views.add(run);
    run();
    return root;
  };

  let endRoot: HTMLElement | null = null;
  const endConnected = () => !!endRoot?.isConnected;

  function titleEntry(): HTMLElement | null {
    if (!enabled) return null;
    const root = el('div', 'sw-disc-slot');
    return view(root, () => {
      const who = name();
      const b = el('button', ENTRY_CLASS);
      b.type = 'button';
      if (who) {
        b.dataset.testid = 'discord-linked';
        b.dataset.linked = '';
        const tick = el('span', 'sw-disc-entry__tick', '✓');
        tick.setAttribute('aria-hidden', 'true');
        b.append(tick, el('span', 'sw-disc-entry__name', SW_COPY.titleLinked(who)));
        // copy-ok: Discord is a name; the words before it are copy
        b.setAttribute('aria-label', `${SW_COPY.titleLinked(who)}. Discord`);
        b.addEventListener('click', () => openPanel());
      } else {
        b.dataset.testid = 'link-discord';
        const why = noteOn ? SW_COPY.waitingNote : SW_COPY.titleWhy;
        if (noteOn) b.dataset.waiting = '';
        b.append(
          el('span', 'sw-disc-entry__name', SW_COPY.link),
          el('span', 'sw-disc-entry__why', why),
        );
        b.addEventListener('click', () => link());
      }
      root.replaceChildren(b);
    });
  }

  function endCard(key: string): HTMLElement | null {
    if (!enabled) return null;
    if (!end || end.key !== key) {
      // This run's end: what came back during its last battle is said here, not as toasts.
      end = { key, grants: queuedGrants.splice(0) };
    }
    const root = el('div', 'sw-disc-end');
    root.dataset.testid = 'discord-end';
    root.setAttribute('role', 'status');
    endRoot = root;
    return view(root, () => {
      const who = name();
      const parts: HTMLElement[] = [];
      if (who) {
        const got = end && end.key === key ? rewardsLine(summarise(end.grants), false) : null;
        const p = el('p', 'sw-disc-end__text', got ?? SW_COPY.linkedAs(who));
        if (got) p.dataset.reward = '';
        parts.push(p);
      } else {
        const w = rewardsLine(summarise(waiting), true);
        const p = el('p', 'sw-disc-end__text', w ?? SW_COPY.endPitch);
        if (w) p.dataset.reward = '';
        const b = button('sw-disc-end__link', SW_COPY.link, () => link());
        b.dataset.testid = 'discord-end-link';
        parts.push(p, b);
      }
      root.replaceChildren(...parts);
    });
  }

  function setCalm(screen: CalmScreen | false): void {
    if (!enabled) return;
    const was = calm;
    calm = screen;
    if (settle) {
      clearTimeout(settle);
      settle = null;
    }
    if (!screen) {
      // Leaving the calm screen: its toasts go with it, never over a battle's HUD.
      for (const t of live.splice(0)) {
        try {
          t.dismiss();
        } catch {
          // already gone
        }
      }
      place();
      return;
    }
    if (was) {
      place();
      flushQueue();
      return;
    }
    // A screen that just turned calm settles first (its own entrance), then speaks.
    if (settleMs <= 0) {
      place();
      flushQueue();
      return;
    }
    settle = setTimeout(() => {
      settle = null;
      flushQueue();
    }, settleMs);
  }

  return {
    enabled,
    boot,
    link,
    openPanel,
    titleEntry,
    endCard,
    setCalm,
    dispose() {
      offGrants?.();
      offGrants = null;
      if (settle) clearTimeout(settle);
      settle = null;
      views.clear();
    },
  };
}

// ---------------------------------------------------------------------------------------------
// The game's one Discord UI (the hook the title and the run-end card read)

let current: DiscordUi | null = null;
const watchers = new Set<(ui: DiscordUi | null) => void>();

/** The game's Discord UI, or null (no hub, or switched off: draw nothing). */
export function discordUi(): DiscordUi | null {
  return current;
}

/** Called whenever the Discord UI is installed or removed. Returns the unsubscribe. */
export function watchDiscordUi(fn: (ui: DiscordUi | null) => void): () => void {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

/** Make `ui` the game's Discord UI (null removes it). A disabled UI counts as none. */
export function provideDiscordUi(ui: DiscordUi | null): void {
  const next = ui?.enabled ? ui : null;
  if (current && current !== next) current.dispose();
  current = next;
  for (const fn of [...watchers]) fn(current);
}

/**
 * Build the Discord UI over `client`, make it the game's, and boot it (finish a sign-in that just
 * came back). With no client, or a disabled one (the shipped state), nothing is built and the
 * game shows no Discord at all. Never throws.
 */
export function installDiscordUi(
  client: StormwatchClient | null | undefined,
  deps: DiscordUiDeps,
): DiscordUi | null {
  try {
    if (!client?.enabled) {
      provideDiscordUi(null);
      return null;
    }
    const ui = createDiscordUi(client, deps);
    provideDiscordUi(ui);
    void ui.boot();
    return ui;
  } catch {
    provideDiscordUi(null);
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Look (palette and fonts from the shell's CSS vars, game/styles.ts; the how-to panel's shapes)

const MUTED = 'rgba(221, 210, 179, 0.72)';
const FAINT = 'rgba(221, 210, 179, 0.4)';
/** Landscape phones (the title's own breakpoint). */
const SHORT = '@media (orientation: landscape) and (max-height: 500px)';

const CSS = `
/* The title's last entry: a quiet bordered button, the name over one plain line. */
.sw-disc-slot { display: flex; flex-direction: column; align-items: stretch; }
.sw-disc-entry { display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 2px; width: 100%; min-height: 48px; padding: 5px 12px; box-sizing: border-box;
  font: inherit; color: var(--sw-bone); background: transparent; border: 2px solid ${FAINT};
  border-radius: 3px; cursor: pointer; touch-action: manipulation; pointer-events: auto; }
@media (hover: hover) { .sw-disc-entry:hover { border-color: var(--sw-bone); } }
.sw-disc-entry:active { border-color: var(--sw-bone); transform: translateY(1px); }
.sw-disc-entry:focus-visible { outline: 2px solid var(--sw-whitewash); outline-offset: 3px; }
.sw-disc-entry__name { font-family: var(--sw-font-display); font-weight: 700; font-size: clamp(16px, 2.6vmin, 22px);
  letter-spacing: 0.08em; text-transform: uppercase; line-height: 1.05; }
.sw-disc-entry__why { font-family: var(--sw-font-body); font-size: 13px; line-height: 1.2; color: ${MUTED};
  text-wrap: balance; }
.sw-disc-entry[data-waiting] .sw-disc-entry__why { color: var(--sw-whitewash); }
.sw-disc-entry[data-linked] { flex-direction: row; gap: 8px; border-color: transparent; min-height: 44px; }
.sw-disc-entry[data-linked] .sw-disc-entry__name { font-size: clamp(14px, 2.2vmin, 18px); color: ${MUTED};
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
.sw-disc-entry__tick { color: var(--sw-bone); font-size: 15px; line-height: 1; }
${SHORT} {
  .sw-disc-entry { flex-direction: row; gap: 10px; min-height: 44px; padding: 2px 12px; }
  .sw-disc-entry__why { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
}

/* Confirm and Discord panels: the how-to panel's shapes (ui/howto.ts). */
.sw-disc { font-family: var(--sw-font-body); color: var(--sw-bone); display: flex; flex-direction: column;
  gap: 10px; width: min(86vw, 400px); text-align: left; }
.sw-disc__title { margin: 0; font-family: var(--sw-font-display); font-weight: 900; font-size: 26px;
  line-height: 1; text-transform: uppercase; letter-spacing: 0.02em; color: var(--sw-whitewash); }
.sw-disc__name { margin: 0; font-size: 17px; font-weight: 600; color: var(--sw-whitewash);
  overflow-wrap: anywhere; }
.sw-disc__text { margin: 0; font-size: 15px; line-height: 1.35; }
.sw-disc__muted { color: ${MUTED}; }
.sw-disc__row { display: flex; gap: 8px; margin-top: 4px; }
.sw-disc__btn { flex: 1 1 0; min-height: 46px; min-width: 44px; padding: 4px 12px; border-radius: 4px;
  font: inherit; font-size: 16px; cursor: pointer; touch-action: manipulation;
  color: var(--sw-bone); background: var(--sw-slate); border: 1px solid var(--sw-moss); }
.sw-disc__btn--main { color: var(--sw-outline); background: var(--sw-bone); border-color: var(--sw-bone);
  font-weight: 600; }
.sw-disc__btn--warn { border-color: var(--sw-bone); font-weight: 600; }
.sw-disc__btn:disabled { opacity: 0.55; cursor: default; }
.sw-disc__btn:focus-visible { outline: 2px solid var(--sw-whitewash); outline-offset: 2px; }
${SHORT} { .sw-disc { width: min(88vw, 460px); gap: 8px; } .sw-disc__title { font-size: 22px; } }

/* The run-end line: one quiet line and, signed out, a Link Discord button beside it. */
.sw-disc-end { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 auto;
  justify-content: flex-start; text-align: left; }
.sw-disc-end__text { margin: 0; min-width: 0; font-size: clamp(13px, 2.6vmin, 16px); line-height: 1.25;
  color: ${MUTED}; text-wrap: balance; display: -webkit-box; -webkit-box-orient: vertical;
  -webkit-line-clamp: 2; overflow: hidden; }
.sw-disc-end__text[data-reward] { color: var(--sw-bone); }
.sw-disc-end__link { flex: none; min-height: 44px; min-width: 44px; padding: 0 14px;
  font-family: var(--sw-font-display); font-weight: 700; font-size: clamp(14px, 2.6vmin, 17px);
  letter-spacing: 0.08em; text-transform: uppercase; color: var(--sw-bone); background: transparent;
  border: 2px solid ${FAINT}; border-radius: 3px; cursor: pointer; touch-action: manipulation;
  white-space: nowrap; }
@media (orientation: portrait) { .sw-run__foot > .sw-disc-end { flex-basis: 100%; } }
/* A short landscape phone's crowded foot leaves the line ~110 px: three lines, not a cut (667x375). */
${SHORT} { .sw-disc-end__text { -webkit-line-clamp: 3; } }
.sw-disc-end__link:active { border-color: var(--sw-bone); }
.sw-disc-end__link:focus-visible { outline: 2px solid var(--sw-whitewash); outline-offset: 2px; }

/* Toasts on a calm screen: compact, one line where it fits, clear of the title's name. The
   selectors outweigh the overlay's own css-units toast rules (engine ui/styles). */
.tc-overlay .tc-layer[data-layer] .tc-toasts[data-sw-calm] { top: max(6px, var(--sw-safe-top, 0px));
  max-width: min(680px, calc(100% - 16px)); }
.tc-overlay .tc-layer[data-layer] .tc-toasts .tc-toast:has(.sw-disc-toast) { padding: 8px 14px;
  font-family: var(--sw-font-body); font-size: 14px; line-height: 1.3; color: var(--sw-bone);
  background: var(--sw-deep-sea); max-width: 680px; }
/* Desktop: the toasts layer counts in frame pixels (1920 wide), so the words are set larger. */
.tc-overlay[data-units='frame'] .tc-layer[data-layer] .tc-toasts .tc-toast:has(.sw-disc-toast) {
  padding: 12px 22px; font-size: 22px; max-width: 1000px; }
.tc-overlay[data-units='frame'] .tc-layer[data-layer] .tc-toasts[data-sw-calm] { max-width: 1040px; }
${SHORT} {
  .tc-overlay .tc-layer[data-layer] .tc-toasts[data-sw-calm] { top: max(4px, var(--sw-safe-top, 0px)); }
  .tc-overlay .tc-layer[data-layer] .tc-toasts .tc-toast:has(.sw-disc-toast) { padding: 6px 12px;
    font-size: 13px; }
}
`;

const STYLE_ID = 'sw-disc-style';

/** The Discord UI's sheet, once per document. */
export function ensureDiscordStyles(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.append(style);
}

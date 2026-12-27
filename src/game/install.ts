/**
 * The "Add to home screen" hint (pwa20): a small chip on the title, once the player has won a
 * battle, on a phone, while the game is not installed. Never a nag: once dismissed (✕, or any
 * answer to the browser's own install prompt, or an install) it never shows again.
 *
 *   watchInstall()          main.ts calls it at boot: keeps the browser's `beforeinstallprompt`
 *                           (Chrome and Edge on Android) for later, and notes `appinstalled`.
 *   noteBattleWon()         main.ts calls it when a battle is won (not dev runs).
 *   mountInstallChip(host)  the title calls it: the chip if one is due (now, or when the
 *                           browser offers the prompt later), else nothing. Returns a dispose.
 *
 *   Android (the prompt):   "Add to home screen" opens the browser's install prompt.
 *   iOS Safari (no prompt): one short line: "Install: tap Share, then Add to Home Screen."
 *   Desktop, installed:     nothing.
 *
 * Kept in its own save slot (`thunderclap:squallwright:install`), apart from the run.
 */
import { createSaveStore, type SaveStore, type StorageLike } from '@thunderclap-engine/engine/save';
import { t } from '../content/copy';
import { HUD } from './hud-tokens';
import { PALETTE as P } from './palette';

export interface InstallRecord {
  version: 1;
  /** A battle has been won on this device. */
  won: boolean;
  /** The hint was answered (dismissed, declined, accepted, installed): never again. */
  dismissed: boolean;
}

const isRecord = (v: unknown): v is InstallRecord =>
  typeof v === 'object' &&
  v !== null &&
  (v as { version?: unknown }).version === 1 &&
  typeof (v as { won?: unknown }).won === 'boolean' &&
  typeof (v as { dismissed?: unknown }).dismissed === 'boolean';

export type InstallStore = SaveStore<InstallRecord>;

export function installStoreOptions(
  opts: { storage?: StorageLike | null; debounceMs?: number; autoFlush?: boolean } = {},
) {
  return {
    game: 'squallwright',
    slot: 'install',
    version: 1,
    defaults: (): InstallRecord => ({ version: 1, won: false, dismissed: false }),
    schema: isRecord,
    ...opts,
  };
}

let shared: InstallStore | null | undefined;
/** The page's install store, opened once; null where storage is unavailable. */
export function openInstallStore(): InstallStore | null {
  if (shared !== undefined) return shared;
  try {
    shared = createSaveStore<InstallRecord>(installStoreOptions());
  } catch {
    shared = null;
  }
  return shared;
}

function read(store: InstallStore | null): InstallRecord {
  try {
    if (store) return store.get();
  } catch {
    // Unreadable storage: as a first visit.
  }
  return { version: 1, won: false, dismissed: false };
}

function write(store: InstallStore | null, patch: Partial<InstallRecord>): void {
  if (!store) return;
  try {
    store.set({ ...read(store), ...patch, version: 1 });
    store.flush();
  } catch {
    // Storage can fail in any way; the worst case is the hint once more.
  }
}

/** A battle was won: the hint may show from the next title on. */
export function noteBattleWon(store: InstallStore | null = openInstallStore()): void {
  if (!read(store).won) write(store, { won: true });
}

/** The hint is answered for good. */
export function dismissInstall(store: InstallStore | null = openInstallStore()): void {
  write(store, { dismissed: true });
}

// ---- the browser's prompt ----------------------------------------------------------------------

/** Chrome's `beforeinstallprompt` event (not in the DOM typings). */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
let watching = false;

/** Keep the browser's install prompt for the chip, and note an install. Idempotent. */
export function watchInstall(win: Pick<Window, 'addEventListener'> = window): void {
  if (watching) return;
  watching = true;
  win.addEventListener('beforeinstallprompt', (e) => {
    // The chip offers it, when it is due; the browser's own mini-bar would come too early.
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    for (const fn of listeners) fn();
  });
  win.addEventListener('appinstalled', () => {
    deferred = null;
    dismissInstall();
    for (const fn of listeners) fn();
  });
}

// ---- when to show it ---------------------------------------------------------------------------

/** What the chip offers: the browser's prompt, iOS's Share-menu steps, or nothing. */
export type InstallHint = 'prompt' | 'ios' | null;

export interface InstallEnv {
  /** Running as an installed app already. */
  standalone: boolean;
  /** A touch-first device (`pointer: coarse`). */
  coarse: boolean;
  /** iPhone, iPad or iPod (an iPad says "Macintosh" but has touch points). */
  ios: boolean;
  /** The browser has offered its install prompt. */
  prompt: boolean;
}

export function browserInstallEnv(): InstallEnv {
  const mq = (q: string): boolean => {
    try {
      return globalThis.matchMedia?.(q).matches ?? false;
    } catch {
      return false;
    }
  };
  const nav = globalThis.navigator as (Navigator & { standalone?: boolean }) | undefined;
  const ua = nav?.userAgent ?? '';
  const ios =
    /\b(?:iPhone|iPad|iPod)\b/.test(ua) ||
    (/\bMacintosh\b/.test(ua) && (nav?.maxTouchPoints ?? 0) > 1);
  return {
    standalone:
      mq('(display-mode: standalone)') || mq('(display-mode: fullscreen)') || !!nav?.standalone,
    coarse: mq('(pointer: coarse)'),
    ios,
    prompt: deferred !== null,
  };
}

/** Which hint is due, if any. */
export function installHint(rec: InstallRecord, env: InstallEnv): InstallHint {
  if (!rec.won || rec.dismissed || env.standalone || !env.coarse) return null;
  if (env.prompt) return 'prompt';
  return env.ios ? 'ios' : null;
}

// ---- the chip ----------------------------------------------------------------------------------

const STYLE_ID = 'sw-install-style';
const CSS = `
.sw-install { position: absolute; z-index: 2; top: max(clamp(4px, 1vmin, 10px), var(--sw-safe-top, 0px));
  left: max(clamp(6px, 1.4vmin, 14px), var(--sw-safe-left, 0px));
  max-width: min(330px, calc(100% - 24px)); display: flex; align-items: center; gap: 2px;
  padding: 0 2px 0 4px; border-radius: 24px; background: var(--sc-glass-solid, ${P.slate});
  border: 2px solid var(--sc-line, ${P.outline}); box-shadow: var(--sc-glass-shadow, 0 3px 0 ${HUD.line});
  color: ${P.bone}; font: 600 14px/1.25 var(--sw-font-body, sans-serif); pointer-events: auto;
  animation: sw-install-in 320ms ease-out; }
/* "Update ready · Restart" (top right) matters more and would collide: the chip waits a visit. */
:has(> [data-testid='update-ready']) > .sw-install { display: none; }
.sw-install button { min-height: 44px; min-width: 44px; background: none; border: 0; color: inherit;
  font: inherit; cursor: pointer; touch-action: manipulation; }
.sw-install button:focus-visible { outline: 2px solid ${P.whitewash}; outline-offset: -2px; border-radius: 20px; }
.sw-install__add { display: flex; align-items: center; gap: 8px; padding: 0 6px 0 10px; font-weight: 700;
  color: ${P.whitewash}; }
.sw-install__text { margin: 0; padding: 6px 4px 6px 12px; }
.sw-install__text b { color: ${P.whitewash}; white-space: nowrap; }
.sw-install__icon { width: 18px; height: 18px; flex: none; vertical-align: -3px; }
.sw-install__x { font-size: 18px; color: rgba(221, 210, 179, 0.8); }
@keyframes sw-install-in { from { opacity: 0; transform: translateY(-6px); } }
@media (prefers-reduced-motion: reduce) { .sw-install { animation: none; } }
`;

/** A small "add" glyph: a phone with a plus (the prompt), or iOS's Share box (the steps). */
function glyph(doc: Document, kind: 'add' | 'share'): SVGSVGElement {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('class', 'sw-install__icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute(
    'd',
    kind === 'add'
      ? 'M6 2h8a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 14 18H6a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 6 2zM10 7v6M7 10h6'
      : 'M10 2v10M6.5 5.5 10 2l3.5 3.5M7 8H5v10h10V8h-2',
  );
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.8');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

export interface InstallChipOptions {
  store?: InstallStore | null;
  env?: () => InstallEnv;
}

/**
 * Put the chip on `host` when it is due, now or once the browser offers its prompt. Returns a
 * dispose (the title calls it on exit).
 */
export function mountInstallChip(host: HTMLElement, opts: InstallChipOptions = {}): () => void {
  const doc = host.ownerDocument;
  const store = opts.store === undefined ? openInstallStore() : opts.store;
  const env = opts.env ?? browserInstallEnv;
  let chip: HTMLElement | null = null;

  const close = () => {
    chip?.remove();
    chip = null;
  };
  const answer = () => {
    dismissInstall(store);
    close();
  };

  const render = () => {
    const hint = installHint(read(store), env());
    if (!hint) return close();
    if (chip?.dataset.hint === hint) return;
    close();
    if (!doc.getElementById(STYLE_ID)) {
      const style = doc.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      doc.head.append(style);
    }
    const el = doc.createElement('div');
    el.className = 'sw-install';
    el.dataset.testid = 'install-hint';
    el.dataset.hint = hint;
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', t('install.region'));
    if (hint === 'prompt') {
      const add = doc.createElement('button');
      add.type = 'button';
      add.className = 'sw-install__add';
      add.dataset.testid = 'install-add';
      add.append(glyph(doc, 'add'), t('install.add'));
      add.addEventListener('click', () => {
        const e = deferred;
        deferred = null;
        // Any answer to the browser's prompt is the player's answer: never ask again.
        answer();
        if (!e) return;
        void e
          .prompt()
          .then(() => e.userChoice)
          .catch(() => undefined);
      });
      el.append(add);
    } else {
      const p = doc.createElement('p');
      p.className = 'sw-install__text';
      p.append(t('install.ios.lead'));
      const share = doc.createElement('b');
      share.append(t('install.ios.share'), glyph(doc, 'share'));
      p.append(share, t('install.ios.then'));
      const b = doc.createElement('b');
      b.textContent = t('install.ios.add');
      p.append(b, t('install.ios.end'));
      el.append(p);
    }
    const x = doc.createElement('button');
    x.type = 'button';
    x.className = 'sw-install__x';
    x.dataset.testid = 'install-dismiss';
    x.setAttribute('aria-label', t('install.dismiss'));
    x.textContent = '✕';
    x.addEventListener('click', answer);
    el.append(x);
    host.append(el);
    chip = el;
  };

  listeners.add(render);
  render();
  return () => {
    listeners.delete(render);
    close();
  };
}

/** Tests only: forget the module's state. */
export function resetInstallForTests(): void {
  deferred = null;
  listeners.clear();
  watching = false;
  shared = undefined;
}

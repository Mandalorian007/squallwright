/**
 * The phone shell for other lanes (D-012, D-014): the viewport's safe-area insets and
 * orientation, one resize hook, the page lifecycle (background and foreground), a save flush
 * on background, and whether a run is saved for the title's Continue.
 *
 * The page itself is set up by index.html and game/styles.ts: no page zoom, scroll, overscroll,
 * text selection or long-press callout, a `100dvh` root, and the insets as CSS vars
 * (`--sw-safe-top`, `--sw-safe-right`, `--sw-safe-bottom`, `--sw-safe-left`). The engine already
 * blocks pinch and double-tap zoom, caps the backbuffer at 2 device px per CSS px
 * (game/engine.ts), and stops frames and flushes `ctx.save` when the page hides.
 *
 * Everything here reads the page through the engine's web host facets (`createWebSafeArea`,
 * `createWebLifecycle`), lazily, so importing this module touches nothing. Every hook returns
 * its unsubscribe.
 *
 *   onResize(fn)          after a resize, rotation or address-bar move, once per frame at most
 *   viewport()            { width, height, orientation, insets } now (CSS px; reused object)
 *   onBackground(fn)      the page is hidden or paged out: pause, autosave, duck audio
 *   onForeground(fn)      it is back
 *   keepSaved(store)      flush a save store (anything with `flush()`) on every background
 *   savedRun()            the title's Continue: is a run saved, and its label if it wrote one
 *   guardPage()           the page guards CSS cannot do (index.html runs it before the game boots)
 */
import type { HostInsets, HostLifecycle, HostSafeArea } from '@thunderclap-engine/engine/host';
import {
  createWebLifecycle,
  createWebSafeArea,
  defaultHost,
} from '@thunderclap-engine/engine/host';
import { listSlots, type StorageLike, saveKey } from '@thunderclap-engine/engine/save';
import { t } from '../content/copy';

export type Insets = HostInsets;
export type Orientation = 'landscape' | 'portrait';

export interface Viewport {
  /** The visible viewport, CSS px (the visual viewport where the browser has one). */
  width: number;
  height: number;
  orientation: Orientation;
  /** What a notch, a home indicator or rounded corners cover, CSS px. */
  insets: Insets;
}

/** The run's save slot (C8, docs/architecture.md section 7). */
export const RUN_SAVE = { game: 'squallwright', slot: 'run' } as const;

/** Wider than tall is landscape; a square counts as landscape (the board's preferred shape). */
export function orientationOf(width: number, height: number): Orientation {
  return width >= height ? 'landscape' : 'portrait';
}

// ---------------------------------------------------------------------------------------------
// The page, read lazily (nothing runs at import, so Node tests and the rules never pay for it).

let safeArea: HostSafeArea | null = null;
let lifecycle: HostLifecycle | null = null;

function area(): HostSafeArea {
  safeArea ??= createWebSafeArea(window);
  return safeArea;
}

function life(): HostLifecycle {
  lifecycle ??= createWebLifecycle(window);
  return lifecycle;
}

const view: Viewport = {
  width: 0,
  height: 0,
  orientation: 'landscape',
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};

/** The safe-area insets now, CSS px. The object is reused: copy it to keep it. */
export function safeInsets(): Readonly<Insets> {
  return area().insets();
}

/** The viewport now. The object is reused: copy it to keep it. */
export function viewport(): Readonly<Viewport> {
  const vv = window.visualViewport;
  view.width = Math.round(vv?.width ?? window.innerWidth);
  view.height = Math.round(vv?.height ?? window.innerHeight);
  view.orientation = orientationOf(view.width, view.height);
  Object.assign(view.insets, area().insets());
  return view;
}

/** The current orientation. */
export function orientation(): Orientation {
  return viewport().orientation;
}

// ---------------------------------------------------------------------------------------------
// Resize: one listener set for every subscriber, coalesced to one call per frame.

const resizeFns = new Set<(v: Readonly<Viewport>) => void>();
let resizeQueued = 0;
let detachResize: (() => void) | null = null;

function flushResize(): void {
  resizeQueued = 0;
  const v = viewport();
  for (const fn of [...resizeFns]) fn(v);
}

function queueResize(): void {
  if (resizeQueued) return;
  resizeQueued = window.requestAnimationFrame(flushResize);
}

function attachResize(): void {
  // The safe-area facet re-reads its insets on window resize and rotation; subscribing keeps
  // it listening. visualViewport covers the address bar showing and hiding.
  const offArea = area().watch(queueResize);
  window.addEventListener('resize', queueResize);
  window.addEventListener('orientationchange', queueResize);
  window.visualViewport?.addEventListener('resize', queueResize);
  detachResize = () => {
    offArea();
    window.removeEventListener('resize', queueResize);
    window.removeEventListener('orientationchange', queueResize);
    window.visualViewport?.removeEventListener('resize', queueResize);
    if (resizeQueued) window.cancelAnimationFrame(resizeQueued);
    resizeQueued = 0;
  };
}

/**
 * Calls `fn(viewport)` after the viewport changes size, rotates, or its safe area moves, at
 * most once per animation frame. Not called on subscribe: read `viewport()` for the start.
 */
export function onResize(fn: (v: Readonly<Viewport>) => void): () => void {
  resizeFns.add(fn);
  if (!detachResize) attachResize();
  return () => {
    resizeFns.delete(fn);
    if (resizeFns.size === 0 && detachResize) {
      detachResize();
      detachResize = null;
    }
  };
}

// ---------------------------------------------------------------------------------------------
// Lifecycle: background (hidden, pagehide, freeze) and foreground (visible, pageshow, resume).

/** True while the page is hidden or paged out. */
export function inBackground(): boolean {
  return life().state === 'background';
}

/**
 * Calls `fn` once each time the page goes to the background: the tab is hidden, the app is
 * switched away, the phone locks, or the page is paged out (`pagehide`, `freeze`). Pause the
 * battle and duck audio here. It runs synchronously in the page event, so a save written here
 * reaches storage before the page can be killed.
 */
export function onBackground(fn: () => void): () => void {
  return life().watch((s) => {
    if (s === 'background') fn();
  });
}

/** Calls `fn` once each time the page comes back from the background. */
export function onForeground(fn: () => void): () => void {
  return life().watch((s) => {
    if (s === 'active') fn();
  });
}

/** Anything that can write itself now: the engine's `SaveStore`, a slot, the controller. */
export interface Flushable {
  flush(): unknown;
}

/**
 * Flushes `store` every time the page goes to the background. The engine already does this for
 * `ctx.save`; the run's own store (C8, the controller's) is registered here. A flush that
 * throws is reported and never stops the others.
 */
export function keepSaved(store: Flushable): () => void {
  return onBackground(() => {
    try {
      store.flush();
    } catch (err) {
      console.warn('save flush on background failed', err);
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Continue (D-014): the title asks whether a run is saved, without loading it.

export interface SavedRun {
  /** The sidecar's label when the saving store writes one (`SaveStoreOptions.meta`), e.g. "Reedwater, battle 2 of 3". */
  label: string | null;
  /** When it was saved (ms since the epoch), or 0 if the sidecar does not say. */
  savedAt: number;
}

/** What `savedRun` reads from the run's store: the controller's `RunSave` fits. */
export interface RunReader {
  get(): { state: unknown } | null | undefined;
  readonly savedAt?: number;
}

/**
 * The saved run for the title's Continue button, or null when there is none.
 *
 * Pass the run's store (the controller's `RunSave`, from `createRunSave()`): an emptied slot
 * (`discard` writes `{ state: null }`) is then no run. Without it, only the slot's presence is
 * known, so a finished run would still offer Continue. The label comes from the store's sidecar
 * (`<key>:meta`) when it writes one (`SaveStoreOptions.meta`). Cheap: call it on every title
 * enter. `storage` defaults to the engine host's.
 */
export function savedRun(
  run: RunReader | null = null,
  storage: StorageLike | null = defaultHost().storage.open(),
): SavedRun | null {
  if (!storage) return null;
  if (!listSlots(RUN_SAVE.game, storage).includes(RUN_SAVE.slot)) return null;
  if (run) {
    try {
      const data = run.get();
      if (!data || data.state === null || data.state === undefined) return null;
    } catch {
      return null;
    }
  }
  const out: SavedRun = { label: null, savedAt: run?.savedAt ?? 0 };
  try {
    const raw = storage.getItem(`${saveKey(RUN_SAVE.game, RUN_SAVE.slot)}:meta`);
    const meta: unknown = raw ? JSON.parse(raw) : null;
    if (meta && typeof meta === 'object') {
      const m = meta as { label?: unknown; t?: unknown };
      if (typeof m.label === 'string' && m.label.trim()) out.label = m.label.trim();
      if (!out.savedAt && typeof m.t === 'number' && Number.isFinite(m.t)) out.savedAt = m.t;
    }
  } catch {
    // A sidecar that does not parse still means a run is saved: Continue without a label.
  }
  return out;
}

/** The title's Continue line (D-014): "Continue · Reedwater, battle 2 of 3", or "Continue". */
export function continueLabel(run: SavedRun): string {
  return run.label ? t('title.continueAt', { label: run.label }) : t('words.go.continue');
}

// ---------------------------------------------------------------------------------------------
// Page guards: what CSS cannot stop. index.html calls this once, before the game boots.

/** True for an element the player may type in (selection and the menu stay theirs there). */
function editable(target: EventTarget | null): boolean {
  const el = target as Element | null;
  if (!el || typeof el.closest !== 'function') return false;
  return el.closest('input, textarea, select, [contenteditable="true"]') !== null;
}

let unguard: (() => void) | null = null;

/**
 * Stops the browser acting on the page (D-012), on top of the CSS in index.html and the engine's
 * zoom block (pinch, double-tap, ctrl+wheel):
 *   - the long-press and right-click menu (Android shows it on a long press, which is "hold to
 *     see through"), and text selection and drags starting outside a text field;
 *   - a two-finger move on the page (iOS Safari ignores `user-scalable=no`): the game reads
 *     its own pinch from pointer events, which this does not touch.
 * Idempotent; returns the undo.
 */
export function guardPage(doc: Document = document): () => void {
  if (unguard) return unguard;
  const block = (e: Event) => {
    if (!editable(e.target)) e.preventDefault();
  };
  const multiTouch = (e: TouchEvent) => {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  };
  doc.addEventListener('contextmenu', block);
  doc.addEventListener('selectstart', block);
  doc.addEventListener('dragstart', block);
  doc.addEventListener('touchmove', multiTouch, { passive: false });
  const off = () => {
    doc.removeEventListener('contextmenu', block);
    doc.removeEventListener('selectstart', block);
    doc.removeEventListener('dragstart', block);
    doc.removeEventListener('touchmove', multiTouch);
    unguard = null;
  };
  unguard = off;
  return off;
}

/** Test seam: forget the cached page facets and drop every resize listener. */
export function resetMobileForTests(): void {
  detachResize?.();
  detachResize = null;
  resizeFns.clear();
  safeArea = null;
  lifecycle = null;
  unguard?.();
}

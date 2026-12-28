/**
 * Device loss mid-game (the fallback lane). The engine has already halted the loop and shown
 * its reload screen when this runs. What the game adds:
 *
 *   1. The run's save is flushed first, whatever happens next (it is written as it changes, so
 *      this is belt and braces).
 *   2. One rebuild: if no rebuild was tried in the last few minutes, the "Relighting the lamps"
 *      screen shows and the page reloads (at once if visible, else when the player comes back).
 *      A reload rebuilds every GPU resource from scratch; the title then offers Continue.
 *   3. Lost again within that window: the "The lights went out" screen, with Reload, stays.
 *
 * When the last rebuild was is kept in the engine save store (slot `boot`), never in
 * sessionStorage (CLAUDE.md non-negotiable 7); no storage at all means no rebuild, never a loop.
 */
import { createSaveStore, type StorageLike } from '@thunderclap-engine/engine/save';
import { showLost, showRelighting } from './screens';

/**
 * gap33c: the console marker every device loss logs (a warning, so it never fails a guarded e2e
 * test on its own). A reload in the middle of a test can then be told apart from the dev
 * server's own reloads: the dev server forwards page warnings to its terminal (the gate log
 * shows `[console.warn] [device-lost] …`), and tests/e2e/fixtures.ts reports it per test.
 */
export const DEVICE_LOST_MARKER = '[device-lost]';

/** A second loss this soon after a rebuild shows the screen instead. */
export const REBUILD_WINDOW_MS = 5 * 60 * 1000;

interface BootRecord {
  /** When the last rebuild reload was started (ms since the epoch), 0 for never. */
  relitAt: number;
}

const isRecord = (v: unknown): v is BootRecord =>
  typeof v === 'object' && v !== null && typeof (v as BootRecord).relitAt === 'number';

/** Where the last rebuild's time is kept. */
export interface RebuildMemory {
  /** The last rebuild's time, or null when it can't be read (then no rebuild is tried). */
  last(): number | null;
  /** Remember a rebuild at `at`. False if it could not be stored. */
  mark(at: number): boolean;
}

/** The `boot` slot of the engine save store (`thunderclap:squallwright:boot`). */
export function saveMemory(storage?: StorageLike | null): RebuildMemory {
  let store: ReturnType<typeof createSaveStore<BootRecord>> | null = null;
  try {
    store = createSaveStore<BootRecord>({
      game: 'squallwright',
      slot: 'boot',
      version: 1,
      defaults: () => ({ relitAt: 0 }),
      schema: isRecord,
      debounceMs: 0,
      ...(storage !== undefined ? { storage, autoFlush: false } : {}),
    });
  } catch {
    store = null;
  }
  return {
    last() {
      if (!store) return null;
      try {
        return store.get().relitAt;
      } catch {
        return null;
      }
    },
    mark(at) {
      if (!store) return false;
      try {
        store.set({ relitAt: at });
        store.flush();
        return store.get().relitAt === at;
      } catch {
        return false;
      }
    },
  };
}

/** Rebuild (reload) or show the screen? Pure: the decision the handler acts on. */
export function shouldRebuild(last: number | null, now: number): boolean {
  if (last === null) return false;
  return last === 0 || now - last < 0 || now - last >= REBUILD_WINDOW_MS;
}

/** The parts of the document the handler reads (tests pass a fake). */
export interface VisibilityDoc {
  readonly visibilityState: string;
  addEventListener(type: 'visibilitychange', fn: () => void): void;
  removeEventListener(type: 'visibilitychange', fn: () => void): void;
}

export interface DeviceLossOptions {
  root: HTMLElement;
  /** Flush the run's save (and anything else worth keeping). Errors are caught. */
  flush: () => void;
  memory?: RebuildMemory;
  reload?: () => void;
  now?: () => number;
  doc?: VisibilityDoc;
}

/** What to call on a loss (the engine's `ctx.onDeviceLost` listener). */
export function deviceLossHandler(opts: DeviceLossOptions): (info: { message?: string }) => void {
  const memory = opts.memory ?? saveMemory();
  const reload = opts.reload ?? (() => location.reload());
  const now = opts.now ?? (() => Date.now());
  const doc: VisibilityDoc = opts.doc ?? document;
  let handled = false;
  return (info) => {
    if (handled) return;
    handled = true;
    try {
      opts.flush();
    } catch (err) {
      console.warn('save flush on device loss failed', err);
    }
    const t = now();
    const why = info.message || 'no message';
    if (shouldRebuild(memory.last(), t) && memory.mark(t)) {
      showRelighting(opts.root);
      const visible = doc.visibilityState === 'visible';
      console.warn(
        `${DEVICE_LOST_MARKER} rebuilding by a page reload${visible ? '' : ' when shown'} (${why})`,
      );
      if (visible) {
        reload();
        return;
      }
      // Backgrounded (a phone often drops the GPU here): rebuild when the player comes back.
      const back = () => {
        if (doc.visibilityState !== 'visible') return;
        doc.removeEventListener('visibilitychange', back);
        reload();
      };
      doc.addEventListener('visibilitychange', back);
      return;
    }
    console.warn(`${DEVICE_LOST_MARKER} lost again: the lights-out screen stays (${why})`);
    showLost(opts.root, { detail: info.message || undefined, reload });
  };
}

/**
 * Wire device loss on a booted game. Returns the handler too, so a dev-only probe can drive it
 * (a real loss cannot be made on demand in a browser: `device.destroy()` is ignored as deliberate).
 */
export function watchDeviceLoss(
  ctx: { onDeviceLost(fn: (info: GPUDeviceLostInfo) => void): () => void },
  opts: DeviceLossOptions,
): (info: { message?: string }) => void {
  const handler = deviceLossHandler(opts);
  ctx.onDeviceLost(handler);
  return handler;
}

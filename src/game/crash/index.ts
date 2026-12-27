/**
 * The game's error boundary (crash20). One guard per page, built in main.ts before `createGame`:
 *
 *   const crash = createCrashGuard({ root, flush });
 *   createGame(engineOptions(root, { crash: { isFatal: crash.isFatal } }));
 *   crash.setTitle(toTitle);            // once the title can open
 *   crash.watchChunks(window);          // Vite's `vite:preloadError`
 *
 * Who decides what. The engine's crash guard (`createGame({ crash })`) owns the window `error` and
 * `unhandledrejection` listeners and the first filter: only an error whose stack starts in the
 * page's own scripts counts (`info.byDefault`); ResizeObserver loop notices, browser extensions
 * and injected scripts, other origins' "Script error.", network failures and AbortError /
 * NotAllowedError are never fatal. This guard's `isFatal` then:
 *
 *   - a module or chunk that failed to load (a stale deploy, ./chunk.ts): "New version
 *     available", Tap to reload, whatever the engine thought;
 *   - a Stormwatch failure (stormwatch/fatal.ts): ignored, the hub degrades quietly (D-028);
 *   - anything else the engine counts as the game's own: the game's crash screen, "Something
 *     went wrong", with Reload and Back to title;
 *   - the rest: ignored (the engine logs it as `[crash] ignored …`).
 *
 * It always answers false, so the engine's own card never shows after boot; a throw while the
 * game boots still gets the engine's card (Reload only), since there is no title to go back to.
 *
 * The run's save is written synchronously after every action (scenes/battle-deps.ts openSave,
 * `debounceMs: 0`), so it already holds the last whole action when a scene throws. `flush` is
 * called first anyway; the screen says "Your run is saved" only when it says so.
 *
 * One screen at a time. Back to title clears it and opens the title; a second crash within
 * `LOOP_MS` of that offers Reload only, so a title that itself throws can't loop.
 */
import type { CrashCheck } from '@thunderclap-engine/engine';
import { isStormwatchFailure } from '../../stormwatch/fatal';
import { clearScreens, showScreen } from '../boot/screens';
import { isChunkLoadError } from './chunk';
import { BACK_TO_TITLE, crashCopy, RELOAD, TAP_TO_RELOAD, UPDATE_COPY } from './copy';

export { isChunkLoadError } from './chunk';

/** A crash this soon after Back to title offers Reload only. */
export const LOOP_MS = 10_000;

export type CrashVerdict = 'crash' | 'update' | 'ignore';

/** What to do with an error the engine's guard caught. `byDefault`: the engine's own choice. */
export function classify(reason: unknown, byDefault: boolean): CrashVerdict {
  if (isChunkLoadError(reason)) return 'update';
  if (isStormwatchFailure(reason)) return 'ignore';
  return byDefault ? 'crash' : 'ignore';
}

/** The error's message, short, for the screen's small print (a player's bug report). */
export function detailOf(reason: unknown): string | undefined {
  let text: string | undefined;
  if (reason instanceof Error) text = `${reason.name}: ${reason.message}`;
  else if (typeof reason === 'string') text = reason;
  if (!text) return undefined;
  return text.length > 120 ? `${text.slice(0, 117)}…` : text;
}

export interface CrashGuardOptions {
  root: HTMLElement;
  /** Write the run's save now. True when a run is saved and it reached real storage. */
  flush: () => boolean;
  reload?: () => void;
  now?: () => number;
}

export interface CrashGuard {
  /** For `createGame({ crash: { isFatal } })`. Shows the game's screen when due; always false. */
  isFatal(reason: unknown, info: CrashCheck): boolean;
  /** Show the crash screen for `err` (a caught error the game can't go on from). */
  report(err: unknown): void;
  /** Show "New version available". */
  showUpdate(): void;
  /** How Back to title opens the title. Until set, the crash screen offers Reload only. */
  setTitle(open: () => unknown): void;
  /** Listen for Vite's `vite:preloadError` (a stale chunk). Returns an unsubscribe. */
  watchChunks(win: Window): () => void;
  /** Which screen is up, if any. */
  readonly showing: 'crash' | 'update' | null;
}

export function createCrashGuard(opts: CrashGuardOptions): CrashGuard {
  const { root } = opts;
  const reload = opts.reload ?? (() => location.reload());
  const now = opts.now ?? (() => Date.now());
  let showing: CrashGuard['showing'] = null;
  let openTitle: (() => unknown) | null = null;
  let backAt = Number.NEGATIVE_INFINITY;

  const saved = (): boolean => {
    try {
      return opts.flush() === true;
    } catch {
      return false;
    }
  };

  /** Another fatal screen (no WebGPU, device lost) already says what to do. */
  const otherScreenUp = (): boolean => {
    const up = root.querySelector<HTMLElement>('.engine-msg');
    return !!up && up.dataset.fallback !== 'crash' && up.dataset.fallback !== 'update';
  };

  const report = (err: unknown): void => {
    if (showing || otherScreenUp()) {
      console.warn('[crash] a screen is already up; not shown again for:', err);
      return;
    }
    console.warn('[crash] game screen for:', err);
    showing = 'crash';
    const ok = saved();
    const looping = now() - backAt < LOOP_MS;
    const back = openTitle && !looping ? openTitle : null;
    showScreen(root, 'crash', crashCopy({ saved: ok, detail: detailOf(err) }), [
      { label: RELOAD, onClick: () => reload() },
      ...(back
        ? [
            {
              label: BACK_TO_TITLE,
              quiet: true,
              onClick: () => {
                clearScreens(root);
                showing = null;
                backAt = now();
                try {
                  const r = back();
                  if (r instanceof Promise) r.catch(report);
                } catch (e) {
                  report(e);
                }
              },
            },
          ]
        : []),
    ]);
  };

  const showUpdate = (): void => {
    if (showing === 'update') return;
    if (otherScreenUp()) return;
    console.warn('[crash] a newer build replaced this one; offering a reload');
    showing = 'update';
    saved();
    showScreen(root, 'update', UPDATE_COPY, [{ label: TAP_TO_RELOAD, onClick: () => reload() }]);
  };

  return {
    isFatal(reason, info) {
      const verdict = classify(reason, info.byDefault);
      if (verdict === 'update') showUpdate();
      else if (verdict === 'crash') report(reason);
      return false;
    },
    report,
    showUpdate,
    setTitle(open) {
      openTitle = open;
    },
    watchChunks(win) {
      const on = (ev: Event) => {
        // Vite rethrows the preload error unless the event is cancelled.
        ev.preventDefault();
        showUpdate();
      };
      win.addEventListener('vite:preloadError', on);
      return () => win.removeEventListener('vite:preloadError', on);
    },
    get showing() {
      return showing;
    },
  };
}

/**
 * Dev only (e2e): throw from the game's own code, so the error's stack starts in a script under
 * the page's origin, as a real scene's would. `kind`: an uncaught error in a frame callback, or
 * an unhandled rejection.
 */
export function exposeCrashProbe(win: Window): void {
  if (!import.meta.env.DEV) return;
  (win as unknown as { __swCrash: unknown }).__swCrash = {
    // copy-ok: dev-only e2e probe message
    throwError(message = 'crash20 forced error') {
      win.setTimeout(() => {
        throw new Error(message);
      }, 0);
    },
    // copy-ok: dev-only e2e probe message
    reject(message = 'crash20 forced rejection') {
      void Promise.reject(new Error(message));
    },
  };
}

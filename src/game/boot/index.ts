/**
 * Boot fallbacks (the fallback lane): every phone gets the game or a clear screen, never a blank
 * canvas or a stack trace. main.ts calls two hooks:
 *
 *   showUnsupported(root)          after `createGame` returned null: replaces the engine's
 *                                  unsupported screen with the game's (copy.ts), keeping the
 *                                  engine's failure reason in small print.
 *   guardDevice(ctx, root, flush)  once the game is up: device loss flushes the save, rebuilds
 *                                  once by a reload, then shows "The lights went out"
 *                                  (device-lost.ts).
 *
 * Dev only: `window.__swBoot.loseDevice(message?)` runs the loss handler as a real loss would
 * (Chromium cannot lose a device on demand). Inert in production builds.
 *
 * The "still loading" hint lives in index.html (an inline classic script), so it shows even when
 * the game's module never runs (a browser too old to parse it).
 */
import { watchDeviceLoss } from './device-lost';
import { engineDetail, showNoGpu } from './screens';

export { clampPassRects } from './clamp-rects';
export { REBUILD_WINDOW_MS, shouldRebuild } from './device-lost';
export { isChromium, quietWarmDraws } from './quiet-warm';
export { showLost, showNoGpu, showRelighting } from './screens';

/** No WebGPU: the game's screen in place of the engine's. */
export function showUnsupported(root: HTMLElement): void {
  showNoGpu(root, { detail: engineDetail(root) ?? undefined });
}

/** Device loss on a booted game: flush, rebuild once, then the screen. */
export function guardDevice(
  ctx: { onDeviceLost(fn: (info: GPUDeviceLostInfo) => void): () => void },
  root: HTMLElement,
  flush: () => void,
): void {
  const handler = watchDeviceLoss(ctx, { root, flush });
  if (import.meta.env.DEV) {
    (window as unknown as { __swBoot: unknown }).__swBoot = {
      loseDevice: (message = 'simulated') => handler({ message }),
    };
  }
}

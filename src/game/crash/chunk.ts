/**
 * A stale deploy (crash20): the page was loaded from an older build, and a script or style it
 * asks for later no longer exists on the server (GitHub Pages replaces `assets/` on every
 * deploy). That is not the game breaking: a reload fixes it, so the player sees "New version
 * available" instead of the crash card or a white screen.
 *
 * What each browser says when a module fails to load:
 *   Chromium  TypeError: Failed to fetch dynamically imported module: <url>
 *   WebKit    TypeError: Importing a module script failed.
 *   Firefox   TypeError: error loading dynamically imported module: <url>
 *   Vite      Error: Unable to preload CSS for <url>   (its `vite:preloadError` event's payload)
 */

const CHUNK_MESSAGE =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading chunk [\w-]+ failed/i;

/** Is this rejection reason or error a module or chunk that failed to load? */
export function isChunkLoadError(reason: unknown): boolean {
  if (typeof reason === 'string') return CHUNK_MESSAGE.test(reason);
  if (typeof reason !== 'object' || reason === null) return false;
  const { name, message } = reason as { name?: unknown; message?: unknown };
  if (name === 'ChunkLoadError') return true;
  return typeof message === 'string' && CHUNK_MESSAGE.test(message);
}

/**
 * The game's say on the engine crash card (`createGame({ crash: { isFatal } })`, wired in
 * main.ts). The engine already shows the card only for the page's own errors and treats network
 * failures as benign (engine 2.2.1). On top of that, Stormwatch degrades quietly (D-028): its
 * failures never show the card, even when their stack runs through the game's bundle. That is
 * the hub client's `StormwatchError`, the outbox's `EventsTransportError`, any error whose
 * message starts `stormwatch:` or `events:`, and WebKit's stackless `TypeError: Load failed`
 * (a failed fetch on iPad Safari and Brave; Last Rune's 2026-12-03 bug).
 */
import type { CrashCheck } from '@thunderclap-engine/engine';

/** Stormwatch hub and events-transport failures: background work, never the game breaking. */
export function isStormwatchFailure(reason: unknown): boolean {
  if (typeof reason !== 'object' || reason === null) return false;
  const { name, message, stack } = reason as { name?: unknown; message?: unknown; stack?: unknown };
  if (name === 'StormwatchError' || name === 'EventsTransportError') return true;
  if (typeof message !== 'string') return false;
  if (message.startsWith('stormwatch:') || message.startsWith('events:')) return true;
  // WebKit's failed fetch: a TypeError with no stack of its own.
  return name === 'TypeError' && message === 'Load failed' && !stack;
}

/** `CrashScreenOptions.isFatal`: never for Stormwatch; otherwise the engine's own choice. */
export function isFatal(reason: unknown, info: CrashCheck): boolean {
  if (isStormwatchFailure(reason)) return false;
  return info.byDefault;
}

/**
 * The first tap must not stall (audio7; harden5 measured ~320 ms in `new AudioContext()` plus
 * ~60 ms building the buses and reverb, all inside the first gesture's frame).
 *
 * Browsers let a page *create* an AudioContext without a gesture; it starts suspended and only
 * the resume needs one. So the costly part is done at boot, behind the loading shell, before the
 * loop draws its first frame: the engine's `unlock()` creates the context and builds the buses
 * synchronously; its resume then waits (Chromium) or is refused (Safari) until the engine's own
 * gesture listener, still armed, resumes it on the first tap, which is then cheap. (Done in idle
 * time instead, the same cost landed as a ~350 ms frozen frame on the title.) Chromium logs an
 * autoplay *warning* for this; that is expected.
 *
 * Mute and volume are untouched: the master bus applies them as it always has. A context the
 * engine holds back while sound is off (`lazyContext`) stays held back: `unlock()` returns early.
 */
import type { AudioEngine } from '@thunderclap-engine/engine/audio';

/** Create the audio context (suspended) ahead of the first gesture. */
export function prewarmAudio(engine: AudioEngine): void {
  if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return;
  // Already unlocked by an early tap, or unavailable: nothing to do.
  if (engine.context || engine.state === 'unavailable') return;
  void engine.unlock().catch(() => {});
}

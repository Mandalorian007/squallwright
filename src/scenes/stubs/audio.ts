/**
 * STUB (Phase A): C11 `createAudio` until the audio lane lands. Silent; it counts cues so the
 * probe can show that feedback fired. Delete once `src/audio/index.ts` is in.
 */
import type { SwCtx } from '../../game/engine';
import type { AudioLayer } from '../../game/view';

export function createStubAudio(_ctx: SwCtx): AudioLayer & { readonly cues: string[] } {
  const cues: string[] = [];
  return {
    cues,
    sync() {},
    play: () => 0,
    update() {},
    cue(name) {
      cues.push(name);
      if (cues.length > 64) cues.shift();
    },
    dispose() {},
  };
}

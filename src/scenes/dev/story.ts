/**
 * `?scene=story&id=<scene>&done=<n>`: one story scene (story13), whatever the store says, for
 * screenshots. `done` is how many regions are held after it (a boss scene's act kicker). When it
 * ends it opens again from the first line.
 *
 * Dev only: main.ts loads `scenes/dev/*` behind `import.meta.env.DEV`.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import type { SwCtx } from '../../game/engine';
import type { GameState } from '../../rules/types';
import { createStoryScene } from '../story';

export default function devStory(ctx: SwCtx): Scene<unknown, Frame, Camera> {
  const q = new URLSearchParams(location.search);
  const id = q.get('id') ?? 'prologue';
  const done = Number(q.get('done') ?? 1);
  const state = {
    version: 1,
    run: { mode: 'standard', regionsDone: Array.from({ length: done }, (_, i) => `r${i}`) },
    battle: null,
  } as unknown as GameState;
  const make = (): Scene<unknown, Frame, Camera> =>
    createStoryScene(ctx, {
      id,
      state,
      onDone: () => {
        void (async () => {
          ctx.stack.clear();
          await ctx.stack.push(make());
        })();
      },
    });
  return make();
}

/**
 * `?scene=title-art` (dev only): the title's backdrop under the real title screen, wired the way
 * the title scene will wire it (mount on enter, update, render, dispose on exit). The buttons do
 * nothing here.
 *
 * Query: `&cont=1` shows the Continue layout (three buttons); `&seed=<n>` the strike timing.
 * Probe: `window.__swTitleArt` (ready, stats).
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import type { SwCtx } from '../../game/engine';
import type { DevRoutes } from '../../game/routes';
import { createTitleScene } from '../title';
import { mountTitleBackdrop, type TitleBackdrop } from '../title-art';

export default function titleArtScene(
  ctx: SwCtx,
  routes: DevRoutes,
): Scene<unknown, Frame, Camera> {
  const q = new URLSearchParams(location.search);
  const cont = q.get('cont') === '1';
  const noop = (): void => {};
  const title = createTitleScene(ctx, {
    version: 'dev',
    onStart: noop,
    continueLabel: cont ? 'The Reedwater, battle 2 of 3' : null,
    onContinue: cont ? noop : undefined,
    onDaily: noop,
    onReplayTutorial: noop,
  });
  let art: TitleBackdrop | null = null;
  return {
    name: 'dev:title-art',
    enter(arg) {
      title.enter?.(arg);
      art = mountTitleBackdrop(ctx, { seed: routes.seed ?? 7 });
      (window as unknown as { __swTitleArt: TitleBackdrop }).__swTitleArt = art;
    },
    exit() {
      art?.dispose();
      art = null;
      title.exit?.();
    },
    update(dt) {
      art?.update(dt);
    },
    render(frame, camera, alpha) {
      title.render?.(frame, camera, alpha);
      art?.render(frame);
    },
  };
}

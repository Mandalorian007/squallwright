/**
 * The battle: a placeholder until the battle lane builds it (the board, the three wrights, the
 * storm). It clears to deep sea and says what it is. `?situation=<1-9>` and `?seed=<n>` reach it
 * as `BattleOptions`; nothing reads them yet.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import type { SwCtx } from '../game/engine';
import { linearRgb, PALETTE } from '../game/palette';

const SEA = linearRgb(PALETTE.deepSea);

export interface BattleOptions {
  seed: number | null;
  situation: number | null;
}

export function createBattleScene(
  ctx: SwCtx,
  _opts: BattleOptions = { seed: null, situation: null },
): Scene<unknown, Frame, Camera> {
  let el: HTMLElement | null = null;
  return {
    name: 'battle',
    enter() {
      const doc = ctx.ui.layers.panels.ownerDocument;
      el = doc.createElement('section');
      el.className = 'sw-screen sw-battle';
      el.dataset.testid = 'battle';
      const label = doc.createElement('p');
      label.className = 'sw-battle__label';
      label.textContent = 'Battle';
      const note = doc.createElement('p');
      note.className = 'sw-battle__note';
      note.textContent = 'The valley is quiet. The battle is not built yet.';
      el.append(label, note);
      ctx.ui.layers.panels.append(el);
    },
    exit() {
      el?.remove();
      el = null;
    },
    render(frame) {
      frame.clearColor.r = SEA.r;
      frame.clearColor.g = SEA.g;
      frame.clearColor.b = SEA.b;
    },
  };
}

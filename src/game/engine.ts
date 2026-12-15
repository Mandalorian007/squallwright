/**
 * The engine as the game boots it: `createGame`'s options and the ctx type the scenes take.
 * The look is crisp (D-002): no bloom, mist or god rays; the tone map stays (ACES) so a lamp can
 * run hot later. Lanes change a pass here, not in a scene.
 */
import type { CreateGameOptions, EngineCtx } from '@thunderclap-engine/engine';
import { neutralPostSettings } from '@thunderclap-engine/engine/post';
import { PALETTE } from './palette';
import { ensureShellStyles, THEME } from './styles';

export const GAME_TITLE = 'Stormwright';

/** The game's input actions. The battle lane adds its own. */
export type Action = 'confirm' | 'back';

/** What every scene is given. No save yet: the shell adds one when there is something to keep. */
export type SwCtx = EngineCtx<Action, null>;

export function engineOptions(
  root: HTMLElement,
  extra: Partial<CreateGameOptions<Action, null>> = {},
): CreateGameOptions<Action, null> {
  return {
    root,
    title: GAME_TITLE,
    design: { width: 1920, height: 1080 },
    // The battlefield fills the window whatever its shape (a phone in landscape included); the
    // backbuffer is capped at 2 device px per CSS px and 2560x1440 pixels.
    surface: { fit: 'fill', maxDpr: 2, maxPixels: 2560 * 1440, barColor: PALETTE.deepSea },
    post: neutralPostSettings(),
    crash: true,
    styles: (doc) => ensureShellStyles(doc),
    theme: THEME,
    input: {
      bindings: {
        confirm: [{ key: 'Enter' }, { key: 'Space' }],
        back: [{ key: 'Escape' }],
      },
    },
    ...extra,
  };
}

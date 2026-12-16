/**
 * The engine as the game boots it: `createGame`'s options and the ctx type the scenes take.
 * The look is crisp (D-002): every post pass off, the tone map too, so a palette colour drawn
 * is the colour shown (ACES would take deep sea to near black). The render lane turns on what
 * the lit diorama needs (a tone map for hot lamps, bloom for the three lights) here, not in a
 * scene.
 */
import type { CreateGameOptions, EngineCtx } from '@thunderclap-engine/engine';
import { neutralPostSettings } from '@thunderclap-engine/engine/post';
import { PALETTE } from './palette';
import { ensureShellStyles, THEME } from './styles';

export const GAME_TITLE = 'Squallwright';

/** The game's input actions. The battle lane adds its own. */
export type Action = 'confirm' | 'back';

/** What every scene is given. No save yet: the shell adds one when there is something to keep. */
export type SwCtx = EngineCtx<Action, null>;

/** Neutral post with no tone map: the shell's flat palette shows exactly. */
function shellPost() {
  const post = neutralPostSettings();
  post.grade.tonemap = 'none';
  return post;
}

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
    post: shellPost(),
    crash: true,
    styles: (doc) => ensureShellStyles(doc),
    theme: THEME,
    input: {
      bindings: {
        confirm: [{ key: 'Enter' }, { key: 'Space' }],
        back: [{ key: 'Escape' }],
      },
      // A clicked HUD button must not swallow Escape (battle Requests).
      buttonKeys: ['Escape'],
    },
    ...extra,
  };
}

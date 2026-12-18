/**
 * src/ui: the HUD and its panels (C11 `UiLayer`). The battle scene calls `createUi(ctx)` and
 * talks to it only through `UiLayer`; `HudLayer` adds optional extras (see hud.ts).
 */
import type { CreateUi } from '../game/view';
import type { HudLayer, HudOptions } from './hud';
import { createHud } from './hud';

export type {
  HudAudio,
  HudBus,
  HudCommand,
  HudExtra,
  HudLayer,
  HudOptions,
  HudPart,
  ScreenInsets,
} from './hud';
export { createHud, HUD_PARTS } from './hud';
export {
  ABILITY_NAME,
  abilityNeed,
  DEPLOY_HELP,
  refusalLine,
  unitName,
  unitShort,
  WRIGHT_NAME,
} from './words';

/** C11's factory. The optional second argument hands in the audio layer (mute and volume). */
export const createUi = ((ctx, opts?: HudOptions): HudLayer =>
  createHud(ctx, opts)) satisfies CreateUi;

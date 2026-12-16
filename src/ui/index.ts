/**
 * src/ui: the HUD and its panels (C11 `UiLayer`). The battle scene calls `createUi(ctx)` and
 * talks to it only through `UiLayer`; `HudLayer` adds optional extras (see hud.ts).
 */
import type { CreateUi } from '../game/view';
import { createHud } from './hud';

export type { HudExtra, HudLayer } from './hud';
export { createHud } from './hud';

export const createUi: CreateUi = (ctx) => createHud(ctx);

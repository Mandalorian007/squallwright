/**
 * src/fx: weather and impacts (C11 `FxLayer`). `createFx(ctx, render)` builds the layer the
 * battle scene drives: `sync` snaps to a state, `play` starts the effects for one group of
 * events and returns how long they need, `update` steps them, and `render` draws them right
 * after the board in the same frame.
 *
 * What draws where: engine `Weather` and `Lightning` live in the renderer's retained core and
 * draw themselves; everything else is three instance lists fx refills each frame (glow, soft,
 * sheen); the lights are the board's, copied, flashed and flickered, plus fx's own charge
 * lights (lights.ts). World space follows the render spike (space.ts).
 *
 * This file is the composer: the layer is built from the parts in `play/`, one effect family
 * each, sharing one `FxCore` (play/core.ts). See docs/cookbook.md "Where effects live".
 */
import type { CreateFx, FxLayer, RenderLayer } from '../game/view';
import { mountBolt } from './play/bolt';
import { mountBoss } from './play/boss';
import { mountCast } from './play/cast';
import type { FxCore } from './play/core';
import { mountDeaths } from './play/deaths';
import { mountDispatch } from './play/dispatch';
import { mountEmitters } from './play/emitters';
import { mountGust } from './play/gust';
import { mountHits } from './play/hits';
import { mountLayer } from './play/layer';
import { mountRime } from './play/rime';
import { mountState } from './play/state';
import type { FxDebug } from './play/types';
import { mountWeather } from './play/weather';

export { effectScale } from './budget';
export { fxDuration, groupDuration } from './durations';
export { retainedCore } from './play/retained';
export type { FxDebug } from './play/types';

export const createFx: CreateFx = (ctx, render) => createFxLayer(ctx, render);

export function createFxLayer(
  ctx: Parameters<CreateFx>[0],
  render: RenderLayer,
): FxLayer & { debug: FxDebug; warm(): void } {
  const fx = {} as FxCore;
  // Order matters only for setup: each part registers its functions on `fx` when mounted, and
  // the parts call each other's only from events and frames, never while being built.
  mountState(fx, ctx.renderer, render);
  mountEmitters(fx);
  mountBolt(fx);
  mountGust(fx);
  mountDeaths(fx);
  mountHits(fx);
  mountRime(fx);
  mountWeather(fx);
  mountBoss(fx);
  mountCast(fx);
  mountDispatch(fx);
  return mountLayer(fx);
}

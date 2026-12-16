/**
 * STUB (Phase A): C11 `createFx` until the fx lane lands. Plays nothing, takes no time.
 * Delete once `src/fx/index.ts` is in.
 */
import type { SwCtx } from '../../game/engine';
import type { FxLayer, RenderLayer } from '../../game/view';

export function createStubFx(_ctx: SwCtx, _render: RenderLayer): FxLayer {
  return {
    sync() {},
    play: () => 0,
    update() {},
    render() {},
    dispose() {},
  };
}

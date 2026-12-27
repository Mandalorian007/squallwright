/**
 * The renderer's retained core, shared with the board and the fx dev stand-in.
 */
import {
  createRenderCore,
  DEPTH_FORMAT,
  type RenderCore,
  type Renderer,
} from '@thunderclap-engine/engine/render';

/** The renderer's retained core; made once if the board has not made it yet. */
export function retainedCore(renderer: Renderer): RenderCore {
  if (!renderer.core) renderer.core = createRenderCore(renderer, { depthFormat: DEPTH_FORMAT });
  return renderer.core;
}

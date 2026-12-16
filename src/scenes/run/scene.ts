/**
 * The run flow as an engine scene, for the game between battles: it clears to deep sea, shows
 * the controller's state, and Enter / Space press the screen's lamp button. When a run action
 * starts a battle (the stage turns `battle`), `onBattle` is called: open the battle scene there.
 *
 * The flow itself (flow.ts) does not need a scene: a caller may also lay it over the battle scene
 * with `createRunFlow` and `show` it when the battle ends.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import type { SwCtx } from '../../game/engine';
import { linearRgb, PALETTE } from '../../game/palette';
import type { GameEvent, GameState } from '../../rules/types';
import { createRunFlow, type RunFlow, type RunFlowDeps } from './flow';

export interface RunSceneOptions extends RunFlowDeps {
  /** A run action started a battle: open the battle scene. */
  onBattle?(state: GameState, events: GameEvent[]): void;
}

const SEA = linearRgb(PALETTE.deepSea);

export function createRunScene(
  ctx: SwCtx,
  opts: RunSceneOptions,
): Scene<unknown, Frame, Camera> & { readonly flow: RunFlow | null } {
  let flow: RunFlow | null = null;
  let off: (() => void) | null = null;
  return {
    name: 'run',
    get flow() {
      return flow;
    },
    enter() {
      flow = createRunFlow(ctx, opts);
      off = flow.onAction((_action, events, state) => {
        if (state.run?.stage === 'battle') opts.onBattle?.(state, events);
      });
      flow.show(opts.controller.state);
    },
    exit() {
      off?.();
      flow?.dispose();
      flow = null;
      off = null;
    },
    update() {
      if (ctx.input.pressed('confirm')) flow?.confirm();
    },
    render(frame) {
      frame.clearColor.r = SEA.r;
      frame.clearColor.g = SEA.g;
      frame.clearColor.b = SEA.b;
    },
  };
}

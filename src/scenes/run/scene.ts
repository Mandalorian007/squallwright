/**
 * The run flow as an engine scene, for the game between battles: it clears to deep sea, shows
 * the controller's state, and Enter / Space press the screen's lamp button. When a run action
 * starts a battle (the stage turns `battle`), `onBattle` is called: open the battle scene there.
 *
 * The flow itself (flow.ts) does not need a scene: a caller may also lay it over the battle scene
 * with `createRunFlow` and `show` it when the battle ends.
 *
 * Music (music.md): the region map plays the title theme and a chosen region its horn call
 * (`regionChosen`); the reward and core screens play the region's theme; the run's end plays
 * `runWon` / `runLost` unless the battle that ended it already did. The run actions' own
 * stingers (a mended glass, an upgrade) come from `play` with their events.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { createAudio, type SwAudio } from '../../audio';
import type { SwCtx } from '../../game/engine';
import { linearRgb, PALETTE } from '../../game/palette';
import type { GameEvent, GameState } from '../../rules/types';
import { createRunFlow, type RunFlow, type RunFlowDeps } from './flow';

export interface RunSceneOptions extends RunFlowDeps {
  /** A run action started a battle: open the battle scene. */
  onBattle?(state: GameState, events: GameEvent[]): void;
  /**
   * The battle that ended the run has already played its `runWon` / `runLost` stinger. Absent or
   * false (a resumed save on the end screen): the scene plays it.
   */
  endStingerPlayed?: boolean;
}

const SEA = linearRgb(PALETTE.deepSea);

export function createRunScene(
  ctx: SwCtx,
  opts: RunSceneOptions,
): Scene<unknown, Frame, Camera> & { readonly flow: RunFlow | null } {
  let flow: RunFlow | null = null;
  let off: (() => void) | null = null;
  let audio: SwAudio | null = null;

  /** The theme for the screen this state shows. */
  const music = (state: GameState) => {
    const run = state.run;
    if (!audio || !run) return;
    if (run.stage === 'chooseRegion') audio.setTheme('title');
    else if (run.stage === 'reward' || run.stage === 'upgrade') audio.setRegion(run.region);
    else if (run.stage === 'won' || run.stage === 'lost') audio.setTheme(null);
  };
  return {
    name: 'run',
    get flow() {
      return flow;
    },
    enter() {
      flow = createRunFlow(ctx, opts);
      audio = createAudio(ctx);
      off = flow.onAction((action, events, state) => {
        if (audio) {
          if (action.type === 'chooseRegion') {
            audio.playStinger('regionChosen');
            audio.setRegion(action.region);
          } else audio.play(events, state);
        }
        if (state.run?.stage === 'battle') opts.onBattle?.(state, events);
        else music(state);
      });
      const state = opts.controller.state;
      flow.show(state);
      music(state);
      const stage = state.run?.stage;
      if (audio && !opts.endStingerPlayed && (stage === 'won' || stage === 'lost')) {
        audio.playStinger(stage === 'won' ? 'runWon' : 'runLost', 0.3);
      }
    },
    exit() {
      audio?.dispose();
      audio = null;
      off?.();
      flow?.dispose();
      flow = null;
      off = null;
    },
    update(dt) {
      audio?.update(dt);
      if (ctx.input.pressed('confirm')) flow?.confirm();
    },
    render(frame) {
      frame.clearColor.r = SEA.r;
      frame.clearColor.g = SEA.g;
      frame.clearColor.b = SEA.b;
    },
  };
}

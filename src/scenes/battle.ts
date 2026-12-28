/**
 * The battle scene (docs/archive/workstreams/battle.md; C10, C11; D-012, D-014). It is the integrator:
 * it builds content, rules and the controller, the four view layers, and drives them.
 *
 *   input ─> resolveTap (battle-model) ─> controller.dispatch ─> event queue ─> layers ─> sync
 *
 * - Input is touch first (D-012): a move is one tap (Undo is unlimited, taps2); an ability is
 *   two taps on the same target (the first previews, the second fires) or a tap then Confirm;
 *   a mouse click acts at once because hovering already previewed. Drag pans, pinch
 *   zooms, hold sees through, tapping the sea zooms out. Gestures never count as taps
 *   (gestures.ts). Only actions from `controller.legal()` are ever dispatched.
 * - While events play, game input is locked; skip, pause, the camera and hold stay live.
 * - The run slot is saved after every action (C8), so a reload resumes exactly (D-014).
 * - Dev: every dispatch is checked against its events (event-shadow.ts) and a mismatch is a
 *   console error; `probe` is exposed as `window.__sw.battle` by main.ts.
 */

import type { SwCtx } from '../game/engine';
import { mountCamera } from './battle/camera';
import type { BattleCore } from './battle/core';
import { mountEnd } from './battle/end';
import { mountHint } from './battle/hint';
import { mountInput } from './battle/input';
import { mountIntents } from './battle/intents';
import { mountPeek } from './battle/peek';
import { mountPlayback } from './battle/playback';
import { mountSave } from './battle/save';
import { mountScene } from './battle/scene';
import { mountSelection } from './battle/selection';
import { mountState } from './battle/state';
import { mountStory } from './battle/story';
import { mountTutorial } from './battle/tutorial';
import type { BattleOptions, BattleScene } from './battle/types';

export { dailyPlayed, dailyStreak, dailyWon } from './battle/end';
export { DROWNED_PACE, drownedPace, HOLD_PACE } from './battle/playback';
export { savedRunLabel } from './battle/save';
export { forMouse, openTutorialStore, tutorialText } from './battle/tutorial';
export type { BattleEndInfo, BattleOptions, BattleProbe, BattleScene } from './battle/types';

/**
 * Build a battle scene. The parts live in src/scenes/battle/ (docs/cookbook.md, "Where
 * battle-scene things live"). They share one `BattleCore` (battle/core.ts): the scene's state,
 * its layers and the functions one part calls in another. Each `mountX` runs once, in the order
 * below (the order the scene has always declared its state in); a part calls another part's
 * function from an event, a frame or enter(), never while it is being mounted.
 */
export function createBattleScene(
  ctx: SwCtx,
  opts: BattleOptions = { seed: null, situation: null },
): BattleScene {
  const scene = {} as BattleCore;
  scene.ctx = ctx;
  scene.opts = opts;
  mountState(scene);
  mountSave(scene);
  mountStory(scene);
  mountHint(scene);
  mountTutorial(scene);
  mountEnd(scene);
  mountPlayback(scene);
  mountInput(scene);
  mountSelection(scene);
  mountPeek(scene);
  mountCamera(scene);
  mountIntents(scene);
  mountScene(scene);
  return {
    name: 'battle',
    probe: scene.probe,
    enter: scene.enterScene,
    exit: scene.exitScene,
    update: scene.updateScene,
    render: scene.renderScene,
  };
}

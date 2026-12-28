/**
 * The HUD (C11 `UiLayer`): Almanac card, storm-glass, wright cards, ability bar, readout, undo,
 * rewind, End turn, the turn banner, the inspect card, and the pause and result panels.
 *
 * It reads `GameState` and describes it; it never calls the rules or the controller. Every
 * button raises a `UiIntent` (or, for what C11 has no intent for yet, a `HudExtra`: see the
 * Requests in docs/archive/workstreams/hud.md).
 *
 * Touch first (D-012): nothing depends on hover. End turn takes two taps (the first raises
 * `hoverEndTurn` for the forecast and arms a confirm; the second ends), except a mouse click
 * whose hover forecast already showed no house hit. Hover only adds previews.
 *
 * DOM writes are cached (written only on change); `update(dt)` allocates nothing.
 *
 * This file is the composer: the parts live in src/ui/hud/ (docs/cookbook.md, "Where HUD things
 * live"). They share one `HudCore` (hud/core.ts): the HUD's state, its DOM nodes and the
 * functions one part calls in another. Each `mountX` runs once, in the order below (the order
 * the HUD has always built its parts in: the layout reads the widgets in that order).
 */

import type { SwCtx } from '../game/engine';
import type { UiIntent } from '../game/view';
import { mountAbilities } from './hud/abilities';
import { mountBanner } from './hud/banner';
import { mountBonusCard } from './hud/bonus-card';
import { mountControls } from './hud/controls';
import type { HudCore } from './hud/core';
import { mountDock } from './hud/dock';
import { mountEndTurn } from './hud/end-turn';
import { mountFloats } from './hud/floats';
import { mountInspect } from './hud/inspect';
import { mountLayer } from './hud/layer';
import { mountPanels } from './hud/panels';
import { mountPause } from './hud/pause';
import { mountPlace } from './hud/place';
import { mountReadout } from './hud/readout';
import { mountReads } from './hud/reads';
import { mountRender } from './hud/render';
import { mountResult } from './hud/result';
import { openSettings } from './hud/save';
import { mountState } from './hud/state';
import { mountTopBar } from './hud/top-bar';
import type { HudExtra, HudLayer, HudOptions } from './hud/types';
import { mountWake } from './hud/wake';
import { HUD_FORMS } from './layout';
import { ensureHudStyles } from './styles';

export {
  abilityStat,
  aimedShort,
  liveAbilityWords,
  liveHit,
  liveRange,
} from './hud/ability-stats';
export { CHIP_FROST, chipBand, clickWord, whyNothing } from './hud/copy';
export { noActAfter, starsShown } from './hud/rules-read';
export { HUD_SAVE } from './hud/save';
export { bannerSeconds, STRIP_STEP_S } from './hud/timing';
export type {
  HudAudio,
  HudBus,
  HudCommand,
  HudExtra,
  HudLayer,
  HudOptions,
  HudPart,
  HudSettings,
  ScreenInsets,
} from './hud/types';
export { HUD_PARTS } from './hud/types';

export function createHud(ctx: SwCtx, opts: HudOptions = {}): HudLayer {
  const hud = {} as HudCore;
  hud.audio = opts.audio ?? null;
  hud.settings = openSettings(opts.storage);
  ensureHudStyles();
  hud.ui = ctx.ui;
  hud.layout = hud.ui.layout;
  hud.layout.setForms(HUD_FORMS);

  hud.intentSubs = new Set<(i: UiIntent) => void>();
  hud.extraSubs = new Set<(e: HudExtra) => void>();
  hud.emit = (i: UiIntent) => {
    for (const fn of hud.intentSubs) fn(i);
  };
  hud.emitExtra = (e: HudExtra) => {
    for (const fn of hud.extraSubs) fn(e);
  };

  mountState(hud);
  mountTopBar(hud);
  mountDock(hud);
  mountAbilities(hud);
  mountControls(hud);
  mountEndTurn(hud);
  mountReadout(hud);
  mountBanner(hud);
  mountInspect(hud);
  mountPlace(hud);
  mountPanels(hud);
  mountPause(hud);
  mountResult(hud);
  mountReads(hud);
  mountRender(hud);
  mountFloats(hud);
  mountWake(hud);
  mountBonusCard(hud);
  return mountLayer(hud);
}

/**
 * What every part reads: content and rules, the document and canvas, what to play (seed,
 * situation, daily, the run save), the four layers and the controller (set in enter()), the
 * selection, the paused/ended flags and the input lock.
 */

import type { ContentPack } from '../../content';
import { reachBonus } from '../../rules/abilities';
import { SITUATIONS } from '../../rules/situations/fixtures';
import type { AbilityId } from '../../rules/types';
import { contentAndRules, DEPS } from '../battle-deps';
import { NO_SELECTION } from '../battle-model';
import { keepsRunSave } from '../flow';
import type { BattleCore } from './core';

export function mountState(scene: BattleCore): void {
  const contentRules = contentAndRules();
  scene.content = contentRules.content;
  scene.rules = contentRules.rules;
  scene.doc = scene.ctx.ui.layers.panels.ownerDocument;
  scene.canvas = scene.ctx.surface.canvas as HTMLCanvasElement;
  scene.now = () => performance.now();

  // ---- what to play -------------------------------------------------------------------------
  scene.situation = scene.opts.situation
    ? SITUATIONS.find((s) => s.id === scene.opts.situation)
    : undefined;
  scene.seedText =
    scene.opts.seed !== null ? `seed-${scene.opts.seed}` : `run-${Date.now().toString(36)}`;
  // Situations and bot battles are dev runs, and the Daily Squall is not saved partway (PD-D5):
  // none of them touch the player's run save.
  scene.daily = scene.opts.daily ?? null;
  scene.save = keepsRunSave({
    situation: scene.situation,
    bot: scene.opts.bot,
    daily: scene.daily,
    noSave: scene.opts.noSave,
  })
    ? DEPS.openSave()
    : null;
  scene.words = (scene.content as Partial<ContentPack>).text;
  /**
   * An ability's reach as played now (the dim lane under its targets, rime1; the aim line): content
   * plus Long reach on Bolt, Gale on Gust (refine3 #8, hud3 hook: critic2 saw "1-4 tiles" with 6 lit).
   */
  scene.rangeOf = (a: AbilityId) => {
    const d = scene.content.abilities[a];
    if (!d) return null;
    const reach = reachBonus(a, scene.state().battle?.upgrades ?? []);
    return { min: d.minRange, max: d.maxRange + reach };
  };
  scene.offs = [];

  scene.sel = NO_SELECTION;
  scene.rewindArmed = false;
  scene.paused = false;
  scene.ended = false;

  scene.state = () => scene.controller.state;
  scene.legal = () => scene.controller.legal();
  /**
   * final5, intro10: a card is up. The board takes no input until it closes, so the card comes
   * before the turn's first tap (never just after it, over the Hint's glow), and the glow and the
   * coach line come after the card is closed. (Its backdrop takes taps; this also holds keys.)
   */
  scene.introPending = () => !!scene.intros?.open();
  scene.gameInputLocked = () =>
    scene.queue.busy || scene.paused || scene.ended || !!scene.opts.bot || scene.introPending();
}

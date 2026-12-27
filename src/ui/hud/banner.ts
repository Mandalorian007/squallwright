/**
 * The floating banner over the board: step banners, the Drowned-turn strip, the boss phase, dive
 * and rise banners, the win banner and the boss set-piece's hero line (`setBark`).
 */

import { h } from '@thunderclap-engine/engine/ui';
import { t } from '../../content/copy';
import { beats } from '../../fx/beats';
import { groupDuration } from '../../fx/durations';
import type { BattleState, GameEvent, GameState, WrightId } from '../../rules/types';
import {
  bossFallWords,
  FIRST_RISE_BANNER,
  isWright,
  phaseWords,
  resultWords,
  stepBanner,
  turnLabel,
  WRIGHT_NAME,
} from '../words';
import type { HudCore } from './core';
import { attr, flag, text } from './dom';
import { bannerSeconds, PHASE_BANNER_S, RIBBON_STEPS, STEP_S, STRIP_STEP_S } from './timing';

export function mountBanner(hud: HudCore): void {
  hud.stripStep = stripStep;
  hud.showToll = showToll;
  hud.showBanner = showBanner;
  hud.landsAt = landsAt;
  hud.showPhaseBanner = showPhaseBanner;
  hud.onToRunScreen = onToRunScreen;
  hud.showWinBanner = showWinBanner;
  hud.hideBanner = hideBanner;

  // ---- Floating: banner and inspect card, over the board's edges ----
  hud.floatHost = hud.ui.layers.layout;
  const bannerTitle = h('div', { class: 'sw-banner__title' });
  const bannerNote = h('div', { class: 'sw-banner__note' });
  // bossfeel15: the boss set-piece's hero line, under the banner's note (else hidden).
  const bannerBark = h('div', { class: 'sw-banner__bark', hidden: true });
  hud.banner = h(
    'div',
    { class: 'sw-float sw-card sw-banner', 'aria-live': 'polite' },
    bannerTitle,
    bannerNote,
    bannerBark,
  );
  function setBark(who: WrightId | null, line: string | null): void {
    bannerBark.hidden = !who || !line;
    if (!who || !line) {
      bannerBark.replaceChildren();
      bannerBark.removeAttribute('data-who');
      return;
    }
    const name = h('span', { class: 'sw-banner__who' });
    name.textContent = WRIGHT_NAME[who];
    const said = h('span', { class: 'sw-banner__line' });
    said.textContent = `\u201c${line}\u201d`;
    bannerBark.replaceChildren(name, said);
    bannerBark.setAttribute('data-who', who);
  }

  // ---- Banner ----
  /**
   * pace7: the Drowned turn's strip. Returns the step's own wait, or null when the step is not
   * part of a Drowned turn (the old timed banner then shows it).
   */
  function stripStep(step: GameEvent & { type: 'step' }): number | null {
    if (!hud.enemyPlay) return null;
    // The Engine's waking (or the win's words) outranks the strip while it holds.
    const own = hud.banner.getAttribute('data-step');
    if (!hud.strip && hud.bannerLeft > 0 && (own === 'phase' || own === 'won')) return 0;
    if (step.step === 'player' || step.step === 'roundEnd' || step.step === 'deploy') {
      // fix24a (panel23b N1): a toll still to show keeps the strip up through the turn's end, so
      // the Drowned's strip and the toll read as one strip (no blink between them).
      if (hud.strip && !(hud.toll && step.step !== 'player')) hideBanner();
      return 0;
    }
    // hud13 (audit #5): fewer words. The board's red badges are the "Heads up": the strip keeps
    // what it says (the Drowned move, more Drowned) and its beat keeps its length (pace7).
    if (step.step === 'telegraph') return hud.strip ? (STRIP_STEP_S.telegraph ?? 0) : 0;
    // calm16 (R-10.1b): the first rise, at the end of the calm opening turn, is not "more".
    const words =
      step.step === 'surface' && step.turn === 1 ? FIRST_RISE_BANNER : stepBanner(step.step);
    const wait = STRIP_STEP_S[step.step];
    // Nothing to show for this step this turn: the strip keeps its words, no time spent.
    if (
      !words ||
      wait === undefined ||
      (step.step === 'weather' && !hud.turnHas.weather) ||
      (step.step === 'surface' && !hud.turnHas.surface)
    ) {
      return 0;
    }
    const swap = hud.strip && bannerTitle.textContent !== words.title;
    text(bannerTitle, words.title);
    setBark(null, null);
    text(bannerNote, words.note);
    attr(hud.banner, 'data-step', step.step);
    if (swap) {
      // An in-place crossfade of the words (CSS `sw-banner-swap`), restarted for each change.
      hud.banner.removeAttribute('data-swap');
      void hud.banner.offsetWidth;
      hud.banner.setAttribute('data-swap', '');
    }
    attr(hud.banner, 'data-strip', '');
    flag(hud.banner, 'on', true);
    hud.strip = true;
    hud.bannerLeft = Number.POSITIVE_INFINITY;
    hud.render();
    return wait;
  }

  /** flow23: the enemy turn's toll in the strip, after the last hit and before "Your turn". */
  function showToll(words: { title: string; note: string }): void {
    const swap = hud.strip && bannerTitle.textContent !== words.title;
    text(bannerTitle, words.title);
    setBark(null, null);
    text(bannerNote, words.note);
    attr(hud.banner, 'data-step', 'toll');
    if (swap) {
      hud.banner.removeAttribute('data-swap');
      void hud.banner.offsetWidth;
      hud.banner.setAttribute('data-swap', '');
    }
    attr(hud.banner, 'data-strip', '');
    flag(hud.banner, 'on', true);
    hud.strip = true;
    hud.bannerLeft = Number.POSITIVE_INFINITY;
    hud.render();
  }

  function showBanner(step: GameEvent & { type: 'step' }, b: BattleState | null): void {
    const words =
      step.step === 'surface' && step.turn === 1 ? FIRST_RISE_BANNER : stepBanner(step.step);
    if (!words) return;
    // D-032 (integrator): juice's turn ribbon announces "Your turn" and "The Drowned move" over
    // the board, so the HUD banner keeps to the other steps (one announcement, not two).
    // "Your move" also never covered a help line (clarity, critic C6).
    if (RIBBON_STEPS.has(step.step) || (step.step === 'player' && hud.help)) {
      if (hud.bannerLeft > 0) hideBanner();
      return;
    }
    text(bannerTitle, words.title);
    setBark(null, null);
    const turn = b
      ? turnLabel({ turn: step.turn, turnLimit: b.turnLimit, kind: b.kind })
      : t('words.turn.plain', { turn: step.turn });
    // A boss battle's count has no "/ 5": say why, once a turn, in the banner.
    const open = b?.turnLimit === 0 ? t('hud.banner.noLimit') : '';
    text(bannerNote, step.step === 'player' ? `${turn}${open} · ${words.note}` : words.note);
    attr(hud.banner, 'data-step', step.step);
    flag(hud.banner, 'on', true);
    hud.bannerLeft = bannerSeconds(step.step, hud.speed);
    hud.render(); // the banner is the one message now: the help line steps aside
  }

  /** bosses14: queue seconds until the beat holding a dive or rise begins. */
  function landsAt(events: readonly GameEvent[]): number {
    let t = 0;
    for (const g of beats(events)) {
      if (g.some((e) => e.type === 'bossDive' || e.type === 'bossRise')) return t;
      t += groupDuration(g);
    }
    return 0;
  }

  /** "The Engine wakes": the banner for a boss breaking into its next shape. Returns its hold. */
  function showPhaseBanner(
    def: string,
    words: { title: string; note: string } = phaseWords(def),
  ): number {
    text(bannerTitle, words.title);
    setBark(null, null);
    text(bannerNote, words.note);
    hud.strip = false;
    hud.banner.removeAttribute('data-strip');
    attr(hud.banner, 'data-step', 'phase');
    flag(hud.banner, 'on', true);
    hud.bannerLeft = PHASE_BANNER_S;
    hud.render();
    return STEP_S;
  }

  /** "Shore cleared": the battle's end words, held until the scene moves on to the reward. */
  /**
   * A won battle whose next screen is the run's own: the reward, or (screens5, critic4 #7) the
   * run-won celebration after the final. No in-battle result panel then: its hearts sum read
   * against the top bar's ("Hearts left 9/10" then "+1, now 10/10"). The daily keeps its panel.
   */
  function onToRunScreen(state: GameState): boolean {
    const stage = state.run?.stage;
    return stage === 'reward' || (stage === 'won' && state.run?.mode === 'standard');
  }

  function showWinBanner(reason: string, b: BattleState): void {
    const region = b.kind === 'boss' ? b.regionId : null;
    // bossfeel15: a boss's fall is a set-piece: its name, a story beat and one hero's line.
    const alive = b.units
      .filter((u) => u.side === 'wright' && u.hp > 0 && isWright(u.def))
      .map((u) => u.def as WrightId);
    const fall = bossFallWords(reason, region, alive);
    const words = fall ?? resultWords('won', reason, region);
    text(bannerTitle, words.title);
    setBark(fall?.who ?? null, fall?.line ?? null);
    const was = hud.banner.hasAttribute('data-boss');
    flag(hud.banner, 'boss', fall !== null);
    if (was !== (fall !== null)) hud.placeFloats();
    text(bannerNote, words.note);
    hud.strip = false;
    hud.banner.removeAttribute('data-strip');
    attr(hud.banner, 'data-step', 'won');
    flag(hud.banner, 'on', true);
    hud.bannerLeft = Number.POSITIVE_INFINITY;
    hud.render();
  }

  function hideBanner(): void {
    hud.bannerLeft = 0;
    if (hud.banner.hasAttribute('data-boss')) {
      flag(hud.banner, 'boss', false);
      hud.placeFloats();
    }
    hud.strip = false;
    hud.banner.removeAttribute('data-strip');
    hud.banner.removeAttribute('data-swap');
    flag(hud.banner, 'on', false);
    hud.render(); // the help line may come back
  }
}

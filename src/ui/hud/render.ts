/**
 * `render()`: draws every part from the last state (top bar, dock, rail, controls, End turn,
 * readout), `fitRail`, and the tutorial highlight (D-023).
 */

import { loadContent } from '../../content';
import { t } from '../../content/copy';
import type { HudPart } from '../../game/view';
import { battleAim, battleGoals, starsInReach } from '../../rules/goals';
import { BOSS_TURN_WORDS, goalText } from '../words';
import { turnNumber } from './copy';

/** i18n22: the rules name the aim in English; the words come from the copy table. */
const AIM_KEY = {
  'Hold the shore': 'battle.aim.hold',
  'Clear the shore': 'battle.aim.clear',
  'Sink the boss': 'battle.aim.sink',
} as const;

/** flow23 (panel23 #9): the battle's own name ("Reedbeds"), shown on its calm opening turn. */
const MAPS = loadContent().maps;

import type { HudCore } from './core';
import { attr, flag, show, text } from './dom';

export function mountRender(hud: HudCore): void {
  hud.render = render;
  hud.renderHighlight = renderHighlight;

  function render(): void {
    if (hud.disposed) return;
    const b = hud.battle();
    if (!b) return;
    // fix24a (panel23b N1): while a playback runs, the turn and the houses hit are what it has
    // shown so far (never the pre-turn state the HUD still holds until the settle).
    const turn = hud.busy && hud.playTurn !== null ? Math.max(hud.playTurn, b.turn) : b.turn;
    const hits = b.stats.housesHit + (hud.busy ? hud.playHits : 0);
    // flow15: one format everywhere, "1 of 4" (the banner and log say "Turn 1 of 4").
    text(hud.turnCount, turnNumber(turn, b.turnLimit));
    // A boss fight's slot already names the fight ("Turn 3 · Boss"): no aim line under it.
    const boss = b.turnLimit <= 0 && (b.kind === 'boss' || b.kind === 'final');
    const aim = boss ? '' : t(AIM_KEY[battleAim(b)]);
    // flow23 (panel23 #9): nothing named the battle. Its calm opening turn (nothing to hit yet)
    // shows the battle's name under the turn count; from the next turn the line is the aim.
    const name = b.calm ? (MAPS[b.mapId]?.name ?? '') : '';
    const line = name || aim;
    text(hud.turnAim, line);
    show(hud.turnAim, line !== '');
    attr(hud.turnAim, 'data-name', name ? 'true' : null);
    const reach =
      turn === b.turn && hits === b.stats.housesHit
        ? starsInReach(b)
        : starsInReach({ ...b, turn, stats: { ...b.stats, housesHit: hits } });
    hud.turnStars.forEach((el, i) => {
      flag(el, 'lit', i < reach);
    });
    const goals = battleGoals(b).map((g) => goalText(g).toLowerCase());
    // critic5 #13: the final reads "Turn 1 · Final", as a boss fight reads "Turn 1 · Boss".
    show(hud.turnBoss, b.turnLimit <= 0 && (b.kind === 'boss' || b.kind === 'final'));
    text(hud.turnKind, b.kind === 'final' ? t('hud.turn.final') : BOSS_TURN_WORDS);
    attr(
      hud.turnText,
      'title',
      b.turnLimit === 0
        ? t('hud.turn.noLimit')
        : t('hud.turn.title', {
            aim,
            limit: b.turnLimit,
            goals: goals.join(` ${t('hud.turn.and')} `),
          }),
    );
    hud.renderAlmanac(b);
    hud.renderGlass(b);
    hud.renderUnits(b);
    hud.renderAbilities(b);
    hud.renderControls(b);
    hud.renderEnd();
    hud.renderReadout();
    fitRail();
    renderHighlight();
    // The commands may have grown under an open card: it moves off them (hud5).
    hud.placeInspect();
  }

  /**
   * Keep the left rail inside the screen: when its widgets overflow (a short landscape phone with
   * two abilities up), the Almanac card sheds its extra lines, least useful first, until the rail
   * fits. Tapping the card still opens it whole. Portrait has no rail.
   */
  const FIT_STEPS = ['more', 'next', 'when', 'fx', 'short'] as const;
  function fitRail(): void {
    const rail = hud.almanac.parentElement;
    hud.almanac.removeAttribute('data-fit');
    if (!rail) return;
    // Phone landscape and portrait give the card a fixed rect: it sheds lines until its own
    // text fits (hud4: portrait cut the third line in half).
    const box = hud.landscape() || hud.portrait() ? hud.almanac : rail;
    // A line squeezed inside the card counts as not fitting too: half a line is worse than none.
    const over = (): boolean =>
      box.scrollHeight > box.clientHeight + 1 ||
      (!hud.almShort.hidden && hud.almShort.scrollHeight > hud.almShort.clientHeight + 2);
    for (let n = 1; n <= FIT_STEPS.length && over(); n++) {
      hud.almanac.setAttribute('data-fit', FIT_STEPS.slice(0, n).join(' '));
    }
  }

  // ---- Tutorial highlight (D-023) ----
  hud.hlEl = null;
  function highlightTarget(part: HudPart | null): HTMLElement | null {
    switch (part) {
      case null:
        // No tutorial highlight: the idle nudge, while it shows, points at what it names.
        if (!hud.idleNudge || hud.readMode() !== 'help') return null;
        return hud.idleNudge.part === 'endTurn' ? hud.endBtn : hud.units;
      case 'almanac':
        return hud.almanac;
      case 'glass':
        return hud.glass;
      case 'abilities':
        // hud13: the portrait dock has no ability buttons; the ability card is the button.
        if (hud.layout.formFactor === 'phone-portrait' && !hud.kitStrip.el.hidden)
          return hud.kitStrip.el;
        // Phone landscape: the commands' box fills the column from the glass down, so its
        // outline framed an empty space above them (truth6). Outline the buttons themselves.
        if (hud.layout.formFactor === 'phone-landscape') {
          if (hud.abilButtons.some((b) => !b.el.hidden)) return hud.abilRow;
          if (!hud.abilAct.hidden) return hud.abilAct;
        }
        return hud.abilities;
      case 'endTurn':
        return hud.endBtn;
      case 'forecast':
        if (!hud.endFc.hidden) return hud.endFc;
        return hud.readMode() === 'forecast' ? hud.readout : hud.endBtn;
    }
  }
  function renderHighlight(): void {
    const el = highlightTarget(hud.hlPart);
    if (el === hud.hlEl) return;
    if (hud.hlEl) hud.hlEl.removeAttribute('data-hl');
    hud.hlEl = el;
    if (el) el.setAttribute('data-hl', '');
  }
}

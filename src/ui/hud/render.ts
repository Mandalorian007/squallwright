/**
 * `render()`: draws every part from the last state (top bar, dock, rail, controls, End turn,
 * readout), `fitRail`, and the tutorial highlight (D-023).
 */

import { h } from '@thunderclap-engine/engine/ui';
import { sting } from '../../audio/stings';
import { loadContent } from '../../content';
import { t } from '../../content/copy';
import { prefersReducedMotion } from '../../game/a11y/motion';
import type { HudPart } from '../../game/view';
import { stageTaken } from '../../render/floaters';
import { bonusCount } from '../../rules/bonus';
import { battleAim, battleGoals, bonusChip, starsInReach } from '../../rules/goals';
import type { BattleState } from '../../rules/types';
import { BOSS_TURN_WORDS, bonusChipText, bonusLine, goalText } from '../words';
import { turnNumber } from './copy';

/** i18n22: the rules name the aim in English; the words come from the copy table. */
const AIM_KEY = {
  'Hold the shore': 'battle.aim.hold',
  'Clear the shore': 'battle.aim.clear',
  'Sink the boss': 'battle.aim.sink',
} as const;

/** flow23 (panel23 #9): the battle's own name ("Reedbeds"), shown on its calm opening turn. */
const MAPS = loadContent().maps;
/** fix25a: how long the "Bonus ★ earned" stamp stays (its CSS pop and fade fit inside). */
export const BONUS_STAMP_MS = 1600;
/** fix29b: on the winning blow the stamp follows its SAVED! by this long. */
export const BONUS_STAMP_WIN_DELAY_MS = 450;
/** fix30a: the longest the stamp waits for the board's big word to clear the stage. */
export const BONUS_STAMP_WAIT_MAX_MS = 2500;
/** fix30a: how often the waiting stamp looks again. */
const BONUS_STAMP_POLL_MS = 80;

import type { HudCore } from './core';
import { attr, flag, show, text } from './dom';

export function mountRender(hud: HudCore): void {
  hud.render = render;
  hud.renderHighlight = renderHighlight;
  hud.renderBonus = renderBonus;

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
    renderBonus(b);
    // Empty while off, so the slot's own text stays "Turn 2 of 5".
    const tempest = b.difficulty === 'tempest';
    text(hud.turnLevel, tempest ? t('difficulty.levels.tempest.name') : '');
    show(hud.turnLevel, tempest);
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
    fitLabels();
    fitEnd();
    renderHighlight();
    // The commands may have grown under an open card: it moves off them (hud5).
    hud.placeInspect();
  }

  /**
   * depth24: the bonus chip. Pending, done (✓, gold) or failed (✕, muted); its words say the goal
   * short ("Chasm drop 1/2"), its name says it in full with where it stands. Hidden with no bonus
   * (an old save). fix25a (panel23c): a labelled pill everywhere ("★ Chasm drop 0/2"), shown in the
   * tutorial's battle too (only its calm-turn line is held back there, `bonusOff`); the moment
   * it is met it stamps "Bonus ★ earned" with the star sting; a miss is the quiet "Missed" tag (fix26b).
   */
  function renderBonus(b: BattleState): void {
    const state = bonusChip(b);
    const chip = hud.turnBonus;
    show(chip, state !== null);
    if (state === null) hud.bonusCard?.close();
    const was = hud.bonusWas;
    hud.bonusWas = state;
    // gap33b: the Hint's ★ outlook, while the goal is still to play for.
    const outlook = state === 'pending' ? hud.bonusOutlook : null;
    // guard35 (panel23j-a #3: four stale "★ At risk" lines on the boss's result, the first text
    // of the title): the live line is the battle's, up only while it is played. Won or lost, it
    // goes (a Try again on this HUD puts it back, empty).
    if (hud.over(b)) {
      if (hud.bonusSay.isConnected) {
        hud.bonusSay.remove();
        text(hud.bonusSay, '');
        hud.bonusSaid = null;
      }
    } else if (!hud.bonusSay.isConnected) hud.floatHost.append(hud.bonusSay);
    sayOutlook(outlook);
    if (state === null || !b.bonus) {
      attr(chip, 'data-state', null);
      attr(chip, 'data-outlook', null);
      return;
    }
    if (was === 'pending' && state === 'done') stampBonus(b.phase === 'won');
    attr(chip, 'data-state', state);
    attr(chip, 'data-outlook', outlook);
    attr(chip, 'data-tone', state === 'done' ? 'good' : state === 'failed' ? 'bad' : null);
    // Desktop says the goal ("Chasm drop 1/2"); portrait's narrow box keeps the ★, the count and
    // the ✓/✕ (the label goes, the calm turn's line and the aria label name the goal).
    const full = bonusChipText(b.bonus);
    const n = bonusCount(b.bonus);
    const counted =
      b.bonus.kind !== 'quick' &&
      b.bonus.kind !== 'noHurt' &&
      b.bonus.kind !== 'multiKill' &&
      n > 1 &&
      !b.bonus.done;
    if (!chip.firstElementChild)
      chip.append(
        h('span', { class: 'sw-turn__bonuslabel' }),
        h('span', { class: 'sw-turn__bonusnum' }),
        h('span', { class: 'sw-turn__bonusmiss' }),
      );
    text(chip.children[0] as HTMLElement, full);
    text(chip.children[1] as HTMLElement, counted ? `${Math.min(b.bonus.count, n)}/${n}` : '');
    // fix26b (panel23d #6): a miss says so in a word ("Missed") instead of a struck-through ✕.
    // gap33b: a pending goal's tag says where following the Hint leads ("On track", "At risk").
    text(
      chip.children[2] as HTMLElement,
      state === 'failed'
        ? t('battle.bonus.state.failed')
        : outlook
          ? t(`battle.bonus.outlook.${outlook}`)
          : '',
    );
    const label = t('battle.bonus.aria', {
      goal: bonusLine(b.bonus),
      state: t(`battle.bonus.state.${outlook ?? state}`),
    });
    attr(chip, 'aria-label', label);
    attr(chip, 'title', label);
    hud.bonusCard?.refresh();
  }

  /**
   * gap33b: say the ★ outlook on the polite live line when it changes, once: the first reading
   * of a battle is said only when it is a risk (an "On track" at the start is the quiet default),
   * and a re-render with the same reading says nothing. Unknown (null) keeps the last words.
   */
  function sayOutlook(o: 'track' | 'risk' | null): void {
    const said = hud.bonusSaid;
    if (o === null || o === said) return;
    hud.bonusSaid = o;
    if (said === null && o === 'track') return;
    text(hud.bonusSay, `★ ${t(`battle.bonus.state.${o}`)}`);
  }

  /**
   * fix25a: the brief "Bonus ★ earned" stamp over the board, said once to a screen reader.
   * fix29b (panel23e-a F5: SAVED! hidden behind it): earned by the winning blow, it waits for the
   * blow's SAVED! to pop and stands low on the screen (`data-win`), clear of SAVED! over the
   * board and of the TOWN SAFE! ribbon up top.
   * fix30a (panel23f-b #1: under reduced motion the stamp sat on "OFF THE EDGE!", showing "OF",
   * and on "SHATTERED!"): the stamp waits, still, until the blow has played and its big word has
   * left the stage (at most BONUS_STAMP_WAIT_MAX_MS), then comes with its sting. A stagger in time
   * only: nothing moves that did not. With motion the winning blow keeps its own delay (fix29b).
   */
  let stampWait: ReturnType<typeof setTimeout> | null = null;
  function stampBonus(win = false): void {
    hud.floatHost.querySelector('.sw-bonus-stamp')?.remove();
    if (stampWait !== null) clearTimeout(stampWait);
    stampWait = null;
    const wait = !win || prefersReducedMotion();
    const since = performance.now();
    const go = (): void => {
      stampWait = null;
      const held = hud.busy || stageTaken();
      if (wait && held && performance.now() - since < BONUS_STAMP_WAIT_MAX_MS) {
        stampWait = setTimeout(go, BONUS_STAMP_POLL_MS);
        return;
      }
      putStamp(win);
    };
    go();
  }

  function putStamp(win: boolean): void {
    const stamp = h(
      'div',
      { class: 'sw-bonus-stamp', role: 'status', 'data-testid': 'bonus-earned' },
      t('battle.bonus.earned'),
    );
    if (win) {
      stamp.dataset.win = '';
      stamp.style.animationDelay = `${BONUS_STAMP_WIN_DELAY_MS}ms`;
    }
    hud.floatHost.append(stamp);
    sting('sting.star', win ? 0.05 + BONUS_STAMP_WIN_DELAY_MS / 1000 : 0.05, 1.12);
    setTimeout(() => stamp.remove(), BONUS_STAMP_MS + (win ? BONUS_STAMP_WIN_DELAY_MS : 0));
  }

  /**
   * Keep the left rail inside the screen: when its widgets overflow (a short landscape phone with
   * two abilities up), the Almanac card sheds its extra lines, least useful first, until the rail
   * fits. Tapping the card still opens it whole. Portrait has no rail.
   */
  /**
   * gap33a: a phone on its side at Larger text (667x375) dropped "Next: Rain." first, the one line
   * a player plans by. There the band ("On puddles", which the board's tiles show) goes first,
   * then the word "Next:" ("→ Rain"), and the forecast itself only after both.
   */
  const FIT_STEPS = ['more', 'band', 'label', 'next', 'when', 'fx', 'short'] as const;
  /** polish32: the upright chip keeps its forecast: "Next:" goes, then the band ("RAIN / → Frost"). */
  const FIT_STEPS_UPRIGHT = ['label', 'band'] as const;
  /**
   * es37 (panel23l-b #3: "HELADA" read "HELA…" at 667x375, Spanish, Larger). On a phone on its
   * side the weather's name is never cut: a name wider than its card sets a pixel smaller, down to
   * NAME_SOFT; if it still won't fit, the glyph steps aside (the name says the weather) and the
   * name takes its size back as far as the room allows, never under a readable NAME_MIN.
   */
  const NAME_SOFT = 15;
  const NAME_MIN = 12;
  function fitName(): void {
    const name = hud.almanac.querySelector<HTMLElement>('.sw-alm__name');
    hud.almanac.removeAttribute('data-tight');
    if (!name) return;
    name.style.fontSize = '';
    if (!hud.landscape() || name.getClientRects().length === 0) return;
    const cut = (): boolean => name.scrollWidth > name.clientWidth + 0.5;
    const full = Number.parseFloat(getComputedStyle(name).fontSize);
    const shrink = (min: number): void => {
      let px = full;
      while (cut() && px > min) {
        px -= 1;
        name.style.fontSize = `${px}px`;
      }
    };
    shrink(NAME_SOFT);
    if (!cut()) return;
    name.style.fontSize = '';
    hud.almanac.setAttribute('data-tight', '');
    shrink(NAME_MIN);
  }

  function fitRail(): void {
    fitName();
    const rail = hud.almanac.parentElement;
    hud.almanac.removeAttribute('data-fit');
    if (!rail) return;
    // Phone landscape and portrait give the card a fixed rect: it sheds lines until its own
    // text fits (hud4: portrait cut the third line in half).
    const box = hud.landscape() || hud.portrait() ? hud.almanac : rail;
    // A line squeezed inside the card counts as not fitting too: half a line is worse than none.
    const over = (): boolean =>
      box.scrollHeight > box.clientHeight + 1 ||
      (!hud.almShort.hidden && hud.almShort.scrollHeight > hud.almShort.clientHeight + 2) ||
      // polish32: a forecast cut across ("Next: Wi…" at 360) does not fit either.
      [...hud.almanac.querySelectorAll<HTMLElement>('.sw-alm__then')].some(
        (e) => e.offsetParent !== null && e.scrollWidth > e.clientWidth + 1,
      ) ||
      // gap33a: a forecast squeezed under the card's edge in landscape does not fit either.
      [...hud.almanac.querySelectorAll<HTMLElement>('.sw-alm__next, .sw-alm__then')].some(
        (e) =>
          e.offsetParent !== null &&
          e.getBoundingClientRect().bottom > hud.almanac.getBoundingClientRect().bottom + 0.5,
      );
    const steps: readonly string[] = hud.portrait() ? FIT_STEPS_UPRIGHT : FIT_STEPS;
    for (let n = 1; n <= steps.length && over(); n++) {
      hud.almanac.setAttribute('data-fit', steps.slice(0, n).join(' '));
    }
  }

  /**
   * focus35 (panel23j-b: "Desha-cer" and "Reini-ciar turno" at 667x375, Spanish, Larger). On a
   * phone on its side Undo and Restart share a 100 px column, and a label is never cut inside a
   * word: a word wider than its button sets that label a pixel smaller, down to LABEL_MIN.
   * title36 (panel23k-b #4: that left "Deshacer" and "Reiniciar turno" at 10-11 px): LABEL_MIN is
   * a readable 12 px, and when Undo's or Restart's word still won't fit, both show their icons
   * instead (as upright, where they are icons only); the name stays their accessible name.
   * cap38: icons alone read as "redo": now a short word goes under each icon first (on its side
   * and upright), and an icon stands alone only where even that won't fit.
   */
  const LABEL_MIN = 12;
  /** cap38: what the upright fit was measured for; it is measured again only when this changes. */
  let uprightFit = '';
  let uprightFor: Element | null = null;
  function fitLabels(): void {
    const labels = [...hud.controls.querySelectorAll<HTMLElement>('.sw-ctl__lines')];
    const pair = [...hud.controls.querySelectorAll<HTMLElement>('.sw-hb:not(.sw-ctl__hint)')];
    const hint = hud.controls.querySelector<HTMLElement>('.sw-ctl__hint');
    const caps = [...hud.controls.querySelectorAll<HTMLElement>('.sw-ctl__cap')];
    // es37 (panel23l-b checks: Restart showed its icon alone in Spanish): an icon-only Undo or
    // Restart (upright always, on its side when its word won't fit) still names itself on hover
    // and long-press, the same words as its accessible name.
    for (const b of pair) {
      const name = b.getAttribute('aria-label');
      if (name && b.title !== name) b.title = name;
    }
    fitMove();
    const reset = (): void => {
      for (const e of [...labels, ...caps]) e.style.fontSize = '';
      for (const b of pair) b.removeAttribute('data-fit');
      hint?.removeAttribute('data-fit');
    };
    /** Sets `e` a pixel smaller until it fits (no smaller than LABEL_MIN); whether it still spills. */
    const shrink = (e: HTMLElement | null): boolean => {
      if (!e || e.getClientRects().length === 0) return false;
      let px = Number.parseFloat(getComputedStyle(e).fontSize);
      while (e.scrollWidth > e.clientWidth + 0.5 && px > LABEL_MIN) {
        px = Math.max(LABEL_MIN, Math.ceil(px) - 1);
        e.style.fontSize = `${px}px`;
      }
      return e.scrollWidth > e.clientWidth + 0.5;
    };
    if (hud.portrait()) {
      // cap38: upright, Undo (and Hint) wear a short word under the icon ("Atrás", "Pista"),
      // Larger text's size where it fits; one that won't fit its 44 px button at 12 px leaves the
      // icon alone (its name still says it). The words never change mid-battle, so they are
      // measured only when the screen, the text size, the language or the fonts do (no layout
      // read on every render).
      const doc = hud.controls.ownerDocument;
      const root = doc.documentElement;
      const key = [
        doc.defaultView?.innerWidth,
        doc.defaultView?.innerHeight,
        root.dataset.swText,
        root.lang,
        doc.fonts?.status,
        hint?.hidden,
        hud.controls.getClientRects().length,
      ].join(' ');
      if (key === uprightFit && uprightFor === pair[0]) return;
      uprightFit = key;
      uprightFor = pair[0] ?? null;
      reset();
      for (const b of pair)
        if (shrink(b.querySelector('.sw-ctl__cap'))) b.setAttribute('data-fit', 'icon');
      if (hint && shrink(hint.querySelector('.sw-ctl__lines')))
        hint.setAttribute('data-fit', 'icon');
      return;
    }
    uprightFit = '';
    reset();
    if (!hud.landscape()) return;
    let short = false;
    for (const e of labels) {
      if (e.getClientRects().length === 0) continue;
      let px = Number.parseFloat(getComputedStyle(e).fontSize);
      while (e.scrollWidth > e.clientWidth + 0.5 && px > LABEL_MIN) {
        px -= 1;
        e.style.fontSize = `${px}px`;
      }
      if (e.scrollWidth > e.clientWidth + 0.5 && !e.closest('.sw-ctl__hint')) short = true;
    }
    if (!short) return;
    // cap38: Undo's or Restart's full words won't fit (Spanish at 667 px): both show the icon
    // over a short word ("Atrás", "Repetir"), never ↶ and ↻ alone; only if even that won't fit
    // do they fall back to their icons.
    for (const b of pair) b.setAttribute('data-fit', 'short');
    let icons = false;
    for (const b of pair) if (shrink(b.querySelector('.sw-ctl__cap'))) icons = true;
    if (icons) for (const b of pair) b.setAttribute('data-fit', 'icon');
  }

  /**
   * title36 (panel23k-b #4: "MOVER / Toca una casilla" at 667x375, Spanish, Larger, its second
   * line cut at the button's foot, and set at 10 px). On a phone on its side Move's second line is
   * 12 px, and it goes when it won't fit the button: the coach line above says what to do.
   */
  function fitMove(): void {
    const move = hud.abilAct?.querySelector<HTMLElement>('.sw-abil__move');
    if (!move) return;
    move.removeAttribute('data-fit');
    if (!hud.landscape() || move.getClientRects().length === 0) return;
    const sub = move.querySelector<HTMLElement>('.sw-abtn__text');
    if (!sub?.textContent?.trim() || sub.getClientRects().length === 0) return;
    const m = move.getBoundingClientRect();
    const cs = getComputedStyle(move);
    const right = m.right - Number.parseFloat(cs.borderRightWidth) - 1;
    const bottom = m.bottom - Number.parseFloat(cs.borderBottomWidth);
    const r = sub.getBoundingClientRect();
    if (
      r.right > right + 0.5 ||
      r.bottom > bottom + 0.5 ||
      move.scrollWidth > move.clientWidth + 0.5 ||
      move.scrollHeight > move.clientHeight + 0.5
    )
      move.setAttribute('data-fit', 'name');
  }

  /**
   * fit34 (panel23i-b: "FIN DEL TURNO / 2 golpes a casas" at 667x375, Larger text, grew up out of
   * its 50 px slot and covered Hint whole). On a phone on its side End turn has a fixed slot at
   * the foot of the right column, and a two-line word over a two-line count needs more. The
   * button keeps its foot and grows up; Undo, Restart and Hint step up by as much, into the gap
   * the column keeps under the heroes' cards, so no button ever lies over another.
   */
  /** The gap the stepped-up row keeps under the heroes' cards. */
  const END_LIP = 4;
  function fitEnd(): void {
    const ctl = hud.controls;
    if (ctl.style.translate) ctl.style.translate = '';
    hud.end.removeAttribute('data-fit');
    if (!hud.landscape()) return;
    const shown = (e: Element): boolean => e.getClientRects().length > 0;
    const top = [hud.endFc, hud.endBtn, hud.confirmBtn].find(shown);
    const row = [...ctl.querySelectorAll('button')].filter(shown);
    if (!top || row.length === 0) return;
    const foot = Math.max(...row.map((e) => e.getBoundingClientRect().bottom));
    const over = (): number => foot - top.getBoundingClientRect().top;
    // Any overlap counts: the first battle's row sat 2 px into End turn's box (667x375, English).
    if (over() <= 0.5) return;
    const room = Math.floor(
      ctl.getBoundingClientRect().top - hud.units.getBoundingClientRect().bottom - END_LIP,
    );
    // No room to step that far up (640x360): the count under the word goes, as the readout line
    // already carries the forecast on a screen this short.
    if (over() > room) hud.end.setAttribute('data-fit', 'tight');
    const lift = Math.min(Math.ceil(over()), room);
    if (lift > 0) ctl.style.translate = `0 ${-lift}px`;
  }

  // polish32 (panel23h-a #1): the fit was judged only at a render, so a text size picked mid-battle
  // (or a face that loaded late) left it judged at the old size: the landscape card shed its
  // "Next" line at Larger and never took it back. It is judged again when either changes.
  const doc = typeof document === 'undefined' ? null : document;
  const root = doc?.documentElement;
  if (typeof MutationObserver !== 'undefined' && root) {
    const watch = new MutationObserver(() => {
      if (hud.disposed) watch.disconnect();
      else
        requestAnimationFrame(() => {
          if (hud.disposed) return;
          fitRail();
          fitLabels();
          fitEnd();
        });
    });
    watch.observe(root, { attributes: true, attributeFilter: ['data-sw-text', 'data-locale'] });
  }
  void doc?.fonts?.ready.then(() => {
    if (hud.disposed) return;
    fitRail();
    fitLabels();
    fitEnd();
  });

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

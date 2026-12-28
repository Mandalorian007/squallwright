/**
 * The top bar: the weather chip (Almanac card, now and next), the town chip (storm-glass, its
 * marks), the turn readout (count, boss tag, stars still in reach, the aim line), and the mute and
 * pause buttons. `renderAlmanac` and `renderGlass` draw them.
 */

import { h } from '@thunderclap-engine/engine/ui';
import { t } from '../../content/copy';
import type { AlmanacCard, BattleState } from '../../rules/types';
import { iconSvg, setGlyph, weatherGlyph } from '../glyphs';
import { nextWeather } from '../weather-next';
import {
  almanacBand,
  BOSS_TURN_WORDS,
  nextCardLine,
  TOWN_WORD,
  townWords,
  WEATHER_NAME,
  WEATHER_WHEN,
  weatherEffect,
  weatherShort,
} from '../words';
import { chipBand } from './copy';
import type { HudCore } from './core';
import { attr, flag, show, text } from './dom';

export function mountTopBar(hud: HudCore): void {
  hud.renderMute = renderMute;
  hud.cardName = cardName;
  hud.renderAlmanac = renderAlmanac;
  hud.renderGlass = renderGlass;

  // ---- Almanac ----
  const almGlyph = weatherGlyph(null);
  const almName = h('span', { class: 'sw-alm__name' });
  const almBand = h('span', { class: 'sw-alm__band' });
  const almFx = h('div', { class: 'sw-alm__fx' });
  hud.almShort = h('div', { class: 'sw-alm__short' });
  const almWhen = h('div', { class: 'sw-alm__when' }, WEATHER_WHEN);
  const almNext = h('div', { class: 'sw-alm__next' });
  // hud17 (casual 025, itb #10): portrait's one weather widget says now and next together,
  // "RAIN on puddles / → Next: Wind", where a badge and a separate "Next turn" chip disagreed.
  const almThenName = h('b', { class: 'sw-alm__then-name' });
  const almThen = h(
    'span',
    { class: 'sw-alm__then', 'data-testid': 'weather-next', hidden: true },
    // polish32: its own span, so a cramped card (Larger text beside the bonus pill) can drop the
    // word and keep "→ Frost".
    h('span', { class: 'sw-alm__then-label' }, `${t('hud.weather.nextLabel')} `),
    almThenName,
  );
  const almMore = h('div', { class: 'sw-alm__more' }, t('hud.weather.more'));
  hud.almanac = h(
    'button',
    {
      class: 'sw-hud sw-card sw-alm',
      type: 'button',
      'aria-label': t('hud.weather.card'),
      on: { click: () => hud.openAlmanac() },
    },
    h('span', { class: 'sw-label' }, t('hud.weather.label')),
    h(
      'div',
      { class: 'sw-alm__head' },
      almGlyph,
      h(
        'div',
        { class: 'sw-alm__titles' },
        h('span', { class: 'sw-alm__now' }, almName, almBand),
        almThen,
      ),
    ),
    almFx,
    hud.almShort,
    almWhen,
    almNext,
    almMore,
  );

  // ---- Storm-glass ----
  const glassNum = h('span', { class: 'sw-glass__num' });
  const glassMarks = h('div', { class: 'sw-glass__marks', 'aria-hidden': 'true' });
  hud.marks = [];
  hud.glass = h(
    'div',
    { class: 'sw-hud sw-card sw-glass', role: 'meter', 'aria-label': TOWN_WORD },
    // hearts18: the run's health is the town's (each house hit costs it 1), so it wears the
    // house icon and says "Town"; hearts are the heroes' alone (their portraits and plates).
    h('div', { class: 'sw-glass__row' }, iconSvg('house', 'sw-glass__house'), glassNum),
    h('span', { class: 'sw-label sw-glass__label' }, TOWN_WORD),
    glassMarks,
  );

  // ---- Turn and pause ----
  hud.turnCount = h('span', { class: 'sw-turn__count' });
  // Its own span so landscape's narrow box can stack it under the number (refine3 #10).
  hud.turnKind = h('span', { class: 'sw-turn__kind' }, BOSS_TURN_WORDS);
  hud.turnBoss = h(
    'span',
    { class: 'sw-turn__boss' },
    h('span', { class: 'sw-turn__dot' }, ' · '),
    hud.turnKind,
  );
  const turnNum = h('span', { class: 'sw-turn__num' }, hud.turnCount, hud.turnBoss);
  // A boss battle has no turn limit (rules: turnLimit 0), so its count is a bare number with the
  // fight's name beside it: "Turn 3 · Boss" (refine3 #10; "no rush" read as odd copy).
  // battles13: the one goal badge, in portrait: the stars still in reach (drawn by CSS, so the
  // slot's text stays "Turn 2/4"), over "Turn 2/4", over what to do now ("Hold the shore").
  hud.turnStars = [0, 1, 2].map(() => h('span', { class: 'sw-turn__star' }));
  const turnStarRow = h(
    'span',
    { class: 'sw-turn__stars', 'aria-hidden': 'true' },
    ...hud.turnStars,
  );
  hud.turnAim = h('span', { class: 'sw-turn__aim' });
  // fix26b (panel23d #4): nothing in the battle said Tempest was on (only the missing Hint).
  hud.turnLevel = h('span', { class: 'sw-turn__level', 'data-testid': 'level-tag', hidden: true });
  // depth24: the bonus goal (the third star) as a small chip: ★ its short words, then ✓ or ✕.
  // fix26a (panel23d #3): a button: it opens the bonus card (bonus-card.ts) with the whole goal.
  hud.turnBonus = h('button', {
    class: 'sw-chip sw-turn__bonus',
    type: 'button',
    'data-testid': 'bonus-chip',
    hidden: true,
  });
  hud.turnText = h(
    'span',
    { class: 'sw-turn__text' },
    turnStarRow,
    h(
      'span',
      { class: 'sw-turn__head' },
      h('span', { class: 'sw-turn__word' }, `${t('hud.turn.word')} `),
      turnNum,
    ),
    hud.turnBonus,
    hud.turnAim,
    hud.turnLevel,
  );
  const pauseBtn = h(
    'button',
    {
      class: 'sw-hb sw-hb--ghost',
      type: 'button',
      'aria-label': t('hud.pause.label'),
      on: { click: () => hud.openPause() },
    },
    iconSvg('pause'),
  );
  // Always reachable (beside pause): one tap mutes everything. Hidden with no audio handle.
  const muteBtn = h('button', {
    class: 'sw-hb sw-hb--ghost',
    type: 'button',
    'data-act': 'sound',
    on: {
      click: () => {
        if (!hud.audio) return;
        hud.audio.setMuted(!hud.audio.muted);
        renderMute();
      },
    },
  });
  let muteShown: boolean | null = null;
  function renderMute(): void {
    if (!hud.audio) {
      muteBtn.hidden = true;
      return;
    }
    if (hud.audio.muted === muteShown) return;
    muteShown = hud.audio.muted;
    muteBtn.replaceChildren(iconSvg(muteShown ? 'muted' : 'sound'));
    muteBtn.setAttribute('aria-label', muteShown ? t('hud.mute.off') : t('hud.mute.on'));
    muteBtn.setAttribute('aria-pressed', String(muteShown));
  }
  renderMute();
  hud.turn = h(
    'div',
    { class: 'sw-hud sw-turn' },
    hud.turnText,
    h('div', { class: 'sw-turn__btns' }, muteBtn, pauseBtn),
  );

  // ---- Rendering ----
  function cardName(c: AlmanacCard): string {
    return c.wide
      ? t('hud.weather.cardWide', { name: WEATHER_NAME[c.kind] })
      : WEATHER_NAME[c.kind];
  }

  function renderAlmanac(b: BattleState): void {
    const c = b.almanac.current;
    const key = c
      ? `${c.kind}|${c.wide}|${c.bands.join(',')}|${c.dir}|${c.marks.length}|${c.hide}`
      : 'none';
    if (key !== hud.cardKey) {
      if (hud.cardKey !== '') {
        hud.almanac.removeAttribute('data-flip');
        void hud.almanac.offsetWidth;
        hud.almanac.setAttribute('data-flip', '');
      }
      hud.cardKey = key;
      setGlyph(almGlyph, c?.kind ?? null);
    }
    // Before turn 1 (deploy) there is no card yet: one line says when the first comes.
    text(almName, c ? WEATHER_NAME[c.kind] : t('hud.weather.noneYet'));
    flag(hud.almanac, 'none', !c);
    // A wide card says so first, in one phrase (polish7: "The striped lines / · wide" broke
    // across lines in the narrow rail).
    text(almBand, c ? chipBand(c) : t('hud.weather.startsTurn1'));
    // The gust's words name who it moves this turn, from the end-turn forecast (qa 7).
    const fc = hud.forecastNow?.events;
    text(almFx, c ? weatherEffect(c, b, fc) : t('hud.weather.eachTurn'));
    text(hud.almShort, c ? weatherShort(c, b, fc) : '');
    show(hud.almShort, !!c);
    // No "Next" on the last turn of a timed battle (qa 14): no card follows it.
    // Only a wide next card is news; "New weather next turn" is every turn (uxa11y #18).
    const soon = c ? nextWeather(b) : null;
    const wide = c && b.almanac.wideNext ? nextCardLine(c, true, b) : null;
    const next = soon
      ? t(wide ? 'hud.weather.nextWide' : 'hud.weather.next', { name: WEATHER_NAME[soon] })
      : wide;
    text(almNext, next ?? '');
    show(almNext, !!next);
    text(almThenName, soon ? WEATHER_NAME[soon] : '');
    show(almThen, !!soon);
    attr(
      hud.almanac,
      'aria-label',
      c
        ? t('hud.weather.aria', {
            name: WEATHER_NAME[c.kind],
            band: almanacBand(c).toLowerCase(),
            next: soon ? ` ${t('hud.weather.next', { name: WEATHER_NAME[soon] })}` : '',
          })
        : t('hud.weather.label'),
    );
  }

  function renderGlass(b: BattleState): void {
    while (hud.marks.length < b.glassMax) {
      const m = h('span', { class: 'sw-glass__mark' });
      hud.marks.push(m);
      glassMarks.append(m);
    }
    // A won battle's glass is the run's, mended (critic C16: the panel said 3/7, this said 2/7).
    // A run's win that goes on to the reward screen holds the battle's glass through the banner:
    // the mend is the reward screen's to show ("Glass mended +1"; ux10, critic9: 7/7 early).
    const held =
      b.phase === 'won' && hud.game?.run && hud.game.run.stage !== 'reward'
        ? hud.game.run.glass
        : b.glass;
    const n = hud.glassShown < 0 ? held : hud.glassShown;
    // A previewed action that cracks the glass on Confirm (truth6): the marks it will take blink
    // hollow while the preview is up, from the same preview run as the readout's "Costs 1 glass".
    const cost =
      hud.glassShown < 0 && b.phase === 'player' && hud.action && hud.readMode() === 'action'
        ? Math.min(n, hud.action.glassCost)
        : 0;
    for (let i = 0; i < hud.marks.length; i++) {
      const m = hud.marks[i] as HTMLElement;
      show(m, i < b.glassMax);
      flag(m, 'on', i < n);
      flag(m, 'pending', i < n && i >= n - cost);
    }
    flag(hud.glass, 'pending', cost > 0);
    flag(hud.glass, 'empty', n <= 0);
    text(glassNum, cost > 0 ? `${n - cost}/${b.glassMax}` : `${n}/${b.glassMax}`);
    attr(hud.glass, 'aria-valuenow', String(n));
    attr(hud.glass, 'aria-valuemax', String(b.glassMax));
    attr(
      hud.glass,
      'aria-label',
      cost > 0
        ? t('hud.townCosts', { town: TOWN_WORD, cost, left: n - cost })
        : townWords(n, b.glassMax),
    );
  }
}

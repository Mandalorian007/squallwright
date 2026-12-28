/**
 * The battle result panel (`openResult`): won or lost, stars, the cause line, heroes down, and the
 * continue, retry and easy-retry buttons.
 */

import { h } from '@thunderclap-engine/engine/ui';
import { t } from '../../content/copy';
import { bonusStarAt } from '../../rules/goals';
import type { BattleState, GameState } from '../../rules/types';
import { iconSvg } from '../glyphs';
import { resultPanel } from '../words';
import { EASY_RETRY_WORDS } from './copy';
import type { HudCore } from './core';
import { starsShown } from './rules-read';
import type { HudExtra } from './types';

export function mountResult(hud: HudCore): void {
  hud.openResult = openResult;

  /**
   * The result panel, for a win and a loss: what the glass lost, what is left (after any mending
   * the run did, from `glassRestored`), houses saved, Drowned sunk, wrights hurt, and Continue.
   * Continue raises `{ kind: 'continue' }`: on a win the run goes on, on a loss it is over.
   */
  function openResult(
    outcome: 'won' | 'lost',
    reason: string,
    b: BattleState,
    state: GameState,
    mended: number,
    lastHits: number,
  ): void {
    hud.closePanel();
    const words = resultPanel(outcome, reason, b, state.run, mended, {
      lastHits,
      retry: hud.retryOffer,
    });
    const button = (label: string, extra: HudExtra, primary: boolean, testid: string) =>
      h(
        'button',
        {
          class: primary ? 'sw-hb sw-hb--primary' : 'sw-hb',
          type: 'button',
          'data-testid': testid,
          on: {
            click: () => {
              hud.closePanel();
              hud.emitExtra(extra);
            },
          },
        },
        label,
      );
    // D-030a: a loss that can be played again leads with the retry; the run's end (if this loss
    // can end it) comes second, then the title.
    const row = words.retry
      ? [
          button(words.retry, { kind: 'retry' }, true, 'result-retry'),
          // battles13: after a loss, the same battle with every wave halved (once is enough; the
          // tutorial's battle has no waves to halve).
          b.easy || hud.retryOffer !== 'always'
            ? null
            : button(EASY_RETRY_WORDS, { kind: 'retry', easy: true }, false, 'result-easy'),
          words.end ? button(words.end, { kind: 'continue' }, false, 'result-end-run') : null,
          button(t('hud.backToTitle'), { kind: 'quit' }, false, 'result-quit'),
        ]
      : [
          button(words.go, { kind: 'continue' }, true, 'result-continue'),
          button(t('hud.backToTitle'), { kind: 'quit' }, false, 'result-quit'),
        ];
    // D-032: a win shows its stars (1–3: battles13's `battleStars`, the run's own count), a
    // loss a warm "so close" face. Both lead the panel, big, over the words.
    const stars = outcome === 'won' ? starsShown(b) : 0;
    const bonusAt = outcome === 'won' ? bonusStarAt(b) : null;
    const crest =
      outcome === 'won'
        ? h(
            'div',
            {
              class: 'sw-result__stars',
              role: 'img',
              'aria-label': t('words.stars.aria', { n: stars }),
              'data-stars': String(stars),
            },
            ...[0, 1, 2].map((i) =>
              h(
                'span',
                {
                  class: 'sw-result__star',
                  ...(i < stars ? { 'data-on': '' } : {}),
                  // fix26a (#4): the bonus goal's star shimmers after its pop (carnival.ts).
                  ...(i < stars && i === bonusAt ? { 'data-bonus': '' } : {}),
                },
                iconSvg('star'),
              ),
            ),
          )
        : h(
            'div',
            {
              class: 'sw-result__crest',
              'aria-hidden': 'true',
              // The town spent: an empty house, never a full one over "0 / 10" (uxa11y #7).
              ...(b.glass <= 0 ? { 'data-empty': '' } : {}),
            },
            iconSvg('house'),
          );
    const content = h(
      'div',
      { class: 'sw-panel sw-result', 'data-outcome': outcome },
      crest,
      h('h2', { class: 'sw-panel__title' }, words.title),
      h('p', { class: 'sw-panel__note' }, words.note),
      h(
        'dl',
        { class: 'sw-panel__stats' },
        ...words.stats.flatMap((x) => [
          h('dt', {}, x.label),
          h('dd', x.tone ? { 'data-tone': x.tone } : {}, x.value),
        ]),
      ),
      words.good ? h('p', { class: 'sw-panel__good' }, words.good) : null,
      h(
        'p',
        {
          class: 'sw-panel__heroes',
          'data-testid': 'result-heroes',
          ...(words.heroes.hurt ? { 'data-hurt': '' } : {}),
        },
        h('span', { class: 'sw-panel__heart', 'aria-hidden': 'true' }, '\u2665'),
        words.heroes.text,
      ),
      words.foot ? h('p', { class: 'sw-panel__note' }, words.foot) : null,
      h('div', { class: 'sw-panel__row' }, ...row),
    );
    hud.panel = hud.ui.stack.push({
      content,
      label: words.title,
      // An alert dialog, so a screen reader speaks the result when it opens.
      role: 'alertdialog',
      modal: true,
      dismissible: false,
      className: 'sw-panel-host',
      onClose: () => {
        hud.panel = null;
      },
    });
    hud.render(); // the help line and the rail's hint step aside under the panel
  }
}

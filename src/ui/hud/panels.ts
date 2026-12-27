/**
 * Modal panels: `closePanel` and the weather card's sheet (`openAlmanac`).
 */

import { h } from '@thunderclap-engine/engine/ui';
import { t } from '../../content/copy';
import { weatherGlyph } from '../glyphs';
import { nextWeather } from '../weather-next';
import {
  bandLabel,
  nextCardLine,
  WEATHER_NAME,
  WEATHER_WHEN,
  weatherEffect,
  weatherTip,
} from '../words';
import type { HudCore } from './core';

export function mountPanels(hud: HudCore): void {
  hud.openAlmanac = openAlmanac;

  // ---- Panels ----
  hud.panel = null;
  hud.closePanel = () => {
    const p = hud.panel;
    hud.panel = null;
    if (p?.open) p.close();
  };

  function openAlmanac(): void {
    const b = hud.game?.battle;
    const card = b?.almanac.current ?? null;
    hud.closePanel();
    const soon = b && card ? nextWeather(b) : null;
    const wideLine = nextCardLine(card, b?.almanac.wideNext ?? false, b);
    const nextLine = soon
      ? t(wideLine?.includes('wide') ? 'hud.weather.nextTurnWide' : 'hud.weather.nextTurn', {
          name: WEATHER_NAME[soon],
        })
      : wideLine;
    const content = h(
      'div',
      { class: 'sw-panel' },
      h(
        'div',
        { class: 'sw-alm__head' },
        weatherGlyph(card?.kind ?? null),
        h(
          'div',
          { class: 'sw-alm__titles' },
          h('span', { class: 'sw-alm__name' }, card ? hud.cardName(card) : t('hud.weather.noCard')),
          h('span', { class: 'sw-alm__band' }, card ? bandLabel(card) : ''),
        ),
      ),
      h(
        'p',
        { class: 'sw-alm__fx' },
        card ? weatherEffect(card, b, hud.forecastNow?.events) : t('hud.weather.eachTurn'),
      ),
      h('p', { class: 'sw-panel__note' }, WEATHER_WHEN),
      card && weatherTip(card.kind)
        ? h(
            'p',
            { class: 'sw-panel__note' },
            t('hud.weather.tip', { tip: weatherTip(card.kind) ?? '' }),
          )
        : '',
      nextLine ? h('p', { class: 'sw-panel__note' }, nextLine) : '',
      h(
        'div',
        { class: 'sw-panel__row' },
        h(
          'button',
          { class: 'sw-hb', type: 'button', on: { click: hud.closePanel } },
          t('hud.close'),
        ),
      ),
    );
    hud.panel = hud.ui.stack.push({
      content,
      label: t('hud.weather.card'),
      modal: true,
      dismissible: true,
      closeOnBackdrop: true,
      className: 'sw-panel-host',
      onClose: () => {
        hud.panel = null;
      },
    });
  }
}

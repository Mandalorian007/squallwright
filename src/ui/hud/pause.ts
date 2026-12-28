/**
 * The pause sheet (`openPause`): speed 1×/2×, sound and volume sliders, Restart turn, How to play,
 * Settings, resume and quit.
 */

import { h } from '@thunderclap-engine/engine/ui';
import { loadContent } from '../../content';
import { t } from '../../content/copy';
import { partyFull } from '../../rules/difficulty';
import { openHowTo } from '../howto';
import { openSettings as openSettingsSheet } from '../settings';
import { UNDO_WORDS } from '../words';
import type { HudCore } from './core';
import type { HudBus } from './types';

export function mountPause(hud: HudCore): void {
  hud.openPause = openPause;

  function openPause(): void {
    hud.disarm();
    hud.emit({ kind: 'pause' });
    hud.closePanel();
    const one = h(
      'button',
      { class: 'sw-hb', type: 'button', 'aria-pressed': String(hud.speed === 1) },
      '1×',
    );
    const two = h(
      'button',
      { class: 'sw-hb', type: 'button', 'aria-pressed': String(hud.speed === 2) },
      '2×',
    );
    const pick = (s: 1 | 2) => {
      hud.saveSpeed(s);
      one.setAttribute('aria-pressed', String(s === 1));
      two.setAttribute('aria-pressed', String(s === 2));
      hud.emitExtra({ kind: 'speed', speed: s });
    };
    one.addEventListener('click', () => pick(1));
    two.addEventListener('click', () => pick(2));
    const resume = () => {
      hud.closePanel();
    };
    const sound: HTMLElement[] = [];
    const audio = hud.audio;
    if (audio) {
      // A switch, and it reads as one (uxa11y #17): "Sound" beside "On" or "Off", the state.
      const mute = h('button', {
        class: 'sw-hb sw-switch',
        type: 'button',
        role: 'switch',
        'aria-label': t('hud.pause.sound'),
      });
      const showMute = () => {
        mute.textContent = audio.muted ? t('hud.pause.off') : t('hud.pause.on');
        mute.setAttribute('aria-checked', String(!audio.muted));
        hud.renderMute();
      };
      mute.addEventListener('click', () => {
        audio.setMuted(!audio.muted);
        showMute();
      });
      showMute();
      sound.push(
        h(
          'div',
          { class: 'sw-seg' },
          h('span', { class: 'sw-seg__label' }, t('hud.pause.sound')),
          mute,
        ),
      );
      const buses: [HudBus, string][] = [
        ['master', t('hud.pause.volume')],
        ['music', t('hud.pause.music')],
        ['sfx', t('hud.pause.effects')],
      ];
      for (const [bus, label] of buses) {
        const input = h('input', {
          class: 'sw-vol',
          type: 'range',
          min: '0',
          max: '100',
          step: '5',
          value: String(Math.round(audio.volume(bus) * 100)),
          'aria-label': label,
        }) as HTMLInputElement;
        input.addEventListener('input', () => audio.setVolume(bus, Number(input.value) / 100));
        sound.push(
          h('label', { class: 'sw-seg' }, h('span', { class: 'sw-seg__label' }, label), input),
        );
      }
    }
    // hud13: upright phones keep the dock to Undo, Hint and End turn; Restart turn waits here,
    // one tap behind pause, where a rare big step back belongs.
    let restart: HTMLElement | string = '';
    if (hud.portrait() && hud.playing()) {
      const btn = h(
        'button',
        {
          class: 'sw-hb',
          type: 'button',
          'data-testid': 'pause-restart',
          'aria-label': `${UNDO_WORDS.restart}: ${UNDO_WORDS.restartTip}`,
          on: {
            click: () => {
              hud.closePanel();
              hud.disarm();
              hud.emit({ kind: 'rewind' });
            },
          },
        },
        UNDO_WORDS.restart,
      ) as HTMLButtonElement;
      btn.disabled = hud.rewindBtn.disabled;
      restart = btn;
    }
    const content = h(
      'div',
      { class: 'sw-panel' },
      h('h2', { class: 'sw-panel__title' }, t('hud.pause.title')),
      h(
        'div',
        { class: 'sw-pause' },
        h(
          'div',
          { class: 'sw-pause__col' },
          h(
            'div',
            { class: 'sw-seg' },
            h('span', { class: 'sw-seg__label' }, t('hud.pause.speed')),
            one,
            two,
          ),
          ...sound.slice(0, 1),
        ),
        sound.length > 1 ? h('div', { class: 'sw-pause__col' }, ...sound.slice(1)) : '',
      ),
      h(
        'div',
        { class: 'sw-panel__row' },
        h(
          'button',
          { class: 'sw-hb sw-hb--primary', type: 'button', on: { click: resume } },
          t('hud.pause.resume'),
        ),
        h(
          'button',
          {
            class: 'sw-hb',
            type: 'button',
            on: {
              click: () => {
                hud.closePanel();
                hud.emitExtra({ kind: 'quit' });
              },
            },
          },
          t('hud.backToTitle'),
        ),
        restart,
        // clarity: the how-to cards open over the pause panel and close back to it.
        h(
          'button',
          {
            class: 'sw-hb',
            type: 'button',
            'data-testid': 'pause-howto',
            on: {
              click: () =>
                openHowTo(hud.ui.stack, hud.floatHost.ownerDocument, loadContent().text.howto),
            },
          },
          t('hud.pause.howTo'),
        ),
        // settings20: the Settings sheet opens over the pause sheet and closes back to it.
        h(
          'button',
          {
            class: 'sw-hb',
            type: 'button',
            'data-testid': 'pause-settings',
            on: {
              click: () =>
                openSettingsSheet({
                  stack: hud.ui.stack,
                  doc: hud.floatHost.ownerDocument,
                  from: 'pause',
                  runSaved: !!hud.game?.run,
                  partyFull: !!hud.game?.run && partyFull(hud.game.run),
                }),
            },
          },
          t('hud.pause.settings'),
        ),
      ),
      h('p', { class: 'sw-panel__note' }, t('hud.pause.saves')),
    );
    hud.panel = hud.ui.stack.push({
      content,
      label: t('hud.pause.title'),
      modal: true,
      dismissible: true,
      className: 'sw-panel-host',
      onClose: (reason) => {
        hud.panel = null;
        if (reason !== undefined) hud.emitExtra({ kind: 'resume' });
      },
    });
  }
}

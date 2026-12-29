/**
 * Undo, Restart turn and Hint (the control row), why a switched-off one did nothing, and
 * `renderControls`.
 */

import { h } from '@thunderclap-engine/engine/ui';
import { t } from '../../content/copy';
import { FIRST_HERO } from '../../content/registry';
import type { BattleState } from '../../rules/types';
import { iconSvg } from '../glyphs';
import { isWright, UNDO_WORDS, WRIGHT_NAME } from '../words';
import type { HudCore } from './core';
import { disable, flag, show, text } from './dom';

export function mountControls(hud: HudCore): void {
  hud.renderControls = renderControls;

  // ---- Undo and rewind ----
  const undoSub = h('span', { class: 'sw-ctl__sub' }, t('hud.controls.move'));
  const rewindSub = h('span', { class: 'sw-ctl__sub' });
  const undoBtn = h(
    'button',
    {
      class: 'sw-hb',
      type: 'button',
      'aria-label': t('hud.controls.undo'),
      on: {
        click: () => {
          // D-032: the scene takes back the last action (assist.undoStep); the unit is a
          // preference for today's move undo.
          const u = hud.undoTarget() ?? (hud.canStepUndo() ? (hud.sel.unit ?? FIRST_HERO) : null);
          if (u) {
            hud.disarm();
            hud.emit({ kind: 'undoMove', unit: u });
          }
        },
      },
    },
    iconSvg('undo'),
    h('span', { class: 'sw-ctl__lines' }, UNDO_WORDS.label, undoSub),
    // cap38: the short word under the icon where the full one won't fit ("Atrás" in Spanish at
    // 667 px, and upright always), so ↶ never stands alone (hud/render.ts fitLabels).
    h('span', { class: 'sw-ctl__cap', 'aria-hidden': 'true' }, t('hud.controls.undoShort')),
  );
  hud.rewindBtn = h(
    'button',
    {
      class: 'sw-hb',
      type: 'button',
      'data-act': 'restart',
      'aria-label': `${UNDO_WORDS.restart}: ${UNDO_WORDS.restartTip}`,
      on: {
        click: () => {
          hud.disarm();
          hud.emit({ kind: 'rewind' });
        },
      },
    },
    iconSvg('restart'),
    // "Restart turn" in both orientations (hud5, uxa11y #15). D-032: unlimited, so no "1 left" counter.
    h(
      'span',
      { class: 'sw-ctl__lines' },
      h(
        'span',
        {},
        t('hud.controls.restart'),
        h('span', { class: 'sw-ctl__long' }, ` ${t('hud.controls.restartLong')}`),
      ),
      rewindSub,
    ),
    // cap38: ↻ alone read as "redo": its short word goes under it where the full one won't fit.
    h('span', { class: 'sw-ctl__cap', 'aria-hidden': 'true' }, t('hud.controls.restartShort')),
  );
  // D-032: the Hint slot. The help lane wires what a tap shows (the strong bot's next action);
  // the HUD only raises `{ kind: 'hint' }`.
  const hintBtn = h(
    'button',
    {
      class: 'sw-hb sw-ctl__hint',
      type: 'button',
      'data-action': 'hint',
      'aria-label': t('hud.controls.hint'),
      on: {
        click: () => {
          // hint37 (panel23l-a #2: after a double kill's ★ a Hint tap 3.6 s on found the button
          // switched off, the tap falling to the row): like a hero card (camera17), a tap while
          // the player's own action plays out is held and runs once it settles, never lost.
          if (hud.busy && hud.ownBusy) {
            hud.pressAfter = () => {
              if (hud.playing()) hud.emitExtra({ kind: 'hint' });
            };
            return;
          }
          if (hud.playing()) hud.emitExtra({ kind: 'hint' });
        },
      },
    },
    iconSvg('hint'),
    h('span', { class: 'sw-ctl__lines' }, t('hud.controls.hintWord')),
  );
  hud.controls = h('div', { class: 'sw-hud sw-ctl' }, undoBtn, hud.rewindBtn, hintBtn);
  // A switched-off button swallows its tap, so the row hears it instead (the buttons let it
  // through, see styles) and the help line says why nothing can be taken back.
  hud.controls.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('button')) return;
    const on = (el: HTMLElement): boolean => {
      const r = el.getBoundingClientRect();
      return (
        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
      );
    };
    const why = on(undoBtn) ? hud.whyNoUndo() : on(hud.rewindBtn) ? hud.whyNoRewind() : null;
    if (why === null) return;
    hud.ctlNote = why;
    hud.action = null;
    hud.actionPreview = null;
    hud.render();
    hud.nudge();
  });

  /** The battle is won or lost: every battle control is off and looks it (polish11). */
  hud.over = (b: BattleState | null): boolean => !!b && (b.phase === 'won' || b.phase === 'lost');

  function renderControls(b: BattleState): void {
    // Rewind read "1 left" under the win banner as if it could still be used (critic10).
    flag(hud.controls, 'over', hud.over(b));
    const step = hud.canStepUndo();
    disable(undoBtn, hud.undoTarget() === null && !step);
    const r = hud.canRewind();
    disable(hud.rewindBtn, !r);
    // D-032: unlimited, no "1 left" counter (the sub stays for layout, empty).
    text(rewindSub, '');
    const ut = hud.undoTarget();
    text(
      undoSub,
      step
        ? t('hud.controls.lastStep')
        : ut && isWright(ut)
          ? WRIGHT_NAME[ut]
          : t('hud.controls.move'),
    );
    // hint37: live through the player's own playback too (a press waits for the settle).
    disable(
      hintBtn,
      !hud.playing() && !(hud.busy && hud.ownBusy && hud.battle()?.phase === 'player'),
    );
    // depth24: Tempest plays without the Hint (its level line says so).
    show(hintBtn, b.difficulty !== 'tempest');
  }
}

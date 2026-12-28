/**
 * fix26a (panel23d #3): the bonus pill opens a small card. The pill is short ("★ Chasm drop 0/2");
 * the card says the whole goal, how far along it is, and that it is the battle's third star. A
 * chasm goal adds where the drops are (the board's rim never drops). Tap, Enter or Space opens and
 * closes it; Escape or a tap anywhere else closes it and gives focus back to the pill.
 */

import { h } from '@thunderclap-engine/engine/ui';
import { t } from '../../content/copy';
import { bonusCount } from '../../rules/bonus';
import { bonusChip } from '../../rules/goals';
import type { BattleState } from '../../rules/types';
import { bonusLine } from '../words';
import type { HudCore } from './core';
import { attr, show, text } from './dom';

/** Counting goals with more than one kill show "1 of 2 so far"; the others show their state. */
function progressOf(b: BattleState, outlook: 'track' | 'risk' | null): string {
  const p = b.bonus!;
  const state = bonusChip(b) ?? 'pending';
  const n = bonusCount(p);
  const counted = p.kind !== 'quick' && p.kind !== 'noHurt' && p.kind !== 'multiKill' && n > 1;
  const shown = state === 'pending' && outlook ? outlook : state;
  if (counted && state === 'pending') {
    const so = t('battle.bonus.card.progress', { count: Math.min(p.count, n), n });
    return outlook ? `${so} · ${t(`battle.bonus.outlook.${outlook}`)}` : so;
  }
  return t(`battle.bonus.state.${shown}`);
}

export function mountBonusCard(hud: HudCore): void {
  const pill = hud.turnBonus;
  const goal = h('p', { class: 'sw-bonus-card__goal', 'data-testid': 'bonus-card-goal' });
  const progress = h('p', {
    class: 'sw-bonus-card__progress',
    'data-testid': 'bonus-card-progress',
  });
  const where = h('p', { class: 'sw-bonus-card__where', 'data-testid': 'bonus-card-where' });
  const close = h(
    'button',
    { class: 'sw-bonus-card__close', type: 'button', 'aria-label': t('battle.bonus.card.close') },
    '✕',
  );
  const card = h(
    'div',
    {
      class: 'sw-bonus-card',
      id: 'sw-bonus-card',
      role: 'dialog',
      'aria-label': t('battle.bonus.card.title'),
      'data-testid': 'bonus-card',
      hidden: true,
    },
    h('div', { class: 'sw-bonus-card__title' }, `★ ${t('battle.bonus.card.title')}`),
    goal,
    progress,
    where,
    close,
  );
  attr(pill, 'aria-controls', 'sw-bonus-card');
  attr(pill, 'aria-expanded', 'false');
  hud.floatHost.append(card);
  // gap33b: the ★ outlook's live line (render.ts renderBonus fills it once per change).
  // guard35: only one ever: a line some earlier HUD left behind goes before this one comes.
  for (const old of hud.doc.querySelectorAll('[data-testid="bonus-say"]')) old.remove();
  hud.bonusSay = h('span', {
    class: 'sw-sr',
    role: 'status',
    'aria-live': 'polite',
    'data-testid': 'bonus-say',
  });
  hud.floatHost.append(hud.bonusSay);

  const isOpen = (): boolean => !card.hidden;
  function fill(): boolean {
    const b = hud.battle();
    if (!b?.bonus) return false;
    text(goal, bonusLine(b.bonus));
    text(progress, progressOf(b, hud.bonusOutlook));
    const w = b.bonus.kind === 'fallKill' ? t('battle.bonus.card.where.fallKill') : '';
    text(where, w);
    show(where, w !== '');
    attr(card, 'data-state', bonusChip(b));
    return true;
  }
  function open(): void {
    if (!fill()) return;
    show(card, true);
    attr(pill, 'aria-expanded', 'true');
    close.focus({ preventScroll: true });
  }
  function shut(refocus: boolean): void {
    if (!isOpen()) return;
    show(card, false);
    attr(pill, 'aria-expanded', 'false');
    if (refocus) pill.focus({ preventScroll: true });
  }

  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isOpen()) shut(true);
    else open();
  });
  close.addEventListener('click', (e) => {
    e.stopPropagation();
    shut(true);
  });
  card.addEventListener('pointerdown', (e) => e.stopPropagation());
  card.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    shut(true);
  });
  // A tap anywhere else closes it (it never eats that tap: the board still gets it).
  const outside = (e: Event): void => {
    if (!isOpen()) return;
    const at = e.target as Node | null;
    if (at && (card.contains(at) || pill.contains(at))) return;
    shut(false);
  };
  hud.doc.addEventListener('pointerdown', outside, true);
  hud.bonusCard = {
    refresh: () => {
      if (isOpen()) fill();
    },
    close: () => shut(false),
    dispose: () => {
      hud.doc.removeEventListener('pointerdown', outside, true);
      card.remove();
      // guard35: the live line is the battle's: it never outlives the HUD (onto the title).
      hud.bonusSay.remove();
    },
  };
}

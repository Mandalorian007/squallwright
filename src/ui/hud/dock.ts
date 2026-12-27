/**
 * The hero dock: one portrait card per wright (face, HP badge and pips, state, tick when done), its
 * tap to pick, and `renderUnits`, which draws them from the battle.
 */

import { h } from '@thunderclap-engine/engine/ui';
import { t } from '../../content/copy';
import type { BattleState, WrightId } from '../../rules/types';
import { iconSvg, type WrightFace, wrightFace } from '../glyphs';
import {
  ABILITY_NAME,
  UPGRADE_NAME,
  UPGRADE_WRIGHT,
  WRIGHT_ABILITIES,
  WRIGHT_COLOR,
  WRIGHT_IDS,
  WRIGHT_NAME,
  WRIGHT_ROLE,
} from '../words';
import type { HudCore } from './core';
import { attr, disable, flag, text } from './dom';
import type { WrightCard } from './types';

export function mountDock(hud: HudCore): void {
  hud.renderUnits = renderUnits;

  // ---- Wright cards ----
  hud.units = h('div', { class: 'sw-hud sw-units' });
  hud.cards = new Map<WrightId, WrightCard>();
  for (const id of WRIGHT_IDS) {
    const role = h('span', { class: 'sw-wcard__role' }, WRIGHT_ROLE[id]);
    const pips: HTMLElement[] = [];
    const hp = h('span', { class: 'sw-wcard__hp', 'aria-hidden': 'true' });
    for (let i = 0; i < 3; i++) {
      const p = h('span', { class: 'sw-pip' });
      pips.push(p);
      hp.append(p);
    }
    const state = h('span', { class: 'sw-wcard__state' });
    const kit = h('span', { class: 'sw-wcard__kit' });
    // flow15 (panel: an unlabelled green "3"): a heart and the number, so it reads as health.
    const hpVal = h('span', { class: 'sw-wcard__hpval' });
    const hpNum = h(
      'span',
      { class: 'sw-wcard__hpnum', 'aria-hidden': 'true' },
      h('span', { class: 'sw-wcard__heart' }, '\u2665'),
      hpVal,
    );
    // The round portrait (D-032): the hero's face, an HP badge, and a tick once it is done.
    const face = h(
      'span',
      { class: 'sw-wcard__face', 'aria-hidden': 'true' },
      wrightFace(id as WrightFace),
      hpNum,
      iconSvg('check', 'sw-wcard__tick'),
    );
    const el = h(
      'button',
      {
        class: 'sw-card sw-wcard',
        type: 'button',
        'data-wright': id,
        style: { '--sw-wright': WRIGHT_COLOR[id] },
        'aria-pressed': 'false',
        on: {
          pointerdown: hud.pointer,
          click: () => {
            if (!hud.game?.battle?.units.some((u) => u.id === id)) return;
            const pick = (): void => {
              hud.disarm();
              hud.emit({ kind: 'selectUnit', unit: id });
            };
            // camera17 (itb #6): a pick while the player's own action plays out runs once it
            // settles, never lost; during the Drowned's turn it waits for the player again.
            if (hud.busy) {
              if (hud.ownBusy) hud.pressAfter = pick;
              return;
            }
            pick();
          },
        },
      },
      face,
      h('span', { class: 'sw-wcard__name' }, WRIGHT_NAME[id], role),
      hp,
      state,
      h('span', {}),
      kit,
    );
    hud.cards.set(id, { el, role, hpNum: hpVal, pips, state, kit });
    hud.units.append(el);
  }

  function renderUnits(b: BattleState): void {
    // The next wright to point at (input3): the first that can still act, while the player holds
    // none, or one with nothing left.
    const held = hud.wright(hud.sel.unit);
    let next: WrightId | null = null;
    if (hud.playing() && !hud.busy && (!held || held.acted || held.frozen)) {
      for (const id of WRIGHT_IDS) {
        const u = b.units.find((x) => x.id === id);
        if (u && hud.canStill(u)) {
          next = id;
          break;
        }
      }
    }
    for (const id of WRIGHT_IDS) {
      const c = hud.cards.get(id) as WrightCard;
      // roster16: a hero who hasn't joined yet (the tutorial's first battles) has no card at all.
      const joined = !b.roster || b.roster.includes(id);
      // (Inline display: the card's own CSS sets display, which would beat a `hidden` attribute.)
      if (c.el.hidden === joined) {
        c.el.hidden = !joined;
        c.el.style.display = joined ? '' : 'none';
      }
      const u = b.units.find((x) => x.id === id) ?? null;
      const hp = u?.hp ?? 0;
      for (let i = 0; i < 3; i++) flag(c.pips[i] as HTMLElement, 'on', i < hp);
      text(c.hpNum, String(hp));
      let st: string;
      let state: string;
      if (!u) {
        st = t('hud.dock.down');
        state = 'down';
      } else if (u.frozen) {
        st = t('hud.dock.frozen');
        state = 'frozen';
      } else if (u.acted || (hud.playing() && !hud.canStill(u))) {
        // Nothing legal left (moved, and no ability has a target): done, as the headline says.
        st = t('hud.dock.done');
        state = 'done';
      } else if (u.moved) {
        st = t('hud.dock.canAct');
        state = 'moved';
      } else {
        st = t('hud.dock.ready');
        state = 'ready';
      }
      // flow23 (panel23 #10): the picked hero aiming an ability says so, not "Ready".
      const aiming = hud.sel.unit === id && hud.sel.ability ? hud.sel.ability : null;
      if (u && aiming && (state === 'ready' || state === 'moved'))
        st = t('hud.dock.aiming', {
          ability: ABILITY_NAME[aiming as keyof typeof ABILITY_NAME] ?? aiming,
        });
      text(c.state, st);
      // A hero back on the board (a rewind, the next battle) drops the going-down look.
      if (u) flag(c.el, 'downing', false);
      flag(c.state, 'ready', state === 'ready' || state === 'moved');
      attr(c.el, 'data-state', state);
      flag(c.el, 'next', id === next);
      attr(c.el, 'aria-pressed', String(hud.sel.unit === id));
      attr(
        c.el,
        'aria-label',
        t('hud.dock.aria', {
          name: WRIGHT_NAME[id],
          hp,
          max: u?.maxHp ?? 3,
          state: st.toLowerCase(),
        }),
      );
      // camera17: live during the player's own playback (a press waits for the settle).
      disable(c.el, !u || (hud.busy && !hud.ownBusy));
      const ups = b.upgrades.filter((x) => UPGRADE_WRIGHT[x] === id).map((x) => UPGRADE_NAME[x]);
      const kit = WRIGHT_ABILITIES[id].map((a) => ABILITY_NAME[a]).join(' · ');
      text(c.kit, ups.length ? `${kit} · ${ups.join(', ')}` : kit);
    }
  }
}

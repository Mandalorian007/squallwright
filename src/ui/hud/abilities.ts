/**
 * The ability rail and kit strip: the picked hero's ability buttons, Move, Cancel and Confirm, the
 * kit card over the button (portrait), the hero panel under the board, the help-line nudge, and
 * `renderAbilities` (what each button says, whether it is on, which is armed).
 */

import { h } from '@thunderclap-engine/engine/ui';
import { t } from '../../content/copy';
import type { AbilityId, BattleState, Unit, WrightId } from '../../rules/types';
import { abilityIcon, iconSvg, setIcon } from '../glyphs';
import { createHeroPanel } from '../hero-panel';
import { createKitStrip, type KitState } from '../kit-card';
import { HERO_PANEL_MIN } from '../layout';
import {
  bonusTag,
  heroDownLine,
  heroDowns,
  keepStar,
  outcomeChips,
  outcomeWords,
} from '../outcome';
import {
  ABILITY_NAME,
  ABILITY_SHORT,
  ABILITY_TEXT,
  abilityNeed,
  isWright,
  WRIGHT_ABILITIES,
  WRIGHT_COLOR,
  WRIGHT_IDS,
  WRIGHT_NAME,
} from '../words';
import {
  abilityStat,
  aimedShort,
  liveAbilityWords,
  liveHit,
  liveRange,
  statChips,
} from './ability-stats';
import { clickWord, tapText, whyNothing } from './copy';
import type { HudCore } from './core';
import { attr, disable, flag, show, text } from './dom';
import { aimsFoesOnlyNow } from './rules-read';
import type { AbilityButton, LineChip } from './types';

export function mountAbilities(hud: HudCore): void {
  hud.nudge = nudge;
  hud.renderAbilities = renderAbilities;

  // ---- Abilities ----
  const abilWho = h('div', { class: 'sw-abil__who' });
  const abilHint = h('div', { class: 'sw-abil__hint' }, t('hud.abil.tapHero'));
  hud.abilRow = h('div', { class: 'sw-abil__row' });
  hud.abilButtons = [];
  for (let i = 0; i < 2; i++) {
    const name = h('span', { class: 'sw-abtn__name' });
    const txt = h('span', { class: 'sw-abtn__text' });
    const stat = h('span', { class: 'sw-abtn__stat' });
    const tip = h('span', { class: 'sw-abtn__tip' });
    const ico = iconSvg('target', 'sw-abtn__ico');
    const num = h('span', { class: 'sw-abtn__num', 'aria-hidden': 'true' });
    const line = h('span', { class: 'sw-abtn__line', 'aria-hidden': 'true' });
    stat.hidden = true;
    tip.hidden = true;
    const b: AbilityButton = {
      el: h(
        'button',
        { class: 'sw-hb sw-abtn', type: 'button', 'aria-pressed': 'false' },
        ico,
        num,
        h('span', { class: 'sw-abtn__head' }, name, stat),
        txt,
        tip,
        line,
      ),
      name,
      text: txt,
      stat,
      tip,
      ico,
      num,
      line,
      lineKey: '',
      ability: null,
    };
    b.el.addEventListener('pointerdown', hud.pointer);
    b.el.addEventListener('click', () => {
      const u = hud.sel.unit;
      if (!u || !b.ability) return;
      hud.disarm();
      hud.emit({ kind: 'chooseAbility', unit: u, ability: b.ability });
    });
    // Hover previews are an extra for a mouse; a tap's preview comes from chooseAbility.
    b.el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' && hud.sel.unit && b.ability && !b.el.disabled) {
        hud.emit({ kind: 'hoverAbility', unit: hud.sel.unit, ability: b.ability });
      }
    });
    b.el.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && hud.sel.unit) {
        hud.emit({ kind: 'hoverAbility', unit: hud.sel.unit, ability: null });
      }
    });
    hud.abilButtons.push(b);
    hud.abilRow.append(b.el);
  }
  const cancelBtn = h(
    'button',
    {
      class: 'sw-hb sw-hb--ghost sw-abil__cancel',
      type: 'button',
      'aria-label': t('hud.abil.cancel'),
      on: { click: () => hud.emit({ kind: 'cancel' }) },
    },
    iconSvg('close'),
  );
  const cancelWord = h('span', { class: 'sw-abil__cancel-word' }, t('hud.abil.cancel'));
  cancelBtn.append(cancelWord);
  // Cancel sits in the head row beside the wright's name, so arming an ability never makes the
  // rail taller and the ability buttons stay under the thumb (critic P1-6).
  // Confirm does what the second tap on the tile does, for players who look for a button. It
  // takes the name's place in the head row, so it never pushes the ability buttons down.
  /** Under Confirm for an ability. D-032: abilities undo too now, so it no longer warns. */
  const confirmSub = h('span', { class: 'sw-abil__confirm-sub' }, t('hud.abil.canUndo'));
  hud.confirmBtn = h(
    'button',
    {
      class: 'sw-hb sw-hb--primary sw-abil__confirm',
      type: 'button',
      on: { click: () => hud.emitExtra({ kind: 'confirm' }) },
    },
    h('span', { class: 'sw-abil__confirm-word' }, t('hud.abil.confirm')),
    confirmSub,
  );
  hud.confirmBtn.hidden = true;
  // hud13: Confirm lives in End turn's slot (see `end`), so the screen has ONE gold button: End
  // turn, or Confirm while a target waits. Never two side by side.
  // Move is a choice like the abilities, so "what can I do" is one list of labelled buttons.
  const moveText = h('span', { class: 'sw-abtn__text' });
  const moveBtn = h(
    'button',
    {
      class: 'sw-hb sw-abil__move',
      type: 'button',
      'aria-pressed': 'false',
      on: { click: () => hud.emitExtra({ kind: 'move' }) },
    },
    iconSvg('move', 'sw-abtn__ico'),
    h('span', { class: 'sw-abtn__name' }, t('hud.abil.move')),
    moveText,
  );
  const abilHead = h('div', { class: 'sw-abil__head' }, abilWho);
  // One row for Move with Cancel always beside it. taps2 (critic-casual #7): Confirm never takes
  // Move's slot (the button under the thumb never changes meaning); it sits after the aimed
  // ability's panel, in the place the other ability steps out of while a target waits.
  hud.abilAct = h('div', { class: 'sw-abil__act' }, moveBtn, cancelBtn);
  hud.abilities = h(
    'div',
    { class: 'sw-hud sw-abil' },
    abilHead,
    abilHint,
    hud.abilAct,
    hud.abilRow,
  );
  // A switched-off button swallows its tap, so the rail hears it instead (the buttons let it
  // through, see styles) and asks the scene, which says why nothing can happen (input3).
  hud.abilities.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('button')) return;
    const on = (el: HTMLElement): boolean => {
      if (el.hidden) return false;
      const r = el.getBoundingClientRect();
      return (
        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
      );
    };
    if (moveBtn.hasAttribute('data-spent') && on(moveBtn)) {
      hud.emitExtra({ kind: 'move' });
      return;
    }
    for (const b of hud.abilButtons) {
      if (hud.sel.unit && b.ability && b.el.hasAttribute('data-empty') && on(b.el)) {
        hud.emit({ kind: 'chooseAbility', unit: hud.sel.unit, ability: b.ability });
        return;
      }
    }
    // Any other switched-off command (the wright has acted): the line above says who is next.
    if (on(moveBtn) || hud.abilButtons.some((b) => on(b.el))) nudge();
  });

  // clarity12: the kit strip over the ability button: what it does, a tiny card of it, and where
  // it works now. A tap on it aims the ability, as the button does.
  hud.kitStrip = createKitStrip(document, () => {
    const a = hud.abilButtons[0]?.ability;
    if (!hud.sel.unit || !a) return;
    hud.disarm();
    hud.emit({ kind: 'chooseAbility', unit: hud.sel.unit, ability: a });
  });

  // boardspace: the hero panel under the board (portrait): a chip tap picks, as the face does.
  hud.heroPanel = createHeroPanel(document, (id) => hud.cards.get(id)?.el.click(), HERO_PANEL_MIN);
  hud.heroRoom = -1;

  function nudge(): void {
    hud.readout.removeAttribute('data-nudge');
    // Reading the box restarts the animation when the attribute comes back.
    void hud.readout.offsetWidth;
    hud.readout.setAttribute('data-nudge', '');
  }

  /** Fill a card's portrait line with chips, rebuilt only when they change. */
  function setLine(btn: AbilityButton, chips: readonly LineChip[]): void {
    const key = chips.map((c) => `${c.icon}:${c.tone}:${c.text}`).join('|');
    if (key === btn.lineKey) return;
    btn.lineKey = key;
    btn.line.replaceChildren(
      ...chips.map((c) =>
        h(
          'span',
          { class: c.icon ? 'sw-chip' : 'sw-chip sw-chip--word', 'data-tone': c.tone },
          ...(c.icon ? [iconSvg(c.icon, 'sw-chip__ico')] : []),
          c.text,
        ),
      ),
    );
  }

  function renderAbilities(b: BattleState): void {
    const u = hud.wright(hud.sel.unit);
    const id = u && isWright(u.def) ? u.def : null;
    const list = id ? WRIGHT_ABILITIES[id] : [];
    const canAct = !!u && hud.playing() && !u.acted && !u.frozen;
    // The rail's own hint is a second help line: it steps aside while setHelp has one up.
    // Portrait: the commands have a row of their own, and the hint says what the row is for.
    const tall = hud.layout.formFactor === 'phone-portrait';
    // Deploy (hud4): a picked wright has no Move or abilities yet, only where to stand.
    const placing = hud.deploying() && !!id;
    const tapWord = clickWord(hud.lastPointer);
    text(
      abilHint,
      placing && id
        ? t('hud.abil.place', { tap: tapText(tapWord), who: WRIGHT_NAME[id] })
        : tall
          ? t('hud.abil.pickHero')
          : t('hud.abil.tapHero'),
    );
    // One help line at a time (refine3 #10, critic2: "Pick a hero…" stood under the cards while
    // the coach bar said something else). In portrait it shows only while the coach bar is empty.
    show(
      abilHint,
      placing ||
        (!id &&
          !hud.busy &&
          hud.bannerLeft <= 0 &&
          hud.panel === null &&
          (tall ? hud.playing() && hud.readMode() === 'none' : hud.readMode() !== 'help')),
    );
    const waiting = canAct && !hud.busy ? (hud.command?.confirm ?? null) : null;
    const canMove = canAct && (hud.command ? hud.command.canMove : !u?.moved);
    const moving = canMove && hud.sel.ability === null;
    // The commands wear the picked wright's colour band, as its card does (hud4).
    attr(hud.abilities, 'data-wright', id);
    if (id) hud.abilities.style.setProperty('--sw-wright', WRIGHT_COLOR[id]);
    show(abilWho, !!id && !placing);
    show(hud.abilAct, !!id && !placing);
    show(hud.confirmBtn, waiting !== null);
    show(moveBtn, true);
    // hud13 (onboard13): while a cue points at the ability ("Tap Gust"), Move does not wear the
    // pressed look: the one lit control must be the one the cue names. A lit tile still moves.
    const moveLit = moving && hud.hlPart !== 'abilities';
    attr(moveBtn, 'aria-pressed', String(moveLit));
    flag(moveBtn, 'aiming', moveLit);
    disable(moveBtn, !canMove);
    // A wright that could act but has no step left: a tap on Move still gets an answer from the
    // scene, through the rail (input3: no tap does nothing without a word).
    flag(moveBtn, 'spent', canAct && !canMove);
    // Two short words (polish7): "Tap a lit tile" wrapped and clipped at 844×390; the help line
    // over the board says the whole of it ("Hesper: tap a lit tile to move.").
    // While an ability is aimed, Move is just the way back to walking: no sub-line (refine2; it
    // read "Walk first", as if the aimed ability needed a walk).
    text(
      moveText,
      moving ? t('hud.abil.tapTile') : canMove ? '' : u?.moved ? t('hud.abil.moved') : '',
    );
    // Polish5 (critic4 #18): an ability that would do nothing is not a choice to confirm. The
    // button stays (the slot does not jump) but greys out and says why; the scene refuses a
    // second tap on the tile with a note, so no input path fires a no-effect ability.
    const noEffect =
      waiting !== null &&
      waiting !== 'move' &&
      hud.actionPreview !== null &&
      outcomeChips(b, hud.actionPreview.events, 1)[0]?.kind === 'none';
    // ally8: an aimed ability that would drop one of your own heroes says so in red, on the
    // panel and under Confirm, before the tap that does it (the board marks the hero too).
    const danger =
      waiting !== null && waiting !== 'move' && hud.actionPreview !== null && !hud.busy
        ? heroDownLine(
            heroDowns(b.units, hud.actionPreview.events),
            (u) => WRIGHT_NAME[u as WrightId] ?? u,
          )
        : null;
    disable(hud.confirmBtn, noEffect);
    flag(hud.confirmBtn, 'none', noEffect);
    flag(hud.confirmBtn, 'danger', danger !== null);
    text(confirmSub, noEffect ? t('hud.abil.noEffect') : (danger ?? t('hud.abil.canUndo')));
    if (waiting !== null) {
      attr(
        hud.confirmBtn,
        'aria-label',
        waiting === 'move'
          ? t('hud.abil.confirmMove')
          : t('hud.abil.confirmLabel', {
              name: ABILITY_NAME[waiting as AbilityId] ?? t('hud.abil.ability'),
              warn: danger ? `${t('hud.abil.warning', { what: danger })} ` : '',
            }),
      );
    }

    show(confirmSub, waiting !== null && waiting !== 'move');
    hud.heroPanel.update({
      // fix24a (N2): an open inspect card has the slot (a tile's tip is not a card).
      on:
        tall &&
        hud.playing() &&
        hud.panel === null &&
        (hud.insp.hidden === true || hud.tip !== null),
      battle: b,
      hero: placing ? null : id,
      unit: placing ? null : u,
      aiming: (hud.sel.ability as AbilityId | null) ?? null,
      waiting,
      events: waiting !== null && !hud.busy ? (hud.actionPreview?.events ?? null) : null,
      danger,
      canAct,
      canMove,
      ready: WRIGHT_IDS.filter((w) =>
        b.units.some((x) => x.id === w && !x.acted && !x.frozen && x.hp > 0),
      ),
    });
    if (id)
      text(
        abilWho,
        u?.acted
          ? t('hud.who.acted', { name: WRIGHT_NAME[id] })
          : u?.frozen
            ? t('hud.who.frozen', { name: WRIGHT_NAME[id] })
            : u && canAct && !hud.canStill(u)
              ? t('hud.who.done', { name: WRIGHT_NAME[id] })
              : !canAct
                ? WRIGHT_NAME[id]
                : hud.sel.ability !== null
                  ? t('hud.who.aiming', {
                      name: WRIGHT_NAME[id],
                      ability: ABILITY_NAME[hud.sel.ability as AbilityId] ?? '',
                    })
                  : canMove
                    ? t('hud.who.moveOrAct', { name: WRIGHT_NAME[id] })
                    : t('hud.who.canAct', { name: WRIGHT_NAME[id] }),
      );
    const armedNow = canAct && hud.sel.ability !== null;
    const mouse = clickWord(hud.lastPointer) === 'Click';
    for (let i = 0; i < hud.abilButtons.length; i++) {
      const btn = hud.abilButtons[i] as AbilityButton;
      const a = list[i] ?? null;
      btn.ability = a;
      show(btn.el, a !== null && !placing);
      if (!a || placing) continue;
      // Aiming: the chosen ability says so, and stays chosen when tapped again (critic2 C2).
      // Armed, the button is the ability's panel (input3): its numbers, what it does and what
      // to tap; once a target waits, who it touches, in the rules' own preview.
      const aiming = canAct && hud.sel.ability === a;
      const after = waiting === 'move' ? (hud.command?.afterMove ?? null) : null;
      const readyAfter = after?.includes(a);
      const empty =
        canAct && !aiming && !!hud.command && !(after ?? hud.command.usable).includes(a);
      const pending = aiming && !hud.busy && hud.actionPreview !== null;
      // rime1: it has targets, but none of them is a Drowned (Rime on your own Wren, Bolt on
      // empty sand). Say why before the player stalls, and point at the way out: walk first.
      const noFoe =
        canAct &&
        !empty &&
        after === null &&
        !!hud.command?.foes &&
        hud.command.usable.includes(a) &&
        !hud.command.foes.includes(a);
      const why = whyNothing(empty, noFoe, canMove);
      // fix25a (panel23c #4): what the aimed action does to the bonus goal ("Earns ★").
      const tag = pending ? bonusTag(b, hud.actionPreview?.state?.battle) : null;
      const outcome = pending
        ? [
            outcomeWords(b, hud.actionPreview?.events ?? [], a === 'draft' ? 'pulls' : 'pushes'),
            // fix26b: "Earns ★" wraps as one word (no lone ★ on its own line).
            tag ? keepStar(tag.text) : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : '';
      // The other ability steps aside while one is armed, and goes while a target waits.
      show(btn.el, !(armedNow && !aiming && waiting !== null));
      flag(btn.el, 'aside', armedNow && !aiming);
      text(btn.name, ABILITY_NAME[a]);
      setIcon(btn.ico, abilityIcon(a));
      btn.el.dataset.ability = a;
      const dmg = liveHit(a, b);
      text(btn.num, dmg > 0 ? String(dmg) : '');
      show(btn.num, dmg > 0);
      text(btn.stat, abilityStat(a, b));
      show(btn.stat, aiming);
      // Portrait's line 2 (refine3 #2, #8): what a waiting target does as chips, else one short
      // status, else the numbers as chips. Never a sentence, so never "…".
      // Each status is at most ~75 px of 14 px type: it fits the narrowest card (360 wide).
      // critic3 #8: "Walk first" read as if the ability needed a walk, but it works from here
      // when it has any target. No target here: "After move". Targets but no Drowned: "Use here".
      const status = pending
        ? null
        : empty
          ? canMove && !armedNow
            ? t('hud.abil.afterMove')
            : t('hud.abil.noTarget')
          : readyAfter
            ? t('hud.abil.afterMove')
            : why !== null && !aiming && !armedNow
              ? t('hud.abil.useHere')
              : null;
      const chips: LineChip[] = pending
        ? [
            ...outcomeChips(b, hud.actionPreview?.events ?? [], tag ? 1 : 2).map((c) => ({
              icon: c.icon,
              text: c.text,
              tone: c.tone,
            })),
            ...(tag ? [{ icon: null, text: tag.text, tone: tag.tone }] : []),
          ]
        : status !== null
          ? [{ icon: null, text: status, tone: 'plain' }]
          : statChips(a, b);
      setLine(btn, chips);
      const warn = pending ? danger : null;
      flag(btn.el, 'danger', warn !== null);
      text(
        btn.text,
        pending
          ? (warn ?? outcome)
          : empty
            ? // Aside (one line, polish7): the short word; the full need is in its label.
              armedNow
              ? t('hud.abil.noTargetHere')
              : (why ?? liveAbilityWords(a, abilityNeed(a), b))
            : readyAfter
              ? t('hud.abil.readyAfter')
              : why !== null && (aiming || !armedNow)
                ? why
                : aiming
                  ? aimedShort(a)
                  : hud.layout.formFactor === 'desktop' || hud.layout.formFactor === 'tablet'
                    ? liveAbilityWords(a, ABILITY_TEXT[a], b)
                    : ABILITY_SHORT[a],
      );
      text(
        btn.tip,
        !pending
          ? t('hud.abil.markedTile', { tap: tapText(mouse ? 'Click' : 'Tap') })
          : waiting !== null
            ? t('hud.abil.tapOrConfirm')
            : mouse
              ? t('hud.abil.clickCast')
              : t('hud.abil.tapCast'),
      );
      show(btn.tip, aiming);
      attr(btn.el, 'aria-pressed', String(hud.sel.ability === a));
      flag(btn.el, 'aiming', aiming);
      flag(btn.el, 'pending', pending);
      flag(btn.el, 'empty', empty);
      attr(
        btn.el,
        'aria-label',
        `${ABILITY_NAME[a]}: ${
          pending
            ? `${warn ? `${t('hud.abil.warning', { what: warn })} ` : ''}${outcome}. `
            : aiming
              ? `${t('hud.abil.aria.aiming')} `
              : empty
                ? `${t('hud.abil.aria.noTarget', { need: liveAbilityWords(a, abilityNeed(a), b) })} ${canMove ? `${t('hud.abil.aria.afterMove')} ` : ''}`
                : noFoe
                  ? `${canMove ? t('hud.abil.aria.noFoeMove') : t('hud.abil.aria.noFoe')} `
                  : ''
        }${liveAbilityWords(a, ABILITY_TEXT[a], b)}`,
      );
      // No target from here: off, but a tap still gets an answer through the rail (input3).
      disable(btn.el, !canAct || empty);
    }
    show(cancelBtn, !!id && !hud.busy);
    renderKit(b, u, id, list, canAct, canMove, waiting);
    void b;
  }

  /** clarity12: the kit strip for the picked hero (hidden with no hero, deploy and landscape). */
  function renderKit(
    b: BattleState,
    u: Unit | null,
    id: WrightId | null,
    list: readonly AbilityId[],
    canAct: boolean,
    canMove: boolean,
    waiting: string | null,
  ): void {
    const a = list[0] ?? null;
    // Phone landscape has no room for it (layout gives it none): gone, not just hidden.
    flag(hud.kitStrip.el, 'gone', hud.layout.formFactor === 'phone-landscape');
    const on =
      !!u &&
      !!id &&
      !!a &&
      hud.playing() &&
      !hud.deploying() &&
      hud.layout.formFactor !== 'phone-landscape';
    if (!on || !a || !id || !u) {
      hud.kitStrip.update({
        hero: null,
        ability: null,
        live: { hit: 0, min: 0, max: 0 },
        state: { kind: 'none' },
        battle: b,
        tap: 'Tap',
      });
      return;
    }
    const r = liveRange(a, b) ?? { min: 0, max: 0 };
    const usable = hud.command ? hud.command.usable.includes(a) : true;
    const foe = hud.command?.foes ? hud.command.foes.includes(a) : true;
    const state: KitState = !canAct
      ? {
          kind: 'done',
          why: u.acted
            ? t('hud.abil.acted', { who: WRIGHT_NAME[id] })
            : u.frozen
              ? t('hud.abil.frozen', { who: WRIGHT_NAME[id] })
              : '',
        }
      : waiting !== null && waiting !== 'move'
        ? { kind: 'waiting' }
        : hud.sel.ability === a
          ? { kind: 'aiming', foesOnly: aimsFoesOnlyNow(hud.game, id, a) }
          : !hud.command
            ? { kind: 'none' }
            : !usable
              ? { kind: 'empty', canMove }
              : !foe
                ? { kind: 'noFoe', canMove }
                : hud.command.peek != null && hud.command.peek > 0
                  ? { kind: 'targets', n: hud.command.peek }
                  : { kind: 'none' };
    hud.kitStrip.update({
      hero: id,
      ability: a,
      live: { hit: liveHit(a, b), min: r.min, max: r.max },
      state,
      battle: b,
      tap: clickWord(hud.lastPointer),
    });
  }
}

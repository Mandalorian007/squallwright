/**
 * The inspect card: what a tapped tile, Drowned, hero or boss is and does (`inspect`), its HP
 * meter and "More" rules, and `readAction`, which reads an action preview for the readout.
 */

import { h } from '@thunderclap-engine/engine/ui';
import type { UiTagId } from '../../content';
import { t } from '../../content/copy';
import type { Pick } from '../../game/view';
import { SHATTER_BONUS } from '../../rules/damage';
import { SPAWN_BLOCK_DAMAGE } from '../../rules/drowned';
import type {
  AbilityId,
  AlmanacCard,
  BattleState,
  GameState,
  Preview,
  Unit,
} from '../../rules/types';
import { type Readout, readPreview } from '../readout';
import {
  ABILITY_NAME,
  ABILITY_TEXT,
  armorWords,
  coldNote,
  drownedNote,
  healthWords,
  intentWords,
  isBossDef,
  isWright,
  tagWords,
  tileAt,
  tileWords,
  UPGRADE_NAME,
  UPGRADE_TEXT,
  UPGRADE_WRIGHT,
  unitName,
  unitTags,
  WEATHER_NAME,
  WRIGHT_ABILITIES,
  WRIGHT_COLOR,
  WRIGHT_ROLE,
} from '../words';
import { liveAbilityWords } from './ability-stats';
import { bossWeakSpot } from './copy';
import type { HudCore } from './core';
import { attr, show, text } from './dom';
import { forecastAfter, noActAfter } from './rules-read';

export function mountInspect(hud: HudCore): void {
  // fix24a (panel23b N2): in portrait the inspect card and the hero panel share one slot, the
  // board's foot. A unit's card opened over a picked hero drew under the hero panel's words, both
  // showing. Now the card takes the slot while it is open (the hero panel steps aside, see
  // `abilities.ts`), and the panel comes back when it closes: one card in the slot at a time.
  let cardWas = false;
  hud.inspect = (target, state, at) => {
    inspect(target, state, at);
    const card = !hud.insp.hidden && !hud.tip;
    if (card !== cardWas) {
      cardWas = card;
      hud.render();
    }
  };
  hud.readAction = readAction;

  const inspName = h('div', { class: 'sw-insp__name' });
  const inspMeta = h('div', { class: 'sw-insp__meta' });
  // A boss's health: one pip per point, the wounded line marked (R-12.x.0). A meter for readers.
  const inspHp = h('div', {
    class: 'sw-insp__hp',
    role: 'meter',
    'aria-valuemin': '0',
    hidden: true,
  });
  const inspTags = h('div', { class: 'sw-insp__tags', hidden: true });
  const inspLines = h('div', { class: 'sw-insp__lines' });
  // hud17 (casual 101): a boss card reads three short lines (what it does, its weak spot, how to
  // beat it); its other rules wait behind "More", the one live control on the card.
  const inspMore = h('div', { class: 'sw-insp__lines sw-insp__more', hidden: true });
  const inspMoreBtn = h(
    'button',
    {
      class: 'sw-insp__morebtn',
      type: 'button',
      hidden: true,
      'aria-expanded': 'false',
      on: {
        click: (e: Event) => {
          e.stopPropagation();
          const open = inspMore.hidden === true;
          show(inspMore, open);
          text(inspMoreBtn, open ? t('hud.insp.less') : t('hud.insp.more'));
          attr(inspMoreBtn, 'aria-expanded', String(open));
          hud.placeInspect();
        },
      },
    },
    t('hud.insp.more'),
  );
  hud.insp = h(
    'div',
    { class: 'sw-float sw-card sw-insp', hidden: true },
    inspName,
    inspMeta,
    inspHp,
    inspTags,
    inspLines,
    inspMore,
    inspMoreBtn,
  );
  hud.floatHost.append(hud.banner, hud.insp, hud.heroPanel.el);

  // ---- Inspect ----
  function inspect(
    target: Pick | null,
    state: GameState,
    at?: { x: number; y: number } | null,
  ): void {
    const b = state.battle;
    if (
      target?.kind === 'tile' &&
      !at &&
      !hud.tip &&
      hud.tipGone?.x === target.x &&
      hud.tipGone.y === target.y
    ) {
      return;
    }
    if (hud.tipTimer !== null) clearTimeout(hud.tipTimer);
    hud.tipTimer = null;
    const keepAt =
      hud.tip && target?.kind === 'tile' && hud.tip.x === target.x && hud.tip.y === target.y;
    hud.tip =
      target?.kind === 'tile'
        ? { x: target.x, y: target.y, at: at ?? (keepAt ? hud.tip!.at : null) }
        : null;
    if (at || !target) hud.tipGone = null;
    attr(hud.insp, 'data-tip', hud.tip ? '' : null);
    attr(hud.insp, 'data-below', null);
    if (!target || !b) {
      show(hud.insp, false);
      return;
    }
    // `tag`: a boss rule, in muted words. `tip`: a chip's meaning spelled out, dropped where the
    // card has no room (phone landscape), where the chip itself names it.
    const lines: {
      text: string;
      intent?: boolean;
      upgrade?: boolean;
      tag?: boolean;
      tip?: boolean;
      /** Behind "More" (a boss's rules past its three lines). */
      more?: boolean;
    }[] = [];
    let tags: readonly UiTagId[] = [];
    let bossCard = false;
    attr(hud.insp, 'data-wright', null);
    show(inspHp, false);
    if (target.kind === 'unit') {
      const u = b.units.find((x) => x.id === target.unit);
      if (!u) {
        show(hud.insp, false);
        return;
      }
      text(inspName, unitName(u.def));
      if (isWright(u.def)) {
        const id = u.def;
        attr(hud.insp, 'data-wright', id);
        hud.insp.style.setProperty('--sw-wright', WRIGHT_COLOR[id]);
        text(inspMeta, t('hud.insp.heroMeta', { role: WRIGHT_ROLE[id], hp: u.hp, max: u.maxHp }));
        for (const a of WRIGHT_ABILITIES[id])
          lines.push({ text: `${ABILITY_NAME[a]}: ${liveAbilityWords(a, ABILITY_TEXT[a], b)}` });
        for (const up of b.upgrades)
          if (UPGRADE_WRIGHT[up] === id)
            lines.push({ text: `${UPGRADE_NAME[up]}: ${UPGRADE_TEXT[up]}`, upgrade: true });
        if (u.frozen)
          lines.push({
            text: t('hud.insp.heroFrozen', {
              when: u.iceHolds ? t('hud.insp.staysFrozen') : t('hud.insp.thaws'),
            }),
          });
      } else {
        const order =
          u.order > 0 && !u.submerged ? ` · ${t('hud.insp.acts', { rank: actRank(b, u) })}` : '';
        const boss = isBossDef(u.def);
        const hp = healthWords(u);
        text(inspMeta, `${boss ? t('hud.insp.boss') : t('hud.insp.drowned')} · ${hp.text}${order}`);
        if (boss) showHp(hp);
        tags = unitTags(u);
        lines.push({ text: intentWords(b, u, u.intent), intent: true });
        // hud17: a boss says what it does (above), its weak spot and how to beat it; the rest is
        // behind "More". A regular Drowned keeps its full card (it has only a line or two).
        const more = boss;
        bossCard = boss;
        const rest: typeof lines = [];
        if (u.mired)
          rest.push({
            text: u.def === 'dredger' ? t('hud.insp.jammedDig') : t('hud.insp.jammed'),
          });
        // bosses14: the dive, said once on the card (no new chip or layer).
        if (u.submerged) rest.push({ text: t('hud.insp.underWater') });
        else if (boss && b.dive?.state === 'ready')
          rest.push({
            text: t('hud.insp.dive', { n: b.dive.calls }),
            tag: true,
          });
        if (u.frozen)
          rest.push({
            text: t('hud.insp.foeFrozen', { damage: SHATTER_BONUS }),
          });
        for (const tag of tags) rest.push({ text: tagWords(tag).tip, tag: true, tip: true });
        const armor = armorWords(u.def);
        if (armor) rest.push({ text: armor, tag: true });
        const cold = coldNote(u.def);
        if (cold) rest.push({ text: cold, tag: true });
        const note = drownedNote(u.def);
        if (!more) {
          lines.push(...rest);
          if (note) lines.push({ text: note });
        } else {
          // Under water outranks everything: it can't be hurt now.
          const weak = u.submerged ? t('hud.insp.underWater') : bossWeakSpot(u.def, tags);
          if (weak) lines.push({ text: weak, tag: true });
          if (note) lines.push({ text: t('hud.insp.beatIt', { note }) });
          for (const r of rest) if (r.text !== weak) lines.push({ ...r, more: true });
        }
      }
    } else {
      const tile = tileAt(b, target.x, target.y);
      if (!tile) {
        show(hud.insp, false);
        return;
      }
      const w = tileWords(tile);
      text(inspName, w.name);
      // clarity (critic C11): no "Row 4 · column 2"; nothing on the board is numbered.
      text(inspMeta, t('hud.insp.ground'));
      lines.push({ text: w.text });
      const c = b.almanac.current;
      if (c && hitsTile(c, target.x, target.y)) {
        lines.push({ text: t('hud.insp.weatherHits', { name: WEATHER_NAME[c.kind] }) });
      }
      const s = b.spawns.find((m) => m.x === target.x && m.y === target.y && !m.hidden);
      if (s)
        lines.push({
          text: t('hud.insp.rises', {
            who: unitName(s.def).toLowerCase(),
            damage: SPAWN_BLOCK_DAMAGE,
          }),
          intent: true,
        });
    }
    const line = (l: (typeof lines)[number]) =>
      h(
        'div',
        {
          class: 'sw-insp__line',
          'data-intent': l.intent ? '' : null,
          'data-upgrade': l.upgrade ? '' : null,
          'data-tag': l.tag ? '' : null,
          'data-tip': l.tip ? '' : null,
        },
        l.text,
      );
    const extra = lines.filter((l) => l.more);
    inspMore.replaceChildren(...extra.map(line));
    show(inspMore, false);
    show(inspMoreBtn, extra.length > 0);
    text(inspMoreBtn, t('hud.insp.more'));
    attr(inspMoreBtn, 'aria-expanded', 'false');
    inspLines.replaceChildren(...lines.filter((l) => !l.more).map(line));
    inspTags.replaceChildren(
      ...tags.map((tag) => {
        const w = tagWords(tag);
        return h('span', { class: 'sw-insp__tag', 'data-tag': tag, title: w.tip }, w.label);
      }),
    );
    // hud17: a boss's tags are its weak spot line and its "More"; the chips go (casual 101).
    show(inspTags, tags.length > 0 && !bossCard);
    show(hud.insp, true);
    hud.placeInspect();
    if (hud.tip) hud.tipTimer = setTimeout(hud.dropTip, hud.TIP_MS);
  }

  /** Fill the boss health pips: kept, lost, and a mark after the wounded line. */
  function showHp(hp: ReturnType<typeof healthWords>): void {
    const pips: HTMLElement[] = [];
    for (let i = 0; i < hp.maxHp; i++) {
      pips.push(
        h('span', {
          class: 'sw-insp__pip',
          'data-on': i < hp.hp ? '' : null,
          'data-line': hp.woundedAt !== null && i === hp.woundedAt - 1 ? '' : null,
        }),
      );
    }
    inspHp.replaceChildren(...pips);
    attr(inspHp, 'aria-valuemax', String(hp.maxHp));
    attr(inspHp, 'aria-valuenow', String(hp.hp));
    attr(inspHp, 'aria-label', t('hud.insp.health', { hp: hp.text }));
    attr(inspHp, 'data-wounded', hp.wounded ? '' : null);
    show(inspHp, true);
  }

  function actRank(b: BattleState, u: Unit): string {
    let n = 1;
    for (const o of b.units) if (o.side === 'drowned' && o.order > 0 && o.order < u.order) n++;
    const s =
      n % 10 === 1 && n !== 11
        ? 'st'
        : n % 10 === 2 && n !== 12
          ? 'nd'
          : n % 10 === 3 && n !== 13
            ? 'rd'
            : 'th';
    return `${n}${s}`;
  }

  function hitsTile(c: AlmanacCard, x: number, y: number): boolean {
    if (c.kind === 'squall') return c.marks.some((m) => m.x === x && m.y === y);
    if (c.axis === 'row') return c.bands.includes(y);
    if (c.axis === 'col') return c.bands.includes(x);
    return false;
  }

  /** An action preview, read against the end-turn forecast it changes. */
  function readAction(p: Preview): Readout {
    const a = hud.sel.ability as AbilityId | null;
    const what = (a && ABILITY_NAME[a]) || 'move';
    const before = hud.forecastNow;
    const after = before && p.state.battle?.phase === 'player' ? forecastAfter(p) : null;
    const ctx = {
      what: what.toLowerCase(),
      before,
      after,
      glassNow: hud.game?.battle?.glass,
      bonusFrom: hud.game?.battle ?? null,
    };
    const r = readPreview(p, false, ctx);
    const stuck = a ? null : noActAfter(p, hud.sel.unit ?? null);
    if (!stuck) return r;
    return {
      ...r,
      parts: [...r.parts, { text: stuck, tone: 'bad' }],
      text: `${r.text} · ${stuck}`,
    };
  }
}

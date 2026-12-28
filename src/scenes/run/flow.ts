/**
 * The screens between battles (R-14, D-013, D-014), as one DOM overlay in the overlay's panels
 * layer: choose a region, the reward after a win, the guild record page after a region boss,
 * spending a charge core, and the run's end, won or lost. A progress strip runs along the top of
 * each: region, battle N of 3, the storm-glass and the cores.
 *
 * It draws whatever stage `show(state)` is given and dispatches run actions through the
 * controller (never the rules). After each dispatch it redraws from the controller's new state
 * and tells `onAction` listeners, so the caller can open the battle when the stage is `battle`.
 * For the `battle` stage (or any stage it doesn't know) it hides.
 *
 * Every choice is two taps (D-012): the first picks and shows what it does, the second (the
 * lamp button) commits. Only the actions in `controller.legal()` are offered, and a legal run
 * action this file has no card for still gets a plain button, so a newer rules build never
 * strands the player.
 */

import { sting } from '../../audio/stings';
import { type ContentPack, finalPage, resultLine } from '../../content';
import { t, tx } from '../../content/copy';
import { heroMap, WRIGHT_IDS } from '../../content/registry';
import type { Controller } from '../../game/controller';
import type { SwCtx } from '../../game/engine';
import { readSettings } from '../../game/settings';
import { regionStars, starsOf, starText, starTotal } from '../../game/stars';
import { celebrate } from '../../render/floaters';
import {
  battleGoals,
  battleStars,
  bonusStarAt,
  nextBattleTakesLevel,
  partyFull,
  starsFor,
} from '../../rules';
import { GROUNDED_REACH, HEADWIND_IMPACT } from '../../rules/abilities';
import type {
  Action,
  GameEvent,
  GameState,
  RegionId,
  UpgradeId,
  WrightId,
} from '../../rules/types';
import { discordUi } from '../../stormwatch/ui';
import { type IconName, iconSvg, weatherGlyph, wrightFace } from '../../ui/glyphs';
import { type OneMoreView, oneMoreCard } from '../../ui/one-more';
import { openSettings } from '../../ui/settings';
import {
  bonusLine,
  bossName,
  heroHealth,
  heroHealthLine,
  lossCause,
  starWords,
  TOWN_WORD,
  townWords,
} from '../../ui/words';
import { ensureRunStyles } from './styles';
import {
  actionWords,
  coreChoicesOf,
  housesLine,
  lostReason,
  mendWhy,
  progressOf,
  type RegionView,
  type RoadView,
  regionsOf,
  rewardOf,
  roadOf,
  type Screen,
  screenOf,
  totalsOf,
  UNLOCK_PIPS_MAX,
  unlockWords,
} from './view';

/** The run-win beat (critic3 #10): the heroes and confetti before the stats card fades in. */
export const WIN_BEAT_MS = 900;

/** Each hero's upgrades wear their ability's icon (refine1, critic #10). */
const WRIGHT_ICON: Record<string, IconName> = { wren: 'bolt', osric: 'gust', hesper: 'rime' };

/**
 * Each upgrade's effect in about six words, for its card (text.json `flow.upgradeShort`); the
 * full text is the card's title. An upgrade with no short line shows its full text.
 */
const upgradeShort = (id: string, c: ContentPack): string | undefined => {
  const key = `flow.upgradeShort.${id}`;
  // The upgraded number comes from the rules, so a balance change rewrites the card (polish22).
  const n =
    id === 'grounded'
      ? (c.abilities.bolt?.maxRange ?? 0) + GROUNDED_REACH
      : id === 'headwind'
        ? (c.abilities.gust?.damage ?? 0) + HEADWIND_IMPACT
        : 0;
  const s = tx(key, { n });
  return s === key ? undefined : s;
};

/** What the flow needs from the game. */
export interface RunFlowDeps {
  /** The one controller: the flow dispatches run actions through it and reads `legal()`. */
  controller: Controller;
  /** The content pack the rules were made with (names, blurbs, decks, upgrade words). */
  content: ContentPack;
  /** "New run" on the end screens. Absent: the button is not shown. */
  onNewRun?(): void;
  /** "Title" on the end screens. Absent: the button is not shown. */
  onQuit?(): void;
  /**
   * D-030b: houses hit in the turn that lost the run's last battle. With it the lost screen says
   * the battle's own cause line (as its loss panel did); absent (a resumed end screen), the
   * reason's general words.
   */
  lastHits?: number;
  /**
   * depth24: the next star unlock not yet earned, and the record's stars toward it ("★ 14/15 to
   * unlock Dusk hero colours"). Absent or null: no line (all earned, bots, situations).
   */
  /**
   * fix30a (panel23f-a #4: Tempest picked from a reward's nudge, yet the next battle was Squall):
   * the run as it should start its next step, with the level now in Settings. Called before each
   * step; absent (bots, situations), the run keeps its level.
   */
  level?(g: GameState): GameState;
  unlockNext?(): {
    got: number;
    need: number;
    name: string;
    /** feel27: the meter's pips (game/unlocks `unlockMeter`); absent: the line alone. */
    pips?: number;
    lit?: number;
    fresh?: number;
  } | null;
  /**
   * hook28: the one next step for the end screens (the cheapest star still to earn, a tap
   * replays that battle). Absent or null: no card (nothing to replay, bots, situations).
   */
  oneMore?(): OneMoreView | null;
  onOneMore?(mapId: string): void;
}

export type RunActionListener = (action: Action, events: GameEvent[], state: GameState) => void;

export interface RunFlow {
  /** Draw the screen for `state.run.stage` (hidden for `battle`). Call after any outside change. */
  show(state: GameState): void;
  /** Called after each run action this flow dispatched. Returns an unsubscribe. */
  onAction(fn: RunActionListener): () => void;
  /** Press the screen's primary (lamp) button, if it is enabled: Enter / Space. */
  confirm(): void;
  /** The screen showing now ('battle' when hidden). */
  readonly screen: Screen;
  /** The overlay root, for tests. */
  readonly el: HTMLElement;
  dispose(): void;
}

/** Wright identity stripes (design.md "The last three wrights"); never a light. */
const WRIGHT_COLOR: Readonly<Record<WrightId, string>> = heroMap((h) => h.color.pale);

const SVG_NS = 'http://www.w3.org/2000/svg';

export function createRunFlow(ctx: Pick<SwCtx, 'ui'>, deps: RunFlowDeps): RunFlow {
  const { controller: ctl, content } = deps;
  const doc = ctx.ui.layers.panels.ownerDocument;
  ensureRunStyles(doc);
  ensureStarStyles(doc);
  const root = doc.createElement('section');
  root.className = 'sw-screen sw-run';
  root.dataset.testid = 'run';
  root.hidden = true;
  ctx.ui.layers.panels.append(root);

  const listeners = new Set<RunActionListener>();
  let screen: Screen = 'battle';
  let primary: HTMLButtonElement | null = null;
  /** Local, per-screen picks (the first of two taps). Reset whenever the stage changes. */
  let pickedRegion: RegionId | null = null;
  let pickedCore: string | null = null;
  /** Cores held when this upgrade visit opened, so the screen can say "1 more to pick". */
  let upgradeStartCores: number | null = null;
  /** The reward of a region boss shows its page first, then the reward. */
  let readPage = false;
  /** bossfeel15: the reward whose stars were cheered (rings once per win). */
  let cheeredReward: string | null = null;
  /** feel27: the reward whose unlock pips have ticked (once per reward, like the cheer). */
  let tickedReward: string | null = null;
  /** The run whose win was cheered (the beat plays once). */
  let cheered: number | string | null = null;
  let lastKey = '';

  const el = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    cls?: string,
    text?: string,
  ): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const button = (cls: string, text: string, onTap: () => void): HTMLButtonElement => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', onTap);
    return b;
  };

  const dispatch = (action: Action) => {
    const now = deps.level?.(ctl.state);
    if (now && now !== ctl.state) ctl.reset(now);
    if (!ctl.isLegal(action)) return;
    const events = ctl.dispatch(action);
    const state = ctl.state;
    render(state);
    for (const fn of [...listeners]) fn(action, events, state);
  };

  // ---- pieces ----

  const meter = (on: number, max: number, mendedFrom = on, big = false): HTMLElement => {
    const m = el('span', big ? 'sw-meter sw-meter--big' : 'sw-meter');
    m.setAttribute('role', 'img');
    m.setAttribute('aria-label', townWords(on, max));
    for (let i = 0; i < max; i++) {
      const mark = el('span', 'sw-meter__mark');
      if (i < on) mark.dataset.on = '';
      if (i >= mendedFrom && i < on) {
        mark.dataset.mended = '';
        mark.style.animationDelay = `${250 + (i - mendedFrom) * 160}ms`;
      }
      m.append(mark);
    }
    return m;
  };

  const strip = (g: GameState): HTMLElement => {
    const run = g.run!;
    const p = progressOf(content, run);
    const s = el('header', 'sw-run__strip');
    s.dataset.testid = 'run-strip';
    const where = el('div', 'sw-run__where');
    // screens5 (critic4 #11): the run's end is not "battle 1 of 1 · boss"; it is the valley.
    const over = run.stage === 'won' || run.stage === 'lost';
    if (p.regionName && !over) {
      where.append(el('span', 'sw-run__region', p.regionName));
      where.append(
        el(
          'span',
          'sw-run__battle',
          p.boss ? t('flow.strip.boss', { label: p.battleLabel ?? '' }) : p.battleLabel!,
        ),
      );
    } else {
      where.append(el('span', 'sw-run__region', t('flow.strip.home')));
      where.append(
        el(
          'span',
          'sw-run__battle',
          run.stage === 'won'
            ? t('flow.strip.won')
            : t('flow.regionsHeld', { done: p.regionsDone, total: p.regionsTotal }),
        ),
      );
    }
    s.append(where);
    // screens5 (critic4 #12): no battle pips or core diamond here; "battle 2 of 2 · boss" already
    // says where you are, and the shapes read as a code.
    // D-032: the run's stars so far, beside the hearts.
    const tally = starTotal(run);
    if (tally.of > 0) {
      const st = el('span', 'sw-stars-tally', `★ ${tally.got}`);
      st.dataset.testid = 'run-star-tally';
      st.setAttribute('aria-label', t('flow.strip.starsLabel', { got: tally.got, of: tally.of }));
      s.append(st);
    }
    if (p.mode) s.append(el('span', 'sw-run__mode', p.mode));
    // critic5 #5: a saved pick leaves a trace on the map, so "Save it for later" visibly did something.
    // On a boss's reward, the pick it just gave is "+1 upgrade to pick", not a saved one.
    const banked = run.cores - (run.stage === 'reward' && rewardOf(content, g)?.core ? 1 : 0);
    if (banked > 0 && run.stage !== 'upgrade' && !over) {
      const saved = el('span', 'sw-run__saved', t('flow.strip.saved', { n: banked }));
      saved.dataset.testid = 'run-saved-picks';
      saved.title = t('flow.strip.savedTip');
      s.append(saved);
    }
    // hearts18: the town (each house hit costs it 1): its house, its word and its count. No row
    // of ten marks: the count says it, and ten red hearts read as the heroes' lives.
    const glass = el('span', 'sw-run__glass');
    glass.setAttribute('aria-label', townWords(run.glass, run.glassMax));
    glass.append(
      iconSvg('house', 'sw-run__townico'),
      el('span', 'sw-run__glasslabel', TOWN_WORD),
      el('span', '', `${run.glass}/${run.glassMax}`),
    );
    s.append(glass);
    return s;
  };

  const foot = (next: string | null, ...buttons: HTMLElement[]): HTMLElement => {
    const f = el('footer', 'sw-run__foot');
    f.append(el('p', 'sw-run__next', next ?? ''));
    f.append(...buttons);
    return f;
  };

  const lamp = (text: string, onTap: () => void, testid: string): HTMLButtonElement => {
    const b = button('sw-btn', text, onTap);
    b.dataset.testid = testid;
    primary = b;
    return b;
  };

  /** Legal actions no card covers: plain buttons, so nothing strands the player. */
  const others = (actions: readonly Action[]): HTMLElement[] =>
    actions.map((a) => {
      const b = button('sw-run__ghost', actionWords(a), () => dispatch(a));
      b.dataset.testid = `run-other-${(a as { type: string }).type}`;
      return b;
    });

  // ---- chooseRegion ----

  const mapArt = (regions: RegionView[]): SVGSVGElement => {
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 64');
    svg.setAttribute('aria-hidden', 'true');
    const add = (tag: string, attrs: Record<string, string | number>) => {
      const e = doc.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
      svg.append(e);
      return e;
    };
    // The Lowmere: a valley of slate and moss below the bay, held off by the Tidewall.
    add('path', {
      d: 'M4 8 C 14 2, 32 4, 46 3 S 78 2, 96 9 L 97 40 C 88 43, 76 42, 66 44 L 34 44 C 24 42, 12 43, 3 40 Z',
      fill: 'var(--sw-slate)',
      stroke: 'var(--sw-outline)',
      'stroke-width': 0.8,
    });
    add('path', {
      d: 'M8 10 C 18 6, 32 8, 46 6 S 76 6, 92 11 L 93 37 C 84 39, 74 39, 64 41 L 36 41 C 26 39, 14 39, 7 37 Z',
      fill: 'rgba(86, 112, 79, 0.35)',
    });
    // Rivers running down to the bay.
    for (const r of regions) {
      if (r.last) continue;
      add('path', {
        d: `M${r.at.x} ${r.at.y} C ${r.at.x} ${r.at.y + 14}, 50 ${40}, 50 46`,
        fill: 'none',
        stroke: 'var(--sw-tide)',
        'stroke-width': 1.4,
        'stroke-linecap': 'round',
      });
    }
    // The bay and the Maelstrom turning in it.
    add('ellipse', { cx: 50, cy: 54, rx: 44, ry: 12, fill: 'var(--sw-tide)', opacity: 0.55 });
    add('path', {
      d: 'M50 51 a3 2 0 1 1 3 2 a6 4 0 1 1 -8 -3 a9 6 0 1 1 13 5',
      fill: 'none',
      stroke: 'var(--sw-bone)',
      'stroke-width': 0.5,
      opacity: 0.5,
    });
    // The Tidewall, cracked.
    add('path', {
      d: 'M6 42 C 24 46, 40 46, 47 46 M 53 46 C 62 46, 78 46, 94 42',
      fill: 'none',
      stroke: 'var(--sw-bone)',
      'stroke-width': 0.9,
      'stroke-dasharray': '2 1',
    });
    // Each held region keeps its windows lit (lamp: what you protect).
    for (const r of regions) {
      if (!r.done) continue;
      for (let i = 0; i < 3; i++) {
        add('rect', {
          x: r.at.x - 6 + i * 4.6,
          y: r.at.y - 6 - (i % 2) * 1.5,
          width: 1.6,
          height: 1.6,
          fill: 'var(--sw-lamp)',
        });
      }
    }
    return svg;
  };

  const regionDetail = (r: RegionView): HTMLElement => {
    const d = el('div', 'sw-run__detail');
    d.dataset.testid = 'run-region-detail';
    d.append(
      el('p', 'sw-run__eyebrow', t(r.last ? 'flow.region.lastEyebrow' : 'flow.region.eyebrow')),
    );
    d.append(el('h2', 'sw-run__h', r.name));
    if (r.blurb) d.append(el('p', 'sw-run__p', r.blurb));
    const facts = [t('flow.region.battles', { n: r.battles })];
    if (r.boss) facts.push(t(r.last ? 'flow.region.final' : 'flow.region.boss', { boss: r.boss }));
    d.append(el('p', 'sw-run__facts', facts.join(' · ')));
    if (r.deck.length > 0) {
      // screens5 (critic4 #14): "×2 Rain ×5 Wind" counted cards nobody sees. Say it in words,
      // most common first, with each weather's icon and name.
      const kinds = [...r.deck].sort((a, b) => b.count - a.count);
      d.append(el('p', 'sw-run__decklabel', t('flow.region.weather')));
      const deck = el('div', 'sw-run__deck');
      deck.dataset.testid = 'run-region-weather';
      for (const [i, c] of kinds.entries()) {
        const card = el('div', 'sw-run__card');
        card.title = c.text;
        if (i === 0 && kinds.length > 1) card.dataset.most = '';
        card.append(weatherGlyph(c.kind), el('span', 'sw-run__cname', c.name));
        deck.append(card);
      }
      d.append(deck);
      d.append(el('p', 'sw-run__decknote', weatherLine(kinds)));
    }
    // fit34: on a short phone at Larger text the card scrolls inside its cell; say so.
    const more = (): void => {
      d.toggleAttribute('data-more', d.scrollHeight - d.scrollTop - d.clientHeight > 4);
    };
    d.addEventListener('scroll', more, { passive: true });
    if (typeof ResizeObserver === 'function') new ResizeObserver(more).observe(d);
    return d;
  };

  const chooseRegion = (g: GameState): HTMLElement[] => {
    const regions = regionsOf(content, g.run!, ctl.legal());
    const open = regions.filter((r) => r.open);
    if (!pickedRegion || !open.some((r) => r.id === pickedRegion)) {
      pickedRegion = open[0]?.id ?? null;
    }
    const body = el('div', 'sw-run__regions sw-run__in');
    const cell = el('div', 'sw-run__mapcell');
    const map = el('div', 'sw-run__map');
    map.append(mapArt(regions));
    // focus35 (panel23j-b: a tap on the held Reedwater or the shut Bay did nothing at all). A
    // region you can't pick still takes the tap and says why on the line over Set out.
    let why: HTMLElement | null = null;
    const tellWhy = (m: HTMLElement, words: string) => {
      if (!why) return;
      why.textContent = words;
      why.dataset.why = '';
      m.removeAttribute('data-nope');
      void m.offsetWidth;
      m.dataset.nope = '';
    };
    for (const r of regions) {
      const shut = r.done
        ? t('flow.region.held', { name: r.name })
        : !r.open
          ? t(r.last ? 'flow.region.after' : 'flow.region.closed', { name: r.name })
          : null;
      const m = button('sw-run__marker', '', () => {
        if (shut) return tellWhy(m, shut);
        pickedRegion = r.id;
        render(ctl.state, true);
      });
      m.dataset.testid = `run-region-${r.id}`;
      m.style.left = `${r.at.x}%`;
      m.style.top = `${(r.at.y / 64) * 100}%`;
      m.append(el('span', 'sw-run__dot'), el('span', 'sw-run__mname', r.name.replace(/^The /, '')));
      // D-032: the stars won in a region so far, under its name.
      const got = regionStars(g.run!, r.id).filter(Boolean);
      if (got.length > 0) {
        const sum = got.reduce((n, x) => n + x, 0);
        const st = el('span', 'sw-stars sw-stars--map', `★ ${sum}/${r.battles * 3}`);
        st.dataset.testid = `run-region-stars-${r.id}`;
        m.append(st);
      }
      m.setAttribute('aria-pressed', String(r.id === pickedRegion));
      if (shut) {
        if (r.done) m.dataset.done = '';
        else m.dataset.locked = '';
        m.setAttribute('aria-disabled', 'true');
        m.setAttribute('aria-label', shut);
      }
      map.append(m);
    }
    cell.append(map);
    body.append(cell);
    const picked = regions.find((r) => r.id === pickedRegion);
    if (picked) body.append(regionDetail(picked));
    const go = lamp(
      t('flow.region.setOut'),
      () => {
        if (pickedRegion) dispatch({ type: 'chooseRegion', region: pickedRegion });
      },
      'run-set-out',
    );
    go.disabled = !picked;
    const saved = g.run!.cores;
    const hint =
      open.length > 1 && saved > 0
        ? t('flow.region.hintSaved', { n: saved })
        : open.length > 1
          ? t('flow.region.hintAny')
          : open.length === 1 && picked?.last
            ? t('flow.region.hintLast')
            : null;
    const other = ctl.legal().filter((a) => a.type !== 'chooseRegion');
    // fix29b (panel23e-a F8: the region map had no way back): Back to the title, where Continue
    // picks the run up again (it is saved).
    const back: HTMLElement[] = [];
    if (deps.onQuit) {
      const b = button('sw-run__ghost', t('flow.region.back'), () => deps.onQuit?.());
      b.dataset.testid = 'run-region-back';
      b.setAttribute('aria-label', t('flow.end.quit'));
      back.push(b);
    }
    const f = foot(hint, ...back, ...others(other), go);
    why = f.querySelector<HTMLElement>('.sw-run__next');
    why?.setAttribute('aria-live', 'polite');
    return [body, f];
  };

  // ---- reward ----

  const rewardScreen = (g: GameState): HTMLElement[] => {
    const r = rewardOf(content, g);
    if (!r) return [el('div'), foot(null, ...others(ctl.legal()))];
    // One tight, celebratory block (refine1): the stars, one line, the town repaired, the heroes'
    // health and the battle's chips. The top bar already shows the town, so no second meter here.
    const center = el('div', 'sw-run__center sw-run__center--win sw-run__in');
    center.dataset.testid = 'run-reward';
    const win = el('div', 'sw-run__win');
    win.append(el('p', 'sw-run__eyebrow', r.why));
    // hud13 (audit #14): one fight, one name. The header already names the place (the region,
    // "battle 1 of 2"), so the title is the outcome, not a second place name.
    win.append(
      el(
        'h2',
        'sw-run__h',
        // flow15: the title never contradicts the board: "The shore holds" only when no house
        // fell, and a plural place reads "are safe" ("The Gale Cliffs are safe").
        r.kind !== 'battle' && r.regionName
          ? t(/[^s]s$/.test(r.regionName) ? 'flow.reward.safeAre' : 'flow.reward.safeIs', {
              region: r.regionName,
            })
          : r.housesHit > 0
            ? t('flow.reward.heldOn')
            : t('flow.reward.clean'),
      ),
    );
    // battles13: the battle's stars, big: ★ the win, +★ per goal met (`battleGoals`).
    // The run's mark for it, else the same count from the battle (a dev win marks none).
    const got = rewardStars(g) ?? (g.battle ? battleStars(g.battle) : starsFor(r.housesHit));
    const said = got
      ? starWords(got as 1 | 2 | 3, r.housesHit, g.battle ? battleGoals(g.battle) : undefined)
      : resultLine(
          content.text,
          r.clean ? 'clean' : 'won',
          `${g.run?.seed ?? ''}:${g.battle?.mapId ?? ''}`,
        );
    // fix26a (#4): the bonus's star, when this battle's own stars are the ones shown.
    const bonusAt = g.battle && battleStars(g.battle) === got ? bonusStarAt(g.battle) : null;
    if (got) win.append(starRow(got, true, bonusAt));
    // bossfeel15: what the fight was for, in one plain line: the houses that came through.
    if (r.houses > 0) {
      const saved = el('p', 'sw-run__saved', housesLine(r));
      saved.dataset.testid = 'run-houses-saved';
      if (r.housesSaved === r.houses) saved.dataset.all = '';
      win.append(saved);
    }
    // bossfeel15: the stars' reward moment: each star rings as it pops in (once per win, not on
    // a re-render), with the confetti. A run battle's win leaves this to here (battle.ts).
    const cheer = `${g.run?.seed ?? ''}:${g.battle?.mapId ?? ''}:${g.battle?.turn ?? ''}`;
    if (got && cheeredReward !== cheer) {
      cheeredReward = cheer;
      celebrate(got, { doc, bonusAt });
    }
    let words: HTMLElement = win;
    if (said) {
      const sw = el('p', 'sw-run__p sw-stars__words', said);
      sw.dataset.testid = 'run-stars-words';
      win.append(sw);
      words = sw;
    }
    // fix24a (panel23b): the next step after a win. Short of three stars: the Battles list
    // (where every won battle replays) is the way to the rest; the list marks it too. Three stars
    // below Tempest: one quiet nudge to the harder level, which opens Settings at its row. Both
    // ride in the stars' line: their own row in portrait, the same row on a short landscape.
    if (got && got < 3) {
      const tip = el('span', 'sw-run__next', t('flow.reward.replayHint'));
      tip.dataset.testid = 'run-replay-hint';
      words.append(tip);
    } else if (
      got === 3 &&
      g.run?.difficulty !== 'tempest' &&
      // polish31: never while the next battle is still a short-party lesson, which plays at
      // Squall whatever the level (the nudge promised a Tempest that came a battle late).
      g.run &&
      nextBattleTakesLevel(g.run) &&
      readSettings().difficulty !== 'tempest'
    ) {
      const nudge = el(
        'button',
        'sw-run__next sw-run__nudge',
        t('flow.reward.tryTempest', {
          level: t('difficulty.levels.tempest.name'),
        }),
      ) as HTMLButtonElement;
      nudge.type = 'button';
      nudge.dataset.testid = 'run-try-tempest';
      nudge.addEventListener('click', () => {
        // fix25a (panel23c bug 1): back on the same reward when it closes, redrawn (the nudge
        // goes once the level is Tempest), with focus on its main button again.
        openSettings({
          stack: ctx.ui.stack,
          doc,
          from: 'pause',
          partyFull: !!g.run && partyFull(g.run),
          onClose: () => {
            if (screenOf(ctl.state) !== 'reward') return;
            render(ctl.state, true);
            primary?.focus({ preventScroll: true });
          },
        });
        doc
          .querySelector<HTMLElement>('[data-testid="set-difficulty-note"]')
          ?.scrollIntoView({ block: 'center' });
      });
      words.append(nudge);
    }
    // depth24: the bonus goal's star when met, then how far the record's stars are from the next
    // unlock, sharing one row so the reward still fits a landscape screen. A missed bonus is
    // already named in the stars' words ("Next time: … and <bonus>").
    const bonus =
      got && g.battle?.bonus ? battleGoals(g.battle).find((x) => x.id === 'bonus') : null;
    const extra = el('p', 'sw-run__p sw-run__extra');
    // polish32 (panel23h-a: "Win by turn 3 · 3 ★ to unlock Hoarfrost" read as "3 · 3"): the unlock
    // comes first, so the bonus's number never sits against the unlock's.
    const next = got ? deps.unlockNext?.() : null;
    if (next) {
      const line = el('span', 'sw-run__unlock', unlockWords(next));
      line.dataset.testid = 'run-unlock-next';
      extra.append(line);
    }
    if (bonus && g.battle?.bonus && bonus.state === 'met') {
      const goal = bonusLine(g.battle.bonus);
      const line = el('span', 'sw-run__bonus', t('battle.bonus.met', { goal }));
      line.dataset.testid = 'run-bonus';
      line.dataset.met = '';
      if (extra.childElementCount > 0) extra.append(' · ');
      extra.append(line);
    }
    if (extra.childElementCount > 0) win.append(extra);
    // feel27: the unlock's meter under its line: a pip per star to the next unlock, and the ones
    // this win earned pop in after the big stars (a tick each), so the stars visibly go somewhere.
    if (next?.pips && next.pips <= UNLOCK_PIPS_MAX) {
      const lit = next.lit ?? 0;
      const fresh = Math.min(lit, next.fresh ?? 0);
      const meter = el('div', 'sw-run__upips');
      meter.dataset.testid = 'run-unlock-pips';
      meter.dataset.lit = String(lit);
      meter.dataset.fresh = String(fresh);
      meter.setAttribute('aria-hidden', 'true');
      const after = 300 + (got ?? 0) * 320 + 380;
      for (let i = 0; i < next.pips; i++) {
        const pip = el('i', 'sw-run__upip');
        if (i < lit) pip.dataset.on = '';
        if (i >= lit - fresh && i < lit) {
          pip.dataset.fresh = '';
          pip.style.animationDelay = `${after + (i - (lit - fresh)) * PIP_STEP_MS}ms`;
        }
        meter.append(pip);
      }
      win.append(meter);
      if (fresh > 0 && tickedReward !== cheer) {
        tickedReward = cheer;
        for (let i = 0; i < fresh; i++)
          sting('sting.saved', (after + i * PIP_STEP_MS) / 1000, 1.26 + 0.12 * i);
      }
    }
    // hearts18 (casual panel 17: "Hearts full!" after Osric was hit): two honest lines. The town
    // (house icon) says what the win repaired; the heroes (a heart) say who got hurt, by name.
    const heal = el('p', 'sw-run__heal');
    heal.dataset.testid = 'run-mended';
    heal.append(iconSvg('house', 'sw-run__healico'));
    const full = r.glassAfter >= r.glassMax;
    if (r.mended > 0) {
      heal.dataset.kind = 'healed';
      // screens5 (uxa11y #10): say the repair brought it back to full, so "+2" beside 10/10 adds up.
      heal.append(
        doc.createTextNode(`${TOWN_WORD} `),
        el('b', '', `+${r.mended}`),
        doc.createTextNode(
          ` · ${full ? t('runView.mend.full') : t('runView.mend.now', { n: r.glassAfter, max: r.glassMax })}`,
        ),
      );
      // fix23a (panel23 #9): say why the town healed ("Town +2" had no reason). In the chip, so
      // a short landscape screen gains no row; a narrow one wraps it under the numbers.
      const why = el('small', 'sw-run__healwhy', mendWhy(r));
      why.dataset.testid = 'run-mended-why';
      heal.append(why);
      heal.setAttribute(
        'aria-label',
        `${t('runView.mend.aria', {
          town: TOWN_WORD,
          n: r.mended,
          after: r.glassAfter,
          max: r.glassMax,
        })}, ${mendWhy(r)}`,
      );
    } else {
      heal.dataset.kind = full ? 'full' : 'none';
      heal.append(
        doc.createTextNode(
          full
            ? t('words.stars.townFull', { town: TOWN_WORD })
            : `${TOWN_WORD} ${r.glassAfter}/${r.glassMax}`,
        ),
      );
    }
    // fix26b: the town chip, the heroes line and the counts sit in one block, so a landscape phone
    // can lay them on one row (run/styles.ts) and keep the heroes line.
    const tail = el('div', 'sw-run__tail');
    tail.append(heal);
    win.append(tail);
    if (g.battle) {
      const said = heroHealthLine(heroHealth(g.battle));
      const heroes = el('p', 'sw-run__heroes');
      heroes.dataset.testid = 'run-heroes';
      if (said.hurt) heroes.dataset.hurt = '';
      heroes.append(el('span', 'sw-run__heroheart', '\u2665'), doc.createTextNode(said.text));
      tail.append(heroes);
    }
    const chips = el('div', 'sw-run__chips');
    const chip = (label: string, value: string | null, kind?: string) => {
      const c = el('span', 'sw-run__chip');
      if (value !== null) c.append(el('b', '', value));
      c.append(doc.createTextNode(label));
      if (kind) c.dataset.kind = kind;
      chips.append(c);
    };
    chip(t('flow.reward.kills'), String(r.kills));
    // bossfeel15: the houses are the saved line above; a chip only when there were none to save.
    if (r.houses === 0) chip(t('flow.reward.housesHit', { n: r.housesHit }), String(r.housesHit));
    // "or hearts" only when the upgrade screen will offer hearts (it does below full).
    // screens5 (critic4 #6): no "charge core"; the boss's prize is simply a pick.
    if (r.core)
      chip(
        t(r.glassAfter < r.glassMax ? 'flow.reward.pickOrMend' : 'flow.reward.pick'),
        '+1',
        'core',
      );
    tail.append(chips);
    // feel27: the road ahead: the region's battles as stops, the boss last, and one line on what
    // comes next (a hero joining, the boss, or how far it is).
    const road = roadOf(content, g, g.run?.region ? regionStars(g.run, g.run.region) : []);
    if (road) win.append(roadRow(road, g.run?.region ?? null));
    // critic3 #10: no lore link here. Mid-run, the only way on is Continue; the guild's last page
    // waits on the won screen.
    center.append(win);
    const other = ctl.legal().filter((a) => a.type !== 'continue');
    const go = lamp(r.go, () => dispatch({ type: 'continue' }), 'run-continue');
    return [center, foot(null, ...others(other), go)];
  };

  // ---- upgrade: spend a charge core ----

  const upgradeScreen = (g: GameState): HTMLElement[] => {
    const run = g.run!;
    const choices = coreChoicesOf(content, run, ctl.legal());
    const pickable = new Map<string, Action>();
    for (const u of choices.upgrades) {
      if (u.open) pickable.set(u.id, { type: 'pickUpgrade', upgrade: u.id as UpgradeId });
    }
    if (choices.mend) pickable.set('mend', choices.mend.action);
    if (pickedCore && !pickable.has(pickedCore)) pickedCore = null;

    const shop = el('div', 'sw-run__shop sw-run__in');
    shop.dataset.testid = 'run-upgrade';
    if (choices.mend) shop.dataset.mend = '';
    const head = el('div', 'sw-run__shophead');
    const words = content.text.screens.upgrade;
    // critic5 #5: the 2-pick screen says "2 to pick" and then "pick one now, then one more"; after
    // the first pick it says "1 more to pick", not a bare title.
    if (upgradeStartCores === null) upgradeStartCores = run.cores;
    const pickedSoFar = Math.max(0, upgradeStartCores - run.cores);
    const title =
      run.cores > 1
        ? t('flow.upgrade.toPick', { title: words.title, n: run.cores })
        : pickedSoFar > 0
          ? t('flow.upgrade.oneMore', { title: words.title })
          : words.title;
    const note =
      run.cores > 1
        ? t('flow.upgrade.noteMany', { n: run.cores - 1 })
        : pickedSoFar > 0
          ? t('flow.upgrade.noteLast')
          : words.note;
    head.append(el('h2', 'sw-run__h', title));
    head.append(el('p', 'sw-run__p sw-run__muted', note));
    shop.append(head);
    const card = (
      key: string,
      kind: string,
      who: string,
      name: string,
      text: string,
      icon: IconName,
      full = text,
    ) => {
      const b = button('sw-run__pick', '', () => {
        pickedCore = key;
        render(ctl.state, true);
      });
      b.dataset.kind = kind;
      b.dataset.testid = `run-pick-${key}`;
      // refine1 (critic #10): an icon beside the name, and the effect in one short line.
      const top = el('span', 'sw-run__utop');
      top.append(iconSvg(icon, 'sw-run__uicon'), el('span', 'sw-run__uname', name));
      b.append(el('span', 'sw-run__who', who), top);
      b.append(el('span', 'sw-run__utext', text));
      if (full !== text) b.title = full;
      b.setAttribute('aria-pressed', String(pickedCore === key));
      shop.append(b);
      return b;
    };
    for (const u of choices.upgrades) {
      const b = card(
        u.id,
        'upgrade',
        wrightName(u.wright),
        u.name,
        upgradeShort(u.id, content) ?? u.text,
        WRIGHT_ICON[u.wright] ?? 'star',
        u.text,
      );
      b.style.setProperty('--sw-wright', WRIGHT_COLOR[u.wright]);
      if (!u.open) {
        b.disabled = true;
        b.append(
          el('span', 'sw-run__tag', t(u.owned ? 'flow.upgrade.owned' : 'flow.upgrade.notNow')),
        );
      }
    }
    if (choices.mend) {
      const to = Math.min(run.glassMax, run.glass + choices.mend.marks);
      const b = card(
        'mend',
        'mend',
        TOWN_WORD,
        content.text.screens.mend.title,
        t('flow.upgrade.mendLine', {
          town: TOWN_WORD,
          gain: to - run.glass,
          from: run.glass,
          to,
          max: run.glassMax,
        }),
        'house',
      );
      b.insertBefore(meter(run.glass, run.glassMax), b.querySelector('.sw-run__utext'));
    }
    // screens5 (uxa11y #10/#29): at full hearts there is no heal card; a greyed "Full" card was a
    // choice that was never a choice. The cards share one row in landscape, however many there are.
    shop.style.setProperty('--sw-cards', String(shop.querySelectorAll('.sw-run__pick').length));
    const chosen = pickedCore ? pickable.get(pickedCore) : undefined;
    // screens5 (uxa11y #7): no greyed "Choose one" button before a pick; the foot says what to do
    // and the gold button appears once a card is picked.
    const label =
      pickedCore === 'mend'
        ? t('flow.upgrade.repair')
        : t('flow.upgrade.take', { name: content.upgrades[pickedCore as UpgradeId]?.name ?? '' });
    const go = chosen ? [lamp(label, () => dispatch(chosen), 'run-take')] : [];
    // What the lamp button will do, in words, before it is pressed; and what keeping means.
    const later = regionsOf(content, run, []).some((r) => !r.done && !r.last);
    // critic3 #10: no "Keep the core" when the foot says spend it (only the Bay is left).
    const keep =
      choices.skip && later
        ? [button('sw-run__link', t('flow.upgrade.save'), () => dispatch(choices.skip!))]
        : [];
    for (const k of keep) k.dataset.testid = 'run-skip';
    let hint: string;
    if (chosen && pickedCore === 'mend') hint = t('flow.upgrade.hintMend');
    else if (chosen) {
      const u = choices.upgrades.find((c) => c.id === pickedCore);
      const who = u ? (content.units[u.wright]?.name ?? u.wright) : t('flow.upgrade.yourHero');
      hint = t('flow.upgrade.hintKeeps', { who, name: u?.name ?? t('flow.upgrade.it') });
    } else if (!choices.skip && later) hint = t('flow.upgrade.hintTap');
    else if (later)
      // critic5 #5: the offer is redrawn after each boss, so don't promise these cards come back.
      hint = t('flow.upgrade.hintSave', { n: run.cores });
    else if (run.cores > 1) hint = t('flow.upgrade.hintBayMany');
    else hint = t('flow.upgrade.hintBayOne');
    return [shop, foot(hint, ...others(choices.other), ...keep, ...go)];
  };

  /** The stars the battle just won earned (the run's mark for it), or null. */
  const rewardStars = (g: GameState): number | null => {
    const run = g.run;
    if (!run?.region) return null;
    return regionStars(run, run.region)[run.battleIndex] ?? null;
  };

  const starRow = (n: number, big = false, bonusAt: number | null = null): HTMLElement => {
    const row = el('div', big ? 'sw-stars sw-stars--big' : 'sw-stars');
    row.dataset.testid = 'run-stars-won';
    row.dataset.stars = String(n);
    row.setAttribute('role', 'img');
    row.setAttribute('aria-label', t('words.stars.aria', { n }));
    for (let i = 0; i < 3; i++) {
      const st = el('span', 'sw-star', '★');
      if (i < n) st.dataset.on = '';
      // bossfeel15: the big row pops in step with celebrate()'s star stings (0.45 s + 0.32 s
      // each; the pop's overshoot lands on the note). Transform only, in reserved space.
      const delay = big ? 300 + i * 320 : 150 + i * 180;
      st.style.animationDelay = `${delay}ms`;
      // fix26a (#4): the bonus's star shimmers once it has popped (its pop takes 420 ms).
      if (i === bonusAt && i < n) {
        st.dataset.bonus = '';
        st.style.animationDelay = `${delay}ms, ${delay + 420}ms`;
      }
      row.append(st);
    }
    return row;
  };

  /** feel27: the road's row of stops and its line (scenes/run/view `roadOf`). */
  const roadRow = (road: RoadView, region: string | null): HTMLElement => {
    const boss = bossName(region) ?? t('flow.road.bossWord');
    const who = road.joins ? (content.units[road.joins]?.name ?? road.joins) : '';
    const said = road.joins
      ? t('flow.road.joins', { name: who })
      : road.toBoss === 0
        ? t('flow.road.bossNext', { boss })
        : t('flow.road.toBoss', { n: road.toBoss, boss });
    const box = el('div', 'sw-run__road');
    box.dataset.testid = 'run-road';
    box.dataset.toBoss = String(road.toBoss);
    if (road.joins) box.dataset.joins = road.joins;
    const row = el('div', 'sw-run__stops');
    row.setAttribute('aria-hidden', 'true');
    road.stops.forEach((s, i) => {
      if (i > 0) {
        const link = el('i', 'sw-run__leg');
        if (s.state === 'done' || s.state === 'won') link.dataset.on = '';
        row.append(link);
      }
      const stop = el('span', 'sw-run__stop');
      stop.dataset.state = s.state;
      if (s.boss) {
        stop.dataset.boss = '';
        stop.append(iconSvg('skull', 'sw-run__stopico'));
      } else if (s.state === 'done' || s.state === 'won') {
        stop.append(iconSvg('check', 'sw-run__stopico'));
      } else stop.textContent = String(i + 1);
      row.append(stop);
    });
    const line = el('p', 'sw-run__roadline', said);
    line.dataset.testid = 'run-road-line';
    if (road.joins) line.prepend(wrightFace(road.joins, { mood: 'happy', small: true }));
    box.append(row, line);
    return box;
  };

  const wrightName = (w: WrightId): string => {
    const name = content.units[w]?.name ?? w;
    const title = content.text.units[w]?.title;
    return title ? `${name} · ${title}` : name;
  };

  // ---- won / lost ----

  const endScreen = (g: GameState, won: boolean): HTMLElement[] => {
    const run = g.run!;
    // The won screen's "Read the last page": the Engine's page from the guild's records.
    const last = won ? finalPage(content.text) : null;
    if (last && readPage) {
      const c = el('div', 'sw-run__center sw-run__in');
      const sheet = el('article', 'sw-run__sheet');
      sheet.dataset.testid = 'run-last-page';
      const of = content.text.records.length;
      sheet.append(
        el(
          'p',
          'sw-run__eyebrow',
          t('runView.pageOf', { title: content.text.screens.record.title, n: of, of }),
        ),
      );
      sheet.append(el('h2', 'sw-run__h', last.title));
      for (const para of last.body) sheet.append(el('p', 'sw-run__p', para));
      sheet.append(el('p', 'sw-run__hand', last.hand));
      c.append(sheet);
      const back = lamp(
        t('levels.back'),
        () => {
          readPage = false;
          render(ctl.state, true);
        },
        'run-page-back',
      );
      return [c, foot(null, back)];
    }
    const center = el('div', 'sw-run__center sw-run__in');
    center.dataset.testid = won ? 'run-won' : 'run-lost';
    // critic3 #10: the win gets a beat before the stats: confetti and the three heroes cheering,
    // then the card. Once per run (a re-render, the last page and back, skips it); a tap skips it.
    const beat = won && cheered !== run.seed;
    if (won) {
      cheered = run.seed;
      const heroes = el('div', 'sw-run__heroes');
      heroes.dataset.testid = 'run-won-heroes';
      heroes.setAttribute('aria-hidden', 'true');
      for (const w of WRIGHT_IDS) {
        const h = el('span', 'sw-run__hero');
        h.dataset.wright = w;
        // portraits16: the full picture, cheering.
        h.append(wrightFace(w, { mood: 'happy', small: false }));
        heroes.append(h);
      }
      center.append(heroes);
      center.append(el('p', 'sw-run__eyebrow', t('flow.end.wonEyebrow')));
      center.append(el('h2', 'sw-run__h', content.text.run.won));
      // The epilogue's first two paragraphs fit a phone beside the totals.
      for (const para of content.text.run.epilogue.slice(0, 2))
        center.append(el('p', 'sw-run__p sw-run__epilogue', para));
    } else {
      const reason = lostReason(g);
      const p = progressOf(content, run);
      center.append(
        el(
          'p',
          'sw-run__eyebrow',
          p.regionName
            ? t('flow.end.where', { region: p.regionName, battle: p.battleLabel ?? '' })
            : t('flow.end.over'),
        ),
      );
      center.append(el('h2', 'sw-run__h', content.text.run.lostTitle));
      center.append(
        el(
          'p',
          'sw-run__p sw-run__epilogue',
          reason && g.battle && deps.lastHits !== undefined
            ? lossCause(reason, g.battle, deps.lastHits)
            : (content.text.run.lost[reason ?? 'glassEmpty'] ?? ''),
        ),
      );
      const flavor = resultLine(content.text, 'lost', run.seed);
      if (flavor) center.append(el('p', 'sw-run__p sw-run__muted sw-run__flavor', flavor));
    }
    // D-032: the run's stars, battle by battle.
    const marks = starsOf(run);
    if (marks.length > 0) {
      const tally = starTotal(run);
      const box = el('div', 'sw-stars-sum');
      box.dataset.testid = 'run-stars';
      box.append(el('p', 'sw-stars-sum__big', `★ ${tally.got} / ${tally.of}`));
      // screens5 (critic4 #11): one group per battle, laid out evenly (7 read 6 + 1 at 390 px).
      const row = el('div', 'sw-stars-sum__row');
      row.setAttribute('aria-hidden', 'true');
      row.dataset.count = String(marks.length);
      for (const m of marks) row.append(el('span', 'sw-stars-sum__group', starText(m.stars)));
      box.append(row);
      box.dataset.after = '';
      center.append(box);
    }
    const dl = el('dl', 'sw-run__totals');
    dl.dataset.after = '';
    dl.dataset.testid = 'run-totals';
    for (const row of totalsOf(run)) {
      const cell = el('div', 'sw-run__total');
      cell.dataset.key = row.key;
      cell.append(el('dt', '', row.label), el('dd', '', row.value));
      dl.append(cell);
    }
    center.append(dl);
    // hook28: the run is over; one concrete thing to do next, a tap away.
    const more = deps.onOneMore ? deps.oneMore?.() : null;
    if (more) {
      const card = oneMoreCard(doc, more, (id) => deps.onOneMore?.(id));
      card.dataset.after = '';
      center.append(card);
    }
    const buttons: HTMLElement[] = [];
    if (deps.onQuit) {
      const q = button('sw-run__ghost', t('flow.end.quit'), () => deps.onQuit?.());
      q.dataset.testid = 'run-quit';
      buttons.push(q);
    }
    if (last) {
      const read = button('sw-run__ghost', t('flow.end.readLast'), () => {
        readPage = true;
        render(ctl.state, true);
      });
      read.dataset.testid = 'run-read-last';
      buttons.push(read);
    }
    if (deps.onNewRun) buttons.push(lamp(t('flow.end.newRun'), () => deps.onNewRun?.(), 'run-new'));
    const f = foot(null, ...buttons);
    // Where Stormwatch rewards go (D-028), only when a hub is on: under the stats, not beside New
    // run (critic3 #10: the climax ended on a sign-up prompt). Keyed by the run's seed, the same
    // id the reporter sends this run's facts under.
    const discord = discordUi()?.endCard(run.seed);
    if (discord) {
      discord.dataset.after = '';
      center.append(discord);
    }
    if (beat) {
      const tally = starTotal(run);
      celebrate(tally.of > 0 ? Math.round((3 * tally.got) / tally.of) : 3, { doc });
      // screens5 (critic4 #11): the confetti falls behind the words, not over the epilogue. Its
      // layer moves into this screen, under the content (it still removes itself).
      for (const party of doc.body.querySelectorAll<HTMLElement>(':scope > .sw-party')) {
        party.dataset.behind = '';
        root.prepend(party);
      }
      root.dataset.beat = '';
      const done = () => {
        delete root.dataset.beat;
        root.removeEventListener('pointerdown', done);
      };
      root.addEventListener('pointerdown', done);
      setTimeout(done, WIN_BEAT_MS);
    }
    return [center, f];
  };

  // ---- the frame ----

  function render(g: GameState, local = false): void {
    const s = screenOf(g);
    const run = g.run;
    // A new stage (or a new run) drops the per-screen picks.
    const key = run
      ? `${run.seed}|${run.stage}|${run.region}|${run.battleIndex}|${run.cores}|${run.regionsDone.length}`
      : '';
    if (!local && key !== lastKey) {
      pickedRegion = null;
      pickedCore = null;
      readPage = false;
    }
    lastKey = key;
    if (run?.stage !== 'upgrade') upgradeStartCores = null;
    primary = null;
    root.replaceChildren();
    if (s !== 'won') delete root.dataset.beat;
    if (!run || s === 'battle') {
      screen = 'battle';
      root.hidden = true;
      discordUi()?.setCalm(false);
      return;
    }
    screen = (s === 'reward' || s === 'won') && readPage ? 'page' : s;
    root.hidden = false;
    root.dataset.screen = screen;
    let parts: HTMLElement[];
    switch (s) {
      case 'chooseRegion':
        parts = chooseRegion(g);
        break;
      case 'reward':
        parts = rewardScreen(g);
        break;
      case 'upgrade':
        parts = upgradeScreen(g);
        break;
      case 'won':
        parts = endScreen(g, true);
        break;
      default:
        parts = endScreen(g, false);
    }
    const top = strip(g);
    root.append(top, ...parts);
    // Stormwatch toasts wait out the run's end (its card says them) and speak between battles.
    discordUi()?.setCalm(s === 'won' || s === 'lost' ? false : { below: top });
  }

  return {
    show(state) {
      render(state);
    },
    onAction(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    confirm() {
      if (primary && !primary.disabled && !root.hidden) primary.click();
    },
    get screen() {
      return screen;
    },
    el: root,
    dispose() {
      listeners.clear();
      root.remove();
    },
  };
}

/**
 * The region's weather in words, from its deck (most common first): "Frost most often, sometimes
 * Rain or Wind." intro10 (critic9 P2: "Mostly Frost" over a first battle that opened in Rain): the
 * Almanac shuffles the deck and draws a new card each turn, so the line says "most often", never
 * "mostly", and a tie names both ("Rain and Wind most often").
 */
export function weatherLine(kinds: readonly { name: string; count: number }[]): string {
  const sorted = [...kinds].sort((a, b) => b.count - a.count);
  const first = sorted[0];
  if (!first) return '';
  if (sorted.length === 1) return t('flow.weather.every', { name: first.name });
  const top = sorted.filter((k) => k.count === first.count).map((k) => k.name);
  const rest = sorted.filter((k) => k.count !== first.count).map((k) => k.name);
  const and = (xs: readonly string[], w: string) =>
    xs.length === 1 ? xs[0]! : `${xs.slice(0, -1).join(', ')} ${w} ${xs[xs.length - 1]}`;
  const andWord = t('flow.weather.and');
  if (rest.length === 0) return t('flow.weather.turnByTurn', { top: and(top, andWord) });
  return t('flow.weather.mostOften', {
    top: and(top, andWord),
    rest: and(rest, t('flow.weather.or')),
  });
}

/** feel27: the gap between two unlock pips popping in (and their ticks). */
const PIP_STEP_MS = 150;

/** D-032: the stars' own look (the skin lane may restyle; the class names are the contract). */
const STAR_STYLE = `
.sw-stars { display: inline-flex; gap: 4px; align-items: center; color: var(--sc-gold); font-weight: 800; }
.sw-stars--big { gap: clamp(6px, 2vmin, 14px); margin: 4px 0 8px; }
.sw-star { font-size: 22px; line-height: 1; color: rgba(255, 255, 255, 0.22);
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35); }
.sw-stars--big .sw-star { font-size: clamp(44px, 12vmin, 64px); }
.sw-star[data-on] { color: var(--sc-gold); animation: sw-star-pop 420ms cubic-bezier(.2, 1.6, .4, 1) both; }
@keyframes sw-star-pop { from { transform: scale(0.2) rotate(-30deg); opacity: 0; }
  to { transform: none; opacity: 1; } }
/* fix26a (panel23d #4): the bonus goal's star pops like the others, then shimmers twice. */
.sw-star[data-on][data-bonus] { animation: sw-star-pop 420ms cubic-bezier(.2, 1.6, .4, 1) both,
  sw-bonus-shimmer 560ms ease-in-out 2; }
@keyframes sw-bonus-shimmer { 0%, 100% { filter: none; transform: none; }
  50% { filter: brightness(1.45) drop-shadow(0 0 10px rgba(255, 236, 170, 0.95)); transform: scale(1.12); } }
@media (prefers-reduced-motion: reduce) { .sw-star[data-on], .sw-star[data-on][data-bonus] { animation: none; } }
.sw-run__upips { display: flex; justify-content: center; gap: 5px; margin: -2px 0 2px; }
.sw-run__upip { width: 12px; height: 12px; border-radius: 50%; box-sizing: border-box;
  border: 2px solid rgba(255, 255, 255, 0.28); background: rgba(0, 0, 0, 0.25); }
.sw-run__upip[data-on] { background: var(--sc-gold); border-color: var(--sc-gold);
  box-shadow: 0 0 6px rgba(243, 227, 189, 0.55); }
.sw-run__upip[data-fresh] { animation: sw-pip-in 380ms cubic-bezier(.2, 1.7, .4, 1) backwards; }
@keyframes sw-pip-in { from { transform: scale(0.3); background: rgba(0, 0, 0, 0.25);
  border-color: rgba(255, 255, 255, 0.28); box-shadow: none; }
  60% { transform: scale(1.7); box-shadow: 0 0 14px rgba(255, 236, 170, 0.95); } to { transform: none; } }
.sw-run__road { display: flex; flex-direction: column; align-items: center; gap: 6px; margin-top: 4px; flex: none; }
.sw-run__upips { flex: none; } /* fix29b: a full card squeezes neither the meter nor the road */
/* The won stop pops to 1.7x; the row keeps room for it (net zero) so the pop is not a spill. */
.sw-run__stops { display: flex; align-items: center; justify-content: center; padding-block: 12px; margin-block: -12px; }
.sw-run__stop { width: 28px; height: 28px; border-radius: 50%; box-sizing: border-box; flex: none;
  display: inline-flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 800;
  border: 2px solid rgba(255, 255, 255, 0.3); color: rgba(255, 255, 255, 0.6); background: rgba(0, 0, 0, 0.28); }
.sw-run__stopico { width: 16px; height: 16px; }
.sw-run__stop[data-state='done'], .sw-run__stop[data-state='won'] { background: var(--sc-gold);
  border-color: var(--sc-gold); color: #2a2210; }
.sw-run__stop[data-state='won'] { animation: sw-pip-in 420ms cubic-bezier(.2, 1.7, .4, 1) 200ms backwards; }
.sw-run__stop[data-state='next'] { border-color: var(--sc-gold); color: var(--sc-gold);
  animation: sw-stop-next 1.5s ease-in-out infinite; }
.sw-run__stop[data-boss] { width: 34px; height: 34px; }
.sw-run__stop[data-boss] .sw-run__stopico { width: 20px; height: 20px; }
@keyframes sw-stop-next { 0%, 100% { box-shadow: 0 0 0 0 rgba(243, 227, 189, 0.5); }
  50% { box-shadow: 0 0 0 6px rgba(243, 227, 189, 0); } }
.sw-run__leg { width: clamp(10px, 3.4vmin, 22px); height: 3px; background: rgba(255, 255, 255, 0.25); flex: none; }
.sw-run__leg[data-on] { background: var(--sc-gold); }
.sw-run__roadline { margin: 0; display: inline-flex; align-items: center; gap: 6px;
  font-size: clamp(15px, 2.4vmin, 18px); font-weight: 700; color: var(--sc-text); }
.sw-run__roadline svg { width: 26px; height: 26px; flex: none; }
@media (prefers-reduced-motion: reduce) { .sw-run__upip[data-fresh], .sw-run__stop[data-state='won'],
  .sw-run__stop[data-state='next'] { animation: none; } }
/* A laptop-height landscape card has no spare rows: the road goes on one line, small, and the
   meter's pips shrink to a thin row under its line (fix29b, panel23e-a F3: hiding them left a
   phone on its side with no meter and no road at all). */
@media (orientation: landscape) and (max-height: 800px) {
  .sw-run__upips { gap: 3px; margin: -3px 0 1px; }
  .sw-run__upip { width: 8px; height: 8px; border-width: 1.5px; }
  /* road29: in a row the stops' pop room (padding-block 12px on a 26 px row) hung 12 px out of the
     road's box, a real spill the layout guard skipped only while the card's 200 ms fade-in held
     its opacity at 0. The road keeps that room inside its own box now, net zero to the card. */
  .sw-run__road { flex-direction: row; justify-content: center; gap: 12px; margin-top: 0;
    padding-block: 10px; margin-block: -10px; }
  /* polish32: the won stop's overshoot (~1.3x of 22 px) still spilt the row for a frame or two; 4 px
     of pop room, net zero, inside the road's own 10 px. */
  .sw-run__stops { padding-block: 4px; margin-block: -4px; }
  .sw-run__stop { width: 22px; height: 22px; font-size: 12px; }
  .sw-run__stop[data-boss] { width: 26px; height: 26px; }
  .sw-run__stopico, .sw-run__stop[data-boss] .sw-run__stopico { width: 14px; height: 14px; }
  .sw-run__roadline { font-size: 15px; }
  .sw-run__roadline svg { width: 22px; height: 22px; }
}
/* ...and its town chip, heroes line and counts share a row, which is the road's room. */
@media (orientation: landscape) and (min-height: 461px) and (max-height: 800px) {
  .sw-run__win:has(.sw-run__road) .sw-run__tail { flex-flow: row wrap; justify-content: center;
    align-items: center; column-gap: 12px; row-gap: 6px; }
  .sw-run__win:has(.sw-run__road) .sw-run__tail > .sw-run__chips { margin-top: 0; }
}
/* fix29b: a phone on its side keeps the road's stops too, smaller and tight. */
@media (orientation: landscape) and (max-height: 520px) {
  .sw-run__stop { width: 18px; height: 18px; font-size: 10px; border-width: 1.5px; }
  .sw-run__stop[data-boss] { width: 22px; height: 22px; }
  .sw-run__stopico, .sw-run__stop[data-boss] .sw-run__stopico { width: 12px; height: 12px; }
  .sw-run__leg { width: 8px; height: 2px; }
  .sw-run__road { gap: 8px; padding-block: 6px; margin-block: -6px; }
}
.sw-stars--map { display: block; font-size: 14px; margin-top: 2px; white-space: nowrap; }
.sw-stars-tally { color: var(--sc-gold); font-weight: 800; font-size: 16px; white-space: nowrap; }
.sw-run__pip[data-stars='3'] { background: var(--sc-gold); border-color: var(--sc-gold); }
.sw-stars-sum { text-align: center; margin: 6px 0 10px; }
.sw-stars-sum__big { margin: 0; font-size: clamp(32px, 9vmin, 48px); font-weight: 800; color: var(--sc-gold); }
.sw-stars-sum__row { margin: 4px 0 0; font-size: 16px; letter-spacing: 1px; color: var(--sc-gold);
  word-spacing: 6px; }
`;

function ensureStarStyles(doc: Document): void {
  if (doc.getElementById('sw-run-stars')) return;
  const st = doc.createElement('style');
  st.id = 'sw-run-stars';
  st.textContent = STAR_STYLE;
  doc.head.append(st);
}

/**
 * `?scene=daily`: the Daily Squall bench. Shows a day's squall (today in UTC by default; step or
 * pick any date), plays it through the real controller with the bot, watched on a small board,
 * then records the result in the daily slot and shows the result card with the share text.
 *
 * `?seed=<n>` seeds the bot (default 1). Dev only: main.ts never loads this in production.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { loadContent } from '../../content';
import { HEROES } from '../../content/registry';
import { type Controller, chooseBotAction, createController } from '../../game/controller';
import { battleState } from '../../game/controller/replay';
import {
  addDays,
  createDailySave,
  createGlassTrack,
  type DailyResult,
  type DailySave,
  type DailySetup,
  dailyResult,
  dailySetup,
  type GlassTrack,
  isDateKey,
  msUntilNextSquall,
  readRecord,
  recordResult,
  reportDaily,
  streaks,
  utcDateKey,
} from '../../game/daily';
import { type DailyCard, mountDailyCard } from '../../game/daily/card';
import type { SwCtx } from '../../game/engine';
import { linearRgb, PALETTE as P } from '../../game/palette';
import type { DevRoutes } from '../../game/routes';
import { createRules } from '../../rules/index';
import { createRng, type RngState } from '../../rules/rng';
import type { BattleState, TileKind } from '../../rules/types';

const SEA = linearRgb(P.deepSea);
const MUTED = 'rgba(221, 210, 179, 0.72)';

const CSS = `
.swd { position: absolute; inset: 0; overflow-y: auto; box-sizing: border-box; pointer-events: auto;
  padding: max(10px, var(--sw-safe-top, 0px)) max(14px, var(--sw-safe-right, 0px))
    max(16px, var(--sw-safe-bottom, 0px)) max(14px, var(--sw-safe-left, 0px));
  color: ${P.bone}; font-family: var(--sw-font-body, sans-serif); -webkit-overflow-scrolling: touch; }
.swd__grid { display: grid; gap: 14px; grid-template-columns: 1fr; max-width: 980px; margin: 0 auto; }
@media (orientation: landscape) {
  .swd__grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
}
.swd h1 { margin: 0; font-family: var(--sw-font-display, sans-serif); font-size: 26px; line-height: 1.05;
  letter-spacing: 0.04em; text-transform: uppercase; color: ${P.whitewash}; }
.swd h2 { margin: 0 0 4px; font-family: var(--sw-font-display, sans-serif); font-size: 20px;
  letter-spacing: 0.04em; text-transform: uppercase; color: ${P.whitewash}; }
.swd p { margin: 0; font-size: 13px; line-height: 1.4; }
.swd .swd__muted { color: ${MUTED}; }
.swd__row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 8px 0; }
.swd button { min-height: 44px; min-width: 44px; padding: 0 14px; font-family: var(--sw-font-display, sans-serif);
  font-size: 16px; letter-spacing: 0.05em; text-transform: uppercase; color: ${P.bone};
  background: ${P.slate}; border: 2px solid ${P.outline}; border-radius: 3px; cursor: pointer; }
.swd button.swd__go { color: ${P.outline}; background: ${P.bone}; }
.swd button:disabled { opacity: 0.45; cursor: default; }
.swd input[type='date'] { min-height: 44px; box-sizing: border-box; padding: 0 8px; font: inherit;
  font-size: 15px; color: ${P.bone}; background: ${P.deepSea}; border: 2px solid ${P.moss};
  border-radius: 3px; color-scheme: dark; }
.swd__panel { background: ${P.slate}; border: 2px solid ${P.outline}; border-radius: 4px; padding: 10px 12px; }
.swd__facts { display: grid; grid-template-columns: auto 1fr; gap: 3px 12px; margin-top: 8px; font-size: 13px; }
.swd__facts dt { color: ${MUTED}; text-transform: uppercase; letter-spacing: 0.06em; font-size: 11px;
  align-self: center; }
.swd__facts dd { margin: 0; }
.swd__board { display: grid; grid-template-columns: repeat(8, 1fr); gap: 2px; width: 100%;
  max-width: 300px; aspect-ratio: 1; margin: 8px 0 4px; background: ${P.outline}; padding: 2px;
  box-sizing: border-box; border-radius: 3px; }
.swd__cell { position: relative; border-radius: 1px; display: flex; align-items: center;
  justify-content: center; font-family: var(--sw-font-display, sans-serif); font-size: 13px; }
.swd__cell[data-k='ground'] { background: ${P.moss}; }
.swd__cell[data-k='wet'] { background: ${P.moss}; box-shadow: inset 0 0 0 3px ${P.tide}; }
.swd__cell[data-k='water'] { background: ${P.tide}; }
.swd__cell[data-k='ice'] { background: ${P.rime}; }
.swd__cell[data-k='chasm'] { background: ${P.deepSea}; }
.swd__cell[data-k='rock'], .swd__cell[data-k='mountain'] { background: ${P.slate}; }
.swd__cell[data-k='house'] { background: ${P.lamp}; }
.swd__cell[data-k='ruin'] { background: ${P.slate}; box-shadow: inset 0 0 0 2px ${P.lamp}; }
.swd__cell[data-spawn='true'] { outline: 2px dashed ${P.signal}; outline-offset: -3px; }
.swd__unit { width: 74%; height: 74%; border-radius: 50%; display: flex; align-items: center;
  justify-content: center; line-height: 1; }
.swd__unit[data-side='wright'] { background: ${P.bone}; color: ${P.outline}; }
.swd__unit[data-side='drowned'] { background: ${P.outline}; color: ${P.signal}; border: 2px solid ${P.signal};
  box-sizing: border-box; }
.swd__unit[data-frozen='true'] { box-shadow: 0 0 0 2px ${P.rime}; }
.swd__status { font-size: 14px; }
.swd__glass { letter-spacing: 2px; }
.swd__glass i { display: inline-block; width: 10px; height: 16px; margin-right: 2px; border-radius: 2px;
  background: ${P.lamp}; vertical-align: -3px; }
.swd__glass i[data-lost='true'] { background: ${P.outline}; box-shadow: inset 0 0 0 1px ${P.moss}; }
.swd__days { list-style: none; margin: 6px 0 0; padding: 0; font-size: 13px; }
.swd__days li { display: flex; justify-content: space-between; gap: 8px; padding: 4px 0;
  border-top: 1px solid ${P.outline}; }
`;

const WRIGHT_NAME: Record<string, string> = Object.fromEntries(
  Object.entries(HEROES).map(([id, h]) => [id, h.name]),
);
const STEP_S = 0.07;

function hoursLeft(now: Date): string {
  const m = Math.ceil(msUntilNextSquall(now) / 60_000);
  const h = Math.floor(m / 60);
  return h > 0 ? `${h} h ${m % 60} min` : `${m} min`;
}

export default function dailyScene(ctx: SwCtx, routes: DevRoutes): Scene<unknown, Frame, Camera> {
  const content = loadContent();
  const rules = createRules(content);
  let save: DailySave | null = null;

  let root: HTMLElement | null = null;
  let style: HTMLStyleElement | null = null;
  let card: DailyCard | null = null;

  let date = utcDateKey(new Date());
  let daily: DailySetup = dailySetup(content, date);
  let ctl: Controller = createController(rules, { initial: battleState(rules, daily.battle) });
  let track: GlassTrack = createGlassTrack(daily.battle.glassMax);
  let bot: RngState = createRng(`daily-bot/${routes.seed ?? 1}`);
  let playing = false;
  let finished: DailyResult | null = null;
  let clock = 0;

  // Elements filled in enter().
  const el: Record<string, HTMLElement> = {};
  const cells: HTMLElement[] = [];

  const refreshSetup = () => {
    el.title!.textContent = `Daily Squall${daily.number >= 1 ? ` #${daily.number}` : ''}`;
    const today = utcDateKey(new Date());
    el.sub!.textContent =
      date === today
        ? `${date} · today (UTC) · next squall in ${hoursLeft(new Date())}`
        : `${date} · ${date < today ? 'a past squall' : 'a future squall'}`;
    (el.date as HTMLInputElement).value = date;
    el.map!.textContent = daily.mapName;
    el.blurb!.textContent = daily.blurb ?? '';
    el.region!.textContent = content.regions[daily.regionId]?.name ?? daily.regionId;
    el.loadout!.textContent =
      daily.upgrades
        .map((u) => {
          const d = content.upgrades[u];
          return d ? `${WRIGHT_NAME[d.wright] ?? d.wright}: ${d.name}` : u;
        })
        .join(' · ') || 'None';
    const w = content.text.weather[daily.weather];
    el.weather!.textContent = `One more ${w?.name ?? daily.weather} card in the Almanac`;
    el.seed!.textContent = daily.seed;
  };

  const refreshBoard = () => {
    const b = ctl.state.battle;
    if (!b) return;
    const spawns = new Set(b.spawns.filter((s) => !s.hidden).map((s) => s.y * b.width + s.x));
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i] as HTMLElement;
      const t = b.tiles[i];
      let k: TileKind | 'wet' | 'ruin' = t?.kind ?? 'chasm';
      if (k === 'ground' && (t?.wet ?? 0) > 0) k = 'wet';
      if (k === 'house' && (t?.hits ?? 0) > 0) k = 'ruin';
      cell.dataset.k = k;
      cell.dataset.spawn = String(spawns.has(i));
      cell.textContent = '';
    }
    for (const u of b.units) {
      for (let dy = 0; dy < u.size; dy++) {
        for (let dx = 0; dx < u.size; dx++) {
          const cell = cells[(u.y + dy) * b.width + u.x + dx];
          if (!cell) continue;
          const dot = cell.ownerDocument.createElement('span');
          dot.className = 'swd__unit';
          dot.dataset.side = u.side;
          dot.dataset.frozen = String(u.frozen);
          dot.textContent = u.side === 'wright' ? (u.id[0] ?? '').toUpperCase() : String(u.hp);
          cell.append(dot);
        }
      }
    }
    const phase =
      b.phase === 'won'
        ? 'Won'
        : b.phase === 'lost'
          ? 'Lost'
          : b.phase === 'deploy'
            ? 'Deploy'
            : 'Turn';
    const turn = b.turnLimit > 0 ? `${b.turn}/${b.turnLimit}` : `${b.turn}`;
    el.status!.textContent =
      b.phase === 'won' || b.phase === 'lost' ? `${phase} on turn ${turn}` : `${phase} ${turn}`;
    const glass = el.glass!;
    glass.textContent = '';
    for (let i = 0; i < b.glassMax; i++) {
      const m = glass.ownerDocument.createElement('i');
      m.dataset.lost = String(i >= b.glass);
      glass.append(m);
    }
    glass.setAttribute('aria-label', `Glass ${b.glass} of ${b.glassMax}`);
  };

  const refreshDays = () => {
    if (!save) return;
    const rec = readRecord(save);
    const today = utcDateKey(new Date());
    const st = streaks(rec, today);
    el.streak!.textContent = `Streak: ${st.played} days played, ${st.won} won. Longest: ${st.longestPlayed} played, ${st.longestWon} won.`;
    const list = el.days!;
    list.textContent = '';
    const dates = Object.keys(rec.days).sort().reverse().slice(0, 7);
    for (const d of dates) {
      const day = rec.days[d];
      if (!day) continue;
      const li = list.ownerDocument.createElement('li');
      const a = li.ownerDocument.createElement('span');
      a.textContent = d;
      const b = li.ownerDocument.createElement('span');
      b.textContent = `${day.best.won ? 'Won' : 'Lost'} · glass ${day.best.glass}/${day.best.glassMax} · ${day.attempts} ${day.attempts === 1 ? 'try' : 'tries'}`;
      li.append(a, b);
      list.append(li);
    }
    if (!dates.length) {
      const li = list.ownerDocument.createElement('li');
      li.textContent = 'No squalls played yet.';
      list.append(li);
    }
  };

  const refreshButtons = () => {
    const over = finished !== null;
    (el.play as HTMLButtonElement).textContent = playing ? 'Pause' : 'Play with the bot';
    (el.play as HTMLButtonElement).disabled = over;
    (el.skip as HTMLButtonElement).disabled = over;
  };

  const finish = () => {
    const b = ctl.state.battle as BattleState;
    playing = false;
    finished = dailyResult(daily, b, track.losses());
    const rec = save ? recordResult(save, finished) : null;
    reportDaily(finished, null);
    const day = rec?.days[date];
    card?.dispose();
    card = mountDailyCard(el.result!, {
      result: day?.best ?? finished,
      number: daily.number,
      // Streaks count back from today: show them for today's squall only.
      streaks: rec && date === utcDateKey(new Date()) ? streaks(rec, date) : null,
      attempts: day?.attempts ?? 1,
      action: { label: 'Play again', run: () => load(date) },
    });
    card.el.scrollIntoView({ block: 'nearest' });
    refreshDays();
    refreshButtons();
  };

  /** One bot action; finishes the squall when it is over. Returns false when nothing is left. */
  const step = (): boolean => {
    const b = ctl.state.battle;
    if (!b || b.phase === 'won' || b.phase === 'lost') {
      if (!finished) finish();
      return false;
    }
    const a = chooseBotAction(rules, ctl.state, bot);
    if (!a) {
      if (!finished) finish();
      return false;
    }
    ctl.dispatch(a);
    return true;
  };

  const load = (d: string) => {
    if (!isDateKey(d)) return;
    date = d;
    daily = dailySetup(content, date);
    ctl = createController(rules, { initial: battleState(rules, daily.battle) });
    track = createGlassTrack(daily.battle.glassMax);
    const b0 = ctl.state.battle;
    if (b0) track.note(b0);
    ctl.subscribe((_e, s) => {
      if (s.battle) track.note(s.battle);
    });
    bot = createRng(`daily-bot/${routes.seed ?? 1}/${date}`);
    playing = false;
    finished = null;
    card?.dispose();
    card = null;
    refreshSetup();
    refreshBoard();
    refreshButtons();
  };

  return {
    name: 'dev:daily',
    enter() {
      const doc = ctx.ui.layers.panels.ownerDocument;
      save = createDailySave();
      style = doc.createElement('style');
      style.textContent = CSS;
      doc.head.append(style);
      root = doc.createElement('section');
      root.className = 'swd';
      root.dataset.testid = 'daily-bench';
      const make = <K extends keyof HTMLElementTagNameMap>(
        into: HTMLElement,
        tag: K,
        cls = '',
        text = '',
        key?: string,
      ): HTMLElementTagNameMap[K] => {
        const e = doc.createElement(tag);
        if (cls) e.className = cls;
        if (text) e.textContent = text;
        if (key) {
          el[key] = e;
          e.dataset.testid = `daily-${key}`;
        }
        into.append(e);
        return e;
      };
      const btn = (into: HTMLElement, text: string, on: () => void, key?: string, cls = '') => {
        const b = make(into, 'button', cls, text, key);
        b.type = 'button';
        b.addEventListener('click', on);
        return b;
      };

      const grid = make(root, 'div', 'swd__grid');

      // Left: the day and its setup.
      const left = make(grid, 'div');
      make(left, 'h1', '', '', 'title');
      make(left, 'p', 'swd__muted', '', 'sub');
      const dates = make(left, 'div', 'swd__row');
      btn(dates, '◀', () => load(addDays(date, -1)), 'prev').setAttribute(
        'aria-label',
        'Day before',
      );
      const input = make(dates, 'input', '', '', 'date');
      input.type = 'date';
      input.setAttribute('aria-label', 'Squall date');
      input.addEventListener('change', () => load(input.value));
      btn(dates, '▶', () => load(addDays(date, 1)), 'next').setAttribute('aria-label', 'Day after');
      btn(dates, 'Today', () => load(utcDateKey(new Date())), 'today');

      const setup = make(left, 'div', 'swd__panel');
      make(setup, 'h2', '', '', 'map');
      make(setup, 'p', 'swd__muted', '', 'blurb');
      const facts = make(setup, 'dl', 'swd__facts');
      const fact = (label: string, key: string) => {
        make(facts, 'dt', '', label);
        make(facts, 'dd', '', '', key);
      };
      fact('Region', 'region');
      fact('Upgrades', 'loadout');
      fact('Weather', 'weather');
      fact('Seed', 'seed');

      make(left, 'p', 'swd__muted', '', 'streak').style.marginTop = '10px';
      make(left, 'ul', 'swd__days', '', 'days');

      // Right: the board, the bot and the result.
      const right = make(grid, 'div');
      const play = make(right, 'div', 'swd__panel');
      const st = make(play, 'div', 'swd__row');
      make(st, 'span', 'swd__status', '', 'status');
      make(st, 'span', 'swd__glass', '', 'glass');
      const board = make(play, 'div', 'swd__board', '', 'board');
      for (let i = 0; i < 64; i++) cells.push(make(board, 'div', 'swd__cell'));
      const ctrls = make(play, 'div', 'swd__row');
      btn(
        ctrls,
        'Play with the bot',
        () => {
          playing = !playing;
          refreshButtons();
        },
        'play',
        'swd__go',
      );
      btn(
        ctrls,
        'Skip to the end',
        () => {
          for (let i = 0; i < 4000 && step(); i++);
          refreshBoard();
        },
        'skip',
      );
      btn(ctrls, 'Reset', () => load(date), 'reset');
      make(right, 'div', '', '', 'result').style.marginTop = '12px';

      ctx.ui.layers.panels.append(root);
      load(date);
      refreshDays();
    },
    exit() {
      card?.dispose();
      card = null;
      root?.remove();
      root = null;
      style?.remove();
      style = null;
      save?.dispose();
      save = null;
      cells.length = 0;
    },
    update(dt) {
      if (!playing) return;
      clock += dt;
      if (clock < STEP_S) return;
      clock = 0;
      step();
      refreshBoard();
    },
    render(frame) {
      frame.clearColor.r = SEA.r;
      frame.clearColor.g = SEA.g;
      frame.clearColor.b = SEA.b;
    },
  };
}

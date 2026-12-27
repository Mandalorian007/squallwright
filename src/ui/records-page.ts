/**
 * records21: the title's Records page. Lifetime counts (a two-column grid of numbers) and the
 * hub's achievements, each earned or not, with its name and a one-line how-to. Works with the hub
 * off: everything comes from this device's slots (game/records.ts). The same storm-glass card as
 * the Battles list (it shares that sheet), one screen that scrolls, mobile first (390x844).
 *
 * Copy: text.json `lifetime` (`LIFETIME_FALLBACK` if a pack has none). Pure DOM; no state.
 */
import { t } from '../content/copy';
import type { LifetimeText } from '../content/types';
import type { AchievementRow, RecordsStats } from '../game/records';
import { ensureLevelsStyle } from './battle-list';
import { TOKENS } from './carnival';
import { iconSvg } from './glyphs';

export const LIFETIME_FALLBACK: LifetimeText = {
  title: t('lifetime.title'),
  note: t('lifetime.note'),
  statsHeading: t('lifetime.statsHeading'),
  achievementsHeading: t('lifetime.achievementsHeading'),
  earned: t('lifetime.earned'),
  notYet: t('lifetime.notYet'),
  done: t('lifetime.done'),
  stats: {
    runsStarted: t('lifetime.stats.runsStarted'),
    runsWon: t('lifetime.stats.runsWon'),
    battlesWon: t('lifetime.stats.battlesWon'),
    bossesBeaten: t('lifetime.stats.bossesBeaten'),
    drownedBeaten: t('lifetime.stats.drownedBeaten'),
    bestStreak: t('lifetime.stats.bestStreak'),
    stars: t('lifetime.stats.stars'),
  },
  achievements: {},
};

/** The page's numbers, in the order shown. */
const STAT_ORDER: readonly (keyof RecordsStats & keyof LifetimeText['stats'])[] = [
  'runsStarted',
  'runsWon',
  'battlesWon',
  'bossesBeaten',
  'drownedBeaten',
  'bestStreak',
  'stars',
];

const CSS = `
.sw-records__sub { margin: 0; font-family: var(--sc-font); font-size: 17px; font-weight: 800;
  letter-spacing: 0.04em; text-transform: uppercase; color: var(--sc-soft); }
.sw-records__grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 0; }
.sw-records__stat { ${TOKENS} margin: 0; display: flex; flex-direction: column; gap: 2px; padding: 6px 10px;
  border-radius: 12px; border: 3px solid var(--sc-line);
  background: linear-gradient(180deg, rgba(50, 76, 82, 0.94) 0%, rgba(28, 46, 51, 0.94) 100%);
  box-shadow: inset 0 0 0 1px var(--sc-rim), inset 0 1px 0 rgba(225, 245, 240, 0.22); }
.sw-records__stat dt { order: 2; font-size: 14px; line-height: 1.15; color: var(--sc-soft); }
.sw-records__stat dd { order: 1; margin: 0; font-family: var(--sc-font); font-weight: 900; font-size: 24px;
  line-height: 1; color: var(--sc-text); text-shadow: 0 2px 0 var(--sc-line); }
.sw-records__stat[data-stat="stars"] { grid-column: 1 / -1; flex-direction: row; align-items: center; gap: 10px; }
.sw-records__stat[data-stat="stars"] dt { order: 2; }
.sw-records__stat[data-stat="stars"] dd { color: var(--sc-gold); display: flex; align-items: center; gap: 4px; }
.sw-records__stat[data-stat="stars"] .sw-ico { width: 22px; height: 22px; }
.sw-records__achs { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; list-style: none; }
.sw-records__ach { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 6px 12px;
  border-radius: 12px; border: 3px dashed rgba(185, 205, 202, 0.28); background: rgba(16, 28, 32, 0.72); }
.sw-records__ach[data-earned] { border-style: solid; border-color: var(--sc-line);
  background: linear-gradient(180deg, rgba(50, 76, 82, 0.94) 0%, rgba(28, 46, 51, 0.94) 100%);
  box-shadow: inset 0 0 0 1px var(--sc-rim), inset 0 1px 0 rgba(225, 245, 240, 0.22); }
.sw-records__mark { flex: none; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%;
  border: 2px dashed rgba(185, 205, 202, 0.35); color: transparent; }
.sw-records__ach[data-earned] .sw-records__mark { border: none; background: var(--sc-gold-bg); color: var(--sc-ink); }
.sw-records__mark .sw-ico { width: 18px; height: 18px; stroke: none; }
.sw-records__words { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.sw-records__name { font-family: var(--sc-font); font-weight: 800; font-size: 18px; line-height: 1.1; }
.sw-records__how { font-size: 14px; line-height: 1.25; color: var(--sc-soft); }
.sw-records__ach:not([data-earned]) .sw-records__name { color: rgba(221, 232, 230, 0.72); }
@media (orientation: landscape) and (max-height: 500px) {
  .sw-records__grid { grid-template-columns: repeat(4, 1fr); }
  .sw-records__stat[data-stat="stars"] { grid-column: auto; }
  .sw-records__achs { display: grid; grid-template-columns: 1fr 1fr; }
}
`;

function ensureStyle(doc: Document): void {
  ensureLevelsStyle(doc);
  if (doc.getElementById('sw-records-style')) return;
  const st = doc.createElement('style');
  st.id = 'sw-records-style';
  st.textContent = CSS;
  doc.head.append(st);
}

function mk<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  cls: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = doc.createElement(tag);
  el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

export interface RecordsPageOptions {
  stats: RecordsStats;
  achievements: readonly AchievementRow[];
  words?: LifetimeText;
  onDone(): void;
}

/** The page's panel content (the caller puts it on the panel stack). */
export function buildRecordsPage(doc: Document, opts: RecordsPageOptions): HTMLElement {
  ensureStyle(doc);
  const w = opts.words ?? LIFETIME_FALLBACK;
  const root = mk(doc, 'div', 'sw-levels sw-records');
  root.dataset.testid = 'records';
  const top = mk(doc, 'div', 'sw-levels__top');
  top.append(mk(doc, 'h2', 'sw-levels__kicker', w.title));
  const body = mk(doc, 'div', 'sw-levels__list');

  const grid = mk(doc, 'dl', 'sw-records__grid');
  grid.setAttribute('aria-label', w.statsHeading);
  for (const k of STAT_ORDER) {
    const cell = mk(doc, 'div', 'sw-records__stat');
    cell.dataset.stat = k;
    cell.dataset.testid = `records-${k}`;
    cell.dataset.value = String(opts.stats[k]);
    const dd = mk(doc, 'dd', '');
    if (k === 'stars') dd.append(iconSvg('star'));
    dd.append(doc.createTextNode(String(opts.stats[k])));
    cell.append(mk(doc, 'dt', '', w.stats[k]), dd);
    grid.append(cell);
  }

  const earnedCount = opts.achievements.filter((a) => a.earned).length;
  const achHead = mk(
    doc,
    'h3',
    'sw-records__sub',
    `${w.achievementsHeading} ${earnedCount}/${opts.achievements.length}`,
  );
  achHead.dataset.testid = 'records-ach-count';
  const list = mk(doc, 'ul', 'sw-records__achs');
  for (const a of opts.achievements) {
    const row = mk(doc, 'li', 'sw-records__ach');
    row.dataset.testid = `ach-${a.id}`;
    if (a.earned) row.dataset.earned = '';
    const how = w.achievements[a.id] ?? '';
    row.setAttribute('aria-label', `${a.title}. ${a.earned ? w.earned : w.notYet}. ${how}`.trim());
    const mark = mk(doc, 'span', 'sw-records__mark');
    mark.setAttribute('aria-hidden', 'true');
    mark.append(iconSvg('check'));
    const words = mk(doc, 'span', 'sw-records__words');
    words.append(mk(doc, 'span', 'sw-records__name', a.title));
    if (how) words.append(mk(doc, 'span', 'sw-records__how', how));
    row.append(mark, words);
    list.append(row);
  }

  body.append(mk(doc, 'h3', 'sw-records__sub', w.statsHeading), grid, achHead, list);
  const done = mk(doc, 'button', 'sw-levels__btn', w.done);
  done.type = 'button';
  done.dataset.testid = 'records-done';
  done.addEventListener('click', () => opts.onDone());
  const foot = mk(doc, 'div', 'sw-levels__foot');
  foot.append(done);
  root.append(top, mk(doc, 'p', 'sw-levels__note', w.note), body, foot);
  return root;
}

/** The panel stack's push, as much of it as this needs (the engine's `ui.stack`). */
interface StackLike {
  push(opts: {
    content: HTMLElement;
    label: string;
    modal: boolean;
    dismissible: boolean;
    closeOnBackdrop?: boolean;
    className?: string;
  }): { close(): void };
}

/** Open the Records page on the panel stack. */
export function openRecordsPage(
  stack: StackLike,
  doc: Document,
  opts: Omit<RecordsPageOptions, 'onDone'>,
): { close(): void } {
  let handle: { close(): void } | null = null;
  const el = buildRecordsPage(doc, { ...opts, onDone: () => handle?.close() });
  handle = stack.push({
    content: el,
    label: (opts.words ?? LIFETIME_FALLBACK).title,
    modal: true,
    dismissible: true,
    closeOnBackdrop: true,
    className: 'sw-panel-host',
  });
  return handle;
}

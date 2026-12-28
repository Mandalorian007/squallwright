/**
 * records21: the title's Records page. Lifetime counts (a two-column grid of numbers) and the
 * hub's achievements, each earned or not, with its name and a one-line how-to. Works with the hub
 * off: everything comes from this device's slots (game/records.ts). The same storm-glass card as
 * the Battles list (it shares that sheet), one screen that scrolls, mobile first (390x844).
 *
 * Copy: text.json `lifetime` (`LIFETIME_FALLBACK` if a pack has none). Pure DOM; no state.
 */
import { hasCopy, t, tx } from '../content/copy';
import type { LifetimeText } from '../content/types';
import type { AchievementRow, RecordsStats } from '../game/records';
import { ensureLevelsStyle } from './battle-list';
import { TOKENS } from './carnival';
import { iconSvg } from './glyphs';
import { starsToGo } from './words';

/** unlocks21: one unlock as the page shows it (names resolved by the caller). */
export interface UnlockView {
  id: string;
  /** The upgrade's or colour scheme's name. */
  name: string;
  /** What it is: "An upgrade for Hesper, in new runs". */
  line: string;
  /** Total stars it needs. */
  stars: number;
  earned: boolean;
}

/** unlocks21: the Unlocks section: star progress, the list, and the hero colour row. */
export interface UnlocksSection {
  /** The player's total stars. */
  got: number;
  rows: readonly UnlockView[];
  /** The colour schemes earned so far (the row hides with none). */
  schemes: readonly { id: string; name: string }[];
  /** The chosen scheme, or null for the usual colours. */
  chosen: string | null;
  onScheme(id: string | null): void;
}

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
.sw-records__ulk-star { flex: none; display: grid; place-items: center; min-width: 56px; height: 30px; padding: 0 6px;
  border-radius: 15px; border: 2px dashed rgba(185, 205, 202, 0.35); font-family: var(--sc-font); font-weight: 800;
  font-size: 15px; color: rgba(221, 232, 230, 0.72); white-space: nowrap; }
.sw-records__ach[data-earned] .sw-records__ulk-star { border: none; background: var(--sc-gold-bg); color: var(--sc-ink); }
.sw-records__colours { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sw-records__colours-label { font-size: 15px; color: var(--sc-soft); margin-right: 2px; }
.sw-records__scheme { min-height: 44px; padding: 0 14px; border-radius: 12px; border: 3px solid var(--sc-line);
  background: rgba(16, 28, 32, 0.72); color: var(--sc-text); font-family: var(--sc-font); font-weight: 800;
  font-size: 16px; cursor: pointer; }
.sw-records__scheme[aria-pressed="true"] { box-shadow: inset 0 0 0 3px var(--sc-gold); }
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
  /** unlocks21: the star unlocks (absent: no section). */
  unlocks?: UnlocksSection;
  onDone(): void;
}

/** unlocks21: the Unlocks heading, its rows and (once a scheme is earned) the colour row. */
function unlocksSection(doc: Document, u: UnlocksSection): HTMLElement[] {
  // polish31 (panel23g-a #2): the same words as the cards, the stars still to earn ("6 ★ to
  // unlock Dusk"; a row: "6 ★ to go"), never a total out of a threshold.
  const next = u.rows.find((r) => !r.earned);
  const head = mk(
    doc,
    'h3',
    'sw-records__sub',
    `${t('unlocks.heading')} · ${
      next
        ? t('flow.reward.unlockNext', {
            n: starsToGo({ got: u.got, need: next.stars }),
            name: next.name,
          })
        : t('unlocks.allEarned')
    }`,
  );
  head.dataset.testid = 'records-unlocks-progress';
  const note = mk(doc, 'p', 'sw-records__how', t('unlocks.note'));
  const list = mk(doc, 'ul', 'sw-records__achs');
  for (const r of u.rows) {
    const row = mk(doc, 'li', 'sw-records__ach');
    row.dataset.testid = `unlock-${r.id}`;
    if (r.earned) row.dataset.earned = '';
    const badge = mk(
      doc,
      'span',
      'sw-records__ulk-star',
      r.earned
        ? t('unlocks.earned')
        : t('unlocks.progress', { n: starsToGo({ got: u.got, need: r.stars }) }),
    );
    const words = mk(doc, 'span', 'sw-records__words');
    words.append(
      mk(doc, 'span', 'sw-records__name', r.name),
      mk(doc, 'span', 'sw-records__how', r.line),
    );
    row.setAttribute('aria-label', `${r.name}. ${badge.textContent}. ${r.line}`);
    row.append(badge, words);
    list.append(row);
  }
  const out: HTMLElement[] = [head, note, list];
  if (u.schemes.length > 0) {
    const bar = mk(doc, 'div', 'sw-records__colours');
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', t('unlocks.colours'));
    bar.append(mk(doc, 'span', 'sw-records__colours-label', t('unlocks.colours')));
    const btns: HTMLButtonElement[] = [];
    const opt = (id: string | null, name: string) => {
      const b = mk(doc, 'button', 'sw-records__scheme', name);
      b.type = 'button';
      b.dataset.testid = `scheme-${id ?? 'usual'}`;
      b.dataset.scheme = id ?? '';
      b.setAttribute('aria-pressed', String(u.chosen === id));
      b.addEventListener('click', () => {
        for (const o of btns) o.setAttribute('aria-pressed', String(o === b));
        u.onScheme(id);
      });
      btns.push(b);
      bar.append(b);
    };
    opt(null, t('unlocks.usual'));
    for (const sc of u.schemes) opt(sc.id, sc.name);
    out.push(bar);
  }
  return out;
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
    // i18n2: the hub's names are English; the page shows the copy table's (words.ach.<id>).
    const name = hasCopy(`words.ach.${a.id}`) ? tx(`words.ach.${a.id}`) : a.title;
    row.setAttribute('aria-label', `${name}. ${a.earned ? w.earned : w.notYet}. ${how}`.trim());
    const mark = mk(doc, 'span', 'sw-records__mark');
    mark.setAttribute('aria-hidden', 'true');
    mark.append(iconSvg('check'));
    const words = mk(doc, 'span', 'sw-records__words');
    words.append(mk(doc, 'span', 'sw-records__name', name));
    if (how) words.append(mk(doc, 'span', 'sw-records__how', how));
    row.append(mark, words);
    list.append(row);
  }

  body.append(mk(doc, 'h3', 'sw-records__sub', w.statsHeading), grid);
  if (opts.unlocks) body.append(...unlocksSection(doc, opts.unlocks));
  body.append(achHead, list);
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

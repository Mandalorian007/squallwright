/**
 * levels21: the title's Battles list. Every battle by region, its name and best stars; a won
 * battle (bosses too) is a button that replays it, one not yet won is dim with "Win it in a run".
 * The same storm-glass card as How to play, one screen that scrolls, mobile first (390x844).
 *
 * Also the replay's result: `decorateReplayResult` turns the HUD's result panel buttons into
 * Replay / Back and adds the best-stars line ("Best ★★★ · New best!"). flow23 (panel23 #9): a
 * win short of three stars reads "Replay for ★★★" instead, the completionist's next step.
 *
 * Copy: text.json `levels` (`LEVELS_FALLBACK` if a pack has none). Pure DOM; no state of its own.
 */
import { sting } from '../audio/stings';
import { t } from '../content/copy';
import type { LevelsText } from '../content/types';
import { prefersReducedMotion } from '../game/a11y/motion';
import type { ListBattle, ListRegion } from '../game/battles';
import { bonusCount } from '../rules/bonus';
import { battleGoals, type GoalId } from '../rules/goals';
import type { BattleState, BonusDef } from '../rules/types';
import { TOKENS } from './carnival';
import { iconSvg } from './glyphs';
import { type OneMoreView, oneMoreCard } from './one-more';
import { bonusLine, unlockWords } from './words';

/** The shipped words (text.json `levels`), for a pack that has none. */
export const LEVELS_FALLBACK: LevelsText = {
  title: t('levels.title'),
  note: t('levels.note'),
  empty: t('levels.empty'),
  locked: t('levels.locked'),
  boss: t('levels.boss'),
  best: t('levels.best'),
  newBest: t('levels.newBest'),
  replay: t('levels.replay'),
  replayFor: t('levels.replayFor'),
  replayForAria: t('levels.replayForAria'),
  back: t('levels.back'),
  done: t('levels.done'),
  stars: t('levels.stars'),
};

/** hook28: seconds after the result opens that "New best!" pops (the others have landed). */
export const NEW_BEST_DELAY = 1.25;

const CSS = `
.tc-panel:has(> .sw-levels), .tc-panel:has(.sw-levels) { ${TOKENS}
  background: var(--sc-glass-solid); border: 3px solid var(--sc-line); border-radius: 20px; color: var(--sc-text);
  box-shadow: inset 0 0 0 1px var(--sc-rim), inset 0 1px 0 rgba(225, 245, 240, 0.22),
    inset 0 0 28px rgba(120, 190, 195, 0.1), 0 5px 0 rgba(2, 8, 10, 0.8), 0 18px 40px rgba(0, 0, 0, 0.5); }
.tc-panel-host:has(.sw-levels) .tc-backdrop { background: var(--sc-scrim); }
.tc-panel-host.sw-levels-instant .tc-backdrop, .tc-panel-host.sw-levels-instant .tc-panel { animation: none; }
.sw-levels { ${TOKENS}
  font-family: var(--sw-font-body); color: var(--sc-text); display: flex; flex-direction: column;
  gap: 10px; width: min(88vw, 460px); max-height: min(86vh, 760px); text-align: left; }
.sw-levels__top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.sw-levels__kicker { margin: 0; font-family: var(--sc-font); font-weight: 900; font-size: 30px;
  line-height: 1; text-transform: uppercase; letter-spacing: 0.02em; text-shadow: 0 3px 0 var(--sc-line); }
.sw-levels__total { display: flex; align-items: center; gap: 4px; font-family: var(--sc-font);
  font-weight: 800; font-size: 22px; color: var(--sc-gold); white-space: nowrap; }
/* fix23a (panel23 #10): the icon ink lives in the HUD's sheet, which a title opened straight
   after a page load has not installed yet: without it the stars drew solid black (SVG's default
   fill), lit or not. The list (and Records) carry their own. */
.sw-levels .sw-ico { fill: currentColor; stroke: var(--sc-line); stroke-width: 1.6;
  stroke-linejoin: round; paint-order: stroke; overflow: visible; }
.sw-levels .sw-ico [data-line] { fill: none; stroke: currentColor; stroke-width: 2.4; }
.sw-levels__total .sw-ico { width: 22px; height: 22px; }
.sw-levels__total small { font-size: 15px; color: var(--sc-soft); font-weight: 700; }
.sw-levels__note { margin: 0; font-size: 15px; line-height: 1.3; color: var(--sc-soft); }
.sw-levels__list { display: flex; flex-direction: column; gap: 12px; overflow-y: auto; min-height: 0;
  padding: 2px 2px 4px; overscroll-behavior: contain; }
.sw-levels__region { margin: 0; display: flex; flex-direction: column; gap: 6px; }
.sw-levels__rname { margin: 0; font-family: var(--sc-font); font-size: 17px; font-weight: 800;
  letter-spacing: 0.04em; text-transform: uppercase; color: var(--sc-soft); }
.sw-levels__row { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 6px 12px;
  border-radius: 12px; border: 3px solid var(--sc-line); font: inherit; color: var(--sc-text); text-align: left;
  background: linear-gradient(180deg, rgba(50, 76, 82, 0.94) 0%, rgba(28, 46, 51, 0.94) 100%);
  box-shadow: inset 0 0 0 1px var(--sc-rim), inset 0 1px 0 rgba(225, 245, 240, 0.22), 0 4px 0 rgba(2, 8, 10, 0.75);
  touch-action: manipulation; }
button.sw-levels__row { cursor: pointer; }
button.sw-levels__row:active { transform: translateY(3px); }
button.sw-levels__row:focus-visible { outline: 3px solid var(--sc-text); outline-offset: 3px; }
.sw-levels__row[data-locked] { background: rgba(16, 28, 32, 0.72); box-shadow: none; border-style: dashed;
  border-color: rgba(185, 205, 202, 0.28); color: rgba(185, 205, 202, 0.6); }
/* es37 (panel23l-b #1, 360x640 Spanish at Larger: "Juncale/s", "La Compue/rta"): a name breaks only
   between words. It is never narrower than its longest word; when that and the stars can't share
   the row, the stars drop under the name, on the right. */
.sw-levels__row { flex-wrap: wrap; row-gap: 2px; }
.sw-levels__name { flex: 1 1 0; min-width: min-content; max-width: 100%; font-family: var(--sc-font);
  font-weight: 800; font-size: 19px; line-height: 1.1; letter-spacing: 0.01em; overflow-wrap: break-word; }
.sw-levels__tail { flex: none; margin-left: auto; display: flex; align-items: center; gap: 10px; }
.sw-levels__boss { margin-left: 6px; padding: 1px 6px; border-radius: 6px; font-size: 12px; font-weight: 800;
  letter-spacing: 0.06em; text-transform: uppercase; vertical-align: 2px; color: var(--sc-ink);
  background: var(--sc-soft); }
.sw-levels__earn { display: block; margin-top: 2px; font-size: 13px;
  font-weight: 700; letter-spacing: 0.02em; color: var(--sc-gold); opacity: 0.85; }
.sw-levels__lock { flex: none; margin-left: auto; font-size: 14px; font-weight: 600; }
.sw-levels__stars { flex: none; display: flex; gap: 2px; }
.sw-levels__star { display: block; color: rgba(185, 205, 202, 0.25); }
.sw-levels__star[data-on] { color: var(--sc-gold); }
.sw-levels__star .sw-ico { width: 24px; height: 24px; }
.sw-levels__row-go { flex: none; display: block; color: var(--sc-text); }
.sw-levels__row-go .sw-ico { width: 18px; height: 18px; }
.sw-levels__empty { margin: 0; font-size: 16px; color: var(--sc-text); }
.sw-levels__btn { flex: 1 1 0; min-height: 56px; padding: 4px 12px; border-radius: 12px; font-family: var(--sc-font);
  font-weight: 800; font-size: 24px; letter-spacing: 0.02em; cursor: pointer; touch-action: manipulation;
  color: var(--sc-text); border: 3px solid var(--sc-line);
  background: linear-gradient(180deg, rgba(50, 76, 82, 0.94) 0%, rgba(28, 46, 51, 0.94) 100%);
  box-shadow: inset 0 0 0 1px var(--sc-rim), inset 0 1px 0 rgba(225, 245, 240, 0.22), 0 4px 0 rgba(2, 8, 10, 0.75); }
.sw-levels__btn:active { transform: translateY(3px); }
.sw-levels__btn:focus-visible { outline: 3px solid var(--sc-text); outline-offset: 3px; }
.sw-levels__foot { display: flex; padding-bottom: 4px; }
@media (orientation: landscape) and (max-height: 500px) {
  .sw-levels { width: min(92vw, 760px); max-height: 90vh; gap: 6px; }
  .sw-levels__kicker { font-size: 24px; }
  .sw-levels__region { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; }
  .sw-levels__rname { grid-column: 1 / -1; }
  .sw-levels__row { min-height: 46px; }
  .sw-levels__btn { min-height: 46px; font-size: 20px; }
}
/* The replay's result: the best-stars line under the stars. */
.sw-replay-best { margin: 0; display: flex; align-items: center; justify-content: center; gap: 8px;
  font-family: var(--sc-font); font-weight: 800; font-size: 18px; color: var(--sc-soft); }
.sw-replay-best__stars { color: var(--sc-gold); letter-spacing: 0.06em; }
.sw-replay-bonus { margin: 0; text-align: center; font-weight: 700; color: var(--sc-soft); }
.sw-replay-bonus[data-met] { color: var(--sc-gold); }
.sw-replay-unlock { margin: 0; text-align: center; font-weight: 700; font-size: 16px; color: var(--sc-soft); }
.sw-replay-best__new { color: var(--sc-ink); background: var(--sc-gold-bg); padding: 2px 8px; border-radius: 8px; }
/* hook28: a replay that earns a star the record did not hold. The new star waits as an outline
   while the others pop, then lands on its own with a flash (never past its box: polish14), and
   "New best! +1 ★" pops with it. Reduced motion: the words and the lit star, no motion. */
.sw-result[data-newbest] .sw-result__star[data-new] { animation: sw-newbest-star 1.5s ease-out ${NEW_BEST_DELAY - 0.6}s both; }
.sw-result[data-newbest] .sw-result__star[data-new] ~ .sw-result__star[data-new] { animation-delay: ${NEW_BEST_DELAY - 0.3}s; }
@keyframes sw-newbest-star {
  0%, 38% { color: rgba(185, 205, 202, 0.22); filter: none; transform: scale(0.8); }
  44% { color: var(--sc-gold); filter: brightness(2.3) drop-shadow(0 0 28px rgba(255, 236, 170, 1)); transform: scale(1) rotate(8deg); }
  58% { transform: scale(0.88) rotate(-4deg); filter: brightness(1.5) drop-shadow(0 0 22px rgba(255, 236, 170, 0.95)); }
  72% { transform: scale(1); }
  100% { color: var(--sc-gold); filter: drop-shadow(0 0 12px rgba(243, 227, 189, 0.6)); transform: none; }
}
.sw-replay-best[data-newbest] .sw-replay-best__new { font-size: 19px; padding: 3px 11px; border-radius: 10px;
  box-shadow: 0 0 0 2px var(--sc-line, #060f12), 0 3px 0 rgba(2, 8, 10, 0.7);
  animation: sw-newbest-pill 0.9s cubic-bezier(.2, .9, .3, 1) ${NEW_BEST_DELAY}s both; }
@keyframes sw-newbest-pill {
  0% { opacity: 0; transform: scale(0.5) rotate(-6deg); }
  45% { opacity: 1; transform: scale(1) rotate(2deg); filter: brightness(1.35); }
  70% { transform: scale(0.94) rotate(0deg); filter: none; }
  100% { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .sw-result[data-newbest] .sw-result__star[data-new], .sw-replay-best[data-newbest] .sw-replay-best__new { animation: none; }
}
`;

/** The list's sheet (records21's Records page shares its card, heading and buttons). */
export function ensureLevelsStyle(doc: Document): void {
  if (doc.getElementById('sw-levels-style')) return;
  const st = doc.createElement('style');
  st.id = 'sw-levels-style';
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

function starRow(doc: Document, n: number): HTMLElement {
  const row = mk(doc, 'span', 'sw-levels__stars');
  row.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i++) {
    const s = mk(doc, 'span', 'sw-levels__star');
    if (i < n) s.dataset.on = '';
    s.append(iconSvg('star'));
    row.append(s);
  }
  return row;
}

export interface BattleListOptions {
  list: readonly ListRegion[];
  total: { got: number; of: number };
  words?: LevelsText;
  /** A won battle was picked: replay it. */
  onPick(mapId: string): void;
  onDone(): void;
  /** hook28: the one next step (the cheapest star still to earn), a card over the list. */
  oneMore?: OneMoreView | null;
}

/** The list's panel content (the caller puts it on the panel stack). */
export function buildBattleList(doc: Document, opts: BattleListOptions): HTMLElement {
  ensureLevelsStyle(doc);
  const w = opts.words ?? LEVELS_FALLBACK;
  const root = mk(doc, 'div', 'sw-levels');
  root.dataset.testid = 'battle-list';
  const top = mk(doc, 'div', 'sw-levels__top');
  const total = mk(doc, 'p', 'sw-levels__total');
  total.dataset.testid = 'battle-list-total';
  total.setAttribute(
    'aria-label',
    t('words.stars.totalAria', { stars: w.stars, got: opts.total.got, of: opts.total.of }),
  );
  total.append(iconSvg('star'), doc.createTextNode(String(opts.total.got)));
  const of = mk(doc, 'small', '', `/${opts.total.of}`);
  total.append(of);
  top.append(mk(doc, 'h2', 'sw-levels__kicker', w.title), total);
  const list = mk(doc, 'div', 'sw-levels__list');
  let any = false;
  for (const r of opts.list) {
    const sec = mk(doc, 'section', 'sw-levels__region');
    sec.dataset.region = r.id;
    // fix30a (panel23f-b): the header goes through copy. The region's name is already the
    // locale's (content.es.json: proper names stay English, without "The", D-084).
    sec.append(mk(doc, 'h3', 'sw-levels__rname', t('words.regionHeader', { name: r.name })));
    for (const b of r.battles) {
      const name = mk(doc, 'span', 'sw-levels__name', b.name);
      if (b.boss) name.append(mk(doc, 'span', 'sw-levels__boss', w.boss));
      if (b.unlocked) {
        any = true;
        const row = mk(doc, 'button', 'sw-levels__row');
        row.type = 'button';
        row.dataset.testid = `battle-${b.id}`;
        row.dataset.stars = String(b.best);
        row.setAttribute(
          'aria-label',
          t('words.stars.rowAria', { replay: w.replay, name: b.name, n: b.best }),
        );
        const go = mk(doc, 'span', 'sw-levels__row-go');
        go.setAttribute('aria-hidden', 'true');
        go.append(iconSvg('play'));
        // fix24a (panel23b): a battle short of three stars says so, quietly, under its name.
        // fix26b (panel23d #4): naming the goal still to earn ("★ Chasm drop") when the record
        // knows it; "★ to earn" when it can't tell.
        if (b.best < 3) {
          row.dataset.earn = '';
          name.append(mk(doc, 'span', 'sw-levels__earn', earnWords(b)));
        }
        // es37: the stars and the arrow are one tail, so they drop under a long name together.
        const tail = mk(doc, 'span', 'sw-levels__tail');
        tail.append(starRow(doc, b.best), go);
        row.append(name, tail);
        row.addEventListener('click', () => opts.onPick(b.id));
        sec.append(row);
      } else {
        const row = mk(doc, 'div', 'sw-levels__row');
        row.dataset.testid = `battle-${b.id}`;
        row.dataset.locked = '';
        row.dataset.stars = '0';
        row.append(name, mk(doc, 'span', 'sw-levels__lock', w.locked));
        sec.append(row);
      }
    }
    list.append(sec);
  }
  const note = mk(doc, 'p', any ? 'sw-levels__note' : 'sw-levels__empty', any ? w.note : w.empty);
  const done = mk(doc, 'button', 'sw-levels__btn', w.done);
  done.type = 'button';
  done.dataset.testid = 'battle-list-done';
  done.addEventListener('click', () => opts.onDone());
  const foot = mk(doc, 'div', 'sw-levels__foot');
  foot.append(done);
  root.append(top, note);
  // hook28: one concrete next step, with its own button, before the long list.
  if (any && opts.oneMore) root.append(oneMoreCard(doc, opts.oneMore, (id) => opts.onPick(id)));
  root.append(list, foot);
  return root;
}

/** fix26b: what a row short of three stars still needs, in its goals' short words. */
export function earnWords(b: Pick<ListBattle, 'missing' | 'bonus'>): string {
  if (!b.missing?.length) return t('words.stars.toEarn');
  return b.missing
    .map((g) => t('words.stars.toEarnGoal', { goal: goalShort(g, b.bonus) }))
    .join(' \u00b7 ');
}

function goalShort(g: GoalId, bonus: BonusDef | undefined): string {
  if (g === 'bonus' && bonus) {
    const n = bonus.kind === 'quick' ? (bonus.turn ?? 0) : bonusCount(bonus);
    return t(`battle.bonus.chip.${bonus.kind}`, { n });
  }
  if (g === 'heroes') return t('battle.goal.heroes');
  if (g === 'quick') return t('words.stars.toEarn');
  return t('battle.goal.houses');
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
    onClose?: () => void;
  }): { close(): void };
}

/** Open the Battles list on the panel stack. Picking a battle closes it first. */
export function openBattleList(
  stack: StackLike,
  doc: Document,
  opts: Omit<BattleListOptions, 'onDone'> & { onClose?: () => void; instant?: boolean },
): { close(): void } {
  let handle: { close(): void } | null = null;
  const el = buildBattleList(doc, {
    ...opts,
    onPick: (id) => {
      handle?.close();
      opts.onPick(id);
    },
    onDone: () => handle?.close(),
  });
  handle = stack.push({
    content: el,
    label: (opts.words ?? LEVELS_FALLBACK).title,
    modal: true,
    dismissible: true,
    closeOnBackdrop: true,
    className: 'sw-panel-host',
    onClose: () => opts.onClose?.(),
  });
  // fix25b (panel23c N6): opened as the title comes up (Back from a replay), the list is simply
  // there: no backdrop fade or rise that shows the title first.
  if (opts.instant) el.closest('.tc-panel-host')?.classList.add('sw-levels-instant');
  return handle;
}

/** "★★☆" for a best of 0-3. */
const starWord = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

/**
 * The replay's result panel (the HUD's `.sw-result`): Continue reads Replay, Back to title reads
 * Back (the scene's exits do the rest), and the best stars show under the battle's own, with
 * "New best!" when this replay beat the record. No panel (a stand-in HUD): nothing to do.
 */
export function decorateReplayResult(
  doc: Document,
  note: { best: number; improved: boolean; before?: number } | null,
  words: LevelsText = LEVELS_FALLBACK,
  battle: BattleState | null = null,
  unlock: { got: number; need: number; name: string; pips?: number; lit?: number } | null = null,
): boolean {
  const panel = doc.querySelector<HTMLElement>('.sw-result');
  if (!panel) return false;
  ensureLevelsStyle(doc);
  panel.dataset.replay = '';
  const go = panel.querySelector<HTMLElement>('[data-testid="result-continue"]');
  const back = panel.querySelector<HTMLElement>('[data-testid="result-quit"]');
  if (go) {
    const stars = Number(panel.querySelector<HTMLElement>('.sw-result__stars')?.dataset.stars ?? 0);
    const short = stars > 0 && stars < 3;
    go.textContent = short ? words.replayFor : words.replay;
    if (short) go.setAttribute('aria-label', words.replayForAria);
    go.dataset.testid = 'replay-again';
    if (short) go.dataset.for = '3';
  }
  if (back) {
    back.textContent = words.back;
    back.dataset.testid = 'replay-back';
  }
  if (note && note.best > 0) {
    const line = mk(doc, 'p', 'sw-replay-best');
    line.dataset.testid = 'replay-best';
    line.dataset.best = String(note.best);
    line.append(
      doc.createTextNode(words.best),
      mk(doc, 'span', 'sw-replay-best__stars', starWord(note.best)),
    );
    line.setAttribute('aria-label', t('words.stars.bestAria', { best: words.best, n: note.best }));
    if (note.improved) {
      // hook28: a star the record did not hold lands later and louder, with its own sound.
      const before = note.before ?? 0;
      const gain = note.best - before;
      const fresh = before > 0 && gain > 0;
      const pill = mk(
        doc,
        'span',
        'sw-replay-best__new',
        fresh ? `${words.newBest} ${t('hook.newBest.gain', { n: gain })}` : words.newBest,
      );
      pill.dataset.testid = 'new-best';
      line.append(pill);
      if (fresh) {
        pill.dataset.gain = String(gain);
        line.dataset.newbest = '';
        panel.dataset.newbest = String(gain);
        const stars = panel.querySelectorAll<HTMLElement>('.sw-result__star');
        for (let i = before; i < note.best && i < stars.length; i++) stars[i]!.dataset.new = '';
        sting('sting.best', prefersReducedMotion() ? 0.3 : NEW_BEST_DELAY - 0.6 + 1.5 * 0.42);
      }
    }
    const title = panel.querySelector('.sw-panel__title');
    if (title) title.after(line);
    else panel.prepend(line);
  }
  // fix25a (panel23c bug 10): the bonus goal, met or missed, as a run's reward says it.
  const goal = battle?.bonus ? battleGoals(battle).find((g) => g.id === 'bonus') : null;
  if (battle?.bonus && goal) {
    const met = goal.state === 'met';
    const what = bonusLine(battle.bonus);
    const line = mk(
      doc,
      'p',
      'sw-replay-bonus',
      t(met ? 'battle.bonus.met' : 'battle.bonus.missed', { goal: what }),
    );
    line.dataset.testid = 'replay-bonus';
    if (met) line.dataset.met = '';
    const at =
      panel.querySelector('[data-testid="replay-best"]') ?? panel.querySelector('.sw-panel__title');
    if (at) at.after(line);
    else panel.prepend(line);
  }
  // fix26d (panel23d: "the replay result has no unlock progress"): a won replay says how far the
  // stars are from the next unlock, as the first clear's reward does ("★ 14/15 to unlock Dusk").
  if (unlock && battle?.phase === 'won') {
    const line = mk(doc, 'p', 'sw-replay-unlock', unlockWords(unlock));
    line.dataset.testid = 'replay-unlock-next';
    const at =
      panel.querySelector('[data-testid="replay-bonus"]') ??
      panel.querySelector('[data-testid="replay-best"]') ??
      panel.querySelector('.sw-panel__title');
    if (at) at.after(line);
    else panel.prepend(line);
  }
  return true;
}

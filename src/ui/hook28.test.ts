// @vitest-environment happy-dom
// hook28: the pull-back surfaces. The "one more" card (Battles list, a run's end), the louder
// "New best!" on a replay, and the Daily card's "come back tomorrow".
import { afterEach, describe, expect, it } from 'vitest';
import { bindStings } from '../audio/stings';
import { loadContent } from '../content';
import { t } from '../content/copy';
import { battleList, emptyBattles, listTotal, withWin } from '../game/battles';
import { mountDailyCard } from '../game/daily/card';
import type { DailyResult } from '../game/daily/record';
import { pickOneMore } from '../game/one-more';
import { buildBattleList, decorateReplayResult, LEVELS_FALLBACK } from './battle-list';
import { oneMoreCard, oneMoreView } from './one-more';

afterEach(() => {
  document.body.replaceChildren();
});

const content = loadContent();
const first = Object.values(content.regions)[0]!.mapPool[0]!;
const firstName = content.maps[first]!.name;

describe('hook28: the one-more card', () => {
  it('says how far the next unlock is, which battle to replay and for which goal', () => {
    const list = battleList(content, withWin(emptyBattles(), first, 2, ['bonus']));
    const pick = pickOneMore(list)!;
    expect(pick.goal).toBe('houses');
    const view = oneMoreView(pick, { got: 2, need: 6, name: 'Hoarfrost' }, listTotal(list));
    expect(view.lead).toContain(t('hook.oneMore.kicker'));
    expect(view.lead).toContain(t('hook.oneMore.toUnlock', { n: 4, name: 'Hoarfrost' }));
    expect(view.title).toBe(t('hook.oneMore.replay', { map: firstName }));
    expect(view.goal).toBe(t('hook.oneMore.goal', { goal: t('battle.goal.houses') }));
    expect(view.aria).toContain(view.title);
  });

  it('names a bonus goal in full words, and an unknown star plainly', () => {
    const map = content.maps[first]!;
    const list = battleList(content, withWin(emptyBattles(), first, 2, ['houses']));
    const pick = pickOneMore(list)!;
    const view = oneMoreView(pick, null, { got: 2, of: 30 });
    if (map.bonus) {
      expect(pick.goal).toBe('bonus');
      expect(view.goal.length).toBeGreaterThan(4);
      expect(view.goal).not.toContain('{');
    }
    // No unlock left: the lead counts the stars instead.
    expect(view.lead).toContain(t('hook.oneMore.allUnlocked', { got: 2, of: 30 }));
    const unknown = oneMoreView({ ...pick, goal: null }, null, { got: 2, of: 30 });
    expect(unknown.goal).toBe(t('hook.oneMore.any'));
  });

  it('is one button that replays its battle, once', () => {
    const went: string[] = [];
    const view = {
      mapId: first,
      lead: 'One more?',
      title: 'Replay it',
      goal: 'A goal',
      aria: 'All of it',
    };
    const b = oneMoreCard(document, view, (id) => went.push(id));
    document.body.append(b);
    expect(b.tagName).toBe('BUTTON');
    expect(b.getAttribute('aria-label')).toBe('All of it');
    b.click();
    b.click();
    expect(went).toEqual([first]);
  });

  it('sits on the Battles list over the rows, and picks through the list', () => {
    const list = battleList(content, withWin(emptyBattles(), first, 1));
    const pick = pickOneMore(list)!;
    const picked: string[] = [];
    const el = buildBattleList(document, {
      list,
      total: listTotal(list),
      words: content.text.levels ?? LEVELS_FALLBACK,
      oneMore: oneMoreView(pick, { got: 1, need: 6, name: 'Hoarfrost' }, listTotal(list)),
      onPick: (id) => picked.push(id),
      onDone() {},
    });
    document.body.append(el);
    const card = el.querySelector<HTMLElement>('[data-testid="one-more"]');
    expect(card?.dataset.map).toBe(first);
    // Before the long list.
    const rows =
      el.querySelector('.sw-levels__list') ?? el.querySelector('[data-testid^="battle-"]');
    expect(
      card && rows && card.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    card?.click();
    expect(picked).toEqual([first]);
  });

  it('no card when the list has nothing to replay for', () => {
    const list = battleList(content, withWin(emptyBattles(), first, 3, ['houses', 'bonus']));
    expect(pickOneMore(list)).toBeNull();
    const el = buildBattleList(document, {
      list,
      total: listTotal(list),
      oneMore: null,
      onPick() {},
      onDone() {},
    });
    expect(el.querySelector('[data-testid="one-more"]')).toBeNull();
  });
});

describe('hook28: New best! on a replay', () => {
  const panel = (stars: number) => {
    const p = document.createElement('div');
    p.className = 'sw-panel sw-result';
    p.innerHTML =
      '<h2 class="sw-panel__title">Shore cleared</h2>' +
      `<div class="sw-result__stars" data-stars="${stars}">${[0, 1, 2]
        .map((i) => `<span class="sw-result__star"${i < stars ? ' data-on' : ''}></span>`)
        .join('')}</div>` +
      '<button data-testid="result-continue">Continue</button>';
    document.body.append(p);
    return p;
  };

  it('marks the star the record did not hold, says the gain and plays its sting', () => {
    const heard: string[] = [];
    const off = bindStings((name) => heard.push(name));
    const p = panel(3);
    decorateReplayResult(document, { best: 3, improved: true, before: 2 });
    off();
    const stars = [...p.querySelectorAll<HTMLElement>('.sw-result__star')];
    expect(stars.map((s) => 'new' in s.dataset)).toEqual([false, false, true]);
    expect(p.dataset.newbest).toBe('1');
    const pill = p.querySelector<HTMLElement>('[data-testid="new-best"]');
    expect(pill?.textContent).toContain(LEVELS_FALLBACK.newBest);
    expect(pill?.textContent).toContain(t('hook.newBest.gain', { n: 1 }));
    expect(heard).toEqual(['sting.best']);
  });

  it('two new stars at once: both marked, "+2"', () => {
    const p = panel(3);
    decorateReplayResult(document, { best: 3, improved: true, before: 1 });
    expect(p.querySelectorAll('.sw-result__star[data-new]')).toHaveLength(2);
    expect(p.querySelector('[data-testid="new-best"]')?.textContent).toContain(
      t('hook.newBest.gain', { n: 2 }),
    );
  });

  it('a replay that only matches the best is quiet', () => {
    const heard: string[] = [];
    const off = bindStings((name) => heard.push(name));
    const p = panel(2);
    decorateReplayResult(document, { best: 2, improved: false, before: 2 });
    off();
    expect(p.querySelector('[data-testid="new-best"]')).toBeNull();
    expect(p.querySelectorAll('.sw-result__star[data-new]')).toHaveLength(0);
    expect('newbest' in p.dataset).toBe(false);
    expect(heard).toEqual([]);
  });

  it('reduced motion keeps the words: the motion is CSS, switched off by its media rule', () => {
    panel(3);
    decorateReplayResult(document, { best: 3, improved: true, before: 2 });
    const css = document.getElementById('sw-levels-style')?.textContent ?? '';
    expect(css).toMatch(
      /prefers-reduced-motion: reduce\)\s*\{[^}]*\.sw-result__star\[data-new\][^}]*animation: none/,
    );
  });
});

describe('hook28: the Daily card says come back tomorrow', () => {
  const result = (over: Partial<DailyResult> = {}): DailyResult => ({
    date: '2026-12-15',
    mapId: 'millrace',
    won: true,
    reason: 'survived',
    turns: 5,
    turnLimit: 5,
    glass: 5,
    glassMax: 7,
    houses: 11,
    housesSaved: 9,
    kills: 6,
    wrightsDown: 0,
    turnLoss: [0, 0, 1, 0, 1],
    ...over,
  });
  const HOUR = 3_600_000;

  it('the streak, what tomorrow makes it, what is at stake and the wait', () => {
    const host = document.createElement('div');
    const card = mountDailyCard(host, {
      result: result(),
      number: 3,
      done: true,
      comeback: { days: 3, msToNext: 5 * HOUR + 12 * 60_000 },
    });
    const line = card.el.querySelector<HTMLElement>('[data-testid="daily-comeback"]');
    expect(card.el.querySelectorAll('.swdc__streak')).toHaveLength(1);
    expect(line?.dataset.days).toBe('3');
    const text = line?.textContent ?? '';
    expect(text).toContain(t('hook.streak.title', { days: t('hook.streak.days', { n: 3 }) }));
    expect(text).toContain(t('hook.streak.comeBack', { n: 4 }));
    expect(text).toContain(t('hook.streak.stake'));
    expect(text).toContain(t('hook.streak.nextIn', { h: 5, m: 12 }));
    expect(text).not.toContain('{');
    expect(line?.querySelector('svg.sw-flame')).not.toBeNull();
  });

  it('day one reads "1 day", and a lost day says it is not won', () => {
    const host = document.createElement('div');
    const card = mountDailyCard(host, {
      result: result({ won: false, reason: 'glassEmpty' }),
      number: 3,
      done: true,
      comeback: { days: 1, msToNext: HOUR },
    });
    const text = card.el.querySelector('[data-testid="daily-comeback"]')?.textContent ?? '';
    expect(text).toContain(t('hook.streak.days', { n: 1 }));
    expect(text).toContain(t('hook.streak.comeBack', { n: 2 }));
    expect(text).toContain(t('hook.streak.notWon'));
  });

  it('no streak, no block: the old closing line stays', () => {
    const host = document.createElement('div');
    const card = mountDailyCard(host, {
      result: result(),
      number: 3,
      done: true,
      comeback: { days: 0, msToNext: HOUR },
      streaks: { played: 0, won: 0, longestPlayed: 0, longestWon: 0 },
    });
    expect(card.el.querySelector('[data-testid="daily-comeback"]')).toBeNull();
    expect(card.el.querySelector('.swdc__streak')?.textContent).toContain(
      loadContent().text.daily.streak.none,
    );
  });
});

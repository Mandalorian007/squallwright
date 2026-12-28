// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { t } from '../content/copy';
import { battleList, emptyBattles, listTotal, withWin } from '../game/battles';
import { buildBattleList, decorateReplayResult, LEVELS_FALLBACK } from './battle-list';

afterEach(() => {
  document.body.replaceChildren();
});

describe('fix23a: the list inks its own stars (panel23 #10)', () => {
  it('opened before any HUD sheet, the stars still take their colour (lit gold, unlit dim)', () => {
    document.head.querySelectorAll('style').forEach((st) => {
      st.remove();
    });
    const content = loadContent();
    const list = battleList(content, withWin(emptyBattles(), 'millrace', 1));
    document.body.append(
      buildBattleList(document, { list, total: listTotal(list), onPick() {}, onDone() {} }),
    );
    const css = [...document.head.querySelectorAll('style')].map((st) => st.textContent).join('\n');
    expect(css).not.toContain('sw-hud-styles');
    expect(css).toMatch(/\.sw-levels \.sw-ico\s*\{[^}]*fill:\s*currentColor/);
    const row = document.querySelector('[data-testid="battle-millrace"]');
    expect(row?.querySelectorAll('.sw-levels__star[data-on]')).toHaveLength(1);
    expect(row?.querySelectorAll('.sw-levels__star:not([data-on])')).toHaveLength(2);
  });
});

describe('Battles list (levels21)', () => {
  const content = loadContent();
  const words = content.text.levels ?? LEVELS_FALLBACK;

  it('takes its words from text.json', () => {
    expect(content.text.levels).toBeDefined();
    expect(content.text.levels?.title).toBe(t('levels.title'));
  });

  it('groups by region; won battles are buttons with their stars, the rest locked', () => {
    const rec = withWin(withWin(emptyBattles(), 'weir', 2), 'mill-dam', 3);
    const list = battleList(content, rec);
    const picked: string[] = [];
    let done = 0;
    const el = buildBattleList(document, {
      list,
      total: listTotal(list),
      words,
      onPick: (id) => picked.push(id),
      onDone: () => done++,
    });
    document.body.append(el);
    expect(el.querySelectorAll('.sw-levels__region')).toHaveLength(list.length);
    const weir = el.querySelector<HTMLButtonElement>('[data-testid="battle-weir"]');
    expect(weir?.tagName).toBe('BUTTON');
    expect(weir?.dataset.stars).toBe('2');
    expect(weir?.querySelectorAll('.sw-levels__star[data-on]')).toHaveLength(2);
    const boss = el.querySelector<HTMLElement>('[data-testid="battle-mill-dam"]');
    expect(boss?.textContent).toContain(words.boss);
    const locked = el.querySelector<HTMLElement>('[data-testid="battle-sluice"]');
    expect(locked?.tagName).toBe('DIV');
    expect(locked?.hasAttribute('data-locked')).toBe(true);
    expect(locked?.textContent).toContain(words.locked);
    expect(el.querySelector('[data-testid="battle-list-total"]')?.textContent).toBe(
      `5/${listTotal(list).of}`,
    );
    weir?.click();
    locked?.click();
    expect(picked).toEqual(['weir']);
    el.querySelector<HTMLButtonElement>('[data-testid="battle-list-done"]')?.click();
    expect(done).toBe(1);
  });

  it('says how to unlock when nothing is won', () => {
    const list = battleList(content, emptyBattles());
    const el = buildBattleList(document, {
      list,
      total: listTotal(list),
      words,
      onPick: () => {},
      onDone: () => {},
    });
    expect(el.querySelector('.sw-levels__empty')?.textContent).toBe(words.empty);
    expect(el.querySelectorAll('button.sw-levels__row')).toHaveLength(0);
  });

  it('turns the result panel into Replay / Back with the best stars', () => {
    const panel = document.createElement('div');
    panel.className = 'sw-panel sw-result';
    panel.innerHTML =
      '<h2 class="sw-panel__title">Shore cleared</h2>' +
      '<button data-testid="result-continue">Continue</button>' +
      '<button data-testid="result-quit">Back to title</button>';
    document.body.append(panel);
    expect(decorateReplayResult(document, { best: 3, improved: true }, words)).toBe(true);
    expect(panel.querySelector('[data-testid="replay-again"]')?.textContent).toBe(words.replay);
    expect(panel.querySelector('[data-testid="replay-back"]')?.textContent).toBe(words.back);
    const best = panel.querySelector<HTMLElement>('[data-testid="replay-best"]');
    expect(best?.dataset.best).toBe('3');
    expect(best?.textContent).toContain(words.newBest);
    document.body.replaceChildren();
    expect(decorateReplayResult(document, null, words)).toBe(false);
  });

  // fix25a (panel23c bug 10): the replay's result names its bonus goal, met or missed.
  it('names the bonus goal under the best stars, met or missed', () => {
    for (const [bonus, key] of [
      [{ kind: 'fallKill', n: 1, count: 1, done: true }, 'battle.bonus.met'],
      [{ kind: 'fallKill', n: 1, count: 0 }, 'battle.bonus.missed'],
    ] as const) {
      const panel = document.createElement('div');
      panel.className = 'sw-panel sw-result';
      panel.innerHTML =
        '<h2 class="sw-panel__title">Shore cleared</h2>' +
        '<button data-testid="result-continue">Continue</button>';
      document.body.append(panel);
      const battle = { turn: 3, turnLimit: 5, phase: 'won', bonus, stats: {} };
      decorateReplayResult(document, { best: 2, improved: false }, words, battle as never);
      const line = panel.querySelector<HTMLElement>('[data-testid="replay-bonus"]');
      expect(line?.textContent).toBe(t(key, { goal: t('battle.bonus.goal.fallKill', { n: 1 }) }));
      expect(line?.hasAttribute('data-met')).toBe(key === 'battle.bonus.met');
      document.body.replaceChildren();
    }
  });

  // fix26d (panel23d): a won replay shows the stars' progress to the next unlock; a loss doesn't.
  it('shows "n ★ to unlock …" on a won replay, under the bonus line', () => {
    const unlock = { got: 14, need: 15, name: 'Dusk' };
    for (const phase of ['won', 'lost'] as const) {
      const panel = document.createElement('div');
      panel.className = 'sw-panel sw-result';
      panel.innerHTML =
        '<h2 class="sw-panel__title">Shore cleared</h2>' +
        '<button data-testid="result-continue">Continue</button>';
      document.body.append(panel);
      const bonus = { kind: 'fallKill', n: 1, count: 1, done: true };
      const battle = { turn: 3, turnLimit: 5, phase, bonus, stats: {} };
      decorateReplayResult(document, { best: 2, improved: false }, words, battle as never, unlock);
      const line = panel.querySelector('[data-testid="replay-unlock-next"]');
      if (phase === 'lost') expect(line).toBeNull();
      else {
        expect(line?.textContent).toBe(t('flow.reward.unlockNext', { n: 1, name: 'Dusk' }));
        expect(line?.previousElementSibling?.getAttribute('data-testid')).toBe('replay-bonus');
      }
      document.body.replaceChildren();
    }
  });

  // flow23 (panel23 #9): a win short of three stars offers the replay for all three.
  it('reads "Replay for ★★★" on a win with fewer than three stars', () => {
    for (const [stars, label] of [
      [1, words.replayFor],
      [2, words.replayFor],
      [3, words.replay],
    ] as const) {
      const panel = document.createElement('div');
      panel.className = 'sw-panel sw-result';
      panel.innerHTML =
        `<div class="sw-result__stars" data-stars="${stars}"></div>` +
        '<button data-testid="result-continue">Continue</button>' +
        '<button data-testid="result-quit">Back to title</button>';
      document.body.append(panel);
      decorateReplayResult(document, { best: stars, improved: false }, words);
      const go = panel.querySelector<HTMLElement>('[data-testid="replay-again"]');
      expect(go?.textContent).toBe(label);
      expect(go?.dataset.for).toBe(stars < 3 ? '3' : undefined);
      document.body.replaceChildren();
    }
  });
});

describe('fix24a: a battle short of three stars says so (panel23b)', () => {
  // fix26b: a row now names its missing goal when the record knows it; an old 2-star win can't tell.
  it('an old 2-star row reads "★ to earn"; a 3-star row does not', () => {
    const content = loadContent();
    const list = battleList(content, withWin(withWin(emptyBattles(), 'millrace', 2), 'weir', 3));
    const el = buildBattleList(document, {
      list,
      total: listTotal(list),
      onPick() {},
      onDone() {},
    });
    document.body.append(el);
    const one = el.querySelector<HTMLElement>('[data-testid="battle-millrace"]')!;
    const three = el.querySelector<HTMLElement>('[data-testid="battle-weir"]')!;
    expect(one.querySelector('.sw-levels__earn')?.textContent).toBe(t('words.stars.toEarn'));
    expect(one.dataset.earn).toBe('');
    expect(three.querySelector('.sw-levels__earn')).toBeNull();
    expect(three.dataset.earn).toBeUndefined();
  });
});

describe('fix26b: a row names the goal it still needs (panel23d #4)', () => {
  const build = (rec: ReturnType<typeof emptyBattles>) => {
    const list = battleList(loadContent(), rec);
    const el = buildBattleList(document, {
      list,
      total: listTotal(list),
      onPick() {},
      onDone() {},
    });
    document.body.append(el);
    return el;
  };
  const earn = (el: HTMLElement, id: string) =>
    el.querySelector(`[data-testid="battle-${id}"] .sw-levels__earn`)?.textContent ?? null;
  it('a 2-star win that kept the houses dry names its bonus ("★ Shatter")', () => {
    const el = build(withWin(emptyBattles(), 'reedbeds', 2, ['houses']));
    expect(earn(el, 'reedbeds')).toBe(
      t('words.stars.toEarnGoal', { goal: t('battle.bonus.chip.shatterKill', { n: 1 }) }),
    );
  });
  it('a 2-star win that met its bonus names "★ No house hit"', () => {
    const el = build(withWin(emptyBattles(), 'reedbeds', 2, ['bonus']));
    expect(earn(el, 'reedbeds')).toBe(
      t('words.stars.toEarnGoal', { goal: t('battle.goal.houses') }),
    );
  });
  it('a 1-star win needs both: houses first, then the bonus', () => {
    const el = build(withWin(emptyBattles(), 'reedbeds', 1));
    expect(earn(el, 'reedbeds')).toBe(
      [t('battle.goal.houses'), t('battle.bonus.chip.shatterKill', { n: 1 })]
        .map((goal) => t('words.stars.toEarnGoal', { goal }))
        .join(' · '),
    );
  });
  it('a 2-star win saved before goals were kept still reads "★ to earn"', () => {
    const el = build(withWin(emptyBattles(), 'reedbeds', 2));
    expect(earn(el, 'reedbeds')).toBe(t('words.stars.toEarn'));
  });
  it('goals met on different wins add up: houses then bonus is three stars of goals', () => {
    const rec = withWin(withWin(emptyBattles(), 'reedbeds', 2, ['houses']), 'reedbeds', 2, [
      'bonus',
    ]);
    expect(rec.met?.reedbeds?.slice().sort()).toEqual(['bonus', 'houses']);
  });
});

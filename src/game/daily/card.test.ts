// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../content';
import { t } from '../../content/copy';
import { gameUrl, SHARE_WORDS, type ShareData } from '../share';
import { mountDailyCard, streakLine } from './card';
import type { DailyResult } from './record';

const words = loadContent().text.daily;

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

const streaks = (played: number, won: number) => ({
  played,
  won,
  longestPlayed: played,
  longestWon: won,
});

describe('daily card words come from text.daily', () => {
  it('kicker, outcome, stat labels and the Copy button', () => {
    const host = document.createElement('div');
    const card = mountDailyCard(host, {
      result: result({ won: false, reason: 'glassEmpty' }),
      number: 3,
    });
    const el = card.el;
    expect(el.querySelector('.swdc__kicker')?.textContent).toBe(`${words.title} #3 · 2026-12-15`);
    expect(el.querySelector('.swdc__title')?.textContent).toBe(words.outcomes.glassEmpty);
    const labels = [...el.querySelectorAll('.swdc__stat span')].map((s) => s.textContent);
    // fix23a: a loss names the turn it fell on, never "Turns 5/5".
    expect(labels).toEqual([words.labels.lostOn, words.labels.glass, words.labels.houses]);
    expect(el.querySelector('[data-testid="daily-copy"]')?.textContent).toBe(words.share);
    card.dispose();
  });

  it('copied note', async () => {
    const host = document.createElement('div');
    const copied: string[] = [];
    const card = mountDailyCard(host, {
      result: result(),
      number: 1,
      sheet: false,
      copy: async (t) => {
        copied.push(t);
        return 'copied';
      },
    });
    (card.el.querySelector('[data-testid="daily-copy"]') as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 0));
    expect(card.el.querySelector('.swdc__note')?.textContent).toBe(words.copied);
    // pwa20: the copy carries the game's address on its own line after the result.
    expect(copied).toEqual([`${card.text}\n${gameUrl()}`]);
    card.dispose();
  });

  it('pwa20: with a share sheet the button says Share, and a share says Shared!', async () => {
    const host = document.createElement('div');
    const seen: ShareData[] = [];
    const card = mountDailyCard(host, {
      result: result(),
      number: 4,
      sheet: true,
      share: async (d) => {
        seen.push(d);
        return 'shared';
      },
    });
    const btn = card.el.querySelector('[data-testid="daily-copy"]') as HTMLButtonElement;
    expect(btn.textContent).toBe(SHARE_WORDS.share);
    btn.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(seen).toEqual([{ title: `Squallwright · ${words.title} #4`, text: card.text }]);
    expect(card.el.querySelector('.swdc__note')?.textContent).toBe(SHARE_WORDS.shared);
    card.dispose();
  });

  it('pwa20: closing the sheet says nothing', async () => {
    const host = document.createElement('div');
    const card = mountDailyCard(host, {
      result: result(),
      number: 4,
      sheet: true,
      share: async () => 'cancelled',
    });
    (card.el.querySelector('[data-testid="daily-copy"]') as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 0));
    expect(card.el.querySelector('.swdc__note')?.textContent).toBe('');
    card.dispose();
  });

  it('streak lines fill {n}, and the tries read from the labels', () => {
    expect(streakLine(words, streaks(1, 1))).toBe(words.streak.one);
    expect(streakLine(words, streaks(0, 0))).toBe(words.streak.none);
    expect(streakLine(words, streaks(4, 2))).toBe(
      `${words.streak.many.replace('{n}', '4')} ${words.streak.won.replace('{n}', '2')}`,
    );
    expect(streakLine(words, null, 3)).toBe(
      t('share.showingBest', {
        best: words.labels.best.toLowerCase(),
        n: 3,
        attempts: words.labels.attempts.toLowerCase(),
      }),
    );
    expect(streakLine(words, null, 1)).toBe('');
  });

  it('fix23a: a lost day counts as played but never cheers (panel23 P7, "Nice start!")', () => {
    expect(streakLine(words, streaks(1, 0), 1, false, false)).toBe(words.streak.lostOne);
    expect(streakLine(words, streaks(3, 0), 1, false, false)).toBe(
      words.streak.lostMany.replace('{n}', '3'),
    );
    const host = document.createElement('div');
    const card = mountDailyCard(host, {
      result: result({ won: false, reason: 'glassEmpty', stars: 0 }),
      number: 13,
      streaks: streaks(1, 0),
      done: true,
    });
    const line = card.el.querySelector('.swdc__streak')?.textContent ?? '';
    expect(line).not.toContain(words.streak.one);
    expect(line.startsWith(words.streak.lostOne)).toBe(true);
    const first = card.el.querySelector('.swdc__stat');
    expect(first?.querySelector('span')?.textContent).toBe(words.labels.lostOn);
    expect(first?.querySelector('b')?.textContent).toBe('5');
    card.dispose();
  });

  it('ends on one closing message, never "come back tomorrow" beside "Play it again"', () => {
    const line = streakLine(words, streaks(1, 1), 1, true);
    expect(line).toBe(`${words.streak.one} ${words.done}`);
    expect(line).not.toMatch(/come back tomorrow/i);
    const host = document.createElement('div');
    const card = mountDailyCard(host, {
      result: result(),
      number: 3,
      streaks: streaks(1, 1),
      done: true,
      action: { label: words.retry, run: () => {} },
    });
    expect(card.el.querySelectorAll('.swdc__streak')).toHaveLength(1);
    expect(card.el.querySelector('.swdc__streak')?.textContent).toBe(line);
    // The share squares are explained on the card, and the copied text stays one grid row.
    expect(card.el.querySelector('[data-testid="daily-legend"]')?.textContent).toContain('🟩');
    expect(card.text.split('\n')).toHaveLength(4);
    card.dispose();
  });
});

describe('fix30a: the card names a missed bonus', () => {
  const missed = t('battle.bonus.missed', { goal: 'Push a Drowned into a chasm' });
  it('under two stars, the missed goal; none at three stars or with none given', () => {
    const two = mountDailyCard(document.createElement('div'), {
      result: result({ stars: 2 }),
      number: 1,
      missed,
    });
    expect(two.el.querySelector('[data-testid="daily-missed"]')?.textContent).toBe(missed);
    two.dispose();
    const three = mountDailyCard(document.createElement('div'), {
      result: result({ stars: 3 }),
      number: 1,
      missed,
    });
    expect(three.el.querySelector('[data-testid="daily-missed"]')).toBeNull();
    three.dispose();
    const plain = mountDailyCard(document.createElement('div'), {
      result: result({ stars: 2 }),
      number: 1,
    });
    expect(plain.el.querySelector('[data-testid="daily-missed"]')).toBeNull();
    plain.dispose();
  });
});

// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../content';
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
    expect(labels).toEqual([words.labels.turns, words.labels.glass, words.labels.houses]);
    expect(el.querySelector('[data-testid="daily-copy"]')?.textContent).toBe(words.share);
    card.dispose();
  });

  it('copied note', async () => {
    const host = document.createElement('div');
    const card = mountDailyCard(host, { result: result(), number: 1, copy: async () => 'copied' });
    (card.el.querySelector('[data-testid="daily-copy"]') as HTMLButtonElement).click();
    await Promise.resolve();
    await Promise.resolve();
    expect(card.el.querySelector('.swdc__note')?.textContent).toBe(words.copied);
    card.dispose();
  });

  it('streak lines fill {n}, and the tries read from the labels', () => {
    expect(streakLine(words, streaks(1, 1))).toBe(words.streak.one);
    expect(streakLine(words, streaks(0, 0))).toBe(words.streak.none);
    expect(streakLine(words, streaks(4, 2))).toBe(
      `${words.streak.many.replace('{n}', '4')} ${words.streak.won.replace('{n}', '2')}`,
    );
    expect(streakLine(words, null, 3)).toBe(
      `Showing your ${words.labels.best.toLowerCase()} of 3 ${words.labels.attempts.toLowerCase()}.`,
    );
    expect(streakLine(words, null, 1)).toBe('');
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

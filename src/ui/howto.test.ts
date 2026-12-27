// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { t } from '../content/copy';
import { buildHowTo } from './howto';

describe('how to play (D-032: one screen)', () => {
  it('shows every card at once, each with an icon, and closes on Got it', () => {
    const words = loadContent().text.howto;
    let done = 0;
    const how = buildHowTo(document, words, () => done++);
    document.body.append(how.el);
    const items = how.el.querySelectorAll('.sw-howto__item');
    expect(items).toHaveLength(words.cards.length);
    expect(words.cards.length).toBeGreaterThanOrEqual(5);
    for (const li of items) expect(li.querySelector('svg.sw-howto__icon')).toBeTruthy();
    for (const c of words.cards) expect(how.el.textContent).toContain(c.title);
    expect(how.el.querySelector('[data-testid="howto-back"]')).toBeNull();
    const next = how.el.querySelector<HTMLButtonElement>('[data-testid="howto-next"]');
    expect(next?.textContent).toBe(t('menus.howto.gotIt'));
    next?.click();
    expect(done).toBe(1);
    how.show(99);
  });

  it('fix25b: one row explains the three stars, just before the last', () => {
    const cards = loadContent().text.howto.cards;
    const stars = cards.findIndex((c) => /bonus/i.test(c.text));
    expect(stars).toBe(cards.length - 2);
  });
});

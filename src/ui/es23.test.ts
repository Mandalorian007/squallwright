// fix23a (panel23 P5, bug 2): the Spanish board and banner read whole and grammatical.
// - the house chips and the help line's "Next ›" pill come from the copy table;
// - "Elimina a escarabajo" reads "elimina al escarabajo" (an articled name, contracted);
// - "Tras esta rayo" (a feminine "esta" before a masculine name) no longer appears.
// Modules read `t()` as they load, so each check loads them fresh under `es`.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setActiveLocale } from '../content/locale';

afterEach(() => {
  setActiveLocale(null);
  vi.resetModules();
});

async function underEs() {
  vi.resetModules();
  const locale = await import('../content/locale');
  locale.setActiveLocale('es');
  const copy = await import('../content/copy');
  const words = await import('./words');
  return { ...copy, ...words };
}

describe('fix23a: Spanish gaps', () => {
  it('the house chips and the Next pill are translated', async () => {
    const es = await underEs();
    const { loadContent } = await import('../content');
    const en = loadContent('en').text as unknown as {
      battle: { peek: { chip: Record<string, string> } };
      words: { go: Record<string, string> };
    };
    expect(es.HOUSE_CHIP.save).not.toBe(en.battle.peek.chip.savesHouse);
    expect(es.HOUSE_CHIP.hit).not.toBe(en.battle.peek.chip.hitsHouseBang);
    expect(es.t('words.go.next')).not.toBe(en.words.go.next);
  });

  it('a kill on a Drowned reads "al escarabajo", a hero keeps "a Osric"', async () => {
    const es = await underEs();
    const beetle = es.theUnit(es.unitShort('beetle'));
    expect(es.t('outcome.kills', { who: beetle })).toMatch(/^elimina al escarabajo/);
    expect(es.t('outcome.kills', { who: 'Osric' })).toBe('elimina a Osric');
    // A name that carries its own article keeps it ("la draga", "el ancla" → "al ancla").
    expect(es.theUnit(es.unitShort('dredger'))).toBe('la draga');
    expect(es.t('outcome.kills', { who: es.theUnit(es.unitShort('anchor')) })).toBe(
      'elimina al ancla',
    );
    expect(es.theUnit(es.unitShort('singer'))).toMatch(/^la /);
  });

  it('the forecast lead never says "esta rayo"', async () => {
    const es = await underEs();
    const lead = es.t('readout.afterLead', { what: 'rayo' });
    expect(lead).not.toMatch(/esta rayo/);
    expect(es.t('readout.afterMove')).not.toMatch(/\{/);
  });

  it('English is untouched by the Spanish step', async () => {
    vi.resetModules();
    const { createCopy } = await import('../content/copy');
    const c = createCopy({ a: 'pass a el to de el' }, 'en');
    expect(c.tx('a')).toBe('pass a el to de el');
    expect(createCopy({ a: 'pasa a el y de el, a él' }, 'es').tx('a')).toBe('pasa al y del, a él');
  });
});

describe('fix23a: How to play names the Confirm button (panel23 P3)', () => {
  it('the move card ends on the Confirm label, in English and in Spanish', async () => {
    const { loadContent } = await import('../content');
    for (const loc of ['en', 'es'] as const) {
      const text = loadContent(loc).text as unknown as {
        howto: { cards: { text: string }[] };
        hud: { abil: { confirm: string } };
      };
      const cards = text.howto.cards.map((c) => c.text).join(' ');
      expect(cards, loc).toContain(text.hud.abil.confirm);
      expect(cards, loc).not.toMatch(/tap again|vuelve a tocar/i);
    }
  });
});

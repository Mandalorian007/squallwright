// fix26a (panel23d #6): the preview's bonus tag ("Earns ★") and the quick goal's words ("Win by
// T3") sit side by side on the same screen. In Spanish both read "Gana…" ("Gana ★" beside "Gana
// en T3"): a tag that earns the star looked like a goal about winning. The tag's lead word must
// never be the lead word of any goal, chip or Hint win line, in either language.
import { describe, expect, it } from 'vitest';
import textEs from './data/text.es.json';
import textEn from './data/text.json';

type Bonus = {
  tag: Record<string, string>;
  chip: Record<string, string>;
  goal: Record<string, string>;
};
type Text = { battle: { bonus: Bonus }; hint: Record<string, unknown> };

/** The first word, plural forms opened ("{n, plural, one {Push a…}" reads "Push"). */
function lead(s: string): string {
  const open = s.replace(/^\{[^{]*\{/, '');
  return (open.match(/[\p{L}]+/u)?.[0] ?? '').toLowerCase();
}

describe.each([
  ['en', textEn as unknown as Text],
  ['es', textEs as unknown as Text],
])('fix26a (#6): the bonus tag never reads as a goal (%s)', (_lang, text) => {
  const b = text.battle.bonus;
  const tags = [b.tag.earns!, b.tag.loses!];
  const others = [
    ...Object.values(b.chip),
    ...Object.values(b.goal),
    text.hint.win as string,
    text.hint.winBonus as string,
    text.hint.winNoBonus as string,
  ];
  it.each(tags)('"%s" leads with its own word', (tag) => {
    const w = lead(tag);
    expect(w).not.toBe('');
    for (const o of others) expect(lead(o), `"${tag}" vs "${o}"`).not.toBe(w);
  });
  it('the earns and loses tags differ from each other', () => {
    expect(lead(b.tag.earns!)).not.toBe(lead(b.tag.loses!));
  });
});

describe('fix26a (#6): Spanish says "Consigue ★"', () => {
  it('the tag is "Consigue ★", not the old "Gana ★"', () => {
    const es = textEs as unknown as Text;
    expect(es.battle.bonus.tag.earns).toBe('Consigue ★');
    expect(lead(es.battle.bonus.chip.quick!)).toBe('gana');
  });
});

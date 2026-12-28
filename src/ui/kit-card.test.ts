// @vitest-environment happy-dom
// clarity12: the kit strip says what the picked hero's ability does, and where it works now.
import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '../content';
import { t } from '../content/copy';
import { HEROES } from '../content/registry';
import { copyPattern } from '../content/testing';
import { createKitStrip, kitDiagramMarkup, kitWhere, kitWords } from './kit-card';

const live = (hit: number, min: number, max: number) => ({ hit, min, max });

describe('kitWords', () => {
  it('gives each ability a verb and a plain sentence with the live numbers', () => {
    expect(kitWords('bolt', live(3, 1, 4), null)).toMatchObject({ verb: t('kit.bolt.verb') });
    expect(kitWords('bolt', live(3, 1, 6), null).line).toContain('1\u20136');
    expect(kitWords('gust', live(4, 1, 3), null).line).toBe(
      t('kit.gust.line', { max: 3, damage: 4, nudge: 1 }),
    );
    // truth18: the reach is where the unit is found, never how far it flies (R-6.7).
    expect(kitWords('gust', live(3, 1, 3), null).line).toBe(
      t('kit.gust.line', { max: 3, damage: 3, nudge: 1 }),
    );
    expect(kitWords('gust', live(3, 1, 3), null).line).not.toMatch(/1\u20133/);
    expect(kitWords('rime', live(2, 1, 4), null)).toMatchObject({ verb: t('kit.rime.verb') });
    expect(kitWords('rime', live(2, 1, 4), null).line).toBe(
      t('kit.rime.line', { range: '1\u20134', damage: 2 }),
    );
    // polish22: Draft's pull is its data `size`, never a "2" in the copy.
    expect(kitWords('draft', live(1, 2, 4), null).line).toBe(
      t('kit.draft.line', {
        range: '2\u20134',
        damage: 1,
        size: loadContent().abilities.draft.size,
      }),
    );
    expect(kitWords('gust', live(3, 1, 3), { upgrades: ['crosswind'] }).line).toContain(
      t('kit.gust.crosswind').trim(),
    );
  });
});

describe('kitWhere', () => {
  it('counts the marks, explains aim and confirm, and says why there is nothing', () => {
    expect(kitWhere({ kind: 'targets', n: 2 }, 'Tap')).toBe(
      t('kit.where.targets', { n: 2, tap: 'Tap', tapLower: 'tap' }),
    );
    expect(kitWhere({ kind: 'targets', n: 1 }, 'Click')).toBe(
      t('kit.where.targets', { n: 1, tap: 'Click', tapLower: 'click' }),
    );
    expect(kitWhere({ kind: 'aiming' }, 'Tap')).toBe(t('kit.where.aimTiles', { tap: 'Tap' }));
    expect(kitWhere({ kind: 'aiming', foesOnly: true }, 'Tap')).toBe(
      t('kit.where.aimFoes', { tap: 'Tap' }),
    );
    expect(kitWhere({ kind: 'waiting' }, 'Tap')).toBe(t('kit.where.waiting', { tap: 'Tap' }));
    expect(kitWhere({ kind: 'noFoe', canMove: true }, 'Tap')).toBe(t('kit.where.noFoeMove'));
    expect(kitWhere({ kind: 'none' }, 'Tap')).toBe('');
  });
});

describe('kitDiagramMarkup', () => {
  it('draws a small card for each ability, with its damage', () => {
    for (const a of ['bolt', 'gust', 'rime'] as const) {
      const svg = kitDiagramMarkup(a, '#ffcf33', a === 'rime' ? 5 : 3);
      expect(svg).toContain('<');
      expect(svg).toContain(a === 'rime' ? '5' : '3');
    }
  });
});

describe('kitDiagramMarkup: the looping demo (preview13)', () => {
  it('animates each ability: Gust flies and slams, Rime freezes the first foe, Bolt chains', () => {
    const gust = kitDiagramMarkup('gust', '#2fd6a3', 3);
    expect(gust).toContain('sw-kd-fly');
    expect(gust).toContain('sw-kd-pop');
    expect(gust).toMatch(/stroke-dasharray/);
    const rime = kitDiagramMarkup('rime', '#7fc8ff', 2);
    for (const k of ['sw-kd-draw', 'sw-kd-pop']) expect(rime).toContain(k);
    // kit17: the foe stays on the board, frozen; nothing vanishes.
    expect(rime).not.toContain('sw-kd-gone');
    expect(kitDiagramMarkup('bolt', '#ffcf33', 3)).toContain('sw-kd-late');
  });

  it('holds still under reduced motion, resting on the outcome', () => {
    createKitStrip(document, () => {});
    const css = document.getElementById('sw-kit-style')?.textContent ?? '';
    const rm = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(rm).toMatch(/\.sw-kd-fly[^{]*\.sw-kd-gone \{ animation: none; \}/);
    // The loop lasts 2-3 s.
    const secs = Number(/sw-kd-fly ([\d.]+)s/.exec(css)?.[1]);
    expect(secs).toBeGreaterThanOrEqual(2);
    expect(secs).toBeLessThanOrEqual(3);
  });
});

describe('createKitStrip', () => {
  const view = (hero: 'wren' | 'osric' | null, kind: 'targets' | 'aiming' = 'targets') => ({
    hero,
    ability: hero === 'osric' ? ('gust' as const) : hero ? ('bolt' as const) : null,
    live: live(3, 1, 3),
    state: kind === 'targets' ? { kind, n: 1 } : { kind },
    battle: null,
    tap: 'Tap' as const,
  });

  it('is off with no hero, and says it all when one is picked', () => {
    const s = createKitStrip(document, () => {});
    s.resetCoach();
    expect(s.el.hasAttribute('data-off')).toBe(true);
    s.update(view('osric'));
    expect(s.el.hasAttribute('data-off')).toBe(false);
    const gust = loadContent().abilities.gust.name;
    expect(s.el.textContent).toContain(gust);
    // words36: the card's title is the ability's one name, no second verb beside it.
    expect(s.el.querySelector('.sw-kit__title')?.textContent).toBe(gust);
    expect(s.el.getAttribute('aria-label')).toMatch(
      copyPattern('kit.aria', { name: HEROES.osric.name, ability: gust }),
    );
    s.update(view(null));
    expect(s.el.hasAttribute('data-off')).toBe(true);
    expect(s.el.getAttribute('aria-hidden')).toBe('true');
  });

  it('coaches the first pick of each hero once, and a tap dismisses it and aims', () => {
    const tap = vi.fn();
    const s = createKitStrip(document, tap);
    s.resetCoach();
    s.update(view('wren'));
    expect(s.el.hasAttribute('data-coach')).toBe(true);
    s.el.click();
    expect(tap).toHaveBeenCalledOnce();
    s.update(view('wren', 'aiming'));
    expect(s.el.hasAttribute('data-coach')).toBe(false);
    s.update(view('osric'));
    expect(s.el.hasAttribute('data-coach')).toBe(true);
    s.update(view('wren'));
    expect(s.el.hasAttribute('data-coach')).toBe(false);
    s.update(view('osric'));
    // Osric was let go: his mark never shows again this session.
    expect(s.el.hasAttribute('data-coach')).toBe(false);
  });
});

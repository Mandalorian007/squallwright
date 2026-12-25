// @vitest-environment happy-dom
// clarity12: the kit strip says what the picked hero's ability does, and where it works now.
import { describe, expect, it, vi } from 'vitest';
import { createKitStrip, kitDiagramMarkup, kitWhere, kitWords } from './kit-card';

const live = (hit: number, min: number, max: number) => ({ hit, min, max });

describe('kitWords', () => {
  it('gives each ability a verb and a plain sentence with the live numbers', () => {
    expect(kitWords('bolt', live(3, 1, 4), null)).toMatchObject({ verb: 'Zap' });
    expect(kitWords('bolt', live(3, 1, 6), null).line).toContain('1\u20136');
    expect(kitWords('gust', live(4, 1, 3), null).line).toMatch(/4 damage to both/);
    expect(kitWords('rime', live(5, 1, 4), null).line).toMatch(/for 5/);
    expect(kitWords('gust', live(3, 1, 3), { upgrades: ['crosswind'] }).line).toMatch(/neighbours/);
  });
});

describe('kitWhere', () => {
  it('counts the marks, explains aim and confirm, and says why there is nothing', () => {
    expect(kitWhere({ kind: 'targets', n: 2 }, 'Tap')).toMatch(/^2 Drowned marked.*tap one/);
    expect(kitWhere({ kind: 'targets', n: 1 }, 'Click')).toMatch(/click it to aim/);
    expect(kitWhere({ kind: 'aiming' }, 'Tap')).toMatch(/lit tile/);
    expect(kitWhere({ kind: 'waiting' }, 'Tap')).toMatch(/Confirm.*Undo/);
    expect(kitWhere({ kind: 'noFoe', canMove: true }, 'Tap')).toMatch(/move first/);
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
    expect(s.el.textContent).toMatch(/Gust/);
    expect(s.el.textContent).toMatch(/Throw/);
    expect(s.el.getAttribute('aria-label')).toMatch(/Osric's Gust.*1 Drowned marked/);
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

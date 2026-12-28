// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { HEROES } from '../content/registry';
import { loadStory } from '../content/story';
import type { Action, GameEvent, WrightId } from '../rules/types';
import {
  BARK_MS,
  type BarkInput,
  barkLine,
  barkMoment,
  createBarks,
  freshMemory,
  pickLine,
} from './barks';

const UNITS: Record<string, { def: string; side: 'wright' | 'drowned' }> = {
  W: { def: 'wren', side: 'wright' },
  O: { def: 'osric', side: 'wright' },
  H: { def: 'hesper', side: 'wright' },
  b1: { def: 'beetle', side: 'drowned' },
  b2: { def: 'beetle', side: 'drowned' },
};
const at = { x: 0, y: 0 };
const death = (unit: string): GameEvent => ({
  type: 'death',
  unit,
  at,
  side: 'drowned',
  def: 'beetle',
});
const cast = (unit: string, ability = 'bolt'): Action =>
  ({ type: 'ability', unit, ability, x: 0, y: 0 }) as Action;
const input = (
  action: Action | null,
  events: GameEvent[],
  hp: Partial<Record<WrightId, number>> = {},
): BarkInput => ({
  action,
  events,
  unitOf: (id) => UNITS[id] as BarkInput extends { unitOf(id: string): infer R } ? R : never,
  alive: ['wren', 'osric', 'hesper'],
  hpOf: (w) => hp[w] ?? 3,
});
const zero = () => 0;

describe('barkMoment', () => {
  it('the caster calls the first kill, once a battle', () => {
    const mem = freshMemory();
    expect(barkMoment(input(cast('W'), [death('b1')]), mem, zero)).toEqual({
      trigger: 'firstKill',
      who: 'wren',
    });
    // story17: a later kill is the caster's own "kill" line, twice a battle, then quiet.
    expect(barkMoment(input(cast('O'), [death('b2')]), mem, zero)).toEqual({
      trigger: 'kill',
      who: 'osric',
    });
    expect(barkMoment(input(cast('H'), [death('b2')]), mem, zero)?.trigger).toBe('kill');
    expect(barkMoment(input(cast('W'), [death('b2')]), mem, zero)).toBeNull();
  });

  it('story17: three at once is a triple; a move that spares a house is "saved"', () => {
    const r = barkMoment(
      input(cast('W'), [death('b1'), death('b2'), death('b1')]),
      freshMemory(),
      zero,
    );
    expect(r).toEqual({ trigger: 'triple', who: 'wren' });
    const saved = { ...input(cast('O', 'gust'), []), housesSaved: 1 };
    expect(barkMoment(saved, freshMemory(), zero)).toEqual({ trigger: 'saved', who: 'osric' });
    // The end of the turn saves nothing by itself: no caster, no line.
    const ended = { ...input({ type: 'endTurn' } as Action, []), housesSaved: 1 };
    expect(barkMoment(ended, freshMemory(), zero)).toBeNull();
  });

  it('two kills at once are a combo', () => {
    const mem = freshMemory();
    const r = barkMoment(input(cast('H', 'rime'), [death('b1'), death('b2')]), mem, zero);
    expect(r).toEqual({ trigger: 'combo', who: 'hesper' });
  });

  it('the win outranks everything', () => {
    const r = barkMoment(
      input(cast('W'), [death('b1'), death('b2'), { type: 'battleWon', reason: 'shoreCleared' }]),
      freshMemory(),
      zero,
    );
    expect(r?.trigger).toBe('won');
  });

  it('Osric calls his own slam; Hesper calls a freeze', () => {
    const bump: GameEvent = {
      type: 'bump',
      unit: 'b1',
      at,
      dir: 'n' as never,
      into: { kind: 'tile', tile: 'rock' as never, at },
    };
    expect(barkMoment(input(cast('O', 'gust'), [bump]), freshMemory(), zero)).toEqual({
      trigger: 'slam',
      who: 'osric',
    });
    // Wind (no cast) slamming a Drowned is nobody's line.
    expect(
      barkMoment(input({ type: 'endTurn' } as Action, [bump]), freshMemory(), zero),
    ).toBeNull();
    const freeze: GameEvent = { type: 'freeze', unit: 'b1', at, cause: 'rime' };
    expect(barkMoment(input(cast('H', 'rime'), [freeze]), freshMemory(), zero)).toEqual({
      trigger: 'frozen',
      who: 'hesper',
    });
  });

  it('a hurt hero speaks, and a hero at 1 health says the low line once', () => {
    const hit = (unit: string, hpAfter: number): GameEvent => ({
      type: 'damage',
      unit,
      at,
      source: 'melee' as never,
      base: 1,
      amount: 1,
      hpBefore: hpAfter + 1,
      hpAfter,
      mods: [],
    });
    const mem = freshMemory();
    expect(barkMoment(input(null, [hit('O', 2)], { osric: 2 }), mem, zero)).toEqual({
      trigger: 'hurt',
      who: 'osric',
    });
    expect(barkMoment(input(null, [hit('W', 1)], { osric: 2, wren: 1 }), mem, zero)).toEqual({
      trigger: 'lowHp',
      who: 'wren',
    });
    // Wren's low line is spent; the hurt cap (2) has one left.
    expect(barkMoment(input(null, [hit('W', 1)], { wren: 1 }), mem, zero)?.trigger).toBe('hurt');
    // story17: the hero has said their piece; now a friend calls out to them, by name.
    expect(barkMoment(input(null, [hit('W', 1)], { wren: 1 }), mem, zero)).toEqual({
      trigger: 'allyHurt',
      who: 'osric',
      about: 'wren',
    });
    expect(barkMoment(input(null, [hit('W', 1)], { wren: 1 }), mem, zero)?.trigger).toBe(
      'allyHurt',
    );
    expect(barkMoment(input(null, [hit('W', 1)], { wren: 1 }), mem, zero)).toBeNull();
  });

  it("story17: a friend's line names the hurt hero", () => {
    const line = barkLine(loadStory(), 'allyHurt', 'hesper', freshMemory(), zero, 'osric');
    expect(line).toContain(HEROES.osric.name);
    expect(line).not.toContain('{name}');
  });

  it('says nothing for a plain move', () => {
    expect(
      barkMoment(
        input({ type: 'move' } as Action, [{ type: 'move', unit: 'W', path: [] }]),
        freshMemory(),
      ),
    ).toBeNull();
  });
});

describe('pickLine', () => {
  it('never repeats the line just said', () => {
    const lines = ['a', 'b', 'c'];
    let last: string | null = null;
    for (let i = 0; i < 200; i++) {
      const l = pickLine(lines, last);
      expect(l).not.toBe(last);
      last = l;
    }
    expect(pickLine(['only'], 'only')).toBe('only');
  });

  it('barkLine back to back across triggers never repeats', () => {
    const mem = freshMemory();
    const a = barkLine(loadStory(), 'won', 'osric', mem, zero);
    const b = barkLine(loadStory(), 'won', 'osric', mem, zero);
    expect(a).not.toBe(b);
  });
});

describe('the bark line', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('shows one line at a time, takes no taps, and fades after BARK_MS', () => {
    vi.useFakeTimers();
    const barks = createBarks({ doc: document, host: document.body, rng: zero });
    barks.hear(input(cast('W'), [death('b1')]));
    const el = document.querySelector<HTMLElement>('.sw-bark')!;
    expect(el.dataset.on).toBe('');
    expect(el.dataset.who).toBe('wren');
    expect(barks.showing).toBe(loadStory().barks.firstKill.wren![0]);
    barks.say('osric', 'Second');
    expect(document.querySelectorAll('.sw-bark')).toHaveLength(1);
    expect(el.textContent).toContain('Second');
    vi.advanceTimersByTime(BARK_MS + 10);
    expect(el.dataset.on).toBeUndefined();
    expect(barks.showing).toBeNull();
    expect(getComputedStyle(el).pointerEvents).toBe('none');
    barks.dispose();
    expect(document.querySelector('.sw-bark')).toBeNull();
  });

  it('gives the help line back only once the pill has faded (truth18, visual 14-confirm)', () => {
    vi.useFakeTimers();
    const barks = createBarks({ doc: document, host: document.body, rng: zero });
    const root = document.documentElement;
    barks.say('wren', 'Zap!');
    expect(root.dataset.swBark).toBe('');
    vi.advanceTimersByTime(BARK_MS + 10);
    // The pill fades (data-on gone) while the help line's words stay hidden under it ...
    expect(document.querySelector<HTMLElement>('.sw-bark')!.dataset.on).toBeUndefined();
    expect(root.dataset.swBark).toBe('');
    // ... and come back after the fade, never both at once.
    vi.advanceTimersByTime(300);
    expect(root.dataset.swBark).toBeUndefined();
    // A new line during the fade keeps the words hidden.
    barks.say('osric', 'One');
    vi.advanceTimersByTime(BARK_MS + 10);
    barks.say('hesper', 'Two');
    vi.advanceTimersByTime(300);
    expect(root.dataset.swBark).toBe('');
    barks.dispose();
    expect(root.dataset.swBark).toBeUndefined();
  });
});

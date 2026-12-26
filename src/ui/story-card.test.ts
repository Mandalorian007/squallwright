// @vitest-environment happy-dom
import { createSaveStore, MemoryStorage } from '@thunderclap-engine/engine/save';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadStory } from '../content/story';
import {
  markStorySeen,
  OPEN_GUARD_MS,
  type StoryRecord,
  showStoryCard,
  storySeen,
  storyStoreOptions,
} from './story-card';

afterEach(() => document.body.replaceChildren());

const card = (id: string) => {
  let done = 0;
  const c = showStoryCard({
    doc: document,
    host: document.body,
    scene: loadStory().scenes[id]!,
    kicker: 'K',
    onDone: () => done++,
  });
  return { c, done: () => done };
};

describe('story card', () => {
  it('adds a line per tap and ends after the last', () => {
    const { c, done } = card('prologue');
    const n = loadStory().scenes.prologue!.lines.length;
    expect(c.shown).toBe(1);
    for (let i = 1; i < n; i++) c.next();
    expect(document.querySelectorAll('.sw-story__line')).toHaveLength(n);
    expect(done()).toBe(0);
    c.next();
    expect(done()).toBe(1);
    expect(document.querySelector('.sw-story')).toBeNull();
  });

  it('a tap landing as the card opens does not skip its first line (flow15)', () => {
    let t = 1000;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => t);
    try {
      const { c } = card('boss:reedwater');
      c.el.click();
      expect(c.shown).toBe(1);
      t += OPEN_GUARD_MS + 1;
      c.el.click();
      expect(c.shown).toBe(2);
    } finally {
      spy.mockRestore();
    }
  });

  it('Skip is always there and ends at once', () => {
    const { done } = card('boss:reedwater');
    const skip = document.querySelector<HTMLButtonElement>('[data-testid="story-skip"]')!;
    expect(skip.textContent).toBe('Skip');
    skip.click();
    expect(done()).toBe(1);
  });

  it('the ending shows "The End" after its lines', () => {
    const { c, done } = card('ending');
    for (let i = 1; i < loadStory().scenes.ending!.lines.length; i++) c.next();
    c.next();
    expect(document.querySelector('[data-testid="story-end"]')?.textContent).toContain('The End');
    expect(done()).toBe(0);
    c.next();
    expect(done()).toBe(1);
  });

  it('remembers what was seen', () => {
    const store = createSaveStore<StoryRecord>(
      storyStoreOptions({ storage: new MemoryStorage(), autoFlush: false }),
    );
    expect(storySeen(store, 'prologue')).toBe(false);
    markStorySeen(store, 'prologue');
    markStorySeen(store, 'prologue');
    expect(storySeen(store, 'prologue')).toBe(true);
    expect(store.get().seen).toEqual(['prologue']);
  });
});

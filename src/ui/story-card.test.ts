// @vitest-environment happy-dom
import { createSaveStore, MemoryStorage } from '@thunderclap-engine/engine/save';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../content/copy';
import { loadStory } from '../content/story';
import { BACKDROPS, backdropFor } from './backdrops';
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
    expect(skip.textContent).toBe(t('story.skip'));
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

  it("every line shows its speaker's portrait and name in their colour (portraits16)", () => {
    for (const id of Object.keys(loadStory().scenes)) {
      const sc = loadStory().scenes[id]!;
      const { c } = card(id);
      for (let i = 1; i < sc.lines.length; i++) c.next();
      const lines = [...document.querySelectorAll<HTMLElement>('.sw-story__line')];
      expect(lines).toHaveLength(sc.lines.length);
      lines.forEach((li, i) => {
        expect(li.querySelector<SVGElement>('.sw-story__face svg')?.dataset.face).toBe(
          sc.lines[i]!.who,
        );
        expect(li.style.getPropertyValue('--sc-hero')).toMatch(/^#/);
      });
      c.dispose();
    }
  });

  it('narration shows the bell and no name; other speakers get theirs', () => {
    const scene = {
      kicker: 'K',
      title: 'T',
      lines: [
        { who: 'narrator' as const, text: 'The bell rings.' },
        { who: 'choir' as const, text: 'Hush.', mood: 'worried' as const },
      ],
    };
    const c = showStoryCard({
      doc: document,
      host: document.body,
      scene,
      kicker: 'K',
      onDone() {},
    });
    c.next();
    const [a, b] = [...document.querySelectorAll<HTMLElement>('.sw-story__line')];
    expect(a!.querySelector<HTMLElement>('.sw-story__name')!.hidden).toBe(true);
    expect(a!.querySelector<SVGElement>('svg')!.dataset.face).toBe('narrator');
    expect(b!.querySelector('.sw-story__name')!.textContent).toBe(t('portraits.choir'));
    expect(b!.querySelector<SVGElement>('svg')!.dataset.mood).toBe('worried');
  });

  it('boss18: in a boss scene the boss holds the stage while the narrator speaks', () => {
    const scene = loadStory().scenes['meet:reedwater']!;
    expect(scene.lines[0]!.who).toBe('narrator');
    showStoryCard({ doc: document, host: document.body, scene, kicker: 'K', onDone: () => {} });
    const bust = document.querySelector<HTMLElement>('[data-testid="story-bust"]')!;
    expect(bust.querySelector<SVGElement>('svg')!.dataset.face).toBe('dredger');
    // The line's own face chip still says the narrator speaks.
    const line = document.querySelector<HTMLElement>('.sw-story__line')!;
    expect(line.querySelector<SVGElement>('svg')!.dataset.face).toBe('narrator');
  });

  it('story17: a stage up top shows the place and the speaker as a big bust, keeping their side', () => {
    let done = 0;
    const c = showStoryCard({
      doc: document,
      host: document.body,
      scene: loadStory().scenes['join:osric']!,
      kicker: 'K',
      backdrop: 'cliffs',
      onDone: () => done++,
    });
    const stage = document.querySelector<HTMLElement>('[data-testid="story-stage"]')!;
    expect(stage.querySelector<SVGElement>('.sw-backdrop')!.dataset.backdrop).toBe('cliffs');
    expect(stage.querySelector('.sw-story__title')).not.toBeNull();
    const bust = () => stage.querySelector<HTMLElement>('[data-testid="story-bust"]')!;
    const seen: [string, string][] = [];
    const n = loadStory().scenes['join:osric']!.lines.length;
    for (let i = 0; i < n; i++) {
      const svg = bust().querySelector<SVGElement>('svg')!;
      expect(svg.dataset.bust).toBe('');
      seen.push([svg.dataset.face!, bust().dataset.side!]);
      if (i < n - 1) c.next();
    }
    expect(seen[0]).toEqual(['osric', 'left']);
    expect(seen[1]).toEqual(['wren', 'right']);
    expect(seen[2]).toEqual(['osric', 'left']);
    c.skip();
    expect(done).toBe(1);
  });

  it('story17: every scene is set somewhere', () => {
    for (const id of Object.keys(loadStory().scenes)) expect(BACKDROPS).toContain(backdropFor(id));
    expect(backdropFor('boss:reedwater')).toBe('mill');
    expect(backdropFor('meet:rime-fens')).toBe('fens');
    expect(backdropFor('ending')).toBe('dawn');
  });

  it('polish22: the last line says "Tap to play" before a battle, "Tap to continue" after one', () => {
    const last = (id: string, leadsToPlay?: boolean) => {
      document.body.replaceChildren();
      const c = showStoryCard({
        doc: document,
        host: document.body,
        scene: loadStory().scenes[id]!,
        kicker: 'K',
        ...(leadsToPlay === undefined ? {} : { leadsToPlay }),
        onDone: () => {},
      });
      const n = loadStory().scenes[id]!.lines.length;
      for (let i = 1; i < n; i++) c.next();
      return document.querySelector('.sw-story__tap')?.textContent;
    };
    expect(last('prologue')).toBe(t('story.tap.play'));
    expect(last('lost:reedwater', false)).toBe(t('story.tap.continue'));
    expect(last('next-storm', false)).toBe(t('story.tap.continue'));
  });
});

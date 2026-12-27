// @vitest-environment happy-dom
/**
 * story21: which scene the game plays (storyDue walks the candidates past those already seen),
 * and the title's "Same time next storm?" nudge.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { t } from '../content/copy';
import type { GameState } from '../rules/types';
import { markStorySeen, noteStoryWin, openStoryStore, storyWins } from '../ui/story-card';
import { nextStormNudge, storyDue } from './story';

const state = (run: Record<string, unknown>, battle: Record<string, unknown> | null) =>
  ({
    version: 1,
    run: { mode: 'standard', stage: 'battle', regionsDone: [], battleIndex: 0, ...run },
    battle: battle ? { kind: 'battle', phase: 'player', turn: 1, ...battle } : null,
  }) as unknown as GameState;

const clearSeen = () => {
  // The page's store (memory-backed off a browser), emptied before each case.
  const store = openStoryStore()!;
  store.set({ version: 1, seen: [], won: [] });
  store.flush();
};

describe('story21: storyDue', () => {
  beforeEach(() => {
    clearSeen();
  });

  it('plays a loss line once per region, on the run lost there', () => {
    const lost = state({ stage: 'lost', region: 'gale-cliffs' }, { phase: 'lost' });
    expect(storyDue(lost, 'after')).toBe('lost:gale-cliffs');
    markStorySeen(openStoryStore(), 'lost:gale-cliffs');
    expect(storyDue(lost, 'after')).toBeNull();
    // Another region's loss still has its own.
    expect(
      storyDue(state({ stage: 'lost', region: 'rime-fens' }, { phase: 'lost' }), 'after'),
    ).toBe('lost:rime-fens');
  });

  it('after the final: the ending, then the closing beat, then nothing', () => {
    const won = state({ stage: 'won', region: 'drowned-bay' }, { kind: 'final', phase: 'won' });
    expect(storyDue(won, 'after')).toBe('ending');
    markStorySeen(openStoryStore(), 'ending');
    expect(storyDue(won, 'after')).toBe('next-storm');
    markStorySeen(openStoryStore(), 'next-storm');
    expect(storyDue(won, 'after')).toBeNull();
  });

  it('a second run opening in the cliffs gets the arrival, the prologue being seen', () => {
    const first = state({ region: 'gale-cliffs' }, {});
    expect(storyDue(first, 'before')).toBe('prologue');
    markStorySeen(openStoryStore(), 'prologue');
    expect(storyDue(first, 'before')).toBe('arrive:gale-cliffs');
    // A region with no arrival beat in story.json plays nothing.
    expect(
      storyDue(state({ region: 'reedwater', regionsDone: ['gale-cliffs'] }, {}), 'before'),
    ).toBeNull();
  });

  it('remembering a scene keeps the wins, and the other way round', () => {
    expect(storyWins(openStoryStore())).toEqual([]);
    noteStoryWin(openStoryStore(), 'squall');
    markStorySeen(openStoryStore(), 'ending');
    noteStoryWin(openStoryStore(), 'squall');
    expect(storyWins(openStoryStore())).toEqual(['squall']);
    expect(openStoryStore()!.get().seen).toEqual(['ending']);
  });
});

describe('story21: the title nudge', () => {
  it('says nothing before a win', () => {
    expect(nextStormNudge([])).toBeNull();
  });
  it('points at Tempest after a Calm or Squall win', () => {
    const tempest = t('difficulty.levels.tempest.name');
    expect(nextStormNudge(['squall'])).toBe(t('title.nextStorm.tempest', { level: tempest }));
    expect(nextStormNudge(['calm'])).toContain(tempest);
  });
  it('just invites a new run once Tempest is won', () => {
    expect(nextStormNudge(['squall', 'tempest'])).toBe(t('title.nextStorm.line'));
  });
});

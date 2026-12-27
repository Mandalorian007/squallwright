import { describe, expect, it } from 'vitest';
import { t } from '../content/copy';
import { gameUrl } from '../game/share';
import type { GameState } from '../rules/types';
import { endShareText, shareNote } from './story';

describe('"The End" share (pwa20)', () => {
  it('names the stars earned, no map and no move', () => {
    const state = {
      run: {
        stars: [
          { region: 'reedwater', battle: 0, stars: 3 },
          { region: 'reedwater', battle: 1, stars: 2 },
        ],
      },
    } as unknown as GameState;
    expect(endShareText(state)).toBe(
      t('story.share.text', { tally: t('story.share.tally', { n: 5, b: 2 }) }),
    );
    expect(endShareText(null)).toBe(t('story.share.text', { tally: '' }));
  });

  it('says what happened, and shows the text when nothing could copy', () => {
    expect(shareNote('shared', 'x')).toBe(t('share.words.shared'));
    expect(shareNote('copied', 'x')).toBe(t('share.words.copied'));
    expect(shareNote('cancelled', 'x')).toBeNull();
    expect(shareNote('manual', 'x')).toBe(`x\n${gameUrl()}`);
  });
});

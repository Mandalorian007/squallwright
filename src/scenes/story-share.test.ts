import { describe, expect, it } from 'vitest';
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
      'Squallwright · The End\nI broke the storm and saved the coast. ★ 5 stars in 2 battles.',
    );
    expect(endShareText(null)).toBe(
      'Squallwright · The End\nI broke the storm and saved the coast.',
    );
  });

  it('says what happened, and shows the text when nothing could copy', () => {
    expect(shareNote('shared', 'x')).toBe('Shared!');
    expect(shareNote('copied', 'x')).toBe('Copied!');
    expect(shareNote('cancelled', 'x')).toBeNull();
    expect(shareNote('manual', 'x')).toBe(`x\n${gameUrl()}`);
  });
});

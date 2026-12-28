// hint34 (panel23i-a #2): the ★ "Hint plays safe" note is said once a turn, then Hint acts.
import { describe, expect, it } from 'vitest';
import { NO_STAR, type StarMemo, starNote } from './star-note';

/** Tap Hint `n` times on one turn; what each "Try X" tap did. */
function taps(memo: StarMemo, outlook: boolean | null, turn: number, n: number) {
  const said: ('note' | 'back' | 'skip' | 'plain')[] = [];
  let m = memo;
  for (let i = 0; i < n; i++) {
    const r = starNote(m, outlook, outlook === null, turn);
    said.push(r.out ? 'note' : r.back ? 'back' : r.skip ? 'skip' : 'plain');
    m = r.next;
  }
  return { said, memo: m };
}

describe('hint34: the ★ note', () => {
  it('is said on the first Hint of a turn, and the rest of the turn acts at once', () => {
    const t1 = taps(NO_STAR, true, 1, 3);
    expect(t1.said).toEqual(['note', 'skip', 'skip']);
    // A new turn, the same reading: said again, once.
    const t2 = taps(t1.memo, true, 2, 3);
    expect(t2.said).toEqual(['note', 'skip', 'skip']);
  });

  it('is said again when the ★ reading changes', () => {
    const t1 = taps(NO_STAR, true, 1, 1);
    // Back in reach on the same turn: said once, then plain "Try X".
    const back = taps(t1.memo, false, 1, 2);
    expect(back.said).toEqual(['back', 'plain']);
    // Out again, still the same turn: a change, so said again.
    const again = taps(back.memo, true, 1, 2);
    expect(again.said).toEqual(['note', 'skip']);
  });

  it('with no reading, says the planner\'s "no safe way" once in the battle', () => {
    const t1 = taps(NO_STAR, null, 1, 2);
    expect(t1.said).toEqual(['note', 'plain']);
    expect(taps(t1.memo, null, 2, 1).said).toEqual(['plain']);
  });

  it('never speaks while the ★ is in reach', () => {
    expect(taps(NO_STAR, false, 1, 3).said).toEqual(['plain', 'plain', 'plain']);
  });
});

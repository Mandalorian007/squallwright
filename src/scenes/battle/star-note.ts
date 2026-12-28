/**
 * hint34 (panel23i-a #2: "Try Osric. ★ needs a water bolt: Hint plays safe." before every hero,
 * two taps a step): when the Hint's "Try X" carries the ★ note.
 *
 * The note is said on the turn's first "Try X", and again only when the ★ reading changes (back
 * in reach, or out again). Once said, the rest of that turn's Hint taps skip the "Try X" ring and
 * show where at once (`skip`): the note's own tap was the turn's ring.
 */
export interface StarMemo {
  /** What was said last: the ★ out of the Hint's reach, back in it, or nothing yet. */
  readonly told: 'out' | 'back' | null;
  /** The turn the "out" note was last said, or -1. */
  readonly turn: number;
}

export const NO_STAR: StarMemo = { told: null, turn: -1 };

export interface StarNote {
  out: boolean;
  back: boolean;
  /** Already said this turn, nothing changed: show where at once. */
  skip: boolean;
  /** The memo once this tap's line is shown. */
  next: StarMemo;
}

/**
 * `outlook`: where following the Hint leads the ★ (true: missed, false: earned, null: no
 * reading). `planOut`: the planner's own "no safe way" for this plan.
 */
export function starNote(
  memo: StarMemo,
  outlook: boolean | null,
  planOut: boolean,
  turn: number,
  /**
   * guard35 (panel23j-a #3): the step this tap leads to earns the ★ itself. Then "Hint misses
   * it" would be wrong about the very next line ("Earns ★."), so the note is not said.
   */
  earns = false,
): StarNote {
  // daily31/hint32: no reading (the playout ran out of plans, or did not win): the planner's
  // own "no safe way", said once.
  let out = !earns && (outlook === true || (outlook === null && planOut && memo.told !== 'out'));
  const back = outlook === false && memo.told === 'out';
  let skip = false;
  if (out && memo.told === 'out' && memo.turn === turn) {
    out = false;
    skip = true;
  }
  const next: StarMemo = out
    ? { told: 'out', turn }
    : back
      ? { told: 'back', turn: memo.turn }
      : memo;
  return { out, back, skip, next };
}

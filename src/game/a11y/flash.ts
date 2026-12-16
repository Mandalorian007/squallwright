/**
 * WCAG 2.3.1 "Three Flashes or Below Threshold", measured on a luminance trace.
 *
 * A flash is a pair of opposing changes in relative luminance of at least 0.1 (10% of the
 * maximum), where the darker state is below 0.8. Content passes when no one-second window holds
 * more than three flashes. Changes are found with hysteresis: luminance must travel 0.1 from the
 * last turning point before a change in the other direction counts, so sensor noise and slow
 * drift never add up to a flash.
 */

export interface FlashReport {
  /** Opposing changes of ≥ 0.1 found in the whole trace. */
  transitions: number;
  /** The most flashes (transition pairs) in any one-second window. */
  maxPerSecond: number;
  /** The largest single luminance swing seen (0..1). */
  maxSwing: number;
  /** WCAG 2.3.1: at most three flashes in any second. */
  passes: boolean;
}

export const FLASH_DELTA = 0.1;
export const FLASH_DARK_BELOW = 0.8;

/** `t` in seconds (ascending), `lum` relative luminance 0..1, the same length. */
export function measureFlashes(t: readonly number[], lum: readonly number[]): FlashReport {
  const times: number[] = [];
  let maxSwing = 0;
  if (lum.length === 0) return { transitions: 0, maxPerSecond: 0, maxSwing: 0, passes: true };
  // Track the running extreme since the last confirmed turning point.
  let anchor = lum[0]!;
  let dir = 0; // +1 rising, -1 falling, 0 unknown
  let lo = anchor;
  let hi = anchor;
  for (let i = 1; i < lum.length; i++) {
    const v = lum[i]!;
    const swing = Math.abs(v - anchor);
    if (swing > maxSwing) maxSwing = swing;
    if (dir === 0) {
      // Before the first change: measure from the lowest or highest point so far.
      if (v < lo) lo = v;
      if (v > hi) hi = v;
      if (v - lo >= FLASH_DELTA && lo < FLASH_DARK_BELOW) {
        dir = 1;
        times.push(t[i]!);
        anchor = v;
      } else if (hi - v >= FLASH_DELTA && v < FLASH_DARK_BELOW) {
        dir = -1;
        times.push(t[i]!);
        anchor = v;
      }
      continue;
    }
    // Moving along: follow the extreme. Turning: a change once it travels FLASH_DELTA back.
    if ((dir > 0 && v > anchor) || (dir < 0 && v < anchor)) {
      anchor = v;
      continue;
    }
    if (Math.abs(v - anchor) >= FLASH_DELTA && Math.min(v, anchor) < FLASH_DARK_BELOW) {
      times.push(t[i]!);
      dir = -dir;
      anchor = v;
    }
  }
  let maxChanges = 0;
  let j = 0;
  for (let i = 0; i < times.length; i++) {
    while (times[i]! - times[j]! >= 1) j++;
    maxChanges = Math.max(maxChanges, i - j + 1);
  }
  const maxPerSecond = Math.floor(maxChanges / 2);
  return { transitions: times.length, maxPerSecond, maxSwing, passes: maxPerSecond <= 3 };
}

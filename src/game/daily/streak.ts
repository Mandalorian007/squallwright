// hook28: the daily streak as the title and the result card show it. Pure: the caller passes
// the record and today's UTC date key (game/clock.ts reads the clock).
//
// The streak is the *played* streak (record.ts `streaks().played`, the one the card has always
// counted): consecutive UTC days with a finished squall, won or lost. It is honest about what is
// at stake:
//   none  no streak (never played, or a whole day was missed: the count is back to 0);
//   risk  the streak reaches yesterday and today's squall is not played yet: play today or the
//         count starts over;
//   safe  today is played: the streak is kept until tomorrow's squall.

import { DAY_MS, isDateKey } from './date';
import { type DailyRecord, streaks } from './record';

export type StreakState = 'none' | 'risk' | 'safe';

export interface StreakView {
  /** Days in a row, as of today (0: no streak). */
  days: number;
  state: StreakState;
  /** What the count becomes with the next squall played in time (today's at risk, else tomorrow's). */
  next: number;
  /** The longest streak ever. */
  best: number;
  /**
   * fix29a (panel23e #5): with no streak, the days of the one that a missed day just ended (2 or
   * more; 0 when there was none, or a single day). The title says it once the streak is gone.
   */
  ended: number;
}

export function streakView(record: DailyRecord | null | undefined, today: string): StreakView {
  if (!record) return { days: 0, state: 'none', next: 1, best: 0, ended: 0 };
  const st = streaks(record, today);
  const days = st.played;
  const state: StreakState = days <= 0 ? 'none' : record.days[today] ? 'safe' : 'risk';
  return {
    days,
    state,
    next: days + 1,
    best: st.longestPlayed,
    ended: days > 0 ? 0 : endedRun(record),
  };
}

/**
 * The run of played days ending on the last day played. fix30a (panel23f-b #4): a 1-day run counts
 * too: the result screen called it a 1-day streak, so letting it lapse without a word read as a
 * silent reset.
 */
function endedRun(record: DailyRecord): number {
  const last = Object.keys(record.days).filter(isDateKey).sort().at(-1);
  if (!last) return 0;
  return streaks(record, last).played;
}

/** A wait in whole hours and minutes, rounded up to the minute (never 0 h 0 min before the turn). */
export function waitParts(ms: number): { h: number; m: number } {
  const mins = Math.min(Math.max(1, Math.ceil(ms / 60000)), DAY_MS / 60000);
  return { h: Math.floor(mins / 60), m: mins % 60 };
}

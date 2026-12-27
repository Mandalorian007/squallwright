/**
 * testkeys (wave 19) helpers shared by a few specs: copy built the way the game builds it, so a
 * copy rewrite breaks no test. The general helpers are in helpers.ts.
 */
import { copy } from './helpers';

/** The title's and the battle tag's "Daily Squall #N", any N. */
export const DAILY_TITLE = new RegExp(`^${copy('daily.title')} #\\d+$`);

/** The daily card's "best of N tries" (daily/card.ts). */
export const dailyBestOf = (n: number): string =>
  copy('share.showingBest', {
    best: copy('daily.labels.best').toLowerCase(),
    n,
    attempts: copy('daily.labels.attempts').toLowerCase(),
  });

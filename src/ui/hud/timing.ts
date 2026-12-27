/**
 * How long the HUD's banners and the Drowned-turn strip hold (seconds): `bannerSeconds`,
 * `STRIP_STEP_S`, the phase, house-hit and boss-fall beats.
 */

import { HOUSE_BEAT } from '../../fx/durations';

/**
 * How long a step banner stays, in seconds at 1× (hud3). It was 1.1 s plus the fade for every
 * step, about 1.5 s a turn on a phone. Now: "Your move" 0.9 s, the Drowned's steps 0.75 s, both
 * halved at 2× (never under 0.45 s), and "Your move" goes as soon as the player taps a wright.
 * Nothing is lost: the turn count stays in the rail, End turn lights when it's your move, and
 * the step's own marks (orange intents, the Almanac tiles) stay on the board.
 */
const BANNER_S = { player: 0.9, other: 0.75 } as const;
const BANNER_MIN_S = 0.45;
export function bannerSeconds(step: string, speed: 1 | 2): number {
  const base = step === 'player' ? BANNER_S.player : BANNER_S.other;
  return Math.max(BANNER_MIN_S, base / speed);
}
export const STEP_S = 0.4;
/**
 * pace7 (feel7 E1): the Drowned's turn has one banner, a strip that stays up from End turn to
 * "Your turn" and changes its words in place ("Weather" → "The Drowned move" → "More Drowned" →
 * "Heads up"), with a short crossfade, instead of six banners that each faded in, held and went.
 * A step's words cost no time of their own when the beat after them shows the step (the storm,
 * the ribbon, the attacks); the two that only set up what follows wait one crossfade, so the
 * words are in before the board moves. Steps with nothing to show this turn (Calm weather, no
 * surfacing, the Almanac's quiet draw) keep the strip's last words and cost nothing.
 */
export const STRIP_STEP_S: Readonly<Record<string, number>> = {
  weather: 0,
  drowned: 0,
  surface: 0.1,
  telegraph: 0.1,
};
/** Steps the turn ribbon (render/playback, juice) announces; the HUD banner skips them (D-032). */
export const RIBBON_STEPS: ReadonlySet<string> = new Set(['player', 'drowned']);

/**
 * flow23 (panel23 #3): how long the enemy turn's toll ("Town −1 / The Brine Raker hit a house")
 * holds before "Your turn", in queue seconds at 1× speed. The Drowned turn plays at 1.5× (2× speed
 * doubles both), so this is about 0.9 s on screen. A turn that hit nothing holds 0.
 */
export const TOLL_S = 1.4;
/** The Engine's waking holds longer than a step banner: it is the fight's turning point. */
export const PHASE_BANNER_S = 2.6;
/** A house hit's beat: the board's and fx's (pace7, fx/durations HOUSE_BEAT). */
export const HOUSE_S = HOUSE_BEAT;
/** bossfeel15: the boss set-piece banner waits this long into the killing beat (the blow lands). */
export const FALL_BANNER_AT = 0.3;

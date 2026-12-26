/**
 * How long fx needs for each event before the scene may go on (C11: `play` returns the longest
 * in its group). These are the beats the eye needs, not the full life of every mote: sparks and
 * dust keep fading under the next group. Pure, so the scene's pacing is testable.
 */
import type { AbilityId, Cause, GameEvent } from '../rules/types';

/**
 * The hero's wind-up (vfx7, feel7 §2b "anticipation"): the cast is a beat of its own (beats.ts)
 * and its effect lands this long after the tap: Bolt's stroke falls at 180 ms, Gust and Rime hit
 * as their beat opens. Mirrors audio `CAST_LEAD` (audio/cues.ts, audio7), whose cues land on the
 * impact; durations.test.ts holds the two together.
 */
export const WINDUP: Record<AbilityId, number> = {
  bolt: 0.18,
  gust: 0.15,
  draft: 0.15,
  rime: 0.16,
};

/**
 * pace7 (feel7 E1): one house hit's beat, seconds of queue time. The Drowned turn's attacks are
 * one beat each (telegraph + impact + a short gap, about 0.3 s at 1× after the Drowned pace);
 * the shake and the glass mark run on under the next beat. The board (render/playback) and the
 * HUD (ui/hud `HOUSE_S`) wait the same; durations.test.ts keeps them equal.
 * beat9 (owner feedback "combat feel seems off", critic8 P1 "the enemy turn reads as a 1 s blur"):
 * readability over speed. 0.42 → 0.55 queue s; with the 90 ms hit-stop that is about 0.43 s a
 * house hit at the Drowned pace (1.5×), so the wind-up, the jolt and the big red "-1" each read;
 * a typical turn stays ≤ ~2.2 s and hold-to-fast-forward still plays it at 3.75×.
 */
export const HOUSE_BEAT = 0.55;

/**
 * onboard13 (audit #15: "the enemy turn passes in under 1 s with an unexplained -1"): every
 * Drowned attack is a readable beat of its own: the attacker flashes and rears (its wind-up),
 * the blow lands, and the result holds long enough to see who was hit. 0.8 queue s is ~0.53 s
 * on screen at the Drowned pace (1.5×), inside the 0.5-0.7 s the onboarding brief asks for, and
 * ~0.21 s with a finger held down (3.75×). (0.95 measured 3.7 s for a 4-attack turn: too slow.) Longer than HOUSE_BEAT, so a house hit's own beat
 * plays inside it. pace7's turn budgets grow by the same, on purpose (pace.test.ts, pace7.spec).
 */
export const ATTACK_BEAT = 0.8;

/** A shoved unit's step, one tile, seconds (the board's push slide; architecture §4). */
export const PUSH_TILE = 0.17;
/**
 * fx8: a hero's shove (Gust, Draft, Osric's crosswind) slides its first tile this long, eased,
 * so the push reads as the wind carrying the unit, not a snap. Every other push (weather, the
 * Anchor's drag, an ice slide) and the later tiles keep PUSH_TILE, so the Drowned turn's pace
 * (pace7) is unchanged.
 */
export const HERO_SHOVE = 0.25;

/**
 * fall9 (critic8 P1: the push read as a fast slide): before a hero's shove slides, the target
 * braces against the wind for this long (it leans back and squats as the wedge hits it), then
 * goes. Part of the step's time (`pushStep`), so board and fx stay in step. Hero shoves only:
 * the Drowned turn's pushes keep PUSH_TILE and pace7 is unchanged.
 */
export const SHOVE_LEAN = 0.12;

/**
 * fx11 (kit11, R-6.7): Gust hurls. A hurled unit braces (SHOVE_LEAN), then flies at a constant
 * speed, tumbling, until it slams into what stops it. hurl12 (critic11 P1 "the throw doesn't
 * read"): at 60 ms a tile a one-tile hurl was over in a single frame, so the flight now always
 * lasts at least HURL_MIN_FLIGHT and never goes faster than HURL_TILE a tile: max(0.2, 0.07·n).
 * A 1-tile hurl flies 0.2 s, a 3-tile one 0.21 s, a 5-tile one 0.35 s (brace to slam: + 0.12).
 */
export const HURL_TILE = 0.07;
/** hurl12: the shortest a hurl's flight (every tile together) lasts, s. */
export const HURL_MIN_FLIGHT = 0.2;

/** hurl12: how long one tile of an `n`-tile hurl flies, s (the brace not counted). */
export function hurlTile(n: number): number {
  return Math.max(HURL_TILE, HURL_MIN_FLIGHT / Math.max(1, n));
}

/** hurl12: how many tiles `unit` is hurled in this group (its Gust push steps). */
export function hurlSteps(events: readonly GameEvent[], unit: string): number {
  let n = 0;
  for (const e of events) if (e.type === 'push' && e.unit === unit && isHurl(e.cause)) n++;
  return n;
}

/** Is this push a step of Gust's hurl (fx11)? */
export const isHurl = (cause: Cause): boolean => cause === 'gust';

const heroCause = (cause: Cause): boolean =>
  cause === 'gust' || cause === 'draft' || cause === 'crosswind';

/** The brace before a push step slides, seconds: `first` is the unit's first step this group. */
export function shoveLean(cause: Cause, first: boolean): number {
  return first && heroCause(cause) ? SHOVE_LEAN : 0;
}

/**
 * How long one push step takes, brace included: `first` is the unit's first step this group;
 * `steps`, for a hurl, how many tiles the unit flies in all (`hurlSteps`).
 */
export function pushStep(cause: Cause, first: boolean, steps = 1): number {
  if (isHurl(cause)) return (first ? SHOVE_LEAN : 0) + hurlTile(steps);
  return first && heroCause(cause) ? SHOVE_LEAN + HERO_SHOVE : PUSH_TILE;
}

/** calm16: seconds the first rise's step holds (the "The Drowned rise" banner over the board). */
export const FIRST_RISE_HOLD = 0.8;

export function fxDuration(e: GameEvent): number {
  switch (e.type) {
    case 'cast':
      return WINDUP[e.ability] ?? 0;
    case 'strike':
      return 0.3;
    case 'chain':
      return 0.1;
    case 'siphonFed':
      return 0.35;
    case 'push':
      return 0.15;
    case 'bump':
      return 0.2;
    case 'fall':
      return 0.45;
    case 'eaten':
      return 0.4;
    case 'mired':
      return 0.25;
    case 'death':
      return 0.45;
    case 'houseHit':
      return HOUSE_BEAT;
    case 'freeze':
      return 0.3;
    case 'thaw':
      return 0.25;
    case 'tile':
      return 0.25;
    case 'wet':
      return 0.3;
    case 'dry':
      return 0.2;
    case 'weather':
      switch (e.card.kind) {
        // pace7 (feel7 E1): the storm's beat is its onset; the rain or snow keeps falling under
        // the Drowned's turn. Calm does nothing on the board, so it costs no time at all.
        case 'rain':
        case 'gust':
        case 'frost':
          return 0.4;
        case 'fog':
          return 0.45;
        case 'calm':
          return 0;
        case 'squall':
          return 0.25;
      }
      return 0;
    case 'bossPhase':
      return 1.2;
    // bosses14: the boss's slow sink at half health, and its rise once its callers are sunk.
    case 'bossDive':
      return 1.0;
    case 'bossRise':
      return 0.9;
    case 'surface':
      return 0.3;
    // calm16 (R-10.1a): the first rise ends the calm opening turn with no Drowned turn before it
    // (no ribbon, no attacks), so its step holds a beat: the board is seen filling.
    case 'step':
      return e.step === 'surface' && e.turn === 1 ? FIRST_RISE_HOLD : 0;
    case 'attack':
      return ATTACK_BEAT;
    default:
      return 0;
  }
}

/** A group's length: its longest event. */
export function groupDuration(events: readonly GameEvent[]): number {
  let d = 0;
  for (const e of events) d = Math.max(d, fxDuration(e));
  return d;
}

/**
 * sync10 (critic9 P1 "damage pops before the hit"): one contact time per blow. Everything that
 * says "it hit" — the damage number, the hit-stop, kick and flash (render/impact), the target's
 * recoil and hp-bar drop, the hit sound (audio/cues + audio/blows) — waits for the moment the fx
 * show the blow arriving, never the moment the beat opens. Before, each layer kept its own copy
 * of these numbers (and they had drifted: audio's melee lead was 0.12 to the board's 0.18), the
 * Gust's -2 rose ~0.7 s before its push and Rime's -3 before its lance reached the target.
 *
 * The times are seconds after the blow's beat opens (fx/beats). The fx that draw each blow read
 * the same constants (bolts.ts, marks.ts `lance`, fx/index.ts), so sight and number agree;
 * render/contact.test.ts plays real rules events through the board and checks every number
 * against these.
 *
 * Pure (no engine, no DOM): the board, the fx layer and audio all import it.
 */
import type { GameEvent, Intent } from '../rules/types';
import { SHOVE_LEAN } from './durations';

/** A hero's Bolt (and any sky strike): its stroke grows down to the ground over this. */
export const BOLT_GROW = 0.08;
/** Lightning's blow lands when its stroke reaches the ground. */
export const STRIKE_LAND = BOLT_GROW;
/** A bump's lurch meets its wall half-way through the bump (render `TIMING.bump` / 2). */
export const BUMP_CONTACT = 0.1;
/** Rime's frost lance: its life, s, and the share of it the head takes to reach the target. */
export const LANCE_LIFE = 0.16;
export const LANCE_HEAD = 0.35;
/** Rime's bite (and its ice) lands as the lance reaches the target. */
export const RIME_LAND = LANCE_LIFE * LANCE_HEAD;
/**
 * fx11 (kit11 lance): the target is encased as the lance arrives (RIME_LAND), holds in its ice
 * this long, then bursts: the shatter's blow (its "5", the burst, the glass) lands then.
 */
export const ENCASE_HOLD = 0.12;
/** fx11: a lance's shattering blow lands once the encased target bursts. */
export const LANCE_SHATTER = RIME_LAND + ENCASE_HOLD;
/**
 * fx11 (kit11 hurl, R-6.7): the hurled unit's final lurch into what stops it (a unit, a wall,
 * the storm wall at the board's edge) lasts this long, and the slam lands half-way: the flight
 * is fast (durations `HURL_TILE`), so a 0.2 s bump read as braking before the hit.
 */
export const HURL_SLAM_DUR = 0.1;
export const HURL_CONTACT = HURL_SLAM_DUR / 2;
/**
 * Gust and Draft: the wind's wedge sweeps the lane (its head crosses it in ~0.13 s) while the
 * target braces (`SHOVE_LEAN`); the blow lands as the brace gives and the shove carries it.
 */
export const WIND_LAND = SHOVE_LEAN;
/**
 * feel7 C2: a melee attacker's wind-up. It rears, then lunges; the blow (the house's jolt, the
 * hero's hurt flash) lands this far into its beat.
 */
export const ATTACK_LEAD = 0.18;
/** A spitter's silt glob is in the air this long before it splats (fx `attack`). */
export const LOB_FLIGHT = 0.32;
/** Splinter: the shards fly from the shatter to a neighbour in this long. */
export const SHARD_FLIGHT = 0.1;

type Damage = Extract<GameEvent, { type: 'damage' }>;

const LIGHTNING = new Set(['bolt', 'squall', 'engine']);

/** Is this damage source lightning (a strike or a chain link)? */
export function isLightning(source: string): boolean {
  return LIGHTNING.has(source);
}

/** How long an attacker's blow takes to land after its beat opens (wind-up or flight). */
export function attackLead(intent: Intent): number {
  // enemies21: the Raker's sweep is a lunge too, like a melee blow.
  const lunge = intent.kind === 'melee' || intent.kind === 'sweep';
  return lunge ? ATTACK_LEAD : intent.kind === 'lob' ? LOB_FLIGHT : 0;
}

/** The lead of the attack in this group (0 when there is none). */
export function groupAttackLead(events: readonly GameEvent[]): number {
  for (const e of events) if (e.type === 'attack') return attackLead(e.intent);
  return 0;
}

const same = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  a.x === b.x && a.y === b.y;

/**
 * When a damage lands, seconds after its beat opens (for a unit that is free then; the board
 * adds any wait for the unit). A bump's blow is timed from the bump itself (render keeps when
 * each bump starts), so this is its offset into the bump.
 */
export function blowContact(e: Damage, events: readonly GameEvent[]): number {
  const s = e.source;
  if (isLightning(s)) {
    // A stroke grows down from the sky (it lands at STRIKE_LAND); once a chain is under way its
    // links' arcs are drawn whole, so later hits land at once.
    let struck = false;
    for (const x of events) {
      if (x === e) break;
      if (x.type === 'chain') return 0;
      if (x.type === 'strike') struck = true;
    }
    return struck ? STRIKE_LAND : 0;
  }
  switch (s) {
    case 'rime':
      // fx11: the lance's shatter waits for the encased target to burst.
      return e.mods.includes('shatter') ? LANCE_SHATTER : RIME_LAND;
    case 'gust':
    case 'draft': {
      // Shoved: as the brace gives. Bumped where it stands (nowhere to go): at the bump.
      let pushed = false;
      let bumped = false;
      for (const x of events) {
        if (x.type === 'push' && x.unit === e.unit) pushed = true;
        else if (x.type === 'bump' && x.unit === e.unit && !pushed) bumped = true;
      }
      return bumped ? BUMP_CONTACT : WIND_LAND;
    }
    case 'bump':
      return BUMP_CONTACT;
    case 'attack':
      return groupAttackLead(events);
    case 'shards':
      return SHARD_FLIGHT;
    default:
      return 0;
  }
}

/** When a house hit lands, seconds after its beat opens (a bump's: into the bump). */
export function houseContact(
  e: Extract<GameEvent, { type: 'houseHit' }>,
  events: readonly GameEvent[],
): number {
  if (isLightning(e.cause)) {
    for (const x of events) if (x.type === 'strike' && same(x.at, e.at)) return STRIKE_LAND;
    return 0;
  }
  if (e.cause === 'bump') return BUMP_CONTACT;
  return groupAttackLead(events);
}

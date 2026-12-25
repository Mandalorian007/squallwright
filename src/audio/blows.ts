/**
 * The blow bus (audio7, feel7 D1). The board's hit-stop (render/impact.ts, scheduled by
 * `Playback`) fires each blow at the frame it lands; `Playback.fire` calls `blow(...)` there, so
 * the body thump sounds on frame 1 of the stop, not at the start of the event group. Audio is
 * not held by the stop: the sound starts now and rings through it.
 *
 * The live audio layer binds the bus (index.ts). With none up (tests, dev scenes without sound)
 * a blow does nothing. `blowPlays` is the pure part: a blow to the sounds it makes.
 *
 * Equal blows that come close together (a chain, a multi-kill) step up a semitone and down
 * 1.5 dB each (D5), so a five-chain rises instead of smearing.
 */

/** What landed. `freeze` is ice forming on a unit (the rime flash, no damage). */
export type BlowKind = 'hit' | 'bump' | 'slam' | 'shatter' | 'house' | 'death' | 'freeze';

export interface Blow {
  kind: BlowKind;
  /** HP lost (0 for a bump contact, a freeze or a death beat). */
  dmg: number;
  kill: boolean;
  /** The target is a boss (2×2). */
  boss: boolean;
  /** The target is a wright. */
  hero: boolean;
  /** A later chain depth. */
  chained: boolean;
}

export interface BlowPlay {
  sound: string;
  gain: number;
  rate: number;
}

/** Blows closer than this (seconds) count as one run for the D5 step. */
export const STEP_WINDOW = 0.3;
/** The highest step: an octave would be silly, six semitones is plenty. */
export const MAX_STEP = 6;

/** D1: the thump's gain by damage, 1 → 0.5, 2 → 0.7, 3+ → 0.9. */
export function thumpGain(dmg: number): number {
  return dmg >= 3 ? 0.9 : dmg === 2 ? 0.7 : 0.5;
}

/** D5: the step's pitch and level, +1 semitone and −1.5 dB a step. */
export function stepRate(step: number): number {
  return 2 ** (Math.min(MAX_STEP, Math.max(0, step)) / 12);
}
export function stepGain(step: number): number {
  return 10 ** ((-1.5 * Math.min(MAX_STEP, Math.max(0, step))) / 20);
}

/** The sounds one blow makes. `step` is its place in a run of close blows (0 the first). */
export function blowPlays(b: Blow, step = 0): BlowPlay[] {
  const r = stepRate(step);
  const g = stepGain(step);
  switch (b.kind) {
    case 'hit': {
      if (b.dmg <= 0) return [];
      const base = Math.min(1, thumpGain(b.dmg) + (b.kill ? 0.1 : 0));
      if (b.boss) {
        // A hull struck: the boss's own boom, and the thump an octave-ish lower under it.
        return [
          { sound: 'boss.hit', gain: 0.75 * g, rate: r },
          { sound: 'impact.thump', gain: 0.35 * base * g, rate: 0.8 * r },
        ];
      }
      // A hurt wright sits a touch higher (it is the player's own), a chained hit a touch lighter.
      const rate = (b.hero ? 1.08 : 1) * r;
      return [{ sound: 'impact.thump', gain: base * g * (b.chained ? 0.8 : 1), rate }];
    }
    case 'shatter':
      // The ice's own burst is `ice.shatter` (the event's cue); this is the body breaking.
      return [
        { sound: 'impact.thump', gain: Math.min(1, thumpGain(b.dmg) + 0.1) * g, rate: 1.15 * r },
      ];
    case 'bump':
      // Two bodies meeting: the wet thud lands on the contact frame, the thump under it.
      return [
        { sound: 'bump.thud', gain: 0.8, rate: 1 },
        { sound: 'impact.thump', gain: 0.25, rate: 0.9 },
      ];
    case 'slam':
      // fx11 (kit11 hurl): a thrown body meeting a wall or another body: the thud an octave-ish
      // down and full, a heavy thump under it, and the hull's boom very low for weight.
      return [
        { sound: 'bump.thud', gain: 1, rate: 0.78 },
        { sound: 'impact.thump', gain: 0.6, rate: 0.72 },
        { sound: 'boss.hit', gain: 0.3, rate: 1.3 },
      ];
    case 'house':
      return [{ sound: 'impact.thump', gain: 0.7, rate: 0.9 }];
    case 'death':
      // Only bosses get a death blow (Playback): the long sinking boom.
      return b.boss ? [{ sound: 'boss.fall', gain: 1, rate: 1 }] : [];
    case 'freeze':
      return [{ sound: 'ice.grow', gain: 0.9 * g, rate: r }];
    default: {
      const never: never = b.kind;
      void never;
      return [];
    }
  }
}

type Player = (b: Readonly<Blow>) => void;

let player: Player | null = null;
const scratch: Blow = {
  kind: 'hit',
  dmg: 0,
  kill: false,
  boss: false,
  hero: false,
  chained: false,
};

/** Route blows to `fn`. Returns the unbind. */
export function bindBlows(fn: Player): () => void {
  player = fn;
  return () => {
    if (player === fn) player = null;
  };
}

/** A blow landed now (the hit-stop's first frame). Positional, so the board allocates nothing. */
export function blow(
  kind: BlowKind,
  dmg: number,
  kill: boolean,
  boss: boolean,
  hero: boolean,
  chained: boolean,
): void {
  if (!player) return;
  scratch.kind = kind;
  scratch.dmg = dmg;
  scratch.kill = kill;
  scratch.boss = boss;
  scratch.hero = hero;
  scratch.chained = chained;
  player(scratch);
}

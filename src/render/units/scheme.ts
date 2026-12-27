/**
 * unlocks21: the hero colour scheme, a palette swap through the units' per-instance tint (no new
 * art). The game sets it (main.ts, from the unlocks slot); the unit layer multiplies every hero's
 * tint by it each frame, so a change shows at once, on the board and the title diorama alike.
 * Null: the usual colours. `applied` counts hero instances drawn with a scheme (e2e reads it).
 */

/** Linear RGB multiply, about 1 per channel. */
export type HeroTint = readonly [number, number, number];

let current: HeroTint | null = null;
let applied = 0;

/** Set the scheme's tint (null for the usual colours). */
export function setHeroTint(t: HeroTint | null): void {
  current = t ? [t[0], t[1], t[2]] : null;
}

/** The tint in effect, or null. */
export function heroTint(): HeroTint | null {
  return current;
}

/** Note one hero instance drawn with the scheme. */
export function noteHeroTinted(): void {
  applied++;
}

/** Hero instances drawn with a scheme so far. */
export function heroTintedCount(): number {
  return applied;
}

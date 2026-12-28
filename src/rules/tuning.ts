/**
 * Player-facing rule numbers (polish22b, D-082): the tunables the copy states. Constants only, so
 * content can read them too (re-exported from types.ts, the one rules file content may import).
 * Change one here and the rules and every line that names it move together.
 */

/** Extra Bolt range with the Grounded upgrade (shown to players as "Long reach"). */
export const GROUNDED_REACH = 2;
/** Headwind with the hurl (kit11): Gust's slam deals this much more. */
export const HEADWIND_IMPACT = 1;
/** A frozen Drowned shatters on any hit (R-5): it takes this much more. */
export const SHATTER_BONUS = 2;
/** A unit standing on a spawn mark takes this when the Drowned try to rise there (R-9). */
export const SPAWN_BLOCK_DAMAGE = 1;
/** A Squall card's strike on each marked tile (heroes are grounded, R-7). */
export const SQUALL_DAMAGE = 2;
/** kit17 (R-0.4): what Wren's Bolt does to another hero it reaches, struck or by chain. */
export const BOLT_SHOCK = 1;
/** A bump (R-6.2): what a Drowned takes. Collisions are Osric's kill engine. */
export const BUMP_DROWNED = 2;
/** A bump (R-6.2): what a hero or a boss takes; a hero pushed into a rock only takes a knock. */
export const BUMP_HERO = 1;
/** Glacier with the lance (kit17): the unit behind Rime's target takes this (a Drowned) and freezes. */
export const GLACIER_BITE = 1;
/** unlocks21, Gale: Gust reaches this much further. */
export const GALE_REACH = 1;
/** unlocks21, Hoarfrost: Rime's lance hits the Drowned it freezes for this much more. */
export const HOARFROST_BITE = 1;
/** Splinter (R-4.5): what a shatter's shards deal to each Drowned next to it. */
export const SPLINTER_DAMAGE = 1;

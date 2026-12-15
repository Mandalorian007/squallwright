/**
 * The Stormwatch hub (D-006): the one network address the game may ever reach. It ships `null`,
 * so the game makes no network call at all; scripts/check-dist.mjs fails the build while it is
 * null and the bundle still names any address. Turning it on is a PM decision.
 */
export const STORMWATCH_HUB_URL: string | null = null;

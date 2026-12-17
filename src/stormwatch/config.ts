/**
 * The Stormwatch hub (D-006, D-028): the one network address the game may ever reach. It ships
 * `null`, so the game makes no network call at all, stores nothing for the hub and shows no
 * Discord control. scripts/check-dist.mjs fails the build while it is null and the bundle still
 * names any address, and prints "Stormwatch is ON/off". Turning it on is a PM decision after the
 * owner approves the hub's staging deploy (docs/workstreams/hub.md, Rollout); the tripwire test
 * (config.test.ts) pins the committed value, so the flip is one deliberate change.
 */
export const STORMWATCH_HUB_URL: string | null = null;

/** The game's id in the hub's manifests and every event type (`squallwright.*`). Permanent. */
export const STORMWATCH_GAME_ID = 'squallwright';

/**
 * The Stormwatch hub (D-006, D-028, D-029): the one network address the game may ever reach.
 * Switched on (D-029) to the staging hub, after the owner approved its staging deploy
 * (docs/workstreams/hub.md, Rollout): the game links Discord and reports run and battle facts.
 * Setting it back to `null` is the kill switch: no network call at all, nothing stored for the
 * hub and no Discord control. scripts/check-dist.mjs allows exactly this origin in the bundle
 * (and fails if it is missing), and prints "Stormwatch is ON/off". The tripwire test
 * (config.test.ts) pins the committed value, so any change is one deliberate edit.
 */
export const STORMWATCH_HUB_URL: string | null = 'https://opulent-cat-636.convex.site';

/** The game's id in the hub's manifests and every event type (`squallwright.*`). Permanent. */
export const STORMWATCH_GAME_ID = 'squallwright';

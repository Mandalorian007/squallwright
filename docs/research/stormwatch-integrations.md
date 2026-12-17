# How the sibling games plug into Stormwatch

Researched 2026-12-16, read-only, from four investigations: one for each sibling game and one for the hub. It builds on `stormwatch.md`. Paths: LR = `~/repos/last-rune`, GW = `~/repos/repos/graveward`, HW = `~/repos/hearth-wild`, SW = `~/repos/stormwatch`.

## Shared shape (all three)

- **One folder** holds the integration: `games/<game>/stormwatch/`.
  - It contains `config.ts` (a nullable `STORMWATCH_HUB_URL` plus `STORMWATCH_GAME_ID`), a seam interface (`client.ts`), a no-op client, a real client (the engine's `createStormwatch` + `createEvents`) and `index.ts`.
  - `index.ts` picks the client and falls back to no-op when it can't build one.
  - Only that folder may import the engine's network entries. The rules never import it.
- **The kill switch is one constant.** When it is null, no client is built, nothing is stored, nothing is sent and no Discord UI appears.
  - A unit tripwire pins the committed value.
  - `check-dist.mjs` prints "Stormwatch is ON/off". It also fails on any extra origin, on a missing hub origin while the switch is on, and on dev hooks found in the production bundle.
- **All three use the same hub URL today:** `https://opulent-cat-636.convex.site` (the Convex dev deployment serves as production). Origins are `https://mandalorian007.github.io`.
- **Each was built switched off first, then switched on in a separate decision.**

## Discord linking (the same UX everywhere, from LR D-055 onward)

- **"Link Discord" is on the title screen**, with a one-line pitch. Once linked it shows "Linked as X". Both Hearthwild (D-069) and Graveward added it to the title after players couldn't find it under Settings.
- **A confirm panel appears before leaving the page**: "You'll sign in with Discord, then come straight back here. Your progress is saved." The game saves, then redirects with a top-level `POST /v1/link/discord/start`.
- **On return**, the engine's `completeSignIn()` strips `#sw_session` / `#sw_error` early. `me()` then fetches the Discord name, which is cached locally. A 401 means the link has ended.
- **Unlink** sits behind a confirm. If the hub can't be reached, the link is kept and a toast says so.
- **Without an account** the game sends events under an anonymous device id (UUIDv7 plus a key). Linking later moves them to the Discord account, and duplicate once-only grants collapse.

## Rewards and how players see them

- **The hub owns all rewards.** The manifest's rules turn facts into XP (flat amounts capped by `perDay`), achievements (a title plus an `about` line, no art) and wardrobe cosmetics (procedural SVG written in the SW repo, never shipped by the game).
  - The pattern is two cosmetics per game: an epic one for the first clear and a legendary one paired with the hardest achievement.
- **Flagged events grant nothing.** `plausible` flags impossible events: unknown ids, wins that came too fast, inconsistent stats.
  - A content change in a game (a new class, rite, region or field) **must reach the hub first**, or its events are flagged and grant nothing (GW D-015).
- **In-game surfacing varies:**
  - Last Rune is the most complete. It toasts items and achievements, keeps XP silent, holds toasts during the ending, reads `pending()` to show a rate-limited "reward waiting, Link Discord" note, and shows reward lines on its end card.
  - Hearthwild shows a single "Earned on Stormwatch" toast.
  - Graveward shows nothing (`onGrants` is unused).
- **In Discord:**
  - `/sw-games` shows the status fields, rewards and "Still to earn".
  - The levels channel announces items (on the Adventurer art) and achievements, never XP.
  - "All games" lists live games only.

## Events by game

| Game | Events | Style |
|---|---|---|
| Last Rune (live) | `run_started`, `run_completed` (rich stats, first finish only) | run start/end |
| Graveward (staging) | `night_begun`, `night_ended` (with a `daily` flag) | run start/end, at most once each way per night |
| Hearthwild (staging) | `story_begun`, 4 milestone types, `ending_reached` | worked out by comparing the save with a "sent" record, so play while offline or switched off is caught up later |

## Testing patterns

- **e2e:** a context-level `route` stubs the hub origin for every spec, so tests never touch production. A production-preview test asserts that no request leaves the origin except to the hub.
- **Dev:** Last Rune uses an in-game fake client (`?sw=fake`, DEV only, with flags for linked, pending and failure states). Graveward and Hearthwild use a loopback-only `?sw_hub=` stand-in. Neither hook may appear in the production bundle.
- **Hub side:** `new-games.test.ts`-style pure tests (registered hidden, lint clean, accept/flag, rule thresholds). The convex end-to-end test was skipped for the staging pair. Smoke: `npm run hub:smoke -- <url> --game <id>`.

## Lessons to keep

1. **Filter hub errors out of the crash card.** On iPad Brave, WebKit's stackless `TypeError: Load failed` showed the crash card on every load. Last Rune fixed it with `fatal.ts`, and engine 2.2.1 has an allowlist. Hearthwild has no filter, which is a gap.
2. **Hand-mirrored schemas drift.** Last Rune's journal count was once 17 instead of 16. Graveward's docs list stale class enums. Keep one pure payload builder clamped to the manifest bounds, and test it.
3. **The `game_id` and status field ids are permanent** once the hub has seen them.
4. **Docs go stale when the switch flips.** Update every "ships null" comment in the same change.
5. **Pushing SW `master` redeploys the bot, and CI deploys Convex.** Hub work stays on a branch until the owner approves.

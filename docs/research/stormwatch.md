# Stormwatch: research for Squallwright's "daily storm"

Researched 2026-12-15, read-only. **VERIFIED** means seen in the named file. **INFERRED** means my reading of the evidence, not stated anywhere.

## TL;DR

- Stormwatch is **not a daily-seed service**. It is Thunderclap's Discord bot plus a game-events **rewards hub** (a Convex deployment with HTTP actions). It has **no daily, seed or "storm of the day" endpoint**, and no public game leaderboard API. VERIFIED: `stormwatch/README.md`, route list in `stormwatch/convex/http.ts` (only `/v1/events`, `/v1/link/*`, `/v1/unlink`, `/v1/me`, `/v1/players/{id}/pending`, `/v1/server/*`).
- "Every wright on the server faces the same storm that day" (design.md, Daily Squall) has to be **made locally**: hash the date into a seed in the game. Graveward already does exactly this with no network (`graveward/games/graveward/rules/daily.ts`). Stormwatch's part is to **receive** "a daily squall was played/won" events and turn them into Discord rewards and status.
- It works from a static GitHub Pages site. That is the design target: client-trust games post straight from the browser, with CORS allowed per-game origin from a manifest kept in the Stormwatch repo.

## What Stormwatch is

- **A Discord bot** (leveling, Adventurer cards, wardrobe, `/sw-games`) and **a hub for game events**, both in one repo. The hub is the Convex deployment's HTTP actions at `https://<deployment>.convex.site`, and there is no separate hub service. VERIFIED: `stormwatch/README.md`, `stormwatch/docs/game-events.md` ("v1 decisions").
- **The client library is in the engine**, not a package of its own: `@thunderclap-engine/engine/stormwatch` (transport plus Discord sign-in) on top of `@thunderclap-engine/engine/events` (identity, outbox, retry). This needs engine 2.2.0 or later, and the engine is at 2.2.1. The old `@thunderclap-engine/stormwatch` package is retired. VERIFIED: `stormwatch/docs/game-events.md` line 11, `thunderclap-engine/docs/guide/game-events.md`, `thunderclap-engine/package.json`.
- There is a Next.js member site in `stormwatch/web/`, with Discord sign-in and leaderboards. It runs on the maintainer's Mac over Tailscale, and the `stormwatch.dev` domain is not pointed anywhere yet. VERIFIED: `stormwatch/docs/web.md`.

## How a game integrates (client trust, the right mode for Squallwright)

VERIFIED from `stormwatch/docs/onboarding-a-game.md` and `stormwatch/docs/game-events.md`:

1. **Manifest in the Stormwatch repo.** Add `src/features/games/squallwright.ts` and one line in `REGISTRY` (`src/features/games/rules.ts`). The manifest holds `game_id`, `origins` (the Pages origin), `url`, strict payload schemas per event type and version, `kinds`, `status` fields, `rules` (grants), `plausible` and `look`. Start it at `stage: "staging"`. The Stormwatch team owns this step, and deploying it touches live data, so it needs the user's OK.
2. **Game side.** Use `createStormwatch({ hubUrl, gameId })` and `createEvents({ identity: sw.identity, transport: sw.transport })`, then `events.emit('squallwright.<event>', payload)`. Put the hub URL in one constant, where `null` means no client is built, nothing is stored and no request is made. That constant is the kill switch.
3. **Auth.**
   - Anonymous device identity: a UUIDv7 `player_id` plus a random `player_key`. The key goes in the `X-Player-Key` header and the hub trusts it on first use. This identity lives in `localStorage` (`thunderclap:player`).
   - Discord linking is optional and done by redirect (`POST /v1/link/discord/start` as a top-level form). That gives a 30-day session token used only by `/v1/me`.
   - No API key ships in the game, and the hub URL is public.
4. **CORS.** The allowed origins come from the manifest's `origins`. `http://localhost:*` is allowed only when the deployment sets `HUB_ALLOW_LOCALHOST=1`. Graveward avoids this in dev with a loopback stand-in hub (`?sw_hub=`), and its e2e tests route every hub request to a fake. VERIFIED: `graveward/docs/stormwatch.md`.
5. **Offline.** The outbox persists events, sends them on load, on `online` or on `pageshow`, and retries with backoff (2 s to 5 min). The player "never needs to be online, and never sees a send fail". Events up to 90 days old are accepted. Acceptance criterion 6 is "With the hub unreachable, the game plays normally and loses nothing." VERIFIED: engine guide "Offline and failures", `game-events.md` "Acceptance".
6. **Limits.** A payload is at most 4 KiB and a batch at most 500 events. A client can send 60 requests a minute per player. Facts, not rewards: send `{ won, turns, houses_saved }`, never `{ xp }`. VERIFIED.

## What a "daily" payload looks like

Stormwatch defines no daily payload of its own. The only precedent is **Graveward**, which adds an optional boolean to its normal run events:

- `graveward.night_begun` and `graveward.night_ended` carry `daily: true` on the daily night only, and leave it out otherwise. VERIFIED: `stormwatch/src/features/games/graveward.ts` (lines 85 and 95, `daily: { type: "boolean", optional: true }`), `graveward/docs/DECISIONS.md` D-012 and D-013.

A Squallwright equivalent (INFERRED, to be agreed with the Stormwatch team; payloads are strict, so the hub rejects any key it doesn't know):

```ts
'squallwright.battle_ended': {
  won: boolean; turns: number; duration_ms: number; houses_lost: number;
  daily?: boolean;          // true only on the Daily Squall
  daily_date?: string;      // 'YYYY-MM-DD' (UTC), so the hub can tell yesterday's squall sent late from today's
}
```

## Deterministic daily seeds: how Graveward does it

VERIFIED: `graveward/games/graveward/rules/daily.ts`, `game/today.ts`, `rules/rng.ts`.

- The key is the **local** calendar date, `YYYY-MM-DD`, read in `game/today.ts`. The rules never read the clock.
- The seed is `hashSeed('graveward-daily:' + key) % 0x7fffffff || 1`, where `hashSeed` is FNV-1a and the RNG is mulberry32. Separate draws use `fork(label)` streams (`fork('daily').fork('skill')`, `fork('rule')`), so adding a draw in one system never shifts another.
- The daily also picks a modifier from a content table (`content/daily.ts`, `DAILY_RULES`), and the best result per date is kept locally with a streak.
- The engine has its own seeded RNG (`thunderclap-engine/src/core/random.ts`: `createRandom(seed: number | string)`, `seedKey`) and hash helpers (`src/core/hash.ts`). VERIFIED that they exist. Graveward copies its own instead (INFERRED, not checked why).

Caveat for Squallwright: Graveward uses **local** midnight, so players in different time zones don't face the same night at the same moment. design.md says "every wright on the server faces the same storm that day", which argues for **UTC** (see the recommendation below).

## Leaderboards and scores

- No score-submission or game leaderboard API exists. `/sw-leaderboard` and the web leaderboards rank **Discord XP and Cosmetics**, not game scores. VERIFIED: `stormwatch/README.md`, `game-events.md` ("Game XP does not feed leveling").
- The closest thing is manifest **status fields** of type `max`, `min`, `counter`, `progress` or `last_seen`. They are kept per player per game and shown in `/sw-games` and `/v1/me`, for example "Best Daily Squall: 9 houses". They are per player, not a ranked board. VERIFIED: `game-events.md` "Status".
- Rules can grant XP (capped per UTC day with `perDay`), items and achievements, for example a "Daily Squall streak" achievement. VERIFIED.
- Clients are trusted by design, and rewards are cosmetic only. Any daily leaderboard would be forgeable without replay verification on a server. INFERRED from `docs/security/game-events-review.md` I-1.

## Works from static GitHub Pages?

Yes. This is the v1 design: "Games are static sites ... Clients post straight to the hub." VERIFIED: `game-events.md` v1 decisions. Last Rune, Graveward and Hearthwild are Pages-style static builds that use it. Last Rune and Graveward are verified in their repos. Hearthwild has the client wired, and its manifest is registered hidden (`stormwatch` commit `9605445`).

## Maturity

- **Code:** active. The last commit was 2026-12-15, with 71 commits since 2026-12-01 and the first on 2026-11-25. It has CI (`npm run check`), a security review doc, signing test vectors and smoke and preflight scripts. VERIFIED: `git log`, `stormwatch/docs/security/`.
- **Deployment:** live, but on the Convex **development** deployment (`opulent-cat-636`). The bot runs in Docker on the maintainer's Mac mini through homelab-ci, not on Fly as the docs intend. The hub domain is deferred. VERIFIED: `stormwatch/docs/deploy.md` "Where it runs today" (checked 2026-12-15), commit `b8a6d03`.
- **Hub URL in use:** `https://opulent-cat-636.convex.site`. It is public and ships in Graveward's bundle (`graveward/games/graveward/stormwatch/config.ts`). INFERRED: it may change if the hub moves to a production deployment or to `hub.stormwatch.dev`, so keep it in one constant.
- **Games registered:** `lastrune` (client, live), `forgewilds` (server), `graveward` and `hearthwild` (hidden, staging). There is **no `squallwright` manifest yet**. VERIFIED: `stormwatch/src/features/games/`, and a grep for "squallwright" there finds nothing.

## Recommendation for Squallwright

1. **Daily Squall works with no network at all.** Compute it from the UTC date:
   ```ts
   const key = new Date().toISOString().slice(0, 10);            // 'YYYY-MM-DD', UTC
   const seed = seedKey(`squallwright-daily:v1:${key}`);         // engine core/random, or FNV-1a like Graveward
   const rng = createRandom(seed);
   // fork per system: map, spawns, Almanac deck order, modifier
   ```
   - Read the clock only in the shell. The rules engine receives `{ date, seed }`, which keeps it deterministic and replayable.
   - Put a version tag (`v1`) in the seed string, so a later change to content or generation can change the seed deliberately without breaking old replays. Also store the content/version hash with any saved daily result.
   - Use UTC so the whole Discord server shares one storm at one time. Show the turnover time ("new squall in 6 h") in the player's own time zone. This is a deliberate difference from Graveward's local midnight. If cross-game consistency matters more, follow Graveward instead.
   - Keep the best result and streak per date in local storage, as Graveward does.
2. **Stormwatch is an optional reporter on top.**
   - Copy Graveward's layout: a `stormwatch/` folder in the game, a single `STORMWATCH_HUB_URL: string | null` constant that ships `null` at first, a boundary check that allows network calls only in that folder, and an e2e test proving that no request leaves the origin while the URL is off.
   - When it's on, emit `squallwright.battle_ended` and `squallwright.run_ended`, with `daily: true` and `daily_date` on squall runs.
   - Never wait for the hub before starting a daily, and never fetch the seed from it. The hub has no such endpoint, and fetching would break offline play.
3. **Don't build a live daily leaderboard on Stormwatch v1.** It has none. Use status fields ("best Daily Squall") and achievements, and ask the Stormwatch team whether a per-date board is wanted. That would be new hub work.
4. **Onboarding is a cross-repo task.** Write the manifest PR against Stormwatch with the onboarding checklist (`stormwatch/docs/onboarding-a-game.md`), add the Pages origin to `origins`, and get the user's OK for the staging deploy and for going live.

## Open questions

- UTC or local midnight for the Daily Squall? Graveward chose local. Should Thunderclap games agree on one?
- Should the hub validate `daily_date` (for example, reject a daily dated in the future, or more than N days old) and grant streak achievements? That needs new rule logic in the Stormwatch manifest.
- Is a per-date ranked board wanted in Discord? If so, it is new hub work, and it is forgeable under client trust.
- Will the hub move off the dev deployment and onto `hub.stormwatch.dev` before Squallwright ships? If it does, the hub URL constant changes.
- Use the engine's `createRandom` and `seedKey`, or copy Graveward's FNV-1a and mulberry32? This matters only if seeds must match across games. They don't need to.

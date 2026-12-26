# Stormwatch hub: Discord link, events and rewards (hub1)

> **Live contract.** This is the Stormwatch contract the game still follows (moved here from `docs/workstreams/` by docs19, 2026-12-26). How to add an achievement: [cookbook.md](cookbook.md#achievement).

PM spec, 2026-12-16. Research: `docs/research/stormwatch.md` and `docs/research/stormwatch-integrations.md`. Decision: D-028.

**Goal.** Make Squallwright report to Stormwatch the way The Last Rune, Graveward and Hearthwild do:
- the player can link Discord from the game;
- facts go to the hub, and the hub turns them into XP, achievements and cosmetics in Discord;
- earned rewards are announced quietly in the game.

The game must play exactly as it does now when offline, signed out, or with the hub switched off.

## Rollout (D-028)

**Status (D-029, 2026-12-16): switched on, staging.** The manifest is merged and deployed on the Stormwatch side (`stage: "staging"`), and `STORMWATCH_HUB_URL` is `https://opulent-cat-636.convex.site`. Steps 1 to 3 are done; step 4 is open.

1. **The game side ships switched off.** `STORMWATCH_HUB_URL = null` and nothing changes for players. Everything is built and tested against a fake hub.
2. **The hub side is prepared on a local branch** in `~/repos/stormwatch`, at `stage: "staging"`. It is **never pushed**: a push to `master` redeploys the bot and Convex. Deploying it needs the owner's explicit OK.
3. **After the owner approves the staging deploy**, flip `STORMWATCH_HUB_URL` to `https://opulent-cat-636.convex.site`. This is one PR, with the tripwire test updated and the dist check reporting "Stormwatch is ON".
4. **Going live** (`stage: "live"`) is a later decision for the owner.

## Event contract v1 (facts only, strict, snake_case)

Hub types allow only `boolean`, `int{min,max}`, `string{max}` and `names{max}`. Optional keys are **left out**, never sent as `undefined`. Ids (region, boss) are plain strings that the hub checks in `plausible`, not in the schema, so a new id is flagged rather than bounced.

| type | kind | fires | payload |
|---|---|---|---|
| `squallwright.run_begun` | run_start | a new run is started (not resumed) | `{}` |
| `squallwright.battle_ended` | milestone | any battle ends, won or lost, run **or** Daily Squall. Never in dev, sandbox, tutorial or practice. | `won` bool · `turns` int 0..99 · `houses_lost` int 0..99 · `glass_left` int 0..99 · `kills` int 0..999 · `wrights_down` int 0..3 · `play_seconds` int 0..86400 · `region?` string≤32 · `boss?` string≤32 (only on a boss battle) · `daily?` true · `daily_date?` string≤10 'YYYY-MM-DD' (UTC, only with daily) |
| `squallwright.run_ended` | run_end | a run ends, won (the Engine broken) or lost (glass empty, or abandoned after at least one battle) | `won` bool · `regions_cleared` int 0..4 · `battles_won` int 0..99 · `glass_left` int 0..99 · `duration_ms` int 0..604800000 · `play_seconds` int 0..604800 · `cores?` int 0..99 |

- Each battle and each run sends **at most once each way**, guarded by a local id (the engine owns event ids).
- The existing `src/game/daily/stormwatch.ts` `dailyPayload` folds into this contract. It keeps `houses_lost`, `glass_left`, `daily` and `daily_date`, and adds `kills`, `wrights_down` and `play_seconds`.
- Payload numbers are clamped to the bounds above in one pure, unit-tested builder.

## Rewards (hub manifest; the names are final)

Status fields:
- Runs (counter, run_begun)
- Engines broken (counter, run_ended won)
- Battles won (counter, battle_ended won)
- Furthest run (progress `regions_cleared` out of 4)
- Daily Squalls weathered (counter, daily && won)
- Last played (last_seen)

XP:
- `battle_xp`: 5 XP per battle with `play_seconds` ≥ 45, `perDay` 20.
- `run_xp`: 25 XP per run_ended with `battles_won` ≥ 3, `perDay` 2.

Achievements (all `once`, each with an `about` line):

| rule | title | when |
|---|---|---|
| first_win | Weather Written | first battle won |
| reedwater | Reedwater Held | battle won, boss = the Reedwater boss |
| gale_cliffs | The Cliffs Stand | battle won, boss = the Gale Cliffs boss |
| rime_fens | Lanterns Relit | battle won, boss = the Rime Fens boss |
| every_lamp | Every Lamp Lit | boss battle won with `houses_lost` 0 |
| daily | Weathered the Squall | daily && won |
| engine | The Engine Broken | run_ended won |

Cosmetics (art is procedural SVG authored in the stormwatch repo, in a hidden set "Squallwright"):
- `back.squallwright.oilskin`, **Wright's Oilskin** (epic): granted on the **first region boss felled**. It is reachable in a phone-length session or two.
- `off.squallwright.almanac`, **The Last Almanac** (legendary): paired with The Engine Broken.

`plausible` flags these, which then grant nothing:
- an unknown region or boss id;
- `boss` without `region`;
- a won battle with `turns` 0;
- `daily` without `daily_date`, or a `daily_date` that isn't `YYYY-MM-DD`;
- run_ended won with `regions_cleared` < 4;
- run_ended won with `play_seconds` < 600.

Look: color `0x5b7a99` (storm slate), emoji ⛈️, blurb "Three wrights aim the storm to hold a drowning valley. Short tactical battles."

## Game-side UX (copy the siblings; intuitiveness first)

- **Title:** the last entry is "Link Discord", with the subline "Your battles count in the Thunderclap Discord". Once linked it reads "✓ Linked as <name>", and tapping it opens a small Discord panel with the name, a one-line explanation and an Unlink button. The game has no Settings screen, so this panel replaces one.
- **Confirm before leaving the page:** "Link Discord?" with "You'll sign in with Discord, then come straight back here. Your progress is saved." and the buttons [Go to Discord] [Not now]. Escape cancels. **Flush the save, then redirect.**
- **Run-end card** (won or lost): if signed out, "Rewards go to your Stormwatch wardrobe." plus Link. If linked, "Linked as X." or "X added to Stormwatch".
- **Toasts:**
  - Items: "<X> added to your Stormwatch wardrobe."
  - Achievements: "Achievement: <X>."
  - More than two grants collapse into one line.
  - XP is silent.
  - No toast during a battle's win or lose moment or the run's ending; queue it for the next calm screen.
- **Rewards waiting while signed out** (from `pending()`): one calm "You have a Stormwatch reward waiting. [Link Discord]" note, at most once per new grant set or every 3 days. Never right after a cancelled sign-in.
- **On return:** strip `#sw_session`/`#sw_error` early in boot. Merge "Discord linked as X." and any claimed rewards into one toast. Map error codes to plain lines. A stale (401) link reports "Discord is no longer linked here" once.
- **Mobile:** touch targets ≥ 44 px. Nothing may overlap the board or the HUD. Check the layout at 390×844, 844×390, 667×375 and 1280×720.
- With the switch off (null), **no** Discord text or control appears anywhere.

## Engineering requirements

Everything network-related lives in `src/stormwatch/`.

**Client modules:**
- `config.ts` (the switch, plus `STORMWATCH_GAME_ID = 'squallwright'`).
- `client.ts`, the seam: `StormwatchClient { enabled; emit(type,payload); boot(): Promise<BootResult>; signIn(); unlink(); name(): string|null; pending(): Promise<Grant[]>; onGrants(fn) }`.
- `noop.ts`.
- `real.ts`, using the engine's `createStormwatch` and `createEvents`.
- `fake.ts`. It is enabled with `?sw=fake` only under `import.meta.env.DEV`, and takes the flags `sw_linked`, `sw_pending`, `sw_name` and `sw_fail=<code>`.
- `index.ts`, which picks the client and falls back to noop if anything throws.

**Error handling:**
- Every call is wrapped in try/catch. The hub never throws into the game, and outbox `onError` is silent.
- Add a **crash-card filter** like Last Rune's `fatal.ts`, so `StormwatchError`, `EventsTransportError`, `stormwatch:`/`events:` errors and WebKit's stackless `TypeError: Load failed` from the hub never show the crash card.

**Payload and reporting:**
- `payload.ts`: pure builders.
- `reporter.ts`: once-each-way guards per battle and run. It persists under a `thunderclap:squallwright:sw-*` key.
- Rules (`src/rules/`) never import `stormwatch/`.

**Checks:**
- `check-boundaries.mjs` already confines the network. Keep it green.
- `check-dist.mjs`:
  - the config is null or a single https literal;
  - while on, only the hub origin may appear and the hub origin must be present;
  - `sw=fake` / `sw_hub` must never appear in the production bundle;
  - print "Stormwatch is ON/off".

**Tests:**
- Unit tests for payload, reporter, real (injected fetch/storage/clock), fake, the crash filter and the UI (happy-dom).
- A tripwire test pins the committed URL value.
- e2e:
  - a context-level route stubbing the hub origin for **every** spec;
  - link and unlink on title at the four viewports;
  - the run-end line;
  - toasts;
  - the waiting note;
  - a production-preview check that no off-origin request leaves while the switch is null.

**Hub manifest:** follows `~/repos/stormwatch/docs/onboarding-a-game.md`:
- `src/features/games/squallwright.ts` plus one line in `REGISTRY`;
- art in `src/art/avatar/items/games.ts` and a hidden set in `catalog/sets.ts`;
- the purity allowlist in `rules.test.ts`;
- tests in the style of `new-games.test.ts`: registered hidden, lint clean, a real event accepted, forged events flagged, each rule threshold through `earnedBy`;
- `npm run check` green.

## Log — hub1

**Landed (branch `ws/hub1`).** The game side of Stormwatch, no UI:
- `src/stormwatch/config.ts`: `STORMWATCH_HUB_URL = null` (unchanged), `STORMWATCH_GAME_ID = 'squallwright'`; `config.test.ts` is the tripwire pinning both.
- `noop.ts` (frozen no-op client), `real.ts` (engine `createStormwatch` + `createEvents`), `fake.ts` (dev `?sw=fake`), `payload.ts` (pure clamped builders), `reporter.ts` (once-each-way, persisted at `thunderclap:squallwright:sw-report`), `fatal.ts` (crash-card filter), `index.ts` (install/seam). Unit tests for each.
- `src/game/daily/stormwatch.ts` now builds its payload with `battleEndedPayload` (adds `kills`, `wrights_down`, `play_seconds`); `reportDaily` keeps its signature and stays inert. In the game the daily is reported by the reporter, not `reportDaily`.
- Wiring: `main.ts` awaits `installStormwatch()` before `createGame`, passes `crash: { isFatal }`, builds the reporter (null while off), calls `runBegun` in `newRun` (with the replaced save, so an abandoned run after ≥1 battle won goes out as `run_ended` lost), and handles a new optional `BattleOptions.onEnded(state, { playSeconds, tutorial, daily })` from `scenes/battle.ts` (called once in `battleOver` and in `dailyOver`; `playSeconds` counts unpaused time on the page).
- Nothing is reported from dev scenes, situations, the sandbox map or the tutorial's battle. Bots report only to the fake hub (so e2e can see the contract). Rules never import stormwatch (check-boundaries green).
- `scripts/check-dist.mjs`: also forbids the fake's markers (`sw_linked|sw_pending|sw_name|sw_fail|sw_ended|sw_unlink_fail`, `sw-fake`, `Stormchaser`). It masks exactly two `URLSearchParams` uses inside the engine's own hub client: the sign-in query `{game_id:…}` and the `#sw_session` hash read. Any other use still fails.
- e2e: `tests/e2e/fixtures.ts` has an auto `hub` fixture that answers the hub origin (`HUB_ORIGIN`, the staging URL while null) for every spec and lists what reached it. `/v1/events` is accepted, `/v1/me` returns 401, pending returns `[]`, `/v1/unlink` returns ok, and CORS is handled. `tests/e2e/stormwatch.spec.ts` checks two things. First, the preview build makes zero hub requests and zero foreign requests from title to battle. Second, the dev fake emits exactly `run_begun {}` then one daily `battle_ended` with the contract's keys.

**Seam for the UI lane (hubui).** Import from `src/stormwatch` (index.ts) only:
```ts
installStormwatch(): Promise<StormwatchClient>   // main.ts only; awaited before createGame
getStormwatch(): StormwatchClient                // the installed client (noop until then)
usingFakeHub(): boolean
createGameReporter(content, client?): Reporter | null
isFatal(reason, info: CrashCheck): boolean; isStormwatchFailure(reason): boolean
battleKey(run, battle): string; dailyKey(date, attempt): string; abandoned(run): boolean
// types: StormwatchClient, BootResult, Grant, Reporter
```
The UI reads `getStormwatch()`. It hides every Discord control while `!enabled`, awaits `boot()` (memoized), and subscribes with `onGrants`. `onGrants` also passes `xp` grants, so the UI must keep them silent. The fake records into `window.__swFake.events()` / `.state()` (dev only) and supports the flags `sw_linked`, `sw_pending`, `sw_name`, `sw_fail`, `sw_ended` and `sw_unlink_fail`. Its sign-in round trip uses `#sw_session=fake-session` or `#sw_error=<code>`.

**Region and boss ids (the manifest validates them exactly).** These are pinned by `payload.test.ts` against `regions.json` and the boss unit on each `bossMap`. They are also exported as `REGION_BOSSES`.

| region | bossMap | boss sent | battle kind |
|---|---|---|---|
| reedwater | mill-dam | dredger | boss |
| gale-cliffs | blowhole | anchor | boss |
| rime-fens | still-pool | singer (×3 on the map) | boss |
| drowned-bay | the-eye | maelstrom (the Engine phase is still sent as maelstrom) | final |

A `boss` is sent only on a boss or final battle, and only together with `region`. `daily`/`daily_date` are sent only for a real `YYYY-MM-DD` daily date. Daily maps send their region and never a boss.

**Verified:** `pnpm check` (90 files / 896 tests); `pnpm build` passes check-dist with "Stormwatch is off". The stormwatch e2e spec passes (2/2). Smoke, offline and runwire pass with the new hub fixture (23/23). The real client was tested against an injected fetch, storage and page for these cases: sign-in success with claimed grants, a sign-in error, a 401 that ends the link, a live earlier link, unlink failure then success, pending on success and failure, and the events flush with `onGrants`.

**Assumed (not verified against the live hub):** the reply shapes, taken from the engine's types (`/v1/events` `{results, grants}`, `/v1/me` `{account:{name}, wardrobe}`); claimed grants are matched by `grant_id` in `me().wardrobe`; the grant ids and titles in `fake.ts` mirror the manifest as written in this file.

**Open issues:**
- With the URL null, the engine's hub client code still ships in the `engine` chunk. Rolldown's `engine` advanced-chunk group keeps its exports even though `real.ts` is tree-shaken. It is dead code that is never called: the preview e2e shows zero requests. A gated `import('./real')` did not help, because it still emitted a chunk. The fix would be a Vite `define` switch in `vite.config.ts`, which this lane does not own.
- A daily is keyed by its attempt number (`daily|date|attempt`), so each replay of the squall is its own `battle_ended`. The hub's daily achievement is once-only anyway.
- A run's `play_seconds` is the sum of the reported battles' unpaused seconds. Map and reward screens are not counted, so a won run needs about 10 minutes of battle time to pass the hub's 600 s floor.

**Requests:** none blocking. Optional: a `define`-based off switch in vite.config.ts so the null build drops the engine hub client.

## Log — hubui1

**Landed (ws/hubui1).** The game-side Discord UX over the fixed `StormwatchClient` seam. It does not use hub1's noop, real or fake files.
- `src/stormwatch/copy.ts`: every string (`SW_COPY`), plus `rewardsLine`.
- `src/stormwatch/ui.ts`:
  - `createDiscordUi(client, deps)` returns `DiscordUi {enabled, boot, link, openPanel, titleEntry, endCard(key), setCalm, dispose}`.
  - `installDiscordUi(client | null, {ui, flush?, storage?, now?})` builds the UI, provides it and boots it. With null or disabled it does nothing, so no Discord UI shows.
  - `discordUi()` and `watchDiscordUi(fn)` are what scenes read.
- `src/stormwatch/ui.testing.ts`: `fakeClient()`, for tests only (unit tests and e2e).
- Mounts:
  - `title.ts`: a fourth row under the actions. Enter no longer starts a run while a panel is open.
  - `run/flow.ts`: the end-card line, and the calm/battle toast gating.
- Behaviour:
  - Link asks to confirm first, then flushes the save, then calls `signIn`.
  - Toasts wait out battles and the run's end, then show below the strip.
  - More than 2 grants collapse into one line. XP is silent.
  - The waiting note shows once per new grant set, or again after 3 days. It never shows after a cancelled sign-in or an error.
  - Unlink asks to confirm first.

**Request (integrator): plug in, in `main.ts`, after `createGame`** (main.ts is not mine):
`installDiscordUi(installStormwatch(...), { ui: ctx.ui, flush: () => runSave?.flush() })`.
It boots itself. It needs nothing else.

**Gate.**
- `vitest src/stormwatch/`: 29 tests pass.
- `tests/e2e/discord.spec.ts`: 25 tests pass, at 390x844, 844x390, 667x375 and 1280x720, plus the off state. They cover tap targets ≥44px, no overlaps, in view and no overflow.
- `pnpm check` and `pnpm build` are green. check-dist reports Stormwatch off.
- Screenshots: `docs/design/screens/local/hubui1/<viewport>/`. I read them cold.

**Verified vs assumed.**
- The real client is untested with this UI. I used `fakeClient` only.
- The 1280 toast placement is verified. Other desktop sizes are assumed.

**Open.**
- The run end card keys queued grants by `String(run.seed)`. Change this if hub1 keys runs differently.
- In short landscape, when the Discord row shows, the title tightens its action gap and Continue's padding so a saved run's title stays on one screen.

## Log — integrator (hub1 + hubui1)

- Merged ws/hub1, then ws/hubui1 (only this file conflicted; both logs kept).
- Seam: `main.ts` passes the client `installStormwatch()` already built to `installDiscordUi(client, { ui: ctx.ui, flush: () => runSave?.flush() })` after the run save opens (nothing installs twice). `installStormwatch()` returns the client synchronously; the `await` before `createGame` is harmless.
- Identity: the reporter keys runs by `run.seed` (`run-begun|seed`, `run-end|seed`, open runs by seed), and the end card now asks `endCard(run.seed)`. These are the same id (`seed` is a string). Grants are not tagged with a run: the card takes whatever was queued when it opens plus anything arriving while it is up, and `shown()` drops `xp` before anything is said.
- `__SW_ON__` (vite.config.ts `define`, from `STORMWATCH_HUB_URL !== null`; declared in globals.d.ts) gates the real client in `index.ts`. With the URL null the engine's hub client and outbox leave the bundle (engine chunk 617 → 599 kB). check-dist masks the engine's two `URLSearchParams` uses only while the hub is on, and fails an off build that still holds `sw_session` or `/v1/events`.
- Fix found in browser verification: `battle.ts` set `taught` (no report) whenever the tutorial was unfinished, so after "Replay the tutorial" a saved run's later battles were never reported. `taught` is now true only on the battle the tutorial teaches (`tutorialMap`).
- Verified on the dev server (`?sw=fake`) at 390x844 and 844x390: Link Discord with the waiting note, confirm, round trip to "Linked as" with the merged linked toast, panel, unlink confirm. Four staged boss battles played in the battle scene by the bot emitted `battle_ended` with `region`/`boss` reedwater/dredger, gale-cliffs/anchor, rime-fens/singer, drowned-bay/maelstrom, then `run_ended` won. Toasts only on the reward screen after the win, never in battle. The end card read "The Last Almanac and 1 achievement added to Stormwatch.", and the run's 25 XP was silent. Screens: `docs/design/screens/local/integrate-hub/`.

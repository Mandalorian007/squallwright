# Decisions

PM-only and append-only. Lanes propose decisions in their logs; the PM records them here. To reverse a decision, add a new one that supersedes it.

## D-001 · Engine and delivery (2026-12-15)
Squallwright is built on `@thunderclap-engine/engine` from npm (`^2.2.1`), never a local link. It ships as a static Vite build to GitHub Pages through GitHub Actions (`pages.yml`), repo `Mandalorian007/squallwright`, with `base: './'`.

## D-002 · WebGPU only (2026-12-15)
The engine has no fallback, so the game needs Chrome or Edge 113+ or Safari 26+. On anything else, show the engine's unsupported screen, styled in the game's palette and naming the browsers that work.

## D-003 · Scaffold from Graveward (2026-12-15)
Use Graveward's toolchain and process: pnpm 10, Node 22, TS strict, Vite, Vitest, Playwright, Biome, the check scripts (boundaries, public, dist), the e2e lock, hashed e2e ports, `pnpm gate` and the Biome PostToolUse hook. The layout is a flat `src/` (`rules/`, `content/`, `game/`, `scenes/`, `render/`, `fx/`, `ui/`, `audio/`, `stormwatch/`), with `@game/*` mapped to `src/*`.

## D-004 · The rules are pure and deterministic (2026-12-15)
`src/rules/` has no imports beyond itself and `src/content/` data types. The only randomness is `src/rules/rng.ts`, which wraps nothing from the engine so it runs in Node; it must match the engine's `createRandom` semantics only if a lane proves that's needed. `applyAction(state, action)` returns the new state plus an ordered event list, and the renderer animates events and never re-derives rules. The nine situations in `docs/situations.md` are the first scenario tests. Where the written rules and a situation's intended outcome disagree, the lane flags it and the PM rules on it here.

## D-005 · Render approach is provisional: 3D orthographic diorama (2026-12-15)
The design calls for a diorama of thick slate blocks lit only by lamps, charge and signal light. That fits real 3D (extruded blocks, point lights, bloom) under a fixed orthographic isometric camera better than flat painted sprites, and it lets us use the engine's Weather and Lightning, which need a depth camera. The render spike (wave 0) must confirm or overturn this with screenshots and measured frame times (desktop and a 667×375 phone viewport) before wave 1 builds on it.

## D-006 · Daily storm is local (2026-12-15)
Stormwatch has no daily or seed service. The Daily Squall seed is derived in the game from the UTC date (`squallwright-daily:v1:YYYY-MM-DD`), with no network. Stormwatch is an optional event reporter behind `src/stormwatch/config.ts`, which ships `null`. Onboarding to the hub (a manifest in the stormwatch repo) is deferred and needs the user's approval.

## D-007 · No integration branch; fresh worktrees per round (2026-12-15)
Lanes branch from current `main` into a fresh worktree each round (`ws/<lane>` or `ws/w<N>-<lane>`), and merge `main` into their branch before hand-back. The PM merges each lane into `main` with `--no-ff` as "Merge ws/<lane>: <player-facing change>", only after the gate passes on the merged result. Pages deploys from `main`.

## D-008 · e2e ports and lock (2026-12-15)
Squallwright's e2e ports are hashed per worktree into 5600–5999, and dev ports are assigned in each brief (5400–5599), so neither collides with the sibling games. The e2e lock is machine-wide and shared with the other Thunderclap games where their lock path allows, since they all compete for one GPU.

## D-009 · Shell look and shared lock (2026-12-15)
The title and shell use tonemap `none`, because ACES crushed the deep sea to near black. Post settings for the battle belong to the board lane and are settled by the render spike. The e2e lock reuses Graveward's `graveward-e2e.lock`. Renaming it to a neutral `thunderclap-e2e.lock` across all the games is deferred: it would mean editing the sibling repos, which are read-only to this project.

## D-010 · Render approach settled: 3D orthographic diorama (2026-12-15, supersedes D-005's provisional status)
The render spike (`docs/research/render-spike.md`) confirmed D-005. 3D gives real block sides, lower water, lamp falloff, shadows and the engine's `Weather` and `Lightning`. On an M4 it costs about 1.2–2.1 ms of GPU time per frame, at both 1280×720 and 667×375. Follow-ups for wave 1:
- The tile-to-tile charge arc is built by the game, because the engine's `Lightning` only strikes from the sky.
- A tap snaps to the nearest legal tile when a tile centre is hidden.
- Hold-to-see-through fades houses, units and hills.
- The Drowned's eye glow counts as Signal light, and nothing else may glow.
- The spike's look is too bright and minty. Wave 1 must push it toward the design: dark wet slate, desaturated moss and a black sea, so the lamps and lightning carry the scene.
- Measuring on a real phone remains an open risk until M1.

## D-011 · Rules spec and contracts accepted (2026-12-15)
`docs/rules.md` (R-1 to R-15), `docs/architecture.md` (C1–C10) and `src/rules/types.ts` are accepted as contracts. Further details:
- **Proposals:** P-01 to P-40 (rules.md §16) are accepted as written.
- **Contradictions:** X-1 to X-8 (§17) take the recommended readings.
- **Situation fixes:** F-1 to F-7 (§18) are accepted. The added Rime moves in situations 2 and 4, the wording fix for situation 7 and the Calm cards for situations 6, 8 and 9 go into `docs/situations.md` (rules-core edits that text).
- **Defaults pending the user:** the following stand until the user says otherwise.
  - Glass refills +1 after a clean battle (Q-3).
  - A downed wright is out for that battle only (Q-4).
  - Rime is orthogonal (Q-6).
  - Run length (Q-1), charge cores (Q-2), the rename of Osric's "Squall" upgrade (Q-5) and the bosses (Q-7) are asked of the user. None of them blocks M1.
- **C11 added:** the view layers in `src/game/view.ts`. The scene owns the event queue and drives render, fx, ui and audio through it. The views never call rules or the controller.

## D-012 · Mobile-first (2026-12-15, user: "bias towards a mobile format")
A phone is the primary target. Desktop is supported but secondary.
- **Reference viewports:** phone landscape 844×390 and 667×375 are primary. Phone portrait 390×844 must be fully playable, with the HUD in slim strips above and below the board as the design says. Desktop 1280×720 is checked last. Every lane's screenshots cover all three.
- **Touch is the main input.** Nothing may depend on hover. Every action follows the design's "two taps for everything": the first tap previews, the second confirms. Mouse hover previews are only an extra.
- **The design's phone rules are required, not optional:** zoom to about 1.5× around a selected wright, pinch and drag anywhere, tap the empty sea to zoom out, forgiving taps, hold to see through, icons over text on the board, and 44 px minimum controls.
- **The browser must not fight the game:** honour safe-area insets, block pinch-zoom and pull-to-refresh on the page, never trigger text selection or the callout on long-press, and lock nothing to an orientation. The game also gets a web app manifest, so it can be added to the home screen and run fullscreen.
- **Performance:** judge it by the phone budget. Real-device testing is done by the user's playtests, so lanes measure at phone viewports with 4× CPU throttling in Chromium as a stand-in.
- **Sessions are short:** a battle lasts about 5 minutes, and the game saves after every action and resumes exactly where it stopped (C8), so a phone can be put down at any time.

## D-013 · Run shape and naming (2026-12-15, PM call; the user delegated design calls)
- **Run length (Q-1):** each region is 2 battles plus a region boss, so a run is 3 regions plus the Drowned Bay (the Maelstrom): 10 battles, about 40 minutes, matching the design's tag line, and better for phone sessions. Reedwater for M2 is therefore battles 1 and 2 plus the Maelstrom as its stand-in boss. The extra maps the content lane makes become the pool that the seed draws from.
- **Charge cores (Q-2):** one core per region boss, so 3 upgrades a run, plus one for winning the Bay's opening battle with no glass lost. Upgrades stay rare and meaningful.
- **Name clash (Q-5):** Osric's "Squall" upgrade is renamed **Headwind**. "Squall" means only the weather card.
- **Bosses (Q-7):** the bosses (Dredger, Anchor, Choir) are proposed by a lane in M3, and the PM decides. The user playtests.
- **Defaults confirmed:** D-011's defaults for Q-3, Q-4 and Q-6 now stand as decisions.

## D-014 · Designed for short phone sessions (2026-12-15, user: "phone first means design… shorter sessions")
The phone player is the player we design for. A session is one battle.
- **Battle length:** a battle must fit in about 5 minutes. Playtests that run past 6 minutes are a design bug, to be fixed with fewer turns, fewer units or a smaller board footprint. Do not fix them by speeding up animations.
- **Fast pacing:** animations stay readable but quick, about 2 to 4 seconds of event playback per player turn. Skip is always available, and the "Drowned act" phase gets a 2× speed option in pause.
- **Every battle ends at a clean stop:** the result screen is a natural place to quit. The run saves itself; quitting from anywhere and resuming loses nothing (C8). The title shows **Continue · Reedwater, battle 2 of 3** as its first button.
- **A full run (10 battles, D-013) is played over several sittings,** not one. Between battles, choices are a single screen each: reward, upgrade and route. There are no long menus.
- **Daily Squall is one battle:** a single seeded battle of about 5 minutes is the ideal phone check-in. It moves up from M3 polish to M2 scope.
- **Teach in play, not in text:** the first battle is the tutorial (situation 1 shapes map 1), with at most one line of help on screen at a time.
- **No session-length timers or pressure:** the player sets the pace. The game never punishes a long pause.

## D-015 · Content contract additions (2026-12-15, content lane requests)
- `UpgradeId` `'squall'` is renamed to `'headwind'` (D-013). The weather card kind `squall` and strike source `squall` are unchanged.
- `UnitDef.freezable?: boolean`: an absent value means freezable. The Engine sets `false` (R-11: "can't be frozen"). rules-core reads this flag and never keys on the unit id.
- `MapDef` gains the optional `enemyPool`, `deck` and `blurb` fields. `enemyPool` and `deck` use the same shape as `BattleSetup`'s overrides, and the content lane's `setupForMap` passes them through. A map overrides its region.
- The Maelstrom map (`the-eye`, kind `final`) stands in as Reedwater's boss until the Bay region exists (M3).

## D-016 · Audio mixer persistence (2026-12-15, audio lane proposal)
The audio layer saves its own mixer state (mute and levels) through the engine save store under its own key. `engine.ts` stays unchanged. Audio pauses on `onBackground` once mobile-shell lands. Player-facing mute and volume controls go in the hud's pause panel.

## D-017 · Controller cache and save shape (2026-12-15, controller lane proposals)
- Controller caches are keyed by the state object's identity, not by `battle.seq` alone, because `seq` repeats after `undoMove` and `rewind`. Architecture §5 is amended to match.
- The save check is deliberately loose: a version match plus "state is an object". Anything that fails is discarded with a dev warning, and the game never crashes on a bad save.
- The 200-battle bot soak runs in `pnpm check`, which takes about 20 seconds. If real rules make it slower than 60 seconds, split it into a `pnpm soak` script that the gate runs.

## D-018 · Installed-app shell (2026-12-15, mobile-shell lane proposals)
- The manifest `orientation` is `any`, not `landscape`. An installed app would hard-lock the orientation, and D-012 requires portrait to be playable. The layout itself prefers landscape.
- iOS home-screen icon: the build may rasterize the code-drawn SVG icon to a PNG at build time, as a build output only, never a file committed to the repo. That is consistent with "all art is procedural". Deferred to M2 polish.
- Save slots: a discarded run writes `{ state: null }`. Callers check for a saved run with `savedRun(runSave)` and never test for the key's presence.

## D-019 · Rules-core interpretations accepted (2026-12-15)
PD-1 to PD-15 in `docs/archive/workstreams/rules-core.md` (Log) are accepted as written. The headline ones:
- An ice slide is not a push step, and its pushes carry cause `slide`.
- Every removed unit emits `death`, and a wright also emits `wrightDown`.
- The Maelstrom's killing hit shows HP 0, then `bossPhase`.
- Spawn marks are fixed at telegraph time. `spawnMarked` follows the card draw and lists only the marks Fog leaves visible.
- The AI draws from `rng.ai` only on real ties, and the Engine never strikes a boss tile.
- A flood scores another Drowned at −10.
- Deploying onto a wright swaps the two. `seq` rises on every battle action, and a rewind sets it to the old value + 1. `startBattle` is never legal, and the forecast stops after the surface step.
- A wright frozen by Rime counts as having acted.
- `BattleStats.wrightDamage` counts damage events only, not the HP lost by eaten or fallen wrights.

A rules-core follow-up folds these into `docs/rules.md`, fixes the `types.ts` comment and reorders the situation 5 and 6 fixture events so `ORDER_FIX` can be deleted.
**Balance flag for M1:** random play almost always loses on the glass. The real-rules bot win rate on Reedwater maps must be measured. The target is about 60–70% for the bot, so a thoughtful player usually wins and a careless one sometimes doesn't.

## D-020 · Glass economy and the boss freeze (2026-12-15)
- The bot loses about 4–5 storm-glass marks per Reedwater battle. With 7 marks across a 10-battle run, that loses almost every run. The glass must last the run.
- **Mending:** winning a battle restores 1 mark, and a clean win (no house lost) restores 2, never above the glass max. "Mend the glass" (+2) joins the reward choices.
- **Target:** the bot loses at most 3 marks per regular battle, and a full bot run of 10 battles ends with glass left in at least half of seeds. Rules-core tunes spawns and content, then adds a full-run line to `pnpm balance`.
- The Maelstrom stays freezable (situation 8 depends on it). The bot must not freeze a boss it is trying to kill: that is a bot fix in the controller, not a rules change.

## D-021 · View contract C11 amendments (2026-12-15)
- `RenderLayer.core` is typed as the engine's `RenderCore`, not `Scene`. fx's `retainedCore()` workaround can then go.
- `RenderLayer` gains `readonly camera: BoardCamera` (select zoom, pinch and pan, tap the sea to zoom out). The board lane defines `BoardCamera` in `src/render/` and battle uses only that interface.
- `RenderLayer` gains an optional `tileTop?(x, y): number`, so effects sit on raised tiles.
- The HUD's extended surface (`HudLayer`, `HudOptions`, `HudExtra`) is adopted the way `SwAudio` extends `AudioLayer`. C11's `UiLayer` stays minimal and battle uses `createUi(ctx, { audio })`.
- **The HUD owns the pause and result panels.** Battle deletes its own and handles `onExtra` (continue, quit, resume, speed). The Drowned-act speed is saved by the HUD next to the audio mixer.
- **Event playback** groups events with fx's `beats()` (`src/fx/beats.ts`): a new beat at each chain depth, with each bolt's results in the beat of the arc that reached them.
- fx draws the wet film, rime creep and ice shells. The board draws tiles, houses and telegraphs.

## D-022 · Glass economy as built, and balance targets restated (2026-12-15)
- D-020 is implemented as rules-core proposed: the win mend applies to every won battle including the final, and **"Mend the glass" costs a charge core** on the core screen (`mendGlass` action, R-14.3a). Spending a core on the glass instead of an upgrade is a real choice, which is the point.
- **Balance targets are now run-level.** A run survives only if every battle does, so a 60–70% per-battle bot win rate makes runs almost unwinnable. New targets for the bot over 100 seeds:
  - It wins 45–65% of full runs.
  - It loses at most 3 glass per regular battle on average.
  - In at least a third of regular battles it loses 2 or more glass, so battles still bite.
  - Difficulty rises by region, and most lost runs end at a boss or late in the run.
  Reedwater as tuned (57% of runs won, 0.9–1.6 glass lost per battle) is accepted as the opening region and may feel easy. The user's playtest decides.
- The Eye's late surfacing from turn 8 is accepted. It ends the stall when nothing can damage the Engine, which is better than a special end rule.
- The bot learns to pick `mendGlass` when the glass is low (controller follow-up). `fake-rules.ts` matches the real mend.

## D-023 · Words, colours, tutorial and the daily (2026-12-15)
- **PD-W1:** record pages are read in the order they are found, not by region.
- **PD-W2:** the wright identity colours are `PALETTE.wren` #b99a56, `osric` #98b8a8 and `hesper` #809dbe. They replace design.md's wright hexes for UI use, because those broke "three lights only" (Hesper's matched rime). Render may keep its model tones as long as they don't glow.
- **Tutorial:** it runs only on Millrace and stops for good once that battle ends. Tap notes also clear on the next action. Cue text comes from `text.tutorial`.
- **Daily Squall (PD-D1 to PD-D5):**
  - The day turns over at 00:00 UTC.
  - The squall draws from regular maps only, starts with full glass and gives two wrights one upgrade each.
  - Retries keep the best result, and the share text shows the best.
  - The daily keeps played and won streaks.
  - No saving partway through a squall in v1.
  Stormwatch stays off (the URL is null) until the user approves the cross-repo manifest change.
- **C11 additive:** `RenderLayer.highlight?(tiles | null, unit | null)` draws a charge outline for tutorial highlights (amended by "Marks (marks6)" below: cue tiles get charge brackets only while they are live targets). `HudLayer` gains `highlight(part | null)` and a `helpTap` extra.

## D-024 · The Bay holds the final; region blurbs (2026-12-15)
- **The final lives in the Drowned Bay.** Content gains a `drowned-bay` region (`order: 'last'`, 0 battles, `bossMap: 'the-eye'`, kind `final`), which matches R-14.1 and design.md. Reedwater gets its own `boss` map so that a run picking Reedwater first no longer ends after three battles. The rules already support `order: 'last'`, so no rules change is needed.
- **Run shape (phone sessions):** each region has 2 battles, then its boss, and the Bay has the final alone, for 10 battles in all. A full run is several sessions long, and the run save carries it between them.
- **Balance:** the full-run target (45–65%) is measured over the real route, using the bot's own region choices. If the run comes in low, lighten the region bosses' spawns before the battles (the regions lane found that bosses cause most lost runs).
- **Contract (additive):** `RegionDef.blurb?: string` is a one-line flavour text for the region picker. The validator accepts it.
- `src/content/index.ts` keeps hand-listed map imports for now, and the regions lane's edit there is accepted.
- **Run-flow proposals accepted:**
  - P-RF1: the glass is mended only on the core screen; the reward screen just shows what the win mended.
  - P-RF2: after a boss, reward, then the record page, then the core screen.
  - P-RF3: every run choice takes two taps, pick then confirm.

## D-025 · Balance settled, perf gate, offline, bot (2026-12-15)
- **Balance accepted:** the full real route wins 49% (100 seeds) with the bot's own run choices, inside D-022's range. For now the region bosses are near-free Maelstrom stand-ins (bay PD-B1), and the-eye starts with the Maelstrom alone (PD-B2). Boss names say "the Maelstrom" until the real bosses (Dredger, Anchor, Choir) ship in M3 (PD-B3). When a real boss lands, it is tuned so that the route stays at 45–65%.
- **Bot:** it mends the glass when 2 or more marks are missing (PD-B1). The Shatter exemption is dropped from its boss-freeze rule (PD-B2). Boss battles can stall for hundreds of turns under the bot; this is a bot heuristic gap, not a rule. No turn limit is added.
- **Perf gate:**
  - At 4× CPU on phone viewports, p95 must be at most 22 ms, with no more than 1% of frames over 33 ms. First-use stalls are reported separately. The alloc probe flags anything over 8 KB a frame, warning only, and turns fatal once the fx/units/battle allocation fixes land.
  - The tap-to-frame latency assertion in battle.spec is load-sensitive. It must measure against the page's own measured frame interval with a sane floor, never wall time under contention.
- **Offline:**
  - PD-O1: an update waits for Restart, or for every tab to close; it never auto-skips waiting.
  - PD-O2: navigation falls back to the cached page after 4 s.
  - The worker's same-origin `fetch` is exempt from the boundary check by name, and only there.
  - The iOS apple-touch PNG has landed (D-018).
- **HUD:** `UiLayer.highlight?`, `safeInsets?`, `HudPart` and `ScreenInsets` are adopted (C11, additive).
- **Integrate:** PD-I1, the daily never runs the tutorial, and PD-I2, the daily's result panel hides "Quit to title", are accepted. The help line may wrap to two lines.
- **Board (board2):**
  - On phones and tablets the board renders at 1.5 device-pixel ratio with 6 AO samples; desktop keeps full quality.
  - The camera tilts from 30° toward 45° as the screen gets taller than it is wide.
  - `RenderLayer.highlight?` is adopted.
- **Words (words2):**
  - The guild's records have four pages; the fourth comes from the final.
  - A tutorial cue is one sentence of at most 12 words and 75 characters, enforced by the validator.
- **Title backdrop (title-art):** `mountTitleBackdrop(ctx, opts?)` returns `{ update, render, dispose, ready }`. The engine only updates the top scene, so the title scene passes update and render through to it (P-title-art-1).

## D-026: the region bosses (M3)
- The Dredger (mill-dam), the Anchor (blowhole) and the Choir (still-pool) are accepted as specified in docs/archive/workstreams/bosses.md (R-12.x proposals). They are folded into docs/rules.md at the next rules pass.
- Contract changes, all additive:
  - `UnitDef.conductive?`, which only bosses may use. A unit with it conducts like the tile under it, an exception to R-7.3.
  - `frost?` on flood attacks and intents.
  - `drag?` on line attacks and intents.
  - `Cause` gains `'drag'`.
- Balance: the route target (45–65%) binds. Region bosses sit at 93–99% from a full glass, because runs reach them with 3–5 glass left; the real route wins 51% (300 seeds). Bosses now end most lost runs (87 of 147), as D-022 wants.
- Until the board draws the drag lane and the frost flood (board3), the new intents are not fully shown. No playtest link goes out until they are.
- **Runs (runwire):**
  - PD-RW1: the tutorial teaches the run's first battle, whatever map it drew. **Replaced by D-030 (PD-OB1).**
  - PD-RW2: reaching an end screen empties the save.
  - Old M1 single-battle saves play out and then return to the title; they are not migrated.
- **Rules doc pass (rulesdoc):**
  - docs/rules.md, architecture.md and situations.md now follow the code, with the region bosses at R-11.7–R-11.7f.
  - The Frost card has no boss exception. It can ice a singer's pool and freeze the singer. The card is shown a turn ahead, so this is a tool for the player, and it stays.
  - The unspent charge core after the final is harmless and stays.
  - `check-boundaries.mjs` gets a named exemption for sw.ts's `fetch` (open request).
- **Flashes (fx2):**
  - One shared flash governor (src/fx/flash.ts) with a 0.5 s minimum gap between flashes; 0.34 s still let local brightness reach 4 per second. The decay is a smooth (1−a)².
  - The e2e asserts at most 3 flashes per second. Squall, phase 2 and the heaviest moment sit at that limit, so any new bright effect must go through the governor.
- **Ship (ship):** `pnpm smoke:live` is the post-push check on Pages (docs/RELEASE.md). check-boundaries names sw.ts as the only file allowed to call `fetch` (D-025), and check-dist rejects any read of the page query or a dev scene name in the build.
- **Boss tuning (bosstune):** the Anchor throws its chain both ways along one row or column (`both?: boolean` on line intents and attacks) and cannot be frozen. Maps gain optional `spawnCycle` (boss and final maps) and `spawnCap`. The real route wins 50%, and bosses and the final end 80 of 150 lost runs. Spec: R-12.20–26 in docs/archive/workstreams/bosstune.md, to be folded into docs/rules.md at the next rules pass. Until board3 draws the second lane, the Anchor's telegraph is incomplete, so no playtest link goes out before then.
- **Battle HUD (hud4):** skipping playback now still plays the battle's end beats (won, lost, glass restored, core gained) as one beat; the runwire replay fallback is gone. Boss intent words come from running the rules' own attack on a copy, so the words can't disagree with the result. Content gains an optional `text.ui` section.
- **Fallback (fallback):** no WebGPU, no adapter or a refused device shows the game's own "needs WebGPU" screen with platform advice. On device loss the run is saved and the page reloads at most once per 5 minutes; a second loss shows a reload panel (PD-F2). The iPhone silent switch is honoured, so the game is silent on silent (PD-F1); testers are told.
- **Docs pass (rules3):** rules.md folds in the new Anchor (R-11.7e) and spawnCycle/spawnCap (R-11.3b); architecture gains scenes, offline and release-check sections. D-021: the camera interface is `BoardCameraControl` (src/game/view.ts); no rename. D-014: the Daily Squall is one battle built by src/game/daily/setup.ts (R-14.6). PM rulings: a wright frozen by the Choir's song stays frozen through the next player turn (R-11.7f); the chain flies over terrain to the first unit or house; a run's save slot empties as soon as the run is won or lost. The title's flash gap matches the battle's 0.5 s.
- **Boss models (units2):** the Dredger (barge and bucket ladder), the Anchor (2×2 barnacled Shellback with two anchors, chain points fore and aft via `units.chainPointToward`) and the Choir singers (hooded, frosted pool, sway in step). All three show a wounded pose. The Anchor sits at about 2.96k of the 3k triangle cap.
- **Review (review):** property tests over the boss maps and whole runs found no rules bug (preview equals apply, forecast equals the enemy phase, saves round-trip). Additive contract change: `Unit.iceHolds?: true`, set by the Choir's song on a wright so it stays frozen through the next player turn. The real route wins 49%; still-pool 99%. The battle scene empties the save slot when the run is won or lost. The title reads the UTC date once.
- **Boss audio (audio2):** each region boss has a theme in its region's key and tempo, so the change lands on the bar, plus its own sounds (chain cast and drag, sung frost, wet dig). A stinger never stacks, and a theme starting from silence waits for a ringing stinger's tail.
- **Board (board3):** Intents are data. src/render/intents.ts has one table entry per intent kind, and a new kind fails the type check until it has an entry. src/render/board-query.ts supplies the board facts. The Anchor's two-way chain draws per lane up to the first unit or house: pass-over tiles get a dim ring, the catch tile the full mark, and drag arrows follow a view-side R-6 simulation (edge stop, bump, fall or eaten, ice slide; resisting units get no arrow). The Choir's frost flood draws in rime, not signal. A conductive boss on water or wet ground gets two unlit tide rings. Occlusion: a house, rock, mountain or unit in front of a unit or threatened tile fades, and picking sees through it. Unit fade waits on units adding setFade (requested). setStatus receives wounded = hp*2 <= maxHp.
- **QA (qa):** Tapping any footprint tile of a size-2 unit targets it (abilityOn resolves a picked tile to the legal target whose footprint contains it). An open inspect card refreshes on every state change. Dev only: ?scene=maps&map=<id>&hand=1 plays any map by hand without opening the run save (BattleOptions.noSave) and exposes the probe as window.__sw.battle; it is inert in production (check-dist). Hand play of Rime Fens, the Anchor, the Choir and the-eye, plus run win and loss, found no preview/result mismatch.
- **Clarity (clarity):** Player copy uses screen directions (up-right, down-left …), never compass words or row/column numbers; the Almanac band is "the striped line". While the tutorial is unfinished, a first Start goes title → first battle, skipping the region map (bot runs keep the map). The region map still first appears after the Reedwater is held: the PM declines a new run stage for C4. Tutorial notes advance on a tap or any action, never on a timer; "Your move" never covers a help line. New run asks before ending a saved run ("Keep my run" / "Start over"). How to play (four cards, code-drawn SVG, copy in text.json `howto`) is reachable from the title and the pause panel. "Stillwater" on the button reads "Rewind turn". The HUD's storm-glass after a won battle shows the run's mended glass (a C16 bug fix).
- **Perf (perf2):** The D-025 perf gate is p95 ≤ 22 ms and ≤ 1% of frames over 33 ms at 4× CPU. It gates player rows only: title, run, battle-idle and bot-free boss rows. Bot-driven rows (battle with the bot, and the ?scene=maps boss rows) are reported as flags, because the dev bot's per-0.15 s decisions allocate. Every row records load average and first-frame time. A perf failure counts only on a quiet machine (load under 4). Upstream ask: the engine's rotation setters call Math.hypot, which allocates per call; we work around it by setting rotation only when it changes.
- **Input (input2):** One prompt line always says what to tap next during the player phase (a tutorial cue outranks it). A selected wright shows "<Name>: move or act" (the critic2 C3 cue; amended for notes by hud5: a tutorial note keeps the help line with a wright picked) with labelled Move and ability buttons and an always-visible Cancel that steps back one level. A waiting tap shows a Confirm button beside the second-tap rule (D-012 gains this). Tapping the aimed ability keeps it aimed. An out-of-reach tap while aiming keeps the aim and says why. An ability with no target is disabled ("No target from here"). With a wright selected, a lit tile wins the pick over any model in front of it. Undoing a move returns to the lit tiles. End turn stays plain until every wright has acted; its first tap warns "N can still act".
- **Audio (audio3):** The master bus runs a limiter: -12 dB threshold, knee 8, ratio 12, trim 0.565 to cancel the browser's makeup gain, so the mix below the knee is unchanged. The UI sound bus follows the Effects slider; there is no separate UI slider. Volume 0 or mute is true silence. Boss themes render in chunks of about 1 s, and the next boss theme is prepared on the reward screen. The music e2e asserts main-thread render work, not wall-clock ready time. All buffer starts snap to the sample grid (safeStarts). Upstream asks: renderSound should snap starts to the sample grid, and stop filling noise past a layer's audible end.
- **Balance pass 2 (balance2):**
  (a) `pnpm balance` reports a novice bot beside the strong bot (BotOptions.skill 'novice': acts before it moves, shallow search, blind to the forecast on 35% of decisions, never undoes). Its per-battle numbers are the human-proxy difficulty measure; its run win rate is not a target.
  (b) The Anchor's HP is 14 (was 16); wounded at 7.
  (c) The final (the-eye) spawns one Drowned at a time from turn 2 (spawnSchedule [0,1], spawnCap 1). Rough5 (polish wave 5): from turn 1 ([1,1]), and the Maelstrom drops to 6 HP, so the fight runs under 4 turns (hint-only 4.6 to 3.6). This reverses D-024's "lightened for the run" note: the final now costs about what a region boss does.
  (d) mill-dam surfaces beetles only; still-pool loses its starting beetle; ice-road's schedule is [0,0,1,0] and black-ice's [1,0,0,0].
  (e) The strong route measures 69% at 300 seeds. The PM amends D-026's band to 45–70% until human playtests say otherwise: first-time players found the game hard to read, and erring easy is right while readability lands.
  (f) Declined for now, to revisit after the next playtest: one battle per region, four-turn battles, gentler-map-first. Saves between battles make a phone session one battle (3–9 min), and the run is a multi-session arc.
- **Input (input3): an armed ability is a panel, and no tap is silent.** The pressed ability stays filled and shows its stats, its effect and "Tap a marked tile". With a target waiting, the panel gives the outcome in words from the rules preview and steps back, so Confirm is the one filled button. A switched-off command still answers a tap with the reason, and every refusal nudges the help line with the invalid cue. After a wright acts, the help line names who can still act and that card's border pulses, with no new glow; the select zoom resets. Phone portrait has a 52 px command row above the turn row. Default deploys spread the wrights, and mill-dam, sandbox and still-pool each gain one deploy tile.
- **Board framing and health (readout):**
  (1) The camera frames the land, not the island. At zoom 1 the 8×8 land fills the free rect to 6 px at the sides and 4 px top and bottom, plus wright headroom, and scenery may run under the HUD.
  (2) Pitch follows the free rect: 30° when height binds, up to 45° whenever width binds.
  (3) The step-banner band is reserved only in phone portrait.
  (4) Every unit carries a health plate of unlit bone pips, one per HP (over 8 max HP the plate also shows the number). A pending preview slashes the pips it will remove and crosses a kill, diffed from the same rules preview. They never glow.
  (5) The select zoom is capped on both axes and never crops the board.
  (6) Board4's damage numbers sit above the health plate, never beside it.
- **Units (units3):** a unit hidden behind something shows through as a matte half-tone silhouette with a 2 px rim in its identity colour (wright coat colours, bone for the Drowned). It is drawn per pixel only where it is hidden and never glows (`UnitModels.xray`, `setXray`). It costs about 0.1–0.2 ms GPU in battle. `setFade(id, alpha)` ghosts occluded units from a preallocated blended batch, and faded units are left out of the x-ray. Singers are bulked for phone legibility at the same height. Joint transforms read from arrays, so there is no boxing in the animation hot path. Known gaps, accepted for now: no rim where a wide unit hides behind a slim one, and a wright behind a wright dithers on the nearer one.
- **Gate and e2e lock (gatespeed):**
  - The machine-wide e2e lock is a priority queue: main-checkout runs are high, `tests/perf` runs are low (they count as normal after 15 minutes), and the rest are normal; set `E2E_LOCK_PRIORITY` to override. `status` shows the queue.
  - Two named functional-spec runs may share the machine. Timing specs (perf, music, a11y, fps, frame, timing, soak), whole suites, the gate and other games' holders run alone. `E2E_LOCK_SLOTS=1` turns sharing off.
  - The gate runs the check beside the e2e at lower priority, reuses the build, uses 3 Playwright workers and leaves screenshots off.
  - The a11y flash-rate test reads each frame in the frame that drew it.
- **Board space (board5):**
  - Phone landscape has no rails and no top band. Every widget has a rect from `landscapeRects` in the board's empty corners, and the camera fits the board's real outline against those keepouts (`fitFrame`).
  - Landscape tiles are now capped by screen height at the 30° pitch: 844×390 gives a 72.9 px tile, up from 56 before readout. Lowering the pitch or cutting far-corner headroom is held until the user's next playtest.
  - A touch select frames the wright and its lit tiles at up to 1.5× only where a zoom-1 tile is under 56 px, which today means phone portrait. A lit tile never leaves the screen, and the zoom eases out when the selection drops. This reverses input3's "portrait never zooms on select".
- **Between-battle screens (screens2):**
  - The title's Continue is two lines (CONTINUE, then the place in the body face) in a button that grows; buttons.spec asserts that no button text spills its box and every button is at least 44 px, on every run screen.
  - The upgrade screen always says what picking does and what keeping the core means.
  - "Damage taken" replaces "Hurt taken".
  - The help line is 15 px, weight 600, in portrait; phone landscape uses 13 px (amended by "Landscape help line" below, which replaces the old 14–15 px).
  - Idle nudge: after 20 quiet seconds, once per battle, the next thing to tap gets the existing charge outline.
  - Boss battles show "Turn N, no turn limit". There is no boss countdown, because the rules have none and the board tells the truth.
- **Board signalling (board4):**
  - Selection uses two layers, never drawn together. Move range is unlit slate with a bone outline; ability range is charge corner brackets over a faint charge fill.
  - The selected wright gets an unlit bone ring and a tile outline, never a glowing bracket, and there is no white flood anywhere.
  - In an aimed preview the struck tile is the only bright mark. Each unit that loses HP shows an upright "-N" (charge on Drowned, signal on wrights) above its health plate, and a kill shows a charge cross. Push, path and ghost marks are unlit bone.
  - An orange ring is a hit, with ×N where hits stack. An orange ground plate with chevrons is a spawn. A striped band with its own sign (drops, flakes, arrows, bolt) is weather. A prevented hit dims to an unlit ghost.
  - Every board tap flashes its tile for 0.35 s: bone if refused, muted bone for a move, charge for an ability.
  - Quiet marks light themselves at low intensity, so house lamps can't blow them out (superseded by "Selection marks (glow5)" below: selection marks are matte and scene-lit).
- **Perf gate (perf3):** D-025 (p95 ≤ 22 ms, ≤ 1% of frames over 33 ms, 4× CPU) gates player rows only: title, run, battle-idle, and the bot-free boss rows (mill-dam-idle, blowhole-idle, still-pool-idle, the-eye-idle, via `&hand=1`). Bot and dev rows are flags. A failure counts only on a quiet machine (load average ≤ 6), and every perf report states the load it ran at. The units row warms up for 7.5 s, so it measures steady state. `PERF_REPEAT` and `PERF_PROFILE_VIEWPORT` are available for investigation.
- **Words (words3):** the action readout names any harm the end of turn brings to a wright ("end turn: Wren down"), a bolt that breaks the Maelstrom says it wakes the Engine and a banner marks it, and pushes that go nowhere say "nothing moves". Gust words give real slide distances. The result panel counts "Houses standing" on a win (houses are hit, never destroyed) and "Houses untouched" on a loss (superseded by hud5: "Houses hit" and "Glass left" only), shows "Wrights down", names the Anchor and the Choir, and says "Saved" only when a standard run goes on.
- **Say it once (words3):** the armed ability's panel says what the action does: who it hits, kills or pushes, a boss it breaks, a bump, or "nothing moves". The readout line says only the board after it ("After this bolt: houses hit 2 → 0 · Wren safe"). The line under End turn hides while an action is armed. A switched-off Undo or Rewind turn answers a tap with its reason on the help line. The result panel counts "Houses standing" on a win, "Houses untouched" on a loss, and "Wrights down" (superseded by hud5: "Houses hit" and "Glass left" only).
- **Units (units4a): aimed targets never fade.** Occlusion never fades a unit that is a legal target of the armed ability or that the pending preview changes. (Amended by "Polish (polish7)" below: a unit fades only in front of such a unit, and the picked wright and her ghost never fade.) Tutorial cue tiles fade terrain only. Faded units go from 0.38 to 0.5 opacity.
- **Health plates (units4b):** a health plate points at its unit, and plates never overlap; they step sideways or up instead. Pips are 7×10 px. There is no numeral at 8 HP or below; above 8 the numeral stays.
- **Wright identity (units4c):** each wright stands on an unlit identity disc in its HUD card colour. Nothing new glows.
- **Landscape help line:** in phone landscape the help line is 13 px, line-height 1.07, weight 600; portrait stays 15 px. This amends the screens2 entry's 14–15 px.
- **Overlay light (board4b):** overlay marks draw on their own light layer (`MARK_LAYER` 2), and the house lamps light only layer 1, so no overlay can be pushed to white. Sea roughness is 0.35 and glossy water 0.3.
- **Overlay layers (board4b):**
  - Move range: unlit slate fill with a bone hairline (amended by "Overlay layers (board4c)" below).
  - Skill targets: charge brackets, the only selection layer that glows (superseded by "Selection marks (glow5)" below: no selection mark glows).
  - Selection ring: thin, quiet bone.
  - Squall: a faint charge hatch and a dim bolt glyph.
  - Deploy: a quiet bone tint.
  - Threatened house: a self-lit signal frame.
- **HUD layout and words (hud4):**
  - The forecast band takes the spare height and is clipped at 4 lines; it never overlaps Undo or Rewind.
  - In landscape and the side-rail layouts the inspect card sits under the storm-glass. It never covers the Almanac or the glass, lets taps through, and closes on the next press.
  - A deploy tap places the wright at once, with no arm-then-Confirm step.
  - A disabled ability says what it needs (e.g. "Needs a target in a line within 4").
  - While an ability waits for Confirm, the button warns "Can't undo".
  - The loss modal's button reads "See the run", the battle result says "Houses hit" (not "Glass lost"), and the Daily card says "Houses untouched".
- **Generous taps (tap4, amends D-012):** when the ray finds no unit and no lit tile, a tap within 22 px of a lit tile or a unit's body picks it, lit tiles first. Inside the inner half of a bare tile only a direct hit counts. Off the board, the nearest tile within 44 px picks it.
- **Aim zoom on every phone (tap4, amends board5's portrait aim zoom):** a touch select zooms (up to 1.5) whenever the zoom-1 tile is under 44 px high, in landscape and portrait. The wright and her lit tiles stay on screen and clear of the HUD; every unit and house stays clear of the HUD or goes off screen (amended by "Aim zoom keeps every threat seen (aim5)" below). Below 1.12 it doesn't zoom.
- **HUD keepout from the DOM (tap4):** the camera's HUD keepout is read from the DOM. Every widget that can cover the board carries `.sw-hud` or `.sw-float`.
- **Portrait pitch (tap4, amends readout's 45°):** phone portrait may pitch up to 56°.
- **Overlay layers (board4c):** the move range is an unlit bone wash with a whole bone frame on a dark keyline, inset per tile (superseded by "Selection marks (glow5)" below: it is now a matte, scene-lit bone wash). This replaces board4b's "unlit slate fill with a bone hairline". Water and sea sit on light layer 4 (`WATER_LAYER`), which the house lamps don't light, so no lamp specular lies on the water.
- **Audio (audio4):** every output bus (music, sfx, ui) is kept live by a silent constant source, so a volume change between sounds lands before the next sound (Chrome freezes gain ramps on idle nodes). "Silent" in the music e2e means below 2^-24 at the output.
- **Aim zoom keeps every threat seen (aim5, amends tap4):** while a wright is selected, the frame keeps all of these fully on screen and clear of the HUD:
  - every unit and every house;
  - every tile a Drowned intent hits, with its badge;
  - every spawn and squall mark;
  - her lit tiles.
  The zoom is the largest that allows it, up to 1.5, and there is no zoom below 1.12. Units and houses may no longer leave the screen.
- **Aim frame centres in the free area (aim5):** the aim frame centres in the free area between the HUD elements; in portrait, in the gap between the top and bottom HUD.
- **Idle "threats" frame (aim5):** a zoom when nothing is selected is declined for now; revisit after the next playtest.
- **Selection marks (glow5):** no selection overlay has emissive. In this engine any emissive blooms, because the bloom threshold gates only scene colour.
  - Matte marks: hover, move range, skill targets, the selected ring, path, push and ghost marks, deploy tiles, the tap flash and the tutorial cue. They are scene-lit on `MARK_LAYER`, their albedo is set so each shows at a fixed level under the moon, and they cast no shadow.
  - Move range: a matte bone wash with a whole frame on a dark keyline.
  - Skill targets: matte corner brackets in the charge hue (charge squared in linear, a pale gold).
  - A unit on a skill target gets a charge ring at its feet, drawn without a depth test so the unit can't hide it.
  - Deploy tiles: a quiet bone tint.
  - The title's storm cell sits on a light layer the moon skips. It is a dark silhouette lit only by its own flash.
- **HUD (hud5):**
  - The inspect card never covers Move, the abilities, Confirm, Cancel, Undo or Rewind turn. In phone landscape with commands up, it sits in the right column over the roster.
  - While a move or target waits for Confirm, tapping a unit opens no card. If the unit is a legal target, the tap targets it; if not, the help line says why.
  - With an ability aimed, a tap on another wright is refused ("Cancel first to pick another wright"). The selection never switches silently.
  - "Can't reach" names its reason (not in a line, out of range, too close, blocked).
  - A refusal shows over a waiting preview.
  - While a move waits, the abilities read from the previewed spot ("After this move: ready").
  - A tutorial note keeps the help line until Next or an action, even with a wright picked.
  - The result panel counts only "Houses hit" and "Glass left".
- **Truth in the glass (truth6):**
  - Every action preview forecasts the storm-glass it costs on Confirm, read from the same `previewAction` run as the board.
  - The readout leads with the cost: "Costs 1 glass now · then 2 houses hit".
  - While a preview is up, the storm-glass hollows and blinks the marks that will drain.
  - A forecast that differs from the glass after Confirm is a P0.
- **Confirm and Cancel stay put (truth6):**
  - They sit in one fixed place: the commit row is the last item of the left column, at a fixed height in phone landscape.
  - The tutorial's abilities highlight outlines the buttons, not the column.
  - The help line steps aside under result panels.
- **Marks (marks6):**
  - A tutorial cue tile gets charge brackets only while it is a legal target of the armed ability. Otherwise it shows a charge hairline. It is hidden while a wright is selected and none of her move or target tiles is cued.
  - Gold brackets mean only "skill target".
  - Flat tile marks over water lie at the land rim, not at the water surface.
  - The player's damage numbers on the Drowned are matte bone. Signal is kept for harm to wrights.
  - A unit in front fades once it covers 10% of a unit behind it. Overlapping health plates step sideways first.
  - A damaged house reads by shape and stays unlit: roof holes and wall cracks for each hit, and no chimney.
- **Polish (polish7):**
  - The end-turn forecast and the result panel show the glass mend explicitly. The forecast glass comes from running the rules' `settleBattle` on the forecast copy. "Glass left" is the value before the mend, and the mend reads "N → A / max".
  - Occlusion fades a unit only when it stands in front of a legal target or a unit the preview changes. The picked wright and her ghost never fade. Intent, spawn, cue and house tiles fade terrain only. This amends units4.
  - `__swOverflows()` also reports clipped or spilled text, so every e2e spec guards against cut copy.
  - "Can still act" means a legal move or ability target is left. The headline, the wright cards and End turn's confirm all read one shared list.
  - Open request (rules owner): `forecastTurn` should settle the run, mend included, so the UI stops calling `settleBattle` itself.
- **Shore cleared (squad8):** (superseded by "Shore cleared wins at once (tune10)" below: the "no mark pending" condition and the narrowed End-turn confirm no longer apply)
  - A regular battle is won the moment no Drowned stands on the board and no spawn mark is pending, shown or Fog-hidden. It is checked after every action and every end-turn step, and the rest of the turn is skipped.
  - Forecasts count hidden marks as pending.
  - Boss battles are still won by killing the boss.
  - An action that would clear the shore reads "Clears the shore: battle won".
  - End turn skips its can-still-act confirm only when no Drowned and no shown mark remain. The PM accepts this narrowing of the original ruling, because blocking marks is a real play (situation 1).
  - This supersedes the older R-12.3 reading that killing all the Drowned early doesn't end a regular battle.
- **Every wright kills (squad8, from the playtest note "only the bolt character feels good"):**
  - Gust hits the first unit for 1 before it pushes.
  - Draft pulls 2. A ground Drowned forced into water is mired and stops. (Amended by "Osric's kills (osric9)" below: Draft deals 1 to a Drowned and reaches 2–4.)
  - Rime reaches the first unit or water 1–3 tiles away in a line. A Drowned takes 2, then freezes. This supersedes adjacent-only Rime. (Amended by osric9: Rime reaches 1–4.)
  - Shatter is baseline: a frozen Drowned takes +2 from any hit and thaws.
  - Frozen units slide when pushed, and a bump on a frozen Drowned shatters it. Frozen wrights take nothing. This supersedes "frozen units can't be pushed".
  - Splinter replaces the Shatter upgrade: a shattering Drowned hits each adjacent Drowned for 1. This supersedes Shatter as an upgrade (design.md's Hesper upgrades line is marked).
  - Beetle and spitter HP rise from 2 to 3. Situation beetles and spitters start wounded at 2.
  - Measured over seeds 1–30 (full runs, strong bot), the kill share for Wren/Osric/Hesper went from 92/5/0 to 39/29/29. Strong-bot run wins held at 25/30.
- **Situations may have more than one best line (squad8):**
  - Situation 6 now has two: "Frost the spitter, bolt the row" and "Step off, shove it on, bolt".
  - This amends the one-best-line convention.
- **Kill mark (glyph9):**
  - A previewed kill shows a matte bone skull above the target's plate (signal on a wright), plus the X on its pips.
  - No preview glyph or mark glows except signal, rime and the charge bolt fx (chain zigzag, squall bolt, hatch). Enemy steps, stuck pushes, flood tiles and gust arrows are matte.
  - Preview glyphs are fitted each frame inside the safe area and clear of the HUD keepouts.
  - Idle wrights: with nothing armed or previewed, a wright model in front of another wright (10% cover) ghosts. The picked wright never fades, and no Drowned fades for this.
- **Osric's kills (osric9):**
  - Draft deals 1 to a Drowned before it pulls (a wright is pulled unhurt) and reaches 2–4.
  - A bump deals 2 to a Drowned and 1 to a wright or a boss.
  - Rime reaches 1–4.
  - Spawns: sluice [0,1,1,0], the-cut and weir [0,1,1,0], the-stair [0,1,0,0]. (Superseded by "Difficulty (tune10)" below.)
  - Measured at 30 seeds: Osric 28–35% of kills in every column, Wren ≤50%, Hesper ≥23%, Draft 13–14% of killing blows. Run wins: strong 24/30, novice 9/30.
  - A won run battle goes straight to the reward screen after a 1.8 s "Shore cleared" banner. Losses, the run's last battle and the Daily Squall keep the result panel.
- **Move then act (ux10):** tapping an ability while a move waits for Confirm commits the move, then aims the ability from the new tile (as in Into the Breach). If the ability has no target from there, the tap is refused with the reason and the move keeps waiting. Undo move still takes the move back.
- **Top line counts self-harm (ux10):** the top line adds the previewed action's own harm to each wright to the turn-end forecast. "X safe" means neither the action nor the Drowned turn hurts X.
- **Matte skulls (ux10):** every preview skull is matte; over a wright it is signal-coloured paint only. Only a wright's "−N" glows (the threat light).
- **Ranges show both ends (ux10):** an ability's stat line shows "range a–b" whenever the minimum and maximum differ.
- **Almanac band label (ux10):** banded weather reads "On striped tiles" (or "On wide stripes").
- **Win reason on the reward screen (ux10):** the reward eyebrow names why the battle was won. The glass mend shows only on the reward screen; the battle HUD holds the battle's glass through the win banner.
- **Shore cleared wins at once (tune10):** when no Drowned remain on the board in the player phase, a regular battle is won (`shoreCleared`) and every pending spawn mark, hidden ones included, is cancelled. Boss battles are unchanged. Situation 1 gains an unkillable shellback at (5,0) behind a rock at (4,0), so its best line still teaches blocking. This supersedes squad8's "no mark pending" condition and its narrowed End-turn confirm.
- **Difficulty (tune10):** every regular map starts with three Drowned (an added beetle). Marks are rescheduled per region: Reedwater [1,0,0,0], Millrace [2,1,0,0], Gale Cliffs [0,0,1,0], Rime Fens [0,0,0,1]. This supersedes osric9's spawn arrays. Measured at 240 seeds: strong 19.8/30, novice 4.9/30, 3.23 turns per regular battle, 0% battle-1 turn-1 wins, strong lowest-glass median 1/7.
- **Blocked line says why (polish11):** Rime and Draft take the first unit in their line, and Rime also stops at water. A tap past a blocker names it ("water in the way stops the frost first"). The armed panel says "Freezes the first unit or water" or "Pulls the first unit 2 tiles".
- **Win wording (polish11):** the wording is "Clears the shore: battle won" or "Breaks the <boss>: battle won". The ability panel adds "battle won". A won preview dims the dying Drowned's rings and the pending spawn marks.
- **Ended battle (polish11):** once a battle is won or lost, Undo, Rewind and End turn fade and take no input.
- **Card band copy (polish11):** "Wide" applies only to striped cards ("On wide stripes"). Cards with no tiles say so in plain words.

## D-027 · The game is renamed Squallwright (2026-12-16)
- **Why:** the old name, Stormwright, sat too close to the hub's name, Stormwatch. Squallwright keeps the weather-trade sense and reads as its own word.
- **Where it lives:** the repo is now Mandalorian007/squallwright and Pages serves https://mandalorian007.github.io/squallwright/. The old URL is gone (404). The local checkout folder keeps its old name for now; no script depends on it.
- **The job title:** the three wrights are squall-wrights (was storm-wrights). "Wrights", the Drowned, the Almanac and the storm-glass are unchanged, and so is the hub, Stormwatch.
- **Save keys:** every engine save slot moves from `thunderclap:stormwright:*` to `thunderclap:squallwright:*` (run, daily, tutorial, hud, boot, audio, and their `:meta`/`:backup` sidecars). A one-time migration at startup (`src/game/save-migration.ts`) copies each old key to the new one when the new one is empty, then removes the old key. Storage is per origin and the new URL is on the same origin, so a player's old saves are still there and carry over.
- **Offline cache:** the prefix is now `squallwright-offline-`. The worker's activate also deletes every cache under the old `stormwright-offline-` prefix.
- **Daily seed:** the seed string is now `squallwright-daily:v1:<date>`, so every daily board changes. Accepted before launch. The hub event is now `squallwright.battle_ended`.

## D-028 · Stormwatch hub onboarding: Discord link, events, rewards (2026-12-16, refines D-006)
Squallwright joins the hub the way its siblings did (`docs/research/stormwatch-integrations.md`). The contract, rewards and UX are in `docs/hub.md`.
- **Events:** `run_begun`, `battle_ended` (with `daily` and `daily_date` on the Daily Squall) and `run_ended`.
- **Rewards:** 7 achievements. Two cosmetics: Wright's Oilskin for the first region boss, and The Last Almanac for breaking the Engine. XP is capped per day.
- **In the game:** "Link Discord" on the title, a confirm before leaving the page, a line on the run-end card, toasts for items and achievements, and a crash-card filter for hub errors.

The rollout has three gates:
1. The game side merges with `STORMWATCH_HUB_URL` still `null`.
2. The hub manifest is prepared on a local branch of the stormwatch repo, at `stage: "staging"`, and is never pushed: a push to `master` redeploys the bot and Convex. The owner approves the staging deploy.
3. Only after that deploy does the URL flip on. Going live is the owner's call.

## D-029 · Stormwatch switched on (staging) (2026-12-16, follows D-028)
- **What:** `STORMWATCH_HUB_URL` is now `https://opulent-cat-636.convex.site`. The owner approved the hub's staging deploy; the Squallwright manifest is merged to stormwatch `master` at `stage: "staging"` (hidden from players' lists), Convex is deployed and the hub smoke passes for `squallwright`.
- **What players get:** "Link Discord" on the title, events reported to the hub, and rewards announced in the game. The game still plays the same offline, signed out, or if the hub fails.
- **Guards:** the tripwire test pins the URL; the kill-switch path (URL back to `null`) stays tested with the config mocked. check-dist allows exactly the hub origin and requires it in the bundle. e2e and `smoke:live` answer the hub origin with a local stub, so no test writes to the live hub.
- **Kill switch:** set the URL back to `null` (one commit) or, hub side, remove `DISCORD_GUILD_ID` on the deployment.
- **Next:** going live (`stage: "live"`) is the owner's call (D-028 gate 4).

## D-030 — Launch wave 1: first battle, framing, readability (2026-12-16)
- **Why:** live critic pass before public launch: a cold player lost the whole run in ~2 min; portrait camera moved tiles under the finger.
- **First battle (onboard1):** a first-timer's run forces Millrace as Reedwater battle 1 (replaces PD-RW1), tuned so turn 1 threatens ≤1 house. The tutorial battle never ends the run (retry as often as needed; only a win finishes it). Losing run battle 1 offers "Try this battle again" once per run; the retry is spent when offered (save slot `retry`). Retried attempts report nothing to the hub. Every loss panel states its cause in one line.
- **Framing (camera1, D-030c; amended by D-045):** no aim zoom; the camera moves only on player pinch/drag (D-045: a pick may also ease the board out once per turn, never in). Portrait max tilt 62°. Portrait tiles are still ~42 px tall (width-bound) — a square-on portrait camera is the follow-up (D-030c-2, not yet decided).
- **Abilities (rime1):** every ability marks its full reach incl. empty tiles; buttons say why nothing useful is in reach ("No Drowned in reach — walk first"). End turn takes one tap when no wright can act (the forecast already shows houses hit). Touch always reads "Tap".
- **Daily (daily1):** the Daily never draws from the first region; in-battle "DAILY SQUALL #N" tag; one end message; played state on the title; one-row share grid with legend.
- **Kept:** version stamp on the title (playtests).

## D-031 · Launch wave 2: portrait crop, edge chevron, stacked-deploy warning, run-lost cause (2026-12-16, refines D-030)
- **Portrait crop (portrait1, D-030c-2 settled):** phone portrait lets the land run past the screen's sides until a tile is 56 px across, but never past the two side corner tiles' centres sitting on the screen edges. Every other tile is whole. 390×844 gets 55.7 × 49.2 px tiles (was 47.3 × 41.7), 360×780 gets ~51 (the corner limit binds), and 430×932 gets 56.0. Boards whose tiles already reach 56 px (the 6×6 situations) are not cropped. Yaw stays 45° in every orientation; the framing stays fixed (D-030c: nothing moves on a pick; relaxed by D-045). A drag at zoom 1 pans as far as the overhang, and a tap on the sea gives the framing back. `BoardCamera.cropKeep` / `cropTile`.
- **Edge chevron (PM add-on):** when a cropped side corner tile is partly off the screen and holds a unit, a house a Drowned threatens, or a lit tile, a small parchment chevron marks that screen edge, level with the tile. It is ink, not a light, takes no input, and hides when zoomed in or the battle is over. `src/scenes/edge-hint.ts`, `tests/e2e/edge-hint.spec.ts`.
- **Stacked-deploy soft warning (polish1):** in deploy, with a wright picked, a lit tile that would stand one wright directly behind another on screen draws dim, and the help line says why. Never forbidden: stacking is legal and the x-ray still shows the hidden wright. The test is judged at the pitch the board is shown at (integrator fix): at portrait's 62° a wright one row behind another stands clear (cover 0.03 vs 0.50 at 30°), so a landscape-pitch rule dimmed tiles that were not stacked. A rotation during deploy re-judges the dim tiles and the help line. `wrightsStack(a, b, pitch?)`, `crowdedOf(…, pitch?)`, `stackedPair(state, pitch?)`, `BoardCameraControl.pitch?`.
- **Run-lost cause line (polish1, D-030b):** the run's lost screen repeats the battle loss panel's cause ("3 houses were hit on turn 4. …"), falling back to the generic line when there is no count (a resumed save).

## D-032 · The casual redesign ("Blizzardify") (2026-12-18, supersedes the conflicting parts of design.md, D-012 portrait priority, and CLAUDE.md #3)
- **Why:** the owner found the game too hard. The measurements agree: casual-proxy bots finished 5% of runs and the novice bot 1–12%. A first run took 70–90 minutes, and a player had about 75 rules to learn. Into the Breach's core stays; its chores go, the way Heroes of the Storm made Dota casual. Full text: `docs/archive/vision-casual.md`. Research: `docs/research/casual-*.md`. Rollback point: tag `pre-casual`.
- **Rules:**
  - Hearts: 10. A win heals +2, a clean win +3.
  - A lost battle can be retried as often as you like; it never ends the run.
  - 7 fights: each region is 1 battle + its boss.
  - Move and act in any order.
  - Undo anything this turn; Restart turn is unlimited.
  - Lightning never hurts wrights (it still hurts houses).
  - Wright abilities +1 damage.
  - Osric has Gust only.
  - Weather is Rain, Gust and Frost; Squall appears only in the Bay; Fog and Calm are gone.
  - Siphon, mire and slide are gone.
  - Each boss has one rule.
  - Wrights are deployed automatically.
- **Added:** 1–3 stars per battle, Hint (the strong bot's suggestion), a ready glow, outcome badges, threats shown by shape and number, and juice.
- **Look:** "Storm Carnival", a bright toy diorama with chunky UI and loud hero colours. **Portrait phone is now the primary layout** (this reverses D-012's landscape-first). The "three lights only" law is retired. The new law: glow and saturation are only for what you act on or react to; scenery stays calmer than the actors.
- **Kept:** every enemy action is shown before you commit, previews always match the result, position beats damage, houses come first, three distinct wrights, short battles on a clock, determinism, and the Daily.
- **Backlog:** a "Squall rules" hard mode with the pre-casual numbers.

## D-033 · kit11: Gust hurls, Rime lances (2026-12-25, refines D-032's wright kits)
- **Why:** playtest said only Bolt felt good. The sim agreed: Gust and Rime rarely killed, and their payoff was hard to see. Full design and sweeps: `docs/design/kit11.md`.
- **Gust (`style: 'hurl'`):** the first unit 1–3 away. A wright is pushed 1 tile (Gust still rescues). Anything else flies until it slams: 3 to it and 3 to what it hits; edges, rocks, houses (one heart) and bosses all count; a phase-1 Maelstrom eats it; a chasm drops it (R-6.7).
- **Rime (`style: 'lance'`):** the first Drowned 1–4 away (wrights, water and terrain don't block). It freezes and shatters at once for 5, then thaws, even the Anchor and the Engine. The Drowned behind it on the line freeze. Rime no longer ices water or freezes wrights (no more ice shield).
- **Upgrades:** Headwind = slam 4. Glacier = the wake takes 1 before it freezes. Splinter fires on every lance.
- **Length retune:** fights got shorter, so every regular map's `spawnSchedule` is [1, 1, 1, 0] (Millrace tutorial unchanged) and boss HP rose: Dredger 17, Anchor 20, singer 9, Maelstrom 8, Engine 8 (R-0.14). [2, 1, 0, 0] (the spec's pick) was measured too: right length, but the casual bot lost 5 of 30 runs to the glass drain, so the lighter schedule won.
- **Kill shares after (kit-stats, 30 seeds; Bolt / Gust / Rime):** strong 40/28/32, novice 40/29/31, casual 39/30/31. Novice turns: regular 3.16, boss 2.95.
- **Hint and bot:** the Hint says "hurl" and "shatter" and scores slams and lances by their preview like any line. The bot's freezes-a-boss-early check now reads the preview: lancing a boss is always fine, only a boss frozen in the wake before Wren acts is skipped.
- **Known stale:** the situation fixtures and appendix walks are classic-kit (they run on `TEST_CONTENT`); lines 2/"Ice the river" and 9/"Take …" are not legal on the shipped pack.

## D-034 · Wave 12: fight length, deploy safety, select-time clarity (2026-12-25, refines D-033)
- **Strong measure:** a Hint-following bot (`kit-stats --bot=hint`). It is much stronger than the novice and casual bots and matches a cold player who taps Hint.
- **Bosses:** HP Dredger 21, Anchor 24, Maelstrom 10, Engine 10; the singers stay at 9. A Hint player now takes about 3.0 turns per boss. No adds at half HP for now, because that needs new state.
- **Tutorial:** Millrace has six beetles and lasts exactly 2 turns for the Hint, so every hero gets used.
- **Wet maps:** a Siphon on Reedbeds and Lantern Mere stops the turn-1 Bolt wipe.
- **Deploy safety:** `starts.test.ts`, covering hazard tiles, pushes into a chasm or water, cramming and turn-1 deaths. Starts were placed by hand on 13 maps.
- **Regular length (PM call):** accept about 2 turns for an expert and 3+ for a casual player for now (option c). A 3-turn expert floor costs the casual bot heavily: +2 units drops casual wins to 49–52/60; beetle HP 4 drops them to 13/30. Revisit with more glass or mending if playtests say regular fights are too short.
- **Kill shares after (60 seeds, Bolt/Gust/Rime):** hint 36/24/39, strong 34/30/36, novice 41/27/32, casual 41/28/31 (casual wins 92% of runs).

## D-035 · battles13: battle length comes from waves, not HP (2026-12-26, supersedes D-034's HP route for regular fights)
- **Why:** a Hint player won a regular battle in about 2.1 turns (15% on turn 1), because killing the few Drowned on the board also washed out the marked wave. Raising Drowned HP made fights longer but hurt casual win rates. The research report asks for 3–5 turn battles with survive/protect goals, telegraphed reinforcements, stars for optional goals and an Easy option after a loss. Full design and sweeps: `docs/design/battles13.md`.
- **Rules:**
  - Regular battles last 4 turns with two telegraphed waves (schedule `[1, 2, 0]`, or `[1, 1, 0]` on the four gentlest maps); the final turn places none. The Millrace tutorial has no waves.
  - The shore is clear only when no Drowned stands **and** no wave is still coming (`wavesLeft`). Killing the last Drowned no longer washes out marked tiles.
  - Stars: 1 for the win plus 1 per goal met. Regular: no house hit; win by turn N (map `starTurn`, else turnLimit − 1). Boss and final: no house hit; no hero down. One source: `src/rules/goals.ts`.
  - Easy (offered after a loss as **Try again on Easy**, never in the tutorial) halves every wave, rounded down, for that battle only.
- **HUD:** the top bar's turn slot is the one goal line: stars over "Turn 2/4" over "Hold the shore" / "Clear the shore". Bosses keep their slot.
- **Numbers (kit-stats, 60 seeds):** Hint 2.09 → 3.11 regular turns, 0% turn-1 wins; casual 3.25 → 3.56, runs won unchanged at 92%.
- **Open:** idle-hero turns rose (23% → 35%) between waves; bosses unchanged (boss phases are wave 14).

## D-036 · story13: The Drowning Coast (2026-12-26)
- **Why:** the audit found no story. The research report asks for a short three-act story with a real ending, told through one-line barks and skippable portrait dialogue. Full text: `docs/design/story13.md`.
- **Scenes:** full-screen cards between battles: a prologue, one after each region boss (each stands alone, the act label is counted), one before the Eye, and an ending with a **The End** card. 2–4 lines, one per tap, **Skip** always top right. Each scene shows once per save (save slot `story`, marked seen as it starts) and never in the Daily, situations or bot runs.
- **Barks:** one slim pill under the top HUD (face, name, at most 10 words), ignores input, fades after 2.2 s, one at a time, capped per battle. Priority: won > combo > first kill > low HP > slam > freeze > hurt. Only a living hero speaks.
- **Words:** all in `src/content/data/story.json`; the records and epilogue in `text.json` stand as written. Voice follows verb: Osric grumpy-warm, Hesper calm and wry, Wren eager.

## D-037 · Wave 13 clarity veto (2026-12-26, refines D-032's look)
- **Why:** the owner found the game "still visually noisy and difficult". The research report (*Casual tactics game design*) is the design bible for waves 13+. Its core rule, from Into the Breach: **clarity is a veto; cut rather than add.** A new mark, chip, banner or animation must replace something, not add a layer.
- **Calm board:** the board reads as a calm diagram in three value bands: ground quiet and mid-dark, units bright with outlines, telegraphs and selection the only fully saturated marks. It must pass the grayscale check (`scripts/grayscale-check.mjs`). Only one thing pulses (the selected hero's ripple). A unit carries HP pips and at most one icon; anything more goes to the long-press inspect card. Rules: `src/render/README.md`.
- **One meaning per colour:** red/orange is enemy danger only; cyan is where your hero can walk; the hero colour (Wren gold, Osric teal, Hesper blue) is your ability's reach and target; gold/cream is houses and the objective.
- **One gold button:** the HUD has one dock and exactly one gold primary button at a time (the next thing to press). Banners never overlap each other or the goal line.
- **Abilities explain themselves:** every ability shows its result before commit (Gust's flight path and ghost, Rime's two-colour lance, the threat it cancels), and undo is free.
- **Onboarding is shown, not told:** the first battles teach one hero each, and prompts point at what the board shows.

## D-038 · Boss dive and weak spots (2026-12-26; bosses14, bossfeel15)
- **Why:** a Hint player beat a region boss in about 2.8 turns and the fights had no middle. The research report asks for boss fights that feel like an event with a turn in the middle, and for each boss to have a counter the board can show.
- **The dive** (R-12.d): at half health (the summed starting HP for the Choir) a region boss dives: the crossing hit stops at half, the boss goes under (0 damage, no intent, no waves marked) and calls Drowned at once on the spawn tiles farthest from the houses (Dredger 2, Anchor 2, Choir 1). Sink them and it rises, telegraphing in the next enemy phase. Once per fight. **The Eye doesn't dive**: it keeps Maelstrom → Engine (every Engine dive swept cut the casual Eye win rate to 73–85%).
- **Mend:** a boss win always mends 3 glass (`MEND_CLEAN`), because longer fights meant fewer clean wins.
- **Numbers (kit-stats, 200 seeds):** Hint boss turns 2.78 → 3.54 (Dredger, Anchor, Choir 3.7–3.9); casual runs 91.5% → 89.5% (within one SE of the 90% floor), battles 98%. Design: `docs/design/bosses14.md`.
- **Weak spots** (R-12.w, content `exploit`): one reachable weak spot per boss, named in its inspect card and intro tip. The Dredger is always conductive and a Bolt that reaches it **through water** jams it (`mired`: no dig, no move next telegraph); the Mill Dam has a mill pond so a chain can reach it. Rime's lance leaves the Anchor's **chain frozen** after the shatter (it skips its yank; other hits land normally). The Maelstrom is conductive, so a Bolt on the river reaches it. The Choir keeps its shared pool.
- **Boss fall:** a set-piece card (title, story line, a hero line) replaces the "0" plate, the death word, SAVED! and the second bark; tap to skip. The reward screen shows "X of N houses saved" and stars in time with the sting.

## D-039 · The preview-truth fuzz test is a contract (2026-12-26; truth15)
- **Why:** the ITB critic's P0 was a Dredger fight where the HUD read "If you end turn now: houses safe" and a house was then hit. The rules were truthful; the HUD read an action preview as the end-turn forecast.
- **Rule:** `src/rules/preview-truth.test.ts` is a contract, not a regression test. For every legal hero action in sampled states on every map (bosses and the dive, armor, every weather card, water and chains), `previewAction` equals `applyAction`, and the forecast after it equals the real end turn: kills, damage and its mods, house hits, freezes, skips, attacks, positions, glass. A failure is a P0 rules or preview bug; it is never weakened or skipped to land a lane. New mechanics add their states to its sampler.
- **HUD:** only a preview that steps through the turn is a forecast. An action preview reads as that action. Armor shows on the plate and in the inspect line; a move that leaves a hero unable to act says so; a hero the forecast freezes wears "❄ freezes".

## D-040 · Colour discipline (2026-12-26; calm15, marks15; refines D-037)
- **Red/orange = threat**, and only threat: the enemy's attack chevrons (R-13.5), threatened tiles, risk pips on a plate, a hit house. The house roofs stay red on purpose (they are what the enemy wants).
- **Cream = the one call to action:** the primary button (END TURN, START, Continue) is a cream pill with dark ink, and there is one at a time.
- **Gold = Wren**, and only Wren: her model, portrait, reach and target. Osric is teal, Hesper blue; a hero's colour means that hero's ability.
- **Violet = the enemy family:** the Drowned's pale violet bodies, the boss mark, and the calm violet ripple on spawn tiles (no pulse, no orange).
- **One mark per intent:** a bold chevron from the attacker's tile edge to its target; hollow red-rimmed risk pips (a skull for a kill) replace the numbered damage diamonds. Source of truth: the colour table in `src/render/README.md`; the grayscale check stays green.

## D-041 · A 9-battle run with a teaching Hint (2026-12-26; flow15)
- **Why:** the panel's throw lesson was landing inside the Dredger fight, and a Hint that armed and confirmed played every battle for the player (hint-confirm-confirm won every battle).
- **Run:** the Reedwater has 3 battles before the Dredger; Gale Cliffs and Rime Fens keep 1 each; then the Eye. A run is **9 battles** (R-14.1). A first run plays the lessons in order: Millrace (Wren's Bolt), Sluice (Osric's throw, no boss), Reedbeds (Hesper's Rime), then the Dredger (R-14.1a). Old saves gain the missing maps before their boss.
- **Hint:** it teaches and never arms (R-0.11a). Tap 1 rings the hero ("Try Wren."); tap 2 shows where and on what. The player still taps the target and Confirm.
- **Words:** prompts are short and present tense (10 words or fewer on a phone); a next-weather chip forecasts the coming card; the title has one clear START.

## D-042 · Portraits, speakers and moods (2026-12-26; portraits16)
- **Why:** playtest: "for the narration we need better character icons." The story cards used small generic faces.
- **Speakers:** a story line names one of ten speakers (`content/story.ts` `SPEAKERS`): the three heroes (Wren, Osric, Hesper), the narrator (a bell), a villager, a Drowned and the four bosses (Dredger, Anchor, Choir, Engine). Each has its own portrait, drawn as a self-contained SVG in `src/ui/portraits.ts` (no image assets), with a small HUD variant.
- **Moods:** a line may carry a mood, `neutral` (the default), `happy` or `worried`; the portrait's eyes, brows and mouth change, nothing else. Hero colours follow D-040 (Wren gold, Osric teal, Hesper blue).
- **Story card:** a 64 px face for the current line, the name in the speaker's colour and a tailed bubble.

## D-043 · The tutorial roster grows one hero at a time (2026-12-26; roster16)
- **Why:** playtest: "a slower tutorial opening than all characters at once… Into the Breach starts with one robot." Three heroes on the first board was too much to read.
- **Rule** (R-10.1a, R-14.1a): a battle may field fewer than three heroes (`BattleSetup.roster`); absent heroes are not on the board, have no HUD card and don't count as down. A first-timer's tutorial run opens with **Wren alone** in Millrace; **Osric joins for battle 2** (Sluice, the throw) and **Hesper for battle 3** (Reedbeds, the lance). Leaving the Reedwater drops the short party, so every later battle and every other run has all three; old saves read as all three.
- **Join scenes:** `prologue:wren` before battle 1 (it stands in for the three-hero prologue), then a join card (`join:osric`, `join:hesper`) before each hero's first battle, in the D-042 portraits with moods.
- **Tuning:** the casual bot wins each tutorial map in 3–5 turns at least 90% of the time (`node scripts/tutorial-stats.ts`).

## D-044 · The calm opening (2026-12-26; calm16, R-10.1b; amends D-035)
- **Why:** playtest: start with no monsters on the board "so there is room to move and adjust beforehand."
- **Rule:** a battle opens with the map's regular Drowned as **opening spawn marks** only. Turn 1 is a free set-up turn: heroes move and act, nobody telegraphs, and the HUD's one cream CTA reads **READY**. At its end the weather resolves, there is no Drowned step, and the marks rise (a hero standing on a mark blocks it and takes 1). Turn 2 telegraphs as usual. Situations and mid-battle starts have no calm turn; Easy never trims opening marks; undo, rewind and the forecast replay the same code.
- **Bosses** stand on the board from the start, still and **with no intent** on the calm turn; their company waits as marks.
- **Length:** regular maps go to **5 turns** with schedules that lead with 0 (`[0, 1, 2, 0]` or `[0, 1, 1, 0]`), so the waves and the four fighting turns are unchanged (R-0.15). The Millrace tutorial stays 4 turns, `[0, 0, 0]`. The "win by turn N" star is never earlier than **turn 2** (R-0.16).

## D-045 · Edge tiles whole; a pick may ease the board out (2026-12-26; edges16; amends D-030c, refines D-031)
- **Why:** at 390 px polish14's half-kept end tiles cut a hero on a side tip in half (Osric on Mill Dam) and slid a tip spawn's words off its ripple; lit tiles at the edge were clipped.
- **Whole edge tiles:** `KEEP_HALF` is back to **1**: every occupied tile (unit, house, mark, strike) on a cropped side tip is kept whole on screen, `KEEP_PX` in. An empty tip still runs off (D-031's crop).
- **D-030c relaxed:** a pick's lit tiles (moves and targets) join the kept span, so each one is whole on screen. When that needs it, the board **eases out** a little and holds there until the turn ends; the next turn starts from the battle's own span. In practice that is once per turn: the span only grows within a turn (`src/render/index.ts` `follow`, `selLo`/`selHi`), so a later pick eases out again only if it reaches further still. It **never eases in** on a pick, and **nothing moves between arming an ability and confirming it**, so a target never slides under the finger. A pick that reaches no further moves nothing.
- **Labels and chevrons:** a spawn label shrinks rather than sliding off its ripple near the screen's sides (10 px margin); an attack chevron aimed up-screen starts a little further from its attacker so it doesn't sit on the attacker's model.

## D-046 · Every prompt is true (2026-12-26; guide17, refines D-041)
- **Why:** panel 16 caught guide lines that pointed at moves that hit our own house or did nothing.
- **Rule:** every guide line (Hint, tutorial cue, help line) points at a good action: it never hits one of our houses, and it hurts a Drowned or saves a house. A tutorial cue waits until its hero has such an action and is dropped unseen once that chance is gone.
- **Words:** the hero comes first in a line, the threat is "red marks", and a prompt is 10 words or fewer.

## D-047 · One new idea per tutorial battle (2026-12-26; pace17, R-10.1c; refines D-041, D-043)
- **Rule:** each tutorial battle adds one idea. Sluice and Reedbeds play Rain and beetles only (nothing new beside the new hero), and each has a still **practice Drowned** on the calm turn for the new hero's trick (R-10.1c: placed at the start, no intent on the calm turn, an ordinary Drowned after). Wind comes first at the Dredger; Frost and the spitter come in region 2.
- **One weather intro card a battle:** a weather card arriving mid-fight gets its line the turn it comes.

## D-048 · Distinct kits: Rime freezes, Bolt shocks (2026-12-26; kit17, R-0.4, R-0.5, R-12.w; amends D-033, D-038)
- **Why:** the ITB critic found Hesper a weaker Bolt (3/10) and Wren free of trade-offs.
- **Rime** freezes the first unit 1–4 ahead. A Drowned takes 2 and stays frozen (it skips its attack; the next hit shatters it for +2). A hero is frozen and shielded (takes 0 this turn) but their turn ends. The Anchor is the only boss Rime can target. Glacier freezes the next unit behind for 1.
- **Bolt** shocks every other hero it reaches, direct or by chain, for 1; Wren is exempt. Rime on an ally or Gust out of the water is the counter.
- **Dredger:** any Bolt that reaches it, direct or through water, jams it.
- **Boss HP:** Dredger 16, Anchor 22, each singer 7 (`units.json`).

## D-049 · A fixed battle frame (2026-12-26; camera17, D-030d; amends D-031, D-045)
- **Why:** panel 16 found the board sliding under the finger on picks and playback.
- **D-030d:** the battle camera never pans or zooms on a pick, a move, playback or a new turn. Portrait fits the whole board to the screen width; D-031's crop and D-045's ease-out are retired.
- **Taps:** a tap during your own action's playback is held and applied when it ends, never eaten. A target tile with no unit never fades the units around it.

## D-050 · A 2-row top bar and one weather widget (2026-12-26; hud17; refines D-037)
- **Top bar:** two upright rows; sound moves into the pause menu. One weather widget shows now and next.
- **Chips:** a peek chip sits beside its target, one per target, never on the acting hero.
- **Boss card:** 3 lines and a More link. A big-HP plate (a boss) shows a number and a bar, not pips.

## D-051 · Two marks a tile, one threat colour (2026-12-26; marks17, marks17b; refines D-040)
- **Budget:** at most 2 marks per tile (`scripts/mark-count.mjs` counts them). A tile already wearing a threat or a spawn ripple steps other marks back to a whisper.
- **Threat:** one crimson family: fill `#e8323c`, edge `#a3151f`, and `#ff4a57` for signal text. No orange threats.
- **Marks:** a Bolt chain is drawn as one path in the hero's colour; spawn tags never sit over houses; Rime's beads are Hesper blue.

## D-052 · Boss meet scenes and short story lines (2026-12-26; story17; refines D-036, D-042)
- **Story stage:** busts in the model colours on code-drawn backdrops (no image assets). Each region boss has a meet scene before its fight.
- **Words:** a story line is 14 words or fewer. Barks fire on kill, triple, saved and allyHurt.

## D-053 · Fairer later regions (2026-12-26; stars18; amends R-0.15)
- **Why:** strong players got 3 stars in region 2 only ~7% of the time; turn 2 always hit a house.
- **Rule:** regions 2–3 houses move off the spawn edges and away from opening marks; four Gale Cliffs maps run one wave (`[0, 1, 0, 0]`), the other region 2–3 regulars `[0, 1, 1, 0]`. The star rule and the bot are unchanged (strong 3-star: region 2 ~60%, region 3 ~72%).

## D-054 · Tidier prompts and copy (2026-12-26; tidy18)
- **Rule:** the boss turn label is one line. Practice cues step pick → move hint → aim → confirm. Gust and Rime copy says "a marked Drowned". The dead camera-crop code is removed.

## D-055 · Later acts show damage, hardier regions (2026-12-26; depth18)
- **Chips:** after Act I, peek chips show damage ("−3", "Falls", "Freezes"); Act I and Easy keep "Kills".
- **Toughness:** `RegionDef.hardy` gives regular Drowned +1 HP (cliffs and fens beetles 4 HP); Shellback armor 2, and shatter ignores armor; seven r2–r3 maps lose an opener.
- **Bot:** casual wins 100%, strong 3★ 43.5%.

## D-056 · Easier-to-read units and marks (2026-12-26; legible18)
- **Units:** Drowned body `#3a2b55` with bolder x-ray rims; Osric a saturated green, Hesper a deep blue; units drawn bigger.
- **Marks:** move tiles are a white inset frame with a centre dot; threat lines pulse with a dark edge and stop short onto occupied tiles.

## D-057 · The Dredger on stage (2026-12-26; boss18)
- **Rule:** a Dredger hulk model and bust; the boss bust holds the stage while the narrator speaks. "DIG STOPPED!" and "STUCK! NO DIG" floaters; the dig line is drawn under units; the DOWN! chip moves off houses.

## D-058 · Portrait board fills the width (2026-12-26; frame18; refines D-049)
- **Rule:** the portrait board fills the safe width with a bounded side-tip crop (`PORTRAIT_CORNER_IN` 0.25, cap 56px), centred vertically; tiles are 52px at 390 wide.

## D-059 · Bolt shows its path (2026-12-26; chain18; refines D-051)
- **Preview:** a gold keylined zigzag through the water to every unit hit, plus a faint gold wash. Friendly fire puts an amber "⚠ −1" chip on the hero and "⚠ Hesper −1" on the peek chip.
- **Test:** `bolt-path.ts` is tested to match `resolve()`.

## D-060 · Prompts tell the truth (2026-12-26; truth18; refines D-039, D-046)
- **Rule:** a chip tap aims at its own target, and chips stand by the Drowned they describe. Hint follows the active tutorial hero. End turn asks to confirm while a hero can act and a Drowned stands.
- **Copy:** spawn marks say "rise here, then move"; Rime names why it refuses; rule cards match the preview.

## D-061 · Town health vs hero hearts (2026-12-26; hearts18)
- **Rule:** run health is the Town (house icon, bone `#f3ecdc`); rose hearts mean hero HP only. Results name hurt heroes ("All heroes unhurt" only when true). Hero plates take the hero colour; risk pips stay filled with a red ring.

## D-062 · Crash and stale-deploy recovery (2026-12-26; crash20)
- **Crash:** an error boundary on the engine `isFatal` hook flushes the run save and shows "Something went wrong" (Reload / Back to title). An unusable save is backed up to the run-backup slot and the title notes a fresh start; `migrate()` runs `SAVE_MIGRATIONS`.
- **Deploy:** a stale deploy shows "New version available, tap to reload". A load-budget e2e checks FCP < 2.5s and title < 12s at 4x CPU.

## D-063 · Installable phone app and sharing (2026-12-26; pwa20; amends D-018)
- **Manifest:** standalone with a fullscreen override, orientation portrait (PM: phone-first); PNG icons 192/512/maskable drawn at build time. `og-image.png` is the one committed image (PM accepted) and is not precached.
- **Prompts:** an install chip once, after the first win, on touch devices. Share uses the share sheet on touch, else copies text + URL.

## D-064 · Quick and deep test depths (2026-12-26; gatefast)
- **Rule:** the unit suite has a default and a deep depth (`depth()` in `src/rules/test/depth.ts`); `DEEP=1` via `pnpm test:deep` runs in `pnpm gate`. Lanes may use `pnpm gate:quick` for small changes.
- **Timing:** timing-sensitive unit tests mock the clock (`steadyClock`) or measure CPU time.

## D-065 · A Settings sheet and reset progress (2026-12-26; settings20)
- **Sheet:** opens from the title and from pause. Reduce motion (Auto/On/Off, overriding the OS for both JS and CSS), text size (Normal/Large 1.2× via the engine text scale) and a vibration toggle; saved in the engine settings slot `settings` v1 and applied at boot.
- **Reset progress:** title only, behind an in-game ask; clears run/daily/tutorial/intros/story/retry and keeps settings, audio, speed and hub identity. About shows the build, the credits (Thunderclap engine, AI-assisted) and generated licences.
- **Deferred:** the privacy text stays a placeholder until the owner signs off `docs/privacy-draft.md`; no colour-blind palette, because threats are shape-coded and grayscale-safe.

## D-066 · Every event sounds, or says why not (2026-12-26; audiopass)
- **Rule:** every `GameEvent` kind needs a sound or an explicit silent reason in `src/audio/coverage.ts`, and a test enforces it. New UI cues go through `stings.ts`.
- **Mix:** at most 3 loud onsets start within any 120 ms; Drowned routine chatter is −6 dB; the story stage plays the region theme at −4 dB.

## D-067 · One content registry (2026-12-26; registry)
- **Rule:** hero, region and weather identity lives in `src/content/registry.ts`. `WrightId` and `WeatherKind` derive from const arrays (same members as before).
- **Abilities:** resolve through `ABILITY_HANDLERS`; `ABILITY_ORDER` is derived from it.

## D-068 · Room for a hero panel (2026-12-26; boardspace)
- **Rule:** portrait pitch stays 62°. The camera reserves up to 96px of spare height for a hero panel. Landscape is unchanged.

## D-069 · Replay won battles (2026-12-26; levels21)
- **Rule:** a Battles list on the title (hidden until the first win) replays won battles outside the run.
- **Save:** best stars live in slot `battles` v1, which Reset progress clears. The title shows the total.

## D-070 · A Records page (2026-12-26; records21)
- **Rule:** a Records page on the title shows lifetime counts and the hub's achievements earned on this device, in slot `records` v1 (in `PROGRESS_SLOTS`). It works with Stormwatch off.
- **Mirror:** the hub reward mirror lives in `stormwatch/rewards.ts`, shared by the fake hub and the page. Local achievements are earned only from events the hub would hear of.

## D-071 · Player words in one file (2026-12-26; copykeys)
- **Rule:** player words live in `src/content/data/text.json`, read via `t('section.key', vars)` from `content/copy.ts`. Rule numbers in copy are holes filled at load.
- **Check:** `pnpm check:copy` blocks new sentence literals in ui/scenes/game/stormwatch. The allowlist's HUD and `battle.ts` entries are TODO for copykeys2.

## D-072 · The HUD in parts (2026-12-26; hudsplit)
- **Rule:** the battle HUD is `src/ui/hud.ts` (a composer keeping the public API) plus one module per part under `src/ui/hud/`, sharing one `HudCore` object. The map is in the cookbook's "Where HUD things live".

## D-073 · Three difficulty levels (2026-12-26; difficulty20; R-14.7)
- **Rule:** Calm / Squall / Tempest in one table in `src/rules/difficulty.ts`. Calm = Easy waves; Tempest = +1 mark per wave turn. Daily and tutorial always play Squall. Stars at Calm are not marked separately.
- **Asking:** the level is asked once, at the first new run after a played run, and is changeable in Settings; a change applies from the next battle.
- **Bots:** Calm casual wins 97% of runs; Tempest strong 3★ 26%.

## D-074 · HUD and battle copy in text.json (2026-12-26; copykeys2)
- **Rule:** HUD copy lives in text.json `hud.*` (by HUD part) and battle-scene copy in `battle.*`. `refusalLine` picks its sentence by `reachReason().code`, never by the wording.
- **Check:** the check-copy allowlist is 7 paths (dev screens, dev probes, the controller, hub-fixed names), capped at 7.

## D-075 · The fx layer in parts (2026-12-26; fxsplit)
- **Rule:** `createFxLayer` is a composer over `src/fx/play/*`, one effect family per file, sharing one `FxCore`. New effects go in their family's file (cookbook "Where effects live").

## D-076 · Lost beats, arrivals and the next storm (2026-12-26; story21)
- **Rule:** every story region has a `lost:<region>` beat (the validator requires it), shown once on the first run lost there. `arrive:<region>` beats are for the full party before a region's first battle.
- **Pacing:** one scene plays per break, except chains in `STORY_FOLLOWS` (ending → next-storm). The closing beat plays after The End.
- **Next storm:** a won standard run saves its difficulty. While no run is saved the title tagline becomes "Same time next storm?", pointing at Tempest until it has been won.

## D-077 · The battle scene in parts (2026-12-26; battlesplit)
- **Rule:** `src/scenes/battle.ts` is a composer over `src/scenes/battle/*` parts sharing one `BattleCore` (`scene.<name>`). Parts mount once in a fixed order and call each other only from events, frames or `enter()` (cookbook "Where battle-scene things live").

## D-078 · Harpooner and Raker (2026-12-26; enemies21)
- **Rule:** two new Drowned. Harpooner (line 3, drag 1, the chain as a hook, hardy on the cliffs) on sea-wall and the-light. Raker (new `sweep` intent: the facing tile plus both beside it, size 1 only, hardy in the fens, move 3) on ice-road and black-ice.
- **Data:** intro cards and the e2e intro list read from data. Balance is within noise of D-055/D-073.
- **Sign-off:** the PM signs off the `types.ts` contract additions and the R-11 rules entries.

## D-079 · Star unlocks (2026-12-26; unlocks21)
- **Rule:** star unlocks live in `content/data/unlocks.json`: thresholds 6/15/24/33/45 on `starSum` earn three extra upgrades (Hoarfrost, Gale, Insulated) and two hero tint schemes (Dusk, Gilded). No difficulty is gated.
- **Runs:** a standard run copies unlocked extras into `RunState.extras` at start; the daily never gets them.
- **Save:** slot `unlocks` v1 holds only the chosen scheme and the revealed set (in `PROGRESS_SLOTS`). One reveal toast at a time (a summary when several).

## D-080 · Bigger region pools (2026-12-26; regions2; amends D-041)
- **Rule:** Gale Cliffs draws from 8 maps (adds Hook Gully, The Spit, The Lip) and Rime Fens from 7 (adds Skating Pond, Cottage Row). Each region still plays 1 pool battle before its boss, chosen by the run seed; a run stays 9 battles.
- **Daily:** the daily cycle key moves to v3, so past Daily boards change (PM accepted).
- **Stars:** the star maximum goes 57 → 72. Unlock thresholds stay 6/15/24/33/45 (D-079) pending the owner.

## D-081 · Tests keyed to copy, not English (2026-12-26; testkeys)
- **Rule:** tests assert player words only through the copy table (`copy()`/`t()`) or data-testids, tap the board only via `tapTile`, and wait on state, not sleeps. A literal or sleep that stays carries a `// literal:` / `// sleep-ok:` reason.
- **Proof:** `scripts/scramble-copy.mjs` with `SW_SCRAMBLED=1` (which skips the overflow guard) shows the suite does not depend on the wording.
- **Also:** fake-rules is deleted and tests run on the real rules; JSON imports carry `with { type: 'json' }`; `bossName` and `isDoomLine` key off ids and copy, not English text. Rewind is documented as unlimited (D-032).

## D-082 · Rule tunables (2026-12-26; polish22b)
- **Rule:** the player-facing rule numbers (grounded reach, headwind impact, shatter, spawn block, squall, bolt shock, bump damages) live in `src/rules/tuning.ts` and are re-exported from `rules/types.ts` (a contract addition, constants only).
- **Copy:** content fills them into copy at load as `{rules.*}`, `{bolt.longReach}` and `{gust.headwind}`, so a tuning change updates every card.
- **Bumps:** bump lines state what that unit took (Drowned 2, hero or boss 1); rock and Crag text states both.

## D-083 · Continue at reward, rose hearts, story tap line (2026-12-26; polish22)
- **Rule:** Continue on a reward-stage save reads "<region>, battle N won" (`flow.label.reward`). `turnNumber()` is built from state (`hud.turn.count`).
- **Look:** hero-panel and landscape card hearts use the rose `--sc-heart` token.
- **Story:** loss, boss and closing beats end on "Tap to continue"; the end card uses `story.done`. More copy is filled from named rule constants.

## D-084 · Locale overlays and Spanish (2026-12-27; i18n, i18n2)
- **Rule:** a locale is an overlay, `text.<l>.json` plus `content.<l>.json`, merged over English before validation and rule-number filling (`src/content/locale.ts`). Spanish is complete (1135 of 1135 text keys, 313 content strings); native review is pending before v1.0.
- **Locale:** fixed per page load: `?lang`, then `settings.lang` (read in `src/game/locale-boot.ts`, the first import in `main.ts`), then `navigator.language`, then `en`. The Settings Language row saves and reloads. `?lang=xx` is a dev pseudo-locale for fit checks.
- **Names:** proper names (heroes, bosses, places) stay English; the Drowned are "Ahogados".
- **Names, amended (2026-12-28; polish31):** region names are translated in Spanish ("El Carrizal", "Los Acantilados", "Las Ciénagas Heladas", "La Bahía Ahogada"), because the Battles list headers read as untranslated English. Heroes, bosses and battle maps keep their English names.
- **Checks:** check-copy flags single capitalised words in player sinks and words next to holes; `i18n22.spec` covers es and xx fit on every key screen. Records shows achievement names from copy (`words.ach.<id>`).

## D-085 · Panel 23 fixes (2026-12-27; fix23a, flow23)
- **Daily:** a lost daily shows loss wording and a ↻ mark on the board, but still counts toward the played streak (playing is what the streak rewards).
- **Language:** the pause menu shows a Language row only in saved runs, where the reload resumes the run; elsewhere Settings holds it.
- **Starts:** the starts-visible test requires every deploy tile to be visible at battle start; houses and rocks may not hide one. Deploy tiles moved on 7 maps to pass it.
- **Corner tile:** the portrait corner tile is drawn whole, so every tile is slightly smaller. Accepted: a clipped tile read as a bug to the panel.
- **Also:** an enemy-turn toll banner before Your turn (queue pause hook), "Replay for ★★★" on a replay win, the hud layer disposes on replay (no ghost hero chip).

## D-086 · Colour-blind threats and text cap (2026-12-27; a11y23)
- **Rule:** a colour-blind setting turns threat marks from crimson to magenta; nothing else changes colour.
- **Text:** Larger text gains a 130% step. Battle chrome caps at 110% so the board and top bar still fit; menus and cards take the full size.
- **How to play:** a chevron shows when more content is below.

## D-087 · Bonus goal per battle, chain-kill peak, Tempest Hint (2026-12-27; depth24)
- **Rule:** every battle has one data-driven bonus goal (`map.bonus`, R-0.16a). It is the third star, replacing "win by turn N" / "no hero down"; max stays 72 and unlock thresholds 6/15/24/33/45 are unchanged. Old records keep their stars; a mid-battle save with no bonus keeps the old goals.
- **Show:** a chip in the turn readout (★ goal, ✓ done, ✕ missed; beside the stars in portrait, its own line on desktop, left out in phone landscape for room), one gold line after the help text on the calm turn, a ★ line and "★ got/need to unlock …" on the reward. The tutorial's battle hides it.
- **Peak:** the second kill of one player action, a crush kill or a weather kill stops ~120 ms, kicks and nudges the camera; words "DOUBLE!" / "CHAIN ×n" from copy replace COMBO; a louder sting (two at 3+). Reduced motion: words only.
- **Tempest:** no Hint (button hidden, key does nothing; the level line says so). The enemy forecast stays.


## D-088 · Bonus shown and scored from battle 1, Rain card, first-daily intro (2026-12-27; fix25a, fix25b)
- **Bonus:** battle 1 shows and scores its bonus goal too, as a labelled pill (in portrait it replaces the aim line; in landscape it sits left of the turn box). Earning it stamps "Bonus ★ earned"; previews tag moves "Earns ★" / "Loses ★". Rules helpers `bonusShift`, `bonusRank`, `bonusLive`.
- **Hint:** the bonus is only a tie-break between moves that are otherwise equal; it never outranks a kill or a save.
- **Landscape:** phone landscape drops the calm-turn intro line for room; the result shows on one line.
- **Rain card:** the Rain card comes at Millrace turn 3, in battle 1, not later.
- **Daily:** the first daily opens with an intro card; on phones a floating DAILY tag marks the battle.

## D-089 · Chasm-drop bonus, Loses ★, true 130% text, Battles goals (2026-12-27; fix26a, fix26b)
- **Chasm:** the board rim never drops a unit; only chasm tiles do. The goal reads "Push a Drowned into a chasm" (chip "Chasm drop"), and chasm tiles get a gold hairline while it is live.
- **Bonus:** previews tag "Loses ★" on wins that forfeit the bonus. Hint breaks ties toward the bonus; when no line earns it, it says "Wins, but no bonus ★." The bonus card is tappable, the third star shimmers, and the Win-by-T stamp appears. Spanish tag: "Consigue ★".
- **Larger text:** at Larger, read chrome has a 15 px floor; buttons, badges and the es portrait weather card stay capped; uncapped text goes to the full 130%.
- **Battles:** the list keeps content order (run order is a per-seed shuffle). Rows name their missing goals; missed bonuses show as ☆ "Missed".
- **Daily:** the intro card names the heroes and weathers.

## D-090 · Honest hero plates, clear board tags, 44 px bonus pill (2026-12-27; fix26c, fix26d, integration)
- **Plates:** hero plate risk comes from forecastTurn, with the telegraph sum as fallback, so a Rime-shielded hero shows no hit it won't take. Battle 3 hides the HP plate that overlapped.
- **Tags:** "Kills" tags avoid houses and each other. Edge floor labels keep at least 85% size, then slide inward.
- **Landscape:** the stars in reach sit left of the turn box, under the bonus pill.
- **Replay:** a won replay shows "★ x/y to unlock …".
- **Pill:** the bonus pill is a button with a 44 px tap area (a transparent, unpainted border). A missed pill wraps on desktop and reads "☆ Missed" in portrait; at ≤380 px it is trimmed so the weather chip fits.

## D-091 · The win is a beat, and the reward points forward (2026-12-27; feel27)
The win is a beat, and the reward points forward. Finisher on the shore-clearing kill (200 ms stop, kick, push-in); a win breaks the storm and shows a gold Town safe! ribbon (WIN_HOLD_S 1.8→1.5, +0.5 s beat); the reward shows an unlock pip meter and the road to the boss. Star mapping and thresholds unchanged; reduced motion keeps words only.

## D-092 · Pull-back hooks (2026-12-27; hook28)
Pull-back hooks. The title shows the Daily streak (days in a row with a finished squall, UTC; a missed day resets it; an ember when today is still unplayed) and the Daily result closes with "Come back tomorrow" plus the stake, replacing launch1's "no come back tomorrow" rule. Battles and every run end offer one "one more" step: the cheapest uncollected star, picked from BattleRecord.met and map goals by a fixed cost table, with a direct replay button. A replay that raises a record lands the new star later and louder ("New best! +N ★"). Gust's first fall and Rime's first shatter in a battle get a one-off slow-down, sting and word; reduced motion keeps words and sound only. No change to star mapping, thresholds or rules.

## D-093 · Easy-to-change pass (2026-12-27; change27)
Easy-to-change pass: hero names, rule numbers in copy, map pools and threat colour come from one source each; brittle tests derive from data; rules/types re-exports all of tuning; docs/cookbook.md has a recipe per request type.

## D-094 · Panel 23g polish (2026-12-28; polish31)
- **Unlock progress:** every place (run reward, replay card, one-more card, Records) says the stars still to earn, "6 ★ to unlock Dusk"; Records rows say "6 ★ to go". No "a/b" totals anywhere: the meter (pips − lit) and the record (need − got) give the same number.
- **Difficulty:** a replay from the Battles list plays at the level set in Settings (Tempest tag, no Hint; Calm halves waves). The tutorial run's short-party battles still play at Squall, so the reward's "Try Tempest" nudge waits until the next battle will take the level, and Settings says changes apply "once all three heroes have joined".
- **Hint:** a line whose own step hits a house says "Costs a house", and that is never the part cut to fit 10 words. The pin's tip sits on its tile's centre, and a tap on the pin counts as a tap on that tile.

## D-095 · Plannable signature moves (2026-12-27; hero29)
- **Set-up tiles:** when a hero is picked, the move tiles from which its ability drops a Drowned into a chasm wear gold, and those from which it shatters a frozen Drowned wear ice blue, with the throw's arrow and the chasm marked. One help line names the tile (en, es).
- **Hint:** at equal cost to town and heroes, the line that earns the bonus is the step.
- **Sluice:** a chasm at the west end of the ice (1,4), so Osric's first throw can earn the chasm-drop bonus on turn 1. A property test keeps a reachable drop on every chasm-bonus map.

## D-096 · Neighbours stand apart, a set-up tile for every hero (2026-12-28; hero30)
- **Spacing:** units on neighbouring tiles step apart, solved over all neighbours at once, and also off houses and rocks; a unit in company draws a little smaller. No fading: an idle hero is ghosted only on a real stack.
- **Set-ups:** Wren's Bolt marks gold the tiles it sinks a Drowned from; Hesper's Rime marks blue the tiles it keeps a Drowned off a house from. The help line names each (en, es).
- **Board truth:** the hinted tile carries a pin above plates and tags; a tap on the body of a Drowned that a hit reaches through water aims that hit; the chip over a winning hit says "Kills" in every act.

## D-097 · Hint plans for the daily bonus; spacing rules (2026-12-28; daily31)
- **Hint:** it plans toward the daily's bonus goal only when that costs no house and no hero; when it can't reach the bonus safely it says so early.
- **Spacing:** units in a column step sideways; row pairs move at most half a nudge; HP plates and badges step off bodies; the ✓ follows its unit's nudge. Stepped-apart heroes stay solid (no fading or ghosting).
- **Determinism:** the Hint search and the bonus plan stop at a count of rule calls (450 for the search, 900 for the whole call), never the wall clock, so one board gives the same Hint on every device and under load. The clock remains only as a 1.5 s safety net.

## D-098 · Hint is honest from the first tap (2026-12-28; hint32)
- **No scold:** a move-only step that reaches nothing reads "X is set. …", never "Undo to move back".
- **★ outlook:** from the first Hint tap (turn 1), the ★ note says where following the Hint leads (`hintOutlook`, work-counted), on every "Try X" while it holds, and says so when the ★ comes back into reach.
- **Close in:** with no Drowned up, "Close in" heads for the spawn marks (it was the last legal move). A pair route for the bonus may not cost a house.
- **Costs named:** a Hint line whose own step hurts a hero names it ("Osric −1."). One wording for a hinted move: "to the arrow".
- **Taps:** a tap on the Hint's pin or inside its tile's diamond goes to that tile; plates over it go faint and chips step aside.

## D-099 · Panel 23h polish (2026-12-28; polish32)
- **Larger text:** in real play the weather card keeps the forecast beside a pending bonus pill, shedding the "Next:" label and band (and the label when its line would be cut) instead of hiding it; it refits on a text-size or language change.
- **Result card:** fits 360x640 at Larger (tighter, the centre row scrolls; Continue stays on screen).
- **Reward:** the unlock line comes first, then the bonus; the Tempest note drops its party clause once all three heroes have joined.
- **Board:** the bonus pill has a rounded top at every size and its tab clears the turn box; spawn words keep off HP plates and units; ✓ marks step off other units' bodies; landscape road stops keep room for the won stop's pop.
- **How to play:** blue tiles guard or shatter (en, es).

## D-100 · The Hint reads ahead, and the bonus pill says where it leads (2026-12-28; gap33a, gap33b)
- **Read-ahead:** the turn's ★ outlook and the first Hint plan are worked out in idle slices after playback settles, keyed by board state, so the first "Try X" tap reuses them. Same work-count budgets as D-097; on-demand and read-ahead results are the same (a vitest checks 8 dailies).
- **Bonus pill:** a counted ★ goal shows "On track" or "At risk" from that outlook; upright, the tag takes the goal name's place. A polite live line says a change once.
- **Fit and spacing:** at Larger text on a phone on its side the forecast sheds its band, then shortens its sentence, and goes only after both. Side-by-side neighbours push apart harder than front and back ones, and a unit short of its full step draws smaller.

## D-101 · The Hint names every cost, the ★ note speaks once a turn (2026-12-28; hint34)
- **Costs:** a Hint line names every hero its own step hurts ("Osric −1, Hesper −1."), from the same numbers as the chip, also on a winning blow.
- **★ note:** said once a turn, then Hint taps show where at once; no outlook tag on the calm opening turn. A ★-only step on a turn whose reading misses the ★ is re-planned without it, so "Sets up ★" never meets a note saying the ★ is out of reach.
- **End turn:** idle heroes are named ("Wren and Osric: nothing useful left."); the bare "Tap End turn." shows only when nobody is free.

## D-102 · No control covers another, and the title is inert under panels (2026-12-28; fit34, cont34)
- **Occlusion check:** `src/ui/covered.ts` probes every shown control at its centre and four inset corners inside `window.__swOverflows()`, so every e2e spec's end-of-test guard fails on a covered button. Points outside a control's own clip shape are skipped.
- **Title under panels:** while any panel is up the title is inert and gives focus back to its opener, so nothing under a panel can be read, focused or tapped through (a tap on Continue had hit the Battles list's row behind it).
- **Continue:** `continuePlan()` in flow.ts is the one source for Continue's label and where it goes; `keepsRunSave()` names which battles may touch the run save.
- **Fit:** title, run result and daily result cards fit short phones at Larger text; Continue is always whole on screen; a fade and arrow show when a card has more below. Region map markers take only taps on their own shape.

## D-103 · One "useful hero" rule for the Hint and End turn (2026-12-28; guard35, tidy36)
- **One rule:** `usefulHero(plan)` in assist.ts decides which hero still has something useful to do. The End turn guard names only that hero, the command line agrees, and one tap ends the turn when the Hint says nothing is useful. End turn's quiet or loud look reads the same rule: with nothing useful left it is the loud, ready button.
- **★ note:** skipped when the step itself earns the ★. At most one bonus line ("bonus-say"), owned by the battle and removed at its end; never on the title.
- **Copy:** Spanish articles come from the unit name ("a la draga", "del Ancla"). The last free hero's step and "No hero can act" lines name the house the turn's end will hit. Repeat Hint taps on one board name the same hero.

## D-104 · Focus goes back to its opener; colour-blind share squares (2026-12-28; focus35, title36)
- **Focus:** closing How to play, Settings, Battles or Records (Escape, Done or a tap) returns focus to the button that opened it. Enter on the canvas never starts a battle. A language change reloads with Settings open again, focus on the language picked (a one-shot note in the engine save store, slot `langback`).
- **Share:** with colour-blind mode on, the Daily share row uses 🟦 🟨 🟥 (they differ in hue and brightness for the common kinds of colour blindness; 🟩🟧🟥 read as one colour under deuteranopia), with a matching legend. ⬛ stays "not reached".
- **Layout:** the streak badge sits above the Daily label; the Settings footer never covers the list, and keyboard-focused rows scroll into view; landscape control labels never hyphenate. A tap on a held or shut region says why.

## D-105 · One name per ability; the ★ note names who can earn it (2026-12-28; words36)
- **Names:** Bolt, Gust and Rime everywhere a player reads an ability (picker, card, Daily pill, bonus goal, ★ need, tips, story); no "zap" or "throw" left in the copy. Spanish keeps its own set.
- **★ note:** names the one hero who can earn the goal ("by Wren"), and names no hero when none can.
- **Idle lines:** "Nothing useful left" lines end "Tap End turn." One wording for a win without the ★: "Wins, no ★."
- **Settings:** landscape Settings shows a fade and chevron while more of the list is below; pointer focus is never scrolled into view (keyboard focus still is), so a tap at the list's edge does not scroll its button away.

## D-106 · Panels over the badge; HUD labels never under 12 px (2026-12-28; title36)
- **Stacking:** an open panel's host sits at z-index 10 in the panels layer, so the streak badge no longer draws over How to play, Settings, Records or Battles.
- **Check:** `coveredPanels` in covered.ts, called from `__swOverflows`, names anything drawn over an open panel's card. It works from stacking contexts, not hit tests, since the badge lets taps through.
- **HUD floor:** phone-landscape HUD labels are at least 12 px. When Undo's or Restart's word won't fit at 12 px (Spanish at 667 px) both show their icons; Move's second line stays at 12 px and goes when it won't fit.

## D-107 · Barks step aside while a panel is open (2026-12-28; gate36)
A hero's line (the win's "Well held") drew over the replay card. Barks speak to the board, so while a panel is open in their layer they are hidden (CSS `:has(> .tc-panel-host)` in barks.ts); they return when it closes.

## D-108 · A tap acts on the button it went down and up on (2026-12-28; edge36)
- **ownTap:** a touch's click is aimed again after the finger lifts, so a list that moved under the finger (a scroll, a sheet still rising) sent it to a row or a neighbour. In the Settings list, a trusted click that lands off the button where both pointerdown and pointerup happened, within 700 ms of the lift, is stopped and given to that button, once. Keyboard and screen-reader activation pass straight through. Unit test: `src/ui/settings-owntap.test.ts`.
- **Tests settle first:** an e2e test that measures a tap point waits for `animationsDone` first; the edge-tap test had measured while the sheet was still rising (16 px) and missed the button.

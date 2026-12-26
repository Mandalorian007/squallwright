# Launch wave 1 (2026-12-16) — PM brief

Source: live critic pass on v0.0.1+80c2cf3 (screens in the PM scratchpad, summarized below). Games are now public on the Stormwatch hub; Squallwright must be launch-ready for a cold phone player.

Shared rules: `_common.md`. Each lane owns its listed concern; if you must touch a shared file (hud.ts, title.ts, flow.ts), keep the edit small and local so the integrator can merge 5 lanes. Never let a test or script reach the real hub (the e2e `hub` fixture stubs it). Budget ~90 min, never over 2h.

PM decisions for this wave:
- D-030a The very first battle must not end a new player's run in 2 minutes. Losing battle 1 of a run offers "Try this battle again" (once per run); the tutorial battle never ends the run. Turn 1 of the tutorial threatens at most 1 house.
- D-030b Every loss screen states the cause in one line (e.g. "3 houses were hit on turn 2 — the End turn forecast shows this before you commit").
- D-030c Portrait camera framing is fixed for the whole player turn — selecting a wright/ability/move never re-zooms or pans; the board is never clipped.
- D-030d Version stamp stays on the title (playtest need).
- Touch players never see "Click".

| Lane | Port | Owns |
|---|---|---|
| onboard1 | 5482 | D-030a/b; region naming (Lowmere vs Reedwater — pick one in both places, design.md wins); hide "Replay the tutorial" for a player who never played |
| camera1 | 5483 | D-030c; portrait board bigger/lower (use the empty top); landscape: board never under Undo/Rewind or the ability panel |
| readable1 | 5484 | default deploy never stacks/occludes wrights; selected wright gets a name/colour tag; preview glyphs (skull, -N) anchored to the TARGET's HP badge with a ring on the target; Drowned readable on dark water (rim/outline) |
| rime1 | 5485 | Rime: dim-mark in-range lines incl. empty ones, button says why nothing is targetable ("nothing in line — walk first"); End turn skips Confirm when no wright can act; "Tap" copy on touch |
| daily1 | 5486 | Daily framing: header/banner in battle, seed distinct from run battle 1, one end message, played state on title, share-grid squares meaningful or removed; title Daily/Discord/New run buttons opaque, no 2-line wrap at 1280; confirm the tutorial sends no battle_ended to the hub (inspect payloads via ?sw=fake / __swFake); "1/3 houses untouched" label |

## Log — integrator (2026-12-16)

**Merged** (`--no-ff`, in order): smokefix b846cc7, camera1 ca7c7e8, rime1 d968582, readable1 3fae17e, onboard1 894b171, daily1 c4eccf3. Then three integration commits, gate green, pushed as 135b532.

**Conflicts**
- `src/render/index.ts` (readable1 vs camera1): readable1's `health.picked = sel?.unit` was kept. Its leftover aim-zoom call (`moved && aimTile → aim()`) was dropped, because camera1 removed the aim zoom.
- `src/main.ts` (daily1 vs onboard1): the title gets daily1's `dailyPlayed` / `dailyPlayedLabel` and onboard1's `metTutorial`-gated `onReplayTutorial`, so a fresh profile still sees no replay link.
- `src/scenes/battle.ts` (daily1 vs onboard1): onboard1's `openRetryStore` and daily1's `dailyPlayed` are both kept. `tagDaily` and `offerRetry` sit side by side. They auto-merged.

**Interaction fixes**
- `regions.test.ts` `WINNING_SEED`: both lanes moved it to route-1, and route-1 loses on the combined content (readable1's deploy plus onboard1's Millrace). It is now route-7, the first winner in a 0..299 search that follows the file's own procedure.
- **Picking** (input2 C1 and ux10 failed on the merge, and on readable1 alone): the-cut's new deploy puts a lit move tile (0,3) behind a rock (1,3) and Hesper. The ray entered the rock's side first, so the tap picked Hesper or dropped the selection. In `render/index.ts` `pick`, with a wright selected, a lit tile whose top the ray crosses now wins when the first column hit was entered through its side, meaning raised terrain. A visible tile top in front still wins. input2, tap4, board5, rime1 and qa all pass.
- onboard1's invariant still holds on the merged deploy: `flow-tutorial.test.ts` checks turn 1 threatens at most 1 house over 24 seeds, and `tutorial.test.ts` plays the scripted turn 1 on the new millrace deploy order.

**Dev pages and the hub (PM decision):** in a dev build, `installStormwatch` now picks by `?sw=`:
- `fake`: the local fake;
- `real`: the configured hub;
- anything else: the no-op.

Production is unchanged. The config tripwire is kept. `src/stormwatch/index.ts` exports `devHub(search): 'fake'|'real'|'off'`, with 3 unit tests in `config.test.ts`; without the fix, 2 of them fail. `discord.spec.ts` opts in with `?sw=real`, and its hub is still the fixture's stub.

**Gate** (`pnpm gate`): build ok; unit 961/961 in 94 files; e2e 224/224. The first run had a load flake in music.spec's boss render-budget ratio, which passed on the re-run.

**Ship**
- CI and Pages are green for 135b532.
- `pnpm smoke:live --expect 135b532` passes every check, including the offline network-first row and "Stormwatch on: all requests answered by the stub".

**Live hand-check** (Pages, 390×844 touch, hub origin routed to a stub, fresh profile). Screenshots are in the integrator's scratchpad, `integrate-launch1/01..08`.
- Start goes to Millrace. Turn 1's forecast reads "1 house hit".
- Picking Wren leaves the board where it was and shows the WREN tag.
- The Bolt preview puts "−2" on the target beetle's plate.
- I ended turns until the glass was empty, which took until turn 3. The loss panel shows "3 houses were hit on turn 3. End turn shows the count…", the practice copy, "Try this battle again" and Quit, with no End-run button. The retry goes back to deploy with 7/7.
- The hub heard only `run_begun`, with no `battle_ended`.

**Notes and follow-ups**
- The smoke stub's `/v1/events` reply has no `event_id` in its results, so the engine re-sends the batch on backoff. This only affects the stub; tidy it in smoke-live.mjs.
- Portrait leaves a large empty band above the board. This is D-030c-2, still undecided.
- The Millrace default deploy is three tiles on a diagonal, so Wren, Hesper and Osric overlap a little on screen. Every one is still visible.

## Integrator log, wave 2 (polish1 + portrait1), 2026-12-16

**Merges** (`--no-ff` into main): `132aa82` ws/polish1 (808c600), `4cb4fb1` ws/portrait1 (a3fb0c0), then `e6f333e` integration fixes and D-031.
- One conflict: `tests/e2e/tap4.spec.ts` header (both lanes rewrote the same doc bullets). Kept portrait1's per-viewport floor wording and polish1's "a pick never zooms or pans (D-030c)" line.
- portrait1 uses none of the BoardCamera aim methods polish1 removed (grep clean; it adds `cropKeep`/`cropTile` only).

**Interaction (a), stack.ts at portrait's pitch:** the dim stacked-deploy tiles were judged at the worst of 30–45°. At portrait's 62° a wright one row behind another (the only offset that ever stacks, (±1, ±1)) covers 0.03 of the rear one, against 0.50 at 30°, and the screenshots at 390×844 agree (the pair reads as two figures). The crop is only scale, so it changes nothing. Fix: `wrightCover/wrightsStack(a, b, pitch?)`, `crowdedOf(…, pitch?)`, `stackedPair(state, pitch?)` and `highlightOf(…, pitch?)` take the camera's shown pitch (`BoardCameraControl.pitch?`, from `BoardCamera.currentPitch`). Without a pitch, the old landscape rule holds. A rotation during deploy re-judges the dim tiles and the help line (`rejudgeStack` in battle.ts). Tests: stack.test.ts (62° clears, cover only falls as the pitch rises, no-pitch default) and battle-crowd.test.ts (crowded/stackedPair at 30° vs 62°).

**PM add-on, edge chevron:** `src/scenes/edge-hint.ts`. When a side corner tile (the diamond's left/right tip, `(0, h−1)` and `(w−1, 0)`) runs more than a sliver past a screen edge at zoom 1 and holds a unit, a house a Drowned threatens, or a lit tile, a 14×28 px parchment chevron (ink, not a light, `pointer-events: none`) sits on that edge at the tile's centre row. Checked every 6 frames. Tests: `edge-hint.test.ts` (4) and `tests/e2e/edge-hint.spec.ts` (portrait: none until Hesper is picked on seed 1, then a left chevron at the corner's y; landscape: never).

**Gate** (`pnpm gate`, no lock wrapper): build ok; unit 966/966 in 95 files; e2e 238/238, first run, no flakes.

**Ship:** CI and Pages green for e6f333e. `pnpm smoke:live --expect e6f333e` passes every check (5 hub requests, all answered by the stub; opulent-cat-636 never reached).

**Live hand-check** (Pages, fresh profile, touch, every non-Pages host aborted; the only one hit was the hub, so the six console errors are those aborts). Screenshots in the integrator's scratchpad `integrate-wave2/live-<vp>-01..05`.
- 390×844: Start goes to the first battle on e6f333e. The side corner tiles' centres sit on both screen edges (half-tiles); the corner tile measures ~51 px tall at the edge, i.e. 55.7 px across. Picking Wren leaves the board where it was (top vertex at the same pixel). Rotating to landscape: no overflows, nothing replays.
- 360×780: same; corner tile ~47 px tall at the edge (51.4 across).
- No chevron applies on the live first battle (both corners empty, and its deploy tiles are inland). The chevron was checked on the dev server instead (seed 1, Hesper picked): `dev-chevron-390x844*.png`.

**Notes**
- The chevron is limited to the two corner tiles, as briefed. The four neighbours of each also lose their outer edge to the crop, but their centres and most of their tops stay on screen.
- On a fresh profile the tutorial line outranks the deploy help line, so a first-timer never reads the "Dim tiles…" text. The dim tiles still draw.

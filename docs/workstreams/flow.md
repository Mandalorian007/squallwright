# flow: run structure, retry, stars, auto-deploy (D-032)

Branch `ws/flow`, port 5492. Read `../vision-casual.md` and `_casual.md`.

## Do

1. **7 fights:** set `battles: 1` in every region (regions.json, the battles field only). Make sure the run map, progress dots and copy follow.
2. **Lost battle → Try again, unlimited.** Generalise `src/game/retry.ts`: snapshot the hearts and state at battle start, and offer "Try again" (primary, gold) or "Give up run" (quiet) on every loss. Retries send nothing to the hub; the existing retry rule already says so. The tutorial keeps its own unlimited retry.
3. **Stars:** record stars per battle in the run state or save. Show them on the battle-won screen, the run map and the run-end summary. Use core's `starsFor` (stub `0→3, 1→2, else 1` until it lands). Pass stars to the Daily share grid.
4. **Auto-deploy:** the battle scene skips the deploy phase and opens on turn 1, with the wrights placed by core's `autoDeploy` (stub with the map's deploy tiles in order until merged). Remove the Begin button flow.
5. **Save migration:** old saves (7-glass, 10-fight runs) load safely. Either convert them or end them gracefully with a message.
6. **Stormwatch:** check `src/stormwatch/**` achievements and events for references to removed things (Draft, Fog, Calm, rewinds, glass 7, battle counts). Adjust the triggers so every achievement stays reachable. Keep the event shapes the hub expects. Do not contact the hub.
7. **Daily:** it uses the new rules and also gives stars.

## Log

**Landed (ws/flow), 2026-12-18.** Gate: `pnpm check` green (96 files, 969 tests; lint has 2 old warnings in hud.ts), `pnpm build` green with check-dist ok. e2e was not run, as the brief said.

1. **7 fights.** The three free regions in regions.json now have `battles: 1`, plus the Bay boss: 3×2+1. The strip, pips and "battle N of M" come from the content, so they follow without code changes. Content and run tests that pinned 2 battles and 10 wins were updated (index, regions, battle, run/view).
2. **Try again.**
   - `src/game/retry.ts` was rewritten. `RetryOffer` is now `'tutorial' | 'always' | null`; **'once' is removed**, and so are `retryUsed` and `spendRetry`.
   - The retry slot (still version 1) keeps the battle's first start state, keyed `seed/region/battleIndex` (`keepStart`, `startOf`, `forgetStart`), so a reload still restarts from the real start with its starting hearts.
   - Lost attempts send nothing to the hub. Their play seconds are added to the slot (`addRetrySeconds`) and counted in the battle's eventual `battle_ended`, which keeps run play time honest for the hub's 600 s floor.
   - "Give up run" ends the run as before: it reports, then forgets the start.
3. **Stars.**
   - Stars are stored on the run state as an optional `run.stars: {region, battle, stars}[]` (`src/game/stars.ts`, type `StarredRun`). They are not added to core's `RunState` type. `cloneGame` keeps them.
   - They are recorded in the battle scene on a win, and the best result per battle is kept.
   - They appear on the reward screen (`.sw-stars--big`, testid `run-stars-won`), the region markers (`.sw-stars--map`, `run-region-stars-<id>`), the strip tally (`.sw-stars-tally`, `run-star-tally`), pips (`data-stars`) and the run end (`.sw-stars-sum`, `run-stars`).
   - The styles are injected by run/flow.ts (`#sw-run-stars`). skin's styles.ts was not touched.
4. **Auto-deploy.** `deployed(rules, state)` in the new `src/game/casual.ts` confirms the deploy at scene entry (wrights stay on the first deploy tiles). The deploy help line, the rejudging and the Begin flow are gone from battle.ts.
5. **Save migration.** `src/game/save-migration-casual.ts` runs once at boot from `main.ts`. It raises glassMax to the new rules' max, adds the difference to glass, and trims each region's drawn maps to `battles + 1`, keeping the battle in hand. It has tests.
6. **Stormwatch.** The client has no achievement triggers; they live in the hub manifest. The event shapes are unchanged. Every achievement is still reachable: first_win, the three region bosses, every_lamp (boss won with houses_lost 0), daily, and engine. `run_xp` needs `battles_won ≥ 3`, which a 7-fight run still reaches. **Risk for the PM:** with 7 fights, a won run may fall under the hub's `play_seconds ≥ 600` plausibility floor, so the Engine achievement and the Almanac would not be granted. Retried seconds now count toward it, but a fast clean run could still fall short. That is a hub-side change; I did not contact the hub.
7. **Daily.** It uses the same rules and auto-deploy. `DailyResult.stars` is set, best results rank stars after won, the card shows `.swdc__stars` (testid `daily-stars`), and the share line adds ★★☆ on a win. The share text says "Hearts" and "Out of hearts".

**Swap points (integrator):** `src/game/casual.ts` holds the stubs `starsFor` (0→3, 1→2, else 1) and `deployed` (confirmDeploy). When ws/core lands, re-export core's `starsFor` and wrap `autoDeploy` there; nothing else imports the stubs directly.

**Hooks in other lanes' files:**
- `src/ui/words.ts`: the loss panel's 'once' branch became 'always'. It adds `RETRY_LABEL = 'Try again'` and the new `GIVE_UP_LABEL = 'Give up run'`.
- `src/ui/words.test.ts` and `src/ui/hud.test.ts`: updated to match.
- `src/ui/hud.ts`: comments only.
- `src/main.ts`: the one `migrateCasualSave(...)` call after `openSave()`.

**Gaps:**
- No screenshots or hand play yet; this was unit-tested only.
- The "Try again" button's gold look relies on hud's existing primary style; it was not checked visually.
- `view.test.ts` still pins "+2 mend on a clean win", which is core's rule.

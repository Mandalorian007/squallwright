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

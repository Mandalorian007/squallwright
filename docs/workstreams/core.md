# core: casual rules and numbers (D-032)

Branch `ws/core`, port 5491. Read `../vision-casual.md`, `_casual.md` and `../research/casual-audit.md` and `casual-numbers.md` (the lever table).

## Do

1. **Hearts:** GLASS_MAX 10; a win heals +2, a clean win +3. Add `starsFor(housesHit)`.
2. **Move and act in any order.** Each wright gets one move and one ability per turn. Previews and legality must follow.
3. **Undo anything this turn**, step by step back to the turn's start, abilities included. Restart turn is unlimited. The battle `rewinds` limit goes away.
4. **Lightning never damages wrights** (Grounded is the default rule). Houses still take friendly fire. Retire or repurpose the Grounded upgrade; edit upgrades.json.
5. **Wright abilities +1 damage.**
6. **Osric: Gust only.** Remove Draft from his kit (data first; dead code can stay if it's cheap to keep).
7. **Weather decks:** Rain, Gust and Frost in every region; one Squall card in the Bay only; no Fog and no Calm.
8. **Enemy pools:** no Siphon. Remove mire and slide sources from play.
9. **Bosses:** one readable rule each, tuned so the novice bot wins ≥90% of each boss.
10. **`autoDeploy(state)`:** deterministic, puts the wrights on sensible deploy tiles. The battle can begin at turn 1. Expose it for the flow lane.
11. **`suggestAction(state)`** from the bot, under 50 ms, for the help lane's Hint.
12. **Re-tune with `pnpm balance` and the casual and clueless bots** (see `/private/tmp/claude-501/s/891306163803/scratchpad/casual-sim/casual-sim.ts` for how they were built; port the useful ones into `scripts/` if cheap). Targets are in the vision. Report the final table in your Log.
13. Update `docs/rules.md` to the new truth, the situation fixtures, and the rules unit tests (the preview equals result tests must stay and pass).

## Log

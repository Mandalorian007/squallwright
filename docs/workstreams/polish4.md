# polish4: cards, button words, refusals, the run's end (critic3 #3, #8, #9, #10)

Row in docs/workstreams/_refine4.md. Port 5523.

## Log

- **#3 Weather card on its own turn** (src/ui/intro-card.ts): the current weather's card is queued ahead of unit cards and sits outside the one-card-per-turn rule. It chains right after a boss card closes on the same turn. Queued cards whose weather or unit has gone are dropped, and they are due again when it comes back. Unit tests cover this; I did not check the timing on screen.
- **#8 "Walk first" is gone** (src/ui/hud.ts): Rime with no foe in reach reads **Use here**. With nothing in line but a move left, the chip reads **After move**, and the help says "use it after a move" or "move, or use it here".
- **#9 Refusals lead with the rule** (`refusalLine` in src/ui/words.ts): "Out of line: Bolt goes in straight lines.", "Too far: Bolt reaches 1-4 tiles.", "The Engine can't be frozen.", and so on. Hooks outside my row:
  - src/scenes/battle.ts `reachNote` calls `refusalLine`. The range includes Long Reach.
  - src/scenes/battle-model.ts: Rime reports "can't be frozen" for freezable:false defs.
- **#10 The run's end** (src/scenes/run/flow.ts and styles.ts):
  - The guild-page link is gone from the mid-run boss reward. The last page still sits on the won screen.
  - The upgrade screen shows **Keep the core** only when a later region exists; otherwise its footer says "spend the core now".
  - The won screen opens with a beat. `celebrate()` throws confetti scaled to the stars, and the three heroes pop in. Stats and buttons fade in after 2.6 s, or on the first tap. The portraits are hidden below 460 px of height.
  - The strip drops the core count once the run is over.
  - The Discord end card now sits under the stats in the centre, not in the foot. I checked this with `sw=fake`.
- src/scenes/dev/run.ts: the `page` jump no longer clicks the removed link.
- e2e specs edited: rime1, input2 (refusal text), run-flow (no read-page link, keep hidden at the last region, heroes, no cores at the end), runwire (no read-page link on the reward).
- Gaps:
  - The "On stripes" chip wrap is in src/ui/carnival.ts, outside my row.
  - I did not build a bay-draining animation.
  - I did not run discord.spec, because it uses the real hub.

# death7: enemy attacks, deaths, bosses (wave 7 "Stormlit")

Brief: docs/workstreams/_vibe7.md. Spec: docs/research/feel7-combat.md §2(c) (C1–C3). Builds on impact7's hook (`src/render/impact.ts`). Nothing new here does hit-stop or kick itself.

## What changed

- **Three deaths (C1).** Playback works out how each unit died from its event group, with no rules change.
  - **Shattered**: a thaw with cause `shatter`, or damage with mod `shatter`. The body goes two frames after the white flash. fx throws 10 big chunks of 0.20–0.27 tile, a third of them tide-blue so they stay visible under a bolt's glare. It adds glints and a frost film that lasts 1.5 s.
  - **Sunk** (the default): over 0.5 s the body slumps to a 0.6 squat, spins 2.5π and sinks while it fades. fx adds a brine whirl that spirals in, a ring, and a bubble pop.
  - **Blown off** (`fall`): the body flies in a ballistic arc 1.2 tiles out past the edge, the way it was last pushed, tumbling 3π. It drops to the sea and the fx splash lands at that far spot. A fall into a hole inside the board drops straight down.
  - The rules send a `death` after a `fall`. That death now adds no die anim, because that anim had brought the body back to hover over the water. It adds no sunk fx either.
  - New units API: `units.deathPose(id, tumble, squat)`. UnitView has new fields `spin`, `tumble` and `squat`.
- **Enemy wind-up (C2).**
  - Every attack first plays a tell flash and the `act` pose.
  - A melee attacker also rears back and lunges toward its target. The blow lands `ATTACK_LEAD` = 0.12 s into the beat.
  - The house shake, the fx and the audio (`MELEE_LEAD`) all wait for that lead. The house shake is shortened by the same amount, so the beat is no longer than before (tested: ≤ 0.58 s).
  - A house hit adds roof chunks and a burst of sparks to the existing jolt and lamp flicker.
  - Audio (after merging audio7): `ATTACK_LEAD` in `src/audio/cues.ts` is now 0.12, matching the render rear. The Drowned's growl plays at the claw, and a melee attack's sound waits for the lunge. The group's other cues wait `MELEE_LEAD` (= `ATTACK_LEAD`). A blow's thump comes from `Playback.fire`, so it already lands on the deferred impact frame.
  - Non-melee attacks get a 0.2 s minimum on the board because of the tell anim. pace7 should take a look.
- **Bosses (C3).**
  - `isBossUnit` covers 2-tile bosses and the size-1 region bosses by def (Dredger, Anchor, Singer). Before this, the mill-dam Dredger got a beetle's death and no boss stop.
  - A boss death is a 1.4 s collapse. The body recoils, sinks 1.2 tiles while turning, and shudders. impact gets `hit({boss:true})` plus two extra kicks at +0.18 s and +0.36 s.
  - fx: three bursts, then a governed sky sheet, a coin burst, and three widening whirl waves.
- **The battle's end is its own beat.** `battleWon` and `battleLost` now open a beat in `fx/beats.ts`, so the result panel waits until the last death has played. Before this, the boss collapse and the blown-off arc played under the result card.
- **Push direction across beats.** A push and its fall are usually separate beats. Playback `pushes` and fx `pushDir` now last for the whole dispatch and are cleared when the queue settles. Before this, a blown-off unit dropped straight down at the edge.
- **SUNK! nudge** (impact7's gap): when a live wright stands on a tile just above on screen, the stamp moves up and to the right by 0.35 tiles.
- **Reduced motion**: no spin, tumble, arc, kicks or flash. Every death still sinks or fades and every stamp still shows.
- **onboard1 scissor flake**: `src/game/boot/clamp-rects.ts` (`clampPassRects()`, installed in main.ts next to `quietWarmDraws`).
  - Render passes remember the size of their attachment. `setScissorRect` and `setViewport` clamp a rect that falls outside it, which is the stale 390×844 rect drawn into a 667×375 target in the frame after a rotate. Rects that fit pass through untouched.
  - Tested in `clamp-rects.test.ts`.
  - The engine's root cause (a view rect one frame stale after a resize) is not fixed, only guarded.

## Shots

Shots are in `docs/research/shots-vibe7/death7/`, made with `node scripts/repro/death7-shots.mjs [name]`. That script needs the dev server on :5568, stubs the hub, and with `SNAP=1` also writes `*-snaps.jpg`.

- Files: `*-25fps.jpg` (full), `*-zoom.jpg` (board crop), `*-crop.jpg` (full-res crop around the kill), `*-snaps.jpg` (timed screenshots, about 7–10 fps).
- Playwright's recorded video drops most frames while the GPU is busy, so the 25 fps sheets squash the action. The snaps show the real timing.
- What the snaps show: the blown-off beetle arcs out over the sea and splashes, and the card opens at about 1.4 s. The Dredger's collapse and whirl play before "The Dredger is down!". The shatter's blue chunks show next to the kill tile.
- The shattered case puts its Drowned into frozen, 1-hp state in the page (`prep`), so the ice block itself isn't drawn. The boss-death cases set the boss's hp to 1 the same way.
- `the-eye` (Maelstrom) had no killing line within 2 actions, so it was not filmed.

## Gate

See the hand-back for the e2e results.

- `pnpm check` passed: 1089 tests.
- `pnpm build` passed.
- One `pnpm check` run failed in `assist.rough5`. That test also passes on its own, with and without this change, so it looks load-flaky.

## Gaps

- Not done from the spec:
  - slow-mo on the boss's last hit
  - the glass pip flying to the HUD
  - the heart pip flying to the portrait
  - the one-frame crack overlay on a boss hit
  - the music cut on a boss death. audio7's `boss.fall` blow does fire on the boss death impact, because `isBossUnit` now marks the Dredger and the other region bosses, so `boss.hit` and `boss.fall` reach them too.
- Enemy hitting a hero: the shots were looked at only at sheet scale. The lunge and hit read, but nobody has tuned them by eye at full res.
- Shatter chunks are fast at the snap rate. Worth a hand look on a phone.

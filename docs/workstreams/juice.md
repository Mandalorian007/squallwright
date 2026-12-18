# juice: feedback and celebration (D-032)

Branch `ws/juice`, port 5495. Read `../vision-casual.md` (Add: Juice), `_casual.md` and `../research/casual-visual.md` (the feedback list).

## Do

1. **Floating damage numbers** on hits (`-2`). Use a new `src/render/floaters.ts` pinned via the camera like `health.ts` (DOM, pooled, no per-frame allocations).
2. **Callouts:**
   - "SUNK!" on a kill
   - "COMBO!" when one action kills 2 or more, or an enemy hits an enemy
   - "SAVED!" over a house a Drowned aimed at that ends up unhurt at resolution
   - "BUMP!" on collisions
3. **Hit-stop** (about 60 ms) and a small screen shake on kills; flash on hit. Use the existing playback tracks.
4. **Turn ribbon** sweeping across: "Your turn", then "The Drowned move".
5. **Selection hop** when a wright is picked; a soft idle bob.
6. **Victory:** stars and confetti burst (fx particles). **Loss:** a gentle rain-out, never harsh.
7. **Audio stings** for kill, saved, win and star (procedural, in `src/audio/**`, short).
8. **Respect `prefers-reduced-motion`:** keep the numbers, drop the shake and confetti.

Expose small functions (for example `celebrate(stars)` and `ribbon(text)`) so skin and flow can call them; document them in the Log.

## Log

### 2026-12-18 (juice, branch ws/juice)

Every item in the brief is now implemented. Battle feel is automatic: playback, fx and audio react to the events, and no other lane needs to change anything. The win and loss screens need one call from flow or skin.

**Exposed, for skin, flow and words4**

`src/render/floaters.ts`:
- `celebrate(stars, { starsEl?, of = 3, doc? })`: on a win. Fires confetti cannons, `sting.win` and one rising `sting.star` per star. If you pass `starsEl`, it also stamps the stars into it (`.sw-stars > b[data-on]`). Under reduced motion it skips the confetti but keeps the stars and sounds.
- `rainOut(doc?)`: on a loss. A soft dim, falling streaks and `sting.rain`.
- `ribbon(text, tone = 'you' | 'foe' | 'gold', ms = 1100)`: a banner that sweeps across the battle. Playback already shows "Your turn" and "The Drowned move" from step events.
- `shakeScreen(big)`: shakes the board canvas only, never the HUD. It does nothing under reduced motion.
- `stampStars(el, stars, of, reduced)`: the star row alone.
- `class Floaters`: the per-battle layer, built in `src/render/index.ts`. It has `pop(kind, word, x, y, h?, delay?)`.
- `JUICE_COLORS`.

`src/render/playback.ts`:
- `JUICE_WORDS`: the callout and ribbon words SUNK!, COMBO!, SAVED!, BUMP!, "Your turn" and "The Drowned move". words4 can rewrite them here.
- `HIT_STOP` (0.06 s) and `RIBBON_HOLD` (0.7 s).

`src/audio/stings.ts` (re-exported from `src/audio`):
- `sting(name, delay?, rate?)` and `bindStings(fn)`.
- The bank's new `stings` group has `sting.kill`, `sting.combo`, `sting.saved`, `sting.star`, `sting.win` and `sting.rain`. All are on the sfx bus.
- `cues.ts` plays kill and combo stings from the events.

**New CSS classes.** No class or data-* hook was renamed.
- `.sw-juice`: the layer under ui `layout`.
- `.sw-pop[data-k=dmg|hurt|heal|sunk|combo|saved|bump] > span`: floating numbers and callouts.
- `.sw-ribbon[data-tone] > span`: the turn banner.
- `.sw-party`: the fixed confetti and rain overlay.
- `.sw-stars > b[data-on]`: the star row.

**Hooks in world's `src/render/index.ts`**
- Builds `Floaters` on `ctx.ui.layers.layout`, projecting through `cam.toScreen`.
- Sets `juice.shakeTarget` to the canvas.
- Sets `playback.juice` and `playback.board`.
- Passes the reduced-motion flag through `setMotion`.
- Calls `juice.update` and `juice.frame` each frame, and `juice.dispose` on teardown.
- `select()` calls `playback.hop(unit)` when the picked wright changes.

**Health.** `typedOf` and `Typed` are now exported from `src/render/health.ts`.

**Behaviour**
- Damage pops `-N`: red over a wright, gold over a Drowned.
- A Drowned's death pops SUNK!, triggers about 60 ms of hit-stop and a canvas shake, and bursts gold sparks in fx.
- A second kill in one action pops COMBO!, and later kills pop `COMBO ×N`. An enemy hitting an enemy also pops COMBO!.
- SAVED! pops over each house that sat under a Drowned intent at the player step and took no hit by surface, roundEnd or win.
- Wrights get a selection hop and an idle bob.
- Pops are pooled (24) and their keyframes are module constants. A still frame writes nothing, and a test checks this.

**Gaps and notes**
- The skin/hud step banner may now repeat the turn ribbon. Keep one of them.
- The idle bob moves health plates slightly each frame through typed-OM writes. This adds DOM writes but no allocations.
- There are no barks and no ring pulse. The hit flash is the existing unit flash.
- Not viewed in a headed browser. My headless attempt opened the title screen, not the battle scene, and sent a CORS preflight to the real hub even with `?sw=fake`. I stopped there, and someone should look into that dev-server behaviour.

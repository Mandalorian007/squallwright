# feel7: combat feel audit and implementation spec (wave 7, "Stormlit")

Lane feel7, 2026-12-20. Brief: docs/archive/workstreams/_vibe7.md (owner: "combat feel seem off").
Method: dev server, headless Chromium with WebGPU, 390×844 touch, DPR 2, hub stubbed. The real battle scene ran on the nine rules situations (`?scene=battle&situation=N`), with actions dispatched through `__sw.battle`. Each run was recorded as Playwright video at 25 fps and cut into frame sheets with ffmpeg. Timings come from `history()` (playback seconds per action) and from the code: `src/render/playback.ts`, `src/fx/*`, `src/render/floaters.ts`, `src/audio/cues.ts`, `src/scenes/event-queue.ts`.

Key frames are in `docs/research/shots-vibe7/feel7/`:

| File | What it shows |
|---|---|
| `01-bolt-kill-25fps.jpg` | Bolt on a beetle (situation 1), 18 frames at 40 ms. Frames 1–10 show no change on screen, frame 11 is the impact. |
| `02-bolt-impact-overshoot.jpg` | Impact +80 ms, +250 ms, +550 ms at full size. The bolt runs ~110 px past the target down to the board edge, and SUNK! lands over Wren, not over the beetle. |
| `03-rime-freeze-25fps.jpg` | Rime kill (situation 3). The freeze is a faint white speckle on a ~26 px beetle. |
| `04-enemy-turn-10fps.jpg` | A full enemy turn, 3.6 s: six banners/ribbons one after another. |
| `05-gust-bump-kill-25fps.jpg` | Gust into a bump kill (situation 6). For ~0.5 s nothing visible happens, then the target moves a few px and −2 and SUNK! pop up. |

Not captured (limits, stated plainly):
- **Upgrades.** No upgrade variant was captured, because they need a run state and the situation probe only dispatches legal actions. I read the code instead. None of the six upgrades has its own VFX: Arc only sets `jump` on the chain arc; Headwind adds a second 0.15 s push step; Crosswind, Splinter and Glacier add more of the same events.
- **Boss and weather.** The boss map recording (`?scene=maps&map=mill-dam`) was cut short when the dev server restarted, and the `?scene=fx` sweep was killed by the same reload. Boss hit/death and the Rain/Wind/Frost/Squall resolves below are audited from code only.

## 1. What we do now vs what it should be

Phone-scale numbers: the board is about 380 px wide on a 390 px screen. A one-tile Drowned is ~24–28 px tall and a wright ~30 px. A tile is ~47 px wide.

| Moment | Now (measured / code) | Problem | Should be |
|---|---|---|---|
| Tap → impact (Bolt) | Second tap → `cast` group. Audio plays `bolt.charge` and holds 0.30 s, but **nothing changes on screen** (01, frames 1–10). Then the strike: grow 80 ms, fade 300 ms. | 300 ms of dead air with no visual. The anticipation slot exists but only the ear gets it. | 0–180 ms wind-up on the caster and target, impact at ~200 ms. Total tap→impact ≤ 220 ms. |
| Bolt stroke | Engine `Lightning`, width 0.16 world (~4 px), sky flash = 1 full-screen frame wash. | The stroke runs ~110 px **past** the target to the board edge (02), so it reads as missing. There's no ground contact, and the wash hides the hit instead of framing it. | The stroke ends on the target's top. Add a contact star + ring + scorch decal at the target, and a 2-frame localised flash, not a full-screen one. |
| Hit-stop | 60 ms, **kills only** (`HIT_STOP`, max 3 per group). Non-lethal hits and bumps get none. | The blow that matters most (the first hit) has no weight. 60 ms is about 4 frames, below what players notice. | On every damaging hit, scaled by damage: 1→50, 2→70, 3→90, kill +30, boss +60 ms. Cap 250 ms per group. |
| Target reaction | `jolt` pose curve (1−k)², 0.3 s. No white flash, no squash. | At 26 px the jolt is invisible in the frames. | White flash 1.0 over 0 ms → 0 over 120 ms, squash 1.25×0.78 → 0.92×1.1 → 1 over 180 ms, knock 0.12 tile away from the source. |
| Screen shake | CSS `translate` on the **canvas element**, 7 px, 240 ms, on every kill (`floaters.shake`). | It's the same for a beetle and a boss. A CSS shake moves the canvas edges and HUD-aligned pops, and it reads as jitter rather than a punch. | A camera kick in world/view space: directional, 3–14 px by damage, one overshoot, 120–220 ms. |
| Damage number | `-N` 34 px white, rises 46 px over 0.9 s, starts at scale 0.2 → 1.3. SUNK! 46 px gold at head+0.3 tile. | Same size for 1 and 5 damage. SUNK! anchors high enough to sit on the next unit up (02). | Size by damage (30/38/46 px), with a 60 ms freeze in sync with hit-stop, then the pop. SUNK! is anchored on the victim with collision nudge. |
| Gust | Push 0.15 s/tile smoothstep, no overshoot. Gale streaks 0.018 world thick (~1 px) at alpha 0.25–0.5. Cast sound only. | **Invisible** on a phone (05, also critic5). Knockback has no weight. | A visible wind wedge down the lane (150 ms), push with ease-out-back overshoot, dust on landing, a slam on bump. |
| Bump | sin 0.28-tile lurch 0.2 s, puff + 5 chips, BUMP! 26 px. | No stop, no kick. It's the main Osric payoff and it reads as a nudge. | Hit-stop 80 ms, kick toward the wall, crack decal on rock/house, BUMP! 34 px. |
| Rime | Cast sound = `undo.whoosh` at 0.75 rate (no own cast). Freeze = overlay + 10 shards. | It sounds like undo and looks like a speckle (03). | A frost lance from Hesper (120 ms), the ice block grows over 160 ms with a white flash, plus a crystal chime. |
| Shatter | `thaw` cause shatter: 26 shards at speed 2.4, `ice.shatter` sfx. Then the generic death fade. | The shatter is small and shares the death fade. | 6–8 big chunks + 20 glints, hit-stop 110 ms, a 2-frame white frame on the unit, an ice decal left for 1.5 s. |
| Drowned death | Every way (bolt, shatter, bump, eaten) → alpha fade + sink 0.3 tile over 0.4 s, gold coin burst, brine film. Fall: drops to sea 0.45 s + splash. | Deaths don't say *how* they died. | Three distinct deaths: sunk (whirl-down), shattered (burst), blown off (tumble arc off the edge + far splash). Specs in §2c. |
| Enemy attack on house | 0.5 s mesh shake 0.05 amplitude, chips + puff, `house.hit` + glass clink, music duck. | OK on sound. Visually the house is ~30 px and the attacker gets no wind-up. | 150 ms attacker lunge/telegraph flash → impact with roof chunks + a cracked-glass pip flying to the HUD glass meter. |
| Enemy attack on hero | `damage` → `hurt` pop (red 34 px) + jolt. | The same small read as a hit on a Drowned. | Red rim-flash on the hero, 90 ms hit-stop, a camera kick, and a heart icon chipping off toward the HUD. |
| Boss hit / death | Same paths. Death particles ×2, `maelstrom.groan`, ducking. `bossPhase` 1.2 s. | A boss kill is a big beetle kill. | Boss hit-stop 150 ms. Death: 1.2 s set piece (slow-mo 0.3× for 400 ms, three staggered bursts, sinking whirlpool, music cut + sting). |
| Weather resolve | Rain/Gust/Frost 0.55 s, Fog/Calm 0.6 s, Squall 0.25 s + its strikes (fx durations). Calm still spends 0.6 s. | Calm costs 0.6 s for nothing. Bands are low contrast at phone scale. | Calm 0 s. Each band sweeps in 80 ms per tile with a weather-coloured edge and affected units get a tinted flash. |
| Turn pacing | Player bolt kill 1.07 s; triple-chain kill 2.43 s. Enemy turn 1.3–3.6 s (`history()`), with 6 serial banners (04). Ribbon hold 0.7 s. Speed 1×/2× exists, skip exists. | The enemy turn is long and its rhythm is flat: equal beats, banner after banner. | Enemy turn ≤ 1.8 s at 1×. Merge banners into one strip. Each attacker gets 120 ms telegraph + impact, with 80 ms between attackers. |

What already works (keep): audio layering is good (charge → crack → delayed thunder, kill sting rising 2 semitones per kill, combo sting, music ducking). The kill coin-burst, SUNK!/COMBO! words, chain arcs and the sky flash governor (WCAG 2.3.1) also work.

## 2. Spec by lane

Shared rules for every item:
- **Pooling.** Everything goes through the existing pooled `Particles`, the instance batches (glow/soft/sheen) and the `Floaters` pop pool. No new draw calls except where an item says so.
- **Per-group budget.** ≤ 2 ms CPU in `fx.update+render` on a mid phone. ≤ 400 live particles. `effectScale` (budget.ts) still scales counts.
- **Reduced motion** (`motionScale()===0` / `Playback.reduced`): no shake/kick/squash/slow-mo/hit-stop, no white or sky flashes. Keep colour changes, numbers, words, decals and sounds.
- **Durations.** Every new beat length goes into `fx/durations.ts` or `Playback.play`'s return value, so `EventQueue` waits for it.

### (a) Impact core — `src/render/playback.ts`, `src/render/camera.ts`, `src/render/floaters.ts`, `src/render/units/*`

**A1. Hit-stop on every hit, scaled.** Replace the kill-only `HIT_STOP = 0.06`. `stopAt` fires on every `damage` with amount > 0 and on every `bump`, holding `hitStop(e)`:
- Damage: 1 → 50 ms, 2 → 70 ms, ≥3 → 90 ms.
- +30 ms if the hit kills. Bump: 80 ms. Shatter: 110 ms.
- Boss target: +60 ms. Hero hurt: 90 ms.
- Groups sum stops, capped at 250 ms (`MAX_STOPS` → time cap). Chains: only the first hit gets the full stop, later depths get 40 ms.

The fx layer must freeze as well: `fx.update(dt)` takes the same held dt. Add `Playback.heldFor(dt)` and have the scene pass the same `dt'` to fx, so sparks and bolts freeze with the board. Audio is *not* held: the impact sound lands on the first frame of the stop. Cost: none. Reduced motion: stops are 0.

**A2. Target flash + squash.**
- New `UnitView.flash` (0..1) and `UnitView.squash` (0..1 clock).
- On a hit, set flash = 1 and decay over 120 ms (linear after a 1-frame hold at full).
- The unit shader/material adds `mix(color, white, flash*0.85)`. Implement it as an emissive add in the units' material uniform per instance (units/build.ts already packs per-instance glow; add one float).
- Squash keys over 180 ms: 0 ms (1.25, 0.78) → 70 ms (0.92, 1.10) → 180 ms (1, 1). Apply as a root-joint scale in `pose.ts` after the kind's animator.
- Hero hurt: flash colour = threat red. Frozen target: flash colour = rime white-blue.

Cost: one float per instance, no draws. Reduced motion: flash at 0.5 max for 1 frame → keep a 200 ms colour tint instead (information stays). No squash.

**A3. Camera kick, not a CSS shake.**
- Remove `Floaters.shake`'s `canvas.animate` (it moves the whole canvas and the pops' frame of reference).
- Add `camera.kick(dirX, dirY, px, ms)` in view space: offset = dir·px·e^(−t/τ)·cos(2πt/period), one overshoot. Period = ms × 0.8, τ = ms / 3.
- Magnitude: 1 dmg 3 px, 2 dmg 5 px, 3+ 7 px, kill +3 px, bump 6 px along the push dir, house hit 5 px, hero hurt 6 px, boss hit 10 px, boss death 14 px.
- Durations 120–220 ms. Direction = from source to target, projected to screen.
- Several kicks in a group: take the max, don't sum.

Files: camera.ts (an additive `kickX/kickY` on the pan, outside the ease), playback.ts (call it at the stop). Reduced motion: none.

**A4. Damage numbers that hit.**
- Size by amount: 1 → 30 px, 2 → 36 px, 3+ → 44 px; kill numbers turn gold-tinted.
- The pop *holds at scale 1.35* through the hit-stop, then springs to 1 (the existing RISE keyframes shifted by the stop length). Pass the stop as `delay` already supported by `pop(..., dt0)`.
- SUNK!: anchor at the victim's head + 0.15 tile, not +0.3. Then run the existing layout clamp with a neighbour check: if a wright stands on the tile above, nudge the pop sideways by 0.5 tile.

Files: floaters.ts (sizes in CSS + `POP_BOX`), playback.ts (`headOf` offsets). Reduced motion: no scale/rise (already handled).

**A5. Knockback weight.** `step` anims use ease-out-back (overshoot 1.12, so the unit slides ~6% past and settles) over 0.17 s/tile instead of smoothstep 0.15. Add a 1-frame lean (pitch 10° away from the push) via the hit pose. Landing → dust puff (existing `puff`, 6 motes) + a 40 ms micro-stop. Files: playback.ts `apply('step')`, fx `push()`. Reduced motion: linear 0.15 s, no lean.

### (b) Per-ability VFX — `src/fx/index.ts` (+ `bolts.ts`, `arcs.ts`, `overlays.ts`), `src/fx/durations.ts`

Shared timeline for every hero action, measured from the confirm tap:
- **Anticipation** 0–180 ms, on the caster and the target.
- **Impact** at 180–200 ms.
- **Follow-through** 200–700 ms. Input unlocks at impact + stop + 250 ms, and the rest fades under the next action.

`cast` returns 0.18 s from fx (currently 0). Audio's `hold(0.3)` for bolt drops to 0.18 so sound and sight agree.

Colours are weather-tinted. Take the base from `C.charge` / `C.gale` / `C.rime`, and lerp 25% toward the current card's tint: Rain → teal, Wind → pale grey-green, Frost → ice white, Squall → violet-white. Use the card `storm.ts` already holds.

**B1. Bolt (Wren).**
- **Anticipation, 0–180 ms.**
  - Wren's charge glow ramps 1→3 (existing per-instance glow).
  - 4 small arcs crawl over her (`arcs.add` around her, 60 ms apart).
  - A target reticle (sheen ring, 0.9 tile) shrinks to 0.5 tile.
  - The sky dims 15% (`mix.gloom`) — this is the "breath in".
- **Impact, 180 ms.**
  - Stroke width 0.16 → 0.30 world (~8 px core) + a halo pass at 2× width, alpha 0.35.
  - **Fix the endpoint:** the stroke ends at the target's top `space.topY`. Check the engine `Lightning` fork/segment generation — the frame shows the main channel continuing ~110 px below the target.
  - Contact star: 1 glow quad 1.4 tile, 1 frame full, then out over 90 ms.
  - Ring 0.5 → 1.1 tile over 160 ms.
  - Sparks 18 → 24, with speed 2.6 → 3.4.
  - The sky flash becomes a *local* bloom (light at the target, strength 8, 120 ms). Keep the full-screen wash only for kills of 3+ or the boss, through the same governor.
- **Follow-through, 200–700 ms.**
  - Scorch decal (dark star, sheen batch, 0.8 tile) fades over 1.5 s.
  - Smoke wisp: 4 soft particles rising.
  - A thunder roll is already in audio.
- **Chain.** Each depth starts 70 ms after the last (now 0.1 s group). Each arc does a 40 ms bright frame → 120 ms fade, its own mini contact star (0.8 tile) and the A1 40 ms stop. Arc thickness ≥ 4 px on screen.
- **Upgrades.**
  - Arc (gap jump): the jumping arc rises 0.6 tile higher and leaves 6 hanging sparks in the gap.
  - Long reach: past 4 tiles the stroke comes in at a slant from Wren's side of the sky.

Perf: same pool of 4 Lightning, +~40 particles, +3 sheen quads. Reduced motion: no dim, no star flash, keep the stroke and ring.

**B2. Gust (Osric).**
- **Anticipation, 0–150 ms.** Osric leans back 12° (act pose). A swirl of 8 gale motes draws into his hands. The target lane gets a pale wedge (sheen quad, tile-wide, alpha 0.25) that pulls toward him.
- **Impact, 150 ms.** A **wind wedge**: one sheen strip 1 tile wide, length = push distance + 1, alpha 0.55 → 0 over 180 ms, scrolling streak texture (UV offset). Plus 10 streaks of thickness 0.05 world (~3 px, up from 0.018) at alpha 0.7. Then the push uses A5 overshoot.
- **Follow-through.** Dust at landing. Grass/reeds on the passed tiles flatten (a terrain-wobble uniform if one exists; otherwise skip).
- Push **into water**: a splash at 150 ms + a 0.3 s bob in the water before the sunk death (C1).
- Push **into an ally/rock/house (bump)**: slam. Stop 80 ms, kick 6 px along dir, a puff of 10 motes + 8 chips, a crack decal on rock/house (1.5 s), BUMP! at 34 px.
- Push **off the edge**: blown-away death (C1).
- **Upgrades.** Headwind: the wedge length is 3 and the second step follows without a pause (the overshoot only on the last tile). Crosswind: two side wedges at 60% alpha, fired 40 ms after the main one.

Perf: 1–3 sheen quads + ~30 particles. Reduced motion: the wedge is static at 0.4 alpha for 250 ms (it shows *where* the wind went), no lean, no overshoot.

**B3. Rime (Hesper).**
- **Anticipation, 0–160 ms.** Hesper's rime glow ramps. Frost breath: 8 white motes drift toward the target. A 1-frame frost crackle sound is new (C/D).
- **Impact, 160 ms.** A frost lance: an arc in rime colour, straight with no jitter, 90 ms. The ice block grows from 0.3 → 1.05 → 1.0 scale over 160 ms (overlays.freeze gets a grow clock). White flash on the unit (A2, rime colour). 14 shards.
- **Follow-through.** A frost ring decal on the tile (1 s), plus breath puffs at 0.6/s from the frozen unit while frozen (already partial for Choir frost).
- **Shatter.** Stop 110 ms. 7 big chunks (size 0.12–0.18, gravity, bounce once on floor) + 20 glints (glow) + a 1-frame white unit flash. Ice decal 1.5 s. Kick 7 px.
- **Upgrades.** Glacier: the second tile freezes 70 ms after the first with its own grow. Splinter: from the shatter, 3 shard streaks fly to each neighbour with 40 ms travel, then the neighbour's hit (A1/A2).

Perf: +1 arc, ~40 particles. Reduced motion: no grow overshoot, no flash; block appears in 100 ms fade.

**B4. Draft (Osric's pull).** Same as Gust but the wedge streaks point toward Osric and the anticipation pulls *in*.

### (c) Enemy attacks, deaths, bosses — `src/fx/index.ts`, `src/render/playback.ts`, `src/render/units/drowned.ts`, `bosses.ts`

**C1. Three deaths that say how.** `death` events need a cause. Derive it from the group: a preceding `thaw` with cause `shatter` means shattered; a push into water means sunk; `fall` means blown off. Pass a hint from `Playback.play`, which sees the whole group — no rules change.
- **Sunk** (bolt/damage kill on land, or in water), 0.5 s. The body squashes down to 0.6 tall over 120 ms. A brine whirl (6 tide particles orbiting inward) plays while it sinks 0.5 tile and fades over 380 ms. A bubble pop of 5 at 300 ms. Keep the coin burst at impact.
- **Shattered**, 0.35 s. The unit vanishes in 1 frame after the white flash (no slow fade), replaced by the B3 shatter chunks. A frost decal stays.
- **Blown off**, 0.7 s (today it just drops 0.45 s straight down). An arc away from the board in the push dir: 1.2 tiles out, 0.5 up then down to the sea, with a tumble spin of 540°. Scale to 0.8 as it falls. A big far splash (`splash(..., true)`) at the end + a delayed 120 ms `fall.chasm` thud.

Perf: reuses particles; no new draws. Reduced motion: each is a 250 ms fade with its distinct decal/splash (cause still readable).

**C2. Enemy attack telegraph → impact.**
- Every `attack` gets 140 ms of anticipation: the attacker rears (act pose on its existing `act` clock), its eye glow → 3, and its intent tile pulses once.
- Then the impact:
  - Melee lunge: 0.25 tile toward the target over 80 ms, back over 120 ms.
  - Lob: the existing arc, glob size 0.13 → 0.18 world.
- **House hit:** roof chunks (6, gravity), puff, the existing mesh shake, kick 5 px. A **glass shard** pop (DOM) flies from the house to the HUD storm-glass over 450 ms, where the glass meter flashes (ties the loss to its cost).
- **Hero hit:** A1 90 ms stop, A2 red flash, kick 6 px, a heart pip flies to the hero's portrait chip.

Files: fx `attack()`, playback.ts `attack` case, floaters.ts (new `fly(fromTile, toEl)` using the pool). `fxDuration('attack')` becomes 0.14 + the impact (melee 0.22). Reduced motion: no lunge or kick, keep the flash as a tint and the pip (fade-in at target, no flight).

**C3. Boss hit and death.**
- **Hit:** stop +60 ms over the A1 value, kick 10 px. The boss's wounded blend steps visibly — a 1-frame crack overlay.
- **Phase change** (1.2 s, keep): add a 2-frame full white, kick 12 px, and the music sting already in place.
- **Death set piece, 1.6 s.**
  - 0–400 ms: slow-mo at 0.3× (scale the playback/fx dt), with three staggered bursts at 0/180/360 ms, each with a 6 px kick.
  - 400 ms: a full sky flash (through the governor), then a whirlpool decal grows under the boss over 800 ms while the body sinks 1.2 tiles.
  - Music: cut to silence for 250 ms at 400 ms, then the win sting.

Reduced motion: no slow-mo or kick or flash. Keep a 0.8 s sink and the decal.

**C4. Win moment.** After the last death's follow-through, hold 350 ms of quiet (ambience only, ducked music). Then the "Shore clear" banner, a sun-break lighting change (`mix.gloom` → +0.3 warm over 600 ms; ties to the Stormlit look), then the result card. Today the result follows the last group directly.

### (d) Audio — `src/audio/cues.ts`, `src/audio/bank.ts`, `src/audio/index.ts`

- **D1. Impact transient synced to hit-stop.** Every damaging hit gets a short low "thump" (sine 60 Hz → 40 Hz, 70 ms, plus a noise click of 8 ms) on frame 1 of the stop, *under* the existing `hit.*` layer. Gain by damage: 0.5/0.7/0.9. It's a new bank entry, rendered once (procedural, like the rest).
- **D2. Rime has its own voice.** A new `rime.cast` (a rising glass gliss, 160 ms) replaces `undo.whoosh` at 0.75. Add `ice.grow` (a crisp crackle, 140 ms) at freeze impact.
- **D3. Gust impact.** `gust.whoosh` is currently at cast. Split it into `gust.inhale` at anticipation (reverse-swell, 150 ms) and `gust.blast` at impact. A bump adds a `bump.thud` layer an octave lower when it kills.
- **D4. Pre-impact silence.** Duck music −6 dB over the 180 ms anticipation of every hero action and release over 400 ms after impact (the `ducks()` machinery already exists; add a `ducks(0.35)` at cast). It makes the crack land.
- **D5. Mix rules.**
  - Per-group voice cap of 6 sfx, priority: kill > damage > crack > thunder > ambience.
  - Equal-type hits in one chain step their pitch +1 semitone and −1.5 dB each, so a 5-chain rises instead of smearing.
  - Keep the limiter.
- **D6. Enemy attack layers.** A telegraph growl (80 ms, at the C2 rear) + an impact. Today attacks sound only at impact.

Reduced motion: no change (sound carries the information).

### (e) Pacing — `src/scenes/event-queue.ts`, `src/render/playback.ts`, `src/fx/durations.ts`, `src/ui/*`

- **E1. Enemy turn ≤ 1.8 s at 1×** (today 1.3–3.6 s).
  - Merge the WEATHER / THE DROWNED MOVE / MORE DROWNED / HEADS UP chips into one top strip that changes its label in place. No fade out and in between labels: 120 ms crossfade.
  - `RIBBON_HOLD` 0.7 → 0.45 s.
  - Each attacker: 140 ms telegraph + impact + 80 ms gap.
  - Surface/spawn marks all at once (0.3 s), not in sequence.
  - Calm weather: 0 s (now 0.6 s).
- **E2. Speed.** Keep 1×/2× and make 1.5× the default for the Drowned turn after the first battle. Hold-to-fast-forward: a finger down anywhere during the enemy turn = 2.5× while held.
- **E3. Player action rhythm.** Unlock input at impact + stop + 250 ms, not at the end of the longest particle (follow-through keeps playing; a new action's sync must not cancel fx mid-fade). Today a 3-kill chain locks for 2.43 s; target ≤ 1.3 s.
- **E4. Turn transitions.** "Your turn" ribbon: 0.6 s total with a 120 ms whoosh-in. The first input is accepted during its fade-out.

Reduced motion: same timings (pacing isn't motion), no ribbon slide (fade only).

## 3. Ranked by feel per effort — top 8

| # | Item | Lane | Why | Effort |
|---|---|---|---|---|
| 1 | **A1 hit-stop on every hit, scaled + fx frozen with it** | a | The biggest "weight" gain. Today only kills stop, for 60 ms. | S (playback.ts + one dt plumb) |
| 2 | **B1 Bolt endpoint fix + contact star/ring/scorch + wider stroke** | b | The good hero still reads as a miss on a phone (02). | S–M |
| 3 | **A2 white flash + squash on the target** | a | Gives the 26 px unit a visible "ouch". One float per instance. | M (units material) |
| 4 | **Anticipation in the existing 0.18–0.3 s cast slot** (B1/B2/B3 anticipation + D4 duck) | b, d | Turns 300 ms of dead air into a wind-up. No added time. | M |
| 5 | **A3 directional camera kick replacing the CSS canvas shake** | a | A punch instead of jitter, scaled to the blow. | S |
| 6 | **B2 Gust wind wedge + A5 overshoot knockback + bump slam** | b | Osric is invisible today (05). This fixes the "stall tactics" read. | M |
| 7 | **C1 three deaths (sunk / shattered / blown off)** | c | Kills say how they happened: the puzzle's payoff becomes legible. | M |
| 8 | **E1 enemy turn ≤ 1.8 s, one merged strip, Calm = 0 s** | e | Cuts dead time between the player's good moments by ~50%. | S–M |

Next after the top 8: D1 impact thump (S, high feel), A4 number sizing/anchoring (S), C2 attack telegraph + glass-pip flight (M), B3 Rime lance/grow/shatter (M), C3 boss set piece (M), C4 win beat (S), D2/D3 new cues (S each), E2 hold-to-fast-forward (S).

Suggested lanes for phase B:
- **impact lane:** A1, A2, A3, A4, A5, D1 (render/playback, camera, floaters, units material, one audio cue).
- **ability-vfx lane:** B1–B4, upgrade variants, D2/D3/D4 (fx, durations, audio cues).
- **deaths/enemy lane:** C1–C4, D6 (fx, playback, drowned/bosses).
- **pacing lane:** E1–E4 (event queue, HUD strip, ribbon).

Have the impact lane land first: the other three call its `hitStop`, `flash` and `kick` hooks.

Verification for each lane: re-run the same capture (Playwright video 25 fps, situations 1/3/6, enemy turn of situation 1) and compare against the shots here. Check frame time with `__swFx.timing()` on the `heaviest` moment (≤ 16.6 ms p95 on the dev Mac at DPR 2). Run once with `prefers-reduced-motion: reduce` and confirm there is no shake, flash or slow-mo, and that the numbers and words still show.

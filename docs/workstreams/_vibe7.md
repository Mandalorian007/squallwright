# Wave 7 — "Vibe": colour mood and combat feel (2026-12-20, overnight)

## Owner feedback (verbatim)
"honestly... the rebrand isn't doing it for me. conceptually the game concept is right, but color vibe and combat feel seem off. Consider some changes and coordinate them and I will try again in the morning"

## PM read (what is off)
- **Colour vibe.** The casual reskin ("Storm Carnival", wave D-032) went flat hypercasual: lime lawn tiles, flat navy void with stars, toy houses, small units. It reads like a generic mobile puzzle, not a *storm* game. There is no weather in the air — the sky is calm, the light is flat and even, the board looks sunny while it is "raining". Pre-casual (tag `pre-casual`) was moody and handsome but too dark and murky to read.
- **Combat feel.** Abilities resolve small and quiet: Bolt is a thin flash, Gust is nearly invisible (critic5 10-gust-fx), kills are a pop + stamp. No anticipation, little impact (hit-stop, flash, shake, knockback weight), weak follow-through. Units are small (~25–30 px), so hits land on tiny things.

## Direction (PM decision, refined by artdir7 mockups)
Keep: the concept, rules, casual readability (big type, plain words, Hint, one-tap flow, chunky HUD), the whole-board fit.
Change: **"Stormlit"** — the board is a diorama *in* a storm. Dramatic sky (layered cloud bands, weather-coloured), real rain/wind/snow in the air, low warm key light vs cool storm fill, lightning that lights the board, wet saturated materials (deep teal-greens, slate, rust, lantern gold), heroes rim-lit in their colour so they pop. Bright where it matters (heroes, threats, impacts), moody everywhere else. HUD restyled to match (storm-slate glass panels with a single warm accent) instead of the carnival navy/yellow.
Combat: every action gets anticipation → impact → follow-through. Hit-stop on hits, white flash + squash on the target, camera kick scaled to damage, knockback slams with dust/splash, deaths that read (sink, shatter, blow away), weather-coloured VFX that are big and readable on a phone, layered SFX.

## Phases
A. artdir7 (3 in-engine looks behind a dev param, PM picks) ∥ feel7 (frame-by-frame feel audit + spec with timings).
B. Implementation lanes from the chosen look + feel spec (palette/sky/lighting; HUD restyle; ability VFX; impact/camera/deaths; audio).
C. Cold critic on the new build, fixes, integrator gate + deploy, morning report.

## Rules
Same as _polish5.md: worktree per lane, ports 5560+, hub stubbed, never `?sw=real`, e2e via e2e-lock with own dev server stopped, `git merge main` before hand-back, look at every screenshot, stop background processes, Opus.
Perf: keep 60 fps on a mid phone; new effects must be pooled / few draws; respect reduced motion (no shake/flash, keep information).
Rollback point: tag `pre-vibe7` (864f996).

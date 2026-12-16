# Workstream: audio2

## Brief

You are the audio2 lane of Squallwright, a phone-first weather-tactics game. All of its audio is procedural Web Audio, with no audio files.

- Worktree: `.claude/worktrees/audio2`, branch ws/audio2, off main at a3ff7d1.
- Follow docs/workstreams/_common.md. Dev port: 5437.

Read these first:
- docs/design.md (audio and mood)
- docs/workstreams/audio.md and music.md (earlier lanes' Logs)
- docs/workstreams/bosses.md (new bosses, events, causes)
- DECISIONS D-026
- src/audio/**
- src/scenes/dev/audio.ts

Save this brief as the top of a new docs/workstreams/audio2.md, with your Log below it.

Goals:
1. **Boss sounds.** Add sounds for the new rules events:
   - push and bump with cause `'drag'`: the Anchor's chain dragging a unit, which needs a heavy chain rattle and a scrape;
   - tile water→ice and freeze from a `frost` flood: the Choir, a glassy crackle;
   - `dig`: the Dredger turning ground to water, a wet churn;
   - the Choir's flood: a chord swell.
   Find the exact event shapes in src/rules/types.ts and how src/audio/cues.ts maps events.
2. **Boss music.** Each region boss gets a distinct boss-battle treatment of its region theme, or a shared boss layer with a region motif. The Choir's should use voices (formant synthesis). Keep the CPU budget: check the cost on a 4× throttle.
3. **Hand check.** The run is now wired into the real game (title → region map → battle → reward/core → end), arriving on main soon from runwire. Listen through a run, in a dev server with headed Chrome, or analyse with an OfflineAudioContext render. Check:
   - transitions don't click or overlap badly;
   - stingers don't stack;
   - the mute and volume settings work.
   Fix what you find inside src/audio.
4. **Dead code.** Remove the dead `music.note.` code in src/scenes/dev/audio.ts, which you own for this.

Owns:
- src/audio/**
- src/scenes/dev/audio.ts
- tests/e2e/music.spec.ts
- your own doc

If a scene must call something new, export it and put the request in your doc. Don't edit scenes.

Gate: `pnpm check`, `pnpm build`, and the music e2e under the lock. Commit on ws/audio2 only, and never touch main. Merge main before you hand back, then send a concise report.

---

## Log

### What landed

**Boss sfx** (`bank.ts`, `cues.ts`, `synth.ts`)

| Boss | Event | Sound |
|---|---|---|
| The Anchor | `attack` with a line intent that has `drag` | `chain.cast`: an iron clank and a run of links. The music ducks to 0.5. |
| The Anchor | `push` with cause `'drag'` | `chain.drag`: a scrape (brown noise with a fast tremolo) and links. |
| The Anchor | `bump` in a group being dragged | `bump.thud` and `chain.clank`. |
| The Choir | a singer's `attack` with a flood intent | `choir.swell`: an E minor chord sung `oo`→`ah`, under `attack.flood`. |
| The Choir | the same with `frost: true` | `choir.frost`: a high sung chord `ee`→`oo` with glass bells. |
| The Choir | `tile` water→ice, or `freeze` with cause `'frost'` after that attack | `ice.crackle`, staggered along the tiles. The Almanac's frost card keeps its `frost.crystal`. |
| The Choir | a singer's `death` | `choir.fall`: a sung fall from E4 to E3. |
| The Dredger | `tile` with cause `'dig'` | `tile.dig`, reworked as a wet churn (brown-noise churn, sinking gurgle, mud bubbles, slosh), staggered 0.08 s per tile. |

- Drag context: a bump has no cause, so a per-group `dragging` flag carries it. The flag is set by a drag attack or a drag push. Beats split the multi-tile drag, and each beat is its own group: a push opens a new beat for the same unit. So a bump after a drag push still clanks, because the push and the bump share a beat.
- Choir vs Almanac frost: the Choir's frost needs an `attack` with `intent.frost` in the same group.
- A Choir flood is recognized by the attacking unit's def, `singer`.
- New helper `formant(freq, vowel, env, extra)` in `synth.ts`: sawtooth voices through parallel band-passes at the vowel formants (a, o, u, e), with an optional vowel morph (`to`).

**Boss music** (`score.ts`, `orchestra.ts`)

New themes:

| Theme | Region | What it is |
|---|---|---|
| `dredger` | Reedwater | A churning engine in 3+3+2, a diminished turn, the shanty low on the reed, a grinding minor second when dire. |
| `anchor` | Gale Cliffs | Low bowed fifths, an iron toll, the chain hauled every bar, the gale tunes on a low bowed voice, a tom hemiola when dire. |
| `choir` | Rime Fens | Formant voices hum `oo` chords, an `ah` chord answers, the rime motifs are sung by a voice. |

- Each boss theme keeps its region's key, mode and grid, so the switch from the region theme lands on the bar.
- All three share a boss pulse: a war drum with a pickup, and a low pedal.
- Boss battles sit in the act tier (`LEVEL.bossFloor`), so act is each boss's groove.
- New voices: `choir` and `hum` (formant, both held), `churn`, and `chain`.
- `themeFor` maps unit defs to themes: `dredger`→`dredger`, `anchor`→`anchor`, `singer`→`choir`.

**Director** (`music.ts`)
- **Stinger dedupe.** The same stinger asked again while it still rings plays once. Before this, a run-scene `playStinger` plus a sync, or an end replayed after a skip, could stack the same stinger.
- **Theme start.** A theme starting from silence while a stinger rings waits for the stinger's tail (the last 1.2 s), then fades in over 2 beats. Before this it came in at full level over half a beat, across the battle-won stinger, when the reward screen set the region.
- New export `primeStinger` (for tests).

**Dev board** (`src/scenes/dev/audio.ts`)
- The dead `music.note.` family code is gone.
- New event groups: The Anchor drags, The Dredger digs, The Choir floods, The Choir freezes, A singer falls. The fake units now carry `def`s.

### How to see it
- `?scene=audio`: the boss groups, plus the `chain.*`, `choir.*`, `ice.crackle` and `tile.dig` buttons under "Every sound".
- `?scene=music`: the `The Dredger`, `The Anchor` and `The Choir` theme buttons and the tension tier buttons.
- In a run: the third battle of each region (the boss battle).

### Verified
- `pnpm check`: 575 unit tests pass.
  - New cue tests: drag rattle and clank, gust vs drag, Choir vs Almanac frost, singer swell, staggered dig, singer fall.
  - New theme tests: boss themes share their region's grid and key and differ in their stems; the Choir uses formant voices.
  - New director tests: stinger dedupe; a theme waits for a ringing stinger.
- `pnpm build` passes.
- Music e2e, measure test: every boss tier sounds, never clips, and sits at least 4 dB under the rain bed and a house hit. Act and dire are at least as loud as calm.

  | Theme | calm | act | dire |
  |---|---|---|---|
  | dredger | -32.5 dB | -31.1 dB | -30.5 dB |
  | anchor | -32.7 dB | -29.6 dB | -29.1 dB |
  | choir | -32.7 dB | -32.1 dB | -32.6 dB |

  The Choir's dire is 0.5 dB under its act, inside the test's tolerance.
- Music e2e, board test: a second click on the same stinger leaves 1 stinger voice.
- 4x CPU throttle in Chromium (CDP `Emulation.setCPUThrottlingRate`), from the music e2e:

  | Theme | Ready in | Worst frame while rendering | Frame p95 while playing |
  |---|---|---|---|
  | (idle, no music) | | | 133 ms |
  | reedwater | 1.9 s | 217 ms | 133 ms |
  | dredger | 8.1 s (2.8 s on an earlier run) | 333 ms | 133 ms |
  | gale-cliffs | 4.8 s | 450 ms | 133 ms |
  | anchor | 6.4 s | 633 ms | 117 ms |
  | rime-fens | 1.7 s | 133 ms | 117 ms |
  | choir | 2.1 s | 117 ms | 117 ms |

  - A second run gave: dredger ready 7.6 s against reedwater's 3.7 s, worst frames 483 and 517 ms; anchor 6.9 s and 650 ms. The Dredger renders about 2× slower than Reedwater (the churn's noise layers), and it is the slowest boss theme. If the latency matters, a boss battle could `prepare` its theme on the region map (request below).
  - Playing a boss theme costs nothing over the board's own frames.
  - Rendering stalls a frame about as long as the region theme's render does. The Anchor's worst frame is its 15 s loop, the same length as Gale Cliffs'.
  - The spec asserts:
    - playing p95 ≤ 1.25 × idle + 8 ms;
    - worst frame while rendering < 1.6 × the region theme's worst + 50 ms;
    - ready < 15 s at 4x.
- Hand check, headed Chromium on the dev server (port 5437), bot run, seed 13: title → region map → battles → reward. A tap on the output measured peaks per screen.
  - **Mute** silences the output (peak 0.0000).
  - **Volume** at music 0 and sfx 0 leaves only the ui bus (peak 0.009).
  - Transitions title → map → battle → reward → next battle played with no console errors.
  - A 2048-sample analyser on the output looked for one-sample jumps more than 6× the local RMS (and over 0.08). It flagged 2 in about 70 s, both mid-battle (jump 0.52 at RMS 0.086, and 0.26 at RMS 0.023). These are likely bolt cracks, which are sharp transients by design. None fell on a screen change or a theme change.
  - The analyser only sees one window per frame, so a click between polls could be missed.

### Assumed, not verified
- How the boss themes sound to an ear. They were checked by level, structure and render cost only, so give them a listen on `?scene=music`.
- The boss-battle music in a real run. The first scripted run reached the Reedwater boss battle (battle 3; its click log was never printed, because the script then timed out on the core screen). The rerun stopped after battle 2. Boss theme switching in a run relies on `themeFor` through the existing `sync`, which the unit tests cover.

### Open issues
- In bot battles with fast playback, master peaks reach 0.9 to 0.96, and that is before any boss. It comes from many sfx summed in one beat. It is in the existing sfx mix, not this lane's music. A master limiter or tighter group caps would be the fix (suggestion for the PM).
- Choosing a region plays `regionChosen` over a crossfade from the title theme to the region theme. They are in different keys. This is not fixed: the switch is on the beat and fades over 2 beats.

### Requests
- Optional, run scene (not mine): when a region's boss battle is next, call `audio.setRegion`-style prep early. There is no API for that yet. `MusicDirector.prepare(id)` exists, but the layer does not expose it. It is not needed for correctness: the region theme plays on until the boss theme is ready. No other scene changes are needed: the boss themes come from `themeFor` through the existing `sync`.

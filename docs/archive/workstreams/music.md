# music · Branch: ws/music · Port: 5423
Owns: `src/audio/**`, `src/scenes/dev/music.ts` and `docs/workstreams/music.md`. Do not edit battle, hud or main.
Contracts: C11 `AudioLayer` and `createAudio(ctx): SwAudio` stay compatible; add optional methods only. Any AudioLayer or C11 change goes under Requests. Do not edit `src/game/view.ts`.
**Goal:** adaptive procedural music for every region, the boss and the screens.

**Items**
1. **Region themes.** One adaptive procedural theme per region: Reedwater, Gale Cliffs, Rime Fens and the Drowned Bay.
   - Each has its own mode, tempo, timbre and motif.
   - Each has layered intensity driven by tension: calm planning, then the Drowned acting, then a low storm-glass.
   - Layers cross-fade on the beat, never with a hard cut.
2. **Boss music.** The Maelstrom for phase 1 and the Engine for phase 2, switched by the `bossPhase` event.
3. **Screen music.** A title theme, plus stingers for battle won, battle lost, run won, run lost, glass mended (D-020), upgrade chosen and region chosen.
4. **API.** Keep `createAudio(ctx): SwAudio` compatible. Add optional methods (`setRegion`, `playStinger`, and so on), documented in `src/audio/README.md`.
5. **Mobile.**
   - Respect the iOS unlock on first tap and the pause on background.
   - Keep CPU low: schedule ahead, no per-frame allocations, and a bounded voice count (state the cap).
   - Music sits under the sfx.
6. **Tests.**
   - Unit tests for pattern generation, layer selection and the stinger mapping.
   - A dev scene `?scene=music` (`src/scenes/dev/music.ts`) with buttons of at least 44 px for every theme, layer and stinger.

**Done when:** `pnpm check` and `pnpm build` pass. An OfflineAudioContext Playwright check renders each theme and asserts non-silence, a peak under 1, and loudness relative to the sfx (noted in the Log). Commit on `ws/music` only. `git merge main` and re-gate before hand-back.

**Hand back:** the `## Log` plus a reply.

## Log

### What landed
- **`src/audio/score.ts`** (pure). The music as data:
  - the seven themes (`THEMES`): mode, tempo, meter, stems and motifs;
  - the tension tiers (`TIER_RANGES`, `tierOf`, `tierGains`, `tensionLevel`);
  - theme choice (`themeFor`, `regionTheme`);
  - phrase planning (`planPhrase`, a seeded walk over the motifs);
  - the stinger mapping (`stingersFor`).
- **`src/audio/orchestra.ts`** (pure).
  - 19 instrument voices as synth layers: drone, pad, bowed, reed, whistle, horn, harp, celesta, glass, bell, toms, war drum, frame drum, tick, piston, anvil, swirl, wind, surf.
  - The specs of every stem, melody note and stinger.
  - Loop-safe frequencies and seam envelopes for held notes, and `wrapTail` so tails fold onto the loop head.
- **`src/audio/music.ts`**. The director:
  - renders each theme on demand, keeping an LRU cache of two;
  - plays the stems on the engine's beat grid (`createMusic`): a bed plus three intensity tiers;
  - switches themes on the beat (on the bar between the boss phases, which share a grid);
  - schedules melody phrases on bar lines, 0.25 s ahead, from a preallocated pool;
  - plays fen calls and the stingers.
  - One director is shared per engine, and it plays through a 1.2 s grace period between battles.
- **`src/audio/index.ts`**.
  - `sync` and `play` now drive the director (theme, tension, stingers, `bossPhase`).
  - The new optional `SwAudio` members are listed below.
- **`src/audio/bank.ts`**. The old single drone, pulse and reed-note music sounds are gone; the frog and curlew stay.
- **`src/audio/preview.ts`** (dev). Offline measurement of every theme, tier and stinger against the sfx at the default volumes.
- **`src/scenes/dev/music.ts`**. The music board.
- **`tests/e2e/music.spec.ts`**. The offline loudness check and a live run of the board. This file is outside my owned list; see Requests.
- **Tests:** `score.test.ts`, `orchestra.test.ts` and `music.test.ts` (rewritten).
- **`src/audio/README.md`**. The music API, the runtime and the voice cap.

### The music
| Theme | Sound |
|---|---|
| Title | D dorian waltz, 76 bpm, 3/4. Harp and bowed thirds; the reed sings the Squallwright theme. |
| Reedwater | D dorian, 72 bpm. Hurdy-gurdy drone, raindrop harp, a shanty reed, frogs and a curlew. Calm is the drone and harp. Act adds frame drum and bowed thirds. Dire adds the war drum and the reed an octave up. |
| Gale Cliffs | A mixolydian, 96 bpm, 3/4. Open bowed fifths and wind, with a tin whistle over a reel of toms. |
| Rime Fens | E aeolian, 60 bpm. Glass and celesta over a cold pad. Clockwork ticks tighten as the tension rises. |
| Drowned Bay | D phrygian, 66 bpm. Sea drone and surf, low horn pedals, war drums. |
| Maelstrom | D phrygian dominant, 84 bpm. A whirling saw figure, toms in 3+3+2, horn stabs. |
| Engine | D locrian on the Maelstrom's grid. Iron pistons, gear ticks and an anvil. It switches on the bar, so the phase change lands as a downbeat. |

Every battle theme has three tiers:

- **Calm** (level 0): the wrights plan.
- **Act** (0.6): the Drowned act.
- **Dire** (1): the storm-glass is at 2 or fewer.

Each tier keeps the figure of the one below, and the tiers crossfade over 2 beats from the next beat. Boss battles never go below 0.45. Stingers are described in `src/audio/README.md`.

### How to see it
- `?scene=music` (dev; port 5423). Tap once to unlock audio.
  - Theme buttons toggle each theme.
  - `Boss phase` plays the Maelstrom, then the Engine 6 s later.
  - `Calm`, `Drowned act` and `Low glass` move the tension.
  - Each stinger has a button.
  - `Measure every theme` prints the offline dB table.
- In battle, the music follows `sync` and `play` by itself which the battle scene now calls (verified after merging main).

### Contracts exposed
`createAudio(ctx): SwAudio` is unchanged, and `SwAudio` still extends `AudioLayer`. It adds these members:

```ts
setRegion(region: RegionId | null): void;
setTheme(theme: ThemeId | null): void;
readonly theme: ThemeId | null;
playStinger(name: StingerName, delay?: number): void;
readonly tension: number;
musicStats(): DirectorStats;
```

The module exports `THEME_IDS`, `ThemeId`, `STINGERS` and `StingerName`.

### Voice cap
16 music voices at most:

- 8 stems during a theme crossfade (4 per theme);
- 4 melody notes (the oldest is cut short);
- 2 stingers;
- 2 fen calls.

A typical moment uses 4 to 6. The update loop allocates nothing per frame, only once per phrase (a reused pending pool of 24).

### Measurements
These are offline renders at 22.05 kHz, at the default volumes (master 0.8, music 0.7, sfx 0.9). Each figure is the loudest 400 ms RMS, in dBFS.

| Sound | Calm | Act | Dire | Peak (dire) |
|---|---|---|---|---|
| Title (calm only, by design) | -31.3 | -31.3 | -31.3 | -20.9 |
| Reedwater | -32.8 | -31.5 | -31.2 | -20.6 |
| Gale Cliffs | -30.9 | -29.9 | -29.6 | -19.2 |
| Rime Fens | -32.3 | -29.9 | -29.4 | -18.6 |
| Drowned Bay | -30.2 | -29.2 | -28.7 | -18.8 |
| Maelstrom | -31.6 | -31.2 | -30.9 | -20.1 |
| Engine | -32.2 | -31.6 | -31.3 | -18.9 |

**Sfx for reference:**

- rain bed: -23.8
- house hit: -24.3 (peak -7.6)
- claw: -26.6
- bolt crack: -27.6 (peak -6.6)
- chain zap: -33.0

**Stingers:** -32.4 to -28.1 RMS, peak -19.2.

**Asserted** (`tests/e2e/music.spec.ts`, passing):

- every sound's mean is above -50 dB and its peak below 0.5 (no sound peaks above -18.6 dBFS);
- every theme's loudest moment is at least 4 dB under the rain bed and under a house hit;
- every theme's peak is at least 10 dB under the loudest sfx peak;
- each tier is at least as loud as the one below (within 0.5 dB);
- every stinger is at least 2 dB under a house hit.

The music sits 5 to 9 dB under the rain bed, and its peaks about 12 dB under a bolt. The tiers rise by 1.5 to 3 dB from calm to dire, while the texture thickens more than the level.

### Verified vs assumed
- **Verified:**
  - Unit tests run the director on the engine's fake context: start, tier changes on the beat, crossfades, the boss bar switch, a still-rendering theme keeping the old one, disable and enable, silence while locked, and the shared director.
  - The e2e test renders every theme, tier and stinger offline (non-silence, peak, level against the sfx), and runs the board live in Chromium: buttons of at least 44 px, boss phase, tiers, stingers and stop.
- **Assumed:**
  - How it sounds on a real phone speaker. I can't hear it; the PM should listen on the board.
  - That the iOS background suspend resumes the stems in phase. This follows the engine's `createMusic` contract; it was not tested on a device.

### Open issues
- First-play latency. A theme renders in about 0.5 to 1.5 s on a desktop. Until it is ready, the previous theme plays on (or silence at the very first battle).
- `regionChosen` is detected in `sync`: `run.region` changes outside a battle, because `chooseRegion` emits no event. If the map scene never syncs a state between choosing and the battle, it should call `playStinger('regionChosen')`.

### Requests
- **Title and map scenes:** call `audio.setTheme('title')` on the title screen. On the region map, call `audio.setRegion(region)`, or leave it for `sync`.
- **Result screens:** `runWon` and `runLost` fire from `battleWon`/`battleLost` when the run ends. A results scene without those events can call `playStinger` directly.
- **Battle lane:** none needed. After merging main, `src/scenes/battle.ts` already wires `createAudio` through `battle-deps`, so the music follows its `sync` and `play` with no change.
- **PM:** `tests/e2e/music.spec.ts` is new and outside my owned list. Please adopt it, or move it to the lane that owns `tests/e2e`.
- **Audio lane / PM:** `src/scenes/dev/audio.ts` still has a `music.note.` family branch. Those sounds are gone from the bank, so the branch is dead and harmless.

### Gate
On `ws/music`, after `git merge main`:

- `pnpm check`: 44 files, 407 tests passed.
- `pnpm build`: ok.
- `tests/e2e/music.spec.ts`: 2 of 2 passed.

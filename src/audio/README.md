# src/audio/

Procedural sound and music. There are no audio files: every sound is a synth spec, rendered once into a buffer (CLAUDE.md).

| File | What it holds |
|---|---|
| `index.ts` | The C11 `AudioLayer` (`createAudio`, `createAudioLayer`): sfx, ambience, ducking, the mixer, and the music API below. |
| `bank.ts`, `cues.ts`, `mix.ts`, `synth.ts` | The sfx bank, the event-to-sound planner, the ambience table and the synth builders (ws/audio). |
| `blows.ts` | The board's blow bus (audio7): the hit-stop hook (`render/playback.ts` `fire`) calls `blow(...)` on the land frame, and the layer plays the thump, boss hit, bump thud, ice growth or boss fall from it, in sync with the freeze. |
| `prewarm.ts` | Creates the AudioContext at boot, behind the loading shell, so the first tap only resumes it (no ~250 ms stall). |
| `score.ts` | The music as data. Every theme (notes per stem, motifs, mode, tempo), the tension tiers, theme selection from a `GameState`, and the stinger mapping. Pure, tested in Node. |
| `orchestra.ts` | The instruments as synth layers, and the specs of every stem, melody note and stinger. Pure. |
| `music.ts` | The director. Renders themes on demand and plays them on the engine's beat grid (`createMusic`), with tension crossfades, theme changes on the beat, melody phrases and stingers. |
| `volume.ts` | The settings API (audiopass): `setMusicVolume`, `setSfxVolume`, `setMasterVolume`, `setMuted`, `toggleMuted`, `getVolumes`, each on the engine (`ctx.audio`), so no layer is needed. |
| `coverage.ts` | Every `GameEvent` type and every non-event moment mapped to its sounds or to a reason it is silent (`coverage.test.ts` fails on a gap). [docs/audio.md](../../docs/audio.md) is the readable table. |
| `critic.ts` | Dev only. Offline loudness and brightness of every one-shot (`measureBank`) and a mixed busy enemy turn through the limiter (`renderTurn`). |
| `preview.ts` | Offline measurement of the music against the sfx (the dev board and `tests/e2e/music.spec.ts`). Dev only. |

## Themes

| Id | Played when | Sound |
|---|---|---|
| `title` | The title screen (the scene calls `setTheme('title')`) | D dorian waltz, 76 bpm, 3/4. Harp, bowed thirds and the reed singing the Squallwright theme. |
| `reedwater` | A Reedwater battle | D dorian, 72 bpm. Hurdy-gurdy drone, raindrop harp, shanty reed, frogs and a curlew. |
| `gale-cliffs` | A Gale Cliffs battle | A mixolydian, 96 bpm, 3/4. Open bowed fifths, wind harmonics and a tin whistle over a reel of toms. |
| `rime-fens` | A Rime Fens battle | E aeolian, 60 bpm. Glass and celesta over a cold pad, with clockwork ticks as it tightens. |
| `drowned-bay` | A Drowned Bay battle | D phrygian, 66 bpm. Sea drone and surf, low horn pedals and war drums. |
| `maelstrom` | A battle with the Maelstrom on the board | D phrygian dominant, 84 bpm. A whirling saw figure, toms in 3+3+2 and horn stabs. |
| `engine` | The Maelstrom's second phase (`bossPhase`) | D locrian on the same grid. Iron pistons, gear ticks and an anvil; the whirl returns when dire. |
| `dredger` | A battle with the Dredger (Reedwater's boss) | Reedwater's key and grid, dragged into the mud: a wet churning engine in 3+3+2, a diminished turn, the shanty low on the reed, a minor second grinding when dire. |
| `anchor` | A battle with the Anchor (Gale Cliffs' boss) | Gale Cliffs' key and grid, gone heavy: low bowed fifths, an iron toll, the chain hauled every bar, the gale's tunes on a low bowed voice; a tom hemiola when dire. |
| `choir` | A battle with the Choir (the singers, Rime Fens' boss) | Rime Fens' key and grid, sung: formant voices hum `oo` chords under the celesta, an `ah` chord answers, the rime tunes sung by a voice. |

The region bosses share a boss pulse (a war drum with a pickup into each bar, and a low pedal) and their region's key, mode and grid. So the move from the region's theme lands on the bar, and their act tier, where a boss battle sits (`LEVEL.bossFloor`), is the boss's groove. The Choir's voices are formant synthesis (`formant` in `synth.ts`): sawtooth voices through parallel band-passes at each vowel's formants.

Each battle theme has three tension tiers, crossfaded by the engine's intensity on the beat:

- **Calm** (level 0): the wrights plan.
- **Act** (0.6): the Drowned act or surface.
- **Dire** (1): the storm-glass is at 2 or fewer.

A boss battle never drops below 0.45, so it is always past calm. Each tier keeps the figure of the tier below, so a rise adds weight rather than swapping songs.

## Stingers

| Name | Plays on | Sound |
|---|---|---|
| `battleWon` | `battleWon` | A warm D major harp arpeggio, with the reed landing on high D. |
| `battleLost` | `battleLost` | A falling minor horn toll over a muffled drum. |
| `runWon` | `battleWon` in the final battle, or a won run | The guild shanty in D major on reed and bells, with a drum roll into the last chord. |
| `runLost` | `battleLost` in a run | Three iron tolls under a falling horn; the storm-glass cracks at the end. |
| `glassMended` | `glassRestored` that adds a mark (D-020) | A rising glass figure to high D. |
| `upgradeChosen` | `upgradePicked` | A hum and a bright celesta arpeggio. |
| `regionChosen` | `sync` sees `run.region` change outside a battle (`chooseRegion` has no event), or `playStinger` | A horn call, D, A, D, over a drum. |

Stingers enter 0.9 s after the event's sfx. A mended glass after a win waits for the win's stinger.

## API

`createAudio(ctx): SwAudio` is unchanged, and `SwAudio` still extends `AudioLayer`. Music follows the game by itself through `sync` and `play`:

- **`sync`** picks the theme (`themeFor`: the boss's theme if one is on the board, else the region's) and the tension.
- **`play`** moves the tension on `step` and `houseHit`, switches to the Engine on `bossPhase`, ends the theme on `battleWon` or `battleLost`, and plays the stingers.

Optional additions, for scenes outside the battle:

```ts
setRegion(region: RegionId | null): void;      // the region's theme (map, story screens)
setTheme(theme: ThemeId | null): void;         // any theme by id; null lets the music end
readonly theme: ThemeId | null;                // the theme asked for
playStinger(name: StingerName, delay?: number): void;
readonly tension: number;                      // the level the music follows, 0..1
musicStats(): DirectorStats;                   // dev: theme, tier, voices
```

`setTension(t)` (from ws/audio) sets a manual floor; `setMusic(on)` turns the director off and on, keeping the theme. `THEME_IDS`, `STINGERS`, `ThemeId` and `StingerName` are exported from `index.ts`.

## Runtime

- **One director per engine** (`acquireDirector`). Each layer holds it until it is disposed. After the last layer lets go, the theme plays on for 1.2 s, so the next battle in the same region continues without a seam.
- **Rendering.** A theme is rendered when first asked for: its stems, then its melody notes, yielding a frame between buffers. A loop stem renders in chunks (`stemChunks`: about 1 s and at most 24 layers each, offsets on the 128-sample render quantum, any layer held longer than 2 s alone) and the chunks are summed with the loop wrap, so no task runs long; the peak levelling is sliced one channel per yield. The next region's boss theme is prepared ahead, once the battle before the boss is won (`bossThemeAhead`).
- **Live buses.** Chrome advances a gain node's automation only while the node has live input. The ui bus has input only while a tap plays, so a volume change made between taps froze part-way and the next tap sounded at the old level. One silent `ConstantSourceNode` per context feeds the music, sfx and ui buses (`keepBusesAwake`), so every bus gain always reaches the slider's value and volume 0 is silent from the first sound.
- **Safe starts.** Chrome starts a source whose start time lands a hair past a whole sample one sample late and reads back nearly a full sample: a one-sample spike near full scale. Every render (stems, notes, stingers, the sfx bank) goes through `safeStarts`, which moves such starts onto the sample. Stems are rendered at 22.05 kHz, and the last two themes stay cached (about 10 MB each). Stingers render in the background once the sfx bank is in. Until a theme is ready, the old one keeps playing. Without an `OfflineAudioContext`, music stays silent.
- **Timing.**
  - `regionChosen` is a handoff: it lands on the next beat, the old theme fades out over a beat under it, and the region's theme enters from silence under the stinger's tail.
  - Theme changes wait for the next beat, or the next bar when both themes share a grid (Maelstrom to Engine), and crossfade over 2 beats.
  - Tension changes start on the next beat and crossfade over 2 beats.
  - Melody phrases start on bar lines. Each note is handed to the engine 0.25 s ahead.
- **Voice cap: 16.**
  - Up to 4 stems per theme, so 8 during a theme crossfade.
  - Up to 4 melody notes; the oldest is cut short.
  - Up to 2 stingers. The same stinger asked again while it still rings plays once. A theme starting from silence waits for a ringing stinger's tail and then fades in over 2 beats.
  - Up to 2 fen sounds.

  A typical moment uses 4 to 6 voices. The update loop does not allocate per frame; it allocates only once per phrase.
- **Combat feel (audio7, feel7 §2(d)).** Hits are two layers: the event planner's voice per Drowned (`hit.drowned`, timed to the stroke: `STRIKE_LAND`, `BUMP_CONTACT`) and the board's `impact.thump` from `blows.ts` on the hit-stop frame. A cast's wind-up ducks the music −6 dB over its anticipation (`WINDUP_DUCK`, shaped duck: attack 0.18 s, hold 0.25 s, release 0.4 s). One planned group sends at most `VOICE_CAP` (6) sfx, by priority kill > damage > crack > thunder > ambience; equal hits in a chain, and equal blows within 0.3 s, step +1 semitone and −1.5 dB each. Deaths say how: `death.drowned` (sunk, pitched by size), `death.shatter`, `death.blown`, `boss.fall`.
- **Mobile.** Everything waits for the engine's unlock on the first tap. Stems are engine voices, so the game's pause and the context suspend on background stop them. When the page comes back, they resume in phase.
- **Mix.** Everything is on the `music` bus, which big events duck; the duck lets go early when a stinger follows. Peaks are set at render time (stems 0.18 joint per tier set, notes 0.2, stingers 0.35), so at the default volumes the music sits at least 4 dB under the rain bed and a house hit. `tests/e2e/music.spec.ts` checks this.
- **Master.** The engine's master limiter is retuned (`master.ts`: -12 dB threshold, 8 dB knee, ratio 12) with a trim in front that cancels Chrome's makeup gain, so the mix below the knee is unchanged and a full battle beat at fast playback peaks near 0.74, not past 1. The `ui` bus has no slider of its own: it follows Effects (`UI_OF_SFX`), so Effects at 0 is silent.
- **Loud spread (audiopass).** `VOICE_CAP` holds one group; across groups, the layer lets at most 3 loud onsets (kills and hits, priority 0–1) start in any 120 ms, and steps the rest 45 ms later (twice at most) and −2 dB (`spreadLoud`). The Drowned's routine chatter (spawn bubbles, surfacing, siphon) plays at −6 dB (`ROUTINE`), so the player's own hits are the loud part.
- **Story stage (audiopass).** `scenes/story.ts` owns an audio layer: the region's theme (title theme before a run) ducked −4 dB (`STORY_DUCK`, music bus scale key `sw-story`) under the text, and a soft page turn (`ui.page`) for each line.

## Dev

`?scene=music` is the music board. It has a button for every theme, the three tiers, the boss phase and every stinger, plus an offline "Measure every theme" readout. In dev, `window.__swMusic` exposes `{ layer, measure }`.

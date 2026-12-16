# audio (wave 1) · Branch: ws/audio · Base: main d3adc6a · Port: 5415
Owns: `src/audio/**` and `src/scenes/dev/audio.ts`.
Contracts: C11 `AudioLayer` and `CreateAudio` (export `createAudio` from `src/audio/index.ts`). Use only the engine's audio entry (see `docs/research/engine.md` and the sibling games' procedural audio). No audio files.
**Goal:** procedural sound that makes the storm felt.

**Items**
1. **Ambience:** layered rain and sea that rises and falls with the current Almanac card, plus distant thunder.
2. **Events:** a sound for every `GameEvent` type that matters:
   - a Bolt crack plus thunder, delayed by distance;
   - chain crackles rising in pitch with depth;
   - gust whoosh, frost crystallize, bump thud, splash, chasm fall, house hit (bell or glass clink tied to the storm-glass);
   - Drowned surface gurgle, death, the Siphon feeding, the Maelstrom's groan.
3. **UI cues:** tap, select, invalid, confirm and cancel.
4. **Music:** a low, sparse battle bed (sea-shanty drone and fen ambience) that ducks under big events.
5. **Mixing and controls:** master, music and sfx levels, a mute that persists through the engine save store (ask the controller lane for nothing; use your own key), and audio unlocked on the first gesture.
6. **Dev scene** `?scene=audio`: a button for every sound, with ambience and music toggles.

**Done when:** `pnpm check` and `pnpm build` pass, there are no console errors, and everything is committed. Describe the sound design in your Log, because the PM can't hear it from a screenshot.

**Hand back:** the `## Log` plus a reply.

## Log

### What landed
- `src/audio/synth.ts`: small builders over the engine's `SoundSpec` (hit and swell envelopes, noise, crackle, tone and FM-bell layers, filter shorthands, `oneShot` and `loopSpec`).
- `src/audio/bank.ts`: the whole sound bank. It holds 87 procedural sounds, each with its bus, voice cap and render group. Groups render in order: 0 is UI and the core battle sounds, 3 is the music phrases.
- `src/audio/cues.ts`: a pure planner from `GameEvent[]` + `GameState` to plays (sound, delay, gain, rate, pan). It also returns a short hold length and a music-duck amount.
- `src/audio/mix.ts`: a pure table from Almanac card (and wide) to ambience loop gains, distant-thunder rate and a fog lowpass.
- `src/audio/music.ts`: the battle bed. It has a drone, a tension pulse, seeded shanty phrases, and frogs and a curlew.
- `src/audio/index.ts`: `createAudio` (C11) and `createAudioLayer(engine, seed)`. Together they handle mixer persistence, the reverb room, ambience, music, ducking and cues.
- `src/scenes/dev/audio.ts`: the sound board.
- Tests: `bank.test.ts`, `cues.test.ts`, `mix.test.ts`, `music.test.ts` and `index.test.ts`, 25 tests in all. `index.test.ts` drives the real `AudioEngine` on the engine's fake AudioContext.

### How to see (hear) it
`NODE_ENV=development pnpm exec vite --port 5415 --strictPort --host 127.0.0.1`, then open `/?scene=audio`. Any tap unlocks sound. The board has these controls:
- **Mix:** master, music and sfx sliders, plus Mute. These persist; reload to check.
- **Storm and music:** Ambience, Music and Tension toggles. The weather buttons (none, rain, gust, frost, squall, fog, calm) and Wide drive the ambience.
- **Events:** event groups played through the real layer at the battle's pacing, so pans, thunder delays and the music duck are what the battle will do. The groups are Bolt and chain, Squall far, Gust and bump, Rime and shatter, House hit, Glass breaks, The Drowned turn, Surface, Siphon feeds, Maelstrom, Wright falls, Weather turn, Won and Lost.
- **Cues:** the five UI cues.
- **Every sound:** one button per bank sound, grouped by family.

### The sound design
All sound is rendered offline from code at boot, in four yielding groups, in about 0.7 s total on this Mac. One reverb room is shared: a 2.6 s dark fen tail. Sends are sfx 0.22, music 0.35 and ui 0 (dry).

**Ambience (sfx bus).** Five crossfaded loops run all battle, and their gains ramp over about 2.5 s when the posted card changes:
- **Loops:** rain hiss, heavy downpour, a slow sea swell, wind, and a high frost shimmer.
- **Rain:** rain and some downpour.
- **Gust:** wind up and a rougher sea.
- **Frost:** the rain nearly gone, a glassy shimmer and thin wind.
- **Squall:** the downpour, wind and a big sea.
- **Fog:** everything muffled through a 900 Hz lowpass, with the sea forward.
- **Calm:** nearly still, with no thunder.
- **Wide cards** are 25% louder.
- **Distant thunder** rolls at random, panned wide and soft. It comes about 7 a minute under squall, 2.5 in rain and none in calm, with exponential gaps of at least 4 s.

**Events.** Every sound is panned by its tile on the iso board: (x - y) maps to left and right. Groups are de-duplicated: at most 3 of one sound per group, the extras staggered 40 ms apart and quieter, so a wet batch or a long chain never turns into a wall. A small random detune (±25 cents) keeps repeats from sounding stamped.
- **Lightning:**
  - `cast` Bolt plays a rising charge buzz.
  - `strike` plays a white crack at once. Thunder follows after a delay that grows with distance from the board centre. Hesper's bolt is near (0.22 s + 0.09 s per tile) and the sky's squall is farther (0.5 s + …, a far roll). The Engine's strikes use a pitched-down near thunder. Every strike ducks the music.
  - `chain` plays a short electric snap that rises two semitones per depth, capped at an octave. An Arc jump is a longer, brighter sizzle.
  - `siphonFed` plays a down-sucking gurgle with a fed hum.
- **Forces:**
  - Gust is a wide rising whoosh. Draft is air drawn in and falling.
  - `push` is a wet scrape, or a hiss with a skate ring when the cause is `slide`.
  - `pushResisted` is an iron anchor clank. `bump` is a heavy wet thud with a small duck. `pushEdge` is silent, as the rules say.
  - `fall` is a falling whistle, then a far splash. `eaten` is a crunch swallowed by a gulp. `mired` and `unmired` are squelches.
- **Damage:**
  - A Drowned hit is a wet thwack. Armour rings off a hull. A wright hit is heavier, with a breath. Shatter adds an ice break.
  - A Drowned death collapses into bubbling water. A boss death adds the groan.
  - A wright falling is a slow iron bell. `death` and `wrightDown` for the same wright de-duplicate.
- **The storm-glass:**
  - `houseHit` is a timber crack and a guttering lamp, then a glass clink.
  - The clink rings lower as the glass empties: rate 0.7 + 0.3 × glass/glassMax.
  - At 0 the glass cracks and its shards fall instead.
- **Cold:** freeze and rime/frost tiles are glassy notes crystallising upward. A round-end thaw is a crack and a drip.
- **Terrain:** flood is rushing water. Dig is a churn. A wet band is a patter at its middle tile.
- **The Almanac:**
  - Draw is a page turn.
  - Each weather has a stinger: rain swell, wind, frost shimmer, a squall thunder plus rain, a fog foghorn, and one clear calm bell.
- **The Drowned:**
  - Steps are squelches, one per path tile (capped at 5, 0.15 s apart). A wright's step is a boot on wet stone.
  - An intent posts with a hollow tick.
  - **Attacks:** melee is a pincer snap. Lob is a wet launch, a whistle and a splat. Flood is a surge. Line is the Dredger's grind. Pull is the Maelstrom's groan. Strikes are the Engine's iron gears.
  - Surface is a rising gurgle breaking the water. Spawn marks are rising bubbles.
  - Boss phase is the groan, then gears, with a full duck.
- **Flow:**
  - The wrights' turn is a lamp bell. The Drowned's turn is two low drum beats, like a heart.
  - Battle start is a low horn, D then A. Won is a warm D major bell arpeggio. Lost is a falling minor toll.
  - Rewind is a reversed swell. Undo is a short whoosh. Deploy is a landing thump.
  - Glass restored and core gained are bright bell figures.
- **Hold length:** `play()` returns a short hold the scene can wait on: at most 0.8 s, and only for strikes, house hits, boss phase and the end of a battle. Tails ring past it, and the scene never waits for them.

**UI cues (ui bus, dry):**
- tap is a wooden tick.
- select is two rising glass notes.
- invalid is a muffled double knock.
- confirm is a lamp-warm bell with a fifth.
- cancel is a soft fall.

**Music (music bus):**
- **Drone:** D2/A2/D3, saw and triangle through a slow lowpass, on a 16 s loop.
- **Shanty phrases:** about every 20 to 40 s, a short phrase in D dorian on a far reed voice. There are six motifs, all resolving home to D, sometimes an octave down, at 72 bpm.
- **Tension pulse:** a muffled two-beat drum loop. It comes in during the Drowned's turn and the surface step, and when the glass is at 2 or less. When tense, the phrases also come sooner and lower.
- **Fen:** frogs and an occasional curlew fill the gaps, panned wide.
- **Ducking:** big events duck the music bed under its own bus-scale key (`sw-duck`). It drops to 30% in about 80 ms, holds 0.6 s and recovers over about 1.4 s. The battle end stops the bed.

**Mixer.** The engine's master, music, sfx and ui buses are persisted with `persistMixer(ctx.audio, { game: 'squallwright' })`. They are saved through the engine save store at key `thunderclap:squallwright:audio`, guarded against double binding. Audio unlocks on the first gesture: `createGame` attaches the engine. Loops started before unlock begin when it unlocks, and one-shots before unlock are dropped by the engine.

### Contracts exposed
```ts
// src/audio/index.ts
export const createAudio: (ctx: SwCtx) => SwAudio; // satisfies CreateAudio (C11)
export function createAudioLayer(engine: AudioEngine, seed?: number): SwAudio;
export interface SwAudio extends AudioLayer {
  readonly engine: AudioEngine;
  readonly ready: Promise<void>;            // every sound rendered
  volume(bus: 'master' | 'music' | 'sfx'): number;
  setVolume(bus: 'master' | 'music' | 'sfx', volume: number): void;
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  toggleMute(): boolean;
  setAmbience(on: boolean): void;  readonly ambienceOn: boolean;
  setMusic(on: boolean): void;     readonly musicOn: boolean;
  setWeather(kind: WeatherKind | null, wide?: boolean): void; // dev
  sound(name: string, opts?: { gain?: number; rate?: number; pan?: number }): void; // dev
  setTension(t: number): void;
}
export const MIXER_KEY = 'squallwright';
// src/audio/cues.ts (pure)
export function planCues(events: readonly GameEvent[], state: GameState, rand?: () => number): CuePlan;
```
How the layer reads C11:
- `sync(state)` starts the ambience and the bed, and follows `battle.almanac.current` and the glass.
- `play(events, state)` returns the hold in seconds.
- `update(dt)` runs the bed, the distant thunder and the duck envelope. It allocates nothing per frame; a phrase or thunder schedules a few plays every few seconds.
- `cue(name)` plays a UI cue.

### Verified vs assumed
- **Verified:**
  - `pnpm check` passes with 129 tests, 25 of them audio. `pnpm build` and check-dist pass.
  - All 87 specs pass `validateSpec`. They were rendered in headless Chromium: no NaNs, peaks 0.35 to 0.9, the whole bank in about 0.7 s.
  - `?scene=audio` at 1280×720 and 667×375 reaches "Sound is on" and plays every event group with no console errors. The only warnings are the engine's own "warm" render-pass ones, which other scenes show too.
  - Mute and a music level survive a reload: the key `thunderclap:squallwright:audio` is written.
  - Every `GameEvent` type is covered by `cues.test.ts`; `pushEdge`, `dry` and `calm` are deliberately silent.
  - Screenshots are in `docs/design/screens/local/audio/` (git-ignored).
- **Assumed:**
  - The mix by ear. I could not listen here. Levels come from the rendered peaks and RMS and from the sibling games' habits, so the PM should listen and tune `mix.ts` and the gains in `bank.ts`.
  - The battle scene calls `sync` on battle entry and on each state, and calls `play` per group as C11 says. Nothing on main imports `createAudio` yet, so audio is not in the prod bundle until the battle lane wires it.
  - Boss defs are `maelstrom` and `engine` (content `units.json`). Attack sounds follow intent kind, not def.

### Proposed decisions
- Mixer persistence lives in the audio layer (`persistMixer` with game `squallwright`) and not in `engine.ts`'s options. If the PM would rather set `mixerKey` in `engineOptions`, delete the call in `setup()`; the WeakSet guard makes either safe.
- `play()` hold lengths stay short (≤ 0.8 s), so sound never slows the board. Thunder tails run under the next groups.

### Open issues
- Nothing is mixed by ear yet (see above).
- The HUD/settings lane needs a visible mute and volume control. `SwAudio` has the methods, but this lane owns no HUD.
- Fog's lowpass uses one biquad per ambience voice (5 in all), which is fine. The distant-thunder one-shots are not filtered under fog.

### Requests
- Battle/HUD lane: create the layer with `createAudio(ctx)` once per battle scene and `dispose()` it on exit. Call `audio.cue(...)` for taps, selects, invalid taps, confirm and cancel. Put a mute toggle (`toggleMute()`) somewhere reachable.
- Optional: export the scene's group pacing (the 0.35 s per group I assumed in the dev board) so the dev board can match it exactly.

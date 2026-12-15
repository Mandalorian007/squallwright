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

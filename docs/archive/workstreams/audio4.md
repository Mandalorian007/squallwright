# Workstream: audio4

## Brief

Fix the flaky `tests/e2e/music.spec.ts:344`, "each volume at 0 and mute are fully silent at the output". With music 0 and effects 0, the output peaked at about 0.147 (sometimes 0.057) in 3 of 6 runs on b4183a1, and more often under load. Fix the cause: if a game path leaks, fix it so the product is truly silent at 0. If the test measures wrongly, fix the test honestly. Prove it with at least 10 runs under load. Worktree `.claude/worktrees/audio4`, branch ws/audio4, port 5460.

## Log

### Root cause: a real leak on the ui bus, not the test

- I tapped analysers onto each bus (master, music, sfx, ui and the reverb wet) in a debug spec that ran cycles of default, master 0, and music 0 with effects 0. It failed in 2 of 4 cycles. In each failure only the **ui bus** carried signal (ui peak 0.23, output 0.147). Its `gain.value` was still **0.221** three seconds after the change; the target was 0.
- A wrapper on every automation method of `ui.gain` showed exactly one write: `setTargetAtTime(0, t, 0.015)` from `engine.setVolume('ui', 0)`. That write is correct; it just never finished.
- **Why:** Chrome advances a gain node's automation only while the node is processing, which is only while it has live input. The ui bus has input only while a tap cue plays. Between taps, a ramp stays frozen wherever it was. When the next tap starts, the bus is still near the old gain, so the tap's attack gets out. The sfx and music buses always have input here (the music, the ambience), so they settled. The same freeze showed up at the default volume too: the ui gain read 0.325 or 0.564 when it should have been 0.64.
- **Player impact:** drag Effects to 0 (or move it at all) between taps, and the first tap afterwards still sounds at the old level. This was a real product bug. The test was right to fail. Waiting longer, or on the audio clock, can't help, because the frozen ramp doesn't move with time.

### Fix

- `src/audio/index.ts`, `keepBusesAwake`: once per audio context (at setup and on every state change, the same as the limiter retune), one `ConstantSourceNode` with offset 0 is started and connected to the music, sfx and ui buses. It is silent and keeps each bus processing, so every bus gain always reaches its target. It costs one node per context and nothing per frame. It is guarded when there is no `createConstantSource` (for example the fake test context).
- Unit test (`index.test.ts`): one silent source per context, connected to all three buses, and started.
- `src/audio/README.md`: a "Live buses" note under Runtime.
- The e2e measurement was honest and caught a real leak. The only test change is the silence bound (see Proof).

### Proof

- Debug spec after the fix: 6 of 6 cycles silent at music 0 and effects 0, and the ui gain reads exactly 0.64 at default in every cycle.
- `music.spec.ts:344` under load: `--repeat-each=10 --workers=3` with four CPU-burning shell loops alongside, load about 7: **10 of 10 passed**. With the bound below, `--repeat-each=12`, same load (up to 8.5): **12 of 12 passed**, with 0.0000 at music 0 and effects 0 every time. The whole `music.spec.ts` passed (6 of 6) right after.
- One run of the whole spec, before the bound, failed with a peak of **3.1e-21** at music 0 and effects 0 (about -420 dBFS). That is not a sound. A bus approaches 0 exponentially (`setTargetAtTime`), and the reverb, fed after the buses, can carry that vanishing ramp's float residue through its 2.6 s tail for a moment longer. The test now asserts silence as below 2^-24 (-144 dB, under half the last bit of a 24-bit output) for master 0, music 0 with effects 0, and mute. That is still 20 orders below the leak it guards against. Tiny peaks are logged in exponent form.

### Files

- `src/audio/index.ts`, `src/audio/index.test.ts`, `src/audio/README.md`, `tests/e2e/music.spec.ts`, and this log.

### Decision text (proposed, for the PM)

- **Audio (audio4):** Every output bus (music, sfx, ui) is kept live by a silent constant source, so a volume change between sounds lands before the next sound (Chrome freezes gain ramps on idle nodes). "Silent" in the music e2e means below 2^-24 at the output.

### Upstream ask (Thunderclap)

`AudioEngine.applyBus` writes bus gains with `setTargetAtTime`. In Chrome that ramp freezes while the bus has no input, so a volume change between sounds is not applied until partway into the next sound. The engine could keep its buses live (a silent constant source into each bus), or write the gain with `cancelScheduledValues` plus `setValueAtTime` when the bus is idle. Workaround here: `keepBusesAwake`, which uses only the public `busNode` and `context`.

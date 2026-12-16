/**
 * The master bus's numbers: the limiter in front of the output and how the ui bus follows the
 * Effects slider. Pure; `index.ts` applies them to the engine, `preview.ts` measures them.
 */

/**
 * The master limiter: the engine's compressor between master and the output, retuned. The
 * engine's default (-1 dB, hard knee, ratio 20) lets a loud battle beat at fast playback reach
 * 1.03 (its makeup gain lifts the ceiling past full scale). This one is gentle: a soft knee from
 * -12 dB, ratio 12, so a single big sound passes untouched and only a pile-up is held down. The
 * compressor adds its own makeup gain (about +5 dB at these settings); `trim` on the master bus
 * in front of it takes that back, so the mix below the knee is as loud as it was, and the music
 * and sfx balance does not move. Measured in `tests/e2e/music.spec.ts` (`measureLimiter`).
 */
export const MASTER_LIMITER = {
  threshold: -12,
  knee: 8,
  ratio: 12,
  attack: 0.002,
  release: 0.2,
  trim: 0.565,
} as const;
/** The ui bus (taps and selects, no slider of its own) sits this far under the sfx bus. */
export const UI_OF_SFX = 0.8 / 0.9;

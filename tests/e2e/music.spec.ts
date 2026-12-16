/**
 * Music (ws/music), checked structurally in the real browser: every theme at every tension
 * tier and every stinger is rendered offline (`OfflineAudioContext`, through the same specs and
 * director buffers the game plays) and measured against the sfx at the default bus volumes.
 * Then the music board drives the live director: a theme starts, the boss phase changes it,
 * a stinger plays.
 *
 * Loudness is the loudest 400 ms RMS (src/audio/preview.ts). Not an ear test: the sound is
 * judged by hand on the board (`?scene=music`).
 */
import { expect, test } from './fixtures';
import { boot, DEV_URL, screen } from './helpers';

interface Level {
  rms: number;
  mean: number;
  peak: number;
  db: number;
}
interface Report {
  themes: Record<string, Record<'calm' | 'act' | 'dire', Level>>;
  stingers: Record<string, Level>;
  sfx: { ambience: Level; events: Record<string, Level> };
}

const db = (x: number) => 20 * Math.log10(Math.max(1e-9, x));

test.describe('music', () => {
  test('every theme and stinger sounds, never clips, and sits under the sfx', async ({ page }) => {
    test.setTimeout(180_000);
    await boot(page, `${DEV_URL}?scene=music`);
    await expect(screen(page, 'dev:music')).toBeAttached();
    const report = (await page.evaluate(async () => {
      const w = window as unknown as {
        __swMusic: { measure(t: readonly string[], s: readonly string[], sec: number): unknown };
      };
      return w.__swMusic.measure(
        ['title', 'reedwater', 'gale-cliffs', 'rime-fens', 'drowned-bay', 'maelstrom', 'engine'],
        [
          'battleWon',
          'battleLost',
          'runWon',
          'runLost',
          'glassMended',
          'upgradeChosen',
          'regionChosen',
        ],
        6,
      );
    })) as Report;

    const lines: string[] = [];
    const sfx = report.sfx;
    const hit = sfx.events['house.hit']!;
    const sfxPeak = Math.max(...Object.values(sfx.events).map((e) => e.peak));
    lines.push(`sfx rain bed ${db(sfx.ambience.rms).toFixed(1)} dB`);
    for (const [k, v] of Object.entries(sfx.events))
      lines.push(`sfx ${k} ${db(v.rms).toFixed(1)} dB (peak ${db(v.peak).toFixed(1)})`);
    for (const [id, tiers] of Object.entries(report.themes))
      lines.push(
        `${id}: ${Object.entries(tiers)
          .map(([t, v]) => `${t} ${db(v.rms).toFixed(1)} (peak ${db(v.peak).toFixed(1)})`)
          .join(', ')}`,
      );
    for (const [s, v] of Object.entries(report.stingers))
      lines.push(`stinger ${s} ${db(v.rms).toFixed(1)} dB (peak ${db(v.peak).toFixed(1)})`);
    console.log(lines.join('\n'));

    for (const [id, tiers] of Object.entries(report.themes)) {
      for (const [tier, v] of Object.entries(tiers)) {
        const at = `${id}/${tier}`;
        // Sounds: well above silence.
        expect.soft(v.mean, at).toBeGreaterThan(10 ** (-50 / 20));
        // Never clips, with headroom.
        expect.soft(v.peak, at).toBeLessThan(0.5);
        // Sits under the sfx: its loudest moment at least 4 dB under the rain bed and under a
        // house hit, its peak at least 10 dB under the loudest battle sound.
        expect.soft(db(v.rms), at).toBeLessThan(db(sfx.ambience.rms) - 4);
        expect.soft(db(v.rms), at).toBeLessThan(db(hit.rms) - 4);
        expect.soft(db(v.peak), at).toBeLessThan(db(sfxPeak) - 10);
      }
      // Tension adds weight: each tier is at least as loud as the one below (within 0.5 dB).
      expect.soft(db(tiers.act.rms), id).toBeGreaterThan(db(tiers.calm.rms) - 0.5);
      expect.soft(db(tiers.dire.rms), id).toBeGreaterThan(db(tiers.act.rms) - 0.5);
    }
    for (const [s, v] of Object.entries(report.stingers)) {
      expect.soft(v.mean, s).toBeGreaterThan(10 ** (-50 / 20));
      expect.soft(v.peak, s).toBeLessThan(0.5);
      // A stinger may stand a little prouder than the themes, still under a house hit.
      expect.soft(db(v.rms), s).toBeLessThan(db(hit.rms) - 2);
    }
  });

  test('the board drives the live director: theme, boss phase, stinger', async ({ page }) => {
    test.setTimeout(90_000);
    await boot(page, `${DEV_URL}?scene=music`);
    const stats = () =>
      page.evaluate(() =>
        (
          window as unknown as { __swMusic: { layer: { musicStats(): unknown } } }
        ).__swMusic.layer.musicStats(),
      ) as Promise<{ theme: string | null; stems: number; tier: string; stingerVoices: number }>;
    // Every button is a 44 px target.
    for (const b of await page.getByTestId('music-board').getByRole('button').all()) {
      const box = await b.boundingBox();
      expect.soft(box!.height).toBeGreaterThanOrEqual(44);
      expect.soft(box!.width).toBeGreaterThanOrEqual(44);
    }
    await page.getByTestId('theme-maelstrom').click();
    await expect.poll(async () => (await stats()).theme, { timeout: 30_000 }).toBe('maelstrom');
    expect.soft((await stats()).stems).toBe(4);
    await page.getByTestId('tier-glass').click();
    await expect.poll(async () => (await stats()).tier).toBe('dire');
    await page.getByTestId('theme-engine').click();
    await expect.poll(async () => (await stats()).theme, { timeout: 30_000 }).toBe('engine');
    await page.getByTestId('stinger-battleWon').click();
    await expect.poll(async () => (await stats()).stingerVoices, { timeout: 15_000 }).toBe(1);
    await page.getByTestId('theme-stop').click();
    await expect.poll(async () => (await stats()).theme).toBeNull();
  });
});

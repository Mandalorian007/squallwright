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
        [
          'title',
          'reedwater',
          'gale-cliffs',
          'rime-fens',
          'drowned-bay',
          'maelstrom',
          'engine',
          'dredger',
          'anchor',
          'choir',
        ],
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
    // The same stinger asked again while it rings does not stack.
    await page.getByTestId('stinger-battleWon').click();
    await page.waitForTimeout(200);
    expect.soft((await stats()).stingerVoices).toBe(1);
    await page.getByTestId('theme-stop').click();
    await expect.poll(async () => (await stats()).theme).toBeNull();
  });

  test('region boss themes render and play within budget on a 4x CPU throttle', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await boot(page, `${DEV_URL}?scene=music`);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const stats = () =>
      page.evaluate(() =>
        (
          window as unknown as { __swMusic: { layer: { musicStats(): unknown } } }
        ).__swMusic.layer.musicStats(),
      ) as Promise<{ theme: string | null; stems: number; melodyVoices: number }>;
    /** Frame gaps (ms) over `ms`, from requestAnimationFrame. */
    const frames = (ms: number) =>
      page.evaluate(
        (ms) =>
          new Promise<number[]>((done) => {
            const gaps: number[] = [];
            let last = performance.now();
            const end = last + ms;
            const tick = (t: number) => {
              gaps.push(t - last);
              last = t;
              if (t < end) requestAnimationFrame(tick);
              else done(gaps);
            };
            requestAnimationFrame(tick);
          }),
        ms,
      );
    const p95 = (g: number[]) => [...g].sort((a, b) => a - b)[Math.floor(g.length * 0.95)]!;
    /** Start a theme from silence; frames while it renders, then while it plays. */
    const measure = async (id: string) => {
      await page.getByTestId('theme-stop').click();
      await expect.poll(async () => (await stats()).theme, { timeout: 30_000 }).toBeNull();
      const t0 = Date.now();
      await page.getByTestId(`theme-${id}`).click();
      const during = await frames(1500);
      await expect.poll(async () => (await stats()).theme, { timeout: 60_000 }).toBe(id);
      const ready = Date.now() - t0;
      const playing = await frames(4000);
      return { ready, render: Math.max(...during), play: p95(playing) };
    };
    // The board's own frames at 4x, with no music: the baseline. Frame gaps come in whole display
    // frames (16.7 ms), and on a shared machine one 3 s sample moves by a frame or two from run
    // to run, so the baseline is sampled again beside each boss theme and the bound allows one
    // display frame over it.
    const FRAME = 1000 / 60;
    const silence = async () => {
      await page.getByTestId('theme-stop').click();
      await expect.poll(async () => (await stats()).theme, { timeout: 30_000 }).toBeNull();
      return p95(await frames(3000));
    };
    let idle = p95(await frames(3000));
    const lines = [`idle p95 ${idle.toFixed(0)} ms at 4x`];
    const pairs = [
      ['dredger', 'reedwater'],
      ['anchor', 'gale-cliffs'],
      ['choir', 'rime-fens'],
    ] as const;
    for (const [boss, region] of pairs) {
      const r = await measure(region);
      const b = await measure(boss);
      idle = Math.max(idle, await silence());
      for (const [id, m] of [
        [region, r],
        [boss, b],
      ] as const)
        lines.push(
          `${id}: ready ${m.ready} ms, worst frame while rendering ${m.render.toFixed(0)} ms, ` +
            `playing p95 ${m.play.toFixed(0)} ms`,
        );
      // Playing a theme is buffer playback: no cost over the board's own frames.
      expect.soft(b.play, boss).toBeLessThanOrEqual(idle * 1.25 + FRAME);
      // Rendering costs about what the region theme's does (the render yields between stems).
      expect.soft(b.render, boss).toBeLessThan(Math.max(r.render, idle) * 1.6 + 50);
      // Ready in time for a battle's opening even on a slow phone (the old theme plays on
      // meanwhile). Render time varies run to run on a shared machine, so the bound is absolute.
      expect.soft(b.ready, boss).toBeLessThan(15_000);
    }
    lines.push(`idle p95 over the run ${idle.toFixed(0)} ms`);
    console.log(lines.join('\n'));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });
});

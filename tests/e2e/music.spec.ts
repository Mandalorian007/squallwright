/**
 * Music (ws/music), checked structurally in the real browser: every theme at every tension
 * tier and every stinger is rendered offline (`OfflineAudioContext`, through the same specs and
 * director buffers the game plays) and measured against the sfx at the default bus volumes.
 * Then the music board drives the live director: a theme starts, the boss phase changes it,
 * a stinger plays.
 *
 * Then the master bus (audio3): the limiter on a loud battle beat, before and after; every
 * volume control and mute going fully silent, measured live at the output; no one-sample spikes
 * in any buffer; the chunked stem render matching a whole render.
 *
 * Loudness is the loudest 400 ms RMS (src/audio/preview.ts). Not an ear test: the sound is
 * judged by hand on the board (`?scene=music`).
 */
import { expect, test } from './fixtures';
import { boot, DEV_URL, screen } from './helpers';

// Page-side imports from the dev server (a template string, so Node never resolves the path).
type PreviewModule = typeof import('../../src/audio/preview');
type MasterModule = typeof import('../../src/audio/master');
type ScoreModule = typeof import('../../src/audio/score');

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
    await page.waitForTimeout(200); // sleep-ok: negative check, a second voice would start within it
    expect.soft((await stats()).stingerVoices).toBe(1);
    await page.getByTestId('theme-stop').click();
    await expect.poll(async () => (await stats()).theme).toBeNull();
  });

  test('region boss themes render and play within budget on a 4x CPU throttle', async ({
    page,
  }) => {
    test.setTimeout(240_000);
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
    /** Long scripts (ms) in long animation frames since `watch()`: the main thread's own work. */
    const watch = () =>
      page.evaluate(() => {
        const w = window as unknown as { __swLoaf?: number[]; __swObs?: PerformanceObserver };
        w.__swObs?.disconnect();
        const got: number[] = [];
        w.__swLoaf = got;
        w.__swObs = new PerformanceObserver((list) => {
          // The render's own tasks (timer yields and their promise chains), not the board's
          // frame callbacks or the engine's unlock on the tap.
          for (const e of list.getEntries() as unknown as {
            scripts: { duration: number; invokerType: string }[];
          }[])
            for (const sc of e.scripts)
              if (sc.invokerType === 'user-callback' || sc.invokerType === 'resolve-promise')
                got.push(sc.duration);
        });
        w.__swObs.observe({ type: 'long-animation-frame' });
      });
    const longest = () =>
      page.evaluate(() => {
        const w = window as unknown as { __swLoaf?: number[]; __swObs?: PerformanceObserver };
        w.__swObs?.disconnect();
        return Math.max(0, ...(w.__swLoaf ?? []));
      });
    /**
     * Main-thread work so far (ms of tasks, at the throttle): the render's own cost. Wall time to
     * ready also counts every yielded frame and the audio thread's offline render, so it swings
     * with the machine's load (a gate once saw 17 s where runs give 3–5 s); this does not.
     */
    await cdp.send('Performance.enable');
    const work = async () => {
      const { metrics } = await cdp.send('Performance.getMetrics');
      return (metrics.find((m) => m.name === 'TaskDuration')?.value ?? 0) * 1000;
    };
    /** Start a theme from silence; frames while it renders, then while it plays. */
    const measure = async (id: string) => {
      await page.getByTestId('theme-stop').click();
      await expect.poll(async () => (await stats()).theme, { timeout: 30_000 }).toBeNull();
      await watch();
      const w0 = await work();
      const t0 = Date.now();
      await page.getByTestId(`theme-${id}`).click();
      const during = await frames(1500);
      await expect.poll(async () => (await stats()).theme, { timeout: 60_000 }).toBe(id);
      const ready = Date.now() - t0;
      // Less the board's own frames over the same time (its rate measured at idle).
      const busy = (await work()) - w0 - idleRate * ready;
      const task = await longest();
      const playing = await frames(4000);
      return { ready, busy, render: Math.max(...during), task, play: p95(playing) };
    };
    /**
     * The old way, for the record: the sync work of rendering each stem whole (`renderSound` on
     * the whole spec builds every node and fills every noise buffer in one task).
     */
    const wholeTask = (id: string) =>
      page.evaluate(async (id) => {
        const p = (await import(`/src/audio/${'preview'}.ts`)) as PreviewModule;
        return p.wholeStemTask(id as 'dredger');
      }, id);
    /**
     * The chunked render's longest task, timed the same way as the whole one. The best of three:
     * a pause from the machine or the collector only ever adds time, and it does not land on the
     * same chunk three times, while a chunk that is really too big is slow every time. (The long
     * scripts seen while a theme renders are printed too, but they also count whatever else ran
     * on the page, and one stray 200 ms script once failed a gate.)
     */
    const chunkTask = (id: string) =>
      page.evaluate(async (id) => {
        const p = (await import(`/src/audio/${'preview'}.ts`)) as PreviewModule;
        let best = Number.POSITIVE_INFINITY;
        for (let i = 0; i < 3; i++) best = Math.min(best, await p.chunkedStemTask(id as 'dredger'));
        return best;
      }, id);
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
    const i0 = await work();
    const it0 = Date.now();
    let idle = p95(await frames(3000));
    const idleRate = ((await work()) - i0) / (Date.now() - it0);
    const lines = [
      `idle p95 ${idle.toFixed(0)} ms at 4x, board work ${(idleRate * 100).toFixed(0)}% of the time`,
    ];
    const pairs = [
      ['dredger', 'reedwater'],
      ['anchor', 'gale-cliffs'],
      ['choir', 'rime-fens'],
    ] as const;
    for (const [boss, region] of pairs) {
      const r = await measure(region);
      const b = await measure(boss);
      const old = await wholeTask(boss);
      const chunk = await chunkTask(boss);
      idle = Math.max(idle, await silence());
      for (const [id, m] of [
        [region, r],
        [boss, b],
      ] as const)
        lines.push(
          `${id}: ready ${m.ready} ms, main-thread work ${m.busy.toFixed(0)} ms, longest task ${m.task.toFixed(0)} ms, worst frame while ` +
            `rendering ${m.render.toFixed(0)} ms, playing p95 ${m.play.toFixed(0)} ms`,
        );
      lines.push(
        `${boss}: one whole stem render (the old way) was a ${old.toFixed(0)} ms task, ` +
          `the longest chunk a ${chunk.toFixed(0)} ms task`,
      );
      // Playing a theme is buffer playback: no cost over the board's own frames.
      expect.soft(b.play, boss).toBeLessThanOrEqual(idle * 1.25 + FRAME);
      // Rendering is chunked: its longest task is well under the old whole-stem one, measured
      // moments apart under the same load (a ratio, so the machine's load cancels).
      expect.soft(chunk, boss).toBeLessThan(old * 0.5);
      expect.soft(b.render, boss).toBeLessThan(Math.max(r.render, idle) * 1.6 + 50);
      // The render's work, not wall time, which swings with the machine's load. Under 3 s of
      // main-thread work at 4x keeps a boss theme ready well inside a battle's opening on a slow
      // phone (the old theme plays on meanwhile); the boss is also prepared on the reward screen.
      expect.soft(b.busy, boss).toBeLessThan(3000);
    }
    lines.push(`idle p95 over the run ${idle.toFixed(0)} ms`);
    console.log(lines.join('\n'));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });

  test('the master limiter holds a loud beat under full scale and leaves the mix alone', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await boot(page, `${DEV_URL}?scene=music`);
    const r = await page.evaluate(async () => {
      const p = (await import(`/src/audio/${'preview'}.ts`)) as PreviewModule;
      const { MASTER_LIMITER } = (await import(`/src/audio/${'master'}.ts`)) as MasterModule;
      // The engine's own default, which the game used before.
      const engine = { threshold: -1, knee: 0, ratio: 20, attack: 0.003, release: 0.25, trim: 1 };
      return {
        before: await p.measureLimiter(engine),
        after: await p.measureLimiter({ ...MASTER_LIMITER }),
      };
    });
    const f = (x: number) => x.toFixed(3);
    for (const [k, v] of Object.entries(r))
      console.log(
        `limiter ${k}: loud beat peak ${f(v.stackPeakIn)} in, ${f(v.stackPeakOut)} out; ` +
          `music ${v.musicDb.toFixed(2)} dB, rain ${v.ambienceDb.toFixed(2)} dB; ` +
          `bolt peak ${f(v.boltPeakIn)} in, ${f(v.boltPeakOut)} out`,
      );
    // The beat goes past full scale into the master; the engine default let it out at about 1.
    expect(r.before.stackPeakIn).toBeGreaterThan(0.95);
    // Now nothing comes near clipping...
    expect(r.after.stackPeakOut).toBeLessThan(0.85);
    expect(r.after.stackPeakOut).toBeLessThan(r.before.stackPeakOut - 0.1);
    // ...and below the knee the mix is as loud as it was (the balance does not move).
    expect(Math.abs(r.after.musicDb)).toBeLessThan(0.5);
    expect(Math.abs(r.after.ambienceDb)).toBeLessThan(0.5);
    expect(Math.abs(r.after.musicDb - r.after.ambienceDb)).toBeLessThan(0.2);
    // A single bolt passes almost untouched (within 1 dB).
    expect(Math.abs(20 * Math.log10(r.after.boltPeakOut / r.after.boltPeakIn))).toBeLessThan(1);
  });

  test('each volume at 0 and mute are fully silent at the output', async ({ page }) => {
    test.setTimeout(90_000);
    await boot(page, `${DEV_URL}?scene=music`);
    // A tap unlocks the audio; the theme plays music, the board's taps play ui cues.
    await page.getByTestId('theme-maelstrom').click();
    const stats = () =>
      page.evaluate(() =>
        (
          window as unknown as { __swMusic: { layer: { musicStats(): unknown } } }
        ).__swMusic.layer.musicStats(),
      ) as Promise<{ theme: string | null }>;
    await expect.poll(async () => (await stats()).theme, { timeout: 30_000 }).toBe('maelstrom');
    /** Output peak over `ms` while the music plays and an sfx and a ui cue fire every 150 ms. */
    const peak = (set: Record<string, number | boolean>, ms = 1500) =>
      page.evaluate(
        async ([set, ms]) => {
          type Bus = 'master' | 'music' | 'sfx';
          const w = window as unknown as {
            __sw: {
              ctx: { audio: { limiter: AudioNode | null; context: AudioContext | null } };
            };
            __swMusic: {
              layer: {
                setVolume(b: Bus, v: number): void;
                setMuted(m: boolean): void;
                sound(n: string): void;
                cue(n: string): void;
              };
            };
          };
          const layer = w.__swMusic.layer;
          const engine = w.__sw.ctx.audio;
          const ctx = engine.context!;
          for (const b of ['master', 'music', 'sfx'] as const)
            layer.setVolume(b, (set[b] as number | undefined) ?? 0.8);
          layer.setMuted(Boolean(set.muted));
          // Let the volume ramps settle and the last case's reverb tail (2.6 s) ring out: the
          // reverb return joins after the buses, so a tail from louder settings is not this case.
          await new Promise((r) => setTimeout(r, 3000));
          const an = ctx.createAnalyser();
          an.fftSize = 2048;
          engine.limiter!.connect(an);
          const data = new Float32Array(an.fftSize);
          let top = 0;
          const end = performance.now() + ms;
          let next = 0;
          await new Promise<void>((done) => {
            const tick = () => {
              const now = performance.now();
              if (now >= next) {
                layer.sound('bolt.crack');
                layer.cue('tap');
                next = now + 150;
              }
              an.getFloatTimeDomainData(data);
              for (const v of data) top = Math.max(top, Math.abs(v));
              if (now < end) setTimeout(tick, 10);
              else done();
            };
            tick();
          });
          engine.limiter!.disconnect(an);
          return top;
        },
        [set, ms] as const,
      );
    const cases = {
      default: { master: 0.8, music: 0.7, sfx: 0.9 },
      'master 0': { master: 0, music: 0.7, sfx: 0.9 },
      'music 0 and effects 0': { master: 0.8, music: 0, sfx: 0 },
      muted: { master: 0.8, music: 0.7, sfx: 0.9, muted: true },
    } as const;
    const got: Record<string, number> = {};
    for (const [k, set] of Object.entries(cases)) got[k] = await peak(set);
    // Music 0 alone and effects 0 alone leave the other one sounding.
    got['music 0'] = await peak({ master: 0.8, music: 0, sfx: 0.9 });
    got['effects 0'] = await peak({ master: 0.8, music: 0.7, sfx: 0 });
    console.log(
      Object.entries(got)
        .map(
          ([k, v]) => `output peak, ${k}: ${v < 1e-4 && v > 0 ? v.toExponential(1) : v.toFixed(4)}`,
        )
        .join('\n'),
    );
    expect(got.default).toBeGreaterThan(0.01);
    expect(got['music 0']).toBeGreaterThan(0.01);
    expect(got['effects 0']).toBeGreaterThan(0.001);
    // Silent means nothing reaches a 24-bit output: under half its last bit (2^-24, -144 dB).
    // Not exactly 0, because a bus ramps to 0 exponentially (setTargetAtTime), and the reverb,
    // fed after the buses, spreads that vanishing ramp over its 2.6 s tail: a float residue
    // near 1e-21 can still be in the output 3 s later. Any real sound is many orders above
    // this: the ui-bus leak this guards against (audio4) peaked at 0.147.
    const SILENT = 2 ** -24;
    expect(got['master 0']).toBeLessThan(SILENT);
    expect(got['music 0 and effects 0']).toBeLessThan(SILENT);
    expect(got.muted).toBeLessThan(SILENT);
    await peak({ master: 0.8, music: 0.7, sfx: 0.9 }, 10);
  });

  test('no buffer has a one-sample spike, and chunked stems match whole renders', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await boot(page, `${DEV_URL}?scene=music`);
    const r = await page.evaluate(async () => {
      const p = (await import(`/src/audio/${'preview'}.ts`)) as PreviewModule;
      const { THEME_IDS, STINGERS } = (await import(`/src/audio/${'score'}.ts`)) as ScoreModule;
      return {
        spikes: await p.scanSpikes(THEME_IDS, STINGERS),
        chunks: await p.checkChunks(['reedwater', 'dredger', 'anchor', 'choir', 'maelstrom']),
      };
    });
    // Music (stems, notes, stingers) is tonal: any lone spike there is the start-time bug. The
    // sfx are logged only: noise and crackle are spiky by nature (the sfx starts are covered by
    // the safe-start unit test and the click scan).
    const all = Object.entries(r.spikes) as [string, number][];
    const music = all.filter(([k]) => !k.startsWith('sfx '));
    const bad = music.filter(([, n]) => n > 0);
    const sfx = all.filter(([k, n]) => k.startsWith('sfx ') && n > 0);
    console.log(
      `spikes: ${music.length} music buffers scanned, ${bad.length} with spikes` +
        (bad.length ? ` (${bad.map(([k, n]) => `${k} ${n}`).join(', ')})` : '') +
        `; ${sfx.length} of ${all.length - music.length} sfx have noise peaks the scan counts`,
    );
    expect(bad).toEqual([]);
    for (const c of r.chunks) {
      console.log(
        `${c.stem}: ${c.chunks} chunks (max ${c.maxLayers} layers), peak ${c.peak.toFixed(3)}, ` +
          `max diff ${c.maxDiff.toExponential(1)}, diff energy ${c.diffDb.toFixed(1)} dB`,
      );
      // The same music: the difference is the quiet tails a chunk stops after (-30 dB or less).
      expect.soft(c.diffDb, c.stem).toBeLessThan(-30);
      expect.soft(c.maxDiff, c.stem).toBeLessThan(0.01);
    }
  });
});

/**
 * Accessibility (docs/archive/workstreams/a11y.md): at the two phone-landscape viewports (D-012) the HUD
 * meets WCAG AA text contrast, an 11 px text floor and 44 px tap targets; every control has an
 * accessible name and a visible keyboard focus; the turn banner and the readout are live regions
 * and the result opens as an alert dialog; reduced motion and more contrast are honoured.
 *
 * Evidence for humans (git-ignored), in docs/design/screens/local/a11y/:
 * - colour-vision montages (normal, protanopia, deuteranopia, tritanopia; Machado 2009) of the
 *   HUD, the battle and the fx board's weather states;
 * - the lightning flash rate (WCAG 2.3.1), measured frame by frame on a fake 60 Hz clock.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { CVD_MATRIX, CVDS } from '../../src/game/a11y/colour';
import { measureFlashes } from '../../src/game/a11y/flash';
import { expect, test } from './fixtures';
import {
  animationsDone,
  boot,
  cameraStill,
  copy,
  DEV_URL,
  frames,
  SCREENS_DIR,
  shot,
} from './helpers';

const OUT = join(SCREENS_DIR, 'a11y');
/** The smallest HUD text, in CSS px, at 667×375 (the smallest primary viewport). */
const MIN_TEXT_PX = 11;

const PHONES = [
  { name: '844x390', width: 844, height: 390 },
  { name: '667x375', width: 667, height: 375 },
] as const;

type Hud = { fire(name: string): void; busy(): boolean };

async function openHud(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=hud&situation=1`);
  await page.waitForFunction(() => {
    const hud = (window as unknown as { __swHud?: Hud }).__swHud;
    return !!hud && !hud.busy();
  });
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
}

/** Every visible text run and control in the HUD, with its contrast and size. */
function audit(page: Page) {
  return page.evaluate(() => {
    type C = { r: number; g: number; b: number; a: number };
    const parse = (c: string): C | null => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const p = (m[1] ?? '')
        .split(/[\s,/]+/)
        .filter(Boolean)
        .map(Number);
      return { r: p[0] ?? 0, g: p[1] ?? 0, b: p[2] ?? 0, a: p[3] ?? 1 };
    };
    const lin = (v: number) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const lum = (c: C) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
    const mix = (f: C, g: C): C => ({
      r: f.r * f.a + g.r * (1 - f.a),
      g: f.g * f.a + g.g * (1 - f.a),
      b: f.b * f.a + g.b * (1 - f.a),
      a: 1,
    });
    // The ground under the HUD is the deep sea (the board's clear colour). A gradient layer (the
    // Storm Carnival panels and the gold End turn) counts as each of its stops, and the text has to
    // clear AA on the worst of them.
    const layers = (el: Element): C[][] => {
      const stack: C[][] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        const s = getComputedStyle(e);
        const c = parse(s.backgroundColor);
        const img = s.backgroundImage;
        if (img.includes('gradient')) {
          const stops = (img.match(/rgba?\([^)]+\)/g) ?? [])
            .map(parse)
            .filter((x): x is C => !!x && x.a > 0);
          if (stops.length > 0) stack.push(stops.map((x) => (c && c.a > 0 ? mix(x, c) : x)));
          else if (c && c.a > 0) stack.push([c]);
        } else if (c && c.a > 0) stack.push([c]);
      }
      return stack;
    };
    const grounds = (el: Element): C[] => {
      const stack = layers(el);
      let gs: C[] = [{ r: 12, g: 24, b: 25, a: 1 }];
      for (let i = stack.length - 1; i >= 0; i--)
        gs = (stack[i] as C[]).flatMap((f) => gs.map((g) => mix(f, g))).slice(0, 64);
      return gs;
    };
    const opacity = (el: Element) => {
      let o = 1;
      for (let e: Element | null = el; e; e = e.parentElement)
        o *= Number(getComputedStyle(e).opacity);
      return o;
    };
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width >= 1 && r.height >= 1 && s.visibility !== 'hidden' && opacity(el) > 0.05;
    };
    const texts: { text: string; px: number; ratio: number; need: number }[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement;
      const text = n.textContent?.trim() ?? '';
      if (!el || !text || !visible(el) || el.closest('button:disabled')) continue;
      const s = getComputedStyle(el);
      const fg0 = parse(s.color) ?? { r: 0, g: 0, b: 0, a: 1 };
      let ratio = Number.POSITIVE_INFINITY;
      for (const bg of grounds(el)) {
        const fg = mix({ ...fg0, a: fg0.a * opacity(el) }, bg);
        const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a) as [number, number];
        ratio = Math.min(ratio, (hi + 0.05) / (lo + 0.05));
      }
      const px = Number.parseFloat(s.fontSize);
      const large = px >= 24 || (Number(s.fontWeight) >= 700 && px >= 18.66);
      texts.push({
        text: text.slice(0, 32),
        px,
        ratio,
        need: large ? 3 : 4.5,
      });
    }
    const controls = [...document.querySelectorAll('button, input, [role="button"]')]
      .filter(visible)
      .map((el) => {
        const r = el.getBoundingClientRect();
        const labelled = el.getAttribute('aria-labelledby');
        const name =
          el.getAttribute('aria-label') ||
          (labelled && document.getElementById(labelled)?.textContent) ||
          el.textContent?.trim() ||
          (el as HTMLInputElement).labels?.[0]?.textContent?.trim() ||
          '';
        return { name, w: r.width, h: r.height, html: el.outerHTML.slice(0, 80) };
      });
    return { texts, controls };
  });
}

for (const phone of PHONES) {
  test.describe(`a11y ${phone.name}`, () => {
    test.use({
      viewport: { width: phone.width, height: phone.height },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });

    test('HUD text is AA contrast and at least 11 px; controls are 44 px and named', async ({
      page,
    }) => {
      await openHud(page);
      for (const panel of ['play', 'pause', 'result'] as const) {
        if (panel === 'pause')
          await page.getByRole('button', { name: copy('hud.pause.label') }).click();
        if (panel === 'result') {
          await page.keyboard.press('Escape');
          await page.evaluate(() => (window as unknown as { __swHud: Hud }).__swHud.fire('won'));
        }
        await frames(page);
        await animationsDone(page);
        const { texts, controls } = await audit(page);
        expect(texts.length, panel).toBeGreaterThan(5);
        expect(
          texts.filter((t) => t.ratio < t.need),
          `${panel}: text below AA`,
        ).toEqual([]);
        expect(
          texts.filter((t) => t.px < MIN_TEXT_PX),
          `${panel}: text under ${MIN_TEXT_PX}px`,
        ).toEqual([]);
        expect(
          controls.filter((c) => c.w < 43.5 || c.h < 43.5),
          `${panel}: targets under 44px`,
        ).toEqual([]);
        expect(
          controls.filter((c) => !c.name),
          `${panel}: unnamed controls`,
        ).toEqual([]);
      }
      await shot(page, `a11y/result-${phone.name}`);
    });
  });
}

test.describe('a11y semantics', () => {
  test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });

  test('live regions, the result alert and the end-turn forecast are announced', async ({
    page,
  }) => {
    await openHud(page);
    await expect(page.locator('.sw-banner[aria-live="polite"]')).toBeAttached();
    await expect(page.locator('.sw-read[aria-live="polite"]')).toBeAttached();
    await expect(page.getByRole('meter', { name: copy('words.town') })).toBeVisible();
    // The forecast ("If you end turn now: …") is the End turn button's description.
    const end = page.locator('.sw-end__btn');
    await expect(end).toHaveAttribute('aria-describedby', 'sw-end-fc');
    await expect(page.locator('#sw-end-fc')).toHaveCount(1);
    await page.evaluate(() => (window as unknown as { __swHud: Hud }).__swHud.fire('won'));
    const result = page.getByRole('alertdialog');
    await expect(result).toBeVisible();
    await expect(result).toHaveAccessibleName(/./);
  });

  test('every control shows a visible keyboard focus ring', async ({ page }) => {
    await openHud(page);
    const missing: string[] = [];
    const seen = new Set<string>();
    for (const scope of ['hud', 'pause'] as const) {
      if (scope === 'pause')
        await page.getByRole('button', { name: copy('hud.pause.label') }).click();
      for (let i = 0; i < 24; i++) {
        await page.keyboard.press('Tab');
        const f = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body || el.getAttribute('tabindex') === '-1') return null;
          const s = getComputedStyle(el);
          const ring = s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) >= 2;
          const label =
            el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 20) || el.tagName;
          return { ring, key: `${el.tagName}.${el.className}:${label}` };
        });
        if (!f || seen.has(f.key)) continue;
        seen.add(f.key);
        if (!f.ring) missing.push(f.key);
      }
    }
    expect(seen.size).toBeGreaterThan(6);
    expect(missing, 'focusable without a 2 px focus ring').toEqual([]);
  });

  test('reduced motion stops the HUD animations; more contrast lifts muted text', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
    await openHud(page);
    const s = await page.evaluate(() => {
      const alm = document.querySelector('.sw-alm') as HTMLElement;
      alm.setAttribute('data-flip', '');
      const mark = document.querySelector('.sw-glass__mark') as HTMLElement;
      mark.setAttribute('data-lost', '');
      const cs = (sel: string) => getComputedStyle(document.querySelector(sel) as Element);
      return {
        flip: getComputedStyle(alm).animationName,
        crack: getComputedStyle(mark).animationName,
        banner: cs('.sw-banner').transitionDuration,
        state: cs('.sw-wcard__state').color,
      };
    });
    expect(s.flip).toBe('none');
    expect(s.crack).toBe('none');
    expect(s.banner).toBe('0s');
    // Muted (the storm glass's soft sea-grey) becomes full bone text.
    expect(s.state).toBe('rgb(243, 236, 220)');
  });
});

/** Save a 2×2 montage: the page as is, then under each dichromacy. */
async function montage(page: Page, name: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  const png = await page.screenshot();
  const b64 = await page.evaluate(
    async ([src, matrices, names]) => {
      const bytes = Uint8Array.from(atob(src), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const { width: w, height: h } = bmp;
      const out = new OffscreenCanvas(w * 2, h * 2);
      const g = out.getContext('2d') as OffscreenCanvasRenderingContext2D;
      const read = new OffscreenCanvas(w, h).getContext('2d') as OffscreenCanvasRenderingContext2D;
      read.drawImage(bmp, 0, 0);
      const base = read.getImageData(0, 0, w, h);
      g.putImageData(base, 0, 0);
      const lin = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const s = i / 255;
        lin[i] = s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      }
      const enc = (l: number) => {
        const c = Math.max(0, Math.min(1, l));
        return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
      };
      matrices.forEach((m, k) => {
        const d = new ImageData(w, h);
        const s = base.data;
        for (let i = 0; i < s.length; i += 4) {
          const r = lin[s[i] as number] as number;
          const gr = lin[s[i + 1] as number] as number;
          const b = lin[s[i + 2] as number] as number;
          d.data[i] = enc(m[0]! * r + m[1]! * gr + m[2]! * b);
          d.data[i + 1] = enc(m[3]! * r + m[4]! * gr + m[5]! * b);
          d.data[i + 2] = enc(m[6]! * r + m[7]! * gr + m[8]! * b);
          d.data[i + 3] = 255;
        }
        g.putImageData(d, ((k + 1) % 2) * w, Math.floor((k + 1) / 2) * h);
      });
      g.font = 'bold 24px sans-serif';
      ['normal', ...names].forEach((label, i) => {
        const x = (i % 2) * w;
        const y = Math.floor(i / 2) * h;
        g.fillStyle = '#000';
        g.fillRect(x, y, 190, 32);
        g.fillStyle = '#fff';
        g.fillText(label, x + 6, y + 24);
      });
      const blob = await out.convertToBlob({ type: 'image/png' });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i] as number);
      return btoa(bin);
    },
    [png.toString('base64'), CVDS.map((c) => [...CVD_MATRIX[c]]), [...CVDS]] as const,
  );
  const { mkdirSync } = await import('node:fs');
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `cvd-${name}.png`), Buffer.from(b64, 'base64'));
}

type Fx = { run(id: string): void; reset(): void; busy(): boolean };

async function openFx(page: Page): Promise<void> {
  await boot(page, `${DEV_URL}?scene=fx`);
  await page.waitForFunction(() => {
    const fx = (window as unknown as { __swFx?: Fx }).__swFx;
    return !!fx && !fx.busy();
  });
  await page.waitForTimeout(800); // sleep-ok: evidence only; the fx board has no settle probe
}

test.describe('a11y evidence', () => {
  test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });

  test('colour-vision montages of the HUD, the battle and the weather', async ({ page }) => {
    test.setTimeout(120_000);
    await openHud(page);
    await montage(page, 'hud');
    for (const s of [1, 3, 5]) {
      await boot(page, `${DEV_URL}?scene=battle&situation=${s}`);
      await page.waitForFunction(() => {
        const b = (window as unknown as { __sw?: { battle?: { busy(): boolean } } }).__sw?.battle;
        return !!b && !b.busy();
      });
      await cameraStill(page);
      await montage(page, `battle-s${s}`);
    }
    await openFx(page);
    await montage(page, 'fx-intents');
    for (const moment of ['rain', 'frost', 'freeze']) {
      await page.evaluate((m) => (window as unknown as { __swFx: Fx }).__swFx.run(m), moment);
      await page.waitForFunction(() => !(window as unknown as { __swFx: Fx }).__swFx.busy(), null, {
        timeout: 20_000,
      });
      await montage(page, `fx-${moment}`);
    }
  });

  test('lightning flash rate (WCAG 2.3.1), measured on a fake 60 Hz clock', async ({ page }) => {
    test.setTimeout(150_000);
    await openFx(page);
    await page.clock.install();
    await page.clock.runFor(100);
    const W = 64;
    const H = 30;
    // A 12×12-cell window is ~158×156 CSS px at 844×390: about WCAG's 341×256 flash area at
    // 1024×768, scaled to this screen (25% of a 10° field at phone viewing distance).
    const BW = 12;
    const BH = 12;
    const report: Record<string, unknown> = {};
    for (const moment of ['bolt', 'squall', 'phase2', 'heaviest']) {
      await page.evaluate(() => (window as unknown as { __swFx: Fx }).__swFx.reset());
      await page.clock.runFor(500);
      await page.evaluate((m) => (window as unknown as { __swFx: Fx }).__swFx.run(m), moment);
      const t: number[] = [];
      const cells: number[][] = [];
      // Each sample is read inside the animation frame that drew it, stamped with that frame's
      // own (fake-clock) time: the engine's frame callback was queued before this one, so both
      // run in the same task and the readback sees the texture just drawn. Reading after
      // `runFor` instead raced the present, and under load a read could land on a stale or
      // blank buffer and put a sample at the wrong moment of the flash (a phantom flash).
      // `__a11yArm` queues one readback for the next animation frame; each step collects the
      // last one and queues the next.
      type Sample = { ts: number; out: number[]; busy: boolean } | null;
      await page.evaluate(
        ([w, h]) => {
          const win = window as unknown as {
            __a11yRb?: OffscreenCanvasRenderingContext2D;
            __a11yFrame?: Sample;
            __a11yArm?: () => void;
            __swFx: Fx;
          };
          win.__a11yArm = () => {
            win.__a11yFrame = null;
            requestAnimationFrame((ts) => {
              const c = document.querySelector('#app canvas') as HTMLCanvasElement;
              win.__a11yRb ??= new OffscreenCanvas(w, h).getContext('2d', {
                willReadFrequently: true,
              }) as OffscreenCanvasRenderingContext2D;
              const g = win.__a11yRb;
              g.drawImage(c, 0, 0, w, h);
              const d = g.getImageData(0, 0, w, h).data;
              const lin = (v: number) => {
                const s = v / 255;
                return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
              };
              const out: number[] = [];
              for (let p = 0; p < d.length; p += 4)
                out.push(
                  0.2126 * lin(d[p] as number) +
                    0.7152 * lin(d[p + 1] as number) +
                    0.0722 * lin(d[p + 2] as number),
                );
              win.__a11yFrame = { ts, out, busy: win.__swFx.busy() };
            });
          };
          win.__a11yArm();
        },
        [W, H] as const,
      );
      let ts0: number | null = null;
      // Sample until the moment is over and enough frames came back.
      for (let i = 0; i < 600; i++) {
        await page.clock.runFor(1000 / 60);
        const frame = await page.evaluate(() => {
          const win = window as unknown as { __a11yFrame?: Sample; __a11yArm: () => void };
          const f = win.__a11yFrame ?? null;
          win.__a11yArm();
          return f;
        });
        // No frame ran in this step, or it read back blank: skip it rather than count a flash.
        if (!frame || frame.out.reduce((a, b) => a + b, 0) / frame.out.length < 0.005) continue;
        ts0 ??= frame.ts;
        t.push((frame.ts - ts0) / 1000);
        cells.push(frame.out);
        if (!frame.busy && i > 90 && cells.length > 90) break;
      }
      expect(cells.length, moment).toBeGreaterThan(60);
      const mean = (f: number[], x0: number, y0: number, w: number, h: number) => {
        let s = 0;
        for (let y = y0; y < y0 + h; y++)
          for (let x = x0; x < x0 + w; x++) s += f[y * W + x] as number;
        return s / (w * h);
      };
      const screen = measureFlashes(
        t,
        cells.map((f) => mean(f, 0, 0, W, H)),
      );
      let area = { maxPerSecond: 0, maxSwing: 0, at: '' };
      for (let y = 0; y + BH <= H; y += 3)
        for (let x = 0; x + BW <= W; x += 3) {
          const r = measureFlashes(
            t,
            cells.map((f) => mean(f, x, y, BW, BH)),
          );
          if (
            r.maxPerSecond > area.maxPerSecond ||
            (r.maxPerSecond === area.maxPerSecond && r.maxSwing > area.maxSwing)
          )
            area = { maxPerSecond: r.maxPerSecond, maxSwing: r.maxSwing, at: `${x},${y}` };
        }
      report[moment] = { samples: cells.length, screen, area };
      // The whole screen never flashes (the storm lifts the island's light by well under 0.1).
      expect(screen.maxPerSecond, `${moment}: whole-screen flashes per second`).toBeLessThanOrEqual(
        3,
      );
      // The bolt must register in the flash-area window, or the probe isn't seeing the frames.
      expect(area.maxSwing, `${moment}: flash-area swing`).toBeGreaterThan(0.1);
      // WCAG 2.3.1: no flash-sized area flashes more than three times in any one second (fx2:
      // the sky flash is a smooth decay, and a governor holds new flashes 0.5 s apart).
      expect(area.maxPerSecond, `${moment}: flash-area flashes per second`).toBeLessThanOrEqual(3);
    }
    const { mkdirSync } = await import('node:fs');
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, 'flash-rate.json'), `${JSON.stringify(report, null, 2)}\n`);
    test.info().annotations.push({ type: 'flash-rate', description: JSON.stringify(report) });
    console.log('a11y flash rate', JSON.stringify(report));
  });
});

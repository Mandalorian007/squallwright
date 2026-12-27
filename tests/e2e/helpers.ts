/** Shared steps for the specs: boot the game, read the probe, take screenshots. */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { DEV_URL, PREVIEW_URL } from './ports';

export { DEV_URL, PREVIEW_URL };

/** Where screenshots for humans go (git-ignored): docs/design/screens/local/<lane>/. */
export const SCREENS_DIR = join(process.cwd(), 'docs', 'design', 'screens', 'local');

/** What `window.__sw.state()` reports (dev server only). Mirrors src/game/dev.ts. */
export interface SwState {
  scene: string | null;
  ready: boolean;
  version: string;
}

/** Open the game and wait until boot has finished (the title or a dev route is up). */
export async function boot(page: Page, url: string = PREVIEW_URL): Promise<void> {
  await page.goto(url);
  await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
}

/** The probe's state, read once (dev server only). */
export function sw(page: Page): Promise<SwState> {
  return page.evaluate(() => (window as unknown as { __sw: { state(): SwState } }).__sw.state());
}

/** Two animation frames: the game polls input and paints once a frame. */
export function frames(page: Page): Promise<unknown> {
  return page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
}

/**
 * Wait until the battle camera is at rest: `samples` reads in a row of the screen point of tile
 * `tile` (and the zoom, with `zoom`) that move less than `eps` px. The reads are taken in the
 * page, each at least two real frames and 40 ms of frame time after the last, so a render loop
 * stalled under load mid-ease is never taken for a camera at rest. Gives up after `tries`
 * reads and returns the last point either way (the spec's own checks then decide).
 */
export function cameraStill(
  page: Page,
  opts: {
    tile?: [number, number];
    zoom?: boolean;
    samples?: number;
    eps?: number;
    tries?: number;
  } = {},
): Promise<{ x: number; y: number }> {
  const { tile = [0, 0], zoom = false, samples = 2, eps = 0.25, tries = 60 } = opts;
  return page.evaluate(
    async ([tx, ty, withZoom, need, eps, tries]) => {
      type B = { screenOf(x: number, y: number): { x: number; y: number }; zoom(): number };
      const b = () => (window as unknown as { __sw: { battle: B } }).__sw.battle;
      const read = () => ({ ...b().screenOf(tx, ty), z: withZoom ? b().zoom() : 0 });
      const later = (t0: number) =>
        new Promise<void>((done) => {
          let n = 0;
          const step = (t: number) =>
            ++n >= 2 && t - t0 >= 40 ? done() : requestAnimationFrame(step);
          requestAnimationFrame(step);
        });
      let last = read();
      let still = 0;
      for (let i = 0; i < tries && still < need; i++) {
        await later(performance.now());
        const p = read();
        const same =
          Math.abs(p.x - last.x) < eps &&
          Math.abs(p.y - last.y) < eps &&
          Math.abs(p.z - last.z) < 1e-3;
        still = same ? still + 1 : 0;
        last = p;
      }
      return { x: last.x, y: last.y };
    },
    [tile[0], tile[1], zoom, samples, eps, tries] as const,
  );
}

/**
 * Wait until every finite CSS or Web animation on the page (a panel's rise, a toast's drop, a
 * flip) has finished. Endless ones (pulses, spinners) are ignored.
 */
export function animationsDone(page: Page): Promise<unknown> {
  return page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          a.playState !== 'running' ||
          a.effect?.getComputedTiming().endTime === Number.POSITIVE_INFINITY,
      ),
  );
}

/** The game root while a scene is up: title, battle, dev:<name>, unsupported. */
export const screen = (page: Page, name: string): Locator =>
  page.locator(`#app[data-scene="${name}"]`);

/**
 * An ability's button by its name. Landscape and desktop list the abilities as buttons; the
 * portrait dock (hud13) has none: the ability card above the dock is the button (every wright
 * has exactly one ability, so the card stands for it).
 */
export const abilityButton = (page: Page, name: string): Locator =>
  page.locator(
    'button.sw-abtn:visible, .tc-region[data-region="cardLane"] > button.sw-kit:visible',
    { hasText: name },
  );

/** A button by the words on it. */
export const button = (page: Page, name: string | RegExp): Locator =>
  page.getByRole('button', { name });

/**
 * Screenshots for humans are on unless `E2E_SHOTS=0`. The gate turns them off (gatespeed): they
 * are git-ignored, nothing asserts on them, and at the phones' 3× scale they were a sixth of the
 * suite's time. Run a spec on its own to get them.
 */
export const SHOTS = process.env.E2E_SHOTS !== '0';

/**
 * Save a PNG of the page to docs/design/screens/local/<name>.png once it has settled. With
 * shots off it still waits for the fonts and two frames (what a following step may lean on),
 * then returns the path it would have written.
 */
export async function shot(page: Page, name: string): Promise<string> {
  const path = join(SCREENS_DIR, `${name}.png`);
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  if (!SHOTS) return path;
  mkdirSync(dirname(path), { recursive: true });
  await page.waitForTimeout(350);
  await page.screenshot({ path });
  return path;
}

/**
 * Wait for a visible, settled element (by CSS selector, optionally holding `text`) while skipping the
 * battle's event playback whenever it runs (dev server's `__sw.battle` probe): a bot battle
 * reaches the same end, its result panel included, in a fraction of the wall time. Follow it
 * with the spec's own `expect`: this only gets there sooner.
 */
export async function skipPlaybackUntil(
  page: Page,
  selector: string,
  opts: { text?: string; timeout: number },
): Promise<void> {
  await page.waitForFunction(
    ([sel, text]) => {
      const b = (window as unknown as { __sw?: { battle?: { busy(): boolean; skip(): void } } })
        .__sw?.battle;
      if (b?.busy()) b.skip();
      const el = document.querySelector<HTMLElement>(sel);
      if (!el || el.offsetParent === null) return false;
      if (text !== '' && !(el.textContent ?? '').includes(text)) return false;
      // Settled: no entrance animation still running on it, inside it or around it (the
      // engine's panels rise in from 0.98 scale, which a size check would read short).
      return !document.getAnimations().some((a) => {
        const target = (a.effect as KeyframeEffect | null)?.target;
        return (
          a.playState === 'running' &&
          a.effect?.getComputedTiming().iterations !== Number.POSITIVE_INFINITY &&
          !!target &&
          (target.contains(el) || el.contains(target))
        );
      });
    },
    [selector, opts.text ?? ''] as const,
    { timeout: opts.timeout, polling: 100 },
  );
}

/** The colour on screen at (x, y), as `#rrggbb`, read from a real screenshot (canvas included). */
export async function pixel(page: Page, x: number, y: number): Promise<string> {
  const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  return page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const g = new OffscreenCanvas(1, 1).getContext('2d') as OffscreenCanvasRenderingContext2D;
    g.drawImage(bmp, 0, 0);
    const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
    return `#${[r, gr, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  }, png.toString('base64'));
}

interface CalmProbe {
  state(): { battle?: { calm?: true; phase?: string } | null };
  dispatch(a: { type: 'endTurn' }): unknown;
  busy(): boolean;
  skip(): void;
}
type CalmWin = { __sw: { battle: CalmProbe | null } };

/**
 * calm16 (R-10.1b): a battle opens on a calm set-up turn with no Drowned on the board. Specs
 * written for a board with Drowned on it end that turn first (Ready) and wait for turn 2's
 * player phase. Does nothing once the calm turn is over.
 */
export async function pastCalm(page: Page): Promise<void> {
  const calm = await page.evaluate(
    () => (window as unknown as CalmWin).__sw.battle?.state().battle?.calm === true,
  );
  if (!calm) return;
  await page.evaluate(() =>
    (window as unknown as CalmWin).__sw.battle!.dispatch({ type: 'endTurn' }),
  );
  await page.waitForFunction(() => {
    const b = (window as unknown as CalmWin).__sw.battle;
    if (!b) return false;
    if (b.busy()) b.skip();
    return !b.busy() && b.state().battle?.phase === 'player';
  });
  await frames(page);
}

/**
 * difficulty20: "How stormy?" comes up once, at the first new run after a run has been played.
 * If it shows within a short wait, tap a level (Squall unless named) and wait for it to go;
 * otherwise carry on. A spec that needs a level should set it in Settings, not rely on this.
 */
export async function pickDifficulty(
  page: Page,
  level: 'calm' | 'squall' | 'tempest' = 'squall',
): Promise<void> {
  const picker = page.getByTestId('difficulty-picker');
  try {
    await picker.waitFor({ state: 'visible', timeout: 1500 });
  } catch {
    return;
  }
  await page.getByTestId(`difficulty-${level}`).click();
  await expect(picker).toHaveCount(0);
}

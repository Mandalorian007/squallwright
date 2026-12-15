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

/** The game root while a scene is up: title, battle, dev:<name>, unsupported. */
export const screen = (page: Page, name: string): Locator =>
  page.locator(`#app[data-scene="${name}"]`);

/** A button by the words on it. */
export const button = (page: Page, name: string | RegExp): Locator =>
  page.getByRole('button', { name });

/** Save a PNG of the page to docs/design/screens/local/<name>.png once it has settled. */
export async function shot(page: Page, name: string): Promise<string> {
  const path = join(SCREENS_DIR, `${name}.png`);
  mkdirSync(dirname(path), { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await frames(page);
  await page.waitForTimeout(350);
  await page.screenshot({ path });
  return path;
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

/**
 * Warm the dev server once before any spec runs (gatespeed lane). Vite compiles each module on
 * its first request; without this, every worker's first dev-route test pays that cold compile
 * at once, under a 30 s test timeout. One headless page loads the title and waits for boot, so
 * the module graph is transformed and cached before the workers start.
 *
 * Playwright runs this after the web servers are up. A warm-up that fails is reported and
 * ignored: the specs themselves will show any real problem.
 */
import { chromium, type FullConfig } from '@playwright/test';
import { DEV_URL } from './ports';

export default async function globalSetup(config: FullConfig): Promise<void> {
  const t0 = Date.now();
  const args = config.projects[0]?.use.launchOptions?.args ?? [];
  const browser = await chromium.launch({ args });
  try {
    const page = await browser.newPage();
    await page.goto(DEV_URL);
    await page.locator('#app[data-ready="true"]').waitFor({ state: 'attached', timeout: 60_000 });
    console.log(`e2e: dev server warmed in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } catch (err) {
    console.log(`e2e: dev server warm-up failed (${(err as Error).message.split('\n')[0]})`);
  } finally {
    await browser.close();
  }
}

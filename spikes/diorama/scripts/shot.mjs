// Quick look: one headed screenshot of a spike URL. Usage: node scripts/shot.mjs <query> <out.png> [w] [h]
import { chromium } from 'playwright';

const [query = 'mode=3d', out = 'shot.png', w = '1280', h = '720'] = process.argv.slice(2);
const browser = await chromium.launch({
  headless: false,
  args: ['--enable-unsafe-webgpu', '--use-angle=metal'],
});
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } });
const logs = [];
page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
await page.goto(`http://localhost:5402/?shot&${query}`);
await page.waitForFunction(() => window.__spike?.ready || window.__spike?.error, null, { timeout: 20000 }).catch(() => {});
await page.waitForTimeout(1500);
await page.screenshot({ path: out });
const err = await page.evaluate(() => window.__spike?.error ?? null);
console.log(JSON.stringify({ err, logs: logs.slice(0, 20) }, null, 1));
await browser.close();

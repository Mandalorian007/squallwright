/**
 * `pnpm perf`: one test per (scene, viewport, CPU throttle) from scripts/perf/config.ts. Each
 * writes its row, then fails if the row breaks the gate (warm p95 at 4x on a phone, by default).
 */
import { expect, test } from '@playwright/test';
import { perfConfig } from '../../scripts/perf/config';
import { measure, writeRow } from '../../scripts/perf/measure';
import { verdict } from '../../scripts/perf/report';

const cfg = perfConfig();
let order = 0;

for (const scene of cfg.scenes) {
  for (const vp of cfg.viewports) {
    for (const throttle of cfg.throttles) {
      for (let r = 0; r < cfg.repeat; r++) {
        const n = order++;
        const again = cfg.repeat > 1 ? ` #${r + 1}` : '';
        test(`${scene.id} ${vp.id}@${vp.dpr} ${throttle}x${again}`, async ({
          browser,
          baseURL,
        }) => {
          const row = await measure(browser, baseURL ?? '/', scene, vp, throttle, cfg);
          writeRow(cfg, row, n);
          const v = verdict(row, cfg);
          expect(v.fail, [...v.fail, ...row.errors].join('; ')).toEqual([]);
        });
      }
    }
  }
}

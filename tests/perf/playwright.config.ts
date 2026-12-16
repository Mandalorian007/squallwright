/**
 * `pnpm perf`: frame times in headed Chromium on WebGPU, kept out of the e2e run (its own
 * testDir). Same WebGPU flags and the same machine-wide lock as playwright.config.ts, plus
 * `--enable-precise-memory-info` so the probe can count allocations. One worker, one window at a
 * time: two would fight for the GPU. Only the dev server (the scenes are dev routes).
 *
 * The matrix and thresholds are in scripts/perf/config.ts. The report is written by
 * tests/perf/teardown.ts to docs/design/screens/local/perf/report.md (git-ignored).
 */
import { defineConfig } from '@playwright/test';
import { takeTurnSync } from '../../scripts/e2e-lock.mjs';
import { perfConfig } from '../../scripts/perf/config';
import { DEV_PORT, DEV_URL } from '../e2e/ports';

if (process.env.TEST_WORKER_INDEX === undefined) takeTurnSync();

function webgpuArgs(): string[] {
  const override = process.env.E2E_CHROMIUM_ARGS;
  if (override) return override.split(/\s+/).filter(Boolean);
  const args = ['--enable-unsafe-webgpu'];
  if (process.platform === 'darwin') args.push('--use-angle=metal');
  if (process.platform === 'linux') {
    args.push(
      '--use-angle=swiftshader',
      '--enable-features=Vulkan',
      '--use-webgpu-adapter=swiftshader',
    );
  }
  return args;
}

export default defineConfig({
  testDir: '.',
  testMatch: 'perf.spec.ts',
  timeout: 180_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: '../../test-results/perf',
  globalSetup: './setup.ts',
  globalTeardown: './teardown.ts',
  use: {
    baseURL: DEV_URL,
    trace: 'off',
    headless: perfConfig().headless,
    launchOptions: {
      args: [
        ...webgpuArgs(),
        '--enable-precise-memory-info',
        // A headed window behind another must still get every frame.
        '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
      ],
    },
  },
  webServer: {
    command: `pnpm exec vite --port ${DEV_PORT} --strictPort --host 127.0.0.1`,
    url: DEV_URL,
    // This machine exports NODE_ENV=production, which would turn `import.meta.env.DEV` off.
    env: { NODE_ENV: 'development' },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});

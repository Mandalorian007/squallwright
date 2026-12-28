import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { headTags, iconSvg, MANIFEST_FILE, manifestJson, PNG_ICONS } from './src/game/manifest';
import { precacheFiles, SW_FILE, swConfig, workerSource } from './src/game/offline/build';
import {
  encodePng,
  rasterizeIcon,
  TOUCH_ICON_FILE,
  TOUCH_ICON_PX,
} from './src/game/offline/icon-png';
import { STORMWATCH_HUB_URL } from './src/stormwatch/config';

const root = fileURLToPath(new URL('.', import.meta.url));
const ROOT = root.replaceAll('\\', '/').replace(/\/$/, '');
const OWN_CLAUDE = `${ROOT}/.claude`;
const OWN_SPIKES = `${ROOT}/spikes`;

/** The short commit this build is made from: CI's `GITHUB_SHA`, else git, else "dev". */
function commit(): string {
  const sha = process.env.GITHUB_SHA;
  if (sha && /^[0-9a-f]{7,40}$/i.test(sha)) return sha.slice(0, 7).toLowerCase();
  try {
    const out = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (/^[0-9a-f]{7,40}$/.test(out)) return out;
  } catch {
    // No git here (a source archive): the build still works.
  }
  return 'dev';
}

const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};
const APP_COMMIT = commit();
/** "0.0.1+abc1234": package.json version, then the short commit. Typed in globals.d.ts. */
const APP_VERSION = `${version}+${APP_COMMIT}`;

/** True for a path inside this checkout's own `.claude` or `spikes` folder. */
const ownFolder = (path: string): boolean => {
  const p = path.replaceAll('\\', '/');
  return p.startsWith(`${OWN_CLAUDE}/`) || p.startsWith(`${OWN_SPIKES}/`);
};

/** The code-drawn icon as a PNG of `px`×`px` (rasterized once per size, then kept). */
const iconPngs = new Map<number, Uint8Array>();
function iconPng(px: number): Uint8Array {
  let png = iconPngs.get(px);
  if (!png) {
    const rgb = rasterizeIcon(iconSvg({ rounded: false }), px);
    png = encodePng(rgb, px, px, (raw) => deflateSync(raw, { level: 9 }));
    iconPngs.set(px, png);
  }
  return png;
}

/** Every PNG the build draws from the icon: the manifest's sizes and Apple's touch icon. */
const ICON_FILES: { file: string; px: number }[] = [
  ...PNG_ICONS.map(({ file, px }) => ({ file, px })),
  { file: TOUCH_ICON_FILE, px: TOUCH_ICON_PX },
];

/**
 * The web app manifest, made in code (src/game/manifest.ts, D-012): served at
 * `./manifest.webmanifest` by the dev server, written into dist/ by the build, and linked from
 * index.html with Apple's home-screen tags. Added after Vite's own HTML pass, so the relative
 * href is left as written.
 */
function webAppManifest(): Plugin {
  return {
    name: 'squallwright:manifest',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0] ?? '';
        if (path.endsWith(`/${MANIFEST_FILE}`)) {
          res.setHeader('Content-Type', 'application/manifest+json');
          res.end(manifestJson());
          return;
        }
        // pwa20: the manifest's PNG icons in dev too, so its icons resolve on the dev server.
        const icon = ICON_FILES.find(({ file }) => path.endsWith(`/${file}`));
        if (icon) {
          res.setHeader('Content-Type', 'image/png');
          res.end(iconPng(icon.px));
          return;
        }
        next();
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: MANIFEST_FILE, source: manifestJson() });
    },
    transformIndexHtml: {
      order: 'post',
      handler: () => headTags().map(({ tag, attrs }) => ({ tag, attrs, injectTo: 'head' })),
    },
  };
}

/**
 * Offline play (src/game/offline/, the offline lane). Build only:
 *   - dist/apple-touch-icon.png: the code-drawn icon rasterized for iOS (D-018), and index.html's
 *     apple-touch-icon link pointed at it (iOS ignores an SVG one); pwa20: the manifest's 192,
 *     512 and maskable 512 PNGs from the same drawing;
 *   - dist/sw.js: the service worker, with every other built file as its precache list and a
 *     cache named for a hash of all their bytes, so any change makes a new worker.
 * Runs after every other plugin's output is in the bundle (order: 'post').
 */
function offlineWorker(): Plugin {
  return {
    name: 'squallwright:offline',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        html.replace(
          /<link rel="apple-touch-icon" href="[^"]*">/,
          `<link rel="apple-touch-icon" sizes="${TOUCH_ICON_PX}x${TOUCH_ICON_PX}" href="./${TOUCH_ICON_FILE}">`,
        ),
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const pngs = new Map<string, Uint8Array>();
        for (const { file, px } of ICON_FILES) {
          const png = iconPng(px);
          pngs.set(file, png);
          this.emitFile({ type: 'asset', fileName: file, source: png });
        }
        const files = precacheFiles([...Object.keys(bundle), ...pngs.keys()]);
        const hash = createHash('sha256');
        for (const name of files) {
          const png = pngs.get(name);
          const out = png ? null : bundle[name];
          hash.update(name);
          hash.update(out ? (out.type === 'chunk' ? out.code : out.source) : (png ?? ''));
        }
        const config = swConfig(files, hash.digest('hex').slice(0, 16));
        this.emitFile({ type: 'asset', fileName: SW_FILE, source: workerSource(config) });
      },
    },
  };
}

/**
 * `vite preview` also serves dist/ under /squallwright/, as GitHub Pages does. A service worker's
 * own requests (its script, its precache) never pass through a page's routes, so without this a
 * page opened at /squallwright/ (smoke.spec.ts) would register an HTML fallback as its worker.
 * Preview only: the dev server and the build are unchanged.
 */
function pagesSubPathPreview(): Plugin {
  const SUB = '/squallwright/';
  return {
    name: 'squallwright:pages-sub-path-preview',
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url?.startsWith(SUB)) req.url = req.url.slice(SUB.length - 1);
        next();
      });
    },
  };
}

// GitHub Pages serves the game from a sub-path (/squallwright/): every asset URL must be
// relative (base: './', D-001).
export default defineConfig({
  base: './',
  plugins: [webAppManifest(), offlineWorker(), pagesSubPathPreview()],
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __APP_COMMIT__: JSON.stringify(APP_COMMIT),
    // Stormwatch on or off (src/stormwatch/config.ts): off, the hub client is not in the bundle.
    __SW_ON__: JSON.stringify(STORMWATCH_HUB_URL !== null),
  },
  resolve: {
    alias: {
      '@game': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // Only the game's own page is scanned for dependencies. spikes/ holds standalone packages
  // with their own index.html and node_modules: never part of the app (docs/engineering.md).
  optimizeDeps: {
    entries: ['index.html'],
  },
  server: {
    // gap33c: the e2e dev server (playwright.config.ts sets SW_E2E_DEV=1) watches no files. A file
    // saved in the checkout mid-run (a merge, an editor, another tool) made Vite reload every open
    // page ("page reload <file>"), and a file vite.config.ts imports restarted the server, which
    // reloads them too; a test then died on "Execution context was destroyed". A suite tests one
    // snapshot of the code, so it has no use for either.
    watch:
      process.env.SW_E2E_DEV === '1'
        ? null
        : {
            ignored: [
              // This checkout's own `.claude` (agent worktrees are whole copies of the repo) and
              // `spikes`, by full path: a `**/.claude/**` glob would also match every file of a
              // checkout that itself lives inside one, and its dev server would never see an edit.
              ownFolder,
              '**/test-results/**',
              '**/docs/**',
              '**/dist/**',
            ],
          },
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 4096,
    rolldownOptions: {
      // One page: index.html. spikes/*/index.html is never an input.
      input: fileURLToPath(new URL('./index.html', import.meta.url)),
      output: {
        codeSplitting: {
          // Three scripts, fetched in parallel, none of them imported late:
          //  engine  most of the code; changes only when the dependency is bumped, so a
          //          returning player keeps it cached across game releases;
          //  rules   the rules engine and the content tables (they import nothing else);
          //  index   the scenes, render, fx, UI and audio.
          groups: [
            { name: 'engine', test: /node_modules[\\/]@thunderclap-engine[\\/]/ },
            { name: 'rules', test: /src[\\/](?:rules|content)[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', 'spikes/**'],
    // 60 s (gatefast): a test that takes 8 s alone can take 30 s at load 30. The long random-play
    // tests set their own budgets (src/rules/test/depth.ts).
    testTimeout: 60_000,
  },
});

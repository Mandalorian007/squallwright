import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { headTags, MANIFEST_FILE, manifestJson } from './src/game/manifest';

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

/**
 * The web app manifest, made in code (src/game/manifest.ts, D-012): served at
 * `./manifest.webmanifest` by the dev server, written into dist/ by the build, and linked from
 * index.html with Apple's home-screen tags. Added after Vite's own HTML pass, so the relative
 * href is left as written.
 */
function webAppManifest(): Plugin {
  return {
    name: 'stormwright:manifest',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0]?.endsWith(`/${MANIFEST_FILE}`)) {
          res.setHeader('Content-Type', 'application/manifest+json');
          res.end(manifestJson());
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

// GitHub Pages serves the game from a sub-path (/stormwright/): every asset URL must be
// relative (base: './', D-001).
export default defineConfig({
  base: './',
  plugins: [webAppManifest()],
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __APP_COMMIT__: JSON.stringify(APP_COMMIT),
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
    watch: {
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
    testTimeout: 30_000,
  },
});

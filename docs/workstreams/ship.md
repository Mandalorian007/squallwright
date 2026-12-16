# Workstream: ship

You are the ship lane of Squallwright. It is a phone-first WebGPU game that ships to GitHub Pages at https://mandalorian007.github.io/squallwright/ from the public repo Mandalorian007/squallwright. Pushes to main deploy through the Pages workflow.

- Worktree: `.claude/worktrees/ship`, branch `ws/ship`, off main at 631a9bf.
- Follow `docs/workstreams/_common.md`.

**Goals**

1. **Live-site check.** Main was just pushed with real runs wired in.
   - Use `gh run list` to confirm the Pages workflow for the latest main succeeded.
   - Load the live URL in headed Playwright Chrome with WebGPU: the title renders, Start opens the region map, a battle loads, and there are no console errors and no 404s. Check the base path, fonts, the service-worker scope, and the manifest and icons.
   - Do a second visit offline (service worker): the game still loads.
   - Write a reusable script, `pnpm smoke:live` (in scripts/), that does this against any URL, defaulting to the Pages URL. It is read-only against the public site.
   - Never push to main or change repo settings.
2. **Boundary exemption (D-025).**
   - Today `src/game/offline/sw.ts` passes `check:boundaries` only because a destructured `fetch` slips past the pattern.
   - Add an explicit, named exemption for that one file's fetch in `scripts/check-boundaries.mjs`, and make the pattern catch destructuring elsewhere.
   - Add a test or fixture so it stays honest.
3. **Release hygiene.**
   - Check that the build's dev routes are inert (check-dist exists; confirm it covers `?scene=title-art`, `?bot`, `?seed`, `?situation` and `__sw`).
   - Check that `pnpm check:public` covers the new docs and screenshots folders, which are git-ignored.
   - Add a `docs/RELEASE.md` checklist: gate, push, wait for Pages, `smoke:live`, then the playtest message.

**Owns:** `scripts/check-boundaries*`, `scripts/smoke-live*`, `scripts/check-dist*` (additions only), `package.json` scripts entries, `docs/RELEASE.md`, and this doc.

**Gate:** `pnpm check` and `pnpm build`. Commit on `ws/ship` only and never touch main.

## Log

### 2026-12-15: live check, fetch exemption, release hygiene

**Live site** (main 9bec7a2 "Status: wave 5"; Pages run 49703452341 succeeded, and CI on the same push succeeded):

`pnpm smoke:live --expect 9bec7a2` ran headed (Chromium, WebGPU on Metal, 844×390 touch, a fresh profile) and every check passed:

- **Boot.** The title boots and WebGPU has a real adapter. The page reports version `0.0.1+9bec7a2`.
- **Fonts.** Big Shoulders Display 900 and Instrument Sans 400 are in use, served as same-origin `.woff2`.
- **Manifest.** It parses, its start_url and scope sit under `/squallwright/`, and every icon plus the apple-touch PNG loads as an image.
- **Service worker.** Its scope is exactly `https://mandalorian007.github.io/squallwright/`, and it activates.
- **Online flow.** Start opens the region map ("The Lowmere, 0 of 4 regions held, 7/7"), and Set out opens a battle (the deploy step, turn 1/5).
- **Offline.** A reload is served by the worker and reaches the title with Continue, New run and Daily Squall #2. New run then Set out reaches a battle, and a new tab boots to the title.
- **Errors and requests.** There were no console errors, no page errors and no 4xx/5xx. No request failed, none went outside the base path or off the origin, and none was anything but GET.

The screenshots are in `docs/design/screens/local/ship/live-*.png` (git-ignored).

**What landed**

- `scripts/check-boundaries.mjs`:
  - `fetch` is a separate pattern, `FETCH`, that catches every form: a call; member access (`self.fetch`, `globalThis.fetch`, `x['fetch']`); destructuring (`{ fetch }`, `{ fetch: alias }`, `{ a, fetch: b }`); and the bare function aliased, passed or bound (`= fetch;`, `(fetch)`, `fetch.call`).
  - The `'fetch'` event name and a type-member line (`fetch: (r: Request) => …`) do not match.
  - `NETWORK_EXEMPT` names one file, `src/game/offline/sw.ts`, with the D-025 reason. It exempts that file from `FETCH` only, and the other connections (WebSocket, XHR and so on) are still caught there.
  - `main()` fails if an exempt file disappears, so the list cannot go stale.
- `scripts/check-boundaries.test.ts`: there are two new tests.
  - The first runs every fetch form, plus the forms that must not match.
  - The second is a fixture that reads the real `sw.ts`. It passes under its own name, is caught under any other path, and a WebSocket added to it is still caught.
- `scripts/check-dist.mjs` (additions): the build may not contain `location.search` or `URLSearchParams`, because the shipped game reads no query and every route is dev-only. That covers forms the old `.get('scene')` marker missed, such as `?keep` or `.includes('fixture')`. It also may not contain a `'dev:<name>'` scene name, such as `dev:title-art`.
  - Verified on a tampered copy of dist: all four markers fire.
  - The current build is clean.
- `scripts/smoke-live.mjs` and `scripts/smoke-live.test.ts`, and the `pnpm smoke:live [url] [--expect <commit>] [--headless] [--out <dir>]` script.
- `docs/RELEASE.md`: gate, push, wait for Pages, `smoke:live --expect`, the playtest message, and rollback.

**Release hygiene findings**

- **Dev routes are inert.** The production bundle has no `location.search`, no `URLSearchParams` and no dev scene chunk. The only `__sw` is `__swOverflows`, which is deliberate (e2e).
  - The hits for `scene=`, `seed=` and `situation` are the `NO_ROUTES` object, `dataset.scene`, and the run scene's `t.situation ? …` branch, which is dead because routes are `NO_ROUTES`.
  - The hits for `title-art` are the production title backdrop (`src/scenes/title-art/`), not the dev scene.
  - `rules-*.js` holds a content entry with `dev: true` (beside the map id `sluice`). That is data, not a route.
- **check:public** scans `git ls-files --cached --others --exclude-standard`: every tracked or addable file. The git-ignored folders (`docs/design/screens/local/`, `.claude/worktrees/`) are not scanned, and they cannot be published either. A force-added file becomes tracked, and then it is scanned.
  - Every tracked doc folder (`docs/`, `docs/research/`, `docs/workstreams/`) is covered.
  - The scan skips binary files, so tracked PNGs (8 in `docs/research/render-spike/`) are not read. I checked them by hand: they hold no text chunks and no home paths or emails.

**Verified vs assumed**

- Verified: the live run above; `pnpm check` and `pnpm build` (see the hand-back); the new tests; the dist markers on a tampered build.
- Assumed: the smoke's `--headless` mode on Linux (its SwiftShader flags are copied from `playwright.config.ts`). It was not run there.

**Open issues**

- `check-dist.mjs` takes its dist argument through `join(root, arg)`, so an absolute path does not work; use a relative one. I left this alone because the lane owns additions only.
- `check-public` does not look inside binary files. If PNG screenshots ever get tracked, a text-chunk scan would be cheap. That would be a request to whoever owns `check-public.mjs`.

**Requests:** none.

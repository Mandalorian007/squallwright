# Release checklist

The PM runs this from the main checkout, on `main`, after merging lanes. Pages deploys every push to `main` (`.github/workflows/pages.yml`), so a push is a release.

## 1. Gate the merged main

```sh
pnpm gate
```

This builds, checks and runs the e2e suite under the machine lock. Everything must pass, with no skips. `pnpm build` also runs `check-dist`, which keeps dev routes and handles out of the build (`?scene=`, `?seed=`, `?situation=`, `?bot=`, `?nogpu`, `?speed=`, any page query read, `dev:` scene names, `window.__sw`), and it checks the offline worker's precache list.

## 2. Push

```sh
git push origin main
```

Never force-push. Check that `git status` is clean and that `git log origin/main..main` holds only what you mean to ship.

## 3. Wait for Pages

```sh
gh run list --branch main --limit 4
gh run watch <Pages run id> --exit-status
```

Both CI and Pages must end in `success`. When a push lands mid-run, a newer push cancels the older CI run (concurrency). That is expected, but the newest run must pass.

## 4. Smoke the live site

```sh
pnpm smoke:live --expect $(git rev-parse --short HEAD)
```

The smoke is headed Chromium with WebGPU and only reads the public site. It checks:

- the title boots and WebGPU is real;
- the fonts are bundled;
- the manifest, icons and apple-touch PNG load under `/squallwright/`;
- the service worker's scope is the base path;
- Start reaches a battle (straight in for a first-timer; by the region map and Set out once the tutorial is done);
- a second visit offline (a reload, then a new tab) still reaches a battle;
- there are no console errors, no 4xx/5xx, no failed requests and no request off the origin.

`--expect` fails if Pages still serves the old commit. If so, wait a minute and run it again, since the CDN can lag the workflow. Screenshots go to `docs/design/screens/local/ship/` (git-ignored). Look at them.

To smoke another host, pass its URL: `pnpm smoke:live http://127.0.0.1:4173/squallwright/`. Add `--headless` on a machine with no display.

## 5. Send the playtest message

Send it only after steps 1 to 4 pass. Keep it short and plain:

> Squallwright is up: https://mandalorian007.github.io/squallwright/ (build `<version>`, shown at the title's bottom right).
> New this time: <one to three player-facing lines>.
> Best on a phone held sideways, or a desktop browser with WebGPU. It works offline after the first visit.
> What would help most: <the one question you want answered>.

If a player sees an old build, they get the new one after tapping Restart or closing every tab of the game (PD-O1, D-025).

## If something is wrong live

Revert on `main` (`git revert <merge>`), gate, push, and smoke again. Never rewrite `main`'s history. Note what happened in `docs/STATUS.md`.

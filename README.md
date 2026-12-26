# Squallwright

A turn-based weather tactics game in the Into the Breach mold, for the phone browser. Three
squall-wrights (Wren's Bolt, Osric's Gust, Hesper's Rime) hold the Drowned back from the houses
on 8×8 isometric boards by reading the weather and aiming the storm. Every enemy attack is shown
before you act, and every preview matches the result.

A run is 9 battles over four regions, with a short story, region bosses and an ending. There is
also a Daily Squall (one seeded battle a day) and optional Stormwatch achievements through a
Discord link. All art and audio are procedural code. It runs on WebGPU, on the
[Thunderclap engine](https://www.npmjs.com/package/@thunderclap-engine/engine).

**Play:** https://mandalorian007.github.io/squallwright/

## Run it

Needs Node ≥ 22, pnpm and a browser with WebGPU (a recent Chrome or Edge).

```sh
pnpm install
NODE_ENV=development pnpm dev     # Vite prints the local URL
```

Set `NODE_ENV=development` if your shell exports `production`, or the dev-only routes
(`?scene=`, `?seed=`, `?situation=`, `?bot=1`, `window.__sw`) stay off.

## Test it

```sh
pnpm check        # typecheck, Biome, import boundaries, public-repo scan, unit tests (Vitest)
pnpm build        # typecheck, production build, dist checks
pnpm test:e2e     # Playwright on WebGPU; on a shared machine wrap it in
                  #   node scripts/e2e-lock.mjs run -- pnpm exec playwright test <spec>
pnpm gate         # build + check + e2e: the release gate
pnpm balance      # bot balance report (run completion, boss length)
```

## Deploy it

Every push to `main` runs `pnpm check` and `pnpm build` and deploys to GitHub Pages
(`.github/workflows/pages.yml`). The release checklist, with the live smoke test, is in
[docs/RELEASE.md](docs/RELEASE.md). Hub (Stormwatch) changes deploy separately, by the owner.

## Docs

- [docs/README.md](docs/README.md): the docs hub, roles and how lanes work
- [docs/cookbook.md](docs/cookbook.md): how to add a map, story line, enemy, hero, region,
  weather, ability tweak, copy change, achievement or sound
- [docs/design.md](docs/design.md): the current design
- [docs/rules.md](docs/rules.md): the exact rules
- [docs/STATUS.md](docs/STATUS.md) and [docs/PLAN.md](docs/PLAN.md): where things stand and what
  is next

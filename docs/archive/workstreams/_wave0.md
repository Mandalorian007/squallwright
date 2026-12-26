# Wave 0: foundation

Three lanes run in parallel and own disjoint files. Wave 1 (M1) is briefed once all three are merged.

| Lane | Branch | Port | Owns | Delivers |
|---|---|---|---|---|
| foundation | ws/foundation | 5401 | Everything at the root and in `scripts/`, `.github/`, `.claude/settings.json`, `tests/e2e/`, and `src/**` except `src/rules/**`; also `docs/engineering.md`, `docs/testing.md` | Toolchain, checks, gate, lock, CI and Pages, the boot and scene shell, dev routes |
| rules-spec | ws/rules-spec | none | `docs/rules.md`, `docs/architecture.md`, `src/rules/types.ts`, `src/rules/rng.ts`, `src/rules/rng.test.ts`, `src/rules/situations/fixtures.ts` | Exact rules, contracts, RNG, situation fixtures |
| render-spike | ws/render-spike | 5402 | `spikes/diorama/**`, `docs/research/render-spike.md` | Settles D-005 with evidence |

**Shared files:** none. `package.json` and the tool configs belong to foundation. `spikes/` is a standalone package outside the app build, and foundation excludes it from the app's tsconfig and Vite build.

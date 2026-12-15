# src/scenes/dev/

Dev-only scenes, one file per scene, opened with `?scene=<file name>` in a dev build. `main.ts` finds them with `import.meta.glob`, so there is no registration step. Each file default-exports `(ctx: SwCtx, routes: DevRoutes) => Scene`.

Any lane may add its own file here. A production build never contains these files: scripts/check-dist.mjs fails the build if one leaks.

# src/scenes/

The scenes on the engine's stack: `title.ts` (foundation) and `battle.ts`. `battle.ts` is a placeholder until a wave 1 lane takes it over (the PM decides which). Each scene is `createXScene(ctx, opts)` and returns an engine `Scene`. `main.ts` opens them and sets `#app[data-scene]`.

Dev-only scenes go in `dev/`.

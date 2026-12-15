/**
 * The dev routes, read from the page's query. main.ts calls `parseDevRoutes` only under
 * `import.meta.env.DEV`, so none of this reaches a production bundle (scripts/check-dist.mjs).
 *
 *   ?scene=<name>      open that scene: `title`, `battle`, or `scenes/dev/<name>.ts`
 *   ?seed=<n>          the battle's seed (a whole number, 1 or more)
 *   ?situation=<1-9>   one of the nine rules situations (docs/rules.md); parsed here, wired by
 *                      the battle lane
 *   ?nogpu             show the unsupported-WebGPU screen as if WebGPU were missing
 */
export interface DevRoutes {
  scene: string | null;
  seed: number | null;
  situation: number | null;
  noGpu: boolean;
}

export const NO_ROUTES: DevRoutes = { scene: null, seed: null, situation: null, noGpu: false };

const SCENE_NAME = /^[a-z][a-z0-9-]{0,39}$/;

/** A query string (`location.search`, with or without its `?`) to the dev routes it names. */
export function parseDevRoutes(search: string): DevRoutes {
  const q = new URLSearchParams(search);
  const scene = q.get('scene');
  const seed = Number(q.get('seed') ?? Number.NaN);
  const situation = Number(q.get('situation') ?? Number.NaN);
  return {
    scene: scene !== null && SCENE_NAME.test(scene) ? scene : null,
    seed: Number.isSafeInteger(seed) && seed >= 1 ? seed : null,
    situation: Number.isInteger(situation) && situation >= 1 && situation <= 9 ? situation : null,
    noGpu: q.has('nogpu'),
  };
}

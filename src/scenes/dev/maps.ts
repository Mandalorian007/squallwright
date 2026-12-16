/**
 * `?scene=maps&map=<id>`: any map in the content pack, opened as a real battle (the battle
 * scene, its renderer and HUD) at deploy, so a map author can see a board as it plays. Without
 * `map=` it opens the first map. `?seed=` picks the seed as in the battle. Never touches the save.
 * The controller's bot plays it; `&bot=0` keeps the bot off, so the board waits on the player
 * (the perf rows' player floor on each boss map).
 *
 * Known ids are logged to the console when `map=` names none.
 */
import { loadContent, setupForMap } from '../../content';
import type { SwCtx } from '../../game/engine';
import type { DevRoutes } from '../../game/routes';
import { type BattleScene, createBattleScene } from '../battle';
import { contentAndRules } from '../battle-deps';

export default function mapsScene(ctx: SwCtx, routes: DevRoutes): BattleScene {
  const pack = loadContent();
  const { rules } = contentAndRules();
  const query = new URLSearchParams(location.search);
  const asked = query.get('map') ?? '';
  const ids = Object.keys(pack.maps);
  const id = pack.maps[asked] ? asked : ids[0]!;
  if (id !== asked) console.warn(`no map "${asked}"; known: ${ids.join(', ')}`);
  const seed = `maps-${id}-${routes.seed ?? 1}`;
  const battle = rules.newBattle(setupForMap(pack, id, { seed }));
  return createBattleScene(ctx, {
    seed: routes.seed,
    situation: null,
    bot: query.get('bot') !== '0',
    start: { version: 1, run: null, battle },
  });
}

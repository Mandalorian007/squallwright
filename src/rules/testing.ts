// calm16: a test helper. Tests written before the calm opening (R-10.1b) pin turn-1 boards
// where the map's Drowned already stand and telegraph. `risenOpening` raises the opening marks in
// place and telegraphs, so such a test keeps its board. Never used by the game.

import { actOrder, makeDrowned, telegraphUnit } from './drowned';
import { type Ctx, cloneBattle, snapshotOf } from './state';
import type { Content, GameState } from './types';

/** The calm turn-1 state with its opening marks risen and every Drowned telegraphed. */
export function risenOpening(c: Content, g: GameState): GameState {
  const b = g.battle;
  if (!b?.calm) return g;
  const s = cloneBattle(b);
  const ctx: Ctx = { c, s, ev: [] };
  delete s.calm;
  for (const m of s.spawns.filter((x) => x.opening)) {
    const def = c.units[m.def]!;
    s.units.push(makeDrowned(ctx, def, `d${s.nextUnitNum++}`, m.x, m.y));
  }
  s.spawns = s.spawns.filter((x) => !x.opening);
  for (const u of actOrder(ctx)) if (s.units.includes(u)) telegraphUnit(ctx, u);
  s.turnStart = snapshotOf(s);
  return { ...g, battle: s };
}

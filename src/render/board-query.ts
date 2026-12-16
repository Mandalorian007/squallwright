/**
 * The board as the intents and marks ask about it (intents.ts `BoardQuery`): tiles and units
 * from the view model, unit traits from content. Built once per board view; no allocation.
 */
import { loadContent } from '../content';
import type { UnitDef } from '../rules/types';
import type { BoardQuery } from './intents';
import type { BoardModel, UnitView } from './model';

export function boardQuery(model: BoardModel): BoardQuery & {
  /** The unit's content def, or null for one content doesn't know. */
  def(u: UnitView): UnitDef | null;
  /** A conductive boss on a tile that conducts, unfrozen: chains run on through it. */
  conducting(u: UnitView): boolean;
} {
  const units = loadContent().units as Record<string, UnitDef | undefined>;
  const def = (u: UnitView): UnitDef | null => units[u.def] ?? null;
  return {
    def,
    kind(x, y) {
      return model.tile(x, y)?.kind ?? null;
    },
    unitAt(x, y) {
      return model.unitAt(x, y);
    },
    resists(u) {
      const d = def(u);
      return u.frozen || !!d?.braced || !!d?.boss;
    },
    flier(u) {
      return !!def(u)?.flier;
    },
    eater(u) {
      return def(u)?.attack.kind === 'pull';
    },
    conducting(u) {
      if (u.gone || u.frozen || !def(u)?.conductive) return false;
      const t = model.tile(Math.round(u.x), Math.round(u.y));
      return !!t && (t.kind === 'water' || (t.kind === 'ground' && t.wet > 0));
    },
  };
}

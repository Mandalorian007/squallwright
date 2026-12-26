/**
 * The casual redesign's save migration (D-032). A run saved before it had a 7-mark glass and
 * three battles in each of the first three regions (two plus the boss). The new run has 10
 * hearts and one battle plus the boss per region. An old run is converted, not ended:
 *
 *  - hearts: the max becomes the new run's max; the hearts left keep their place below it
 *    (7 of 7 → 10 of 10, 4 of 7 → 7 of 10), in the run and in a battle being fought (and in
 *    that battle's turn-start snapshot, which Undo and Restart turn rebuild from);
 *  - maps: each region's list is cut to its battles plus the boss. In the region being played,
 *    the battle at hand stays the battle at hand (a second battle becomes that region's only
 *    one; the boss stays the boss), so the run goes on from exactly where it was.
 *
 * A battle saved in its deploy phase is begun by the battle scene's auto-deploy. Never throws:
 * anything it cannot read is left as it is. `main.ts` runs `migrateCasualSave` once at boot.
 */
import type { Content, GameState, MapId, RulesApi } from '../rules/types';
import { type RunSave, resume, writeSave } from './controller';

/** The new run's hearts (the rules' own `newRun`), so the migration follows core's number. */
function newMax(rules: Pick<RulesApi, 'newRun'>): number {
  try {
    return rules.newRun({ seed: 'migration', mode: 'standard', date: null }).run?.glassMax ?? 10;
  } catch {
    return 10;
  }
}

/** The state converted to the casual run, or null if it needs nothing. Pure (a new state). */
export function migrateCasualState(
  c: Pick<Content, 'regions'>,
  rules: Pick<RulesApi, 'newRun'>,
  state: GameState,
): GameState | null {
  const old = state.run;
  if (!old) return null;
  const max = newMax(rules);
  let changed = false;
  const g: GameState = structuredClone(state);
  const run = g.run!;

  if (run.glassMax < max) {
    const add = max - run.glassMax;
    run.glass = Math.min(max, run.glass + add);
    run.glassMax = max;
    const b = g.battle;
    if (b && b.glassMax < max) {
      b.glass = Math.min(max, b.glass + add);
      b.glassMax = max;
      // Undo and Restart turn rebuild the battle from this snapshot: lift it the same way, or
      // the first Undo after loading puts the old hearts back.
      const t = b.turnStart;
      if (t && t.glassMax < max) {
        t.glass = Math.min(max, t.glass + add);
        t.glassMax = max;
      }
    }
    changed = true;
  }

  const maps: Record<string, MapId[]> = { ...run.regionMaps };
  for (const [id, list] of Object.entries(run.regionMaps)) {
    const def = c.regions[id];
    if (!def || !Array.isArray(list)) continue;
    const want = def.battles + 1;
    if (list.length < want && list.length > 0) {
      // flow15: a region that grew (the Reedwater: 1 battle → 3) gets unused pool maps before
      // its boss. A run standing on the boss stays on the boss (it skips the new ones).
      const boss = list[list.length - 1]!;
      const pool = (def.mapPool ?? []).filter((m) => !list.includes(m) && m !== boss);
      const add = pool.slice(0, want - list.length);
      if (add.length === 0) continue;
      maps[id] = [...list.slice(0, -1), ...add, boss];
      if (run.region === id && run.battleIndex >= list.length - 1) run.battleIndex += add.length;
      changed = true;
      continue;
    }
    if (list.length <= want) continue;
    const boss = list[list.length - 1]!;
    const bossAt = list.length - 1;
    if (run.region === id) {
      // The battle at hand keeps its place: the boss stays the boss, any earlier battle becomes
      // the region's last ordinary one (so the boss still follows it).
      const n = want - 1;
      const at = Math.min(run.battleIndex, bossAt);
      if (at === bossAt) {
        maps[id] = [...list.slice(0, n), boss];
        run.battleIndex = n;
      } else if (at < n) {
        maps[id] = [...list.slice(0, n), boss];
      } else {
        maps[id] = [...list.slice(0, n - 1), list[at]!, boss];
        run.battleIndex = n - 1;
      }
    } else {
      maps[id] = [...list.slice(0, want - 1), boss];
    }
    changed = true;
  }
  run.regionMaps = maps;
  return changed ? g : null;
}

/** Convert the saved run in place, if it is an old one. Returns true if it wrote. */
export function migrateCasualSave(
  save: RunSave | null,
  c: Pick<Content, 'regions'>,
  rules: Pick<RulesApi, 'newRun'>,
): boolean {
  if (!save) return false;
  try {
    const s = resume(save);
    if (!s) return false;
    const next = migrateCasualState(c, rules, s);
    if (!next) return false;
    writeSave(save, next);
    save.flush();
    return true;
  } catch {
    return false;
  }
}

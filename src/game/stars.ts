/**
 * Stars (D-032): each won battle earns 1-3 stars (`starsFor`), kept on the run so the run map,
 * the reward screen, the run's end and the save all read the same marks. Mastery, not failure.
 *
 * The marks ride on the run state as an optional `stars` field the rules carry along untouched
 * (`cloneGame` spreads the run). Pure; no DOM.
 */
import type { RegionId, RunState } from '../rules/types';
import { type Stars, starsFor } from './casual';

export type { Stars };
export { starsFor };

/** One won battle's stars: where it was (region, its place in the region) and the stars. */
export interface StarMark {
  region: RegionId;
  battle: number;
  stars: Stars;
}

/** The run state with its star marks (absent on a run from before D-032). */
export type StarredRun = RunState & { stars?: StarMark[] };

const isStars = (n: unknown): n is Stars => n === 1 || n === 2 || n === 3;

/** The run's star marks, oldest first (malformed entries dropped). */
export function starsOf(run: RunState | null | undefined): StarMark[] {
  const list = (run as StarredRun | null | undefined)?.stars;
  if (!Array.isArray(list)) return [];
  return list.filter(
    (m): m is StarMark =>
      !!m && typeof m.region === 'string' && typeof m.battle === 'number' && isStars(m.stars),
  );
}

/**
 * Record a won battle's stars (1-3) on the run (a new array; a replay of the same battle keeps the
 * better mark). Returns the stars just earned.
 */
export function recordStars(run: RunState, earned: number): Stars {
  // battles13: the battle's stars (`battleStars`: 1 for the win, +1 per goal met).
  const stars: Stars = earned >= 3 ? 3 : earned === 2 ? 2 : 1;
  if (!run.region) return stars;
  const region = run.region;
  const battle = run.battleIndex;
  const marks = starsOf(run).filter((m) => !(m.region === region && m.battle === battle));
  const old = starsOf(run).find((m) => m.region === region && m.battle === battle);
  marks.push({ region, battle, stars: old && old.stars > stars ? old.stars : stars });
  (run as StarredRun).stars = marks;
  return stars;
}

/** A region's marks by battle (index → stars), for the run map. */
export function regionStars(run: RunState, region: RegionId): Stars[] {
  const out: Stars[] = [];
  for (const m of starsOf(run)) if (m.region === region) out[m.battle] = m.stars;
  return out;
}

/** The stars on the run so far, and the most its won battles could have given. */
export function starTotal(run: RunState): { got: number; of: number } {
  const marks = starsOf(run);
  return { got: marks.reduce((n, m) => n + m.stars, 0), of: marks.length * 3 };
}

/** "★★☆" for a mark (0 shows three empty stars). */
export function starText(stars: number): string {
  const n = Math.max(0, Math.min(3, Math.round(stars)));
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

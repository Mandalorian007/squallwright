/**
 * The M1 flow between battles (docs/workstreams/battle.md item 4, D-014): the region's maps in
 * order, glass carried from battle to battle (R-12.2) with +1 for a clean win (R-14.2, P-32),
 * and the "Continue · Reedwater, battle 2 of 3" label. Pure; no DOM.
 */

import { FIRST_MAP, setupForMap } from '../content';
import { hashString } from '../rules/rng';
import type { BattleSetup, BattleState, Content, GameState } from '../rules/types';

export const M1_REGION = 'reedwater';
export const GLASS_MAX = 7;

/**
 * M1's battles in order (D-013): the tutorial map first, then the region's next pool maps up to
 * its battle count, then its boss map (the Maelstrom, 'the-eye').
 */
export function m1Maps(content: Content): string[] {
  const r = content.regions[M1_REGION];
  if (!r) return [];
  const rest = r.mapPool.filter((id) => id !== FIRST_MAP && content.maps[id]);
  const battles = [FIRST_MAP, ...rest].slice(0, Math.max(1, r.battles));
  return content.maps[r.bossMap] ? [...battles, r.bossMap] : battles;
}

/** The setup for the `index`th M1 battle. */
export function m1Setup(
  content: Content,
  index: number,
  seed: string,
  glass = GLASS_MAX,
): BattleSetup {
  const id = m1Maps(content)[index];
  if (!id) throw new RangeError(`no M1 map ${index}`);
  return setupForMap(content as Parameters<typeof setupForMap>[0], id, {
    seed: `${seed}:${id}`,
    glass,
    glassMax: GLASS_MAX,
  });
}

export function newM1Battle(
  content: Content,
  rules: { newBattle(s: BattleSetup): BattleState },
  index: number,
  seed: string,
  glass?: number,
): GameState {
  return { version: 1, run: null, battle: rules.newBattle(m1Setup(content, index, seed, glass)) };
}

/** Where a saved or finished M1 battle sits: 0-based index, of how many. Null off the M1 path. */
export function m1Place(
  content: Content,
  state: GameState | null,
): { index: number; of: number } | null {
  const b = state?.battle;
  if (!b) return null;
  const maps = m1Maps(content);
  const index = maps.indexOf(b.mapId);
  return index < 0 ? null : { index, of: maps.length };
}

/** "Reedwater, battle 2 of 3" for the title's Continue. */
export function progressLabel(content: Content, state: GameState | null): string | null {
  const p = m1Place(content, state);
  if (!p) return null;
  const name = content.regions[M1_REGION]?.name ?? 'Reedwater';
  return `${name}, battle ${p.index + 1} of ${p.of}`;
}

/** After a won battle: the next M1 battle, or null when M1 is done. */
export function nextM1(
  content: Content,
  rules: { newBattle(s: BattleSetup): BattleState },
  won: GameState,
): GameState | null {
  const b = won.battle;
  const p = m1Place(content, won);
  if (!b || !p || b.phase !== 'won' || p.index + 1 >= p.of) return null;
  const clean = b.stats.housesHit === 0;
  const glass = Math.min(GLASS_MAX, b.glass + (clean ? 1 : 0));
  // Derived from the battle just won, so a resumed run continues on the same seed line.
  const seed = `m1-${hashString(JSON.stringify(b.rng.ai)).toString(36)}`;
  return newM1Battle(content, rules, p.index + 1, seed, glass);
}

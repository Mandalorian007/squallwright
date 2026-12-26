/**
 * flow15 (panel: "the weather re-rolls every turn with no warning"): next turn's weather kind,
 * read from the state without changing it, for the "Next: Frost" chip.
 *
 * The rules draw the top of the almanac deck at the start of each turn (`drawCard` in
 * src/rules/almanac.ts). With the deck empty they shuffle the discard (this turn's card joins it
 * at the end of the turn) with `rng.deck`, which nothing else draws from. So the top of the deck,
 * or that same shuffle on a copy of the stream, is exactly the card that comes.
 */

import { cloneRng, shuffle } from '../rules/rng';
import type { BattleState, WeatherKind } from '../rules/types';

export function nextWeather(
  b: Pick<BattleState, 'almanac' | 'rng' | 'turn' | 'turnLimit' | 'phase'>,
): WeatherKind | null {
  // The last turn of a timed battle has no next card; a finished battle has none either.
  if (b.phase !== 'player' && b.phase !== 'deploy') return null;
  if (b.turnLimit > 0 && b.turn >= b.turnLimit) return null;
  const al = b.almanac;
  if (al.deck.length > 0) return al.deck[0] ?? null;
  const pool = [...al.discard, ...(al.current ? [al.current.kind] : [])];
  if (pool.length === 0) return null;
  return shuffle(cloneRng(b.rng.deck), pool)[0] ?? null;
}

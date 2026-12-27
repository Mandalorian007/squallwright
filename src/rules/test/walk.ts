// Seeded random walks over legalActions, shared by the truth, determinism and property tests.

import { createRules } from '../index';
import { createRng, nextInt } from '../rng';
import type { Action, Content, GameEvent, GameState, MapDef } from '../types';
import { TEST_CONTENT } from './content';

export interface Step {
  before: GameState;
  action: Action;
  after: GameState;
  events: GameEvent[];
}

/** Play one battle on `map` by picking uniformly from legalActions until it ends or `cap` steps. */
export function walkBattle(
  seed: string,
  map: MapDef,
  opts: {
    content?: Content;
    cap?: number;
    upgrades?: string[];
    /** Half the time take the action whose preview scores best (exercises previewAction too). */
    greedy?: boolean;
    onStep?: (s: Step) => void;
  } = {},
): GameState {
  const c = opts.content ?? TEST_CONTENT;
  const rules = createRules(c);
  const battle = rules.newBattle({
    map,
    seed,
    glass: 7,
    glassMax: 7,
    upgrades: (opts.upgrades ?? []) as never,
  });
  let state: GameState = { version: 1, run: null, battle };
  const rng = createRng(`walk/${seed}`);
  const cap = opts.cap ?? 600;
  for (let n = 0; n < cap; n++) {
    const p = state.battle?.phase;
    if (p === 'won' || p === 'lost') break;
    const legal = rules.legalActions(state);
    // Lean toward ending turns so battles move on (a fair walk rarely picks endTurn).
    const end = legal.find((a) => a.type === 'endTurn');
    let action: Action =
      end && nextInt(rng, 0, 5) === 0 ? end : legal[nextInt(rng, 0, legal.length - 1)]!;
    if (opts.greedy && state.battle?.phase === 'player' && nextInt(rng, 0, 1) === 0) {
      let best = 0;
      for (const a of legal) {
        if (a.type === 'endTurn' || a.type === 'rewind') continue;
        const sum = rules.previewAction(state, a).summary;
        const v = 3 * sum.kills - 4 * sum.housesHit - 2 * sum.wrightDamage - 10 * sum.wrightsDown;
        if (v > best) {
          best = v;
          action = a;
        }
      }
    }
    const r = rules.applyAction(state, action);
    opts.onStep?.({ before: state, action, after: r.state, events: r.events });
    state = r.state;
  }
  return state;
}

export const ALL_UPGRADES = [
  'arc',
  'grounded',
  'headwind',
  'crosswind',
  'splinter',
  'glacier',
  'insulate',
  'gale',
  'hoarfrost',
];

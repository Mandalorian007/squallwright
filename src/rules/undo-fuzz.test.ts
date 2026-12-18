// Step undo (D-032) returns exactly the prior state: a seeded fuzz over real content
// (polish wave 5 code review, docs/research/codereview-polish5.md).
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from './index';
import { createRng, nextInt } from './rng';
import type { Action, GameState } from './types';

const content = loadContent();
const rules = createRules(content);

const DROP = new Set(['seq', 'lastAbilitySeq', 'moveSeq']);
const norm = (g: GameState): unknown =>
  JSON.parse(JSON.stringify(g.battle, (k, v) => (DROP.has(k) ? undefined : v)));

function startBattle(seed: string): GameState {
  let g = rules.newRun({ seed, mode: 'standard', date: null });
  const pick = rules.legalActions(g).find((a) => a.type === 'chooseRegion')!;
  g = rules.applyAction(g, pick).state;
  return rules.autoDeploy(g);
}

describe('undo (D-032) fuzz', () => {
  it('undo returns exactly the state before the last player action', () => {
    let checked = 0;
    const bad: string[] = [];
    for (let k = 0; k < 30; k++) {
      let g = startBattle(`undo-${k}`);
      const rng = createRng(`undo-walk-${k}`);
      for (let n = 0; n < 200; n++) {
        const p = g.battle?.phase;
        if (!g.battle || p === 'won' || p === 'lost' || g.run?.stage !== 'battle') break;
        const legal = rules.legalActions(g).filter((a) => a.type !== 'undo' && a.type !== 'rewind');
        const end = legal.find((a) => a.type === 'endTurn');
        const a: Action =
          end && nextInt(rng, 0, 4) === 0 ? end : legal[nextInt(rng, 0, legal.length - 1)]!;
        const after = rules.applyAction(g, a).state;
        if (
          (a.type === 'move' || a.type === 'ability' || a.type === 'undoMove') &&
          after.battle?.phase === 'player' &&
          after.run?.stage === 'battle'
        ) {
          const back = rules.undoAction(after);
          checked++;
          if (JSON.stringify(norm(back)) !== JSON.stringify(norm(g)))
            bad.push(`${k}/${n} ${JSON.stringify(a)}`);
          const la = (s: GameState) =>
            rules
              .legalActions(s)
              .map((x) => JSON.stringify(x))
              .sort();
          if (JSON.stringify(la(back)) !== JSON.stringify(la(g)))
            bad.push(`legal ${k}/${n} ${JSON.stringify(a)}`);
        }
        g = after;
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(bad.slice(0, 5)).toEqual([]);
  });
});

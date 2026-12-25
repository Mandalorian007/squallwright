import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import type { GameEvent, GameState } from '../rules/types';
import { beats } from './beats';

function lineEvents(sit: number, line: number): GameEvent[][] | null {
  const rules = createRules(loadContent());
  const s = SITUATIONS[sit - 1]!;
  const l = s.lines[line]!;
  let state: GameState = { version: 1, run: null, battle: rules.newBattle(setupOf(s, l)) };
  const all: GameEvent[][] = [];
  for (const a of l.actions) {
    // D-032: +1 damage ends some lines early (their STALE_D032 outcomes); stop at the battle's end.
    const ph = state.battle?.phase;
    if (ph === 'won' || ph === 'lost') break;
    // D-033: the fixtures are classic-kit (checked on TEST_CONTENT); a line kit11 can't play is skipped.
    const legal = rules.legalActions(state).map((x) => JSON.stringify(x));
    if (!legal.includes(JSON.stringify(a))) return null;
    const r = rules.applyAction(state, a);
    state = r.state;
    all.push(r.events);
  }
  return all;
}

describe('beats', () => {
  it('plays situation 6 as strike, one beat per chain depth, deaths where the arc lands', () => {
    const bolt = lineEvents(6, 2)![2]!;
    const bs = beats(bolt);
    const strikeBeat = bs.findIndex((b) => b.some((e) => e.type === 'strike'));
    expect(strikeBeat).toBeGreaterThanOrEqual(0);
    const depths = bs.map((b) => b.find((e) => e.type === 'chain')).filter(Boolean) as Extract<
      GameEvent,
      { type: 'chain' }
    >[];
    expect(depths.map((c) => c.depth)).toEqual([1, 2, 3]);
    for (const b of bs) {
      const ds = new Set(
        b.filter((e) => e.type === 'chain').map((e) => (e.type === 'chain' ? e.depth : 0)),
      );
      expect(ds.size).toBeLessThanOrEqual(1);
    }
    // Every death joins a beat that has lightning on its tile.
    for (const b of bs)
      for (const e of b)
        if (e.type === 'death') {
          const here = b.some(
            (x) =>
              (x.type === 'strike' && x.at.x === e.at.x && x.at.y === e.at.y) ||
              (x.type === 'chain' && x.to.x === e.at.x && x.to.y === e.at.y),
          );
          expect(here).toBe(true);
        }
    expect(bs.flat()).toHaveLength(bolt.length);
  });

  it('keeps every event of every situation line, in beats that are never empty', () => {
    for (const s of SITUATIONS)
      s.lines.forEach((l, i) => {
        // D-032: lines that use the retired Draft can no longer be played.
        if (l.actions.some((a) => a.type === 'ability' && (a.ability as string) === 'draft'))
          return;
        for (const evs of lineEvents(s.id, i) ?? []) {
          const bs = beats(evs);
          expect(bs.flat()).toHaveLength(evs.length);
          for (const b of bs) expect(b.length).toBeGreaterThan(0);
        }
      });
  });
});

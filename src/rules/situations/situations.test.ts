// The nine situations of docs/situations.md, every line, as scenario tests (rules appendices A–I).

import { describe, expect, it } from 'vitest';
import { rules, runLine } from '../test/scenario';
import type { GameEvent, GameState } from '../types';
import { SITUATIONS, setupOf } from './fixtures';

/** Every listed field of `want` deep-equals the same field of `got`. */
function matches(got: GameEvent, want: Partial<GameEvent>): boolean {
  const g = got as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(want)) {
    if (JSON.stringify(g[k]) !== JSON.stringify(v)) return false;
  }
  return true;
}

const at = (x: number, y: number) => ({ x, y });
const died = (unit: string): Partial<GameEvent> => ({ type: 'death', unit });

/**
 * Fixture event lists whose ORDER disagrees with docs/rules.md (flagged under Requests in the
 * brief's log; the fixture data is left as written). Each entry is the same events in the order
 * the rules give, and the test checks both that the sets agree and that this order holds.
 *
 * - 5 "Bolt a beetle, freeze the spitter": B1 (order 1) acts before P (order 3) (R-10.6), so its
 *   house hit comes before P's attackSkipped.
 * - 6, all three lines: deaths come in chain reach order (R-7 step 5). The BFS from (3,3) expands
 *   E before W (direction order), so (4,3), (2,3), (5,3), (1,3), (0,3): B3 dies before B1, and P
 *   (pushed to (2,3), depth 1) dies first.
 */
const ORDER_FIX: Record<string, Partial<GameEvent>[]> = {
  '5/Bolt a beetle, freeze the spitter': [
    died('B2'),
    { type: 'freeze', unit: 'P', cause: 'rime' },
    { type: 'houseHit', at: at(1, 4) },
    { type: 'attackSkipped', unit: 'P', reason: 'frozen' },
  ],
  '6/Bolt the wet row': [died('B3'), died('B1'), { type: 'houseHit', at: at(2, 4) }],
  '6/Freeze the spitter, bolt the row': [
    died('B3'),
    died('B1'),
    { type: 'attackSkipped', unit: 'P', reason: 'frozen' },
  ],
  '6/Step off, shove it on, bolt': [
    { type: 'push', unit: 'P', from: at(2, 2), to: at(2, 3), dir: 'S' },
    died('P'),
    died('B3'),
    died('B1'),
  ],
};

const key = (e: Partial<GameEvent>) => JSON.stringify(e);

describe('the nine situations', () => {
  SITUATIONS.forEach((s, si) => {
    describe(`${s.id}. ${s.name}`, () => {
      s.lines.forEach((line, li) => {
        it(`${line.rating}: ${line.name}`, () => {
          const { state, events } = runLine(si, li);
          const b = state.battle!;
          const e = line.expect;
          expect(b.stats.kills, 'kills').toBe(e.kills);
          expect(s.glass - b.glass, 'glass lost').toBe(e.glassLost);
          expect(b.stats.wrightDamage, 'wright damage').toBe(e.wrightDamage);
          expect(b.stats.wrightsDown, 'wrights down').toBe(e.wrightsDown);
          expect(b.result?.outcome ?? null, 'outcome').toBe(e.outcome);
          for (const u of e.units ?? []) {
            const live = b.units.find((x) => x.id === u.id);
            expect(Boolean(live), `${u.id} alive`).toBe(u.alive);
            if (live && u.hp !== undefined) expect(live.hp, `${u.id} hp`).toBe(u.hp);
          }
          // Listed events appear in this order, others in between.
          const fix = ORDER_FIX[`${s.id}/${line.name}`];
          if (fix) expect(fix.map(key).sort()).toEqual((e.events ?? []).map(key).sort());
          let from = 0;
          for (const want of fix ?? e.events ?? []) {
            let found = -1;
            for (let i = from; i < events.length; i++) {
              if (matches(events[i]!, want)) {
                found = i;
                break;
              }
            }
            expect(found, `event ${JSON.stringify(want)} after #${from}`).toBeGreaterThanOrEqual(0);
            from = found + 1;
          }
        });
      });
    });
  });

  it('every line starts from a legal position: each action is in legalActions', () => {
    SITUATIONS.forEach((s) => {
      s.lines.forEach((line) => {
        let state: GameState = {
          version: 1,
          run: null,
          battle: rules.newBattle(setupOf(s, line)),
        };
        for (const a of line.actions) {
          const legal = rules.legalActions(state).map((x) => JSON.stringify(x));
          expect(legal, `${s.id} ${line.name}`).toContain(JSON.stringify(a));
          state = rules.applyAction(state, a).state;
        }
      });
    });
  });

  it('previewAction equals applyAction for every action of every line', () => {
    SITUATIONS.forEach((s) => {
      s.lines.forEach((line) => {
        let state: GameState = {
          version: 1,
          run: null,
          battle: rules.newBattle(setupOf(s, line)),
        };
        for (const a of line.actions) {
          const p = rules.previewAction(state, a);
          const r = rules.applyAction(state, a);
          expect(JSON.stringify(p.state)).toBe(JSON.stringify(r.state));
          expect(JSON.stringify(p.events)).toBe(JSON.stringify(r.events));
          state = r.state;
        }
      });
    });
  });

  it('forecastTurn before endTurn shows exactly what endTurn does through the surface step', () => {
    SITUATIONS.forEach((s) => {
      s.lines.forEach((line) => {
        let state: GameState = {
          version: 1,
          run: null,
          battle: rules.newBattle(setupOf(s, line)),
        };
        for (const a of line.actions) {
          if (a.type === 'endTurn') {
            const f = rules.forecastTurn(state);
            const r = rules.applyAction(state, a);
            const cut = r.events.findIndex((ev) => ev.type === 'step' && ev.step === 'roundEnd');
            const real = cut < 0 ? r.events : r.events.slice(0, cut);
            expect(JSON.stringify(f.events), `${s.id} ${line.name}`).toBe(JSON.stringify(real));
          }
          state = rules.applyAction(state, a).state;
        }
      });
    });
  });
});

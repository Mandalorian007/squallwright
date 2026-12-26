// skip12 (critic11 P0): the preview's "❄ skips" must equal the result. For every legal action
// (a sample of states from seeded battles on every shipped map, bosses included, and every
// situation's opening), the Drowned the preview says will skip their attack (`actionSkips`, what
// the overlay draws) are exactly the ones whose attack is cancelled once the action and the
// Drowned turn really resolve. The rest of the preview (kills, hits, house hits, hero downs) is
// held to the result by review.property.test.ts (previewAction deep-equals applyAction, and
// forecastTurn equals endTurn).

import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import { walkBattle } from '../rules/test/walk';
import type { Action, GameState } from '../rules/types';
import { actionSkips } from './hit-diff';

const content = loadContent();
const rules = createRules(content);
const END: Action = { type: 'endTurn' } as Action;

/** The Drowned the real Drowned turn after `action` stops: frozen by the action, not before. */
function cancelled(before: GameState, action: Action): string[] {
  // bossfeel15: a Dredger already jammed (`mired`) before the action isn't this action's doing.
  const was = new Set(before.battle!.units.filter((u) => u.frozen || u.mired).map((u) => u.id));
  const a = rules.applyAction(before, action);
  if (a.state.battle?.phase !== 'player') return [];
  const showing = new Set(
    a.state.battle.units.filter((u) => u.side === 'drowned' && u.intent).map((u) => u.id),
  );
  const t = rules.applyAction(a.state, END);
  const frost = new Set<string>();
  const out: string[] = [];
  for (const e of t.events) {
    if (e.type === 'freeze' && e.cause === 'frost') frost.add(e.unit);
    // The weather's frost freezing it during the turn is the forecast's own stop, not the action's.
    if (e.type === 'attackSkipped' && showing.has(e.unit) && !was.has(e.unit) && !frost.has(e.unit))
      out.push(e.unit);
  }
  return out.sort();
}

function shown(before: GameState, action: Action): string[] {
  const p = rules.previewAction(before, action);
  if (p.state.battle?.phase !== 'player') return [];
  return actionSkips(before, p.state, rules.forecastTurn(p.state).events).sort();
}

interface Tally {
  actions: number;
  skips: number;
  rime: number;
  bossRime: number;
}

function checkAll(state: GameState, where: string, t: Tally): void {
  if (state.battle?.phase !== 'player') return;
  const boss = state.battle.units.some((u) => content.units[u.def]?.boss);
  for (const action of rules.legalActions(state)) {
    if (action.type === 'endTurn' || action.type === 'rewind') continue;
    const want = cancelled(state, action);
    const got = shown(state, action);
    t.actions++;
    t.skips += want.length;
    if (action.type === 'ability' && action.ability === 'rime') {
      t.rime++;
      if (boss) t.bossRime++;
    }
    if (got.join() !== want.join())
      expect({ where, action, skips: got }).toEqual({ where, action, skips: want });
  }
}

describe('preview skips equal the result (skip12)', () => {
  it('every legal action in every situation opening', () => {
    const t: Tally = { actions: 0, skips: 0, rime: 0, bossRime: 0 };
    SITUATIONS.forEach((s, i) => {
      s.lines.forEach((line, j) => {
        let battle: GameState['battle'];
        try {
          battle = rules.newBattle(setupOf(s, line));
        } catch {
          return; // classic-kit fixture lines kit11 can't play (D-033)
        }
        checkAll({ version: 1, run: null, battle } as GameState, `situation ${i}/${j}`, t);
      });
    });
    expect(t.actions).toBeGreaterThan(50);
  });

  it('every legal action on sampled states of seeded battles on every map, bosses included', () => {
    const t: Tally = { actions: 0, skips: 0, rime: 0, bossRime: 0 };
    const maps = Object.values(content.maps);
    const upgrades = ['glacier', 'splinter', 'headwind'];
    maps.forEach((map, i) => {
      for (let k = 0; k < 6; k++) {
        let n = 0;
        walkBattle(`skips/${map.id}/${k}`, map, {
          content,
          cap: 80,
          upgrades: k % 2 ? upgrades.filter((u) => content.upgrades[u as never]) : [],
          greedy: true,
          onStep: ({ before }) => {
            // Every other player state keeps the sweep quick; seeds vary which ones.
            if (before.battle?.phase === 'player' && n++ % 2 === (i + k) % 2)
              checkAll(before, `${map.id}/${k}#${n}`, t);
          },
        });
      }
    });
    expect(t.actions).toBeGreaterThan(500);
    expect(t.bossRime, 'the sweep must aim the lance in boss fights').toBeGreaterThan(5);
    expect(t.skips, 'the sweep must see real skips').toBeGreaterThan(10);
  }, 120_000);

  it("the lance's own target, a boss too, never wears skips (it thaws), but the Anchor's chain", () => {
    // The critic11 lie: the overlay read every `freeze` event as "skips", and the lance freezes
    // its target before it shatters it. Find boss-fight lances on a boss that lives.
    let seen = 0;
    for (const map of Object.values(content.maps)) {
      for (let k = 0; k < 6 && seen < 3; k++) {
        walkBattle(`skips-boss/${map.id}/${k}`, map, {
          content,
          cap: 80,
          onStep: ({ before }) => {
            if (before.battle?.phase !== 'player') return;
            for (const a of rules.legalActions(before)) {
              if (a.type !== 'ability' || a.ability !== 'rime') continue;
              const p = rules.previewAction(before, a);
              const target = p.state.battle?.units.find(
                (u) =>
                  content.units[u.def]?.boss &&
                  u.x <= a.x &&
                  a.x < u.x + u.size &&
                  u.y <= a.y &&
                  a.y < u.y + u.size,
              );
              if (!target || p.state.battle?.phase !== 'player') continue;
              expect(p.events.some((e) => e.type === 'freeze' && e.unit === target.id)).toBe(true);
              const skips = actionSkips(before, p.state, rules.forecastTurn(p.state).events);
              // bossfeel15: the Anchor's chain stays frozen (`chainFreeze`): it does skip, and
              // wears skips exactly when the forecast agrees.
              if (content.units[target.def]?.exploit === 'chainFreeze') {
                const skipped = rules
                  .forecastTurn(p.state)
                  .events.some((e) => e.type === 'attackSkipped' && e.unit === target.id);
                expect(skips.includes(target.id)).toBe(skipped && !!target.intent);
              } else expect(skips).not.toContain(target.id);
              seen++;
            }
          },
        });
      }
    }
    expect(seen, 'a lance on a living boss').toBeGreaterThan(0);
  });
});

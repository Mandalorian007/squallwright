import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import type { GameState, Preview } from '../rules/types';
import { HitDiff } from './hit-diff';

const rules = createRules(loadContent());

/** A situation's opening state, and every tile a Drowned attack lands on if you end now. */
function opening(): { state: GameState; hit: { x: number; y: number }[] } {
  for (const s of SITUATIONS) {
    const line = s.lines[0]!;
    const battle = rules.newBattle(setupOf(s, line));
    const state: GameState = { version: 1, run: null, battle } as GameState;
    if (battle.phase !== 'player') continue;
    const hit = rules
      .forecastTurn(state)
      .events.flatMap((e) => (e.type === 'attack' ? e.tiles : []));
    if (hit.length > 0) return { state, hit };
  }
  throw new Error('no situation with an attack');
}

const previewOf = (state: GameState): Preview =>
  ({
    state,
    events: [],
    summary: { housesHit: 0, kills: 0, wrightDamage: 0, wrightsDown: 0 },
  }) as Preview;

describe('hit diff (C13)', () => {
  it('an unchanged board averts and adds nothing', () => {
    const { state, hit } = opening();
    const d = new HitDiff();
    d.setState(state);
    d.setPreview(previewOf(state));
    expect(d.active).toBe(true);
    for (const t of hit) {
      expect(d.cleared(t.x, t.y)).toBe(false);
      expect(d.averted(t.x, t.y)).toBe(0);
    }
  });

  it('with the attackers gone, every ringed tile is cleared', () => {
    const { state, hit } = opening();
    const after = structuredClone(state);
    after.battle!.units = after.battle!.units.filter((u) => u.side !== 'drowned' || !u.intent);
    const d = new HitDiff();
    d.setState(state);
    d.setPreview(previewOf(after));
    for (const t of hit) {
      expect(d.cleared(t.x, t.y)).toBe(true);
      expect(d.added(t.x, t.y)).toBe(0);
    }
  });

  it('no preview, or one past the player phase, has no diff', () => {
    const { state } = opening();
    const d = new HitDiff();
    d.setState(state);
    d.setPreview(null);
    expect(d.active).toBe(false);
    const done = structuredClone(state);
    done.battle!.phase = 'won';
    d.setPreview(previewOf(done));
    expect(d.active).toBe(false);
  });
});

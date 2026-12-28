import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { HEROES } from '../content/registry';
import { createRules } from '../rules';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import type { GameState, Preview } from '../rules/types';
import { readPreview } from '../ui/readout';
import { frozenHeroes, HitDiff, stoppedUnits } from './hit-diff';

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

describe('stopped intents (critic5 #2: a red badge while End turn says "Houses safe")', () => {
  /** Every Drowned with an intent in the opening, and the same board under a Frost on its row. */
  function frosted(): { state: GameState; id: string } {
    for (const s of SITUATIONS) {
      const battle = rules.newBattle(setupOf(s, s.lines[0]!));
      if (battle.phase !== 'player') continue;
      const state = { version: 1, run: null, battle } as GameState;
      const attackers = new Set(
        rules.forecastTurn(state).events.flatMap((e) => (e.type === 'attack' ? [e.unit] : [])),
      );
      for (const u of battle.units) {
        if (u.side !== 'drowned' || !u.intent || !attackers.has(u.id)) continue;
        const iced = structuredClone(state);
        const b = iced.battle!;
        b.tiles[u.y * b.width + u.x]!.kind = 'water';
        b.almanac.current = {
          kind: 'frost',
          wide: false,
          axis: 'row',
          bands: [u.y],
          dir: null,
          marks: [],
          hide: 0,
        };
        const f = rules.forecastTurn(iced).events;
        if (f.some((e) => e.type === 'attackSkipped' && e.unit === u.id))
          return { state: iced, id: u.id };
      }
    }
    throw new Error('no situation where Frost freezes an attacker first');
  }

  it('a Drowned the forecast lets attack is not stopped', () => {
    const { state } = opening();
    const attackers = rules
      .forecastTurn(state)
      .events.flatMap((e) => (e.type === 'attack' ? [e.unit] : []));
    const stopped = stoppedUnits(state);
    for (const id of attackers) expect(stopped.has(id)).toBe(false);
  });

  it('one the Frost freezes before it acts is stopped, frozen: the board must not shout its hit', () => {
    const { state, id } = frosted();
    expect(stoppedUnits(state).get(id)).toBe('frozen');
    const d = new HitDiff();
    d.setState(state);
    expect(d.stopped().get(id)).toBe('frozen');
    // And the forecast End turn reads agrees: no attack of its lands.
    const f = rules.forecastTurn(state).events;
    expect(f.some((e) => e.type === 'attack' && e.unit === id)).toBe(false);
  });

  it('a state the rules cannot read stops nothing', () => {
    expect(stoppedUnits(null).size).toBe(0);
    expect(stoppedUnits({ version: 1, run: null, battle: null } as GameState).size).toBe(0);
  });
});

describe('truth15: weather that freezes a hero warns like a blow (ITB critic: Frost froze Wren)', () => {
  /** The opening with a hero on water under a Frost on that row. */
  function frostHero(): { state: GameState; id: string } {
    const { state: s0 } = opening();
    const state = structuredClone(s0);
    const b = state.battle!;
    const hero = b.units.find((u) => u.side === 'wright' && !u.frozen)!;
    b.tiles[hero.y * b.width + hero.x]!.kind = 'water';
    b.almanac.current = {
      kind: 'frost',
      wide: false,
      axis: 'row',
      bands: [hero.y],
      dir: null,
      marks: [],
      hide: 0,
    };
    return { state, id: hero.id };
  }

  it('the board names the hero the forecast freezes, where it stands', () => {
    const { state, id } = frostHero();
    const f = rules.forecastTurn(state);
    expect(f.events.some((e) => e.type === 'freeze' && e.unit === id)).toBe(true);
    const hero = state.battle!.units.find((u) => u.id === id)!;
    expect(frozenHeroes(state)).toContainEqual({ id, x: hero.x, y: hero.y });
    const d = new HitDiff();
    d.setState(state);
    expect(d.chilled().map((c) => c.id)).toContain(id);
  });

  it('the End turn forecast line says so: "<Name> freezes"', () => {
    const { state, id } = frostHero();
    const r = readPreview(rules.forecastTurn(state), true);
    const name = HEROES[id as keyof typeof HEROES].name;
    expect(r.text).toMatch(new RegExp(`${name} freezes`));
    expect(r.warn).toBe(true);
  });

  it('no Frost, no warning', () => {
    const { state } = opening();
    expect(frozenHeroes(state)).toEqual([]);
  });
});

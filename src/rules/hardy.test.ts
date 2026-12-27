// depth18 (R-11.1a): hardy Drowned. A kind a region lists as `hardy` has +1 max HP in that
// region's regular battles, on the opening Drowned and on every wave that surfaces; Act I, boss
// fights and the bosses' called Drowned keep their def's HP.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from './index';
import type { GameState } from './types';

const content = loadContent();
const rules = createRules(content);

function start(mapId: string): GameState {
  const setup = setupForMap(content, mapId, { seed: `hardy/${mapId}` });
  return rules.autoDeploy({ version: 1, run: null, battle: rules.newBattle(setup) });
}

/** End turns until the battle is over or `turns` have passed; every Drowned seen on the way. */
function drownedSeen(mapId: string, turns: number) {
  let s = start(mapId);
  const seen = new Map<string, { def: string; maxHp: number }>();
  for (let i = 0; i < turns && s.battle?.phase === 'player'; i++) {
    for (const u of s.battle.units)
      if (u.side === 'drowned') seen.set(u.id, { def: u.def, maxHp: u.maxHp });
    s = rules.applyAction(s, { type: 'endTurn' }).state;
  }
  return [...seen.values()];
}

describe('hardy Drowned (depth18)', () => {
  it('the cliffs and the fens list beetles as hardy; the Reedwater and the Bay do not', () => {
    // enemies21: each region's new Drowned is hardy there too, so it stands in for a beetle.
    expect(content.regions['gale-cliffs']!.hardy).toEqual(['beetle', 'harpooner']);
    expect(content.regions['rime-fens']!.hardy).toEqual(['beetle', 'raker']);
    expect(content.regions.reedwater!.hardy).toBeUndefined();
    expect(content.regions['drowned-bay']!.hardy).toBeUndefined();
  });

  it('a beetle (and a Harpooner) on the cliffs has 4 HP, from the start and in every wave', () => {
    const seen = drownedSeen('sea-wall', 4);
    const beetles = seen.filter((u) => u.def === 'beetle' || u.def === 'harpooner');
    expect(beetles.length).toBeGreaterThanOrEqual(3);
    for (const b of beetles) expect(b.maxHp).toBe(4);
  });

  it('other kinds keep their HP there (the Shellback stays at 3)', () => {
    const shell = drownedSeen('windbreak', 2).filter((u) => u.def === 'shellback');
    expect(shell.length).toBe(1);
    expect(shell[0]!.maxHp).toBe(3);
  });

  it('Act I beetles keep 3 HP', () => {
    for (const id of ['millrace', 'reedbeds', 'sluice', 'the-cut', 'weir'])
      for (const b of drownedSeen(id, 4).filter((u) => u.def === 'beetle')) expect(b.maxHp).toBe(3);
  });

  it("a boss fight's beetles keep 3 HP, on the cliffs too", () => {
    const beetles = drownedSeen('blowhole', 6).filter((u) => u.def === 'beetle');
    expect(beetles.length).toBeGreaterThan(0);
    for (const b of beetles) expect(b.maxHp).toBe(3);
  });

  it('a hardy beetle that surfaces says its HP in the event, so the events rebuild the board', () => {
    let s = start('sea-wall');
    const hps: (number | undefined)[] = [];
    for (let i = 0; i < 4 && s.battle?.phase === 'player'; i++) {
      const r = rules.applyAction(s, { type: 'endTurn' });
      for (const e of r.events) if (e.type === 'surface' && e.def === 'beetle') hps.push(e.hp);
      s = r.state;
    }
    expect(hps.length).toBeGreaterThan(0);
    for (const hp of hps) expect(hp).toBe(4);
  });
});

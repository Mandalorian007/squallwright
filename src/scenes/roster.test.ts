// roster16: the tutorial run's heroes join one at a time (R-10.1a, R-14.1a). Wren fights battle 1
// alone, Osric joins for battle 2, Hesper for battle 3; every other run has all three.
import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { sceneBeforeBattle } from '../content/story';
import { createRules } from '../rules/index';
import { growParty } from '../rules/run';
import type { GameState, RunState } from '../rules/types';
import { battleOneStart, newRunState, tutorialRunBattle } from './flow';

const content = loadContent();
const rules = createRules(content);
const heroes = (g: GameState) =>
  (g.battle?.units ?? []).filter((u) => u.side === 'wright').map((u) => u.id);

/** Win the battle in `g` at once (drop its Drowned) and settle it into the run. */
function winNow(g: GameState): GameState {
  let s = rules.autoDeploy(g);
  const b = s.battle!;
  s = {
    ...s,
    battle: { ...b, units: b.units.filter((u) => u.side === 'wright'), spawns: [] },
  };
  s.battle!.spawnSchedule = [];
  return rules.applyAction(s, { type: 'endTurn' }).state;
}

describe('roster16: heroes join one at a time', () => {
  it('a battle setup with a roster deploys only those heroes', () => {
    const b = rules.newBattle({
      ...setupForMap(content, 'millrace', { seed: 'r' }),
      roster: ['wren'],
    });
    expect(b.units.filter((u) => u.side === 'wright').map((u) => u.id)).toEqual(['wren']);
    expect(b.roster).toEqual(['wren']);
    const full = rules.newBattle(setupForMap(content, 'millrace', { seed: 'r' }));
    expect(full.roster).toBeUndefined();
    expect(full.units.filter((u) => u.side === 'wright')).toHaveLength(3);
  });

  it('auto-deploy and the legal actions work with Wren alone', () => {
    const s = rules.autoDeploy(tutorialRunBattle(rules, 'roster-a'));
    expect(s.battle?.phase).toBe('player');
    expect(heroes(s)).toEqual(['wren']);
    const legal = rules.legalActions(s);
    expect(legal.some((a) => a.type === 'ability' && a.unit === 'wren')).toBe(true);
    expect(legal.some((a) => 'unit' in a && a.unit !== 'wren')).toBe(false);
  });

  it('the tutorial run grows Wren → Wren, Osric → all three, then stays whole', () => {
    let g = tutorialRunBattle(rules, 'roster-b');
    expect(g.run?.party).toEqual(['wren']);
    expect(heroes(g)).toEqual(['wren']);
    g = winNow(g);
    expect(g.run?.stage).toBe('reward');
    g = rules.applyAction(g, { type: 'continue' }).state;
    expect(g.battle?.mapId).toBe('sluice');
    expect(heroes(g)).toEqual(['wren', 'osric']);
    g = rules.applyAction(winNow(g), { type: 'continue' }).state;
    expect(g.battle?.mapId).toBe('reedbeds');
    expect(heroes(g)).toEqual(['wren', 'osric', 'hesper']);
    expect(g.battle?.roster).toBeUndefined();
    g = rules.applyAction(winNow(g), { type: 'continue' }).state;
    expect(heroes(g)).toHaveLength(3);
  });

  it('every other run (and any pre-roster16 save) has the full party', () => {
    const run = newRunState(rules, 'roster-c');
    expect(run.run?.party).toBeUndefined();
    const g = rules.applyAction(run, { type: 'chooseRegion', region: 'reedwater' }).state;
    expect(heroes(g)).toHaveLength(3);
    const r = { party: undefined } as unknown as RunState;
    growParty(r);
    expect(r.party).toBeUndefined();
  });

  it('a retry of battle 1 keeps Wren alone', () => {
    const start = tutorialRunBattle(rules, 'roster-d');
    const again = battleOneStart(rules, rules.autoDeploy(start));
    expect(again?.run?.party).toEqual(['wren']);
    expect(heroes(again!)).toEqual(['wren']);
  });

  it('the story: Wren’s prologue, then each hero’s join scene before their first battle', () => {
    let g = tutorialRunBattle(rules, 'roster-e');
    expect(sceneBeforeBattle(g)).toBe('prologue:wren');
    g = rules.applyAction(winNow(g), { type: 'continue' }).state;
    expect(sceneBeforeBattle(g)).toBe('join:osric');
    g = rules.applyAction(winNow(g), { type: 'continue' }).state;
    expect(sceneBeforeBattle(g)).toBe('join:hesper');
    g = rules.applyAction(winNow(g), { type: 'continue' }).state;
    // story17: the region boss gets its own meeting before the fight.
    expect(g.battle?.kind).toBe('boss');
    expect(sceneBeforeBattle(g)).toBe('meet:reedwater');
    // A full-party run opens on the three-hero prologue and has no join scenes.
    const full = rules.applyAction(newRunState(rules, 'roster-f'), {
      type: 'chooseRegion',
      region: 'reedwater',
    }).state;
    expect(sceneBeforeBattle(full)).toBe('prologue');
  });
});

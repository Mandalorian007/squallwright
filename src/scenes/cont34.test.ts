/**
 * cont34 (panel23i-b #2): the title's Continue opens exactly what its label names. The label and
 * the place Continue opens come from one plan (`continuePlan`), and only a run's own battle ever
 * writes the run slot (`keepsRunSave`): a replay from the Battles list (won, lost, quit, "One
 * more?", "Replay for ★★★"), the Daily Squall, situations and bot battles leave it alone. The
 * slot read again after a reload gives the same plan.
 */
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { deployed } from '../game/casual';
import {
  battleState,
  chooseBotAction,
  createController,
  createRunSave,
  type RunSave,
  resume,
  writeSave,
} from '../game/controller';
import { dailySetup } from '../game/daily';
import { createRules } from '../rules';
import { createRng } from '../rules/rng';
import type { GameState, MapId } from '../rules/types';
import { continuePlan, firstRunBattle, keepsRunSave } from './flow';

const content = loadContent();
const rules = createRules(content);
const open = (storage: MemoryStorage): RunSave =>
  createRunSave({ storage, debounceMs: 0, autoFlush: false });

/** Clear the shore on the live battle and make one move: the rules end it as won. */
function winNow(s: GameState): GameState {
  const state = deployed(rules, structuredClone(s));
  const b = state.battle!;
  b.units = b.units.filter((u) => u.side !== 'drowned');
  b.spawns = [];
  b.spawnSchedule = b.spawnSchedule.map(() => 0);
  delete (b as { spawnCycle?: unknown }).spawnCycle;
  const move = rules.legalActions(state).find((a) => a.type === 'move');
  if (!move) throw new Error(`no move to end the battle on (${b.phase})`);
  return rules.applyAction(state, move).state;
}

/** A standard run in its second battle (turn 1), as the panel had it: B1 won, B2 begun. */
function runAtBattle2(seed: string): GameState {
  let s = winNow(firstRunBattle(rules, seed));
  for (let i = 0; i < 12 && !(s.run?.stage === 'battle' && s.run.battleIndex === 1); i++) {
    const legal = rules.legalActions(s);
    const a =
      legal.find((x) => x.type === 'continue') ?? legal.find((x) => x.type !== 'continue') ?? null;
    if (!a) throw new Error(`stuck at ${s.run?.stage}`);
    s = rules.applyAction(s, a).state;
  }
  expect(s.run?.stage).toBe('battle');
  expect(s.run?.battleIndex).toBe(1);
  return s;
}

/** A replay of `mapId` from the Battles list, as main.ts replayBattle builds it (no run). */
function replayOf(mapId: MapId): GameState {
  const region = content.regions[content.maps[mapId]!.region]!;
  const setup = {
    ...setupForMap(content, mapId, { seed: `replay-${mapId}-x` }),
    deck: region.deck,
    enemyPool: region.enemyPool,
  };
  return { version: 1, run: null, battle: rules.newBattle(setup) };
}

/** Play a battle scene's controller the way the scene wires it: the slot only if it keeps it. */
function play(
  start: GameState,
  slot: RunSave,
  opts: Parameters<typeof keepsRunSave>[0],
  finish: 'win' | 'lose' | 'quit',
): GameState {
  const save = keepsRunSave(opts) ? slot : null;
  const first = deployed(rules, start);
  const c = createController(rules, { initial: first, save });
  if (save) writeSave(save, first);
  const rng = createRng('cont34');
  for (let i = 0; i < 6; i++) {
    const a = chooseBotAction(rules, c.state, rng);
    if (!a || c.state.battle?.phase !== 'player') break;
    c.dispatch(a);
  }
  if (finish === 'win') return winNow(c.state);
  if (finish === 'lose') {
    const s = structuredClone(c.state);
    s.battle!.phase = 'lost';
    return s;
  }
  return c.state;
}

describe('cont34: Continue opens what its label names', () => {
  it("names and opens the run's battle 2, on its own map and turn", () => {
    const s = runAtBattle2('cont34-a');
    const plan = continuePlan(content, s)!;
    const region = s.run!.region!;
    expect(plan.scene).toBe('battle');
    expect(plan.mapId).toBe(s.run!.regionMaps[region]![1]);
    expect(plan.mapId).toBe(s.battle!.mapId);
    expect(plan.turn).toBe(s.battle!.turn);
    expect(plan.label).toBe(
      t('flow.label.battle', {
        region: content.regions[region]!.name,
        battle: t('runView.battleLabel', { n: 2, of: s.run!.regionMaps[region]!.length }),
      }),
    );
  });

  it("the run's screens open the run scene, with no battle named", () => {
    const won = winNow(firstRunBattle(rules, 'cont34-b'));
    expect(won.run?.stage).toBe('reward');
    expect(continuePlan(content, won)).toMatchObject({ scene: 'run', mapId: null, turn: null });
    expect(continuePlan(content, null)).toBeNull();
    expect(continuePlan(content, { version: 1, run: null, battle: null })).toBeNull();
    // An old single-battle save: a plain Continue into that battle.
    const lone = replayOf('millrace');
    expect(continuePlan(content, lone)).toMatchObject({
      scene: 'battle',
      label: null,
      mapId: 'millrace',
    });
  });

  it('only a run battle writes the run slot', () => {
    expect(keepsRunSave({})).toBe(true);
    expect(keepsRunSave({ noSave: true })).toBe(false); // a replay, "One more?", ★★★
    expect(keepsRunSave({ daily: {} })).toBe(false);
    expect(keepsRunSave({ situation: { id: 1 } })).toBe(false);
    expect(keepsRunSave({ bot: true })).toBe(false);
  });

  const paths: { name: string; start: (s: GameState) => GameState; daily?: boolean }[] = [
    { name: 'a replay of battle 1 (Millrace on a first run)', start: (s) => replayOf(b1Of(s)) },
    { name: "a replay of the run's own battle 2 map", start: (s) => replayOf(s.battle!.mapId) },
    {
      name: 'the Daily Squall',
      start: () => battleState(rules, dailySetup(content, '2026-12-28').battle),
      daily: true,
    },
  ];
  const b1Of = (s: GameState) => s.run!.regionMaps[s.run!.region!]![0]!;

  for (const p of paths) {
    for (const finish of ['win', 'lose', 'quit'] as const) {
      it(`after ${p.name} (${finish}), Continue still names and opens battle 2, also after a reload`, () => {
        const storage = new MemoryStorage();
        const slot = open(storage);
        const run = runAtBattle2(`cont34-${p.name.length}-${finish}`);
        writeSave(slot, run);
        slot.flush();
        const before = continuePlan(content, resume(slot));
        play(p.start(run), slot, p.daily ? { daily: {} } : { noSave: true }, finish);
        // "Replay for ★★★" / "Play it again": a second go from the same start, the same scene.
        play(p.start(run), slot, p.daily ? { daily: {} } : { noSave: true }, 'quit');
        const after = continuePlan(content, resume(slot));
        expect(after).toEqual(before);
        expect(after).toMatchObject({ scene: 'battle', mapId: run.battle!.mapId, turn: 1 });
        // A reload reads the slot from storage afresh: the same place.
        slot.flush();
        expect(continuePlan(content, resume(open(storage)))).toEqual(before);
      });
    }
  }

  it('a run battle played on does move the slot (the control: the slot is live)', () => {
    const storage = new MemoryStorage();
    const slot = open(storage);
    const run = runAtBattle2('cont34-control');
    writeSave(slot, run);
    const end = play(run, slot, {}, 'quit');
    expect(resume(slot)?.battle?.seq).toBe(end.battle?.seq);
    expect(continuePlan(content, resume(slot))?.mapId).toBe(run.battle!.mapId);
  });
});

// Review lane: the run's stage machine (R-14) under whole runs on the real content.
//
// Battles are hurried to their end by editing the state between actions (the Drowned are lifted
// off the board, or the glass is cut to one mark), so a run of thirteen battles takes a few dozen
// actions. Every action still goes through `applyAction`, and after each one:
//   - previewAction equals applyAction, the input is not mutated, a saved copy behaves the same;
//   - a finished battle is folded into the run exactly once (totals, mending, core, page);
//   - no stage is a dead end, and every action that legalActions doesn't list is refused;
//   - the battle a run action starts is the one the run named at its start.

import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from './index';
import { createRng, nextInt, type RngState } from './rng';
import { depth } from './test/depth';
import type { Action, GameEvent, GameState, RegionId, RunState, UpgradeId } from './types';

const content = loadContent();
const rules = createRules(content);
const J = (x: unknown): string => JSON.stringify(x);
const copy = <T>(x: T): T => JSON.parse(J(x)) as T;

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}

const REGIONS = Object.keys(content.regions) as RegionId[];
const UPGRADES = Object.keys(content.upgrades) as UpgradeId[];

/** Every action there is to try at a stage that is not a battle, and a few for a battle. */
function everyAction(): Action[] {
  return [
    ...REGIONS.map((region): Action => ({ type: 'chooseRegion', region })),
    { type: 'chooseRegion', region: 'nowhere' as RegionId },
    ...UPGRADES.map((upgrade): Action => ({ type: 'pickUpgrade', upgrade })),
    { type: 'pickUpgrade', upgrade: 'nothing' as UpgradeId },
    { type: 'continue' },
    { type: 'startBattle' },
    { type: 'mendGlass' },
    { type: 'skipUpgrade' },
    { type: 'endTurn' },
    { type: 'rewind' },
    { type: 'confirmDeploy' },
    { type: 'deploy', unit: 'wren', x: 0, y: 0 },
    { type: 'move', unit: 'wren', x: 0, y: 0 },
    { type: 'undoMove', unit: 'wren' },
    { type: 'ability', unit: 'wren', ability: 'bolt', x: 0, y: 0 },
  ];
}

function refusesTheRest(state: GameState, legal: Action[], where: string): void {
  const set = new Set(legal.map(J));
  for (const a of everyAction()) {
    if (set.has(J(a))) continue;
    // In a battle the battle actions are judged by the battle; only the run's are tried here.
    if (state.run?.stage === 'battle' && !/Region|Upgrade|continue|start|mend/.test(a.type))
      continue;
    expect(() => rules.applyAction(state, a), `${where}: ${J(a)} was accepted`).toThrow(RangeError);
  }
}

/** One checked action: preview, purity, a save in between. */
function step(
  state: GameState,
  action: Action,
  where: string,
): { state: GameState; events: GameEvent[] } {
  deepFreeze(state);
  const snapshot = J(state);
  const p = rules.previewAction(state, action);
  const r = rules.applyAction(state, action);
  expect(J(state), `${where}: input mutated`).toBe(snapshot);
  expect(J(p.state) === J(r.state) && J(p.events) === J(r.events), `${where}: preview`).toBe(true);
  const loaded = copy(state);
  expect(J(rules.legalActions(loaded)), `${where}: legal after a save`).toBe(
    J(rules.legalActions(state)),
  );
  const r2 = rules.applyAction(loaded, action);
  expect(J(r2.state) === J(r.state) && J(r2.events) === J(r.events), `${where}: after a save`).toBe(
    true,
  );
  expect(copy(r.state), `${where}: result round-trips`).toEqual(r.state);
  return r;
}

/** The battle's end, folded into the run: exactly what R-14.2 to R-14.4 say, once. */
function checkSettled(before: RunState, after: GameState, events: GameEvent[], where: string) {
  const run = after.run!;
  const b = after.battle!;
  const won = b.phase === 'won';
  const boss = b.kind !== 'battle';
  expect(run.stage, where).toBe(!won ? 'lost' : b.kind === 'final' ? 'won' : 'reward');
  expect(run.totals, where).toEqual({
    kills: before.totals.kills + b.stats.kills,
    housesHit: before.totals.housesHit + b.stats.housesHit,
    wrightDamage: before.totals.wrightDamage + b.stats.wrightDamage,
    wrightsDown: before.totals.wrightsDown + b.stats.wrightsDown,
    battlesWon: before.totals.battlesWon + (won ? 1 : 0),
  });
  // bosses14: a region boss sunk always mends as a clean win does.
  const mend = !won ? 0 : b.stats.housesHit === 0 || b.kind === 'boss' ? 3 : 2;
  expect(run.glass, `${where}: glass`).toBe(Math.min(run.glassMax, b.glass + mend));
  expect(run.glassMax, where).toBe(before.glassMax);
  expect(run.cores, `${where}: cores`).toBe(before.cores + (won && boss ? 1 : 0));
  const done = won && boss ? [...before.regionsDone, before.region] : before.regionsDone;
  expect(run.regionsDone, `${where}: regions done`).toEqual(done);
  expect(run.pages, `${where}: pages`).toEqual(
    won && boss ? [...before.pages, before.region] : before.pages,
  );
  expect(new Set(run.regionsDone).size, `${where}: a region done twice`).toBe(
    run.regionsDone.length,
  );
  expect(run.upgrades, where).toEqual(before.upgrades);
  expect(run.region, where).toBe(before.region);
  expect(run.battleIndex, where).toBe(before.battleIndex);
  expect(events.filter((e) => e.type === 'coreGained').length, where).toBe(won && boss ? 1 : 0);
  expect(events.filter((e) => e.type === 'battleWon' || e.type === 'battleLost').length).toBe(1);
}

/** The battle a run action started is the one the run named, with the run's glass and upgrades. */
function checkStarted(state: GameState, where: string): void {
  const run = state.run!;
  const b = state.battle!;
  expect(run.region, where).not.toBeNull();
  const region = content.regions[run.region!]!;
  expect(b.mapId, `${where}: map`).toBe(run.regionMaps[region.id]![run.battleIndex]);
  expect(b.glass, `${where}: glass`).toBe(run.glass);
  expect(b.glassMax, where).toBe(run.glassMax);
  expect(b.upgrades, where).toEqual(run.upgrades);
  expect(b.kind === 'battle', `${where}: kind`).toBe(run.battleIndex < region.battles);
  expect(b.turn, where).toBeLessThanOrEqual(1);
  expect(b.stats, where).toEqual({ kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 0 });
  // The same run, asked again, starts the same battle.
  const fresh = rules.newBattle({
    map: content.maps[b.mapId]!,
    seed: `${run.seed}/battle/${region.id}/${run.battleIndex}`,
    glass: run.glass,
    glassMax: run.glassMax,
    upgrades: run.upgrades.slice(),
    deck: content.maps[b.mapId]!.deck ?? region.deck,
    enemyPool: content.maps[b.mapId]!.enemyPool ?? region.enemyPool,
  });
  expect(J(b), `${where}: the battle is the run's`).toBe(J(fresh));
}

/** Lift the Drowned off the board so the battle is won at the next action or turn end. */
function hurryWin(state: GameState): GameState {
  const g = copy(state);
  const b = g.battle!;
  b.units = b.units.filter((u) => u.side !== 'drowned');
  b.spawns = [];
  if (b.turnLimit > 0) b.turn = Math.max(b.turn, b.turnLimit);
  return g;
}

/** Cut the glass to one mark: the next house hit loses the battle. */
function hurryLoss(state: GameState): GameState {
  const g = copy(state);
  g.battle!.glass = 1;
  return g;
}

function pick(rng: RngState, legal: Action[]): Action {
  return legal[nextInt(rng, 0, legal.length - 1)]!;
}

function playRun(seed: string, lossOneIn: number): { state: GameState; log: string[] } {
  const rng = createRng(`review-run/${seed}`);
  let state = rules.newRun({ seed, mode: 'standard', date: null });
  const maps = J(state.run!.regionMaps);
  const log: string[] = [];
  for (let n = 0; n < 4000; n++) {
    const run = state.run!;
    const where = `${seed} #${n} ${run.stage} ${run.region ?? '-'}/${run.battleIndex}`;
    expect(J(run.regionMaps), `${where}: the run's maps changed`).toBe(maps);
    const legal = rules.legalActions(state);
    refusesTheRest(state, legal, where);
    if (run.stage === 'won' || run.stage === 'lost') {
      expect(legal, `${where}: an ended run takes no action`).toEqual([]);
      return { state, log };
    }
    expect(legal.length, `${where}: a dead end`).toBeGreaterThan(0);
    if (run.stage !== 'battle') {
      const action = pick(rng, legal);
      const r = step(state, action, where);
      log.push(`${run.stage}:${J(action)}`);
      const next = r.state.run!;
      if (next.stage === 'battle') checkStarted(r.state, where);
      else expect(r.state.battle, `${where}: a battle left behind`).toBeNull();
      if (action.type === 'pickUpgrade') {
        expect(next.upgrades, where).toEqual([...run.upgrades, action.upgrade]);
        expect(next.cores, where).toBe(run.cores - 1);
      }
      if (action.type === 'mendGlass') {
        expect(next.glass, where).toBe(Math.min(run.glassMax, run.glass + 2));
        expect(next.cores, where).toBe(run.cores - 1);
      }
      if (action.type === 'skipUpgrade') expect(next.cores, where).toBe(run.cores);
      expect(next.totals, where).toEqual(run.totals);
      state = r.state;
      continue;
    }
    // A battle: a few honest actions, then it is hurried to its end.
    const honest = nextInt(rng, 0, 12);
    const lose = nextInt(rng, 0, lossOneIn - 1) === 0;
    let ended = false;
    for (let k = 0; k < 200 && !ended; k++) {
      if (k === honest) state = lose ? hurryLoss(state) : hurryWin(state);
      // A loss that will not come is turned into a win.
      if (k === honest + 60 && lose) state = hurryWin(state);
      const acts = rules.legalActions(state);
      expect(acts.length, `${where}: battle dead end`).toBeGreaterThan(0);
      const end = acts.find((a) => a.type === 'endTurn' || a.type === 'confirmDeploy');
      const action = k >= honest && end ? end : pick(rng, acts);
      const before = state.run!;
      const r = step(state, action, `${where} k${k}`);
      const phase = r.state.battle!.phase;
      if (phase === 'won' || phase === 'lost') {
        checkSettled(before, r.state, r.events, `${where} k${k}`);
        log.push(`${r.state.battle!.mapId}:${phase}`);
        ended = true;
      } else {
        expect(J(r.state.run), `${where}: the run changed mid-battle`).toBe(J(before));
      }
      state = r.state;
    }
    expect(ended, `${where}: the battle never ended`).toBe(true);
  }
  throw new Error(`${seed}: the run never ended`);
}

describe('review: whole runs through the stage machine', () => {
  const runs = depth(16, 40); // DEEP=1 plays 40
  it(`${runs} runs that mostly win reach the end with every reward counted once`, () => {
    let won = 0;
    for (let i = 0; i < runs; i++) {
      const { state } = playRun(`w${i}`, 40);
      const run = state.run!;
      if (run.stage !== 'won') continue;
      won++;
      expect(run.regionsDone.length).toBe(REGIONS.length);
      expect(run.pages).toEqual(run.regionsDone);
      const battles = REGIONS.reduce((n, r) => n + content.regions[r]!.battles + 1, 0);
      expect(run.totals.battlesWon).toBe(battles);
      // One core per boss, each spent or still held; the last region is the 'last' one.
      expect(run.cores + run.upgrades.length).toBeLessThanOrEqual(REGIONS.length);
      expect(content.regions[run.regionsDone.at(-1)!]!.order).toBe('last');
    }
    expect(won).toBeGreaterThan(runs / 4); // 10 of 40
  }, 300_000);

  it('30 runs that often lose end lost, with nothing gained from the lost battle', () => {
    let lost = 0;
    for (let i = 0; i < 30; i++) if (playRun(`l${i}`, 3).state.run!.stage === 'lost') lost++;
    expect(lost).toBeGreaterThan(5);
  }, 300_000);

  it('the same seed plays the same run', () => {
    for (const seed of ['d0', 'd1', 'd2']) {
      const a = playRun(seed, 6);
      const b = playRun(seed, 6);
      expect(a.log).toEqual(b.log);
      expect(J(a.state)).toBe(J(b.state));
    }
  });
});

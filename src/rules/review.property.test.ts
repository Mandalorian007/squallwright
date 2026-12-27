// Review lane: property tests on the real content. Random legal action sequences over many seeds
// on the boss maps (and a sample of the others). After every action:
//   - the input state is never mutated (it is deep-frozen first);
//   - previewAction deep-equals applyAction, and applying twice gives the same result;
//   - a state that went through JSON (a save) behaves exactly like the one in memory;
//   - forecastTurn equals what endTurn then does, up to what Fog hides;
//   - the spawn marks shown are the spawns that surface, and the cap holds;
//   - actions that legalActions doesn't list are refused.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from './index';
import { createRng, nextInt } from './rng';
import { footprint } from './state';
import { replay, visible } from './test/applier';
import { depth } from './test/depth';
import type { Action, BattleState, GameEvent, GameState, UpgradeId } from './types';

const content = loadContent();
const rules = createRules(content);
const ALL: UpgradeId[] = [
  'arc',
  'grounded',
  'headwind',
  'crosswind',
  'splinter',
  'glacier',
  'insulate',
  'gale',
  'hoarfrost',
];

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}

const J = (x: unknown): string => JSON.stringify(x);

const isBoss = (def: string): boolean => content.units[def]?.boss === true;

function invariants(b: BattleState, where: string): void {
  expect(b.glass, where).toBeGreaterThanOrEqual(0);
  expect(b.glass, where).toBeLessThanOrEqual(b.glassMax);
  const seen = new Set<number>();
  const ids = new Set<string>();
  for (const u of b.units) {
    expect(ids.has(u.id), `${where}: id ${u.id} twice`).toBe(false);
    ids.add(u.id);
    expect(u.hp, `${where}: ${u.id} hp`).toBeGreaterThan(0);
    expect(u.hp, `${where}: ${u.id} hp`).toBeLessThanOrEqual(u.maxHp);
    const def = content.units[u.def]!;
    // bossfeel15: the Anchor's chain freezes (`exploit: 'chainFreeze'`) though its body can't.
    if (def.freezable === false && def.exploit !== 'chainFreeze')
      expect(u.frozen, `${where}: ${u.id} frozen`).toBe(false);
    for (const p of footprint(u)) {
      const inside = p.x >= 0 && p.y >= 0 && p.x < b.width && p.y < b.height;
      expect(inside, `${where}: ${u.id} off the board`).toBe(true);
      const k = p.y * b.width + p.x;
      expect(seen.has(k), `${where}: ${u.id} overlaps at ${p.x},${p.y}`).toBe(false);
      seen.add(k);
      const kind = b.tiles[k]!.kind;
      expect(['house', 'rock', 'mountain'], `${where}: ${u.id} on ${kind}`).not.toContain(kind);
      if (kind === 'chasm') expect(def.flier, `${where}: ${u.id} over a chasm`).toBe(true);
    }
  }
  // The cap: non-boss Drowned plus marks never exceed it once marks are placed. The Drowned a
  // diving boss calls (bosses14) come on top of the cap, and no scheduled mark goes down meanwhile.
  const sched = b.spawns.filter((m) => !m.called);
  if (b.spawnCap !== undefined && sched.length > 0) {
    const n = b.units.filter((u) => u.side === 'drowned' && !isBoss(u.def) && !u.called).length;
    expect(n + sched.length, `${where}: over the spawn cap`).toBeLessThanOrEqual(b.spawnCap);
  }
  // Marks sit on distinct tiles.
  const marks = new Set(b.spawns.map((m) => `${m.x},${m.y}`));
  expect(marks.size, `${where}: two marks on a tile`).toBe(b.spawns.length);
}

/** endTurn's events up to (not including) the round end. */
function untilRoundEnd(events: GameEvent[]): GameEvent[] {
  const cut = events.findIndex((e) => e.type === 'step' && e.step === 'roundEnd');
  return cut < 0 ? events : events.slice(0, cut);
}

/** The forecast must equal the real turn through the surface step, save what Fog hides. */
function checkForecast(state: GameState, real: GameEvent[], where: string): void {
  const b = state.battle!;
  const f = rules.forecastTurn(state);
  const shown = untilRoundEnd(real);
  const hidden = b.spawns.filter((m) => m.hidden);
  if (hidden.length === 0) {
    expect(J(f.events), `${where}: forecast`).toBe(J(shown));
    return;
  }
  // With Fog: everything before the surface step is the same; in the surface step the forecast is
  // the real turn minus what happens on the hidden marks' tiles.
  const surfAt = (evs: GameEvent[]) =>
    evs.findIndex((e) => e.type === 'step' && e.step === 'surface');
  const fi = surfAt(f.events);
  const ri = surfAt(shown);
  expect(fi, `${where}: forecast surface step`).toBe(ri);
  if (ri < 0) {
    // The battle ended before surfacing: identical.
    expect(J(f.events), `${where}: forecast (ended early)`).toBe(J(shown));
    return;
  }
  expect(J(f.events.slice(0, fi)), `${where}: forecast before surface`).toBe(J(shown.slice(0, ri)));
}

/** The marks on the board at endTurn are exactly what surfaces or is blocked, in order. */
function checkSurface(before: BattleState, real: GameEvent[], where: string): void {
  const i = real.findIndex((e) => e.type === 'step' && e.step === 'surface');
  if (i < 0) return;
  const j = real.findIndex((e, k) => k > i && e.type === 'step');
  const seg = real.slice(i + 1, j < 0 ? real.length : j);
  const got = seg
    .filter((e) => e.type === 'surface' || e.type === 'spawnBlocked')
    .map((e) =>
      e.type === 'surface'
        ? `${e.at.x},${e.at.y}:${e.def}`
        : `${(e as { at: { x: number; y: number } }).at.x},${(e as { at: { x: number; y: number } }).at.y}:blocked`,
    );
  const ended = seg.some((e) => e.type === 'battleLost' || e.type === 'battleWon');
  const want = before.spawns.map((m) => `${m.x},${m.y}`);
  if (!ended) expect(got.length, `${where}: every mark resolves`).toBe(want.length);
  got.forEach((g, k) => {
    const [at, what] = g.split(':');
    expect(at, `${where}: mark ${k}`).toBe(want[k]);
    if (what !== 'blocked') expect(what, `${where}: mark ${k} kind`).toBe(before.spawns[k]!.def);
  });
}

/** A handful of actions that are not in the legal list must all be refused. */
function checkIllegal(state: GameState, legal: Action[], rng: ReturnType<typeof createRng>): void {
  const b = state.battle!;
  const set = new Set(legal.map(J));
  const r = (n: number) => nextInt(rng, 0, n - 1);
  const ids = [
    'wren',
    'osric',
    'hesper',
    ...b.units.filter((u) => u.side === 'drowned').map((u) => u.id),
  ];
  const abilities = ['bolt', 'gust', 'draft', 'rime'] as const;
  const tries: Action[] = [
    { type: 'move', unit: ids[r(ids.length)]!, x: r(b.width), y: r(b.height) },
    {
      type: 'ability',
      unit: ids[r(ids.length)]!,
      ability: abilities[r(4)]!,
      x: r(b.width),
      y: r(b.height),
    },
    { type: 'undoMove', unit: ids[r(ids.length)]! },
    { type: 'deploy', unit: 'wren', x: r(b.width), y: r(b.height) },
    { type: 'confirmDeploy' },
    { type: 'rewind' },
    { type: 'endTurn' },
    { type: 'continue' },
    { type: 'startBattle' },
    { type: 'skipUpgrade' },
    { type: 'mendGlass' },
    { type: 'chooseRegion', region: 'reedwater' },
    { type: 'move', unit: 'wren', x: -1, y: 0 },
    { type: 'ability', unit: 'wren', ability: 'bolt', x: b.width, y: 0 },
    // Not a tile at all: between two tiles, or a string from a careless caller.
    { type: 'move', unit: 'wren', x: r(b.width) + 0.5, y: r(b.height) },
    { type: 'ability', unit: 'osric', ability: 'gust', x: r(b.width), y: r(b.height) + 0.5 },
    { type: 'move', unit: 'hesper', x: String(r(b.width)) as unknown as number, y: r(b.height) },
    { type: 'nonsense' } as unknown as Action,
  ];
  for (const a of tries) {
    if (set.has(J(a))) continue;
    expect(() => rules.applyAction(state, a), `illegal ${J(a)} was accepted`).toThrow(RangeError);
  }
}

interface WalkOpts {
  upgrades: UpgradeId[];
  cap: number;
  /** Chance (1 in n) of ending the turn when it is legal. */
  endBias: number;
}

function walk(
  mapId: string,
  seed: string,
  o: WalkOpts,
): { steps: number; phase: string; turns: number } {
  let state: GameState = {
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, mapId, { seed, upgrades: o.upgrades })),
  };
  const rng = createRng(`review/${mapId}/${seed}`);
  let steps = 0;
  for (; steps < o.cap; steps++) {
    const b = state.battle!;
    if (b.phase === 'won' || b.phase === 'lost') break;
    const where = `${mapId} ${seed} step ${steps} turn ${b.turn}`;
    deepFreeze(state);
    const legal = rules.legalActions(state);
    expect(J(rules.legalActions(state)), `${where}: legalActions is stable`).toBe(J(legal));
    const end = legal.find((a) => a.type === 'endTurn');
    const action =
      end && nextInt(rng, 0, o.endBias - 1) === 0 ? end : legal[nextInt(rng, 0, legal.length - 1)]!;
    const snapshot = J(state);
    const p = rules.previewAction(state, action);
    const r = rules.applyAction(state, action);
    expect(J(state), `${where}: input mutated by ${J(action)}`).toBe(snapshot);
    if (J(p.state) !== J(r.state) || J(p.events) !== J(r.events)) {
      expect({ action, state: p.state, events: p.events }, `${where}: preview`).toEqual({
        action,
        state: r.state,
        events: r.events,
      });
    }
    // A save and load in between changes nothing.
    const loaded = JSON.parse(snapshot) as GameState;
    expect(loaded, `${where}: save round-trip`).toEqual(state);
    const r2 = rules.applyAction(loaded, action);
    if (J(r2.state) !== J(r.state) || J(r2.events) !== J(r.events)) {
      expect({ action, state: r2.state, events: r2.events }, `${where}: after a save`).toEqual({
        action,
        state: r.state,
        events: r.events,
      });
    }
    expect(JSON.parse(J(r.state)), `${where}: result round-trips`).toEqual(r.state);
    expect(J(rules.legalActions(loaded)), `${where}: legal after a save`).toBe(J(legal));
    // The events alone rebuild what the board shows (the renderer never re-derives rules).
    const shownNow = J(visible(replay(content, b, r.events)));
    if (shownNow !== J(visible(r.state.battle!))) {
      expect({ action, ...visible(replay(content, b, r.events)) }, `${where}: events`).toEqual({
        action,
        ...visible(r.state.battle!),
      });
    }
    if (action.type === 'endTurn') {
      checkForecast(state, r.events, where);
      checkSurface(b, r.events, where);
    }
    if (steps % 7 === 0) checkIllegal(state, legal, rng);
    invariants(r.state.battle!, where);
    state = r.state;
  }
  const last = state.battle!;
  if (last.phase === 'won' || last.phase === 'lost') {
    // A finished battle takes nothing more: no undo, no rewind out of a result.
    expect(rules.legalActions(state), `${mapId} ${seed}: legal after the end`).toEqual([]);
    for (const a of [
      { type: 'endTurn' },
      { type: 'rewind' },
      { type: 'confirmDeploy' },
      { type: 'undoMove', unit: 'wren' },
      { type: 'move', unit: 'wren', x: 0, y: 0 },
    ] as Action[]) {
      expect(() => rules.applyAction(state, a), `${J(a)} after the end`).toThrow(RangeError);
    }
    expect(rules.forecastTurn(state).events, 'forecast after the end').toEqual([]);
  }
  return { steps, phase: last.phase, turns: last.turn };
}

describe('review: the boss maps keep their promises under random play', () => {
  const BOSS_MAPS = ['mill-dam', 'blowhole', 'still-pool', 'the-eye'];
  // 20 seeds cover every upgrade set (i % 3) and end bias (i % 5); DEEP=1 plays 60.
  const seeds = depth(20, 60);
  for (const id of BOSS_MAPS) {
    it(`${id}: ${seeds} seeds`, () => {
      let ended = 0;
      let turns = 0;
      for (let i = 0; i < seeds; i++) {
        const res = walk(id, `r${i}`, {
          upgrades: i % 3 === 0 ? ALL : i % 3 === 1 ? [] : [ALL[i % 6]!, ALL[(i + 3) % 6]!],
          cap: 500,
          endBias: 2 + (i % 5),
        });
        if (res.phase === 'won' || res.phase === 'lost') ended++;
        turns += res.turns;
      }
      // Two seeds in three end, averaging over 3 turns a seed (40 and 200 of 60).
      expect(ended).toBeGreaterThan((seeds * 2) / 3);
      expect(turns).toBeGreaterThan((seeds * 10) / 3);
    }, 300_000);
  }

  it('every other map: 6 seeds each', () => {
    for (const id of Object.keys(content.maps)) {
      if (BOSS_MAPS.includes(id)) continue;
      for (let i = 0; i < 6; i++) {
        walk(id, `m${i}`, { upgrades: i % 2 ? ALL : [], cap: 300, endBias: 3 });
      }
    }
  }, 300_000);
});

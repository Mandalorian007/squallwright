// truth15 (ITB critic P0: "the preview lied about a freeze"): previews are the real turn.
//
// For random legal states on every real map (bosses with their dive, the Shellback's armor, every
// weather card, water and chains), and for EVERY legal hero action in them, what the player is
// shown — the action's preview, then the end-turn forecast on the preview's own state — must be
// what Confirm and End turn then do: kills, each damage number, house hits, who is frozen, whose
// attack is skipped, and where every unit ends up. Fog's hidden marks are the one thing a
// forecast may not show (R-13.3), so with any hidden mark the comparison stops at the surface
// step.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from './index';
import { createRng, nextInt } from './rng';
import { replay } from './test/applier';
import { depth } from './test/depth';
import type { Action, GameEvent, GameState, MapId, UpgradeId } from './types';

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
const J = (x: unknown): string => JSON.stringify(x);

/** The turn's outcome in the terms the board and readout show it. */
interface Outcome {
  kills: string[];
  damage: string[];
  houses: string[];
  frozen: string[];
  skipped: string[];
  attacks: string[];
  positions: string[];
  glass: number;
  phase: string;
}

/** Events up to (not including) the round end; with hidden marks, up to the surface step. */
function cut(events: readonly GameEvent[], hidden: boolean): GameEvent[] {
  const stop = events.findIndex(
    (e) => e.type === 'step' && (e.step === 'roundEnd' || (hidden && e.step === 'surface')),
  );
  return stop < 0 ? events.slice() : events.slice(0, stop);
}

function outcome(events: readonly GameEvent[], end: GameState, hidden: boolean): Outcome {
  const o: Outcome = {
    kills: [],
    damage: [],
    houses: [],
    frozen: [],
    skipped: [],
    attacks: [],
    positions: [],
    glass: end.battle?.glass ?? -1,
    phase: end.battle?.phase ?? '',
  };
  for (const e of events) {
    if (e.type === 'death') o.kills.push(`${e.unit}@${e.at.x},${e.at.y}`);
    else if (e.type === 'damage') o.damage.push(`${e.unit}:${e.amount}[${e.mods.join('+')}]`);
    else if (e.type === 'houseHit') o.houses.push(`${e.at.x},${e.at.y}`);
    else if (e.type === 'freeze') o.frozen.push(`${e.unit}:${e.cause}`);
    else if (e.type === 'attackSkipped') o.skipped.push(e.unit);
    else if (e.type === 'attack') o.attacks.push(e.unit);
  }
  // Positions of everything on the board when the forecast stops (units surfacing from hidden
  // marks excluded: the forecast can't know them).
  if (!hidden) {
    for (const u of end.battle?.units ?? []) o.positions.push(`${u.id}@${u.x},${u.y}`);
    o.positions.sort();
  }
  return o;
}

/** Check one hero action: preview + forecast against Confirm + End turn. */
function checkAction(state: GameState, a: Action, where: string): void {
  const b = state.battle!;
  const hidden = b.spawns.some((m) => m.hidden);
  const p = rules.previewAction(state, a);
  const r = rules.applyAction(state, a);
  // The preview is the action: the same state and events.
  if (J(p.state) !== J(r.state) || J(p.events) !== J(r.events)) {
    expect({ a, events: p.events }, `${where}: preview ≠ action`).toEqual({ a, events: r.events });
  }
  const after = r.state.battle!;
  if (after.phase !== 'player') return;
  const f = rules.forecastTurn(p.state);
  const e = rules.applyAction(r.state, { type: 'endTurn' });
  const shownEv = [...p.events, ...cut(f.events, hidden)];
  const realEv = [...r.events, ...cut(e.events, hidden)];
  // The real board at the point the forecast stops, rebuilt from the real turn's own events
  // (the next turn's telegraph moves the Drowned, so the end state itself is past that point).
  const realEnd: GameState = {
    version: 1,
    run: null,
    battle: replay(content, after, cut(e.events, hidden)),
  };
  const fo = outcome(shownEv, f.state, hidden);
  const ro = outcome(realEv, realEnd, hidden);
  if (J(fo) !== J(ro)) {
    expect({ a, ...fo }, `${where}: forecast after ${J(a)} ≠ the real turn`).toEqual({ a, ...ro });
  }
  if (!hidden && J(cut(f.events, false)) !== J(cut(e.events, false))) {
    expect({ a, ev: cut(f.events, false) }, `${where}: forecast events`).toEqual({
      a,
      ev: cut(e.events, false),
    });
  }
}

interface Stats {
  states: number;
  actions: number;
  bossStates: number;
  diveStates: number;
  armorHits: number;
  weather: Set<string>;
  skips: number;
  houses: number;
  heroFreezes: number;
  shocks: number;
}

function walk(mapId: string, seed: string, upgrades: UpgradeId[], st: Stats, sample: number) {
  let state: GameState = rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, mapId as MapId, { seed, upgrades })),
  });
  const rng = createRng(`truth15/${mapId}/${seed}`);
  for (let step = 0; step < 160; step++) {
    const b = state.battle!;
    if (b.phase !== 'player') break;
    const legal = rules.legalActions(state);
    const hero = legal.filter((a) => a.type === 'move' || a.type === 'ability');
    if (nextInt(rng, 0, sample - 1) === 0 && hero.length > 0) {
      st.states++;
      if (b.units.some((u) => content.units[u.def]?.boss)) st.bossStates++;
      if (b.dive?.state === 'under') st.diveStates++;
      if (b.almanac.current) st.weather.add(b.almanac.current.kind);
      const where = `${mapId} ${seed} step ${step} turn ${b.turn}`;
      for (const a of hero) {
        st.actions++;
        checkAction(state, a, where);
        if (a.type === 'ability') {
          const p = rules.previewAction(state, a);
          for (const e of p.events) {
            if (e.type === 'damage' && e.mods.includes('armor')) st.armorHits++;
            // kit17: Rime on a hero, and Wren's Bolt shocking another hero for 1.
            if (e.type === 'freeze' && content.units[unitDef(state, e.unit)]?.side === 'wright')
              st.heroFreezes++;
            if (
              e.type === 'damage' &&
              a.ability === 'bolt' &&
              e.amount > 0 &&
              content.units[unitDef(state, e.unit)]?.side === 'wright'
            )
              st.shocks++;
          }
          if (p.state.battle?.phase === 'player') {
            const f = rules.forecastTurn(p.state);
            st.skips += f.events.filter((e) => e.type === 'attackSkipped').length;
            st.houses += f.summary.housesHit;
          }
        }
      }
    }
    // Move on: mostly hero actions, ending the turn now and then.
    const end = legal.find((a) => a.type === 'endTurn')!;
    const pool = legal.filter((a) => a.type !== 'undo' && a.type !== 'rewind');
    const a = nextInt(rng, 0, 3) === 0 ? end : pool[nextInt(rng, 0, pool.length - 1)]!;
    state = rules.applyAction(state, a).state;
  }
}

const newStats = (): Stats => ({
  states: 0,
  actions: 0,
  bossStates: 0,
  diveStates: 0,
  armorHits: 0,
  weather: new Set(),
  skips: 0,
  houses: 0,
  heroFreezes: 0,
  shocks: 0,
});
const unitDef = (s: GameState, id: string) => s.battle!.units.find((u) => u.id === id)?.def ?? '';

describe('truth15: every preview is the turn that follows', () => {
  const BOSS_MAPS = ['mill-dam', 'blowhole', 'still-pool', 'the-eye'];
  it('boss maps (size 2, the dive, phases): every hero action in sampled states', () => {
    const st = newStats();
    // 6 seeds a boss map (every upgrade set twice); 10 under DEEP=1.
    for (const id of BOSS_MAPS) {
      for (let i = 0; i < depth(6, 10); i++) {
        walk(id, `b${i}`, i % 3 === 0 ? ALL : i % 3 === 1 ? [] : [ALL[i % 6]!], st, 3);
      }
    }
    expect(st.states).toBeGreaterThan(80);
    expect(st.bossStates).toBeGreaterThan(60);
    expect(st.diveStates).toBeGreaterThan(3);
    expect(st.skips).toBeGreaterThan(0);
    expect(st.houses).toBeGreaterThan(0);
    console.info(`boss truth: ${st.states} states, ${st.bossStates} boss, ${st.diveStates} dive`);
  }, 300_000);

  it('every other map (armor, weather, water and chains)', () => {
    const st = newStats();
    for (const id of Object.keys(content.maps)) {
      if (BOSS_MAPS.includes(id)) continue;
      for (let i = 0; i < 3; i++) walk(id, `m${i}`, i % 2 ? ALL : [], st, 4);
    }
    expect(st.states).toBeGreaterThan(100);
    expect(st.armorHits).toBeGreaterThan(0);
    for (const w of ['gust', 'rain', 'frost']) expect([...st.weather]).toContain(w);
    expect(st.heroFreezes, 'Rime on a hero').toBeGreaterThan(0);
    expect(st.shocks, 'a Bolt shocking another hero').toBeGreaterThan(0);
  }, 300_000);
});

describe('kit17: any Bolt that reaches the Dredger jams it (itb shots 65/72/90)', () => {
  it('the forecast skips its dig exactly when the real turn does, direct hit or chain', () => {
    let seen = 0;
    let direct = 0;
    for (let i = 0; i < 40 && seen < 6; i++) {
      let state: GameState = rules.autoDeploy({
        version: 1,
        run: null,
        battle: rules.newBattle(setupForMap(content, 'mill-dam' as MapId, { seed: `dr${i}` })),
      });
      const rng = createRng(`kit17/dredger/${i}`);
      for (let step = 0; step < 60 && state.battle?.phase === 'player'; step++) {
        const legal = rules.legalActions(state);
        for (const a of legal) {
          if (a.type !== 'ability' || a.ability !== 'bolt') continue;
          const p = rules.previewAction(state, a);
          const boss = state.battle!.units.find((u) => u.def === 'dredger');
          const hit = p.events.find((e) => e.type === 'damage' && e.unit === boss?.id);
          if (!boss?.intent || !hit || p.state.battle?.phase !== 'player') continue;
          const alive = p.state.battle.units.find((u) => u.id === boss.id);
          if (!alive || alive.submerged) continue;
          expect(alive.mired).toBe(true);
          if (a.x === boss.x && a.y === boss.y) direct++;
          const f = rules.forecastTurn(p.state);
          const real = rules.applyAction(rules.applyAction(state, a).state, { type: 'endTurn' });
          const skip = (ev: readonly GameEvent[]) =>
            ev.some((e) => e.type === 'attackSkipped' && e.unit === boss.id);
          expect(skip(f.events)).toBe(true);
          expect(skip(real.events)).toBe(true);
          const houses = (ev: readonly GameEvent[]) =>
            cut(ev, false)
              .filter((e) => e.type === 'houseHit')
              .map((e) => J(e));
          expect(houses(f.events)).toEqual(houses(real.events));
          seen++;
        }
        const pool = legal.filter((a) => a.type !== 'undo' && a.type !== 'rewind');
        state = rules.applyAction(state, pool[nextInt(rng, 0, pool.length - 1)]!).state;
      }
    }
    expect(seen).toBeGreaterThan(0);
    expect(direct, 'a direct Bolt on the Dredger').toBeGreaterThan(0);
  });
});

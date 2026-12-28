// fix26d (preview honesty: Hesper's Rime shielded a hero whose plate still showed the blow, and
// the board's friendly-fire read drifted from what Confirm and End turn then did).
//
// Every number the player reads before committing must come from the same pure resolution that
// commits. For every map, from its starting state and from states a seeded walk reaches on it,
// and for EVERY legal hero action (each move, each ability at each target):
//   - the controller's preview is the action: the events Confirm dispatches, exactly;
//   - the aim card's chips, outcome words and hero-down line, and the peek chip's friendly-fire
//     warning, read the same from the preview as from the resolved events;
//   - the Drowned it says it kills and the heroes it says it hurts are the ones the action kills
//     and hurts;
//   - on the board, each hero's pips at risk are what the End turn after the action really takes
//     from that hero (a Rime-shielded hero shows none).

import type {
  Frame,
  InstanceParams,
  Material,
  Mesh,
  Transform,
} from '@thunderclap-engine/engine/render';
import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createController } from '../game/controller/controller';
import type { Assets } from '../render/assets';
import { boardQuery } from '../render/board-query';
import { Drawer } from '../render/draw';
import { BoardSpace } from '../render/layout';
import { BoardModel } from '../render/model';
import { Overlays } from '../render/overlays';
import { createRules } from '../rules';
import { createRng, nextInt } from '../rules/rng';
import { depth } from '../rules/test/depth';
import type { Action, GameEvent, GameState, MapId } from '../rules/types';
import { heroDowns, outcomeChips, outcomeParts } from '../ui/outcome';
import { peekTargets, peekWarn } from './peek';

const content = loadContent();
const rules = createRules(content);
const J = JSON.stringify;

function fakeAssets(): Assets {
  const made = new Map<string, object>();
  const get = (key: string): object => {
    let v = made.get(key);
    if (!v) {
      v = new Proxy({ key } as Record<string | symbol, unknown>, {
        get: (t, k) => (k in t ? t[k] : get(`${key}.${String(k)}`)),
      });
      made.set(key, v);
    }
    return v;
  };
  return new Proxy({} as Assets, { get: (_t, k) => get(String(k)) });
}

/** The board's overlays over `state`, with a draw that records nothing. */
function board(state: GameState) {
  const model = new BoardModel();
  model.sync(state.battle);
  const space = new BoardSpace();
  space.resize(model.w, model.h);
  const o = new Overlays(fakeAssets(), model, space, boardQuery(model));
  o.diff.setState(state);
  const d = new Drawer();
  d.frame = {
    mesh(_m: Mesh, _mat: Material, _t: Transform, _ip?: InstanceParams) {},
  } as unknown as Frame;
  return { o, draw: () => o.draw(d, 0) };
}

const heroes = (s: GameState) => (s.battle?.units ?? []).filter((u) => u.side === 'wright');
const hpOf = (s: GameState, id: string) => s.battle?.units.find((u) => u.id === id)?.hp ?? 0;
/** Drowned killed and heroes hurt (by how much) in `events`. */
function said(s: GameState, events: readonly GameEvent[]) {
  const side = (id: string) => s.battle?.units.find((u) => u.id === id)?.side;
  const kills: string[] = [];
  const allies: string[] = [];
  for (const e of events) {
    if (e.type === 'death' && side(e.unit) === 'drowned') kills.push(e.unit);
    else if (e.type === 'damage' && e.amount > 0 && side(e.unit) === 'wright')
      allies.push(`${e.unit}-${e.amount}`);
    else if (e.type === 'wrightDown') allies.push(`${e.unit} down`);
  }
  return { kills, allies };
}

interface Tally {
  states: number;
  actions: number;
  /** Board checks where a hero's plate showed (or should have shown) a loss. */
  plates: number;
  /** Rime on a hero under a Drowned's telegraph: the shield case of the bug. */
  shields: number;
}

/** One hero action in `state`: preview against Confirm, then the board against End turn. */
function check(state: GameState, a: Action, where: string, t: Tally): void {
  const b = state.battle!;
  const ctl = createController(rules, { initial: state });
  const p = ctl.preview(a);
  const ev = ctl.dispatch(a);
  const done = ctl.state;
  t.actions++;
  const w = `${where} ${J(a)}`;
  // The preview is the action.
  if (J(p.events) !== J(ev)) expect(p.events, `${w}: preview ≠ Confirm`).toEqual(ev);
  if (J(p.state) !== J(done)) expect(p.state, `${w}: preview state`).toEqual(done);
  // The aim card reads the same from either.
  expect(J(outcomeChips(b, p.events, 9)), `${w}: chips`).toBe(J(outcomeChips(b, ev, 9)));
  expect(J(outcomeParts(b, p.events)), `${w}: words`).toBe(J(outcomeParts(b, ev)));
  expect(J(heroDowns(b.units, p.events)), `${w}: downs`).toBe(J(heroDowns(b.units, ev)));
  expect(J(said(state, p.events)), `${w}: kills / friendly fire`).toBe(J(said(state, ev)));

  // The board: the preview's plates against the real action and the End turn after it.
  if (a.type !== 'ability' || done.battle?.phase !== 'player') return;
  if (b.spawns.some((m) => m.hidden)) return; // Fog: a forecast may not show hidden marks.
  const { o, draw } = board(state);
  o.setPreview(p);
  draw();
  const end = rules.applyAction(done, { type: 'endTurn' });
  const cut = end.events.findIndex((e) => e.type === 'step' && e.step === 'roundEnd');
  const turn = cut < 0 ? end.events : end.events.slice(0, cut);
  const lostInTurn = new Map<string, number>();
  for (const e of turn) {
    if (!('unit' in e)) continue;
    const h = hpOf(done, e.unit);
    if (!heroes(done).some((u) => u.id === e.unit)) continue;
    if (e.type === 'damage' && e.amount > 0)
      lostInTurn.set(e.unit, (lostInTurn.get(e.unit) ?? 0) + e.amount);
    else if (e.type === 'eaten' || e.type === 'wrightDown') lostInTurn.set(e.unit, h);
  }
  for (const u of heroes(state)) {
    const own = said(state, p.events).allies.some(
      (x) => x.startsWith(`${u.id}-`) || x === `${u.id} down`,
    );
    if (own) continue; // its plate shows the action's own loss, checked above
    const left = hpOf(done, u.id);
    if (left <= 0) continue;
    const real = Math.min(left, lostInTurn.get(u.id) ?? 0);
    const shown = Math.min(left, o.threatDmg.get(u.id) ?? 0);
    if (real > 0 || shown > 0) t.plates++;
    if (
      a.ability === 'rime' &&
      a.x === u.x &&
      a.y === u.y &&
      b.units.some((d) => d.side === 'drowned' && d.intent)
    )
      t.shields++;
    expect(shown, `${w}: ${u.id}'s plate vs the real turn`).toBe(real);
  }
}

function walk(mapId: string, seed: string, t: Tally, sample: number): void {
  let state: GameState = rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, mapId as MapId, { seed })),
  });
  const rng = createRng(`fix26d/${mapId}/${seed}`);
  for (let step = 0; step < 40 && state.battle?.phase === 'player'; step++) {
    const legal = rules.legalActions(state);
    // The starting state always; after it, a sample of the states the walk reaches.
    if (step === 0 || nextInt(rng, 0, sample - 1) === 0) {
      t.states++;
      const where = `${mapId} ${seed} step ${step} turn ${state.battle.turn}`;
      for (const a of legal) {
        if (a.type === 'move' || a.type === 'ability') check(state, a, where, t);
      }
      // The peek chips (picked hero, nothing aimed) warn of exactly the resolved friendly fire.
      for (const u of heroes(state)) {
        for (const pk of peekTargets(state, legal, u.id, (a) => rules.previewAction(state, a))) {
          const a = legal.find(
            (x) => x.type === 'ability' && x.unit === u.id && x.x === pk.x && x.y === pk.y,
          )!;
          const ev = rules.applyAction(state, a).events;
          const hurt = new Map<string, number>();
          for (const e of ev) {
            if (e.type !== 'damage' || e.amount <= 0 || e.unit === u.id) continue;
            if (!heroes(state).some((h) => h.id === e.unit)) continue;
            hurt.set(e.unit, (hurt.get(e.unit) ?? 0) + e.amount);
          }
          expect(peekWarn(pk), `${mapId} ${seed} ${step} peek ${J(a)}`).toBe(
            peekWarn({ allies: [...hurt].map(([id, n]) => ({ id, n })) }),
          );
        }
      }
    }
    const end = legal.find((a) => a.type === 'endTurn')!;
    const pool = legal.filter((a) => a.type !== 'undo' && a.type !== 'rewind');
    const a = nextInt(rng, 0, 3) === 0 ? end : pool[nextInt(rng, 0, pool.length - 1)]!;
    state = rules.applyAction(state, a).state;
  }
}

describe('fix26d: what the preview shows is what Confirm and End turn do', () => {
  it('every map, its starting state and walked states, every hero action and target', () => {
    const t: Tally = { states: 0, actions: 0, plates: 0, shields: 0 };
    for (const id of Object.keys(content.maps)) {
      for (let i = 0; i < depth(2, 5); i++) walk(id, `h${i}`, t, 3);
    }
    console.info(
      `preview honesty: ${t.states} states, ${t.actions} actions, ${t.plates} hero plates, ${t.shields} shields`,
    );
    expect(t.states).toBeGreaterThan(100);
    expect(t.plates).toBeGreaterThan(50);
    expect(t.shields, 'Rime shielding a hero under a telegraph').toBeGreaterThan(0);
  }, 300_000);
});

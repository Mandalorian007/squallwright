// calm16 (R-10.1b): the calm opening. A battle opens with the map's Drowned as spawn marks; turn 1
// is a free set-up turn; the marks rise at its end; from turn 2 the Drowned telegraph and attack.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { chooseBotAction, suggestAction } from '../game/controller/bot';
import { easyStart } from '../rules/goals';
import { createRules, isCalmTurn } from '../rules/index';
import { createRng } from '../rules/rng';
import { defOf } from '../rules/state';
import type { GameEvent, GameState, MapId } from '../rules/types';
import { wordCount } from '../ui/hint';
import { flowHint, type Selection } from './battle-model';

const content = loadContent();
const rules = createRules(content);

const fresh = (map: string, seed = 'calm'): GameState => ({
  version: 1,
  run: null,
  battle: rules.newBattle(setupForMap(content, map as MapId, { seed })),
});
const start = (map: string, seed = 'calm'): GameState => rules.autoDeploy(fresh(map, seed));
const drowned = (s: GameState) => s.battle!.units.filter((u) => u.side === 'drowned');
const wrights = (s: GameState) => s.battle!.units.filter((u) => u.side === 'wright');
const isBoss = (u: { def: string }) => defOf(content, u as never).boss === true;
const REGULAR = ['sluice', 'sea-wall', 'needles', 'reedbeds', 'black-ice', 'millrace'];
const BOSSES = ['mill-dam', 'blowhole', 'still-pool', 'the-eye'];
const NO_SEL: Selection = { unit: null, ability: null, armed: null };

describe('the calm opening (R-10.1b)', () => {
  it('opens with no Drowned on the board: one opening mark per map Drowned, on its tile', () => {
    for (const map of REGULAR) {
      const s = start(map);
      const b = s.battle!;
      const m = content.maps[map as MapId]!;
      expect(b.phase).toBe('player');
      expect(b.turn).toBe(1);
      expect(isCalmTurn(b)).toBe(true);
      // pace17 (R-10.1c): but a map's practice Drowned, which stand still with no intent.
      const practice = m.units.filter((u) => u.practice);
      expect(
        drowned(s).filter((u) => !u.practice),
        map,
      ).toEqual([]);
      expect(drowned(s).map((u) => [u.x, u.y, u.def, u.intent])).toEqual(
        practice.map((u) => [u.x, u.y, u.def, null]),
      );
      const opening = b.spawns.filter((x) => x.opening);
      expect(opening.map((x) => [x.x, x.y, x.def])).toEqual(
        m.units.filter((u) => !u.practice).map((u) => [u.x, u.y, u.def]),
      );
      // Nothing is telegraphed and the coming turn threatens nothing.
      const f = rules.forecastTurn(s);
      expect(f.summary.housesHit).toBe(0);
      expect(f.events.some((e) => e.type === 'damage' && 'unit' in e)).toBe(false);
    }
  });

  it('a boss stands from the start, still and with no intent; its company waits as marks', () => {
    for (const map of BOSSES) {
      const s = start(map);
      const ds = drowned(s);
      expect(ds.length, map).toBeGreaterThan(0);
      expect(ds.every(isBoss), map).toBe(true);
      expect(
        ds.every((u) => u.intent === null),
        map,
      ).toBe(true);
      const m = content.maps[map as MapId]!;
      const company = m.units.filter((u) => !content.units[u.def]?.boss);
      expect(s.battle!.spawns.filter((x) => x.opening)).toHaveLength(company.length);
    }
  });

  it('the marks rise at the end of turn 1; turn 2 telegraphs as usual', () => {
    const s = start('sluice');
    const marks = s.battle!.spawns.filter((x) => x.opening).length;
    const r = rules.applyAction(s, { type: 'endTurn' });
    const steps = r.events.flatMap((e) => (e.type === 'step' ? [`${e.step}${e.turn}`] : []));
    // No Drowned step on the calm turn: nobody had an intent.
    expect(steps).not.toContain('drowned1');
    expect(steps).toContain('surface1');
    expect(r.events.filter((e) => e.type === 'surface')).toHaveLength(marks);
    const b = r.state.battle!;
    expect(b.turn).toBe(2);
    expect(isCalmTurn(b)).toBe(false);
    expect(b.calm).toBeUndefined();
    // pace17 (R-10.1c): Sluice's practice beetle stood through the calm turn too.
    expect(drowned(r.state).length).toBe(marks + drowned(s).length);
    expect(drowned(r.state).every((u) => u.intent !== null)).toBe(true);
    // And turn 2 ends with a real Drowned step.
    const t2 = rules.applyAction(r.state, { type: 'endTurn' });
    expect(t2.events).toContainEqual({ type: 'step', step: 'drowned', turn: 2 });
  });

  it('a hero standing on an opening mark blocks it (R-11 spawn-block) and takes the 1', () => {
    const s = structuredClone(start('sluice'));
    const b = s.battle!;
    const mark = b.spawns.find((x) => x.opening)!;
    const w = wrights(s)[0]!;
    w.x = mark.x;
    w.y = mark.y;
    const hp = w.hp;
    const r = rules.applyAction(s, { type: 'endTurn' });
    expect(r.events.some((e) => e.type === 'spawnBlocked')).toBe(true);
    const at = r.state.battle!.units.filter((u) => u.x === mark.x && u.y === mark.y);
    expect(at.map((u) => u.id)).toEqual([w.id]);
    expect(at[0]!.hp).toBe(hp - 1);
  });

  it('easy mode keeps every opening mark', () => {
    const s = start('sluice');
    const e = easyStart(s.battle!);
    expect(e.spawns.filter((x) => x.opening)).toEqual(s.battle!.spawns.filter((x) => x.opening));
  });

  it('undo and restart-turn keep the calm turn calm, and the run is deterministic', () => {
    const s = start('reedbeds', 'calm-undo');
    const mv = rules.legalActions(s).find((a) => a.type === 'move')!;
    const moved = rules.applyAction(s, mv).state;
    expect(moved.battle!.calm).toBe(true);
    const back = rules.undoAction(moved);
    // The action counters move on (as in the undo fuzz); everything else is the turn's start.
    const DROP = new Set(['seq', 'lastAbilitySeq', 'moveSeq']);
    const norm = (g: GameState) =>
      JSON.stringify(g.battle, (k, v) => (DROP.has(k) ? undefined : v));
    expect(norm(back)).toBe(norm(s));
    expect(back.battle!.calm).toBe(true);
    const restarted = rules.applyAction(moved, { type: 'rewind' }).state;
    expect(restarted.battle!.calm).toBe(true);
    expect(drowned(restarted)).toEqual(drowned(s));
    // Same seed, same actions: the same events, to the byte.
    const a = rules.applyAction(moved, { type: 'endTurn' });
    const b = rules.applyAction(rules.applyAction(start('reedbeds', 'calm-undo'), mv).state, {
      type: 'endTurn',
    });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    // Preview equals result on the calm turn's end.
    const f = rules.forecastTurn(moved);
    const surfaced = (ev: readonly GameEvent[]) => ev.filter((e) => e.type === 'surface');
    expect(surfaced(f.events)).toEqual(surfaced(a.events));
  });

  it('works with one, two or three heroes', () => {
    for (const n of [1, 2, 3]) {
      const s = structuredClone(start('sluice', `heroes-${n}`));
      const b = s.battle!;
      b.units = b.units.filter((u) => u.side !== 'wright' || wrights(s).indexOf(u) < n);
      b.turnStart = null;
      expect(wrights(s)).toHaveLength(n);
      const line = flowHint(s, rules.legalActions(s), NO_SEL, 'touch', (x) => x);
      expect(line).toBe(t('model.calm.rise'));
      const r = rules.applyAction(s, { type: 'endTurn' });
      expect(r.state.battle!.turn).toBe(2);
      expect(drowned(r.state).length).toBeGreaterThan(0);
    }
  });

  it("the turn's lines are short, and say Ready once every hero is set", () => {
    let s = start('sluice');
    const tap = t('model.tap');
    const lines = new Set<string>();
    for (const w of wrights(s)) {
      const sel: Selection = { unit: w.id, ability: null, armed: null };
      lines.add(flowHint(s, rules.legalActions(s), sel, 'touch', (x) => x) ?? '');
    }
    lines.add(flowHint(s, rules.legalActions(s), NO_SEL, 'touch', (x) => x) ?? '');
    for (const w of wrights(s)) {
      const mv = rules.legalActions(s).find((a) => a.type === 'move' && a.unit === w.id);
      if (mv) s = rules.applyAction(s, mv).state;
    }
    const done = flowHint(s, rules.legalActions(s), NO_SEL, 'touch', (x) => x) ?? '';
    lines.add(done);
    expect(done).toBe(t('model.calm.allSet', { tap }));
    for (const l of lines) expect(wordCount(l), l).toBeLessThanOrEqual(10);
  });

  it('the bots play the calm turn: they set up near the marks and end it', () => {
    for (const map of ['sluice', 'reedbeds', 'mill-dam']) {
      let s = start(map, 'calm-bot');
      const rng = createRng('calm-bot');
      for (let i = 0; i < 20 && s.battle!.calm; i++) {
        const a = chooseBotAction(rules, s, rng);
        expect(a, map).not.toBeNull();
        s = rules.applyAction(s, a!).state;
      }
      expect(s.battle!.calm, map).toBeUndefined();
      expect(s.battle!.turn, map).toBe(2);
      // The Hint has a sensible step too: never nothing on a turn with no Drowned.
      expect(suggestAction(start(map, 'calm-bot'), rules), map).not.toBeNull();
    }
  });
});

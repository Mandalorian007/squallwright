// hero30 (six cold panels with the Hero axis under 8; panel23f-a P2: "Wren sweeps tiles a lot
// because Bolt targets only show after moving"): every hero has a tile to plan around. Wren's
// Bolt marks the tiles it sinks a Drowned from, Hesper's Rime the tiles it freezes one off a house
// from, beside hero29's drop (Osric) and shatter. Every mark is the rules' own preview.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { hintPlan } from '../game/controller/assist';
import { steadyClock } from '../game/controller/test/steady-clock';
import { createRules, GLASS_MAX } from '../rules';
import type { GameEvent, GameState } from '../rules/types';
import { type Setup, setupKind, setupMarks, setupsFor, sinkCount } from './setups';

steadyClock();

const content = loadContent();
const rules = createRules(content);

const battle = (map: string, seed: string): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, map, { seed, glassMax: GLASS_MAX })),
  });

const houseHits = (ev: readonly GameEvent[]): number =>
  ev.filter((e) => e.type === 'houseHit').length;

interface Seen {
  state: GameState;
  unit: string;
  setups: Setup[];
}

/** Every pick of every hero over the first turns of every map, played on by the Hint. */
function sweep(): Seen[] {
  const out: Seen[] = [];
  for (const map of Object.keys(content.maps)) {
    for (let k = 0; k < 2; k++) {
      let s = battle(map, `hero30-${k}`);
      for (let turn = 0; turn < 5 && s.battle?.phase === 'player'; turn++) {
        const legal = rules.legalActions(s);
        for (const u of s.battle.units) {
          if (u.side !== 'wright') continue;
          const setups = setupsFor(rules, s, legal, u.id);
          if (setups.length > 0) out.push({ state: s, unit: u.id, setups });
        }
        for (let i = 0; i < 8; i++) {
          const a = hintPlan(rules, s)?.action;
          if (!a || a.type === 'endTurn') break;
          s = rules.applyAction(s, a).state;
        }
        const end = rules.legalActions(s).find((a) => a.type === 'endTurn');
        if (!end) break;
        s = rules.applyAction(s, end).state;
      }
    }
  }
  return out;
}

const seen = sweep();
const all = seen.flatMap((x) => x.setups.map((su) => ({ ...x, su })));

describe('hero30: every hero has a tile to plan around', () => {
  it('each kind turns up in ordinary play, each for its own hero', () => {
    const by = (kind: string) => all.filter((x) => x.su.kind === kind);
    expect(by('sink').length).toBeGreaterThan(10);
    expect(by('guard').length).toBeGreaterThan(10);
    expect(by('drop').length).toBeGreaterThan(0);
    expect(new Set(by('sink').map((x) => x.unit))).toEqual(new Set(['wren']));
    expect(new Set(by('sink').map((x) => x.su.ability))).toEqual(new Set(['bolt']));
    expect(new Set(by('guard').map((x) => x.unit))).toEqual(new Set(['hesper']));
  });

  it('a sink tile tells the truth: walk there, Bolt the target, and that many Drowned sink', () => {
    for (const { state, unit, su } of all) {
      if (su.kind !== 'sink') continue;
      const moved = rules.applyAction(state, { type: 'move', unit, x: su.x, y: su.y }).state;
      const r = rules.applyAction(moved, {
        type: 'ability',
        unit,
        ability: su.ability,
        x: su.target.x,
        y: su.target.y,
      });
      expect(su.n).toBeGreaterThan(0);
      expect(sinkCount(r.events)).toBe(su.n);
      // And it beats what Bolt does from where she stands (else the peek chips already say it).
      const here = rules
        .legalActions(state)
        .filter((a) => a.type === 'ability' && a.unit === unit && a.ability === 'bolt')
        .map((a) => rules.previewAction(state, a).events)
        .filter((ev) => !ev.some((e) => e.type === 'houseHit' || e.type === 'wrightDown'))
        .filter(
          (ev) =>
            !ev.some(
              (e) =>
                e.type === 'damage' &&
                e.amount > 0 &&
                state.battle?.units.find((u) => u.id === e.unit)?.side === 'wright',
            ),
        );
      expect(Math.max(0, ...here.map(sinkCount))).toBeLessThan(su.n!);
    }
  });

  it('a guard tile tells the truth: Rime from there freezes a Drowned and a house is spared', () => {
    for (const { state, unit, su } of all) {
      if (su.kind !== 'guard') continue;
      const moved = rules.applyAction(state, { type: 'move', unit, x: su.x, y: su.y }).state;
      const r = rules.applyAction(moved, {
        type: 'ability',
        unit,
        ability: su.ability,
        x: su.target.x,
        y: su.target.y,
      });
      expect(r.events.some((e) => e.type === 'freeze')).toBe(true);
      expect(houseHits(rules.forecastTurn(r.state).events)).toBeLessThan(
        houseHits(rules.forecastTurn(moved).events),
      );
    }
  });

  it('no marked tile costs a heart or hurts a hero, and each is a legal move', () => {
    for (const { state, unit, su } of all) {
      expect(rules.legalActions(state)).toContainEqual({ type: 'move', unit, x: su.x, y: su.y });
      const moved = rules.applyAction(state, { type: 'move', unit, x: su.x, y: su.y }).state;
      const ev = rules.previewAction(moved, {
        type: 'ability',
        unit,
        ability: su.ability,
        x: su.target.x,
        y: su.target.y,
      }).events;
      expect(ev.some((e) => e.type === 'houseHit' || e.type === 'wrightDown')).toBe(false);
      for (const e of ev) {
        if (e.type !== 'damage' || e.amount <= 0) continue;
        expect(state.battle?.units.find((u) => u.id === e.unit)?.side).not.toBe('wright');
      }
    }
  });

  it('without the forecast no guard is looked for; a hero who has moved has no set-up', () => {
    const bare = { previewAction: rules.previewAction, legalActions: rules.legalActions };
    for (const { state, unit, setups } of seen) {
      const got = setupsFor(bare, state, rules.legalActions(state), unit);
      expect(got.some((x) => x.kind === 'guard')).toBe(false);
      const su = setups[0]!;
      const moved = rules.applyAction(state, { type: 'move', unit, x: su.x, y: su.y }).state;
      expect(setupsFor(rules, moved, rules.legalActions(moved), unit)).toEqual([]);
    }
  });

  it('a calm practice turn marks no sink: its Drowned is there for one hero and their lesson', () => {
    const s = battle('sluice', 'hero29-0');
    expect(s.battle?.calm).toBe(true);
    expect(setupsFor(rules, s, rules.legalActions(s), 'wren')).toEqual([]);
    expect(setupsFor(rules, s, rules.legalActions(s), 'osric').length).toBeGreaterThan(0);
  });

  it('the help line names the best kind; the board draws two colours (gold kill, blue Rime)', () => {
    const mk = (kind: Setup['kind']): Setup => ({
      x: 0,
      y: 0,
      kind,
      ability: 'bolt',
      target: { x: 1, y: 0 },
    });
    expect(setupKind([mk('shatter'), mk('guard')])).toBe('guard');
    expect(setupKind([mk('guard'), mk('sink')])).toBe('sink');
    expect(setupKind([mk('sink'), mk('drop')])).toBe('drop');
    expect(setupKind([])).toBeNull();
    expect(
      setupMarks([mk('drop'), mk('sink'), mk('guard'), mk('shatter')]).tiles.map((x) => x.kind),
    ).toEqual(['drop', 'drop', 'shatter', 'shatter']);
  });

  it('the copy exists and names the ability', () => {
    expect(t('battle.setup.sink', { what: 'Bolt' })).toContain('Bolt');
    expect(t('battle.setup.sinkMany', { what: 'Bolt', n: 2 })).toContain('2');
    expect(t('battle.setup.guard', { what: 'Rime' })).toContain('Rime');
  });

  it('the search is cheap enough to run on every pick', () => {
    const t0 = performance.now();
    for (const { state, unit } of seen) setupsFor(rules, state, rules.legalActions(state), unit);
    expect((performance.now() - t0) / Math.max(1, seen.length)).toBeLessThan(25);
  });
});

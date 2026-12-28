// hero29 (panels 23d, 23e: nobody lined up Gust's chasm drop; Hint never set one up): the drop is
// reachable on every map that asks for it, the board marks the tiles that set it (and Rime's
// shatter) up, and the Hint takes the bonus when it costs the town nothing.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { hintPlan } from '../game/controller/assist';
import { steadyClock } from '../game/controller/test/steady-clock';
import { createRules, GLASS_MAX } from '../rules';
import type { Action, BattleState, GameState, WrightId } from '../rules/types';
import { comboOf, setupKind, setupMarks, setupsFor } from './setups';

steadyClock();

const content = loadContent();
const rules = createRules(content);

const battle = (map: string, seed: string, roster?: readonly WrightId[]): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle({
      ...setupForMap(content, map, { seed, glassMax: GLASS_MAX }),
      ...(roster ? { roster } : {}),
    }),
  });

const endTurn = (s: GameState): GameState => {
  const end = rules.legalActions(s).find((a: Action) => a.type === 'endTurn');
  return end ? rules.applyAction(s, end).state : s;
};

/** Does `a` (an ability) drop a Drowned into a chasm, hurting no house and no hero? */
function drops(s: GameState, a: Action): boolean {
  const ev = rules.previewAction(s, a).events;
  return comboOf(s.battle?.units ?? [], ev) === 'drop';
}

/** Can any one hero drop a Drowned this turn: an ability, or a move and then an ability? */
function dropNow(s: GameState): string | null {
  const legal = rules.legalActions(s);
  for (const a of legal) {
    if (a.type === 'ability' && drops(s, a)) return `${a.unit} ${a.ability} ${a.x},${a.y}`;
  }
  for (const m of legal) {
    if (m.type !== 'move') continue;
    const moved = rules.previewAction(s, m).state;
    for (const a of rules.legalActions(moved)) {
      if (a.type === 'ability' && a.unit === m.unit && drops(moved, a))
        return `${m.unit} to ${m.x},${m.y}, ${a.ability} ${a.x},${a.y}`;
    }
  }
  return null;
}

const SEEDS = Array.from({ length: 12 }, (_, i) => `hero29-${i}`);
const chasmMaps = Object.values(content.maps).filter((m) => m.bonus?.kind === 'fallKill');

describe('hero29: every chasm-bonus map has a reachable drop', () => {
  it('there are chasm-bonus maps, and The Sluice (battle 2) is one', () => {
    expect(chasmMaps.length).toBeGreaterThanOrEqual(4);
    expect(chasmMaps.map((m) => m.id)).toContain('sluice');
  });

  it.each(chasmMaps.map((m) => m.id))(
    '%s: one hero can drop a Drowned within the first two turns, after at most one step on turn 1',
    (id) => {
      let ok = 0;
      for (const seed of SEEDS) {
        const s = battle(id, seed);
        let found = dropNow(s) !== null || dropNow(endTurn(s)) !== null;
        // A sensible line of play: one hero steps on turn 1, and the drop is there on turn 2.
        for (const m of found ? [] : rules.legalActions(s)) {
          if (m.type !== 'move') continue;
          const next = endTurn(rules.applyAction(s, m).state);
          if (next.battle?.phase === 'player' && dropNow(next) !== null) {
            found = true;
            break;
          }
        }
        if (found) ok++;
      }
      // Spawns are seeded, so not every seed lines a Drowned up with a chasm by turn 2, and this
      // model plays one step only. At least half must (these seeds: blowhole, a long boss battle
      // with a spawn every turn beside its chasms, 7 of 12; every other map 12 of 12).
      expect(ok).toBeGreaterThanOrEqual(SEEDS.length / 2);
    },
    60000,
  );

  it.each(SEEDS)(
    'sluice %s: Wren and Osric (the tutorial roster) can drop the practice beetle on the calm turn',
    (seed) => {
      const s = battle('sluice', seed, ['wren', 'osric']);
      expect(s.battle?.calm).toBe(true);
      expect(dropNow(s)).toMatch(/^osric to \d,\d, gust/);
    },
  );
});

describe('hero29: set-up tiles', () => {
  const s = battle('sluice', 'hero29-0', ['wren', 'osric']);
  const legal = rules.legalActions(s);
  const setups = setupsFor(rules, s, legal, 'osric');

  it('Osric picked on the calm turn: a move tile is marked as a drop, with its throw', () => {
    expect(setups.length).toBeGreaterThan(0);
    expect(setupKind(setups)).toBe('drop');
    for (const su of setups) {
      expect(su.ability).toBe('gust');
      expect(legal).toContainEqual({ type: 'move', unit: 'osric', x: su.x, y: su.y });
      expect(su.from).toEqual({ x: 4, y: 4 });
      expect(s.battle?.tiles[su.into!.y * 8 + su.into!.x]?.kind).toBe('chasm');
    }
    const marks = setupMarks(setups);
    expect(marks.tiles).toHaveLength(setups.length);
    expect(marks.throws).toHaveLength(1);
  });

  it('every marked tile tells the truth: move there, use the ability, the Drowned falls', () => {
    for (const su of setups) {
      const moved = rules.applyAction(s, { type: 'move', unit: 'osric', x: su.x, y: su.y }).state;
      const r = rules.applyAction(moved, {
        type: 'ability',
        unit: 'osric',
        ability: su.ability,
        x: su.target.x,
        y: su.target.y,
      });
      expect(r.events.some((e) => e.type === 'fall')).toBe(true);
      expect(r.state.battle?.units.some((u) => u.id === 'practice-beetle' && u.hp > 0)).toBe(false);
    }
  });

  it('Wren has no set-up there (Bolt drops nothing, nothing is frozen); a moved Osric has none', () => {
    expect(setupsFor(rules, s, legal, 'wren')).toEqual([]);
    const su = setups[0]!;
    const moved = rules.applyAction(s, { type: 'move', unit: 'osric', x: su.x, y: su.y }).state;
    expect(setupsFor(rules, moved, rules.legalActions(moved), 'osric')).toEqual([]);
  });

  it('a frozen Drowned out of reach: the tiles a hero can shatter it from are marked', () => {
    const f = structuredClone(battle('sluice', 'hero29-0'));
    const b = f.battle as BattleState;
    const beetle = b.units.find((u) => u.side === 'drowned');
    if (!beetle) throw new Error('fixture: no beetle');
    Object.assign(beetle, { frozen: true });
    const L = rules.legalActions(f);
    const found = (['wren', 'osric', 'hesper'] as const).flatMap((id) =>
      setupsFor(rules, f, L, id),
    );
    const shatters = found.filter((x) => x.kind === 'shatter');
    expect(shatters.length).toBeGreaterThan(0);
    for (const su of shatters) {
      const unit = L.find((a) => a.type === 'move' && a.x === su.x && a.y === su.y)!;
      expect(unit).toBeTruthy();
    }
  });

  it('the copy exists and names the ability', () => {
    expect(t('battle.setup.drop', { what: 'Gust' })).toContain('Gust');
    expect(t('battle.setup.shatter', { what: 'Rime' })).toContain('Rime');
  });
});

describe('hero29: the Hint goes for the chasm drop', () => {
  it.each(SEEDS.slice(0, 6))(
    'sluice %s, calm turn: the hint for Osric is the move that sets the drop up, then Gust',
    (seed) => {
      const s = battle('sluice', seed, ['wren', 'osric']);
      const plan = hintPlan(rules, s, null, 'osric');
      expect(plan?.kind).toBe('step');
      const mv = plan?.action;
      expect(mv?.type).toBe('move');
      const fol = plan?.follow;
      expect(fol?.type).toBe('ability');
      if (mv?.type !== 'move' || fol?.type !== 'ability') return;
      const moved = rules.applyAction(s, mv).state;
      expect(drops(moved, fol)).toBe(true);
    },
  );

  it('the whole-squad hint on that turn drops it too (a kill by Bolt is not preferred)', () => {
    const s = battle('sluice', 'hero29-0', ['wren', 'osric']);
    const plan = hintPlan(rules, s);
    const mv = plan?.action;
    const fol = plan?.follow ?? null;
    let st = s;
    if (mv?.type === 'move') st = rules.applyAction(s, mv).state;
    const act = mv?.type === 'ability' ? mv : fol;
    expect(act && drops(st, act)).toBe(true);
  });

  it('never at the cost of a heart: a drop that slams a house is not the step', () => {
    for (const seed of SEEDS) {
      for (const id of chasmMaps.map((m) => m.id)) {
        let s = battle(id, seed);
        s = endTurn(s);
        if (s.battle?.phase !== 'player') continue;
        const plan = hintPlan(rules, s);
        if (plan?.kind !== 'step') continue;
        // The step never costs more hearts than ending the turn now.
        expect(plan.after).toBeLessThanOrEqual(plan.risk);
      }
    }
  });
});

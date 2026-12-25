// rime1: an aimed ability marks its whole reach (dim), and says when nothing useful is in it.
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import type { Action, GameState } from '../rules/types';
import { aimHighlight, foesOf, highlightOf, laneOf, targetsOf, touchesFoe } from './battle-model';

const content = loadContent();
const rules = createRules(content);
const sit1 = SITUATIONS.find((s) => s.id === 1)!;
const best = sit1.lines.find((l) => l.rating === 'best')!;
const rangeOf = (a: string) => {
  const d = content.abilities[a as keyof typeof content.abilities];
  return d ? { min: d.minRange, max: d.maxRange } : null;
};

/**
 * Osric at a corner, Wren two tiles east of him, every Drowned far off in the other corner, dry
 * ground all round: Gust's only target is Wren (kit11: the hurl takes the first unit, a hero is
 * only nudged), and its south line is empty.
 */
function friendsOnly(): GameState {
  const g = structuredClone({
    version: 1,
    run: null,
    battle: rules.newBattle(setupOf(sit1, best)),
  });
  const b = g.battle!;
  for (let i = 0; i < b.tiles.length; i++) b.tiles[i] = { ...b.tiles[i]!, kind: 'ground' };
  b.spawns = [];
  let n = 0;
  for (const u of b.units) {
    if (u.id === 'osric') Object.assign(u, { x: 0, y: 0, acted: false, moved: false });
    else if (u.id === 'wren') Object.assign(u, { x: 2, y: 0 });
    else if (u.side === 'wright') Object.assign(u, { x: 0, y: b.height - 1 });
    else {
      u.x = b.width - u.size - (n % 2);
      u.y = b.height - u.size - Math.floor(n / 2) * u.size;
      n++;
    }
  }
  return g as GameState;
}

describe('rime1: the dim lane and "nothing useful in reach"', () => {
  it('laneOf marks every in-reach tile in the 4 lines, empty ones too, less the targets', () => {
    const g = friendsOnly();
    const b = g.battle!;
    expect(b.units.some((u) => u.id === 'osric')).toBe(true);
    const L = rules.legalActions(g);
    const r = rangeOf('gust')!;
    const targets = targetsOf(L, 'osric', 'gust');
    expect(targets).toEqual([{ x: 2, y: 0 }]);
    const lane = laneOf(g, 'osric', r, targets);
    // South: nothing there, but every tile in reach is marked.
    for (let k = Math.max(1, r.min); k <= r.max; k++) expect(lane).toContainEqual({ x: 0, y: k });
    expect(lane).not.toContainEqual({ x: 2, y: 0 });
    // Never off the board (Osric is in the corner: no north or west line).
    for (const p of lane) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
    }
    const h = highlightOf(L, { unit: 'osric', ability: 'gust', armed: null }, g, rangeOf);
    expect(h).toMatchObject({ unit: 'osric', reach: [], targets });
    expect((h as { lane: unknown[] }).lane.length).toBe(lane.length);
    // Without state, no lane (old callers unchanged).
    expect(aimHighlight(L, 'osric', 'gust').lane).toEqual([]);
  });

  it('foesOf leaves out an ability whose only target is a friend', () => {
    const g = friendsOnly();
    const L = rules.legalActions(g);
    const preview = (a: Action) => rules.previewAction(g, a);
    expect(foesOf(g, L, 'osric', preview)).not.toContain('gust');
  });

  it('foesOf keeps an ability that hits a Drowned', () => {
    const g = structuredClone({
      version: 1,
      run: null,
      battle: rules.newBattle(setupOf(sit1, best)),
    }) as GameState;
    const L = rules.legalActions(g);
    const preview = (a: Action) => rules.previewAction(g, a);
    // Situation 1's best line kills with its first ability: that ability touches a foe.
    const first = best.actions.find((a) => a.type === 'ability') as Action | undefined;
    if (first?.type !== 'ability') throw new Error('situation 1 opens with an ability');
    expect(touchesFoe(g, preview(first).events)).toBe(true);
    expect(foesOf(g, L, first.unit, preview)).toContain(first.ability);
  });
});

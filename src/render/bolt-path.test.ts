// chain18: the Bolt preview's path (tiles it lights, units it marks, heroes it warns) is what
// Confirm does. Ground truth: the rules' own `chainReach` on the board before the bolt, and the
// hit points every unit has after `applyAction`.
import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from '../rules/index';
import { chainReach } from '../rules/lightning';
import { createRng, nextInt } from '../rules/rng';
import { BOSS_SITUATIONS } from '../rules/situations/boss-fixtures';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import { hasUpgrade } from '../rules/state';
import type { Action, GameState, MapId, UpgradeId } from '../rules/types';
import { boltPath, strikeLine } from './bolt-path';

const content = loadContent();
const rules = createRules(content);
const k = (c: { x: number; y: number }) => `${c.x},${c.y}`;

/** Check every Bolt in `state` against the real resolve; returns how many hit a hero. */
function checkBolts(state: GameState, where: string): { bolts: number; ally: number } {
  const b = state.battle!;
  let bolts = 0;
  let ally = 0;
  for (const a of rules.legalActions(state)) {
    if (a.type !== 'ability' || a.ability !== 'bolt') continue;
    bolts++;
    const p = rules.previewAction(state, a);
    const path = boltPath(p.events, b.units);
    expect(path, where).not.toBeNull();
    // The lit puddle is the rules' chain reach, tile for tile and in the same order.
    const ctx = { c: content, s: structuredClone(b), ev: [] };
    const reach = chainReach(ctx, a.x, a.y, hasUpgrade(b, 'arc')).tiles;
    expect(path!.reach.map(k), `${where} reach ${k(a)}`).toEqual(reach.map(k));
    // Every unit marked is one the chain touches, and what it loses is what Confirm takes.
    const r = rules.applyAction(state, a);
    const after = new Map(r.state.battle!.units.map((u) => [u.id, u.hp]));
    const lost = (id: string) => {
      const before = b.units.find((u) => u.id === id)!.hp;
      return before - Math.max(0, after.get(id) ?? 0);
    };
    const onReach = b.units.filter((u) =>
      reach.some((t) => {
        const n = u.size ?? 1;
        return t.x >= u.x && t.x < u.x + n && t.y >= u.y && t.y < u.y + n;
      }),
    );
    expect(path!.hits.map((h) => h.id).sort(), `${where} hits ${k(a)}`).toEqual(
      onReach.map((u) => u.id).sort(),
    );
    for (const h of path!.hits) {
      // A Drowned's death removes it (lost = all it had); otherwise the loss matches.
      if (after.has(h.id)) expect(h.amount, `${where} ${h.id} at ${k(a)}`).toBe(lost(h.id));
      else expect(h.amount, `${where} ${h.id} dies`).toBeGreaterThanOrEqual(1);
      // Friendly fire: exactly the heroes other than Wren, and each is really hurt.
      const unit = b.units.find((u) => u.id === h.id)!;
      expect(h.ally).toBe(unit.side === 'wright' && unit.id !== a.unit);
      if (h.ally) {
        ally++;
        expect(lost(h.id), `${where} ally ${h.id}`).toBeGreaterThan(0);
      }
    }
    // Every hero that loses health to the bolt is warned.
    for (const u of b.units) {
      if (u.side !== 'wright' || u.id === a.unit) continue;
      if (lost(u.id) > 0) expect(path!.hits.some((h) => h.id === u.id && h.ally)).toBe(true);
    }
    // The drawn links reach every hit unit's tile from the struck tile, inside the puddle.
    const lit = new Set(path!.reach.map(k));
    const linked = new Set([k(path!.strike)]);
    for (const l of path!.links) {
      expect(lit.has(k(l.from)) && lit.has(k(l.to))).toBe(true);
      expect(linked.has(k(l.from)), `${where} link order`).toBe(true);
      linked.add(k(l.to));
    }
    for (const h of path!.hits) expect(linked.has(k(h.at)), `${where} ${h.id} linked`).toBe(true);
    // The strike line runs from Wren to the struck tile.
    const w = b.units.find((u) => u.id === a.unit)!;
    expect(path!.line[0]).toEqual({ x: w.x, y: w.y });
    expect(path!.line[path!.line.length - 1]).toEqual({ x: a.x, y: a.y });
  }
  return { bolts, ally };
}

describe('boltPath (chain18)', () => {
  it('reads nothing from a preview without a Bolt', () => {
    expect(boltPath([], [])).toBeNull();
  });

  it('strikeLine walks the row or column, ends included', () => {
    expect(strikeLine({ x: 1, y: 2 }, { x: 4, y: 2 }).map(k)).toEqual(['1,2', '2,2', '3,2', '4,2']);
    expect(strikeLine({ x: 3, y: 3 }, { x: 3, y: 1 }).map(k)).toEqual(['3,3', '3,2', '3,1']);
  });

  it('"Get her out of the chain": the river bolt warns Hesper and marks all three beetles', () => {
    const sit = SITUATIONS.find((s) => s.id === 2)!;
    const line = sit.lines.find((l) => l.rating === 'bad')!;
    const state: GameState = { version: 1, run: null, battle: rules.newBattle(setupOf(sit, line)) };
    const bolt = { type: 'ability', unit: 'wren', ability: 'bolt', x: 2, y: 1 } as Action;
    const p = rules.previewAction(state, bolt);
    const path = boltPath(p.events, state.battle!.units)!;
    expect(path.hits.filter((h) => h.ally).map((h) => [h.id, h.amount])).toEqual([['hesper', 1]]);
    expect(
      path.hits
        .filter((h) => h.side === 'drowned')
        .map((h) => h.id)
        .sort(),
    ).toEqual(['B1', 'B2', 'B3']);
    // Wren at (0,1) to the struck tile (2,1).
    expect(path.line.map(k)).toEqual(['0,1', '1,1', '2,1']);
    // The link to Hesper's tile (3,3) is drawn: her warning has a path leading to it.
    expect(path.links.some((l) => k(l.to) === '3,3')).toBe(true);
    checkBolts(state, 'sit2');
  });

  it('the Dredger fight: every bolt agrees with resolve', () => {
    for (const sit of BOSS_SITUATIONS) {
      const line = sit.lines[0]!;
      const state: GameState = {
        version: 1,
        run: null,
        battle: rules.newBattle(setupOf(sit, line)),
      };
      checkBolts(state, sit.name);
    }
  });

  it('on real wet maps (Arc too), the preview path equals the result', () => {
    const maps = ['sluice', 'mill-dam', 'millrace', 'the-cut', 'still-pool'];
    const ups: UpgradeId[][] = [[], ['arc'], ['arc', 'grounded']];
    let bolts = 0;
    let ally = 0;
    for (const map of maps) {
      for (let i = 0; i < ups.length; i++) {
        let state: GameState = rules.autoDeploy({
          version: 1,
          run: null,
          battle: rules.newBattle(
            setupForMap(content, map as MapId, { seed: `chain18-${i}`, upgrades: ups[i]! }),
          ),
        });
        const rng = createRng(`chain18/${map}/${i}`);
        for (let step = 0; step < 40; step++) {
          const b = state.battle!;
          if (b.phase !== 'player') break;
          const legal = rules.legalActions(state);
          if (step % 3 === 0) {
            const r = checkBolts(state, `${map} ${i} step ${step}`);
            bolts += r.bolts;
            ally += r.ally;
          }
          // Walk on: heroes into the water now and then (so friendly fire comes up), else random.
          const moves = legal.filter((a) => a.type === 'move' || a.type === 'endTurn');
          const wet = moves.filter((a) => {
            if (a.type !== 'move') return false;
            const t = b.tiles[a.y * b.width + a.x]!;
            return t.kind === 'water' || (t.kind === 'ground' && t.wet > 0);
          });
          const pool = wet.length > 0 && nextInt(rng, 0, 1) === 0 ? wet : moves;
          const a = pool[nextInt(rng, 0, pool.length - 1)];
          if (!a) break;
          state = rules.applyAction(state, a).state;
        }
      }
    }
    expect(bolts).toBeGreaterThan(200);
    // Friendly fire really came up, so the warnings were checked.
    expect(ally).toBeGreaterThan(5);
  });
});

// bosses14: the boss dive (docs/design/bosses14.md), one rule for the Dredger, the Anchor and
// the Choir, tested against the real content and boss maps.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { damage } from './damage';
import { placeSpawnMarks, telegraphUnit } from './drowned';
import { createRules } from './index';
import { type Ctx, canFreeze, cloneBattle as cloneCore, defOf } from './state';
import type { BattleState, GameState, MapId, Unit } from './types';

const content = loadContent();
const rules = createRules(content);

const start = (map: string, seed = 's1'): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, map as MapId, { seed })),
  });

const bosses = (b: BattleState): Unit[] =>
  b.units.filter((u) => u.side === 'drowned' && defOf(content, u).boss);
const strength = (b: BattleState): number => bosses(b).reduce((n, u) => n + u.hp, 0);
const ctxOf = (s: BattleState): Ctx => ({ c: content, s, ev: [] });

/** Big hits on the first boss left until the dive. */
function sinkToHalf(ctx: Ctx): void {
  for (let i = 0; i < 5 && ctx.s.dive!.state === 'ready'; i++) {
    damage(ctx, bosses(ctx.s)[0]!, 99, 'ability');
  }
}

const CASES = [
  { map: 'mill-dam', boss: 'dredger', calls: 2 },
  { map: 'blowhole', boss: 'anchor', calls: 2 },
  { map: 'still-pool', boss: 'singer', calls: 1 },
] as const;

describe('the boss dive', () => {
  for (const { map, boss, calls } of CASES) {
    describe(`${boss} on ${map}`, () => {
      it('arms at half the bosses’ starting strength', () => {
        const b = start(map).battle!;
        const full = bosses(b).reduce((n, u) => n + content.units[u.def]!.hp, 0);
        expect(b.dive).toEqual({ at: Math.floor(full / 2), calls, def: 'beetle', state: 'ready' });
      });

      it('a hit past half stops there, every boss dives and the called Drowned surface', () => {
        const b = cloneCore(start(map).battle!);
        const ctx = ctxOf(b);
        // The Choir's strength is three singers: one may sink before the summed HP reaches half.
        sinkToHalf(ctx);
        expect(strength(b)).toBe(b.dive!.at);
        expect(b.dive!.state).toBe('under');
        for (const u of bosses(b)) {
          expect(u.submerged).toBe(true);
          expect(u.intent).toBeNull();
        }
        const called = b.units.filter((u) => u.called);
        expect(called.map((u) => u.def)).toEqual(Array(calls).fill('beetle'));
        const types = ctx.ev.map((e) => e.type);
        expect(types).toContain('bossDive');
        expect(types.filter((t) => t === 'surface')).toHaveLength(calls);
        expect(types.indexOf('bossDive')).toBeLessThan(types.indexOf('surface'));
        // Called Drowned come up away from the houses: never next to one.
        for (const u of called) {
          const nearHouse = b.tiles.some(
            (t, k) =>
              t.kind === 'house' &&
              Math.abs((k % b.width) - u.x) + Math.abs(Math.floor(k / b.width) - u.y) <= 1,
          );
          expect(nearHouse, `${u.id} next to a house`).toBe(false);
        }
      });

      it('while under: no damage, no freeze, no intent, no scheduled wave', () => {
        const b = cloneCore(start(map).battle!);
        const ctx = ctxOf(b);
        sinkToHalf(ctx);
        const hp = bosses(b).map((u) => u.hp);
        ctx.ev = [];
        for (const u of bosses(b)) damage(ctx, u, 5, 'ability');
        expect(bosses(b).map((u) => u.hp)).toEqual(hp);
        const ev = ctx.ev.find((e) => e.type === 'damage');
        expect(ev && ev.type === 'damage' && ev.mods).toContain('submerged');
        for (const u of bosses(b)) {
          expect(canFreeze(content, u)).toBe(false);
          telegraphUnit(ctx, u);
          expect(u.intent).toBeNull();
        }
        const marks = b.spawns.length;
        placeSpawnMarks(ctx);
        expect(b.spawns.length).toBe(marks);
      });

      it('rises when the last called Drowned sinks, and never dives twice', () => {
        const b = cloneCore(start(map).battle!);
        const ctx = ctxOf(b);
        sinkToHalf(ctx);
        const called = b.units.filter((u) => u.called);
        for (const [i, u] of called.entries()) {
          ctx.ev = [];
          damage(ctx, u, 99, 'ability');
          const rose = ctx.ev.some((e) => e.type === 'bossRise');
          expect(rose).toBe(i === called.length - 1);
        }
        expect(b.dive!.state).toBe('done');
        for (const u of bosses(b)) expect(u.submerged).toBeUndefined();
        ctx.ev = [];
        const s0 = strength(b);
        damage(ctx, bosses(b)[0]!, 1, 'ability');
        expect(strength(b)).toBe(s0 - 1);
        expect(ctx.ev.some((e) => e.type === 'bossDive')).toBe(false);
      });
    });
  }

  it('the Eye keeps its own phase: no dive on the Maelstrom or the Engine', () => {
    expect(start('the-eye').battle!.dive).toBeUndefined();
    expect(content.units.maelstrom!.dive).toBeUndefined();
    expect(content.units.engine!.dive).toBeUndefined();
  });

  it('a preview of the crossing hit equals its result (ITB: the board shows the dive)', () => {
    for (const { map } of CASES) {
      let g = start(map, 'p2');
      // Play the first legal attack-like action on a boss tile until the dive, previewing each.
      for (let i = 0; i < 200 && g.battle!.dive!.state === 'ready'; i++) {
        const acts = rules.legalActions(g);
        if (acts.length === 0) break;
        const a = acts[(i * 7) % acts.length]!;
        const p = rules.previewAction(g, a);
        const r = rules.applyAction(g, a);
        expect(p.state).toEqual(r.state);
        expect(p.events).toEqual(r.events);
        g = r.state;
        if (g.battle!.phase === 'won' || g.battle!.phase === 'lost') break;
      }
    }
  });

  it('a clone keeps the dive, Easy and the star turn (bosses14 cloneCore fix)', () => {
    const b = start('mill-dam').battle!;
    const c = cloneCore({ ...b, easy: true, starTurn: 3 } as BattleState);
    expect(c.dive).toEqual(b.dive);
    expect(c.dive).not.toBe(b.dive);
    expect(c.easy).toBe(true);
    expect(c.starTurn).toBe(3);
  });
});

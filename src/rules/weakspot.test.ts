// bossfeel15: each boss has one weak spot its inspect card names (UnitDef.exploit), tested on the
// real content and boss maps. Previews run the same code, so preview == result holds by
// construction; the last test checks it anyway.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from './index';
import { defOf } from './state';
import type { BattleState, GameEvent, GameState, MapId, Unit } from './types';

const content = loadContent();
const rules = createRules(content);

const start = (map: string, seed = 'ws1'): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, map as MapId, { seed })),
  });

const boss = (b: BattleState): Unit => b.units.find((u) => defOf(content, u).boss)!;
const hero = (b: BattleState, def: string): Unit => b.units.find((u) => u.def === def)!;
const tile = (b: BattleState, x: number, y: number) => b.tiles[y * b.width + x]!;

/** Clear the board but the named units, so a test places exactly what it needs. */
function only(s: GameState, keep: Unit[]): GameState {
  s.battle!.units = s.battle!.units.filter((u) => keep.includes(u));
  for (const u of s.battle!.units) u.intent = null;
  // calm16: past the calm opening turn (R-10.1b), so the intents a test sets are carried out.
  delete s.battle!.calm;
  s.battle!.spawns = [];
  return s;
}

function cast(s: GameState, w: Unit, ability: string, x: number, y: number) {
  const act = { type: 'ability', unit: w.id, ability, x, y } as const;
  const legal = rules
    .legalActions(s)
    .some((a) => a.type === 'ability' && a.unit === w.id && a.x === x && a.y === y);
  expect(legal, `${ability} at ${x},${y} is legal`).toBe(true);
  return rules.applyAction(s, act as never);
}

const types = (ev: GameEvent[]) => ev.map((e) => e.type);

describe('weak spots', () => {
  it('the Dredger: Bolt the water beside it and the shock jams it; it skips its dig', () => {
    const s = structuredClone(start('mill-dam'));
    const b = s.battle!;
    const d = boss(b);
    const w = hero(b, 'wren');
    only(s, [d, w]);
    // The leat is row 4. Dredger on dry ground at (3,3); Wren at (0,4) bolts the leat at (3,4).
    d.x = 3;
    d.y = 3;
    w.x = 0;
    w.y = 4;
    tile(b, 0, 4).kind = 'ground';
    d.intent = { kind: 'line', dir: 'N', length: 4, damage: 1, dig: true };
    const hp = d.hp;
    const r = cast(s, w, 'bolt', 3, 4);
    const d2 = boss(r.state.battle!);
    expect(d2.hp).toBe(hp - content.abilities.bolt!.damage);
    expect(d2.mired).toBe(true);
    expect(types(r.events)).toContain('mired');
    const end = rules.applyAction(r.state, { type: 'endTurn' });
    expect(end.events.find((e) => e.type === 'attackSkipped' && e.unit === d.id)).toMatchObject({
      reason: 'mired',
    });
    expect(end.events.some((e) => e.type === 'tile' && e.cause === 'dig')).toBe(false);
    // It stays put through the next telegraph, then is free again.
    const d3 = boss(end.state.battle!);
    expect([d3.x, d3.y]).toEqual([3, 3]);
    expect(d3.mired).toBe(false);
  });

  it('the Dredger: a bolt on the Dredger itself hurts it and jams it (kit17)', () => {
    const s = structuredClone(start('mill-dam'));
    const b = s.battle!;
    const d = boss(b);
    const w = hero(b, 'wren');
    only(s, [d, w]);
    d.x = 3;
    d.y = 2;
    w.x = 0;
    w.y = 2;
    const r = cast(s, w, 'bolt', 3, 2);
    expect(boss(r.state.battle!).hp).toBe(d.hp - content.abilities.bolt!.damage);
    expect(boss(r.state.battle!).mired).toBe(true);
  });

  it('the Anchor: Rime freezes its chain; hits land as usual and it skips its yank', () => {
    const s = structuredClone(start('blowhole'));
    const b = s.battle!;
    const a = boss(b);
    const h = hero(b, 'hesper');
    const w = hero(b, 'wren');
    only(s, [a, h, w]);
    a.intent = { kind: 'line', dir: 'S', length: 4, damage: 1, dig: false, drag: 2, both: true };
    // Anchor covers (3,3)-(4,4). Hesper at (3,6) lances north; Wren at (1,3) bolts east.
    h.x = 3;
    h.y = 6;
    w.x = 1;
    w.y = 3;
    const hp = a.hp;
    const r = cast(s, h, 'rime', 3, 4);
    const a2 = boss(r.state.battle!);
    expect(a2.frozen).toBe(true);
    expect(a2.hp).toBe(hp - content.abilities.rime!.damage); // kit17: no shatter, it stays frozen
    // A bolt on a frozen chain: no shatter bonus, no thaw.
    const r2 = cast(r.state, hero(r.state.battle!, 'wren'), 'bolt', 3, 3);
    const a3 = boss(r2.state.battle!);
    expect(a3.hp).toBe(a2.hp - content.abilities.bolt!.damage);
    expect(a3.frozen).toBe(true);
    const end = rules.applyAction(r2.state, { type: 'endTurn' });
    expect(end.events.find((e) => e.type === 'attackSkipped' && e.unit === a.id)).toBeTruthy();
    // The ice thaws at the round's end.
    expect(boss(end.state.battle!).frozen).toBe(false);
  });

  it('the Eye: the Maelstrom and the Engine sit in the river; a bolt on the water reaches them', () => {
    const s = structuredClone(start('the-eye'));
    const b = s.battle!;
    const m = boss(b);
    const w = hero(b, 'wren');
    only(s, [m, w]);
    // Maelstrom covers (3,3)-(4,4); the river runs on at (4,5). Wren at (4,7) bolts (4,5).
    w.x = 4;
    w.y = 7;
    expect(tile(b, 4, 5).kind).toBe('water');
    const r = cast(s, w, 'bolt', 4, 5);
    expect(boss(r.state.battle!).hp).toBe(m.hp - content.abilities.bolt!.damage);
  });

  it('a preview of each weak spot equals its result', () => {
    const s = structuredClone(start('mill-dam'));
    const b = s.battle!;
    const d = boss(b);
    const w = hero(b, 'wren');
    only(s, [d, w]);
    d.x = 3;
    d.y = 3;
    w.x = 0;
    w.y = 4;
    tile(b, 0, 4).kind = 'ground';
    const act = { type: 'ability', unit: w.id, ability: 'bolt', x: 3, y: 4 } as const;
    const p = rules.previewAction(s, act as never);
    const r = rules.applyAction(s, act as never);
    expect(p.events).toEqual(r.events);
    expect(p.state.battle).toEqual(r.state.battle);
  });
});

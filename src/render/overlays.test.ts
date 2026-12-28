import type {
  Frame,
  InstanceParams,
  Material,
  Mesh,
  Transform,
} from '@thunderclap-engine/engine/render';
import { describe, expect, it } from 'vitest';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import { rules } from '../rules/test/scenario';
import type { Action, Coord, GameState, TileKind } from '../rules/types';
import type { Assets } from './assets';
import { boardQuery } from './board-query';
import { HEX, lin } from './colors';
import { Drawer } from './draw';
import { BoardSpace, LAND_Y, topOf, WATER_Y } from './layout';
import { BoardModel, newUnitView, type UnitView } from './model';
import { Overlays, PUSH_ARROW, SPAWN_RING, THREAT_HEX } from './overlays';

/**
 * Fake assets: one distinct object per key, so a recorded mesh says which mark it is. Each
 * answers indices too (`badgeEdges[g]`), with its own key.
 */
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

interface Seen {
  mesh: string;
  x: number;
  y: number;
  z: number;
  /** The tint (linear RGBA, copied) and emissive it was drawn with. */
  c: number[];
  e: number;
  /** The material's key (`mark`, `markTop`: drawn over every model). */
  mat: string;
}

function rig(state: GameState) {
  const a = fakeAssets();
  const model = new BoardModel();
  model.sync(state.battle);
  const space = new BoardSpace();
  space.resize(model.w, model.h);
  const o = new Overlays(a, model, space, boardQuery(model));
  const seen: Seen[] = [];
  const frame = {
    mesh(m: Mesh, mat: Material, t: Transform, ip?: InstanceParams) {
      const p = t.position;
      seen.push({
        mesh: (m as unknown as { key: string }).key,
        x: p.x,
        y: p.y,
        z: p.z,
        c: ip?.tint ? Array.from(ip.tint as ArrayLike<number>) : [1, 1, 1, 1],
        e: ip?.emissive ?? 0,
        mat: (mat as unknown as { key: string }).key,
      });
    },
  } as unknown as Frame;
  const d = new Drawer();
  d.frame = frame;
  const draw = () => {
    seen.length = 0;
    o.draw(d, 0);
    return seen;
  };
  return { o, space, model, draw };
}

/** The water slab's highest bob over WATER_Y (layout's water draw). */
const BOB = 0.018;

/** Player-phase states: every situation line, step by step, then a few turns played forward. */
function states(): GameState[] {
  const out: GameState[] = [];
  let seed = 7;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (const s of SITUATIONS) {
    for (const line of s.lines) {
      let st: GameState = { version: 1, run: null, battle: rules.newBattle(setupOf(s, line)) };
      out.push(st);
      for (const a of line.actions) {
        st = rules.applyAction(st, a).state;
        out.push(st);
      }
      // Play on at random (abilities first), so ice, wet ground and weather bands turn up.
      for (let i = 0; i < 24 && st.battle; i++) {
        const legal = rules.legalActions(st);
        if (legal.length === 0) break;
        const abil = legal.filter((x) => x.type === 'ability');
        const pick: Action =
          abil.length > 0 && next() < 0.7
            ? abil[Math.floor(next() * abil.length)]!
            : legal[Math.floor(next() * legal.length)]!;
        st = rules.applyAction(st, pick).state;
        out.push(st);
      }
    }
  }
  return out;
}

describe('Overlays: every legal target shows a mark (critic5: Rime showed none on water)', () => {
  it('draws a hairline (empty) or a frame (a unit on it) over each target, on every tile kind, above the water', () => {
    const kinds = new Set<TileKind>();
    let checked = 0;
    for (const st of states()) {
      const b = st.battle;
      if (!b) continue;
      const legal = rules.legalActions(st);
      const groups = new Map<string, Coord[]>();
      for (const a of legal) {
        if (a.type !== 'ability') continue;
        const k = `${a.unit}|${a.ability}`;
        let g = groups.get(k);
        if (!g) {
          g = [];
          groups.set(k, g);
        }
        g.push({ x: a.x, y: a.y });
      }
      if (groups.size === 0) continue;
      const { o, space, model, draw } = rig(st);
      for (const [k, targets] of groups) {
        o.sel = { unit: k.split('|')[0]!, reach: [], targets };
        // board13: an empty target is a hero-coloured hairline, a unit's tile a full frame.
        const seen = draw().filter((m) => m.mesh === 'thinFrame' || m.mesh === 'frame');
        for (const t of targets) {
          const kind = model.tile(t.x, t.y)!.kind;
          kinds.add(kind);
          const at = seen.find(
            (m) => Math.abs(m.x - space.wx(t.x)) < 1e-6 && Math.abs(m.z - space.wz(t.y)) < 1e-6,
          );
          expect(at, `${k} at ${t.x},${t.y} (${kind})`).toBeDefined();
          // Above the tile's top, the land rim, and the highest the water bobs.
          expect(at!.y).toBeGreaterThan(Math.max(topOf(kind), LAND_Y, WATER_Y + BOB));
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    // The tile kinds the critic found bare are all covered.
    for (const k of ['water', 'ground', 'ice'] as TileKind[]) expect(kinds.has(k), k).toBe(true);
  });

  it('gives a tutorial cue brackets only on a live target, never on a bare spawn or tile', () => {
    const s = SITUATIONS[0]!;
    const st: GameState = {
      version: 1,
      run: null,
      battle: rules.newBattle(setupOf(s, s.lines[0]!)),
    };
    const { o, draw } = rig(st);
    const tile = { x: 0, y: 0 };
    o.cueTiles = [tile];
    // Nothing selected: the cue shows as a hairline, not gold brackets.
    let seen = draw();
    expect(seen.some((m) => m.mesh === 'brackets')).toBe(false);
    expect(seen.some((m) => m.mesh === 'thinFrame')).toBe(true);
    // A wright selected whose move and targets miss the cue: it hides.
    o.sel = { unit: 'x', reach: [{ x: 5, y: 5 }], targets: [] };
    seen = draw();
    expect(seen.some((m) => m.mesh === 'thinFrame')).toBe(false);
    // Armed at the cued tile: brackets.
    o.sel = { unit: 'x', reach: [], targets: [tile] };
    seen = draw();
    expect(seen.some((m) => m.mesh === 'brackets')).toBe(true);
  });
});

/** A colour's hue: its linear RGB over its largest channel. */
const hue = (c: ArrayLike<number>): number[] => {
  const m = Math.max(c[0]!, c[1]!, c[2]!, 1e-9);
  return [c[0]! / m, c[1]! / m, c[2]! / m];
};
const sameHue = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => {
  const x = hue(a);
  const y = hue(b);
  return Math.abs(x[0]! - y[0]!) + Math.abs(x[1]! - y[1]!) + Math.abs(x[2]! - y[2]!) < 0.03;
};

/** Charge-bolt fx: the bolt's chain (zigzag), and a squall's bolt and hatch (the bolt to come). */
const BOLT_FX = new Set(['zigzag', 'bolt', 'hatch']);

/**
 * Only these glow (glow5, glyph9): signal (the Drowned's threats, harm to a wright), rime, and
 * charge on the lightning's own fx. The lamps are the houses', not marks.
 */
function mayGlow(m: Seen): boolean {
  // marks17: threat marks are the crimson THREAT_HEX family.
  if (sameHue(m.c, lin(THREAT_HEX)) || sameHue(m.c, lin(HEX.rime))) return true;
  return BOLT_FX.has(m.mesh) && sameHue(m.c, lin(HEX.charge));
}

describe('Overlays: only the lights glow (glyph9, critic8: a kill cross bloomed white)', () => {
  it('draws every preview glyph and mark matte unless it is signal, rime or the bolt chain', () => {
    let previews = 0;
    let hurt = 0;
    let wrightRings = 0;
    const kinds = new Set<string>();
    for (const st of states()) {
      if (!st.battle) continue;
      const { o, draw } = rig(st);
      for (const m of draw()) {
        if (m.e > 0)
          expect(
            mayGlow(m),
            `idle mark ${m.mesh} glows at ${m.e} in ${m.c.map((v) => v.toFixed(3))}`,
          ).toBe(true);
      }
      for (const a of rules.legalActions(st)) {
        if (a.type !== 'ability' && a.type !== 'move') continue;
        const p = rules.previewAction(st, a);
        o.setPreview(p);
        previews++;
        for (const e of p.events) kinds.add(e.type);
        hurt += o.hurt.size;
        for (const m of draw()) {
          // No world glyph any more: the loss rides on the target's plate (readable1).
          expect(m.mesh.startsWith('minus') || m.mesh.startsWith('skull')).toBe(false);
          if (m.mesh === 'ring' && m.mat === 'markTop') {
            // A target ring is matte: bone on a Drowned, signal paint on a wright, no emissive.
            expect(m.e, `target ring glows at ${m.e}`).toBe(0);
            if (sameHue(m.c, lin(THREAT_HEX))) wrightRings++;
          }
          if (m.e > 0) {
            expect(mayGlow(m), `${a.type} preview mark ${m.mesh} glows at ${m.e}`).toBe(true);
          }
        }
        o.setPreview(null);
      }
    }
    expect(previews).toBeGreaterThan(200);
    expect(hurt).toBeGreaterThan(20);
    // The walk reaches a preview that hurts a wright, so her ring is checked too.
    expect(wrightRings).toBeGreaterThan(0);
    for (const k of ['death', 'damage', 'push', 'freeze', 'chain'])
      expect(kinds.has(k), k).toBe(true);
  });

  // marks17 (two marks a tile): a Drowned's plate names its loss, so only a wright the preview
  // hurts gets a ring (a warning); `hurt` still lists every unit hurt or killed.
  it('rings each wright a preview hurts at her own feet, over every model (readable1)', () => {
    let checked = 0;
    let wrights = 0;
    let shockedSeen = 0;
    for (const st of states()) {
      if (!st.battle) continue;
      for (const a of rules.legalActions(st)) {
        if (a.type !== 'ability') continue;
        const p = rules.previewAction(st, a);
        const { o, model, draw } = rig(st);
        o.setPreview(p);
        const seen = draw();
        const rings = seen.filter((m) => m.mesh === 'ring' && m.mat === 'markTop');
        const after = new Map(p.state.battle?.units.map((u) => [u.id, u]) ?? []);
        const expected = model.units.filter((u) => {
          const v = after.get(u.id);
          return !u.gone && (!v || v.hp < u.hp || v.def !== u.def);
        });
        expect(new Set(o.hurt)).toEqual(new Set(expected.map((u) => u.id)));
        // chain18: a hero the caster's own Bolt shocks wears the amber "−1" chip on her tile
        // (or DOWN! when it downs her), never the red ring: red is the Drowned's threat.
        const bolt = o.boltPreview();
        const shocked = (id: string) => !!bolt?.hits.some((h) => h.id === id && h.ally);
        const outcomes = (o as unknown as { outcomes: { kind: string; x: number; y: number }[] })
          .outcomes;
        for (const u of expected.filter((v) => v.side === 'wright' && shocked(v.id))) {
          const ux = Math.round(u.x);
          const uy = Math.round(u.y);
          const chip = outcomes.find(
            (b) => (b.kind === 'hurt' || b.kind === 'down') && b.x === ux && b.y === uy,
          );
          // Outcome chips are capped (MAX_CHIPS); a capped list may drop it, never mislabel it.
          if (outcomes.length < 3) expect(chip, `bolt → ${u.id}`).toBeDefined();
          shockedSeen++;
        }
        const ringed = expected.filter((u) => u.side === 'wright' && !shocked(u.id));
        expect(rings).toHaveLength(ringed.length);
        // Each ring sits on its target's own tile: the unit the plate tag names.
        const space = new BoardSpace();
        space.resize(model.w, model.h);
        for (const u of ringed) {
          const x = space.wx(Math.round(u.x)) + (u.size - 1) / 2;
          const z = space.wz(Math.round(u.y)) + (u.size - 1) / 2;
          expect(
            rings.some((r) => Math.abs(r.x - x) < 1e-6 && Math.abs(r.z - z) < 1e-6),
            `${a.ability} → ${u.id}`,
          ).toBe(true);
        }
        checked += expected.length;
        wrights += ringed.length;
      }
    }
    expect(checked).toBeGreaterThan(20);
    expect(wrights + shockedSeen).toBeGreaterThan(0);
  });

  it('draws the whole Bolt on the board: gold path, calm puddle, amber "−1" on Hesper (chain18)', () => {
    // sit2 "Get her out of the chain": Wren's bolt into the river chains to Hesper at (3,3).
    const sit = SITUATIONS.find((v) => v.id === 2)!;
    const line = sit.lines.find((l) => l.rating === 'bad')!;
    const st: GameState = { version: 1, run: null, battle: rules.newBattle(setupOf(sit, line)) };
    const bolt = { type: 'ability', unit: 'wren', ability: 'bolt', x: 2, y: 1 } as Action;
    const { o, space, draw } = rig(st);
    o.setPreview(rules.previewAction(st, bolt));
    const b = o.boltPreview()!;
    expect(b.hits.find((h) => h.ally)?.id).toBe('hesper');
    const seen = draw();
    // The path: flat keyed strokes over every model, gold (Wren's colour, never red).
    const strokes = seen.filter((m) => m.mesh === 'quad' && m.mat === 'markTop');
    expect(strokes.length).toBeGreaterThan(8);
    const red = lin(THREAT_HEX, 1);
    for (const m of strokes)
      expect(Math.abs(m.c[0]! - red[0]!) + Math.abs(m.c[1]! - red[1]!)).toBeGreaterThan(0.05);
    // No red ring on Hesper: her warning is the amber chip on her own tile.
    const hx = space.wx(3);
    const hz = space.wz(3);
    const rings = seen.filter((m) => m.mesh === 'ring' && m.mat === 'markTop');
    expect(rings.some((r) => Math.abs(r.x - hx) < 1e-6 && Math.abs(r.z - hz) < 1e-6)).toBe(false);
    const chips = (
      o as unknown as { outcomes: { kind: string; x: number; y: number; text?: string }[] }
    ).outcomes;
    expect(chips.find((c) => c.kind === 'hurt')).toMatchObject({ x: 3, y: 3, text: '\u22121' });
    // Nothing of the path or puddle lies on Hesper's tile (her chip and plate mark it).
    const onHer = (m: { x: number; z: number }) =>
      Math.abs(m.x - hx) < 0.5 && Math.abs(m.z - hz) < 0.5;
    expect(strokes.filter(onHer)).toEqual([]);
    expect(o.census(0).tiles['3,3'] ?? []).not.toContain('aim');
  });

  it('puts the selection ring under the wright the card picked, and only there (readable1)', () => {
    // The launch critic saw the ring land on a different wright than the card picked: the card
    // emits its unit id, and the ring must stand on that id's own tile, on every board.
    let checked = 0;
    for (const st of states()) {
      if (!st.battle) continue;
      for (const w of st.battle.units) {
        if (w.side !== 'wright' || w.hp <= 0) continue;
        const { o, model, space, draw } = rig(st);
        o.sel = { unit: w.id, reach: [], targets: [] };
        // marks15: a spawn's violet ripple is rings too; told apart by its colour.
        const spawnRing = (c: number[]) => c.every((v, i) => Math.abs(v - SPAWN_RING[i]!) < 1e-6);
        const rings = draw().filter(
          (m) => m.mesh === 'ring' && m.mat === 'mark' && !spawnRing(m.c),
        );
        const u = model.byId.get(w.id)!;
        expect(u.x, w.id).toBe(w.x);
        // hud8: the pick is a double bone ring (plus its ripple), all on the one tile.
        expect(rings.length, w.id).toBeGreaterThanOrEqual(1);
        for (const r of rings) {
          expect(r.x).toBeCloseTo(space.wx(w.x) + (w.size - 1) / 2, 6);
          expect(r.z).toBeCloseTo(space.wz(w.y) + (w.size - 1) / 2, 6);
        }
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  // marks17: the kill reads on the Drowned's own plate (the skull); its tile gets no cross and
  // no ring (two marks a tile at most).
  it('marks a kill on the unit (its plate), not a cross or a ring on its tile', () => {
    for (const st of states()) {
      if (!st.battle) continue;
      for (const a of rules.legalActions(st)) {
        if (a.type !== 'ability') continue;
        const p = rules.previewAction(st, a);
        const deaths = new Set(
          p.events
            .filter((e) => e.type === 'death' && e.side === 'drowned')
            .map((e) => e.type === 'death' && e.unit),
        );
        if (deaths.size === 0) continue;
        const { o, draw } = rig(st);
        o.setPreview(p);
        const seen = draw();
        expect(seen.filter((m) => m.mesh === 'ring' && m.mat === 'markTop').length).toBe(0);
        for (const id of deaths) expect(o.hurt.has(id as string)).toBe(true);
        expect(seen.some((m) => m.mesh === 'cross')).toBe(false);
        return;
      }
    }
    throw new Error('no kill preview found');
  });

  it("drops a Drowned's intent the moment it dies, not after its death plays out (ux10)", () => {
    for (const st of states()) {
      const { model, draw } = rig(st);
      const u = model.units.find((v) => v.side === 'drowned' && v.intent && !v.frozen && !v.gone);
      if (!u) continue;
      const live = draw().length;
      const intent = u.intent;
      u.intent = null;
      const none = draw().length;
      if (none >= live) continue;
      u.intent = intent;
      u.hp = 0;
      expect(draw().length).toBe(none);
      u.hp = 1;
      u.pose = 'die';
      expect(draw().length).toBe(none);
      return;
    }
    throw new Error('no live intent found');
  });
});

describe('Overlays: a push shows where it lands (fall9, critic8 P2)', () => {
  it('draws a teal arrow to the landing tile and calls the death there, equal to the result', () => {
    let pushes = 0;
    let deaths = 0;
    let arrows = 0;
    for (const st of states()) {
      if (!st.battle) continue;
      const { o, draw } = rig(st);
      for (const a of rules.legalActions(st)) {
        if (a.type !== 'ability') continue;
        const p = rules.previewAction(st, a);
        if (!p.events.some((e) => e.type === 'push')) continue;
        o.setPreview(p);
        const after = rules.applyAction(st, a).state.battle;
        for (const l of o.landings) {
          pushes++;
          const u = after?.units.find((v) => v.id === l.unit);
          if (l.dies) {
            deaths++;
            expect(u?.hp ?? 0, `${l.unit} is called dead`).toBe(0);
          } else if (u && after) {
            expect([u.x, u.y], `${l.unit} lands where the preview says`).toEqual([l.bx, l.by]);
          }
          if (!l.dies) {
            expect(
              (
                o as unknown as { outcomes: { kind: string; x: number; y: number }[] }
              ).outcomes.some((b) => b.kind === 'fell' && b.x === l.bx && b.y === l.by),
            ).toBe(false);
          }
        }
        const teal = draw().filter(
          (m) =>
            m.mesh === 'arrow' &&
            Math.abs((m.c[0] ?? 0) - PUSH_ARROW[0]) + Math.abs((m.c[1] ?? 0) - PUSH_ARROW[1]) <
              1e-3,
        );
        if (o.landings.length > 0) expect(teal.length).toBeGreaterThan(0);
        arrows += teal.length;
        o.setPreview(null);
        expect(o.landings.length).toBe(0);
      }
    }
    expect(pushes).toBeGreaterThan(20);
    expect(arrows).toBeGreaterThan(0);
    // The walk reaches pushes that kill (into a chasm, the sea, a bump at 1 hp).
    expect(deaths).toBeGreaterThan(0);
  });
});

describe('Overlays: the done check (frame9, critic8 P2)', () => {
  it("rides its own wright's live position, on the near side of her feet", () => {
    const s = SITUATIONS[0]!;
    const st: GameState = {
      version: 1,
      run: null,
      battle: rules.newBattle(setupOf(s, s.lines[0]!)),
    };
    const { o, model, draw } = rig(st);
    const w = model.units.filter((u) => u.side === 'wright' && !u.gone);
    expect(w.length).toBeGreaterThan(1);
    const done = w[0]!;
    o.ready = w.slice(1).map((u) => u.id);
    // Mid-walk: a float position.
    done.x += 0.5;
    draw();
    const marks = o.badgesOut.filter((b) => b.kind === 'done');
    expect(marks).toHaveLength(1);
    const b = marks[0]!;
    expect(b.x).toBe(done.x);
    expect(b.y).toBe(done.y);
    // Toward the camera (+x +z), within her own tile.
    expect(b.ox).toBeGreaterThan(0);
    expect(b.oz).toBeGreaterThan(0);
    expect(Math.hypot(b.ox!, b.oz!)).toBeLessThan(0.5);
    // daily31 (panel23g-a: "Wren's ✓ pill touches Osric's head" on a diagonal): when she
    // steps aside for a neighbour, the check goes with her, the same way and as far.
    const still = { ox: b.ox!, oz: b.oz! };
    done.nudge = -0.19;
    draw();
    const moved = o.badgesOut.find((k) => k.kind === 'done')!;
    expect(moved.ox! - still.ox).toBeCloseTo(-0.19 * Math.SQRT1_2, 6);
    expect(moved.oz! - still.oz).toBeCloseTo(0.19 * Math.SQRT1_2, 6);
  });
});

describe('Overlays: a house threat shows one clean mark (critic P2: stray orange glyph)', () => {
  it('never draws the target glyph under a house diamond; a preview-killed hit keeps a dim one', () => {
    let diamonds = 0;
    let targets = 0;
    let badgesSeen = 0;
    const check = (o: Overlays, space: BoardSpace, model: BoardModel, seen: Seen[]) => {
      const houses = o.badgesOut.filter(
        (b) => b.kind === 'threat' && model.tile(b.x, b.y)?.kind === 'house',
      );
      diamonds += houses.length;
      for (const b of houses) expect(b.house, `house badge at ${b.x},${b.y}`).toBe(true);
      for (const m of seen) {
        // board13: no 3D ×N badges anywhere; a house hit is the DOM house badge.
        if (m.mesh.startsWith('badges.') || m.mesh.startsWith('badgeEdges.')) badgesSeen++;
        if (m.mesh !== 'target' && m.mesh !== 'targetEdge') continue;
        if (m.mesh === 'target') targets++;
        const under = houses.find(
          (b) => Math.abs(space.wx(b.x) - m.x) < 0.1 && Math.abs(space.wz(b.y) - m.z) < 0.1,
        );
        expect(under, `target under a diamond at ${m.x},${m.z}`).toBeUndefined();
      }
    };
    for (const st of states()) {
      if (!st.battle) continue;
      const { o, space, model, draw } = rig(st);
      check(o, space, model, draw());
      for (const a of rules.legalActions(st)) {
        if (a.type !== 'ability') continue;
        o.setPreview(rules.previewAction(st, a));
        check(o, space, model, draw());
        o.setPreview(null);
      }
    }
    expect(diamonds).toBeGreaterThan(20);
    expect(targets).toBeGreaterThan(0);
    expect(badgesSeen).toBe(0);
  });
});

describe('Overlays: one skull chip per fall (fall9 + hint9 merged)', () => {
  it('never shows two down/fell chips on one tile, idle or previewed', () => {
    let chips = 0;
    const check = (o: Overlays, what: string) => {
      const seen = new Set<string>();
      for (const b of o.badgesOut) {
        if (b.kind !== 'down' && b.kind !== 'fell') continue;
        chips++;
        const k = `${b.x},${b.y}`;
        expect(seen.has(k), `${what}: two skull chips at ${k}`).toBe(false);
        seen.add(k);
      }
    };
    for (const st of states()) {
      if (!st.battle) continue;
      const { o, draw } = rig(st);
      o.ready = [];
      draw();
      check(o, 'idle');
      for (const a of rules.legalActions(st)) {
        if (a.type !== 'ability' && a.type !== 'move') continue;
        o.setPreview(rules.previewAction(st, a));
        draw();
        check(o, `${a.type} preview`);
        o.setPreview(null);
      }
    }
    expect(chips).toBeGreaterThan(0);
  });
});

describe('marks17: a preview keeps to two marks a tile', () => {
  it('draws a chain as one matte line to the Drowned it reaches, with no brackets per tile', () => {
    let chains = 0;
    for (const st of states()) {
      if (!st.battle) continue;
      for (const a of rules.legalActions(st)) {
        if (a.type !== 'ability') continue;
        const p = rules.previewAction(st, a);
        const links = p.events.filter((e) => e.type === 'chain');
        if (links.length === 0) continue;
        const { o, draw } = rig(st);
        o.setPreview(p);
        const seen = draw();
        const zig = seen.filter((m) => m.mesh === 'zigzag');
        // One stroke per link on the way to a Drowned, never more links than the chain has.
        expect(zig.length).toBeLessThanOrEqual(links.length);
        for (const m of zig) expect(m.e, 'the chain line is matte').toBe(0);
        // The only brackets are the struck tile's own (no chevrons on every chained tile).
        const strikes = p.events.filter((e) => e.type === 'strike').length;
        expect(seen.filter((m) => m.mesh === 'brackets').length).toBeLessThanOrEqual(strikes);
        chains++;
      }
    }
    expect(chains).toBeGreaterThan(0);
  });

  it('names each mark family for the census probe', async () => {
    const { censusFamily } = await import('./overlays');
    expect(censusFamily('threatLine', 'quad')).toBe('threat-line');
    expect(censusFamily('sigFlat', 'hatch')).toBe('threat');
    expect(censusFamily('sigFlat', 'arrow')).toBe('threat-line');
    expect(censusFamily('reach', 'frame')).toBe('move');
    expect(censusFamily('reachKey', 'frame')).toBeNull();
    expect(censusFamily('rainWash', 'quad')).toBeNull();
    expect(censusFamily('aim_wren', 'zigzag')).toBe('aim');
    expect(censusFamily('water', 'quad')).toBe(censusFamily('ripple', 'ring'));
  });
});

describe('boss18: the Dredger dig telegraph', () => {
  const dig = (st: GameState) => {
    const r = rig(st);
    // An open lane down the board's middle, a hero standing in it.
    const count = (mat: string) =>
      r.draw().filter((m) => (m.mesh === 'arrow' || m.mesh === 'quad') && m.mat === mat).length;
    const before = { mark: count('mark'), top: count('markTop') };
    const u = newUnitView('dredger-1');
    u.def = 'dredger' as UnitView['def'];
    u.side = 'drowned';
    u.hp = 16;
    u.maxHp = 16;
    u.x = 0;
    u.y = 0;
    u.intent = { kind: 'line', dir: 'S', length: 4, damage: 1, dig: true };
    r.model.units.push(u);
    return { r, u, count, before };
  };

  it('runs on the ground under the units in its lane (depth-tested), not over them', () => {
    const st: GameState = {
      version: 1,
      run: null,
      battle: rules.newBattle(setupOf(SITUATIONS[0]!, SITUATIONS[0]!.lines[0]!)),
    };
    const { count, before } = dig(st);
    expect(count('mark')).toBeGreaterThan(before.mark);
    expect(count('markTop')).toBe(before.top);
  });

  it('is gone the moment a jam lands (mired), not left standing until the enemy phase', () => {
    const st: GameState = {
      version: 1,
      run: null,
      battle: rules.newBattle(setupOf(SITUATIONS[0]!, SITUATIONS[0]!.lines[0]!)),
    };
    const { u, count, before } = dig(st);
    u.mired = true;
    expect(count('mark')).toBe(before.mark);
  });
});

describe('boss18: the DOWN! chip never covers a house', () => {
  const st = (): GameState => ({
    version: 1,
    run: null,
    battle: rules.newBattle(setupOf(SITUATIONS[0]!, SITUATIONS[0]!.lines[0]!)),
  });
  type Chip = (x: number, y: number, t: string) => { lift: number; below?: boolean; ox: number };
  const chipAt = (o: unknown) => (o as { downChip: Chip }).downChip.bind(o);

  it('hangs under the feet on open ground, and sits on the hero when a house is under them', () => {
    const r = rig(st());
    // No houses at all, then one where the chip would hang.
    for (const t of r.model.tiles) if (t.kind === 'house') t.kind = 'ground';
    const open = chipAt(r.o)(2, 2, 'DOWN!');
    expect(open.below).toBe(true);
    const under = r.model.tile(3, 2)!;
    under.kind = 'house';
    const covered = chipAt(r.o)(2, 2, 'DOWN!');
    expect(covered.below).toBeUndefined();
    expect(covered.ox).toBe(0);
    expect(covered.lift).toBeGreaterThan(0);
  });
});

// preview13: abilities explain themselves before commit. Gust's flight path, Rime's two-segment
// lance and frozen wake, and the threats an action cancels, all equal to the action's result.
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
import type { Action, GameState } from '../rules/types';
import type { Assets } from './assets';
import { boardQuery } from './board-query';
import { Drawer } from './draw';
import { BoardSpace } from './layout';
import { BoardModel } from './model';
import { Overlays, PUSH_ARROW } from './overlays';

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
  z: number;
  c: number[];
}

function rig(state: GameState) {
  const model = new BoardModel();
  model.sync(state.battle);
  const space = new BoardSpace();
  space.resize(model.w, model.h);
  const o = new Overlays(fakeAssets(), model, space, boardQuery(model));
  o.diff.setState(state);
  const seen: Seen[] = [];
  const frame = {
    mesh(m: Mesh, _mat: Material, t: Transform, ip?: InstanceParams) {
      seen.push({
        mesh: (m as unknown as { key: string }).key,
        x: t.position.x,
        z: t.position.z,
        c: ip?.tint ? Array.from(ip.tint as ArrayLike<number>) : [1, 1, 1, 1],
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

/** Player-phase states: every situation line, then a seeded random walk (abilities first). */
function states(): GameState[] {
  const out: GameState[] = [];
  let seed = 13;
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
  return out.filter((s) => s.battle?.phase === 'player');
}

const ALL = states();
const near = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Math.abs(a[0]! - b[0]!) + Math.abs(a[1]! - b[1]!) + Math.abs(a[2]! - b[2]!) < 1e-3;
type Ab = Extract<Action, { type: 'ability' }>;
const abilities = (st: GameState, which: string): Ab[] =>
  rules.legalActions(st).filter((a): a is Ab => a.type === 'ability' && a.ability === which);

describe('preview13: Gust shows the flight before it is thrown', () => {
  it('marks a hurled Drowned with a dotted teal trail to where it stops, equal to the result', () => {
    let hurls = 0;
    for (const st of ALL) {
      const { o, space, draw } = rig(st);
      for (const a of abilities(st, 'gust')) {
        const p = rules.previewAction(st, a);
        o.setPreview(p);
        const after = rules.applyAction(st, a).state.battle!;
        const seen = draw();
        for (const l of o.landings) {
          const side = st.battle!.units.find((u) => u.id === l.unit)!.side;
          expect(l.hurl, `${l.unit} (${side})`).toBe(side !== 'wright');
          if (!l.hurl) continue;
          hurls++;
          const u = after.units.find((v) => v.id === l.unit);
          if (!l.dies && u) expect([u.x, u.y]).toEqual([l.bx, l.by]);
          // Dots run between the start and the stop (a 1-tile throw still shows one).
          const len = Math.abs(l.bx - l.ax) + Math.abs(l.by - l.ay);
          const lo = { x: Math.min(l.ax, l.bx), y: Math.min(l.ay, l.by) };
          const hi = { x: Math.max(l.ax, l.bx), y: Math.max(l.ay, l.by) };
          const dots = seen.filter(
            (m) =>
              m.mesh === 'ball' &&
              near(m.c, PUSH_ARROW) &&
              m.x >= Math.min(space.wx(lo.x), space.wx(hi.x)) - 1e-6 &&
              m.x <= Math.max(space.wx(lo.x), space.wx(hi.x)) + 1e-6 &&
              m.z >= Math.min(space.wz(lo.y), space.wz(hi.y)) - 1e-6 &&
              m.z <= Math.max(space.wz(lo.y), space.wz(hi.y)) + 1e-6,
          );
          expect(dots.length, `${l.unit} ${len} tiles`).toBeGreaterThanOrEqual(1);
        }
        o.setPreview(null);
      }
    }
    expect(hurls).toBeGreaterThan(5);
  });
});

describe('preview13: Rime lances in two parts, and the wake shows it freezes', () => {
  it('warm beads never pass the shattered Drowned; every wake flake is frozen in the result', () => {
    let lances = 0;
    let wakes = 0;
    for (const st of ALL) {
      const { o, space, draw } = rig(st);
      for (const a of abilities(st, 'rime')) {
        const p = rules.previewAction(st, a);
        o.setPreview(p);
        const caster = st.battle!.units.find((u) => u.id === a.unit)!;
        const cast = p.events.find((e) => e.type === 'cast') as
          | { target: { x: number; y: number } }
          | undefined;
        const seen = draw();
        const beads = seen.filter((m) => m.mesh === 'ball');
        // The lance's beads: opaque Hesper blue since marks17b (gold is Wren's; a Drowned's
        // translucent red signal is not one).
        const warm = beads.filter(
          (m) => m.c[3] === 1 && m.c[2]! > m.c[0]! * 1.3 && m.c[2]! > m.c[1]!,
        );
        if (cast) {
          lances++;
          const reach = Math.hypot(
            space.wx(cast.target.x) - space.wx(caster.x),
            space.wz(cast.target.y) - space.wz(caster.y),
          );
          // marks17b: beads run from where she casts up to the target, never on it, so a cast
          // next door has none (and a tile the Drowned will hit keeps its threat instead).
          const peek = o as unknown as {
            pvFrom: { x: number; y: number };
            threatened(x: number, y: number): boolean;
          };
          const from = peek.pvFrom;
          const dx = Math.sign(cast.target.x - from.x);
          const dy = Math.sign(cast.target.y - from.y);
          let open = 0;
          for (let k = 1; ; k++) {
            const x = from.x + dx * k;
            const y = from.y + dy * k;
            if ((x === cast.target.x && y === cast.target.y) || k > 8) break;
            if (!peek.threatened(x, y)) open++;
          }
          if (open > 0)
            expect(warm.length, `${a.unit} rime over ${open} open tiles`).toBeGreaterThan(0);
          for (const b of warm) {
            const r = Math.hypot(b.x - space.wx(caster.x), b.z - space.wz(caster.y));
            expect(r).toBeLessThanOrEqual(reach + 1e-6);
          }
        }
        const after = rules.applyAction(st, a).state.battle!;
        for (const id of o.pvWake) {
          wakes++;
          const u = after.units.find((v) => v.id === id)!;
          expect(u.frozen && u.hp > 0, `${id} frozen after the lance`).toBe(true);
          // Its "❄" badge hangs on it.
          expect(
            o.badgesOut.some(
              (b) => b.kind === 'threat' && b.stopped === 'frozen' && b.text !== undefined,
            ),
          ).toBe(true);
        }
        // Every Drowned the lance newly leaves frozen and alive wears the flake.
        for (const u of after.units) {
          const was = st.battle!.units.find((v) => v.id === u.id);
          if (u.side !== 'drowned' || !u.frozen || u.hp <= 0 || !was || was.frozen) continue;
          expect(o.pvWake.has(u.id), `${u.id} wears the wake flake`).toBe(true);
        }
        o.setPreview(null);
        expect(o.pvWake.size).toBe(0);
      }
    }
    expect(lances).toBeGreaterThan(5);
    expect(wakes).toBeGreaterThan(0);
  });
});

describe('preview13: a threat the action cancels is crossed out where it would land', () => {
  it('crosses out only attacks whose Drowned the result kills or freezes', () => {
    let cancelled = 0;
    for (const st of ALL) {
      const { o, draw } = rig(st);
      draw();
      const idle = o.badgesOut.filter((b) => b.kind === 'threat' && b.stopped).length;
      for (const a of rules.legalActions(st)) {
        if (a.type !== 'ability') continue;
        const p = rules.previewAction(st, a);
        if (p.events.some((e) => e.type === 'battleWon')) continue;
        o.setPreview(p);
        draw();
        const after = rules.applyAction(st, a).state.battle!;
        const dead = (o as unknown as { dead: Map<string, unknown> }).dead;
        // The preview's "gone" and "frozen" are the result's (preview == result).
        for (const id of dead.keys()) {
          const u = after.units.find((v) => v.id === id);
          expect(!u || u.hp <= 0, `${id} dies`).toBe(true);
        }
        for (const id of o.pvFrozen) {
          expect(after.units.find((v) => v.id === id)?.frozen, `${id} frozen`).toBe(true);
        }
        // marks17 (one chip a target): a house the action saves wears "Saves house" alone, in
        // place of its muted diamond; either says the attack there is off.
        const stopped = o.badgesOut.filter((b) => b.kind === 'threat' && b.stopped && !b.text);
        const saved = o.badgesOut.filter((b) => b.kind === 'save').length;
        // A Drowned with a live attack that the action stops: its attack is crossed out.
        const stops = st.battle!.units.some(
          (u) =>
            u.side === 'drowned' &&
            u.intent &&
            !u.frozen &&
            u.hp > 0 &&
            (dead.has(u.id) || o.pvFrozen.has(u.id)) &&
            !o.diff.stopped().has(u.id),
        );
        if (stops && stopped.length + saved > idle) cancelled++;
        // Nothing stopped: no more crosses than the weather's own.
        if (!stops && dead.size === 0 && o.pvFrozen.size === 0) {
          expect(stopped.length).toBeLessThanOrEqual(idle);
        }
        o.setPreview(null);
      }
    }
    expect(cancelled).toBeGreaterThan(5);
  });
});

describe('preview13: undo after an ability is exact (the dock Undo, D-032)', () => {
  it('Gust and Rime undo to the state before them', () => {
    let n = 0;
    for (const st of ALL.slice(0, 120)) {
      for (const a of rules.legalActions(st)) {
        if (a.type !== 'ability' || (a.ability !== 'gust' && a.ability !== 'rime')) continue;
        const after = rules.applyAction(st, a).state;
        if (after.battle?.phase !== 'player') continue;
        const back = rules.applyAction(after, { type: 'undo' }).state;
        const pick = (g: GameState) =>
          g.battle!.units.map((u) => [u.id, u.x, u.y, u.hp, !!u.frozen]);
        expect(pick(back)).toEqual(pick(st));
        expect(back.battle!.tiles).toEqual(st.battle!.tiles);
        n++;
      }
    }
    expect(n).toBeGreaterThan(5);
  });
});

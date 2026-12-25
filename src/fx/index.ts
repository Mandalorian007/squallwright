/**
 * src/fx: weather and impacts (C11 `FxLayer`). `createFx(ctx, render)` builds the layer the
 * battle scene drives: `sync` snaps to a state, `play` starts the effects for one group of
 * events and returns how long they need, `update` steps them, and `render` draws them right
 * after the board in the same frame.
 *
 * What draws where: engine `Weather` and `Lightning` live in the renderer's retained core and
 * draw themselves; everything else is three instance lists fx refills each frame (glow, soft,
 * sheen); the lights are the board's, copied, flashed and flickered, plus fx's own charge
 * lights (lights.ts). World space follows the render spike (space.ts).
 */
import { box } from '@thunderclap-engine/engine/geom';
import {
  createRenderCore,
  createStandardMaterial,
  DEPTH_FORMAT,
  type Frame,
  type RenderCore,
  type Renderer,
} from '@thunderclap-engine/engine/render';
import { motionScale, onReducedMotion } from '../game/a11y';
import type { CreateFx, FxLayer, RenderLayer } from '../game/view';
import { impact } from '../render/impact';
import { BLOWN_OUT, DEATH, FALL_TIP, isBossUnit, TIMING } from '../render/playback';
import type {
  AbilityId,
  BattleState,
  Coord,
  Dir,
  GameEvent,
  GameState,
  Unit,
} from '../rules/types';
import { Arcs } from './arcs';
import { Bolts } from './bolts';
import { effectScale, readView, scaled } from './budget';
import { C, type Rgb } from './color';
import {
  attackLead,
  BOLT_GROW,
  BUMP_CONTACT,
  blowContact,
  HURL_CONTACT,
  houseContact,
  isLightning,
  LANCE_LIFE,
  LOB_FLIGHT,
  RIME_LAND,
  WIND_LAND,
} from './contact';
import { Batch } from './draw';
import { groupDuration, hurlSteps, isHurl, pushStep, shoveLean, WINDUP } from './durations';
import { FLASH_GAP, Flash } from './flash';
import { Jitter } from './jitter';
import { LightMix } from './lights';
import { Marks, MK, PULL, Pulses, STILL, WEDGE } from './marks';
import { Overlays } from './overlays';
import { Particles } from './particles';
import { type BoardHeights, BoardSpace, SEA_Y, WATER_Y } from './space';
import { Storm } from './storm';

export { effectScale } from './budget';
export { fxDuration, groupDuration } from './durations';

const DX: Record<Dir, number> = { N: 0, E: 1, S: 0, W: -1 };
const DY: Record<Dir, number> = { N: -1, E: 0, S: 1, W: 0 };

/** A timed piece of an effect: `run` fires once when the layer's clock passes `at`. */
interface Cue {
  at: number;
  run: () => void;
}

/** Dev and test hooks on the layer (not part of C11). */
export interface FxDebug {
  /** Effect scale in use (budget.ts), and a way to force it (null = from the view). */
  scale: number;
  forceScale(k: number | null): void;
  /** Live counts, for the budget probe. */
  stats(): {
    marks: number;
    particles: number;
    arcs: number;
    glow: number;
    soft: number;
    sheen: number;
  };
  /** The sky-flash governor's onsets so far (a11y). */
  flashes(): number;
}

/** fx8: how long the Gust's wedge of wind stays on the board, seconds (full for ~60% of it). */
const GUST_LANE_LIFE = 0.6;
/** sync10: the Bolt's line from Wren's staff to its target stays hot this long, s. */
const BOLT_STAFF_LIFE = 0.12;

/** Frames the layer draws its warm-up instances for after it is made or `warm()` is called. */
const WARM_FRAMES = 3;

/** The renderer's retained core; made once if the board has not made it yet. */
export function retainedCore(renderer: Renderer): RenderCore {
  if (!renderer.core) renderer.core = createRenderCore(renderer, { depthFormat: DEPTH_FORMAT });
  return renderer.core;
}

export const createFx: CreateFx = (ctx, render) => createFxLayer(ctx, render);

export function createFxLayer(
  ctx: Parameters<CreateFx>[0],
  render: RenderLayer,
): FxLayer & { debug: FxDebug; warm(): void } {
  const renderer = ctx.renderer;
  // C11 types `render.core` as the stack Scene; the drawables need the renderer's RenderCore.
  const core = retainedCore(renderer);
  const space = new BoardSpace(render as unknown as BoardHeights);
  // One governor for every light transient (WCAG 2.3.1, flash.ts): the sky's wash (bolts, the
  // Engine, sheet lightning) and every local one (a Bolt's bloom, chain arcs, contact bursts).
  const sky = new Flash();
  const storm = new Storm(core, renderer, sky);
  const bolts = new Bolts(core, sky);
  // Reduced motion: the flash at half strength, sheet lightning at 0.3 (a11y R2).
  const overlays = new Overlays(space);
  const marks = new Marks();
  const pulses = new Pulses();
  /** Reduced motion (vfx7): no stars, swells, dims or racing streaks; paths and contacts stay. */
  let still = false;
  const motion = () => {
    sky.scale = motionScale(0.5);
    storm.sheetScale = motionScale(0.6);
    still = motionScale(0) === 0;
    overlays.still = still;
  };
  motion();
  const offMotion = onReducedMotion(motion);
  // Arcs ask the same governor for their strength (a chain beat inside the gap burns held).
  const arcs = new Arcs(sky);
  const mix = new LightMix();
  const particles = new Particles(1200);
  const spec = particles.spec;
  const jit = new Jitter(1234);

  const cube = renderer.createMesh({ ...box({ size: [1, 1, 1] }), label: 'fx-cube' });
  const glowMat = createStandardMaterial(renderer, {
    label: 'fx-glow',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.9,
  });
  const softMat = createStandardMaterial(renderer, {
    label: 'fx-soft',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.95,
    alphaMode: 'blend',
  });
  const sheenMat = createStandardMaterial(renderer, {
    label: 'fx-sheen',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.18,
    metallic: 0.05,
    alphaMode: 'blend',
  });
  const glow = new Batch(renderer, cube, glowMat, 1400);
  const soft = new Batch(renderer, cube, softMat, 1400);
  const sheen = new Batch(renderer, cube, sheenMat, 600);

  /**
   * Pre-warm (perf lane: 142–167 ms first-strike stalls). A pipeline is compiled at its first
   * draw, and fx's three batches are empty until the first effect, so the first bolt paid for
   * all three mid-play. For the first frames after load each batch draws one zero-size,
   * transparent instance: the pipelines compile behind the battle's load, and nothing shows.
   * The engine's own `Lightning` and `Weather` are warmed by the render core.
   */
  let warmFrames = WARM_FRAMES;
  const warmBatch = (b: Batch) => {
    const v = b.v;
    v.fill(0);
    b.box();
  };

  let forced: number | null = null;
  let scale = 1;
  const rescale = () => {
    scale = forced ?? effectScale(readView());
    storm.setScale(scale);
    overlays.scale = scale;
  };
  rescale();
  addEventListener('resize', rescale);

  let clock = 0;
  const cues: Cue[] = [];
  const at = (delay: number, run: () => void) => cues.push({ at: clock + delay, run });
  /** Units the Anchor's chain is dragging (push cause 'drag'), so their bump rattles too. */
  const dragged = new Set<string>();
  /** Where each unit is and what it is, from the last state seen. */
  let units = new Map<string, Unit>();
  /** The tile each chain last came from, by its end tile, for a Siphon's pull. */
  let chainFrom = new Map<number, Coord>();
  /** A "clearing" after Calm: the sun lifts for a moment. */
  let clearing = 0;
  /** The hero's wind-up dims the sky a breath (feel7 B1): seconds left of it, and its length. */
  let dimLeft = 0;
  let dimLen = 1;
  /** The cast whose wind-up just played: the next beat is what it does (vfx7). */
  let lastCast: { unit: string; ability: AbilityId; target: Coord; dir: Dir; from: Coord } | null =
    null;
  /** Where the last shatter burst this beat (Splinter's shards fly from there). */
  let shatterAt: { x: number; y: number; z: number } | null = null;
  const addLight = (
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    rad: number,
  ) => mix.add(x, y, z, r, g, b, rad);
  const bossL = { x: 0, y: 0, z: 0, strength: 0 };
  /** death7, per group: units a shatter killed; each unit's last shove direction. */
  const shatteredNow = new Set<string>();
  /** death7: units that fell this group; their death is the fall's far splash (`fall`). */
  const fellNow = new Set<string>();
  const pushDir = new Map<string, Dir>();
  /** This group's shoves: seconds of push slide per unit (the board's, for a fall's start). */
  const pushSteps = new Map<string, number>();
  /** fx8: seconds of push slide played so far this group, per unit (each step waits its turn). */
  const pushFx = new Map<string, number>();
  /** fx8: when each shattered unit's blow lands this group, seconds (its ice breaks then). */
  const shatterLand = new Map<string, number>();
  /** sync10: when each bump of this group meets its wall, by the tiles it joins (x + y·64). */
  const bumpFx = new Map<number, number>();
  /** fx11: this group is the effect of Gust's cast (a hurl) / Rime's (a lance). */
  let hurlNow = false;
  let lanceNow = false;
  // A squall mark's crackle is ambient: always held by the governor, never a flash of its own.
  const crackleOpts = { life: 0.14, ambient: true };
  const crackle = {
    arc(ax: number, ay: number, az: number, bx: number, by: number, bz: number, life: number) {
      crackleOpts.life = life;
      arcs.add(ax, ay, az, bx, by, bz, crackleOpts);
    },
  };

  // ── world helpers ──────────────────────────────────────────────────────────────────────────
  const wx = (x: number) => space.wx(x);
  const wz = (y: number) => space.wz(y);
  const floor = (c: Coord) => space.floorY(c.x, c.y);
  const n = (count: number, min = 1) => scaled(count, scale, min);

  // ── emitters (allocation-free: they fill the pool's spec) ──────────────────────────────────

  /**
   * `k`: the flash governor's strength for this burst (1, or `FLASH_HELD` inside the gap: a
   * third of the sparks, barely glowing, so they add no fresh flash).
   */
  function sparks(x: number, y: number, z: number, count: number, speed = 3, up = 2, k = 1): void {
    for (let i = 0; i < n(k < 1 ? count / 3 : count, 3); i++) {
      spec.reset().at(x, y, z);
      spec.vel(jit.signed(speed), jit.range(0.3, 1) * up + 0.5, jit.signed(speed));
      spec.color(C.charge);
      spec.glow = true;
      spec.e = jit.range(3, 6) * k;
      spec.life = jit.range(0.18, 0.42);
      spec.size = 0.03;
      spec.size1 = 0.01;
      spec.grav = 7;
      spec.drag = 1.5;
      spec.stretch = 0.03;
      particles.emit();
    }
  }

  function puff(
    x: number,
    y: number,
    z: number,
    count: number,
    c: Rgb,
    a: number,
    spread = 0.9,
    size = 0.16,
  ): void {
    for (let i = 0; i < n(count, 2); i++) {
      spec.reset().at(x + jit.signed(0.12), y + jit.range(0, 0.06), z + jit.signed(0.12));
      spec.vel(jit.signed(spread), jit.range(0.2, 0.7), jit.signed(spread));
      spec.color(c, a);
      spec.life = jit.range(0.45, 0.8);
      spec.size = size * jit.range(0.6, 1);
      spec.size1 = size * 1.8;
      spec.drag = 2.6;
      spec.grav = -0.15;
      particles.emit();
    }
  }

  function droplets(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    c: Rgb = C.gale,
  ): void {
    for (let i = 0; i < n(count, 3); i++) {
      spec.reset().at(x + jit.signed(0.1), y + 0.02, z + jit.signed(0.1));
      spec.vel(jit.signed(speed * 0.5), jit.range(0.6, 1) * speed, jit.signed(speed * 0.5));
      spec.color(c, 0.85);
      spec.life = 1.2;
      spec.size = jit.range(0.025, 0.045);
      spec.size1 = 0.02;
      spec.grav = 9;
      spec.stretch = 0.025;
      spec.floor = y - 0.02;
      particles.emit();
    }
  }

  function ring(x: number, y: number, z: number, radius: number, c: Rgb, a: number): void {
    const N = n(14, 6);
    for (let i = 0; i < N; i++) {
      const ang = (i / N) * Math.PI * 2;
      spec.reset().at(x + Math.cos(ang) * 0.12, y + 0.01, z + Math.sin(ang) * 0.12);
      spec.vel(Math.cos(ang) * radius * 2, 0, Math.sin(ang) * radius * 2);
      spec.color(c, a);
      spec.life = 0.55;
      spec.size = 0.06;
      spec.size1 = 0.03;
      spec.flat = 0.25;
      spec.drag = 3.2;
      particles.emit();
    }
  }

  function splash(x: number, y: number, z: number, big: boolean): void {
    droplets(x, y, z, big ? 22 : 10, big ? 3.2 : 2.2);
    ring(x, y, z, big ? 0.6 : 0.4, C.gale, 0.55);
    puff(x, y, z, big ? 4 : 2, C.gale, 0.25, 0.5, 0.2);
  }

  function shards(x: number, y: number, z: number, count: number, out: number): void {
    for (let i = 0; i < n(count, 4); i++) {
      spec.reset().at(x + jit.signed(0.2), y + jit.range(0, 0.4), z + jit.signed(0.2));
      spec.vel(jit.signed(out), jit.range(0.5, 2), jit.signed(out));
      spec.color(i % 3 === 0 ? C.rime : C.ice, 0.9);
      spec.e = i % 3 === 0 ? 0.35 : 0;
      spec.life = jit.range(0.35, 0.7);
      spec.size = jit.range(0.04, 0.08);
      spec.size1 = 0.01;
      spec.grav = 8;
      spec.drag = 1;
      particles.emit();
    }
  }

  function chips(x: number, y: number, z: number, count: number, c: Rgb, speed: number): void {
    for (let i = 0; i < n(count, 3); i++) {
      spec.reset().at(x + jit.signed(0.15), y, z + jit.signed(0.15));
      spec.vel(jit.signed(speed), jit.range(1, 2.6), jit.signed(speed));
      spec.color(c, 1);
      spec.life = jit.range(0.5, 0.9);
      spec.size = jit.range(0.04, 0.07);
      spec.size1 = 0.03;
      spec.grav = 9;
      spec.floor = y - 0.6;
      particles.emit();
    }
  }

  /** Long pale streaks blown across the board (gust). */
  function galeStreak(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    count: number,
  ): void {
    for (let i = 0; i < n(count, 2); i++) {
      spec.reset().at(x + jit.signed(0.4), y + jit.range(0.1, 0.7), z + jit.signed(0.4));
      const s = jit.range(5, 8);
      spec.vel(vx * s, jit.signed(0.15), vz * s);
      spec.color(C.gale, jit.range(0.25, 0.5));
      spec.life = jit.range(0.35, 0.6);
      spec.size = 0.018;
      spec.size1 = 0.014;
      spec.stretch = 0.12;
      particles.emit();
    }
  }

  // ── events ─────────────────────────────────────────────────────────────────────────────────

  function unitCentre(id: string, c: Coord): { x: number; z: number; big: boolean } {
    const u = units.get(id);
    const big = u?.size === 2;
    return { x: big ? wx(c.x + 0.5) : wx(c.x), z: big ? wz(c.y + 0.5) : wz(c.y), big };
  }

  function strike(c: Coord, source: string, from: Coord | null, big: boolean): void {
    const top = space.topY(c.x, c.y);
    const x = wx(c.x);
    const z = wz(c.y);
    if (source === 'bolt') {
      heroBolt(c, top, x, z, big);
      return;
    }
    const k = bolts.strike(x, top, z);
    at(0.07, () => {
      sparks(x, top + 0.05, z, 18, 2.6, 2.6, k);
      ring(x, top, z, 0.5, C.charge, 0.6 * k);
    });
    if (source === 'squall') overlays.markStruck(c.x, c.y);
    if (source === 'engine' && from) {
      // The Engine's strikes leave from its heart before they fall.
      arcs.add(wx(from.x + 0.5), floor(from) + 1, wz(from.y + 0.5), x, top + 0.1, z, {
        jump: true,
        life: 0.3,
      });
    }
  }

  /**
   * Wren's Bolt (vfx7, feel7 B1): the stroke ends on the target (bolts.ts), and the contact
   * reads: a star, a shock ring on the ground, sparks, a scorch left burnt in, a wisp of smoke.
   * The sky washes only for a big blow (a boss, a 5+ kill); otherwise the light is local.
   */
  function heroBolt(c: Coord, top: number, x: number, z: number, big: boolean): void {
    const fy = floor(c);
    // The contact burns as bright as the governor let the bolt (WCAG 2.3.1): full on a fresh
    // flash; held when it lands inside the gap after another (no star: the star is the flash).
    const k = bolts.strike(x, top, z, big);
    // sync10: the contact burns as the stroke reaches the ground (fx/contact `BOLT_GROW`).
    at(BOLT_GROW, () => {
      if (!still && k === 1) marks.add(MK.star, x, top + 0.05, z, C.wren, 0.16, { size: 0.8 });
      marks.add(MK.ring, x, fy + 0.03, z, C.wren, 0.32, { size: 0.25, size2: 1.1, alpha: k });
      marks.add(MK.scorch, x, fy, z, C.char, 1.6, { size: 0.85 });
      heroSparks(x, top + 0.05, z, 24, 3.4, C.wren, k);
    });
    at(0.16, () => smoke(x, fy + 0.3, z, 4));
  }

  /** Bigger sparks than `sparks` (a phone reads 2–3 px, not 1): gold-white, hot. `k` as `sparks`. */
  function heroSparks(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    c: Rgb,
    k = 1,
  ): void {
    for (let i = 0; i < n(k < 1 ? count / 3 : count, 4); i++) {
      spec.reset().at(x, y, z);
      spec.vel(jit.signed(speed), jit.range(0.4, 1) * speed * 0.8 + 0.5, jit.signed(speed));
      spec.color(i % 3 === 0 ? C.charge : c);
      spec.glow = true;
      spec.e = jit.range(4, 7) * k;
      spec.life = jit.range(0.22, 0.45);
      spec.size = 0.065;
      spec.size1 = 0.015;
      spec.grav = 7;
      spec.drag = 1.8;
      spec.stretch = 0.045;
      particles.emit();
    }
  }

  function smoke(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < n(count, 2); i++) {
      spec.reset().at(x + jit.signed(0.15), y, z + jit.signed(0.15));
      spec.vel(jit.signed(0.15), jit.range(0.5, 0.9), jit.signed(0.15));
      spec.color(C.slate, 0.55);
      spec.life = jit.range(0.7, 1);
      spec.size = 0.14;
      spec.size1 = 0.34;
      spec.drag = 1.2;
      particles.emit();
    }
  }

  function chain(e: Extract<GameEvent, { type: 'chain' }>): void {
    const ay = space.topY(e.from.x, e.from.y) + 0.12;
    const by = space.topY(e.to.x, e.to.y) + 0.12;
    const ax = wx(e.from.x);
    const az = wz(e.from.y);
    const bx = wx(e.to.x);
    const bz = wz(e.to.y);
    // sync10: a core arc: the link's line always draws, only its bloom is governed.
    arcs.add(ax, ay, az, bx, by, bz, { jump: e.jump, core: true });
    // The link's contact burns with its arc: full in a fresh beat, held inside the gap.
    const k = sky.claim();
    chainFrom.set(e.to.y * 64 + e.to.x, e.from);
    at(0.04, () => {
      if (!still && k === 1) marks.add(MK.star, bx, by - 0.05, bz, C.wren, 0.14, { size: 0.45 });
      heroSparks(bx, by - 0.08, bz, 10, 2.2, C.wren, k);
    });
    // The Arc upgrade: the leap over the gap leaves sparks hanging in the air where it rose.
    if (e.jump) {
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      const my = (ay + by) / 2 + 0.8;
      for (let i = 0; i < n(8, 3); i++) {
        spec.reset().at(mx + jit.signed(0.35), my + jit.signed(0.15), mz + jit.signed(0.35));
        spec.vel(jit.signed(0.3), jit.range(-0.2, 0.2), jit.signed(0.3));
        spec.color(i % 2 ? C.charge : C.wren);
        spec.glow = true;
        spec.e = 5 * k;
        spec.life = jit.range(0.5, 0.8);
        spec.size = 0.06;
        spec.size1 = 0.02;
        spec.grav = 0.6;
        spec.drag = 2;
        particles.emit();
      }
    }
  }

  function siphon(e: Extract<GameEvent, { type: 'siphonFed' }>): void {
    const x = wx(e.at.x);
    const z = wz(e.at.y);
    const y = floor(e.at) + 0.45;
    const from = chainFrom.get(e.at.y * 64 + e.at.x);
    // The arc that reached it is pulled in, and the charge around it gathers into the body.
    if (from) {
      arcs.add(wx(from.x), space.topY(from.x, from.y) + 0.12, wz(from.y), x, y, z, {
        pull: true,
        life: 0.4,
      });
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + jit.next();
      arcs.add(x + Math.cos(a) * 0.75, y - 0.3, z + Math.sin(a) * 0.75, x, y, z, {
        pull: true,
        life: 0.35,
        delay: i * 0.05,
      });
    }
    const k = sky.claim();
    for (let i = 0; i < n(14, 5); i++) {
      const a = jit.next() * Math.PI * 2;
      const r = jit.range(0.6, 0.9);
      spec.reset().at(x + Math.cos(a) * r, y + jit.signed(0.25), z + Math.sin(a) * r);
      spec.vel(-Math.cos(a) * r * 2.6, 0, -Math.sin(a) * r * 2.6);
      spec.color(C.charge);
      spec.glow = true;
      spec.e = 4 * k;
      spec.life = 0.36;
      spec.size = 0.035;
      spec.size1 = 0.01;
      spec.stretch = 0.04;
      particles.emit();
    }
  }

  function push(e: Extract<GameEvent, { type: 'push' }>, steps: number): void {
    // fx8: each step waits for the unit's earlier steps this group (the board slides them one
    // after another), and a hero's first shove slides longer (durations `pushStep`).
    const t0 = pushFx.get(e.unit);
    const dur = pushStep(e.cause, t0 === undefined, steps);
    // fall9: a hero's shove braces first (durations `shoveLean`); the slide's fx wait for it.
    const lean = shoveLean(e.cause, t0 === undefined);
    pushFx.set(e.unit, (t0 ?? 0) + dur);
    const start = (t0 ?? 0) + lean;
    if (isHurl(e.cause)) {
      // fx11 (kit11 hurl): the brace, then a fast flight with a teal wind trail.
      if (lean > 0) braceGust(e);
      if (t0 === undefined) hurlLaunch(e, start, steps, dur - lean);
      at(start, () => hurlStep(e, dur - lean));
      return;
    }
    if (lean > 0) braceGust(e);
    if (start > 0) at(start, () => pushStep0(e, dur - lean));
    else pushStep0(e, dur);
  }

  /**
   * hurl12 (critic11 P1 "the throw doesn't read"): as the brace gives, a launch puff (a burst of
   * dust and teal wind thrown back off the unit's heels, a ground ring) and a bright teal band laid
   * down the whole flight path, its spine racing ahead with the unit (`steps` tiles of `tile` s).
   */
  function hurlLaunch(
    e: Extract<GameEvent, { type: 'push' }>,
    start: number,
    steps: number,
    tile: number,
  ): void {
    const x = wx(e.from.x);
    const z = wz(e.from.y);
    const y = floor(e.from);
    const dx = DX[e.dir];
    const dz = DY[e.dir];
    at(start, () => {
      puff(x - dx * 0.2, y + 0.02, z - dz * 0.2, 10, C.bone, 0.6, 1.3, 0.18);
      ring(x, y, z, 0.6, C.osric, 0.7);
      for (let i = 0; i < n(10, 4); i++) {
        spec.reset().at(x + jit.signed(0.15), y + jit.range(0.1, 0.5), z + jit.signed(0.15));
        spec.vel(
          -dx * jit.range(1.4, 2.6) + jit.signed(0.6),
          jit.range(0.2, 0.9),
          -dz * jit.range(1.4, 2.6) + jit.signed(0.6),
        );
        spec.color(i % 3 === 0 ? C.gale : C.osric, 0.95);
        spec.life = jit.range(0.25, 0.4);
        spec.size = 0.08;
        spec.size1 = 0.02;
        spec.stretch = 0.1;
        spec.drag = 3;
        particles.emit();
      }
    });
    // The band's spine reaches its end at 30% of its life (marks `strip`): with the unit.
    const flight = tile * steps;
    marks.add(MK.strip, x, Math.max(y, floor(e.to)), z, C.osric, Math.max(0.55, flight / 0.3), {
      size: 0.42,
      dx,
      dz,
      len: steps + 0.3,
      alpha: 0.9,
      flags: still ? STILL : 0,
      delay: start,
    });
  }

  /**
   * fx11 (kit11 hurl): one tile of a hurl's flight. A ribbon of Osric's teal wind streams off the
   * unit along its path (matte motes, not light: the slam is the flash), pale gale streaks race
   * past it, and water or ice it crosses throws spray. No landing dust: it doesn't land.
   */
  function hurlStep(e: Extract<GameEvent, { type: 'push' }>, dur: number): void {
    const fx0 = wx(e.from.x);
    const fz0 = wz(e.from.y);
    const tx = wx(e.to.x);
    const tz = wz(e.to.y);
    const fy = floor(e.from);
    const ty = floor(e.to);
    const dx = DX[e.dir];
    const dz = DY[e.dir];
    // hurl12: denser, bigger and more opaque (critic11: the trail barely read).
    const N = n(16, 6);
    for (let i = 0; i < N; i++) {
      const k = i / N;
      at(dur * k, () => {
        spec
          .reset()
          .at(
            fx0 + (tx - fx0) * k + jit.signed(0.08),
            fy + (ty - fy) * k + jit.range(0.25, 0.65),
            fz0 + (tz - fz0) * k + jit.signed(0.08),
          );
        spec.vel(-dx * 0.6 + jit.signed(0.2), jit.range(0, 0.25), -dz * 0.6 + jit.signed(0.2));
        spec.color(i % 4 === 0 ? C.gale : C.osric, 0.95);
        spec.e = 0.6;
        spec.life = jit.range(0.35, 0.5);
        spec.size = 0.12;
        spec.size1 = 0.03;
        spec.stretch = 0.14;
        spec.drag = 2;
        particles.emit();
      });
    }
    galeStreak(fx0, fy, fz0, dx, dz, 4);
    const k = space.kind(e.to.x, e.to.y);
    if (k === 'water') at(dur * 0.5, () => droplets(tx, WATER_Y, tz, 10, 2.4));
    else if (k === 'ice') at(dur * 0.5, () => shards(tx, ty, tz, 6, 1.2));
    else if (k === 'chasm') {
      const lx = fx0 + (tx - fx0) * 0.5;
      const lz = fz0 + (tz - fz0) * 0.5;
      at(dur * 0.7, () => {
        puff(lx, fy + 0.02, lz, 8, C.bone, 0.5, 1.2, 0.17);
        chips(lx, fy + 0.05, lz, 5, C.slate, 1.2);
      });
    }
  }

  /**
   * fx11 (kit11 hurl): the slam where a thrown unit stops, at (x, y, z) between it and what
   * stopped it, along (dx, dz): a burst of dust and chips thrown back along the throw, a ring of
   * dust spreading on the ground, and a white contact star (claimed from the flash governor).
   */
  function slamFx(x: number, y: number, z: number, dx: number, dz: number): void {
    puff(x, y - 0.2, z, 14, C.bone, 0.6, 1.6, 0.2);
    chips(x, y, z, 10, C.slate, 2);
    ring(x, y - 0.24, z, 0.85, C.bone, 0.6);
    for (let i = 0; i < n(8, 3); i++) {
      spec.reset().at(x, y + jit.range(-0.1, 0.25), z);
      spec.vel(
        -dx * jit.range(1.5, 3) + jit.signed(1.2),
        jit.range(0.4, 1.6),
        -dz * jit.range(1.5, 3) + jit.signed(1.2),
      );
      spec.color(C.osric, 0.9);
      spec.life = jit.range(0.25, 0.4);
      spec.size = 0.05;
      spec.size1 = 0.01;
      spec.stretch = 0.08;
      spec.grav = 4;
      particles.emit();
    }
    const k = sky.claim();
    if (!still)
      marks.add(MK.star, x, y + 0.15, z, C.whitewash, 0.16, { size: 0.75, alpha: 0.8 * k });
  }

  /**
   * fx11 (kit11 hurl, R-6.7 "the storm wall"): a unit thrown into the board's edge. The rim lights
   * along that side in Osric's teal (a wind wall rising where it hit) and the slam bursts there.
   */
  function edgeSlam(e: Extract<GameEvent, { type: 'pushEdge' }>): void {
    const t = (pushFx.get(e.unit) ?? 0) + HURL_CONTACT;
    const dx = DX[e.dir];
    const dz = DY[e.dir];
    const x = wx(e.at.x + dx * 0.5);
    const z = wz(e.at.y + dz * 0.5);
    const y = floor(e.at) + 0.25;
    bumpFx.set(e.at.x + e.at.y * 64, t);
    at(t, () => {
      slamFx(x, y, z, dx, dz);
      // The wall: a band of teal wind standing up along this edge of the board, then a sheet of
      // gale streaks running up it.
      overlays.stormWall(e.at.x, e.at.y, dx, dz);
      for (let i = 0; i < n(10, 4); i++) {
        const along = jit.signed(1.2);
        spec.reset().at(x + (dz !== 0 ? along : 0), y - 0.2, z + (dx !== 0 ? along : 0));
        spec.vel(jit.signed(0.2), jit.range(2.5, 4), jit.signed(0.2));
        spec.color(i % 2 ? C.osric : C.gale, 0.7);
        spec.life = jit.range(0.3, 0.5);
        spec.size = 0.03;
        spec.size1 = 0.01;
        spec.stretch = 0.16;
        particles.emit();
      }
    });
  }

  /**
   * fall9: the wind hits the target before it slides: a few gale streaks break against its
   * windward side while it braces (playback leans it back and squats it).
   */
  function braceGust(e: Extract<GameEvent, { type: 'push' }>): void {
    const x = wx(e.from.x) - DX[e.dir] * 0.35;
    const z = wz(e.from.y) - DY[e.dir] * 0.35;
    const y = floor(e.from);
    for (let i = 0; i < n(6, 3); i++) {
      spec
        .reset()
        .at(
          x - DX[e.dir] * jit.range(0.1, 0.4),
          y + jit.range(0.15, 0.7),
          z - DY[e.dir] * jit.range(0.1, 0.4),
        );
      spec.vel(
        DX[e.dir] * 2.2 + jit.signed(0.4),
        jit.signed(0.3),
        DY[e.dir] * 2.2 + jit.signed(0.4),
      );
      spec.color(C.gale, 0.5);
      spec.life = 0.14;
      spec.size = 0.025;
      spec.size1 = 0.01;
      spec.stretch = 0.14;
      particles.emit();
    }
  }

  function pushStep0(e: Extract<GameEvent, { type: 'push' }>, dur: number): void {
    const fx0 = wx(e.from.x);
    const fz0 = wz(e.from.y);
    const tx = wx(e.to.x);
    const tz = wz(e.to.y);
    const fy = floor(e.from);
    const hero = dur > TIMING.pushPerTile;
    if (hero) {
      // fx8: the shove's dust trail: puffs kicked up under the unit as it slides, tile to tile.
      const ty = floor(e.to);
      for (let i = 1; i <= 3; i++) {
        const k = i / 4;
        at(dur * k, () =>
          puff(
            fx0 + (tx - fx0) * k,
            fy + (ty - fy) * k + 0.02,
            fz0 + (tz - fz0) * k,
            3,
            C.bone,
            0.42,
            0.5,
            0.12,
          ),
        );
      }
    }
    // The push trail: low streaks behind the unit, gale-pale when the wind did it.
    const windy = e.cause === 'gust' || e.cause === 'crosswind' || e.cause === 'weather';
    const c = windy ? C.gale : C.bone;
    for (let i = 0; i < n(8, 3); i++) {
      const k = i / 8;
      spec.reset().at(fx0 + (tx - fx0) * k, fy + jit.range(0.05, 0.3), fz0 + (tz - fz0) * k);
      spec.vel(DX[e.dir] * 1.5, 0, DY[e.dir] * 1.5);
      spec.color(c, windy ? 0.45 : 0.3);
      spec.life = jit.range(0.25, 0.4);
      spec.size = 0.02;
      spec.size1 = 0.01;
      spec.stretch = 0.18;
      particles.emit();
    }
    if (windy) galeStreak(fx0, fy, fz0, DX[e.dir], DY[e.dir], 6);
    if (e.cause === 'drag') {
      dragged.add(e.unit);
      chainPull(fx0, fy, fz0, DX[e.dir], DY[e.dir]);
      // Dust where it lands, scraped up by the drag.
      at(0.12, () => puff(tx, floor(e.to), tz, 6, C.bone, 0.4, 0.9, 0.14));
    } else dragged.delete(e.unit);
    puff(fx0, fy, fz0, 3, C.bone, 0.3, 0.4, 0.12);
    const k = space.kind(e.to.x, e.to.y);
    if (k === 'chasm') {
      // fall9: into a chasm the board stops it at the lip (playback); the dust kicks up there,
      // on the ground it scrapes off, not down in the void where the black floor hides it.
      const lx = fx0 + (tx - fx0) * 0.5;
      const lz = fz0 + (tz - fz0) * 0.5;
      at(dur * 0.7, () => {
        puff(lx, fy + 0.02, lz, 8, C.bone, 0.5, 1.2, 0.17);
        chips(lx, fy + 0.05, lz, 5, C.slate, 1.2);
      });
    } else if (k === 'water') at(dur * 0.88, () => splash(tx, WATER_Y, tz, true));
    else if (e.cause !== 'drag' && k !== 'ice') {
      // vfx7: the shove lands — a skid of dust kicked up where it stops (feel7 A5 follow-through).
      const ty = floor(e.to);
      at(dur * 0.76, () => {
        puff(tx, ty + 0.02, tz, 7, C.bone, 0.5, 1.1, 0.17);
        ring(tx, ty, tz, 0.45, C.bone, 0.4);
      });
    }
    // Crosswind: Osric's side gusts, each its own lane of wind out from his flank.
    if (e.cause === 'crosswind') {
      const fyy = Math.max(fy, floor(e.to));
      marks.add(MK.strip, fx0 - DX[e.dir] * 0.5, fyy, fz0 - DY[e.dir] * 0.5, C.osric, 0.45, {
        size: 0.75,
        dx: DX[e.dir],
        dz: DY[e.dir],
        len: 2.1,
        alpha: 0.65,
        flags: WEDGE | (still ? STILL : 0),
        delay: 0.04,
      });
    }
  }

  function bump(e: Extract<GameEvent, { type: 'bump' }>): void {
    const mx = wx(e.at.x + DX[e.dir] * 0.5);
    const mz = wz(e.at.y + DY[e.dir] * 0.5);
    const y = floor(e.at) + 0.25;
    // sync10: the bump starts after the unit's slide this group (as on the board), and meets
    // its wall at BUMP_CONTACT into it (fx/contact).
    const t = (pushFx.get(e.unit) ?? 0) + (hurlNow ? HURL_CONTACT : BUMP_CONTACT);
    bumpFx.set(e.at.x + e.at.y * 64, t);
    bumpFx.set(e.into.at.x + e.into.at.y * 64, t);
    if (hurlNow) {
      // fx11: a hurl's slam (into a unit, a rock, a house): the big burst, and the crack.
      at(t, () => {
        slamFx(mx, y, mz, DX[e.dir], DY[e.dir]);
        const into = e.into.kind === 'tile' ? floor(e.into.at) : floor(e.at);
        marks.add(MK.crack, mx, Math.max(into, floor(e.at)), mz, C.char, 1.5, { size: 1.2 });
      });
      return;
    }
    // vfx7: a slam, not a nudge — at contact (the lurch's peak): a burst of dust and chips, a
    // white star where they meet, and a crack left in the ground at the wall's foot.
    at(t, () => {
      puff(mx, y - 0.2, mz, 10, C.bone, 0.55, 1.4, 0.17);
      chips(mx, y, mz, 8, C.slate, 1.6);
      if (!still)
        marks.add(MK.star, mx, y + 0.15, mz, C.whitewash, 0.14, { size: 0.5, alpha: 0.6 });
      const into = e.into.kind === 'tile' ? floor(e.into.at) : floor(e.at);
      marks.add(MK.crack, mx, Math.max(into, floor(e.at)), mz, C.char, 1.5, { size: 1.1 });
    });
    // A bump at the end of the Anchor's chain (bump has no cause: the push before it had 'drag').
    if (dragged.has(e.unit)) {
      dragged.delete(e.unit);
      chips(mx, y + 0.1, mz, 6, C.outline, 1.6);
    }
  }

  /**
   * The Anchor's chain (push cause 'drag'): a taut run of dark links from the dragged unit back
   * the way it is pulled, sliding with it. Iron and slate, never lit.
   */
  function chainPull(x: number, y: number, z: number, dx: number, dz: number): void {
    const links = n(14, 6);
    for (let i = 0; i < links; i++) {
      const d = 0.15 + (i / links) * 2.4;
      spec
        .reset()
        .at(
          x + dx * d + jit.signed(0.02),
          y + 0.32 + jit.signed(0.015),
          z + dz * d + jit.signed(0.02),
        );
      spec.vel(dx * 3.2, 0, dz * 3.2);
      spec.color(i % 2 ? C.outline : C.slate, 0.95);
      spec.life = 0.28 + i * 0.006;
      spec.size = 0.045;
      spec.size1 = 0.035;
      spec.stretch = 0.05;
      spec.drag = 4;
      particles.emit();
    }
  }

  /**
   * death7, blown off (feel7 C1): the board's unit tumbles out along its shove (render/playback
   * `fallAt`); fx sends it off with a gale streak and catches it with a big far splash where it
   * meets the sea, and a ring that spreads there.
   */
  function fall(e: Extract<GameEvent, { type: 'fall' }>): void {
    const d = pushDir.get(e.unit);
    const dx = d ? DX[d] : 0;
    const dy = d ? DY[d] : 0;
    let ox = dx;
    let oy = dy;
    // Into a hole in the board it drops straight through (the board does the same).
    const hole = space.inside(e.at.x + ox, e.at.y + oy);
    if (hole) {
      ox = 0;
      oy = 0;
    }
    // The board's tumble starts once its shove steps are done (durations `pushStep` each).
    const after = pushSteps.get(e.unit) ?? 0;
    // fall9: it tips off the lip (the near edge of the chasm tile) along the shove.
    const lipX = wx(e.at.x - dx * 0.5);
    const lipZ = wz(e.at.y - dy * 0.5);
    const lipY = space.floorY(e.at.x - dx, e.at.y - dy);
    at(after + DEATH.blown * FALL_TIP * 0.5, () => {
      puff(lipX, lipY + 0.02, lipZ, 5, C.bone, 0.4, 0.8, 0.14);
    });
    if (!hole) {
      // Off the board's edge: a gale streak sends it out, the sea catches it with a splash.
      const lx = wx(e.at.x + ox * BLOWN_OUT);
      const lz = wz(e.at.y + oy * BLOWN_OUT);
      at(after, () => galeStreak(lipX, lipY, lipZ, ox, oy, 8));
      at(after + DEATH.blown - 0.02, () => {
        splash(lx, SEA_Y, lz, true);
        droplets(lx, SEA_Y, lz, 18, 4.4);
        ring(lx, SEA_Y, lz, 0.9, C.whitewash, 0.6);
      });
      return;
    }
    // Down a hole: the black floor hides any splash, so the fall is the body going dark
    // (playback) and a few dark motes and grit dropping with it into the void.
    const x = wx(e.at.x);
    const z = wz(e.at.y);
    at(after + DEATH.blown * FALL_TIP, () => {
      for (let i = 0; i < n(10, 4); i++) {
        spec
          .reset()
          .at(
            x - dx * 0.25 + jit.signed(0.2),
            lipY + jit.range(-0.05, 0.2),
            z - dy * 0.25 + jit.signed(0.2),
          );
        spec.vel(jit.signed(0.3), -jit.range(1.5, 3), jit.signed(0.3));
        spec.color(i % 2 ? C.slate : C.outline, 0.85);
        spec.life = 0.45;
        spec.size = 0.05;
        spec.size1 = 0.02;
        spec.grav = 6;
        spec.floor = SEA_Y;
        particles.emit();
      }
    });
  }

  /**
   * death7, shattered (feel7 C1/B3): the body is gone in two frames; big ice chunks fly and bounce,
   * glints sparkle, and a frost film stays on the floor a moment.
   */
  function shatterDeath(x: number, y: number, z: number, k = 1): void {
    // Big chunks, a third of them a deeper tide blue so they read against a pale board or a
    // bolt's glare (the first shots had all-white chunks that vanished under the strike).
    for (let i = 0; i < n(10, 6); i++) {
      const a = (i / 10) * Math.PI * 2 + jit.signed(0.3);
      const sp = jit.range(1.5, 2.6);
      spec.reset().at(x + Math.cos(a) * 0.1, y + jit.range(0.25, 0.55), z + Math.sin(a) * 0.1);
      spec.vel(Math.cos(a) * sp, jit.range(2.4, 3.8), Math.sin(a) * sp);
      spec.color(i % 3 === 0 ? C.tide : i % 2 ? C.ice : C.rime, 1);
      spec.e = i % 3 === 1 ? 0.6 : 0.15;
      spec.life = jit.range(0.9, 1.2);
      spec.size = jit.range(0.2, 0.27);
      spec.size1 = 0.13;
      spec.grav = 11;
      spec.drag = 0.6;
      spec.floor = y + 0.02;
      particles.emit();
    }
    for (let i = 0; i < n(k < 1 ? 7 : 20, 3); i++) {
      spec.reset().at(x + jit.signed(0.2), y + jit.range(0.2, 0.7), z + jit.signed(0.2));
      spec.vel(jit.signed(2.6), jit.range(0.6, 2.4), jit.signed(2.6));
      spec.color(C.rime, 1);
      spec.glow = true;
      spec.e = jit.range(3, 5) * k;
      spec.life = jit.range(0.25, 0.5);
      spec.size = 0.035;
      spec.size1 = 0.005;
      spec.grav = 4;
      spec.drag = 2;
      particles.emit();
    }
    // The frost film: a pale disc on the floor that lasts ~1.5 s.
    spec.reset().at(x, y + 0.015, z);
    spec.color(C.ice, 0.55);
    spec.life = 1.5;
    spec.size = 0.75;
    spec.size1 = 0.85;
    spec.flat = 0.03;
    particles.emit();
  }

  /**
   * death7, sunk (feel7 C1): a brine whirl spirals in while the body slumps and turns down
   * (playback `dieAt`), a splash ring, then a pop of bubbles as it goes under.
   */
  function sunkDeath(x: number, y: number, z: number, k: number): void {
    const N = n(10 * k, 6);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const r = 0.42 * k;
      spec.reset().at(x + Math.cos(a) * r, y + 0.03 + jit.range(0, 0.05), z + Math.sin(a) * r);
      // Tangential plus inward: a spiral that closes on the body as the drag bleeds it.
      const t = 2.4 * k;
      spec.vel(-Math.sin(a) * t - Math.cos(a) * 0.9, 0, Math.cos(a) * t - Math.sin(a) * 0.9);
      spec.color(i % 2 ? C.tide : C.gale, 0.75);
      spec.life = 0.55;
      spec.size = 0.07;
      spec.size1 = 0.03;
      spec.stretch = 0.05;
      spec.flat = 0.3;
      spec.drag = 2.2;
      particles.emit();
    }
    ring(x, y, z, 0.55 * k, C.gale, 0.6);
    at(0.3, () => {
      for (let i = 0; i < n(6 * k, 3); i++) {
        spec.reset().at(x + jit.signed(0.18 * k), y + 0.02, z + jit.signed(0.18 * k));
        spec.vel(jit.signed(0.25), jit.range(0.8, 1.5), jit.signed(0.25));
        spec.color(C.gale, 0.8);
        spec.e = 0.2;
        spec.life = jit.range(0.25, 0.4);
        spec.size = jit.range(0.04, 0.07);
        spec.size1 = 0.09;
        particles.emit();
      }
      droplets(x, y, z, 6 * k, 1.8);
    });
  }

  /**
   * death7, a boss down (feel7 C3): three staggered bursts with the board's kicks, a sheet of
   * sky light (through the flash governor), and a whirlpool that opens under it as it sinks.
   */
  function bossDeath(x: number, y: number, z: number): void {
    const bursts = [0, 0.18, 0.36];
    for (let b = 0; b < bursts.length; b++) {
      at(bursts[b]!, () => {
        const ox = jit.signed(0.5);
        const oz = jit.signed(0.5);
        sparks(x + ox, y + 0.8, z + oz, 26, 3.4, 3);
        chips(x + ox, y + 0.9, z + oz, 10, C.drownedBody, 2.2);
        puff(x + ox, y + 0.4, z + oz, 6, C.slate, 0.5, 1.4, 0.26);
        splash(x + ox, y, z + oz, true);
      });
    }
    at(0.4, () => {
      storm.sheetNow(0.6);
      coinBurst(x, y + 0.9, z, 3);
    });
    // The whirlpool: rings of brine spiralling in, four waves over 0.8 s.
    for (let w = 0; w < 4; w++) at(0.4 + w * 0.2, () => sunkDeath(x, y, z, 2.4 - w * 0.3));
  }

  /** Lamp-gold sparks up off a kill, like a coin pop (D-032). */
  function coinBurst(x: number, y: number, z: number, k: number): void {
    for (let i = 0; i < n(16 * k, 6); i++) {
      const a = (i / 16) * Math.PI * 2;
      spec.reset().at(x, y, z);
      spec.vel(
        Math.cos(a) * jit.range(1.2, 2.2) * k,
        jit.range(2.2, 3.6),
        Math.sin(a) * jit.range(1.2, 2.2) * k,
      );
      spec.color(i % 3 === 0 ? C.bone : C.lamp, 1);
      spec.life = jit.range(0.45, 0.7);
      spec.size = 0.06;
      spec.size1 = 0.01;
      spec.stretch = 0.04;
      spec.drag = 2.5;
      spec.grav = 6;
      spec.glow = true;
      particles.emit();
    }
  }

  function death(e: Extract<GameEvent, { type: 'death' }>): void {
    const { x, z, big } = unitCentre(e.unit, e.at);
    const y = floor(e.at);
    const k = big ? 2 : 1;
    if (e.side === 'drowned' && (big || isBossUnit({ size: 1, def: e.def }))) {
      bossDeath(x, y, z);
      return;
    }
    if (fellNow.has(e.unit)) return;
    if (e.side === 'drowned' && shatteredNow.has(e.unit)) {
      // fx8: with the board's shattered death (render/playback: its land + 0.03 s).
      const land = shatterLand.get(e.unit) ?? 0;
      // Its glints are a light transient: claimed now, with the blow (flash.ts), burnt at land.
      const g = sky.claim();
      const go = () => {
        coinBurst(x, y + 0.45, z, 1);
        shatterDeath(x, y, z, g);
      };
      if (land > 0) at(land + 0.01, go);
      else go();
      return;
    }
    if (e.side === 'drowned') {
      sunkDeath(x, y, z, k);
      // Juice (D-032): a burst of lamp-gold sparks flies up off the kill, like a coin pop.
      for (let i = 0; i < n(16 * k, 6); i++) {
        const a = (i / 16) * Math.PI * 2;
        spec.reset().at(x, y + 0.45, z);
        spec.vel(
          Math.cos(a) * jit.range(1.2, 2.2) * k,
          jit.range(2.2, 3.6),
          Math.sin(a) * jit.range(1.2, 2.2) * k,
        );
        spec.color(i % 3 === 0 ? C.bone : C.lamp, 1);
        spec.life = jit.range(0.45, 0.7);
        spec.size = 0.06;
        spec.size1 = 0.01;
        spec.stretch = 0.04;
        spec.drag = 2.5;
        spec.grav = 6;
        spec.glow = true;
        particles.emit();
      }
      // Dissolve to brine: shell and body slump and spread into the water, the eyes go out.
      for (let i = 0; i < n(18 * k, 6); i++) {
        spec
          .reset()
          .at(x + jit.signed(0.3 * k), y + jit.range(0.05, 0.35), z + jit.signed(0.3 * k));
        spec.vel(jit.signed(0.8), jit.range(-0.4, 0.3), jit.signed(0.8));
        spec.color(i % 3 === 0 ? C.bone : C.drownedBody, 0.9);
        spec.life = jit.range(0.6, 1);
        spec.size = jit.range(0.08, 0.14);
        spec.size1 = 0.02;
        spec.flat = 0.6;
        spec.drag = 2;
        spec.grav = 1.2;
        spec.floor = y - 0.05;
        particles.emit();
      }
      // The brine puddle: a tide film spreading out and sinking away.
      for (let i = 0; i < n(10 * k, 4); i++) {
        const a = (i / 10) * Math.PI * 2;
        spec.reset().at(x, y + 0.012, z);
        spec.vel(Math.cos(a) * 0.9 * k, 0, Math.sin(a) * 0.9 * k);
        spec.color(C.tide, 0.55);
        spec.life = 1.1;
        spec.size = 0.22;
        spec.size1 = 0.32;
        spec.flat = 0.06;
        spec.drag = 3.5;
        particles.emit();
      }
    } else {
      puff(x, y + 0.2, z, 10, C.bone, 0.5, 0.7, 0.16);
    }
  }

  function houseHit(e: Extract<GameEvent, { type: 'houseHit' }>): void {
    const x = wx(e.at.x);
    const z = wz(e.at.y);
    const y = floor(e.at);
    mix.flicker(x + 0.7, z + 0.7, 0.9);
    chips(x, y + 0.5, z, 10, C.whitewash, 1.6);
    chips(x, y + 0.8, z, 6, C.roof, 1.8);
    // death7 (feel7 C2): roof chunks that read at phone scale, splinters and a spit of lamp sparks
    // from the window as the lights flicker.
    roofChunks(x, y + 0.95, z);
    sparks(x, y + 0.55, z, 10, 1.8, 2.2);
    puff(x, y + 0.1, z, 8, C.bone, 0.4, 1, 0.18);
    // beat9 (critic8 P1): a dark smoke burst off the roof, big enough to read at phone scale
    // (darker than the board, so it adds no flash).
    puff(x, y + 0.9, z, 10, C.slate, 0.55, 0.7, 0.3);
    if (e.cause === 'flood') splash(x, y, z, true);
  }

  function roofChunks(x: number, y: number, z: number): void {
    for (let i = 0; i < n(6, 4); i++) {
      spec.reset().at(x + jit.signed(0.2), y, z + jit.signed(0.2));
      spec.vel(jit.signed(1.8), jit.range(1.8, 3), jit.signed(1.8));
      spec.color(i % 3 === 0 ? C.outline : C.roof, 1);
      spec.life = jit.range(0.6, 0.85);
      spec.size = jit.range(0.09, 0.13);
      spec.size1 = 0.06;
      spec.grav = 10;
      spec.floor = y - 0.95;
      particles.emit();
    }
  }

  function freeze(e: Extract<GameEvent, { type: 'freeze' }>, order: number): void {
    const u = units.get(e.unit);
    const size = u?.size ?? 1;
    // Glacier's second tile freezes 70 ms after the first, with its own grow (vfx7). sync10:
    // Rime's ice forms as the lance arrives (fx/contact `RIME_LAND`), not as it leaves Hesper.
    const delay = (e.cause === 'rime' ? RIME_LAND : 0) + order * 0.07;
    overlays.freeze(e.unit, e.at.x, e.at.y, size, delay);
    const { x, z, big } = unitCentre(e.unit, e.at);
    const fy = floor(e.at);
    if (e.cause === 'rime') {
      // audio7 call point: `ice.grow` at `delay` (Glacier's second block +70 ms).
      at(delay, () => {
        shards(x, fy, z, 14, 1);
        if (!still) marks.add(MK.star, x, fy + 0.5, z, C.ice, 0.14, { size: 0.55 });
        marks.add(MK.frost, x, fy, z, C.ice, 1.1, { size: big ? 1 : 0.55 });
        frostMotes(x, fy, z);
      });
      return;
    }
    shards(x, fy, z, 10, 0.6);
    // The Choir's frost: the cold breathes off the one it caught.
    if (e.cause === 'frost') puff(x, floor(e.at), z, 6, C.rime, 0.3, 0.5, 0.18);
  }

  function thaw(e: Extract<GameEvent, { type: 'thaw' }>): void {
    const { x, z, big } = unitCentre(e.unit, e.at);
    const fy = floor(e.at);
    if (e.cause !== 'shatter') {
      overlays.thaw(e.unit);
      shards(x, fy, z, 14, 1.2);
      return;
    }
    shatterAt = { x, y: fy + 0.4, z };
    // fx8: the ice breaks when the blow lands (the bolt's stroke down, a bump's contact), not as
    // the beat opens: the first shots had the block gone before the bolt even struck.
    const land = shatterLand.get(e.unit) ?? 0;
    // flash8: the burst's star and glints are light. Claimed as the beat opens, with the blow
    // that breaks the ice (the bolt's onset), so they join its flash rather than start another.
    const k = sky.claim();
    if (land > 0) at(land, () => shatterBurst(e.unit, x, fy, z, big, k));
    else shatterBurst(e.unit, x, fy, z, big, k);
  }

  /**
   * vfx7 (feel7 B3): the shatter is a burst — big chunks thrown and falling, glints, a white
   * star, and the ice it leaves on the tile for a breath. fx8: sized to the body (a boss's block
   * is thrown off its whole footprint, chunks from its flanks and crown, not hidden inside it),
   * and a third of the chunks deep tide blue so they read against the bolt's glare.
   */
  function shatterBurst(id: string, x: number, fy: number, z: number, big: boolean, k = 1): void {
    overlays.thaw(id);
    const r = big ? 0.75 : 0.15;
    const top = big ? 1.3 : 0.6;
    shards(x, fy, z, big ? 24 : 16, big ? 3.2 : 2.4);
    const N = n(big ? 18 : 9, 5);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + jit.signed(0.3);
      spec.reset().at(x + Math.cos(a) * r, fy + jit.range(0.25, top), z + Math.sin(a) * r);
      const sp = jit.range(1.6, 2.8) * (big ? 1.3 : 1);
      spec.vel(Math.cos(a) * sp, jit.range(2, 3.4), Math.sin(a) * sp);
      spec.color(i % 3 === 0 ? C.tide : i % 2 ? C.ice : C.rime, 1);
      spec.e = i % 3 === 0 ? 0.1 : 0.4;
      spec.life = jit.range(0.75, 1.05);
      spec.size = jit.range(0.17, 0.25) * (big ? 1.25 : 1);
      spec.size1 = 0.1;
      spec.flat = 0.7;
      spec.grav = 10;
      spec.drag = 0.6;
      spec.floor = fy - 0.05;
      particles.emit();
    }
    for (let i = 0; i < n(k < 1 ? 7 : 20, 3); i++) {
      spec.reset().at(x + jit.signed(0.2), fy + jit.range(0.2, 0.7), z + jit.signed(0.2));
      spec.vel(jit.signed(3), jit.range(0.5, 3), jit.signed(3));
      spec.color(i % 2 ? C.ice : C.whitewash);
      spec.glow = true;
      spec.e = 6 * k;
      spec.life = jit.range(0.2, 0.45);
      spec.size = 0.05;
      spec.size1 = 0.01;
      spec.drag = 2;
      spec.grav = 4;
      spec.stretch = 0.03;
      particles.emit();
    }
    if (!still && k === 1) marks.add(MK.star, x, fy + 0.45, z, C.ice, 0.18, { size: 0.9 });
    marks.add(MK.ring, x, fy + 0.03, z, C.rime, 0.3, { size: 0.3, size2: 1 });
    marks.add(MK.ice, x, fy, z, C.ice, 1.5, { size: big ? 1.1 : 0.6 });
  }

  function tile(e: Extract<GameEvent, { type: 'tile' }>): void {
    const x = wx(e.at.x);
    const z = wz(e.at.y);
    if (e.to === 'ice') {
      overlays.rimeAt(e.at.x, e.at.y);
      shards(x, WATER_Y, z, 8, 0.5);
      // The Choir's frost: rime motes settle as the creep crosses the pool (cold, unlit).
      if (e.cause === 'frost') frostMotes(x, WATER_Y, z);
    } else if (e.cause === 'dig') {
      digChurn(x, z);
    } else if (e.to === 'water') {
      at(0.05, () => splash(x, WATER_Y, z, true));
      puff(x, 0, z, 5, C.moss, 0.35, 0.8, 0.14);
    } else {
      puff(x, 0, z, 6, C.bone, 0.35, 0.8, 0.14);
    }
    space.setKind(e.at.x, e.at.y, e.to);
  }

  function frostMotes(x: number, y: number, z: number): void {
    for (let i = 0; i < n(10, 3); i++) {
      spec.reset().at(x + jit.signed(0.48), y + jit.range(0.1, 0.6), z + jit.signed(0.48));
      spec.vel(jit.signed(0.15), -0.3, jit.signed(0.15));
      spec.color(i % 2 ? C.rime : C.ice, 0.8);
      spec.life = jit.range(0.6, 1);
      spec.size = 0.035;
      spec.size1 = 0.012;
      spec.floor = y;
      particles.emit();
    }
  }

  /** The Dredger's dig: the ground churns up mud and moss, then the sea sprays through it. */
  function digChurn(x: number, z: number): void {
    for (let i = 0; i < n(12, 4); i++) {
      spec.reset().at(x + jit.signed(0.3), WATER_Y + 0.05, z + jit.signed(0.3));
      spec.vel(jit.signed(1.4), jit.range(1.5, 3), jit.signed(1.4));
      spec.color(i % 3 === 0 ? C.moss : C.drownedBody, 0.9);
      spec.life = jit.range(0.5, 0.8);
      spec.size = jit.range(0.05, 0.09);
      spec.size1 = 0.03;
      spec.grav = 9;
      spec.floor = WATER_Y;
      particles.emit();
    }
    puff(x, 0, z, 6, C.moss, 0.4, 0.9, 0.16);
    at(0.1, () => {
      droplets(x, WATER_Y, z, 16, 3.6);
      ring(x, WATER_Y, z, 0.55, C.gale, 0.5);
    });
  }

  function weather(
    card: Extract<GameEvent, { type: 'weather' }>['card'],
    b: BattleState | null,
  ): void {
    const w = space.width;
    const h = space.height;
    const bandTiles = (fn: (x: number, y: number, k: number) => void) => {
      for (const band of card.bands) {
        const len = card.axis === 'row' ? w : h;
        for (let i = 0; i < len; i++) {
          const x = card.axis === 'row' ? i : band;
          const y = card.axis === 'row' ? band : i;
          fn(x, y, i / Math.max(1, len - 1));
        }
      }
    };
    switch (card.kind) {
      case 'rain':
        storm.burst();
        bandTiles((x, y, k) =>
          at(k * 0.4, () => {
            const fy = space.floorY(x, y);
            droplets(wx(x), fy, wz(y), 4, 1.6);
          }),
        );
        break;
      case 'gust': {
        const d = card.dir ?? 'E';
        // Streaks enter from the upwind edge and race along the band.
        bandTiles((x, y, k) => {
          const kk = DX[d] < 0 || DY[d] < 0 ? 1 - k : k;
          at(kk * 0.35, () => galeStreak(wx(x), space.floorY(x, y), wz(y), DX[d], DY[d], 5));
        });
        break;
      }
      case 'frost':
        bandTiles((x, y, k) =>
          at(k * 0.45, () => {
            const fy = space.floorY(x, y);
            for (let i = 0; i < n(6, 2); i++) {
              spec
                .reset()
                .at(wx(x) + jit.signed(0.45), fy + jit.range(0.02, 0.5), wz(y) + jit.signed(0.45));
              spec.vel(jit.signed(0.2), -0.25, jit.signed(0.2));
              spec.color(i % 2 ? C.rime : C.ice, 0.85);
              spec.e = i % 2 ? 0.35 : 0;
              spec.life = jit.range(0.6, 1.1);
              spec.size = 0.035;
              spec.size1 = 0.01;
              particles.emit();
            }
          }),
        );
        break;
      case 'fog':
        overlays.setFog(b ? b.spawns.some((s) => s.hidden) || card.hide > 0 : true);
        break;
      case 'calm':
        storm.clear();
        clearing = 1;
        break;
      case 'squall':
        break;
    }
  }

  function bossPhase(e: Extract<GameEvent, { type: 'bossPhase' }>): void {
    const u = units.get(e.unit);
    const bx = u ? u.x : 0;
    const by = u ? u.y : 0;
    overlays.setBoss(bx, by, 2);
    overlays.waken();
    const cx = wx(bx + 0.5);
    const cz = wz(by + 0.5);
    const fy = space.floorY(bx, by);
    const corners = [
      [0, 0],
      [1, 1],
      [1, 0],
    ] as const;
    for (let i = 0; i < corners.length; i++) {
      const [ox, oy] = corners[i]!;
      // FLASH_GAP apart, so each corner's bolt is a flash of its own, never a fourth a second.
      at(i * (FLASH_GAP + 0.02), () => {
        const k = bolts.strike(wx(bx + ox), fy, wz(by + oy));
        sparks(wx(bx + ox), fy + 0.1, wz(by + oy), 14, 2.6, 2.4, k);
      });
    }
    // With the last corner's bolt, so the sheet extends that flash rather than start another.
    at(2 * (FLASH_GAP + 0.02) + 0.01, () => {
      storm.sheetNow(0.5);
      sparks(cx, fy + 0.8, cz, 40, 3.5, 3);
      splash(cx, fy, cz, true);
    });
  }

  function surface(e: Extract<GameEvent, { type: 'surface' }>): void {
    const x = wx(e.at.x);
    const z = wz(e.at.y);
    const y = floor(e.at);
    for (let i = 0; i < n(10, 4); i++) {
      spec.reset().at(x + jit.signed(0.3), y - 0.05, z + jit.signed(0.3));
      spec.vel(0, jit.range(0.5, 1.2), 0);
      spec.color(C.gale, 0.6);
      spec.life = jit.range(0.25, 0.5);
      spec.size = jit.range(0.03, 0.06);
      particles.emit();
    }
    ring(x, y, z, 0.5, C.gale, 0.45);
  }

  function attack(e: Extract<GameEvent, { type: 'attack' }>): void {
    const u = units.get(e.unit);
    if (e.intent.kind === 'lob' && u) {
      // A silt glob arcing over: one soft particle on a ballistic path, splatting at the end.
      const sx = wx(u.x);
      const sz = wz(u.y);
      const sy = space.floorY(u.x, u.y) + 0.35;
      const tx = wx(e.intent.x);
      const tz = wz(e.intent.y);
      const ty = space.floorY(e.intent.x, e.intent.y);
      const T = LOB_FLIGHT;
      const g = 14;
      spec.reset().at(sx, sy, sz);
      spec.vel((tx - sx) / T, (ty - sy) / T + (g * T) / 2, (tz - sz) / T);
      spec.color(C.drownedBody, 1);
      spec.life = T;
      spec.size = 0.13;
      spec.size1 = 0.1;
      spec.grav = g;
      particles.emit();
      at(T, () => {
        puff(tx, ty, tz, 6, C.drownedBody, 0.6, 0.9, 0.12);
        droplets(tx, ty, tz, 6, 1.6, C.tide);
      });
    } else if (e.intent.kind === 'flood') {
      for (const t of e.tiles) splash(wx(t.x), WATER_Y, wz(t.y), false);
    }
  }

  function damage(e: Extract<GameEvent, { type: 'damage' }>): void {
    // Splinter: shards fly from the shatter to each neighbour it hits (vfx7).
    if (e.source === 'shards' && shatterAt) {
      const { x, z } = unitCentre(e.unit, e.at);
      const y = floor(e.at) + 0.4;
      const T = 0.1;
      for (let i = 0; i < 3; i++) {
        spec.reset().at(shatterAt.x + jit.signed(0.1), shatterAt.y + jit.signed(0.1), shatterAt.z);
        spec.vel((x - shatterAt.x) / T, (y - shatterAt.y) / T, (z - shatterAt.z) / T);
        spec.color(i ? C.ice : C.whitewash);
        spec.glow = true;
        spec.e = 6;
        spec.life = T;
        spec.size = 0.07;
        spec.size1 = 0.05;
        spec.stretch = 0.05;
        particles.emit();
      }
      at(T, () => shards(x, floor(e.at), z, 8, 1.2));
      return;
    }
    if (e.source === 'bolt' || e.source === 'squall' || e.source === 'engine') {
      const { x, z } = unitCentre(e.unit, e.at);
      sparks(x, floor(e.at) + 0.35, z, 8, 1.4, 1.2);
    }
  }

  function eaten(e: Extract<GameEvent, { type: 'eaten' }>): void {
    const x = wx(e.from.x);
    const z = wz(e.from.y);
    const y = floor(e.from);
    const b = units.get(e.by);
    const bx = b ? wx(b.x + 0.5) : x;
    const bz = b ? wz(b.y + 0.5) : z;
    for (let i = 0; i < n(14, 5); i++) {
      spec.reset().at(x + jit.signed(0.25), y + jit.range(0.05, 0.4), z + jit.signed(0.25));
      spec.vel((bx - x) * 2.5 + jit.signed(0.5), -0.3, (bz - z) * 2.5 + jit.signed(0.5));
      spec.color(i % 2 ? C.tide : C.gale, 0.6);
      spec.life = 0.4;
      spec.size = 0.05;
      spec.stretch = 0.05;
      particles.emit();
    }
    splash(x, y, z, false);
  }

  // ── hero actions: wind-up, then the ability's own shape (vfx7, feel7 §2b) ─────────────────

  /** The chest of a unit standing on `c`, world. */
  function chest(c: Coord): { x: number; y: number; z: number } {
    return { x: wx(c.x), y: floor(c) + 0.6, z: wz(c.y) };
  }

  /** Motes drawn in to (x, y, z) from a ring around it, arriving in `t` s. */
  function gather(x: number, y: number, z: number, count: number, c: Rgb, t: number, r = 0.8) {
    for (let i = 0; i < n(count, 3); i++) {
      const a = (i / count) * Math.PI * 2 + jit.signed(0.3);
      const rr = r * jit.range(0.8, 1.1);
      const sx = x + Math.cos(a) * rr;
      const sy = y + jit.range(-0.25, 0.35);
      const sz = z + Math.sin(a) * rr;
      spec.reset().at(sx, sy, sz);
      // A swirl: in towards the hero and a little round.
      spec.vel((x - sx) / t - Math.sin(a) * 1.2, (y - sy) / t, (z - sz) / t + Math.cos(a) * 1.2);
      spec.color(c);
      spec.glow = true;
      spec.e = 3.5;
      spec.life = t;
      spec.size = 0.06;
      spec.size1 = 0.03;
      spec.stretch = 0.03;
      particles.emit();
    }
  }

  /**
   * The wind-up (0–~170 ms, in the cast's own beat): the hero gathers their power in their own
   * colour and the target is marked. Bolt: charge crawls over Wren, a gold reticle closes on the
   * target, the sky draws a breath. Gust: wind drawn into Osric, his lane pulled pale toward him.
   * Rime: frost breath from Hesper drifting at the target, a small ice reticle.
   */
  function windup(e: Extract<GameEvent, { type: 'cast' }>): void {
    const u = units.get(e.unit);
    const from = u ? { x: u.x, y: u.y } : e.target;
    lastCast = { unit: e.unit, ability: e.ability, target: e.target, dir: e.dir, from };
    const T = WINDUP[e.ability] ?? 0.15;
    const h = chest(from);
    const tTop = space.topY(e.target.x, e.target.y);
    const tx = wx(e.target.x);
    const tz = wz(e.target.y);
    switch (e.ability) {
      case 'bolt': {
        pulses.add(h.x, h.y + 0.3, h.z, C.wren, 5, 2.6, T, 0.25);
        for (let i = 0; i < 4; i++) {
          const a = jit.next() * Math.PI * 2;
          arcs.add(
            h.x + Math.cos(a) * 0.3,
            h.y - 0.45,
            h.z + Math.sin(a) * 0.3,
            h.x - Math.cos(a) * 0.2,
            h.y + 0.55,
            h.z - Math.sin(a) * 0.2,
            // sync10: ambient (the wind-up never takes the governor's onset: the bolt that
            // follows 0.18 s later must, or it burned at FLASH_HELD, a trace, and read as "a
            // bloom at Wren, then the hit"); core keeps the crackle a visible line all the same.
            { life: 0.09, delay: i * 0.035, ambient: true, core: true },
          );
        }
        gather(h.x, h.y, h.z, 10, C.wren, T);
        marks.add(MK.ring, tx, tTop + 0.04, tz, C.wren, T + 0.05, { size: 0.85, size2: 0.4 });
        if (!still) {
          dimLeft = T + 0.1;
          dimLen = T + 0.1;
        }
        return;
      }
      case 'gust':
      case 'draft': {
        // audio7 call point: `gust.inhale` belongs here (the cast cue; audio/cues.ts 'cast').
        pulses.add(h.x, h.y + 0.3, h.z, C.osric, 4, 2.4, T, 0.3);
        gather(h.x, h.y, h.z, 10, C.osric, T, 0.9);
        const dx = DX[e.dir];
        const dz = DY[e.dir];
        marks.add(MK.strip, h.x + dx * 0.45, floor(from), h.z + dz * 0.45, C.osric, T + 0.06, {
          size: 0.8,
          dx,
          dz,
          len: 2.4,
          alpha: 0.35,
          flags: PULL | (still ? STILL : 0),
        });
        return;
      }
      case 'rime': {
        // audio7 call point: `rime.cast` (the cast cue; audio/cues.ts 'cast').
        pulses.add(h.x, h.y + 0.3, h.z, C.hesper, 4, 2.4, T, 0.3);
        gather(h.x, h.y, h.z, 8, C.hesper, T, 0.6);
        // Frost breath: pale motes drifting from her toward the target.
        for (let i = 0; i < n(10, 3); i++) {
          spec.reset().at(h.x + jit.signed(0.15), h.y + jit.signed(0.15), h.z + jit.signed(0.15));
          const k = jit.range(0.35, 0.7);
          spec.vel(((tx - h.x) / T) * k, jit.range(-0.1, 0.3), ((tz - h.z) / T) * k);
          spec.color(i % 2 ? C.ice : C.rime, 0.8);
          spec.e = 0.6;
          spec.life = T + 0.08;
          spec.size = 0.07;
          spec.size1 = 0.12;
          spec.drag = 1;
          particles.emit();
        }
        marks.add(MK.ring, tx, tTop + 0.04, tz, C.hesper, T + 0.05, { size: 0.7, size2: 0.35 });
        return;
      }
    }
  }

  /**
   * The beat after a cast: the ability's own shape, before the events' shared effects. Gust: a
   * lane of wind races out from Osric past everything it shoves (Headwind: a second, longer
   * blast; Crosswind's side lanes come with their pushes). Rime: a straight frost lance.
   */
  function castImpact(
    c: NonNullable<typeof lastCast>,
    events: readonly GameEvent[],
    b: BattleState | null,
  ): void {
    const h = chest(c.from);
    if (c.ability === 'bolt') {
      // sync10 (critic9 P1: "no visible lightning line from Wren to the target"): the bolt
      // leaves her staff — a jagged line from the staff's tip to the target, hot for
      // ~BOLT_STAFF_LIFE. A `core` arc: the governor (flash.ts) may hold its bloom inside the
      // flash gap, but the line itself always draws (the sky stroke and its bloom still fall
      // on the target, landing at BOLT_GROW: the blow's contact).
      const tTop = space.topY(c.target.x, c.target.y);
      arcs.add(h.x, h.y + 0.55, h.z, wx(c.target.x), tTop + 0.35, wz(c.target.y), {
        life: BOLT_STAFF_LIFE,
        core: true,
      });
      return;
    }
    if (c.ability === 'gust' || c.ability === 'draft') {
      const dx = DX[c.dir];
      const dz = DY[c.dir];
      // The lane's reach: past the farthest unit it shoved, and at least a tile past the target.
      let reach = Math.abs(c.target.x - c.from.x) + Math.abs(c.target.y - c.from.y) + 0.6;
      let fy = Math.max(floor(c.from), floor(c.target));
      for (const e of events) {
        if (e.type !== 'push' || e.cause !== 'gust') continue;
        reach = Math.max(reach, Math.abs(e.to.x - c.from.x) + Math.abs(e.to.y - c.from.y) + 0.6);
        fy = Math.max(fy, floor(e.to));
      }
      const headwind = b?.upgrades.includes('headwind') ?? false;
      const opts = {
        size: 0.95,
        dx: c.ability === 'draft' ? -dx : dx,
        dz: c.ability === 'draft' ? -dz : dz,
        len: reach - 0.3,
        alpha: 0.8,
        // fx8: a wedge of wind that holds ~0.35 s, low-lit, under the units (not a glare on them).
        flags: WEDGE | (still ? STILL : 0),
      };
      const sx = c.ability === 'draft' ? h.x + dx * reach : h.x + dx * 0.4;
      const sz = c.ability === 'draft' ? h.z + dz * reach : h.z + dz * 0.4;
      // audio7 call point: `gust.blast` lands with this strip (the first push/damage beat).
      marks.add(MK.strip, sx, fy, sz, C.osric, GUST_LANE_LIFE, opts);
      galeStreak(h.x + dx * 0.8, fy, h.z + dz * 0.8, opts.dx, opts.dz, 8);
      if (headwind) {
        // Headwind: the second blast, a beat later and a tile longer.
        marks.add(MK.strip, sx, fy, sz, C.osric, GUST_LANE_LIFE, {
          ...opts,
          len: reach + 0.7,
          alpha: 0.6,
          delay: 0.16,
        });
      }
      // Osric's own cloak of wind: a puff flung off him the way he blew.
      puff(h.x + dx * 0.4, h.y - 0.2, h.z + dz * 0.4, 5, C.gale, 0.45, 0.6, 0.16);
      return;
    }
    if (c.ability === 'rime') {
      const glacier = b?.upgrades.includes('glacier') ?? false;
      const lance = (t: Coord, delay: number) => {
        const ty = space.topY(t.x, t.y) + 0.1;
        marks.add(MK.lance, h.x, h.y + 0.1, h.z, C.hesper, LANCE_LIFE, {
          size: 0.16,
          dx: wx(t.x),
          ty,
          dz: wz(t.y),
          delay,
        });
      };
      lance(c.target, 0);
      // fx11 (kit11 lance): the beam runs on through the target to its full reach (4 tiles from
      // Hesper, or the board's edge), freezing the Drowned it passes.
      {
        let k = 4;
        while (k > 0 && !space.inside(c.from.x + DX[c.dir] * k, c.from.y + DY[c.dir] * k)) k--;
        const end = { x: c.from.x + DX[c.dir] * k, y: c.from.y + DY[c.dir] * k };
        const near = Math.abs(c.target.x - c.from.x) + Math.abs(c.target.y - c.from.y);
        if (k > near) {
          const tx0 = wx(c.target.x);
          const tz0 = wz(c.target.y);
          const ty0 = space.topY(c.target.x, c.target.y) + 0.35;
          marks.add(MK.lance, tx0, ty0, tz0, C.ice, LANCE_LIFE * 1.6, {
            size: 0.1,
            dx: wx(end.x),
            ty: space.topY(end.x, end.y) + 0.3,
            dz: wz(end.y),
            delay: RIME_LAND,
          });
        }
      }
      if (glacier && !lanceNow) {
        const t2 = { x: c.target.x + DX[c.dir], y: c.target.y + DY[c.dir] };
        if (
          events.some(
            (e) => (e.type === 'freeze' || e.type === 'tile') && e.at.x === t2.x && e.at.y === t2.y,
          )
        )
          lance(t2, 0.07);
      }
      // Rime onto open water: the frost ring forms on the new ice.
      for (const e of events) {
        if (e.type === 'tile' && e.to === 'ice' && e.cause === 'rime') {
          marks.add(MK.frost, wx(e.at.x), WATER_Y, wz(e.at.y), C.ice, 1.1, { size: 0.55 });
        }
      }
    }
  }

  /** Is this strike's blow big enough to wash the whole sky (a boss, a 5+ kill: feel7 B1)? */
  function bigBlow(events: readonly GameEvent[], c: Coord): boolean {
    for (const e of events) {
      if (e.type === 'damage' && e.at.x === c.x && e.at.y === c.y) {
        if ((units.get(e.unit)?.size ?? 1) > 1) return true;
        // Bolt hits for 3, so "3+" can't mean the base blow (every kill would wash). A big kill
        // is one past it: a shatter or Grounded-boosted kill (5+).
        if (e.amount >= 5 && e.hpAfter <= 0) return true;
      }
    }
    return false;
  }

  function playOne(
    e: GameEvent,
    b: BattleState | null,
    events: readonly GameEvent[],
    freezes: number,
  ): void {
    switch (e.type) {
      case 'cast':
        windup(e);
        return;
      case 'strike':
        strike(e.at, e.source, e.from, e.source === 'bolt' && bigBlow(events, e.at));
        return;
      case 'chain':
        chain(e);
        return;
      case 'siphonFed':
        siphon(e);
        return;
      case 'push':
        push(e, hurlSteps(events, e.unit));
        return;
      case 'bump':
        bump(e);
        return;
      case 'pushEdge':
        if (hurlNow) edgeSlam(e);
        return;
      case 'pushResisted':
        // fx11: braced or a boss, the hurl slams it where it stands as the wind's blow lands.
        if (hurlNow) {
          const { x, z } = unitCentre(e.unit, e.at);
          at(WIND_LAND, () => slamFx(x, floor(e.at) + 0.25, z, DX[e.dir], DY[e.dir]));
        }
        return;
      case 'fall':
        fall(e);
        return;
      case 'eaten':
        eaten(e);
        return;
      case 'mired': {
        const x = wx(e.at.x);
        const z = wz(e.at.y);
        splash(x, floor(e.at), z, false);
        return;
      }
      case 'death':
        death(e);
        return;
      case 'houseHit': {
        // sync10: at contact (fx/contact). An attacker's lead is already the group's `lead`.
        const d =
          e.cause === 'bump'
            ? (bumpFx.get(e.at.x + e.at.y * 64) ?? BUMP_CONTACT)
            : isLightning(e.cause)
              ? houseContact(e, events)
              : 0;
        if (d > 0) at(d, () => houseHit(e));
        else houseHit(e);
        return;
      }
      case 'freeze':
        freeze(e, freezes);
        return;
      case 'thaw':
        thaw(e);
        return;
      case 'tile':
        tile(e);
        return;
      case 'wet':
        overlays.wetTiles(e.tiles, 0.05);
        for (let i = 0; i < e.tiles.length; i++) {
          const t = e.tiles[i]!;
          at(i * 0.05, () => droplets(wx(t.x), space.floorY(t.x, t.y), wz(t.y), 3, 1.2));
        }
        return;
      case 'dry':
        overlays.dryTiles(e.tiles);
        for (const t of e.tiles)
          puff(wx(t.x), space.floorY(t.x, t.y), wz(t.y), 2, C.gale, 0.18, 0.2, 0.2);
        return;
      case 'almanacDraw':
        storm.setCard(e.card);
        if (b) overlays.setCard(e.card, b);
        return;
      case 'weather':
        storm.setCard(e.card);
        weather(e.card, b);
        return;
      case 'calm':
        return;
      case 'bossPhase':
        bossPhase(e);
        return;
      case 'surface':
        surface(e);
        return;
      case 'attack':
        attack(e);
        return;
      case 'damage':
        damage(e);
        return;
      default:
        return;
    }
  }

  function indexUnits(b: BattleState | null): void {
    if (!b) return;
    // Keep units that just died: their death events still need their footprint.
    for (const u of b.units) units.set(u.id, u);
  }

  const layer: FxLayer & { debug: FxDebug; warm(): void } = {
    /** Draw the warm-up instances again for a few frames (a new device, a scene re-entry). */
    warm() {
      warmFrames = WARM_FRAMES;
    },

    sync(state: GameState) {
      const b = state.battle;
      cues.length = 0;
      marks.clear();
      pulses.clear();
      lastCast = null;
      dimLeft = 0;
      chainFrom = new Map();
      dragged.clear();
      pushDir.clear();
      units = new Map();
      clearing = 0;
      if (!b) {
        storm.setCard(null);
        storm.snap();
        return;
      }
      indexUnits(b);
      if (space.sync(b)) storm.rebuildOcclusion(space);
      overlays.sync(b);
      storm.setCard(b.almanac.current);
      storm.snap();
      const boss = b.units.find((u) => u.size === 2 && u.phase === 2);
      storm.engine = boss ? 2 : 1;
    },

    play(events: readonly GameEvent[], state: GameState): number {
      const b = state.battle;
      indexUnits(b);
      shatterAt = null;
      const cast = lastCast;
      lastCast = null;
      hurlNow = cast?.ability === 'gust';
      lanceNow = cast?.ability === 'rime';
      if (cast && !events.some((e) => e.type === 'cast')) castImpact(cast, events, b);
      shatteredNow.clear();
      fellNow.clear();
      shatterLand.clear();
      // pushDir lives across this dispatch's groups (a push and its fall are often two beats);
      // sync clears it. pushSteps is this group's: a fall in a later group waits for none.
      pushSteps.clear();
      pushFx.clear();
      bumpFx.clear();
      for (const e of events) {
        if (e.type === 'thaw' && e.cause === 'shatter') shatteredNow.add(e.unit);
        else if (e.type === 'damage' && e.mods.includes('shatter')) {
          shatteredNow.add(e.unit);
          // sync10: the ice breaks at the blow's contact (fx/contact), a frame after a stroke.
          const c = e.source === 'attack' ? 0 : blowContact(e, events);
          shatterLand.set(e.unit, c > 0 && isLightning(e.source) ? c + 0.02 : c);
        } else if (e.type === 'fall') fellNow.add(e.unit);
        else if (e.type === 'push') {
          pushDir.set(e.unit, e.dir);
          const t = pushSteps.get(e.unit);
          pushSteps.set(
            e.unit,
            (t ?? 0) + pushStep(e.cause, t === undefined, hurlSteps(events, e.unit)),
          );
        }
      }
      // A melee attacker winds up first, a spitter's glob flies (fx/contact `attackLead`): the
      // blow's fx wait for it.
      let lead = 0;
      let freezes = 0;
      for (const e of events) {
        const order = freezes;
        if (lead > 0) at(lead, () => playOne(e, b, events, order));
        else playOne(e, b, events, order);
        if (e.type === 'freeze') freezes++;
        if (e.type === 'attack') lead = attackLead(e.intent);
      }
      if (events.some((e) => e.type === 'bossPhase')) storm.engine = 2;
      return groupDuration(events);
    },

    update(dt: number) {
      // impact7: a hit-stop on the board freezes the effects with it (sparks, bolts, cues).
      // The sky's flash (and its WCAG governor) keeps wall time: a frozen full-screen wash is noise.
      sky.update(dt);
      dt = impact.held(dt);
      clock += dt;
      let i = 0;
      while (i < cues.length) {
        const c = cues[i]!;
        if (c.at <= clock) {
          cues[i] = cues[cues.length - 1]!;
          cues.length--;
          c.run();
          continue;
        }
        i++;
      }
      storm.update(dt);
      bolts.update(dt);
      arcs.update(dt);
      overlays.update(dt, crackle);
      particles.update(dt);
      marks.update(dt);
      pulses.update(dt);
      dimLeft = Math.max(0, dimLeft - dt);
      mix.update(dt);
      clearing = Math.max(0, clearing - dt / 3.5);
    },

    render(frame: Frame) {
      // Lights: the board's, flashed by the sky, plus fx's charge lights.
      mix.flash = sky.value;
      mix.gloom =
        -0.6 * Math.sin(Math.min(1, clearing) * Math.PI) +
        // The wind-up's breath in: the sky dims ~15% and comes back with the strike.
        (dimLeft > 0 ? 0.45 * Math.sin((1 - dimLeft / dimLen) * Math.PI * 0.5) : 0);
      mix.begin(frame.lights);
      const cr = C.charge[0];
      const cg = C.charge[1];
      const cb = C.charge[2];
      for (let i = 0; i < bolts.size; i++) {
        const g = bolts.glow(i);
        if (g > 0.01)
          mix.add(bolts.x(i), bolts.y(i) + 0.4, bolts.z(i), cr * 6 * g, cg * 6 * g, cb * 6 * g, 3);
      }
      const al = arcs.light;
      if (al.strength > 0.01) {
        const s = 3 * al.strength;
        mix.add(al.x, al.y + 0.2, al.z, cr * s, cg * s, cb * s, 3.2);
      }
      overlays.bossLight(bossL);
      if (bossL.strength > 0.01) {
        const s = 4 * bossL.strength;
        mix.add(bossL.x, bossL.y, bossL.z, cr * s, cg * s, cb * s, 4.5);
      }
      // The Engine far out at sea: a faint charge glow under the horizon (the far corner).
      const eg = storm.engineGlow();
      if (eg > 0.01 && overlays.bossPhase === 0) {
        const fx = -space.width / 2 - 2.5;
        const fz = -space.height / 2 - 2.5;
        mix.add(fx, SEA_Y + 0.4, fz, cr * eg, cg * eg, cb * eg, 7);
      }
      pulses.each(addLight);
      frame.lights = mix.lights;

      glow.begin();
      soft.begin();
      sheen.begin();
      overlays.render(glow, soft, sheen);
      arcs.render(glow);
      particles.render(glow, soft);
      marks.render(glow, soft, sheen);
      if (warmFrames > 0) {
        warmFrames--;
        warmBatch(glow);
        warmBatch(soft);
        warmBatch(sheen);
      }
      sheen.draw(frame);
      glow.draw(frame);
      soft.draw(frame);
    },

    dispose() {
      removeEventListener('resize', rescale);
      offMotion();
      cues.length = 0;
      storm.destroy();
      bolts.destroy();
      glow.destroy();
      soft.destroy();
      sheen.destroy();
      cube.destroy?.();
    },

    debug: {
      get scale() {
        return scale;
      },
      forceScale(k: number | null) {
        forced = k;
        rescale();
      },
      stats: () => ({
        marks: marks.count,
        particles: particles.count,
        arcs: arcs.count,
        glow: glow.count,
        soft: soft.count,
        sheen: sheen.count,
      }),
      flashes: () => sky.onsets,
    },
  };
  return layer;
}

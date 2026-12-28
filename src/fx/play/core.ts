/**
 * `FxCore`: the one object the fx parts share. A value one part sets and another reads lives
 * here, grouped by the file that sets it; a value used by one file only stays local to it.
 */
import type { Renderer } from '@thunderclap-engine/engine/render';
import type { AbilityId, BattleState, Coord, Dir, GameEvent, Unit } from '../../rules/types';
import type { Arcs } from '../arcs';
import type { Bolts } from '../bolts';
import type { Rgb } from '../color';
import type { Batch } from '../draw';
import type { Flash } from '../flash';
import type { Jitter } from '../jitter';
import type { LightMix } from '../lights';
import type { Marks, Pulses } from '../marks';
import type { Overlays } from '../overlays';
import type { ParticleSpec, Particles } from '../particles';
import type { BoardSpace } from '../space';
import type { Storm } from '../storm';
import type { Cue } from './types';

export interface FxCore {
  // ---- index ----
  space: BoardSpace;
  sky: Flash;
  storm: Storm;
  bolts: Bolts;
  overlays: Overlays;
  marks: Marks;
  pulses: Pulses;
  /** Reduced motion (vfx7): no stars, swells, dims or racing streaks; paths and contacts stay. */
  still: boolean;
  offMotion: () => void;
  arcs: Arcs;
  mix: LightMix;
  particles: Particles;
  spec: ParticleSpec;
  jit: Jitter;
  cube: ReturnType<Renderer['createMesh']>;
  glow: Batch;
  soft: Batch;
  sheen: Batch;
  /**
   * Pre-warm (perf lane: 142–167 ms first-strike stalls). A pipeline is compiled at its first
   * draw, and fx's three batches are empty until the first effect, so the first bolt paid for
   * all three mid-play. For the first frames after load each batch draws one zero-size,
   * transparent instance: the pipelines compile behind the battle's load, and nothing shows.
   * The engine's own `Lightning` and `Weather` are warmed by the render core.
   */
  warmFrames: number;
  warmBatch: (b: Batch) => void;
  forced: number | null;
  scale: number;
  rescale: () => void;
  clock: number;
  cues: Cue[];
  at: (delay: number, run: () => void) => number;
  /** Units the Anchor's chain is dragging (push cause 'drag'), so their bump rattles too. */
  dragged: Set<string>;
  /** Where each unit is and what it is, from the last state seen. */
  units: Map<string, Unit>;
  /** The tile each chain last came from, by its end tile, for a Siphon's pull. */
  chainFrom: Map<number, Coord>;
  /** A "clearing" after Calm: the sun lifts for a moment. */
  clearing: number;
  /** feel27: the storm has broken over a won shore (0 or 1), and how far the light has come up. */
  dawn: number;
  dawnK: number;
  /** The hero's wind-up dims the sky a breath (feel7 B1): seconds left of it, and its length. */
  dimLeft: number;
  dimLen: number;
  /** The cast whose wind-up just played: the next beat is what it does (vfx7). */
  lastCast: { unit: string; ability: AbilityId; target: Coord; dir: Dir; from: Coord } | null;
  /** Where the last shatter burst this beat (Splinter's shards fly from there). */
  shatterAt: { x: number; y: number; z: number } | null;
  addLight: (
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    rad: number,
  ) => boolean;
  bossL: { x: number; y: number; z: number; strength: number };
  /** death7, per group: units a shatter killed; each unit's last shove direction. */
  shatteredNow: Set<string>;
  /** death7: units that fell this group; their death is the fall's far splash (`fall`). */
  fellNow: Set<string>;
  pushDir: Map<string, Dir>;
  /** This group's shoves: seconds of push slide per unit (the board's, for a fall's start). */
  pushSteps: Map<string, number>;
  /** fx8: seconds of push slide played so far this group, per unit (each step waits its turn). */
  pushFx: Map<string, number>;
  /** fx8: when each shattered unit's blow lands this group, seconds (its ice breaks then). */
  shatterLand: Map<string, number>;
  /** sync10: when each bump of this group meets its wall, by the tiles it joins (x + y·64). */
  bumpFx: Map<number, number>;
  /** fx11: this group is the effect of Gust's cast (a hurl) / Rime's (a lance). */
  hurlNow: boolean;
  lanceNow: boolean;
  crackle: {
    arc(ax: number, ay: number, az: number, bx: number, by: number, bz: number, life: number): void;
  };
  wx: (x: number) => number;
  wz: (y: number) => number;
  floor: (c: Coord) => number;
  n: (count: number, min?: number) => number;
  // ---- emitters ----
  sparks: (
    x: number,
    y: number,
    z: number,
    count: number,
    speed?: number,
    up?: number,
    k?: number,
  ) => void;
  puff: (
    x: number,
    y: number,
    z: number,
    count: number,
    c: Rgb,
    a: number,
    spread?: number,
    size?: number,
  ) => void;
  droplets: (x: number, y: number, z: number, count: number, speed: number, c?: Rgb) => void;
  ring: (x: number, y: number, z: number, radius: number, c: Rgb, a: number) => void;
  splash: (x: number, y: number, z: number, big: boolean) => void;
  shards: (x: number, y: number, z: number, count: number, out: number) => void;
  chips: (x: number, y: number, z: number, count: number, c: Rgb, speed: number) => void;
  galeStreak: (x: number, y: number, z: number, vx: number, vz: number, count: number) => void;
  unitCentre: (id: string, c: Coord) => { x: number; z: number; big: boolean };
  smoke: (x: number, y: number, z: number, count: number) => void;
  // ---- bolt ----
  strike: (c: Coord, source: string, from: Coord | null, big: boolean) => void;
  chain: (e: Extract<GameEvent, { type: 'chain' }>) => void;
  siphon: (e: Extract<GameEvent, { type: 'siphonFed' }>) => void;
  // ---- gust ----
  push: (e: Extract<GameEvent, { type: 'push' }>, steps: number) => void;
  slamFx: (x: number, y: number, z: number, dx: number, dz: number) => void;
  edgeSlam: (e: Extract<GameEvent, { type: 'pushEdge' }>) => void;
  bump: (e: Extract<GameEvent, { type: 'bump' }>) => void;
  // ---- deaths ----
  fall: (e: Extract<GameEvent, { type: 'fall' }>) => void;
  death: (e: Extract<GameEvent, { type: 'death' }>) => void;
  // ---- hits ----
  houseHit: (e: Extract<GameEvent, { type: 'houseHit' }>) => void;
  attack: (e: Extract<GameEvent, { type: 'attack' }>) => void;
  damage: (e: Extract<GameEvent, { type: 'damage' }>) => void;
  eaten: (e: Extract<GameEvent, { type: 'eaten' }>) => void;
  // ---- rime ----
  freeze: (e: Extract<GameEvent, { type: 'freeze' }>, order: number) => void;
  thaw: (e: Extract<GameEvent, { type: 'thaw' }>) => void;
  tile: (e: Extract<GameEvent, { type: 'tile' }>) => void;
  // ---- weather ----
  weather: (card: Extract<GameEvent, { type: 'weather' }>['card'], b: BattleState | null) => void;
  /** feel27: a battle won with no boss: the rain stops, the light warms, gold motes rise. */
  stormBreak: (b: BattleState | null) => void;
  // ---- boss ----
  bossPhase: (e: Extract<GameEvent, { type: 'bossPhase' }>) => void;
  surface: (e: Extract<GameEvent, { type: 'surface' }>) => void;
  // ---- cast ----
  windup: (e: Extract<GameEvent, { type: 'cast' }>) => void;
  castImpact: (
    c: NonNullable<{
      unit: string;
      ability: AbilityId;
      target: Coord;
      dir: Dir;
      from: Coord;
    } | null>,
    events: readonly GameEvent[],
    b: BattleState | null,
  ) => void;
  bigBlow: (events: readonly GameEvent[], c: Coord) => boolean;
  // ---- dispatch ----
  playOne: (
    e: GameEvent,
    b: BattleState | null,
    events: readonly GameEvent[],
    freezes: number,
  ) => void;
  indexUnits: (b: BattleState | null) => void;
}

/**
 * The ambient storm: engine `Weather` rain anchored on the board (the render spike's settings),
 * its strength and wind set by the Almanac's current card, distant sheet lightning, and the
 * Engine's faint glow out at sea. Rain lands on the tile tops through an occlusion map the
 * storm rebuilds when the board's shape changes.
 */
import { type PrecipLayer, Weather } from '@thunderclap-engine/engine/fx/weather';
import type { RenderCore, Renderer } from '@thunderclap-engine/engine/render';
import { onReducedMotion, prefersReducedMotion } from '../game/a11y';
import type { AlmanacCard } from '../rules/types';
import { C } from './color';
import { Flash } from './flash';
import { Jitter } from './jitter';
import { type BoardSpace, SEA_Y } from './space';

type Kind = AlmanacCard['kind'] | 'none';

const OCC_SCALE = 4;

/**
 * What each card asks of the sky: how much falls, wind, sheet lightning gap (s). The air tells
 * the truth about the Almanac (critic P2-7, look7): Rain is a slanted downpour with rings on the
 * water, a Gust drives streaks and torn leaves across the board the way it pushes, Frost is slow
 * snow, a Squall is the heaviest rain with debris and lightning that lights the board, Fog and
 * Calm are a low drifting mist. With no card (before the first draw, and the title's backdrop) it
 * is a steady storm rain.
 */
const SKY: Record<Kind, { rain: number; wind: number; gap: number }> = {
  none: { rain: 0.6, wind: 1, gap: 11 },
  rain: { rain: 1, wind: 1, gap: 9 },
  gust: { rain: 1, wind: 2.6, gap: 12 },
  frost: { rain: 1, wind: 0.6, gap: 16 },
  squall: { rain: 1, wind: 1.5, gap: 3.6 },
  fog: { rain: 1, wind: 0.3, gap: 18 },
  calm: { rain: 1, wind: 0.25, gap: 0 },
};

/**
 * The air falls only over the board (board4b): the volume is the 8x8 board's square (half-width 4,
 * centred on the anchor) and stays low, so no streak crosses the dark sea around it. Every kind
 * is a handful of layers in the one Weather drawable: one instanced indirect draw, pooled.
 */
const BOARD_R = 4;
const RAIN_H = 7;

type Rgb = [number, number, number];
const rgb = (c: ArrayLike<number>, k = 1): Rgb => [c[0]! * k, c[1]! * k, c[2]! * k];

/** Rain streaks: the bones of rain, gust and squall (thin so units and numbers stay clear). */
function streaks(count: number, alpha: number, speed = 13, wind = 0.3, length = 0.6): PrecipLayer {
  return {
    shape: 'streak',
    count,
    radius: BOARD_R,
    height: RAIN_H,
    speed,
    windFactor: wind,
    length,
    width: 0.024,
    color: rgb(C.gale),
    alpha,
  };
}
function splashes(count: number, alpha: number): PrecipLayer {
  return {
    shape: 'splash',
    count,
    radius: BOARD_R,
    height: 1,
    speed: 2.5,
    length: 0.17,
    color: rgb(C.gale),
    alpha,
  };
}
/** Torn leaves and twigs tumbling on the wind. */
function leaves(count: number, alpha: number, wind: number): PrecipLayer {
  return {
    shape: 'leaf',
    count,
    radius: BOARD_R,
    height: 3.5,
    speed: 1.1,
    windFactor: wind,
    length: 0.2,
    width: 0.1,
    color: rgb(C.moss, 2.4),
    alpha,
    flutter: 0.9,
  };
}
/** A low drifting mist: a few big, faint dust puffs hugging the board. */
function mist(count: number, alpha: number): PrecipLayer {
  return {
    shape: 'dust',
    count,
    radius: BOARD_R + 0.5,
    height: 1.4,
    speed: 0.25,
    windFactor: 0.6,
    length: 1.1,
    color: rgb(C.gale, 0.9),
    alpha,
  };
}

export function layersFor(kind: Kind): PrecipLayer[] {
  switch (kind) {
    case 'rain':
      return [streaks(1300, 0.42, 14, 0.35, 0.7), splashes(320, 0.65)];
    case 'gust':
      // Wind lines: long fast streaks that fly almost flat along the push, thin rain behind.
      return [
        streaks(320, 0.34, 2.2, 1.6, 1.0),
        streaks(420, 0.26, 11, 0.55, 0.5),
        leaves(110, 0.95, 1.4),
      ];
    case 'frost':
      return [
        {
          shape: 'flake',
          count: 850,
          radius: BOARD_R,
          height: RAIN_H,
          speed: 1.1,
          windFactor: 0.4,
          length: 0.1,
          width: 0.1,
          color: rgb(C.ice, 1.1),
          alpha: 0.9,
          flutter: 0.7,
        },
        streaks(160, 0.16, 7, 0.3, 0.3),
      ];
    case 'squall':
      return [
        streaks(1600, 0.46, 17, 0.5, 0.85),
        splashes(400, 0.7),
        leaves(60, 0.9, 1.2),
        mist(28, 0.05),
      ];
    case 'fog':
      return [mist(60, 0.07), streaks(220, 0.14, 6, 0.2, 0.25)];
    case 'calm':
      return [mist(40, 0.055)];
    default:
      return [streaks(1100, 0.36), splashes(220, 0.55)];
  }
}

export class Storm {
  readonly weather: Weather;
  private readonly renderer: Renderer;
  private occ: GPUTexture | null = null;
  private occData = new Uint8Array(0);
  private occW = 0;
  private occH = 0;
  /** Reduced motion: nothing falls (the storm sky stays as a still tint). */
  private still = prefersReducedMotion();
  private readonly offMotion: () => void;
  private kind: Kind = 'none';
  private windX = 2.2;
  private windZ = -1;
  private rain = SKY.none.rain;
  /** Extra rain on top of the card (a rain card's burst), easing back to 0. */
  private surge = 0;
  /** Rain held back (calm's clear), easing back to 0. */
  private hush = 0;
  private sheetIn = 3;
  private readonly sky: Flash;
  private readonly jit = new Jitter(4242);
  private time = 0;
  /** The Engine's glow at sea grows with the boss's waking (0 none, 1 phase 1, 2 phase 2). */
  engine = 1;
  /** Sheet lightning's strength (reduced motion lowers it further than the bolts' flash). */
  sheetScale = 1;

  constructor(core: RenderCore, renderer: Renderer, sky: Flash = new Flash()) {
    this.renderer = renderer;
    this.sky = sky;
    this.weather = new Weather(core, {
      layers: layersFor('none'),
      wind: [2.2, -1.0],
      occlusionHeight: SEA_Y,
      nearFade: 0,
      light: 0.75,
    });
    this.weather.anchor = [0, 0, 0];
    this.offMotion = onReducedMotion((on) => {
      this.still = on;
    });
  }

  /** The card in force (null before the first draw): sets the rain's target. */
  setCard(card: AlmanacCard | null): void {
    const kind: Kind = card ? card.kind : 'none';
    if (kind !== this.kind) this.weather.configure({ layers: layersFor(kind) });
    this.kind = kind;
    // A gust's wind blows the way the card pushes (rules y runs along world z).
    const d = card?.kind === 'gust' ? card.dir : null;
    const dx = d === 'E' ? 1 : d === 'W' ? -1 : 0;
    const dz = d === 'S' ? 1 : d === 'N' ? -1 : 0;
    this.windX = dx || dz ? dx * 2.4 : 2.2;
    this.windZ = dx || dz ? dz * 2.4 : -1;
  }

  /** The reduced-effects scale (budget.ts): fewer drops on a phone. */
  setScale(k: number): void {
    this.weather.density = k;
  }

  /** Snap the rain to the card's level (sync: no easing). */
  snap(): void {
    this.rain = SKY[this.kind].rain;
    this.surge = 0;
    this.hush = 0;
    this.applyWeather();
  }

  /** A rain card lands: the rain thickens for a few seconds. */
  burst(): void {
    this.surge = 0.8;
  }

  /** Calm: the rain eases away, then slowly returns. */
  clear(): void {
    this.hush = 1;
  }

  /**
   * Strike out at sea now (bossPhase, debug): one governed flash, no double pulse. `ambient`:
   * the sky's own far-off flicker, which yields to a blow that lands inside its gap (flash.ts).
   */
  sheetNow(peak = 0.4, ambient = false): void {
    this.sky.trigger(peak * this.sheetScale, 0.4, ambient);
  }

  /** Write the board's tile tops into the occlusion map, so rain stops on blocks. */
  rebuildOcclusion(space: BoardSpace): void {
    const w = space.width;
    const h = space.height;
    const device = this.renderer.device;
    if (!this.occ || w !== this.occW || h !== this.occH) {
      this.occ?.destroy();
      this.occ = device.createTexture({
        size: [w, h],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
        label: 'fx-weather-occlusion',
      });
      this.occData = new Uint8Array(w * h * 4);
      this.occW = w;
      this.occH = h;
      this.weather.setOcclusionMap({
        texture: this.occ,
        origin: [-w / 2, -h / 2],
        size: [w, h],
        decode: { scale: OCC_SCALE, offset: SEA_Y },
      });
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = space.kind(x, y);
        const top = k === 'chasm' ? SEA_Y : k === 'house' ? 0.84 : space.topY(x, y);
        const v = Math.max(0, Math.min(255, Math.round(((top - SEA_Y) / OCC_SCALE) * 255)));
        this.occData.fill(v, (y * w + x) * 4, (y * w + x) * 4 + 4);
      }
    // A row of 8 rgba8 texels is 32 bytes; writeTexture has no 256-byte row rule.
    device.queue.writeTexture({ texture: this.occ }, this.occData, { bytesPerRow: w * 4 }, [w, h]);
  }

  private applyWeather(): void {
    const sky = SKY[this.kind];
    const gust = this.kind === 'gust' ? 1 : 0;
    const flutter = gust ? 1 + 0.35 * Math.sin(this.time * 2.3) * Math.sin(this.time * 0.7) : 1;
    this.weather.wind[0] = this.windX * sky.wind * flutter;
    this.weather.wind[1] = this.windZ * sky.wind * flutter;
    const r = Math.max(0, this.rain + this.surge - this.hush * 1.2);
    this.weather.intensity = this.still ? 0 : Math.min(1, r);
    this.weather.active = !this.still && r > 0.01;
  }

  update(dt: number): void {
    this.time += dt;
    const sky = SKY[this.kind];
    // Eases to the card in about a second, so a new forecast reads while the Almanac flips.
    this.rain += (sky.rain - this.rain) * Math.min(1, dt * 1.6);
    this.surge = Math.max(0, this.surge - dt * 0.25);
    this.hush = Math.max(0, this.hush - dt * 0.22);
    this.applyWeather();
    this.weather.update(dt);

    // Sheet lightning: far off, no bolt, one soft lift of the whole sky (through the governor,
    // so it never adds a flash inside a strike's gap). Calm skies have none.
    this.sheetIn -= dt;
    if (this.sheetIn <= 0) {
      this.sheetIn = (sky.gap || 20) * this.jit.range(0.6, 1.4);
      if (sky.gap > 0)
        this.sheetNow(
          this.kind === 'squall' ? this.jit.range(0.3, 0.5) : this.jit.range(0.12, 0.3),
          true,
        );
    }
  }

  /** The Engine's glow out at sea: a slow charge breath, below the bloom threshold. */
  engineGlow(): number {
    if (this.engine <= 0) return 0;
    const breath = 0.6 + 0.4 * Math.sin(this.time * 0.9) * Math.sin(this.time * 0.37 + 1);
    return (this.engine >= 2 ? 1.6 : 0.55) * breath;
  }

  destroy(): void {
    this.offMotion();
    this.weather.destroy();
    this.occ?.destroy();
    this.occ = null;
  }
}

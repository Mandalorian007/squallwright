/**
 * The ambient storm: engine `Weather` rain anchored on the board (the render spike's settings),
 * its strength and wind set by the Almanac's current card, distant sheet lightning, and the
 * Engine's faint glow out at sea. Rain lands on the tile tops through an occlusion map the
 * storm rebuilds when the board's shape changes.
 */
import { Weather } from '@thunderclap-engine/engine/fx/weather';
import type { RenderCore, Renderer } from '@thunderclap-engine/engine/render';
import type { AlmanacCard } from '../rules/types';
import { C } from './color';
import { Flash } from './flash';
import { Jitter } from './jitter';
import { type BoardSpace, SEA_Y } from './space';

type Kind = AlmanacCard['kind'] | 'none';

const OCC_SCALE = 4;

/**
 * What each card asks of the sky: rain strength, wind, sheet lightning gap (s), sleet. The rain
 * tells the truth about the Almanac (critic P2-7): only Rain and Squall bring a downpour, a Gust
 * drives a thin rain sideways so the wind reads, Frost turns it to sleet, Fog leaves a mist of
 * drizzle, and Calm is dry. With no card (before the first draw, and the title's backdrop) it is a steady
 * storm rain.
 */
const SKY: Record<Kind, { rain: number; wind: number; gap: number; sleet: boolean }> = {
  none: { rain: 0.55, wind: 1, gap: 11, sleet: false },
  rain: { rain: 1, wind: 1, gap: 9, sleet: false },
  gust: { rain: 0.3, wind: 2.6, gap: 12, sleet: false },
  frost: { rain: 0.45, wind: 0.6, gap: 16, sleet: true },
  squall: { rain: 0.85, wind: 1.4, gap: 4.5, sleet: false },
  fog: { rain: 0.06, wind: 0.3, gap: 18, sleet: false },
  calm: { rain: 0, wind: 0.3, gap: 22, sleet: false },
};

/**
 * Rain falls only over the board (board4b): the volume is the 8x8 board's square (half-width 4,
 * centred on the anchor) and stays low, so no streak crosses the dark sea around it. Counts are
 * scaled to keep about the old density over the board itself.
 */
const BOARD_R = 4;
const RAIN_H = 7;

function rainLayers(sleet: boolean) {
  const gale: [number, number, number] = [C.gale[0], C.gale[1], C.gale[2]];
  const ice: [number, number, number] = [C.ice[0], C.ice[1], C.ice[2]];
  return sleet
    ? [
        {
          shape: 'flake' as const,
          count: 520,
          radius: BOARD_R,
          height: RAIN_H,
          speed: 2.6,
          windFactor: 0.5,
          length: 0.05,
          width: 0.05,
          color: ice,
          alpha: 0.55,
          flutter: 0.6,
        },
        {
          shape: 'streak' as const,
          count: 340,
          radius: BOARD_R,
          height: RAIN_H,
          speed: 9,
          windFactor: 0.3,
          length: 0.35,
          width: 0.016,
          color: ice,
          alpha: 0.25,
        },
      ]
    : [
        {
          shape: 'streak' as const,
          count: 1100,
          radius: BOARD_R,
          height: RAIN_H,
          speed: 13,
          windFactor: 0.3,
          length: 0.6,
          width: 0.018,
          color: gale,
          alpha: 0.3,
        },
        {
          shape: 'splash' as const,
          count: 200,
          radius: BOARD_R,
          height: 1,
          speed: 2.5,
          length: 0.16,
          color: gale,
          alpha: 0.5,
        },
      ];
}

export class Storm {
  readonly weather: Weather;
  private readonly renderer: Renderer;
  private occ: GPUTexture | null = null;
  private occData = new Uint8Array(0);
  private occW = 0;
  private occH = 0;
  private sleet = false;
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
      layers: rainLayers(false),
      wind: [2.2, -1.0],
      occlusionHeight: SEA_Y,
      nearFade: 0,
      light: 0.75,
    });
    this.weather.anchor = [0, 0, 0];
  }

  /** The card in force (null before the first draw): sets the rain's target. */
  setCard(card: AlmanacCard | null): void {
    const kind: Kind = card ? card.kind : 'none';
    this.kind = kind;
    const sky = SKY[kind];
    if (sky.sleet !== this.sleet) {
      this.sleet = sky.sleet;
      this.weather.configure({ layers: rainLayers(sky.sleet) });
    }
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

  /** Strike out at sea now (bossPhase, debug): one governed flash, no double pulse. */
  sheetNow(peak = 0.4): void {
    this.sky.trigger(peak * this.sheetScale, 0.4);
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
    this.weather.intensity = Math.min(1, r);
    this.weather.active = r > 0.01;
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
      this.sheetIn = sky.gap * this.jit.range(0.6, 1.4);
      if (sky.rain > 0) this.sheetNow(this.jit.range(0.12, 0.3));
    }
  }

  /** The Engine's glow out at sea: a slow charge breath, below the bloom threshold. */
  engineGlow(): number {
    if (this.engine <= 0) return 0;
    const breath = 0.6 + 0.4 * Math.sin(this.time * 0.9) * Math.sin(this.time * 0.37 + 1);
    return (this.engine >= 2 ? 1.6 : 0.55) * breath;
  }

  destroy(): void {
    this.weather.destroy();
    this.occ?.destroy();
    this.occ = null;
  }
}

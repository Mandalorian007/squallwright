/**
 * The storm ambience as numbers: which loops sound how loud under each Almanac card, how often
 * distant thunder rolls, and how dark the air is. Pure; `index.ts` ramps the loops to these.
 */
import type { WeatherKind } from '../rules/types';

export const AMB_LAYERS = ['rain', 'downpour', 'sea', 'wind', 'frost'] as const;
export type AmbLayer = (typeof AMB_LAYERS)[number];

export interface AmbienceMix {
  /** Loop gains, 0..1. */
  gains: Record<AmbLayer, number>;
  /** Distant thunder rolls per minute (0 for none). */
  thunderPerMinute: number;
  /** Lowpass cutoff on the ambience, Hz: low under fog, open otherwise. */
  cutoff: number;
}

/** Open air: the ambience lowpass when nothing muffles it. */
export const OPEN_CUTOFF = 16000;

/**
 * The mix for the card posted this turn (`null` before the first draw: a light rain). A wide
 * card (doubled by Calm) is louder, never quieter.
 */
export function ambienceMix(kind: WeatherKind | null, wide = false): AmbienceMix {
  const g: Record<AmbLayer, number> = { rain: 0, downpour: 0, sea: 0.5, wind: 0.15, frost: 0 };
  let thunderPerMinute = 1.5;
  let cutoff = OPEN_CUTOFF;
  switch (kind) {
    case null:
      g.rain = 0.45;
      break;
    case 'rain':
      g.rain = 0.75;
      g.downpour = 0.25;
      g.sea = 0.5;
      thunderPerMinute = 2.5;
      break;
    case 'gust':
      g.rain = 0.3;
      g.wind = 0.85;
      g.sea = 0.65;
      thunderPerMinute = 2;
      break;
    case 'frost':
      g.rain = 0.08;
      g.wind = 0.35;
      g.frost = 0.75;
      g.sea = 0.4;
      thunderPerMinute = 0.8;
      break;
    case 'squall':
      g.rain = 0.4;
      g.downpour = 0.85;
      g.wind = 0.5;
      g.sea = 0.7;
      thunderPerMinute = 7;
      break;
    case 'fog':
      g.rain = 0.2;
      g.wind = 0.08;
      g.sea = 0.75;
      thunderPerMinute = 0.6;
      cutoff = 900;
      break;
    case 'calm':
      g.rain = 0.12;
      g.wind = 0.05;
      g.sea = 0.4;
      thunderPerMinute = 0;
      break;
  }
  if (wide) {
    for (const k of AMB_LAYERS) if (g[k] > 0.1) g[k] = Math.min(1, g[k] * 1.25);
    thunderPerMinute *= 1.5;
  }
  return { gains: g, thunderPerMinute, cutoff };
}

/** Seconds until the next distant thunder, given a rate and a uniform 0..1 draw. Infinity at 0. */
export function nextThunderIn(perMinute: number, u: number): number {
  if (perMinute <= 0) return Number.POSITIVE_INFINITY;
  const mean = 60 / perMinute;
  // Exponential gaps, but never two rolls on top of each other.
  return Math.max(4, -Math.log(1 - Math.min(0.999, u)) * mean);
}

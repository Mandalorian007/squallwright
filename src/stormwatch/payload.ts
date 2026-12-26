/**
 * Event contract v1 (docs/hub.md, D-028): the three facts Squallwright sends to
 * Stormwatch, built by pure functions. No engine, clock or storage here: the reporter
 * (./reporter.ts) hands in the times.
 *
 * The hub's manifest is strict: an undeclared key gets the event rejected. So every payload is
 * built key by key, optional keys are left out (never `undefined`), and every number is whole
 * and clamped to the manifest's bounds (`LIMITS`). This is the one place the bounds live; the
 * hub manifest mirrors them.
 */
import { regionMap, type StoryRegionId } from '../content/registry';
import type { BattleState, Content, RunState } from '../rules/types';

export const EVENT = {
  runBegun: 'squallwright.run_begun',
  battleEnded: 'squallwright.battle_ended',
  runEnded: 'squallwright.run_ended',
} as const;

export type EventType = (typeof EVENT)[keyof typeof EVENT];

/** The manifest's bounds: `[min, max]` for ints, max length for strings. */
export const LIMITS = {
  turns: 99,
  housesLost: 99,
  glassLeft: 99,
  kills: 999,
  wrightsDown: 3,
  battlePlaySeconds: 86_400,
  id: 32,
  dailyDate: 10,
  regionsCleared: 4,
  battlesWon: 99,
  durationMs: 604_800_000,
  runPlaySeconds: 604_800,
  cores: 99,
} as const;

/**
 * The ids the hub manifest checks exactly (its `plausible`): each region and the boss UNIT of its
 * boss map (never the map id; the Engine phase still reports `maelstrom`). Pinned to the content
 * by payload.test.ts.
 */
export const REGION_BOSSES: Readonly<Record<StoryRegionId, string>> = regionMap((r) => r.hubBoss);

export type RunBegunPayload = Record<string, never>;

export interface BattleEndedPayload {
  won: boolean;
  turns: number;
  houses_lost: number;
  glass_left: number;
  kills: number;
  wrights_down: number;
  play_seconds: number;
  /** The battle's region id (absent on a battle with none). */
  region?: string;
  /** The boss's unit id, only on a boss (or the final) battle. */
  boss?: string;
  /** Only on the Daily Squall, and then true, with `daily_date`. */
  daily?: true;
  /** 'YYYY-MM-DD' (UTC), only with `daily`. */
  daily_date?: string;
}

export interface RunEndedPayload {
  won: boolean;
  regions_cleared: number;
  battles_won: number;
  glass_left: number;
  duration_ms: number;
  play_seconds: number;
  cores?: number;
}

export interface SquallwrightEvents {
  'squallwright.run_begun': RunBegunPayload;
  'squallwright.battle_ended': BattleEndedPayload;
  'squallwright.run_ended': RunEndedPayload;
}

/** A whole number in `[0, max]`; anything not finite is 0. */
export function clampInt(n: number | undefined | null, max: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return 0;
  return Math.min(Math.floor(n), max);
}

/** A non-empty id of at most `max` characters, or undefined (then the key is left out). */
function idOf(s: string | null | undefined, max: number): string | undefined {
  if (typeof s !== 'string' || s.length === 0) return undefined;
  return s.slice(0, max);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** What a finished battle was, in the game's words. */
export interface BattleFacts {
  won: boolean;
  turns: number;
  housesLost: number;
  glassLeft: number;
  kills: number;
  wrightsDown: number;
  playSeconds: number;
  region?: string | null;
  boss?: string | null;
  /** The Daily Squall's UTC date; null or absent for any other battle. */
  dailyDate?: string | null;
}

export function battleEndedPayload(f: BattleFacts): BattleEndedPayload {
  const p: BattleEndedPayload = {
    won: f.won === true,
    turns: clampInt(f.turns, LIMITS.turns),
    houses_lost: clampInt(f.housesLost, LIMITS.housesLost),
    glass_left: clampInt(f.glassLeft, LIMITS.glassLeft),
    kills: clampInt(f.kills, LIMITS.kills),
    wrights_down: clampInt(f.wrightsDown, LIMITS.wrightsDown),
    play_seconds: clampInt(f.playSeconds, LIMITS.battlePlaySeconds),
  };
  const region = idOf(f.region, LIMITS.id);
  if (region) p.region = region;
  // A boss is only ever sent with its region (the hub flags a boss without one).
  const boss = region ? idOf(f.boss, LIMITS.id) : undefined;
  if (boss) p.boss = boss;
  if (typeof f.dailyDate === 'string' && DATE.test(f.dailyDate)) {
    p.daily = true;
    p.daily_date = f.dailyDate;
  }
  return p;
}

/** Turns played: the turn the battle ended on, within its limit, at least 1 (as the daily's). */
export function turnsPlayed(b: Pick<BattleState, 'turn' | 'turnLimit'>): number {
  return Math.max(1, b.turnLimit > 0 ? Math.min(b.turn, b.turnLimit) : b.turn);
}

/** Houses hit at least once this battle (the daily's `houses - housesSaved`). */
export function housesLost(b: Pick<BattleState, 'tiles'>): number {
  return b.tiles.reduce((n, t) => n + (t.kind === 'house' && t.hits > 0 ? 1 : 0), 0);
}

/**
 * The boss of a boss or final battle: the first boss unit its map sets out (`dredger`,
 * `anchor`, `singer`; the final's `maelstrom`). Null on a regular battle or an unknown map.
 */
export function bossOf(
  b: Pick<BattleState, 'kind' | 'mapId'>,
  content: Pick<Content, 'maps' | 'units'>,
): string | null {
  if (b.kind === 'battle') return null;
  const map = content.maps[b.mapId];
  const unit = map?.units.find((u) => content.units[u.def]?.boss);
  return unit?.def ?? null;
}

/** A finished battle's facts, from its state. Pure. */
export function battleFacts(
  b: BattleState,
  extra: { playSeconds: number; boss?: string | null; dailyDate?: string | null },
): BattleFacts {
  return {
    won: b.phase === 'won',
    turns: turnsPlayed(b),
    housesLost: housesLost(b),
    glassLeft: b.glass,
    kills: b.stats.kills,
    wrightsDown: b.stats.wrightsDown,
    playSeconds: extra.playSeconds,
    region: b.regionId,
    boss: extra.boss ?? null,
    dailyDate: extra.dailyDate ?? null,
  };
}

/** What a finished run was, in the game's words. */
export interface RunFacts {
  won: boolean;
  regionsCleared: number;
  battlesWon: number;
  glassLeft: number;
  durationMs: number;
  playSeconds: number;
  cores?: number | null;
}

export function runEndedPayload(f: RunFacts): RunEndedPayload {
  const durationMs = clampInt(f.durationMs, LIMITS.durationMs);
  const p: RunEndedPayload = {
    won: f.won === true,
    regions_cleared: clampInt(f.regionsCleared, LIMITS.regionsCleared),
    battles_won: clampInt(f.battlesWon, LIMITS.battlesWon),
    glass_left: clampInt(f.glassLeft, LIMITS.glassLeft),
    duration_ms: durationMs,
    play_seconds: clampInt(f.playSeconds, LIMITS.runPlaySeconds),
  };
  if (typeof f.cores === 'number') p.cores = clampInt(f.cores, LIMITS.cores);
  return p;
}

/**
 * A run's end facts from its state. `won` only when the rules say so (`stage === 'won'`: the
 * Engine broken); an abandoned run counts as lost.
 */
export function runFacts(
  run: RunState,
  extra: { durationMs: number; playSeconds: number },
): RunFacts {
  return {
    won: run.stage === 'won',
    regionsCleared: run.regionsDone.length,
    battlesWon: run.totals.battlesWon,
    glassLeft: run.glass,
    durationMs: extra.durationMs,
    playSeconds: extra.playSeconds,
    cores: run.cores,
  };
}

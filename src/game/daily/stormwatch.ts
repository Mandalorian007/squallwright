// The Daily Squall's report to Stormwatch (D-006, D-028; docs/workstreams/hub.md, Event contract
// v1). A finished squall is a `squallwright.battle_ended` event with `daily: true` and the
// squall's UTC date, built by the one clamped builder in src/stormwatch/payload.ts.
//
// In the game the battle scene reports every battle, the daily included, through the
// Stormwatch reporter (src/stormwatch/reporter.ts, wired in main.ts), which builds the same
// payload from the battle state and guards "once". This file keeps the DailyResult form of it:
// `dailyPayload` (the dev daily scene and tests) and `reportDaily`, which is inert while
// `STORMWATCH_HUB_URL` is null or no emitter is given.

import { STORMWATCH_HUB_URL } from '../../stormwatch/config';
import { type BattleEndedPayload, battleEndedPayload, EVENT } from '../../stormwatch/payload';
import type { DailyResult } from './record';

/** The event type, agreed with the Stormwatch manifest. */
export const DAILY_EVENT = EVENT.battleEnded;

/** A daily's `battle_ended` payload: `daily` is always true and `daily_date` always set. */
export type DailyPayload = BattleEndedPayload & { daily: true; daily_date: string };

/** What src/stormwatch/ hands over when the hub is on: the client's `emit`. */
export type DailyEmit = (type: string, payload: DailyPayload) => void;

/** Facts the result does not hold: seconds played, and the battle's region (and boss). */
export interface DailyExtra {
  playSeconds?: number;
  region?: string | null;
  boss?: string | null;
}

export function dailyPayload(r: DailyResult, extra: DailyExtra = {}): DailyPayload {
  return battleEndedPayload({
    won: r.won,
    turns: r.turns,
    housesLost: r.houses - r.housesSaved,
    glassLeft: r.glass,
    kills: r.kills,
    wrightsDown: r.wrightsDown,
    playSeconds: extra.playSeconds ?? 0,
    region: extra.region ?? null,
    boss: extra.boss ?? null,
    dailyDate: r.date,
  }) as DailyPayload;
}

/**
 * Report a finished squall to Stormwatch. Does nothing, and returns false, while the hub URL is
 * null or no emitter is given; otherwise queues the event and returns true. Never throws.
 */
export function reportDaily(
  r: DailyResult,
  emit: DailyEmit | null,
  hubUrl: string | null = STORMWATCH_HUB_URL,
  extra: DailyExtra = {},
): boolean {
  if (hubUrl === null || emit === null) return false;
  try {
    emit(DAILY_EVENT, dailyPayload(r, extra));
    return true;
  } catch {
    return false;
  }
}

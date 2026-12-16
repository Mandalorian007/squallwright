// The Stormwatch hook for the Daily Squall (D-006, docs/research/stormwatch.md). Stormwatch
// receives facts, never rewards: a finished squall is a `squallwright.battle_ended` event with
// `daily: true` and the squall's UTC date.
//
// This file opens no connection and imports no network entry (only src/stormwatch/ may). It
// builds the payload and hands it to an emitter that src/stormwatch/ makes when the hub is on
// (`createEvents(...).emit`). While `STORMWATCH_HUB_URL` is null, which is how the game ships,
// `reportDaily` returns at once and nothing is built, stored or sent.

import { STORMWATCH_HUB_URL } from '../../stormwatch/config';
import type { DailyResult } from './record';

/** The event type, agreed with the Stormwatch manifest (to be registered; see the log). */
export const DAILY_EVENT = 'squallwright.battle_ended';

/** Strict payload (the hub rejects unknown keys): facts only, snake_case, under 4 KiB. */
export interface DailyPayload {
  won: boolean;
  turns: number;
  houses_lost: number;
  glass_left: number;
  daily: true;
  /** 'YYYY-MM-DD' (UTC): tells yesterday's squall sent late from today's. */
  daily_date: string;
}

/** What src/stormwatch/ hands over when the hub is on: the engine events client's `emit`. */
export type DailyEmit = (type: string, payload: DailyPayload) => void;

export function dailyPayload(r: DailyResult): DailyPayload {
  return {
    won: r.won,
    turns: r.turns,
    houses_lost: r.houses - r.housesSaved,
    glass_left: r.glass,
    daily: true,
    daily_date: r.date,
  };
}

/**
 * Report a finished squall to Stormwatch. Does nothing, and returns false, while the hub URL is
 * null or no emitter is given; otherwise queues the event (the engine's outbox sends it when it
 * can, offline included) and returns true. Never throws.
 */
export function reportDaily(
  r: DailyResult,
  emit: DailyEmit | null,
  hubUrl: string | null = STORMWATCH_HUB_URL,
): boolean {
  if (hubUrl === null || emit === null) return false;
  try {
    emit(DAILY_EVENT, dailyPayload(r));
    return true;
  } catch {
    return false;
  }
}

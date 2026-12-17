/**
 * What the game tells Stormwatch, at most once each way (D-028). The game calls the reporter at
 * three moments; it builds the payloads (./payload.ts) and hands them to the client's `emit`.
 *
 *   runBegun(run, previous)   a new run starts (never a resumed one). `previous` is the run it
 *                             replaces, if one was saved: a run abandoned after at least one
 *                             battle won is first reported as `run_ended` lost.
 *   battleEnded(key, ...)     a battle ends, won or lost, in a run or the Daily Squall.
 *   runEnded(run)             a run ends, won (the Engine broken) or lost.
 *
 * The callers keep dev runs, bots, situations and the tutorial battle away from it (main.ts):
 * the reporter itself only guards "once". Each battle and run has a local id (the `key` for a
 * battle, the run's seed for a run); what was sent is remembered under
 * `thunderclap:squallwright:sw-report`, so a reload never sends a fact twice. The engine's
 * outbox owns the event ids and keeps them through retries.
 *
 * Built only while Stormwatch is on (index.ts `createReporter` with an enabled client); with the
 * no-op client nothing here is stored. Never throws.
 */
import type { StorageLike } from '@thunderclap-engine/engine/save';
import type { BattleState, Content, RunState } from '../rules/types';
import type { StormwatchClient } from './client';
import {
  battleEndedPayload,
  battleFacts,
  bossOf,
  EVENT,
  runEndedPayload,
  runFacts,
} from './payload';

export const REPORT_KEY = 'thunderclap:squallwright:sw-report';

/** Ids remembered as sent; the oldest go first past this. */
const MAX_SENT = 200;
/** Open runs remembered (their start time and play so far). */
const MAX_RUNS = 8;

interface OpenRun {
  /** Wall clock ms when it began on this device. */
  at: number;
  /** Battle play seconds reported so far. */
  play: number;
}

interface ReportState {
  v: 1;
  sent: string[];
  runs: Record<string, OpenRun>;
}

export interface BattleEnd {
  /**
   * This battle's local id, stable across reloads: `battleKey` for a run's battle, `dailyKey`
   * for a squall.
   */
  key: string;
  battle: BattleState;
  /** The run it belongs to (its play time adds up there), or null (the daily). */
  run: RunState | null;
  /** Seconds the battle was played on this page (paused time left out). */
  playSeconds: number;
  /** The Daily Squall's UTC date, or null. */
  dailyDate?: string | null;
}

export interface Reporter {
  runBegun(run: RunState, previous?: RunState | null): void;
  battleEnded(end: BattleEnd): void;
  runEnded(run: RunState): void;
}

export interface ReporterOptions {
  sink: Pick<StormwatchClient, 'emit'>;
  /** Where the "sent" record lives; null keeps it for this page only. */
  storage: StorageLike | null;
  /** For the boss id of a boss battle. */
  content: Pick<Content, 'maps' | 'units'>;
  /** Wall clock, ms. */
  now: () => number;
}

/**
 * A run battle's local id, from the run as the rules settled it after the battle: the run's
 * seed, the battle's region and map, and how far the run had got (regions held, battles won).
 * Each battle of a run gets its own; the same battle seen again (a reload) gets the same.
 */
export function battleKey(
  run: Pick<RunState, 'seed' | 'regionsDone' | 'totals'>,
  battle: Pick<BattleState, 'regionId' | 'mapId'>,
): string {
  return `${run.seed}|${battle.regionId}|${battle.mapId}|${run.regionsDone.length}|${run.totals.battlesWon}`;
}

/** A daily attempt's local id. */
export function dailyKey(date: string, attempt: number): string {
  return `daily|${date}|${attempt}`;
}

/** Whether a run saved before a New run counts as abandoned (D-028: after at least one battle). */
export function abandoned(run: RunState | null | undefined): run is RunState {
  return !!run && run.stage !== 'won' && run.stage !== 'lost' && run.totals.battlesWon >= 1;
}

export function createReporter(opts: ReporterOptions): Reporter {
  const empty = (): ReportState => ({ v: 1, sent: [], runs: {} });
  const load = (): ReportState => {
    try {
      const raw = opts.storage?.getItem(REPORT_KEY);
      if (!raw) return empty();
      const s = JSON.parse(raw) as Partial<ReportState>;
      if (s?.v !== 1 || !Array.isArray(s.sent) || typeof s.runs !== 'object' || !s.runs) {
        return empty();
      }
      return { v: 1, sent: s.sent.filter((x) => typeof x === 'string'), runs: s.runs };
    } catch {
      return empty();
    }
  };
  let state = load();
  const store = () => {
    try {
      opts.storage?.setItem(REPORT_KEY, JSON.stringify(state));
    } catch {
      // Storage full or blocked: this page still remembers.
    }
  };
  const sent = (id: string) => state.sent.includes(id);
  const mark = (id: string) => {
    state.sent.push(id);
    if (state.sent.length > MAX_SENT) state.sent.splice(0, state.sent.length - MAX_SENT);
  };
  const emit = (type: string, payload: object) => {
    try {
      opts.sink.emit(type, payload as Record<string, unknown>);
    } catch {
      // The client never throws; a sink that does is not the game's problem.
    }
  };
  const now = () => {
    try {
      return opts.now();
    } catch {
      return 0;
    }
  };

  const endRun = (run: RunState) => {
    const id = `run-end|${run.seed}`;
    if (sent(id)) return;
    // Re-read: another tab may have sent it.
    state = load();
    if (sent(id)) return;
    const open = state.runs[run.seed];
    const durationMs = open ? Math.max(0, now() - open.at) : 0;
    const playSeconds = open?.play ?? 0;
    mark(id);
    delete state.runs[run.seed];
    store();
    emit(EVENT.runEnded, runEndedPayload(runFacts(run, { durationMs, playSeconds })));
  };

  return {
    runBegun(run, previous) {
      try {
        if (abandoned(previous) && previous.seed !== run.seed) endRun(previous);
        const id = `run-begun|${run.seed}`;
        state = load();
        if (sent(id)) return;
        mark(id);
        state.runs[run.seed] = { at: now(), play: 0 };
        const seeds = Object.keys(state.runs);
        for (const s of seeds.slice(0, Math.max(0, seeds.length - MAX_RUNS))) delete state.runs[s];
        store();
        emit(EVENT.runBegun, {});
      } catch {
        // Never the game's problem.
      }
    },
    battleEnded(end) {
      try {
        const id = `battle|${end.key}`;
        state = load();
        if (sent(id)) return;
        mark(id);
        const open = end.run ? state.runs[end.run.seed] : undefined;
        if (open) open.play += Math.max(0, Math.floor(end.playSeconds));
        store();
        const facts = battleFacts(end.battle, {
          playSeconds: end.playSeconds,
          boss: bossOf(end.battle, opts.content),
          dailyDate: end.dailyDate ?? null,
        });
        emit(EVENT.battleEnded, battleEndedPayload(facts));
      } catch {
        // Never the game's problem.
      }
    },
    runEnded(run) {
      try {
        if (run.stage !== 'won' && run.stage !== 'lost') return;
        endRun(run);
      } catch {
        // Never the game's problem.
      }
    },
  };
}

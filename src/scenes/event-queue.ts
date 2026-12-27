/**
 * The event queue (architecture §4, C11): the controller swaps in the new state at once; the view
 * lags behind, playing the events group by group, then settles with `sync(state)`.
 *
 *   for each beat (fx's beats(): one chain depth with its results, a step, a move...):
 *     d = max(layer.play(group, state) for each layer); wait d (0 when skipping)
 *   then sync(state) on every layer.
 *
 * Driven by the scene's fixed-step `update(dt)`; no timers, no promises, no allocation per tick
 * while idle. Skip drops what is left and settles at once, except the events `sync(state)` cannot
 * rebuild: the battle's end and what fills its result panel (`KEPT_ON_SKIP`), which every layer
 * still hears, in one beat, before the settle.
 */
import { beats } from '../fx/beats';
import type { GameEvent, GameState } from '../rules/types';

/** What the queue needs from a view layer (every C11 layer is one). */
export interface Player {
  play(events: readonly GameEvent[], state: GameState): number;
  sync(state: GameState): void;
  /**
   * flow23: seconds to wait before `group` plays, called once per group after the beats before it
   * have played out. The HUD holds "Your turn" here for the enemy turn's damage summary.
   */
  lead?(group: readonly GameEvent[], state: GameState): number;
}

/**
 * Split an ordered event list into the beats that play together: fx's `beats()` (D-021), so the
 * board, effects, HUD and sound share one grouping (a new beat at each chain depth, each bolt's
 * results in the beat of the arc that reached them).
 */
export function groupEvents(events: readonly GameEvent[]): GameEvent[][] {
  return together(beats(events));
}

/**
 * pace7 (feel7 E1): beats that read as one moment play as one. The Drowned walking to their next
 * places (each its own beat in `beats()`: one walk, then its new intent) all walk at once, and
 * the Drowned rising from their marks all rise at once. Each unit still moves in its own
 * sequence (render/playback queues a unit's steps), and attacks stay one beat each, so every
 * blow can still be watched.
 */
const TOGETHER: Partial<Record<GameEvent['type'], ReadonlySet<GameEvent['type']>>> = {
  // kit11 (D-033): spawns are marked every round, and the marks land in the last walk's beat;
  // they ride along so that walk still goes with the others.
  enemyMove: new Set<GameEvent['type']>(['enemyMove', 'intent', 'spawnMarked']),
  surface: new Set<GameEvent['type']>(['surface', 'spawnBlocked', 'intent']),
};

function moverOf(e: GameEvent): string | null {
  return e.type === 'enemyMove' || e.type === 'surface' ? e.unit : null;
}

export function together(groups: GameEvent[][]): GameEvent[][] {
  const out: GameEvent[][] = [];
  for (const g of groups) {
    const prev = out[out.length - 1];
    const lead = g[0]?.type;
    const ok = lead ? TOGETHER[lead] : undefined;
    if (
      prev &&
      ok &&
      prev[0]?.type === lead &&
      g.every((e) => ok.has(e.type)) &&
      prev.every((e) => ok.has(e.type))
    ) {
      // One unit's two walks stay two beats (its second walk starts where the first ended).
      const units = new Set(prev.map(moverOf));
      if (
        !g.some((e) => {
          const u = moverOf(e);
          return u !== null && units.has(u);
        })
      ) {
        prev.push(...g);
        continue;
      }
    }
    out.push(g);
  }
  return out;
}

/**
 * Events a skip must still deliver. A layer settles on the state with `sync`, but the battle's end
 * is an occasion, not a state: the HUD opens its result panel on `battleWon`/`battleLost` (with
 * the run's mending, `glassRestored`, and `coreGained`), and audio plays the end stinger. Dropped
 * with the rest of a skipped playback, the battle would end with no panel and no way on.
 */
export const KEPT_ON_SKIP: ReadonlySet<GameEvent['type']> = new Set<GameEvent['type']>([
  'battleWon',
  'battleLost',
  'glassRestored',
  'coreGained',
]);

export interface EventQueueOptions {
  /** Every group is played on each of these, in order. */
  players: readonly Player[];
  /** Called once the last group has finished and every layer has been synced. */
  onSettled?(state: GameState, skipped: boolean): void;
  /** Called when the queue starts playing after being idle. */
  onBusy?(busy: boolean): void;
  /** Called per group, before it plays (dev log, tests). */
  onGroup?(group: readonly GameEvent[], duration: number): void;
}

export class EventQueue {
  private groups: GameEvent[][] = [];
  private next = 0;
  private wait = 0;
  private state: GameState | null = null;
  private playing = false;
  private skipped = false;
  /** The index of the group whose lead has been asked for (each group is asked once). */
  private led = -1;

  constructor(private readonly opts: EventQueueOptions) {}

  /** True from `push` until the queue has settled. Game input is locked meanwhile. */
  get busy(): boolean {
    return this.playing;
  }

  /** Groups not yet started (for the probe). */
  get pending(): number {
    return this.groups.length - this.next;
  }

  /**
   * Queue a dispatch's events, and the state the view must settle on afterwards. A push while
   * busy appends (the settle state becomes the newest one). An empty list still settles, so a
   * silent action (none today) re-syncs the view.
   */
  push(events: readonly GameEvent[], state: GameState): void {
    for (const g of groupEvents(events)) this.groups.push(g);
    this.state = state;
    if (!this.playing) {
      this.playing = true;
      this.skipped = false;
      this.wait = 0;
      this.opts.onBusy?.(true);
    }
    // Start the first group in the same tick: input feedback must not wait a frame.
    this.pump();
  }

  /** Advance by `dt` seconds. */
  update(dt: number): void {
    if (!this.playing) return;
    this.wait -= dt;
    this.pump();
  }

  /**
   * Fast-forward: drop every remaining group and settle now. The dropped groups' `KEPT_ON_SKIP`
   * events still play, together as one last beat, on every layer (their durations are ignored).
   */
  skip(): void {
    if (!this.playing) return;
    this.skipped = true;
    const kept: GameEvent[] = [];
    for (let i = this.next; i < this.groups.length; i++) {
      for (const e of this.groups[i]!) if (KEPT_ON_SKIP.has(e.type)) kept.push(e);
    }
    this.next = this.groups.length;
    this.wait = 0;
    const state = this.state;
    if (kept.length && state) {
      for (const p of this.opts.players) p.play(kept, state);
      this.opts.onGroup?.(kept, 0);
    }
    this.pump();
  }

  /** Drop everything without settling (the scene is going away). */
  clear(): void {
    this.groups = [];
    this.next = 0;
    this.led = -1;
    this.wait = 0;
    this.state = null;
    if (this.playing) {
      this.playing = false;
      this.opts.onBusy?.(false);
    }
  }

  private pump(): void {
    const state = this.state;
    if (!state) return;
    // Zero-length groups (steps with no animation, flags) run back to back in one tick.
    while (this.wait <= 0 && this.next < this.groups.length) {
      if (this.led !== this.next) {
        this.led = this.next;
        let lead = 0;
        const g = this.groups[this.next]!;
        for (const p of this.opts.players) lead = Math.max(lead, p.lead?.(g, state) ?? 0);
        if (lead > 0) {
          this.wait += lead;
          continue;
        }
      }
      const g = this.groups[this.next++]!;
      let d = 0;
      for (const p of this.opts.players) d = Math.max(d, p.play(g, state) || 0);
      this.opts.onGroup?.(g, d);
      this.wait += d;
    }
    if (this.wait <= 0 && this.next >= this.groups.length) this.settle(state);
  }

  private settle(state: GameState): void {
    this.groups = [];
    this.next = 0;
    this.led = -1;
    this.wait = 0;
    for (const p of this.opts.players) p.sync(state);
    this.playing = false;
    const skipped = this.skipped;
    this.skipped = false;
    this.opts.onBusy?.(false);
    this.opts.onSettled?.(state, skipped);
  }
}

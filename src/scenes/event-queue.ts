/**
 * The event queue (architecture §4, C11): the controller swaps in the new state at once; the view
 * lags behind, playing the events group by group, then settles with `sync(state)`.
 *
 *   for each group (one chain depth, one wet batch, otherwise one event):
 *     d = max(layer.play(group, state) for each layer); wait d (0 when skipping)
 *   then sync(state) on every layer.
 *
 * Driven by the scene's fixed-step `update(dt)`; no timers, no promises, no allocation per tick
 * while idle. Skip drops what is left and settles at once.
 */
import type { GameEvent, GameState } from '../rules/types';

/** What the queue needs from a view layer (every C11 layer is one). */
export interface Player {
  play(events: readonly GameEvent[], state: GameState): number;
  sync(state: GameState): void;
}

/**
 * Split an ordered event list into the groups that play together: consecutive `chain` segments
 * of one depth form one group (all segments of a depth together, architecture §4); every other
 * event is its own group (a `wet` event already carries its whole batch).
 */
export function groupEvents(events: readonly GameEvent[]): GameEvent[][] {
  const groups: GameEvent[][] = [];
  let last: GameEvent[] | null = null;
  for (const e of events) {
    const prev = last?.[last.length - 1];
    if (last && e.type === 'chain' && prev?.type === 'chain' && prev.depth === e.depth) {
      last.push(e);
      continue;
    }
    last = [e];
    groups.push(last);
  }
  return groups;
}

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

  /** Fast-forward: drop every remaining group and settle now. */
  skip(): void {
    if (!this.playing) return;
    this.skipped = true;
    this.next = this.groups.length;
    this.wait = 0;
    this.pump();
  }

  /** Drop everything without settling (the scene is going away). */
  clear(): void {
    this.groups = [];
    this.next = 0;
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
    this.wait = 0;
    for (const p of this.opts.players) p.sync(state);
    this.playing = false;
    const skipped = this.skipped;
    this.skipped = false;
    this.opts.onBusy?.(false);
    this.opts.onSettled?.(state, skipped);
  }
}

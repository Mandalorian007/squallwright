/**
 * Which Drowned hits a previewed action averts, and which it adds (critic2 C13).
 *
 * The board's rings show the intents as they stand. While an action is previewed, the rules run
 * the end-turn forecast twice: on the board now and on the preview's own state (the same
 * `forecastTurn` the HUD's "end turn: houses hit 2 → 0" line uses). Per tile, `before` and
 * `after` count the Drowned attacks that land there. A ringed tile whose count drops is
 * (partly) averted, a tile the action newly exposes is added. Built once per preview, never per
 * frame.
 */
import { loadContent } from '../content';
import { createRules } from '../rules';
import type { GameState, Preview, RulesApi } from '../rules/types';

let rules: RulesApi | null = null;

/** Attacks per tile (row-major, `w` wide) in a forecast of `state`; false if it can't run. */
function countAttacks(state: GameState, w: number, h: number, out: Uint8Array): boolean {
  out.fill(0);
  try {
    rules ??= createRules(loadContent());
    const f = rules.forecastTurn(state);
    for (const e of f.events) {
      if (e.type !== 'attack') continue;
      for (const t of e.tiles) {
        if (t.x < 0 || t.y < 0 || t.x >= w || t.y >= h) continue;
        const i = t.y * w + t.x;
        out[i] = Math.min(255, out[i]! + 1);
      }
    }
    return true;
  } catch {
    // A stand-in state the real rules can't read (dev scenes, fakes): no diff, rings stay as is.
    return false;
  }
}

export class HitDiff {
  /** True while a preview's diff is live. */
  active = false;
  w = 0;
  h = 0;
  before = new Uint8Array(0);
  after = new Uint8Array(0);
  private base: GameState | null = null;
  private baseDone = false;

  /** The board's current state (on every sync and play); the next preview recounts it. */
  setState(state: GameState): void {
    this.base = state;
    this.baseDone = false;
    this.active = false;
  }

  /**
   * Diff the preview's state against the board now. Only an action previewed in the player
   * phase has a diff: the end-turn forecast itself (its state is past the Drowned) has none.
   */
  setPreview(p: Preview | null): void {
    this.active = false;
    const b = this.base?.battle;
    if (!p || !b || b.phase !== 'player' || p.state.battle?.phase !== 'player') return;
    const w = b.width;
    const h = b.height;
    if (this.w !== w || this.h !== h) {
      this.w = w;
      this.h = h;
      this.before = new Uint8Array(w * h);
      this.after = new Uint8Array(w * h);
      this.baseDone = false;
    }
    if (!this.baseDone) {
      if (!countAttacks(this.base!, w, h, this.before)) return;
      this.baseDone = true;
    }
    if (!countAttacks(p.state, w, h, this.after)) return;
    this.active = true;
  }

  /** How many fewer attacks land on (x, y) after the action (0 when none, or no diff). */
  averted(x: number, y: number): number {
    if (!this.active || x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    const i = y * this.w + x;
    return Math.max(0, this.before[i]! - this.after[i]!);
  }

  /** Every attack that lands on (x, y) now is stopped by the action. */
  cleared(x: number, y: number): boolean {
    if (!this.active || x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    const i = y * this.w + x;
    return this.before[i]! > 0 && this.after[i] === 0;
  }

  /** How many more attacks land on (x, y) after the action. */
  added(x: number, y: number): number {
    if (!this.active || x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    const i = y * this.w + x;
    return Math.max(0, this.after[i]! - this.before[i]!);
  }
}

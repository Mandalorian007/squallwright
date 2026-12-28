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
import type { GameEvent, GameState, Preview, RulesApi } from '../rules/types';
import { type HeroDown, heroDowns } from '../ui/outcome';

let rules: RulesApi | null = null;

/**
 * hint9 (critic8 P0): the heroes the end-turn forecast of `state` takes off the board (the wind
 * sliding one into a chasm, a Drowned's blow), where they stand in `state`. [] when it can't run.
 */
export function doomedHeroes(state: GameState | null): HeroDown[] {
  const b = state?.battle;
  if (!state || !b || b.phase !== 'player') return [];
  try {
    rules ??= createRules(loadContent());
    return heroDowns(b.units, rules.forecastTurn(state).events);
  } catch {
    return [];
  }
}

/**
 * truth15 (ITB critic: "Frost froze Wren without warning"): the heroes the end-turn forecast of
 * `state` freezes (a frost card icing the water they stand in), where they stand. The board warns
 * on them the way it warns of a Drowned's blow. [] when it can't run.
 */
export function frozenHeroes(state: GameState | null): { id: string; x: number; y: number }[] {
  const b = state?.battle;
  if (!state || !b || b.phase !== 'player') return [];
  try {
    rules ??= createRules(loadContent());
    const out: { id: string; x: number; y: number }[] = [];
    for (const e of rules.forecastTurn(state).events) {
      if (e.type !== 'freeze') continue;
      const u = b.units.find((v) => v.id === e.unit);
      if (u?.side === 'wright' && !u.frozen) out.push({ id: u.id, x: e.at.x, y: e.at.y });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * fix26d (preview honesty): what each hero loses in the end-turn forecast `events` of `state`,
 * read from the rules' own result: the damage that lands (a Rime-shielded or Choir-frozen hero
 * takes 0, a Bolt's shock or a slam counts), and all of its health when it is eaten or downed.
 * The board's hero plates show this, never the raw telegraph sum, so a plate's "pips at risk"
 * are what End turn then does.
 */
export function heroRisk(state: GameState, events: readonly GameEvent[]): Map<string, number> {
  const out = new Map<string, number>();
  const units = state.battle?.units ?? [];
  const hp = (id: string) => units.find((u) => u.id === id && u.side === 'wright')?.hp;
  for (const e of events) {
    if (e.type === 'step' && e.step === 'roundEnd') break;
    if (!('unit' in e)) continue;
    const h = hp(e.unit);
    if (h === undefined) continue;
    if (e.type === 'damage' && e.amount > 0) out.set(e.unit, (out.get(e.unit) ?? 0) + e.amount);
    else if (e.type === 'eaten' || e.type === 'wrightDown')
      out.set(e.unit, Math.max(out.get(e.unit) ?? 0, h));
  }
  return out;
}

/** Attacks per tile (row-major, `w` wide) in a forecast of `state`; null if it can't run. */
function countAttacks(
  state: GameState,
  w: number,
  h: number,
  out: Uint8Array,
): readonly GameEvent[] | null {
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
    return f.events;
  } catch {
    // A stand-in state the real rules can't read (dev scenes, fakes): no diff, rings stay as is.
    return null;
  }
}

/** Why a shown intent won't land: the weather freezes its Drowned first, or it is gone first. */
export type StopCause = 'frozen' | 'gone';

/** Drowned with an intent now that the end-turn forecast of `state` never lets attack. */
export function stoppedUnits(state: GameState | null): Map<string, StopCause> {
  const out = new Map<string, StopCause>();
  const b = state?.battle;
  if (!state || !b || b.phase !== 'player') return out;
  try {
    rules ??= createRules(loadContent());
    const f = rules.forecastTurn(state);
    const acted = new Set<string>();
    const iced = new Set<string>();
    for (const e of f.events) {
      if (e.type === 'attack') acted.add(e.unit);
      else if (e.type === 'attackSkipped') iced.add(e.unit);
    }
    // A Drowned that surfaces this turn has no intent yet; only the ones showing one count.
    for (const u of b.units) {
      if (u.side !== 'drowned' || !u.intent || u.frozen || u.hp <= 0) continue;
      if (!acted.has(u.id)) out.set(u.id, iced.has(u.id) ? 'frozen' : 'gone');
    }
  } catch {
    // A stand-in state the real rules can't read: nothing is stopped.
  }
  return out;
}

/**
 * skip12 (critic11 P0): the Drowned whose attack the previewed action cancels, the "❄ skips" the
 * board shows. Read from the forecast of the action's own state, never from its `freeze` events:
 * the lance freezes its target and shatters it at once (it thaws, R-4.4k), so a boss hit by the
 * lance still attacks, and so does a wake unit a Splinter shard or the weather shatters before
 * the Drowned act. A unit counts when the forecast after the action has it skip its attack, the
 * action left it frozen, and it was not frozen before (a frost card's freeze during the turn is
 * the forecast's own `stoppedUnits` 'frozen', drawn the same way, not this action's doing).
 */
export function actionSkips(
  before: GameState,
  after: GameState,
  forecast: readonly GameEvent[],
): string[] {
  const was = new Set<string>();
  for (const u of before.battle?.units ?? []) if (u.frozen || u.mired) was.add(u.id);
  const frozen = new Set<string>();
  for (const u of after.battle?.units ?? []) {
    // bossfeel15: a Dredger jammed by lightning (`mired`) skips its dig as a frozen unit would.
    if (u.side === 'drowned' && (u.frozen || u.mired) && u.intent && !was.has(u.id))
      frozen.add(u.id);
  }
  const out: string[] = [];
  for (const e of forecast) {
    if (e.type === 'attackSkipped' && frozen.has(e.unit) && !out.includes(e.unit)) out.push(e.unit);
  }
  return out;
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
  private stops: Map<string, StopCause> | null = null;
  private dooms: HeroDown[] | null = null;
  private chills: { id: string; x: number; y: number }[] | null = null;
  /** fix26d: the base forecast's hero losses (`heroRisk`), once per state; null: can't run. */
  private riskNow: Map<string, number> | null | undefined;
  /** fix26d: the hero losses after the previewed action, while its diff is live. */
  private riskAfter: Map<string, number> | null = null;
  /**
   * hint9: the heroes the end-turn forecast after the previewed action takes, where they stand
   * after it (a hinted move onto a wind stripe by a chasm). [] with no live diff.
   */
  doomedAfter: HeroDown[] = [];
  /** skip12: the Drowned the previewed action stops from attacking (`actionSkips`). */
  skips: string[] = [];

  /** The board's current state (on every sync and play); the next preview recounts it. */
  setState(state: GameState): void {
    this.base = state;
    this.baseDone = false;
    this.active = false;
    this.stops = null;
    this.dooms = null;
    this.chills = null;
    this.riskNow = undefined;
    this.riskAfter = null;
    this.doomedAfter = [];
    this.skips = [];
  }

  /**
   * fix26d (preview honesty): what each hero would lose if the turn ended as shown: after the
   * previewed action while one is live (an end-turn preview's own events already carry every
   * loss, so none on top), else on the board now. Read from `forecastTurn`, the same pure
   * resolution End turn runs. null when the rules can't read the state (dev fakes): the board
   * then falls back to the telegraphs.
   */
  heroRisk(): ReadonlyMap<string, number> | null {
    if (this.active) return this.riskAfter;
    if (this.riskNow === undefined) {
      const s = this.base;
      this.riskNow = null;
      if (s?.battle?.phase === 'player') {
        try {
          rules ??= createRules(loadContent());
          this.riskNow = heroRisk(s, rules.forecastTurn(s).events);
        } catch {
          this.riskNow = null;
        }
      }
    }
    return this.riskNow;
  }

  /** truth15: heroes ending the turn now would see frozen by the weather. Once per state. */
  chilled(): readonly { id: string; x: number; y: number }[] {
    this.chills ??= frozenHeroes(this.base);
    return this.chills;
  }

  /** hint9: heroes ending the turn now would lose (the board's danger chips). Once per state. */
  doomed(): readonly HeroDown[] {
    this.dooms ??= doomedHeroes(this.base);
    return this.dooms;
  }

  /**
   * Polish5 (critic5 #2): the Drowned that show an intent now but never act on it if the turn
   * ends as it stands: the end-turn forecast (the same one End turn's "Houses safe" reads) has
   * the weather freeze, shove or kill them first. Their intent draws dim, with no red diamond,
   * so the board never shouts a hit the forecast says won't land. Counted once per state.
   */
  stopped(): ReadonlyMap<string, StopCause> {
    if (this.stops) return this.stops;
    this.stops = stoppedUnits(this.base);
    return this.stops;
  }

  /**
   * Diff the preview's state against the board now. Only an action previewed in the player
   * phase has a diff: the end-turn forecast itself (its state is past the Drowned) has none.
   */
  setPreview(p: Preview | null): void {
    this.active = false;
    this.riskAfter = null;
    this.doomedAfter = [];
    this.skips = [];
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
    const ev = countAttacks(p.state, w, h, this.after);
    if (!ev) return;
    this.active = true;
    // Only an action's preview: the end-turn forecast (its events step through the phases) ends
    // in next turn's state, whose forecast names the turn after (a second FALLS!, on Osric).
    // fix26d: its own events show every hero loss, so the plates add no risk on top.
    if (p.events.some((e) => e.type === 'step')) {
      this.riskAfter = new Map();
      return;
    }
    this.riskAfter = heroRisk(p.state, ev);
    const units = p.state.battle?.units ?? [];
    this.doomedAfter = heroDowns(units, ev);
    this.skips = actionSkips(this.base!, p.state, ev);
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

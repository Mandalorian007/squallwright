/**
 * Board event playback (architecture §4). `play` turns a group of events into tweens on the view
 * models and returns the group's length in seconds; `update` advances them. Events of one group
 * play together, except that one unit's steps (a slide is several pushes) play in sequence.
 * `sync` (in index.ts) cancels everything and snaps to the state.
 *
 * Lightning (`strike`, `chain`) and weather belong to fx; the board returns 0 for them.
 */
import { blow } from '../audio/blows';
import { sting } from '../audio/stings';
import { t } from '../content/copy';
import {
  ATTACK_LEAD,
  attackLead,
  BUMP_CONTACT,
  blowContact,
  HURL_CONTACT,
  HURL_SLAM_DUR,
  houseContact,
  isLightning,
  RIME_LAND,
  STRIKE_LAND,
} from '../fx/contact';
import { HOUSE_BEAT, hurlSteps, isHurl, PUSH_TILE, pushStep, shoveLean } from '../fx/durations';
import { WRIGHT_PALETTE } from '../game/palette';
import { DX, DY } from '../rules/geom';
import type { AbilityId, Coord, GameEvent, GameState, Unit, UnitId } from '../rules/types';
import { WRIGHT_NAME } from '../ui/words';
import { HEX, lin3 } from './colors';
import { type Floaters, POP_STAGGER } from './floaters';
import { type HitSpec, hitStopMs, Impact, type ImpactColour, MAX_HOLD } from './impact';
import type { BoardQuery } from './intents';
import { intentTiles } from './intents';
import { SEA_Y } from './layout';
import { type BoardModel, copyUnit, newUnitView, type TileView, type UnitView } from './model';
import { BOSS_KINDS } from './units/kinds';

const TIMING_BUMP = 0.2;

/**
 * The shortest hit-stop, seconds (impact7: every damaging hit, bump and shatter stops the clock,
 * scaled by `hitStopMs`; a group's stops sum to at most `MAX_HOLD`). The board and fx clocks
 * hold together (impact.ts); the group's length grows by the same.
 */
export const HIT_STOP = 0.05;
/** The most impacts one group schedules (a chain that hits eight doesn't stall). */
const MAX_PENDING = 12;

/**
 * sync10: when each blow lands lives in fx/contact (one contact time per blow, shared with the
 * fx and audio). Lightning lands as its stroke reaches the ground; a bump's lurch meets its wall
 * at its sine peak (`TIMING_BUMP / 2`).
 */
export { ATTACK_LEAD, BUMP_CONTACT, STRIKE_LAND };

/** Knockback (feel7 A5): ease-out-back overshoot and the landing's micro-stop, ms. */
const BACK = 1.25;
const LAND_STOP = 40;

/** A scheduled impact: when (playback clock), the blow, and how loud. */
interface Pending {
  t: number;
  spec: HitSpec;
  colour: ImpactColour | null;
  /**
   * 0 full hit; 1 flash + squash only (+ the kill's 30 ms); 2 a bare stop of `ms`; 3 a bare kick
   * of `ms` px; 4 (bossfeel15) a camera push-in of `ms` on tile `dir`.
   */
  mode: 0 | 1 | 2 | 3 | 4 | 5;
  ms: number;
  dir: { x: number; y: number };
}
/** The selection hop: height (tiles) and length (s). */
const HOP_H = 0.28;
const HOP_T = 0.26;
/** The idle bob on wrights: height (tiles) and rate (rad/s). */
const BOB_H = 0.035;
const BOB_W = 3.2;
/**
 * Every enemy turn waits at least this long for its ribbon to read (queue seconds; pace7 / feel7
 * E1: 0.7 → 0.45, the HUD strip keeps the words up for the rest of the turn).
 */
export const RIBBON_HOLD = 0.45;
/** pace7 (feel7 E1, E4): the turn ribbons' sweeps, ms. "Your turn" is quick; input never waits on it. */
export const RIBBON_MS = { you: 600, foe: 800 } as const;

/** Pop height over a unit's tile, world units: wrights stand taller than a 1-tile Drowned. */
function headOf(u: UnitView): number {
  return u.size > 1 ? 2 : u.side === 'wright' ? 1.35 : 1.05;
}

/**
 * death7 (feel7 C1/C3): how long each death takes, seconds. Sunk: slump, whirl and sink;
 * shattered: gone two frames after the white flash (the ice chunks take over); blown off: a
 * tumbling arc off the board into the sea; a boss: the 1.0 s collapse (bossfeel15).
 */
/**
 * A boss: two-tile, or one of the size-1 region bosses (the Dredger and kin), by def. death7: the
 * big stop and the collapse were keyed on size alone, so the mill-dam Dredger died like a beetle.
 */
export function isBossUnit(u: { size: number; def: string }): boolean {
  return u.size > 1 || (BOSS_KINDS as readonly string[]).includes(u.def);
}

// bossfeel15: the boss collapse 1.4 -> 1.0 s, so the whole set-piece (blow, fall, banner, on to
// the reward) fits in about two seconds.
export const DEATH = { sunk: 0.5, shatter: 0.05, blown: 0.7, boss: 1.0 } as const;
/**
 * hook28 (signature moments): the first Drowned the player sends over an edge or into a chasm in
 * a battle, and the first frozen one the player shatters, each get a short slow-down (wall ms at
 * `SIG_SLOW_K` speed), a camera push-in and their own sting. Once per battle each. Reduced
 * motion keeps the word and the sound and drops the slow-down and the push.
 */
// fix29b (panel23e-a: "the slow-down isn't felt"): longer and slower, and its wall time is no
// longer clipped by MAX_HOLD (the queue settled, and the settle's sync cut the slow short).
export const SIG_SLOW_MS = 600;
export const SIG_SLOW_K = 0.25;
export const SIG_PUSH_MS = 760;
/** bossfeel15: the boss-fall camera push-in, ms (in, hold, then back). */
const BOSS_PUSH_MS = 1300;
/** bossfeel15: combo scaling: the extra stop per further kill in one action, ms, and its cap. */
const COMBO_STOP_MS = 20;
const COMBO_STEPS = 3;
/**
 * depth24 (chain-kill peak): the second kill of one of the player's actions, or a kill by a push
 * into another unit or by the weather, freezes the frame this long, kicks this hard and nudges
 * the camera in for this long. Words only under reduced motion (impactAt and pushAt do nothing).
 */
const PEAK_STOP_MS = 120;
const PEAK_KICK_PX = 7;
const PEAK_PUSH_MS = 450;
/**
 * feel27 (the finisher): the kill that clears the shore is the battle's biggest blow. It holds
 * the frame longest (MAX_HOLD still caps it), kicks hardest short of a boss, and the camera
 * pushes in on it and stays in while the storm breaks. Words only under reduced motion.
 */
export const FINISH_STOP_MS = 200;
const FINISH_KICK_PX = 10;
const FINISH_PUSH_MS = 1500;
/**
 * feel27 (the storm breaks): a battle won with no boss. The beat the queue waits for, s; the
 * gold ribbon's time on the stage, ms; and the heroes' cheer (two hops, each wright a step
 * after the last).
 */
export const WIN_BEAT = 0.5;
export const WIN_RIBBON_MS = 1250;
const CHEER_T = 0.62;
const CHEER_H = 0.3;
const CHEER_STEP = 0.09;
/** How a death plays (`Anim.ax` of a 'die'). */
const SUNK = 0;
const SHATTERED = 1;
const BOSS_DOWN = 2;
/*
 * feel7 C2: a melee attacker's wind-up (fx/contact `ATTACK_LEAD`). It rears, then lunges; the
 * blow lands that far into its beat. Inside the beat, not added to it: the house shake is
 * shortened by the same, so pace7's enemy-turn budget holds.
 */
/** The lunge's reach and its rear-back, tiles; the return after the blow, s. */
const LUNGE = 0.28;
const REAR = 0.07;
const LUNGE_BACK = 0.14;
/** The wind-up tell on the attacker: a hot ember flash (linear RGB), ms. */
const TELL: readonly [number, number, number] = [1, 0.28, 0.08];
const TELL_MS = 200;
/** The boss's collapse: kicks at these offsets (s) after it starts, px (feel7 C3). */
const BOSS_KICKS = [0.18, 0.36] as const;
const BOSS_KICK_PX = 6;
/** How far the boss sinks, tiles. */
const BOSS_SINK = 1.2;

/**
 * ally8: a hero going down is a beat of its own, never a quiet vanish. The world holds
 * (`HERO_DOWN_STOP_MS`, a hit-stop; none under reduced motion), the screen kicks, and the hero's
 * name drops over where they went, in their colour ("HESPER DOWN"); the group lasts at least
 * `HERO_DOWN_BEAT` from that moment so the HUD card's shake-and-grey plays out.
 */
export const HERO_DOWN_BEAT = 0.6;
const HERO_DOWN_STOP_MS = 180;
/** boss18: a jam's word (DIG STOPPED!, STUCK! NO DIG) holds its group this long to be read. */
const JAM_BEAT = 0.55;
const HERO_DOWN_KICK_PX = 7;

/** "HESPER DOWN": the hero-down callout's word. */
export function heroDownWord(id: UnitId): string {
  const name = (WRIGHT_NAME as Readonly<Record<string, string>>)[id] ?? id;
  return t('juice.heroDown', { name: name.toUpperCase() });
}

/** Words the board shouts. fix25b: every one is copy (`juice.*`), so a locale translates it. */
export const JUICE_WORDS = {
  get sunk(): string {
    return t('juice.sunk');
  },
  /** beat9 (critic8 P1): a Drowned killed by lightning (Bolt, a squall, the Engine). */
  get zapped(): string {
    return t('juice.zapped');
  },
  /** beat9: a frozen Drowned broken by the blow that killed it. */
  get shattered(): string {
    return t('juice.shattered');
  },
  /** label10 (critic9 P0): killed by Rime's frost bite. */
  get frozen(): string {
    return t('juice.frozen');
  },
  /** label10: killed by Gust's or Draft's blow. */
  get blown(): string {
    return t('juice.blown');
  },
  /** label10: killed by a bump (or a Drowned's claws, on land). */
  get smashed(): string {
    return t('juice.smashed');
  },
  /** label10: eaten by the Maelstrom. */
  get swallowed(): string {
    return t('juice.swallowed');
  },
  /** beat9: aimed-at houses that all came through (one callout for the lot). */
  savedMany: (n: number) => t('juice.savedMany', { n }),
  /** beat9: the small mark on each of them. */
  get safe(): string {
    return t('juice.safe');
  },
  /** hook28: the first Drowned of a battle the player sends over an edge. */
  get overEdge(): string {
    return t('hook.moment.overEdge');
  },
  /** feel27: the battle is won and the town stands: the gold ribbon. */
  get townSafe(): string {
    return t('juice.townSafe');
  },
  /** depth24: the peak's words come from copy ("DOUBLE!", "CHAIN ×3"). */
  get combo(): string {
    return t('peak.double');
  },
  get saved(): string {
    return t('juice.saved');
  },
  get bump(): string {
    return t('juice.bump');
  },
  /** fx8: a frozen Drowned's ice broken by a blow (rules: +2 damage). */
  get shatter(): string {
    return t('juice.shatter');
  },
  /** fx8: blown off the board or into a chasm (never SUNK!: it fell). */
  get fell(): string {
    return t('juice.fell');
  },
  /** fx11 (kit11 hurl): a hurled Drowned slams into the storm wall, a rock, a house, a boss. */
  get slammed(): string {
    return t('juice.slammed');
  },
  /** fx11: a hurled Drowned hits another unit: both take the slam ("billiards"). */
  get carom(): string {
    return t('juice.carom');
  },
  /** fx11 (kit11 lance): each Drowned in the lance's wake freezes (it skips its attack). */
  get frozenWake(): string {
    return t('juice.frozenWake');
  },
  /** boss18: Bolt jams the Dredger in the mud: its dig this turn is stopped. */
  get digStopped(): string {
    return t('juice.digStopped');
  },
  /** boss18: the jammed Dredger's enemy turn: it skips its dig. */
  get stuck(): string {
    return t('juice.stuck');
  },
  get yourTurn(): string {
    return t('juice.yourTurn');
  },
  get theirTurn(): string {
    return t('juice.theirTurn');
  },
};

/**
 * beat9 (critic8 P1), label10 (critic9 P0): how a Drowned died, for its callout. The word names
 * the actual cause (every Rime and Gust kill on dry grass read "SUNK!" before): lightning zaps, a
 * shattering blow shatters, Rime's bite freezes, Gust and Draft blow it away, a bump smashes it, a
 * shove off the board or into a chasm is a fall, the Maelstrom swallows. Only a death in the water
 * with no other cause (a Drowned's claws, a blocked spawn) sinks; on land those smash.
 */
export type DeathCause =
  'zapped' | 'shattered' | 'fell' | 'frozen' | 'blown' | 'smashed' | 'swallowed' | 'sunk';

/** The cause of a Drowned's death from what killed it this action. */
export function deathCause(o: {
  fell: boolean;
  shattered: boolean;
  source: string | null | undefined;
  /** Eaten by the Maelstrom's mouth. */
  eaten?: boolean;
  /** It died on a water tile. */
  water?: boolean;
}): DeathCause {
  if (o.fell) return 'fell';
  if (o.eaten) return 'swallowed';
  if (o.shattered) return 'shattered';
  switch (o.source) {
    case 'bolt':
    case 'squall':
    case 'engine':
      return 'zapped';
    case 'rime':
      return 'frozen';
    case 'gust':
    case 'draft':
      return 'blown';
    case 'bump':
      return 'smashed';
    case 'shards':
      return 'shattered';
    default:
      return o.water ? 'sunk' : 'smashed';
  }
}

/** The callout a death gets by its cause: the pop kind (its colour) and the word. */
export function deathCallout(c: DeathCause): { kind: 'sunk' | 'shatter' | 'fell'; word: string } {
  switch (c) {
    case 'zapped':
      return { kind: 'sunk', word: JUICE_WORDS.zapped };
    case 'shattered':
      return { kind: 'shatter', word: JUICE_WORDS.shattered };
    case 'frozen':
      return { kind: 'shatter', word: JUICE_WORDS.frozen };
    case 'fell':
      return { kind: 'fell', word: JUICE_WORDS.fell };
    case 'blown':
      return { kind: 'sunk', word: JUICE_WORDS.blown };
    case 'smashed':
      return { kind: 'sunk', word: JUICE_WORDS.smashed };
    case 'swallowed':
      return { kind: 'sunk', word: JUICE_WORDS.swallowed };
    default:
      return { kind: 'sunk', word: JUICE_WORDS.sunk };
  }
}

/** Default timings (architecture §4), seconds. */
export const TIMING = {
  movePerTile: 0.12,
  pushPerTile: PUSH_TILE,
  bump: TIMING_BUMP,
  damage: 0.3,
  death: 0.4,
  houseHit: 0.5,
  tile: 0.25,
  freeze: 0.25,
  intent: 0.2,
  surface: 0.4,
} as const;

type AnimKind =
  | 'path'
  | 'step'
  | 'bump'
  | 'hit'
  | 'die'
  | 'fall'
  | 'eaten'
  | 'surface'
  | 'shake'
  | 'flash'
  | 'lunge'
  | 'cheer';

interface Anim {
  kind: AnimKind;
  start: number;
  dur: number;
  unit: UnitView | null;
  tile: TileView | null;
  path: Coord[] | null;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** fall9, a push step: the brace's share of the step (0..1) before it slides. */
  lean: number;
  /** fx11: a hurl's flight step (fast, linear, tumbling). */
  hurl: boolean;
  /** hurl12: which tile of its hurl this step is (0-based), and how many it flies in all. */
  seg: number;
  segs: number;
  done: boolean;
}

const RIME = lin3(HEX.rime);
const TIDE = lin3(HEX.tide, 2.5);
const SIGNAL = lin3(HEX.signal);

const ease = (t: number) => t * t * (3 - 2 * t);
/** Ease-out-back: slides a little past and settles (knockback weight). */
const easeBack = (t: number) => {
  const u = t - 1;
  return 1 + (BACK + 1) * u * u * u + BACK * u * u;
};

export class Playback {
  private anims: Anim[] = [];
  private clock = 0;
  /** Per unit: when its next step may start within the current group. */
  private readonly busyUntil = new Map<UnitId, number>();
  /** Juice: where floating numbers and callouts go (null: none). */
  juice: Floaters | null = null;
  /** Reduced motion: no hop, bob, hit-stop or kick (numbers, words and tints stay). */
  get reduced(): boolean {
    return this._reduced;
  }
  set reduced(on: boolean) {
    this._reduced = on;
    this.impact.reduced = on;
  }
  /** The tiles under the intents (for SAVED!); set by the view. */
  board: BoardQuery | null = null;
  /** Impacts scheduled in this group, sorted by time (a fixed pool). */
  private readonly pending: Pending[] = [];
  private npending = 0;
  /** Where the blows of this beat come from (a caster, an attacker, a chain's source). */
  private srcX = 0;
  private srcY = 0;
  private hasSrc = false;
  /** The last group was a lone cast (its wind-up beat, vfx7): its caster is the next blows' source. */
  private carrySrc = false;
  private _reduced = false;
  /** Kills since the last player or Drowned action began (COMBO!). */
  private actionKills = 0;
  /**
   * label10 (critic9 P1): the action playing is the player's own (a hero's move or cast), not the
   * Drowned's or the storm's. COMBO! is the player's reward: it never fires on the Drowned turn.
   */
  private mine = true;
  /** depth24: inside the weather step (a kill there is a peak). */
  private weatherStep = false;
  /** label10: this group's units the Maelstrom ate (their death's word). */
  private readonly eatenNow = new Set<UnitId>();
  /** label10: this group's bumps that killed a Drowned (its death word says so: no BUMP!). */
  private readonly killingBumps = new Set<GameEvent>();
  /** Houses a Drowned aimed at when the player's turn began, as x + y * 64. */
  private readonly aimed = new Set<number>();
  /** Of those, the ones hit since. */
  private readonly struck = new Set<number>();
  /** The hop: which unit, and its clock (−1: none). */
  private hopId: UnitId | null = null;
  private hopT = -1;
  private bobT = 0;
  private readonly atk = { x: 0, y: 0, size: 1, fx: 0, fy: 0 };
  /** death7, per group: units a shatter killed, the last push of each unit, when blows land. */
  private readonly shattered = new Set<UnitId>();
  /** This group's units that fell (off the board or into a chasm): their fall is their death. */
  private readonly fell = new Set<UnitId>();
  /** fall9: where each unit that fell this group went over (its chasm tile). */
  private readonly fellAt = new Map<UnitId, Coord>();
  /** fx8: where and when each unit that fell this group meets the sea (its FELL!). */
  private readonly fallPop = new Map<UnitId, { t: number; x: number; y: number }>();
  /** fx8: this group's units that have taken a push step already. */
  private readonly stepped = new Set<UnitId>();
  /**
   * Each unit's last push this dispatch, for the way a fall goes. Kept across groups (the push
   * and its fall are often separate beats) and cleared when the queue settles (`synced`).
   */
  private readonly pushes = new Map<UnitId, Extract<GameEvent, { type: 'push' }>>();
  /** hook28: this battle's signature moments already played (see `SIG_SLOW_MS`). */
  private sigFall = false;
  private sigShatter = false;
  /** feel27: Drowned whose death has played since the last sync (the finisher's count). */
  private readonly downed = new Set<UnitId>();
  private readonly landAt = new Map<UnitId, number>();
  /** beat9: what dealt each unit's last blow this dispatch (its death's callout). */
  private readonly lastSrc = new Map<UnitId, string>();
  /** This group's blows wait this long for an attacker's wind-up (feel7 C2), s. */
  private lead = 0;
  /** fx11: the ability of the lone cast the last group was (its effect plays in this one). */
  private castWas: AbilityId | null = null;
  /** fx11: units whose death word this group's slam word (SLAMMED!, CAROM!) already says. */
  private readonly slamQuiet = new Set<UnitId>();
  /** fx11: this hurl kills something (its death word is the slam's word, unless a carom). */
  private slamKill = false;
  /** fx11: units this group's lance shatters (the target), so a wake freeze is the rest. */
  private readonly lanced = new Set<UnitId>();
  /** sync10: when each bump of this group meets its wall, by the tiles it joins (x + y·64). */
  private readonly bumpAt = new Map<number, number>();
  /**
   * sync10: pops waiting for their time on this board's clock. A pop's delay used to run on the
   * floaters' wall clock while the blow it marks waits on this one, which a hit-stop holds: a
   * number asked for "at contact" came up a stop or two before it. Now it goes up exactly when
   * the blow lands (the frame its impact fires), held with the board.
   */
  private readonly later: Array<{
    t: number;
    kind: Parameters<Floaters['pop']>[0];
    word: string;
    x: number;
    y: number;
    h: number;
    opt: Parameters<Floaters['pop']>[6];
  }> = [];
  /** The juice as `play` sees it: `pop`'s delay is in this board's clock (see `later`). */
  private readonly clocked: Pick<Floaters, 'pop' | 'ribbon'> = {
    pop: (kind, word, x, y, h = 1, delay = 0, opt) => {
      const j = this.juice;
      if (!j) return;
      if (delay <= 1e-6) {
        this.popTime = this.clock;
        j.pop(kind, word, x, y, h, 0, opt);
      } else this.later.push({ t: this.clock + delay, kind, word, x, y, h, opt });
    },
    ribbon: (...args) => this.juice?.ribbon(...args),
  };
  private readonly onAimed = (x: number, y: number): void => {
    if (this.model.tile(x, y)?.kind === 'house') this.aimed.add(x + y * 64);
  };

  constructor(
    private readonly model: BoardModel,
    /** The impact core this board's blows go through (render passes the live singleton). */
    readonly impact: Impact = new Impact(),
  ) {
    for (let i = 0; i < MAX_PENDING; i++) {
      this.pending.push({ t: 0, spec: {}, colour: null, mode: 0, ms: 0, dir: { x: 0, y: 0 } });
    }
  }

  /** The picked wright hops (squash-free, a small jump). */
  hop(id: UnitId | null): void {
    if (!id || this.reduced) return;
    this.hopId = id;
    this.hopT = 0;
  }

  /** Take note of every house the Drowned aim at now (start of the player's turn). */
  private snapAimed(): void {
    this.aimed.clear();
    this.struck.clear();
    const b = this.board;
    if (!b) return;
    for (const u of this.model.units) {
      if (u.gone || u.side !== 'drowned' || !u.intent) continue;
      const a = this.atk;
      a.x = Math.round(u.x);
      a.y = Math.round(u.y);
      a.size = u.size;
      a.fx = u.x;
      a.fy = u.y;
      intentTiles(a, u.intent, this.onAimed, b);
    }
  }

  /**
   * The board was synced without events (a battle's first turn, Try again, Undo, a reload).
   * Turn 1 never sees a `step: player` event, so SAVED! never fired on it (critic-casual):
   * snapshot the aimed-at houses here at the start of a turn, or when there is no snapshot yet.
   * Mid-turn (an undo) an existing snapshot is kept: it is the turn's start.
   */
  synced(phase: string, turnStart: boolean): void {
    this.downed.clear();
    this.pushes.clear();
    this.lastSrc.clear();
    this.mine = phase === 'player';
    this.weatherStep = false;
    if (phase !== 'player') {
      this.aimed.clear();
      this.struck.clear();
      return;
    }
    if (turnStart || this.aimed.size === 0) this.snapAimed();
  }

  /** SAVED! over every aimed-at house that came through unhurt. */
  private resolveSaved(at: number): void {
    const j = this.juice;
    if (j) {
      // beat9: one SAVED! for the lot (one big word at a time), over the middle of them.
      // label10 (critic9 P2): one house gets SAVED! over it and nothing else (its small "safe"
      // mark sat under the big word); several get "N SAVED!" plus a small "safe" mark each, so
      // the eye still finds which.
      let n = 0;
      let sx = 0;
      let sy = 0;
      for (const k of this.aimed) {
        if (this.struck.has(k)) continue;
        const x = k % 64;
        sx += x;
        sy += (k - x) / 64;
        n++;
      }
      // hud13 (audit #11): a turn that cost a heart never shouts SAVED! over it. Houses that
      // did come through still get their small "safe" mark, quietly, with no sting.
      const lost = this.struck.size > 0;
      let i = 0;
      for (const k of this.aimed) {
        if (this.struck.has(k)) continue;
        const x = k % 64;
        const y = (k - x) / 64;
        if (n > 1 || lost) j.pop('heal', JUICE_WORDS.safe, x, y, 0.9, at + 0.12 + i * 0.1);
        if (!lost) sting('sting.saved', at + i * 0.15, 2 ** (((i % 4) * 2) / 12));
        i++;
      }
      if (n > 0 && !lost) {
        const word = n === 1 ? JUICE_WORDS.saved : JUICE_WORDS.savedMany(n);
        j.pop('saved', word, sx / n, sy / n, 1.4, at);
      }
    }
    this.aimed.clear();
    this.struck.clear();
  }

  /**
   * Schedule an impact at clock time `t`. Returns the stop it will hold, seconds (0 under
   * reduced motion), for the group's length.
   */
  private impactAt(
    t: number,
    mode: 0 | 1 | 2 | 3 | 5,
    unit: UnitView | null,
    dmg: number,
    kill: boolean,
    kind: HitSpec['kind'],
    colour: ImpactColour | null,
    chained: boolean,
    tx: number,
    ty: number,
    ms = 0,
    wall = false,
  ): number {
    if (this.npending >= MAX_PENDING) return 0;
    let i = this.npending++;
    // Insert sorted (the pool's entries are moved, never made).
    const slot = this.pending[i]!;
    while (i > 0 && this.pending[i - 1]!.t > t) {
      this.pending[i] = this.pending[i - 1]!;
      i--;
    }
    this.pending[i] = slot;
    slot.t = t;
    slot.mode = mode;
    slot.ms = ms;
    slot.colour = colour;
    const s = slot.spec;
    s.unit = unit ? unit.id : null;
    s.dmg = dmg;
    s.kill = kill;
    s.boss = unit ? isBossUnit(unit) : false;
    s.hero = unit ? unit.side === 'wright' : false;
    s.kind = kind;
    s.chained = chained;
    s.colour = colour ?? undefined;
    s.wall = wall;
    if (this.hasSrc && (tx !== this.srcX || ty !== this.srcY)) {
      slot.dir.x = tx - this.srcX;
      slot.dir.y = ty - this.srcY;
      s.dir = slot.dir;
    } else s.dir = null;
    if (this.reduced || mode === 3) return 0;
    if (mode === 5) return (ms / 1000) * (1 - SIG_SLOW_K);
    if (mode === 2) return ms / 1000;
    if (mode === 1) return kill ? 0.03 : 0;
    return hitStopMs(s) / 1000;
  }

  /** hook28: a new battle: its signature moments are still to come. */
  freshBattle(): void {
    this.sigFall = false;
    this.sigShatter = false;
  }

  /**
   * hook28: play a signature moment at clock time `t` over tile (x, y): the slow-down, the
   * push-in and the sting (`delay` seconds from now). Returns the wall time it adds, seconds.
   */
  private signature(name: 'sting.gale' | 'sting.shatter', t: number, x: number, y: number): number {
    sting(name, Math.max(0, t - this.clock));
    this.pushAt(t, x, y, SIG_PUSH_MS);
    return this.impactAt(t, 5, null, 0, false, 'death', null, false, 0, 0, SIG_SLOW_MS);
  }

  /**
   * feel27: is this Drowned's death the one that clears the shore? True for the last Drowned to
   * go down in a dispatch that wins by `shoreCleared` (a boss's fall has its own set-piece).
   */
  private finishes(state: GameState, id: UnitId): boolean {
    this.downed.add(id);
    const r = state.battle?.result;
    if (r?.outcome !== 'won' || r.reason !== 'shoreCleared') return false;
    const units = this.model.units;
    for (let i = 0; i < units.length; i++) {
      const v = units[i]!;
      if (v.side === 'drowned' && !v.gone && !this.downed.has(v.id)) return false;
    }
    return true;
  }

  /** feel27: every wright still standing hops twice, one a step after the other. */
  private cheer(): void {
    if (this.reduced) return;
    const units = this.model.units;
    let n = 0;
    for (let i = 0; i < units.length; i++) {
      const u = units[i]!;
      if (u.gone || u.side !== 'wright' || u.hp <= 0) continue;
      this.add('cheer', this.clock + 0.12 + CHEER_STEP * n++, CHEER_T, u);
    }
  }

  /** bossfeel15: schedule a camera push-in on tile (x, y) for `ms` at clock time `t`. */
  private pushAt(t: number, x: number, y: number, ms: number): void {
    if (this.reduced || this.npending >= MAX_PENDING) return;
    let i = this.npending++;
    const slot = this.pending[i]!;
    while (i > 0 && this.pending[i - 1]!.t > t) {
      this.pending[i] = this.pending[i - 1]!;
      i--;
    }
    this.pending[i] = slot;
    slot.t = t;
    slot.mode = 4;
    slot.ms = ms;
    slot.colour = null;
    slot.dir.x = x;
    slot.dir.y = y;
    slot.spec.unit = null;
    slot.spec.dir = null;
  }

  /** Drop a unit's scheduled landing stop (a slide's earlier step): the stop it held, s. */
  private dropLanding(id: UnitId): number {
    for (let i = 0; i < this.npending; i++) {
      const p = this.pending[i]!;
      if (p.mode !== 2 || p.spec.unit !== id) continue;
      for (let k = i + 1; k < this.npending; k++) this.pending[k - 1] = this.pending[k]!;
      this.pending[--this.npending] = p;
      return this.reduced ? 0 : p.ms / 1000;
    }
    return 0;
  }

  /** Fire an impact whose time came. */
  private fire(p: Pending): void {
    const im = this.impact;
    const s = p.spec;
    if (p.mode === 2) {
      im.stop(p.ms);
      return;
    }
    if (p.mode === 3) {
      im.kick(0, 1, p.ms, 140);
      return;
    }
    if (p.mode === 4) {
      im.push(p.dir.x, p.dir.y, p.ms);
      return;
    }
    if (p.mode === 5) {
      im.slow(p.ms, SIG_SLOW_K);
      return;
    }
    // The blow's sound on the stop's first frame (audio7, feel7 D1); audio keeps wall time. A
    // bump's victim (mode 1, damage) is heard in the bump's contact; a freeze is ice forming.
    const dmg = s.dmg ?? 0;
    if (p.mode === 0 || (dmg <= 0 && p.colour === 'rime')) {
      const kind = p.mode === 1 ? 'freeze' : (s.kind ?? 'hit');
      blow(kind, dmg, s.kill === true, s.boss === true, s.hero === true, s.chained === true);
    }
    if (p.mode === 1) {
      if (s.unit) {
        im.flash(s.unit, p.colour ?? (s.hero ? 'hurt' : 'white'));
        im.squash(s.unit);
      }
      if (s.kill) im.stop(30);
      return;
    }
    im.hit(s);
  }

  get busy(): boolean {
    return this.anims.length > 0;
  }

  cancel(): void {
    this.carrySrc = false;
    this.later.length = 0;
    this.anims.length = 0;
    this.busyUntil.clear();
    this.npending = 0;
    // fix29b: a sync drops the holds but lets a signature slow-down run out (it is at most
    // MAX_SLOW): the queue's settle used to cut Rime's first shatter short.
    this.impact.settle();
  }

  private add(
    kind: AnimKind,
    start: number,
    dur: number,
    unit: UnitView | null,
    tile: TileView | null = null,
  ): Anim {
    const a: Anim = {
      kind,
      start,
      dur,
      unit,
      tile,
      path: null,
      ax: 0,
      ay: 0,
      bx: 0,
      by: 0,
      lean: 0,
      hurl: false,
      seg: 0,
      segs: 1,
      done: false,
    };
    this.anims.push(a);
    return a;
  }

  /** When `unit` can start its next step in this group. */
  private slot(id: UnitId): number {
    const t0 = this.clock + this.lead;
    return Math.max(t0, this.busyUntil.get(id) ?? t0);
  }

  private face(u: UnitView, dx: number, dy: number): void {
    if (dx === 0 && dy === 0) return;
    u.facing = Math.atan2(-dy, dx);
  }

  play(events: readonly GameEvent[], state: GameState): number {
    this.busyUntil.clear();
    let end = this.clock;
    const m = this.model;
    const j = this.juice ? this.clocked : null;
    let hold = 0;
    // fix29b: a signature moment's slow-down, wall seconds, outside MAX_HOLD's cap.
    let sig = 0;
    this.hasSrc = this.carrySrc;
    this.carrySrc = false;
    // fx11: the group after Gust's cast is its hurl; after Rime's, its lance.
    const hurling = this.castWas === 'gust';
    const lancing = this.castWas === 'rime';
    this.castWas = null;
    this.slamQuiet.clear();
    this.slamKill = false;
    this.lanced.clear();
    // A beat with a chain in it is a later depth: its bolts get the short stop.
    let chained = false;
    this.lead = 0;
    this.shattered.clear();
    this.eatenNow.clear();
    this.killingBumps.clear();
    let bump: GameEvent | null = null;
    this.fell.clear();
    this.fellAt.clear();
    this.stepped.clear();
    this.landAt.clear();
    this.bumpAt.clear();
    for (const e of events) {
      if (e.type === 'chain' && e.depth > 0) chained = true;
      else if (e.type === 'thaw' && e.cause === 'shatter') this.shattered.add(e.unit);
      else if (e.type === 'damage' && e.mods.includes('shatter')) this.shattered.add(e.unit);
      else if (e.type === 'push') this.pushes.set(e.unit, e);
      else if (e.type === 'eaten') this.eatenNow.add(e.unit);
      if (lancing && e.type === 'damage' && e.source === 'rime' && e.mods.includes('shatter'))
        this.lanced.add(e.unit);
      // fx11: a hurl's carom (one body into another): CAROM! is the one big word, the death
      // word of either it kills too. A slam that kills into a wall or rock says how (SMASHED!,
      // BLOWN AWAY!); one that kills nobody says SLAMMED!.
      if (hurling && e.type === 'bump' && e.into.kind === 'unit') {
        this.slamQuiet.add(e.unit);
        this.slamQuiet.add(e.into.unit);
      }
      if (hurling && e.type === 'damage' && e.hpAfter <= 0) this.slamKill = true;
      if (e.type === 'bump') bump = e;
      else if (
        bump &&
        e.type === 'damage' &&
        e.source === 'bump' &&
        e.hpAfter <= 0 &&
        m.byId.get(e.unit)?.side === 'drowned'
      )
        this.killingBumps.add(bump);
      else if (e.type === 'fall') {
        this.fell.add(e.unit);
        this.fellAt.set(e.unit, e.at);
      }
    }
    const at = (e: Anim) => {
      end = Math.max(end, e.start + e.dur);
      if (e.unit) this.busyUntil.set(e.unit.id, e.start + e.dur);
    };
    for (const e of events) {
      switch (e.type) {
        case 'move':
        case 'enemyMove': {
          this.actionKills = 0;
          this.mine = e.type === 'move';
          const u = m.byId.get(e.unit);
          if (!u || e.path.length < 2) break;
          const a = this.add('path', this.slot(u.id), TIMING.movePerTile * (e.path.length - 1), u);
          a.path = e.path;
          u.pose = 'move';
          at(a);
          break;
        }
        case 'undoMove': {
          const u = m.byId.get(e.unit);
          if (!u) break;
          const a = this.add('path', this.slot(u.id), TIMING.movePerTile, u);
          a.path = [e.from, e.to];
          at(a);
          break;
        }
        case 'deploy': {
          const u = m.byId.get(e.unit);
          if (u) {
            u.x = e.at.x;
            u.y = e.at.y;
          }
          break;
        }
        case 'push': {
          const u = m.byId.get(e.unit);
          if (!u) break;
          // fx8: a hero's shove slides its first tile longer (fx/durations `pushStep`).
          const first = !this.stepped.has(u.id);
          this.stepped.add(u.id);
          const steps = hurlSteps(events, u.id);
          const dur = pushStep(e.cause, first, steps);
          const a = this.add('step', this.slot(u.id), dur, u);
          a.ax = e.from.x;
          a.ay = e.from.y;
          a.bx = e.to.x;
          a.by = e.to.y;
          a.hurl = isHurl(e.cause);
          if (a.hurl) {
            let seg = 0;
            for (const x of events) {
              if (x === e) break;
              if (x.type === 'push' && x.unit === u.id) seg++;
            }
            a.seg = seg;
            a.segs = Math.max(1, steps);
          }
          // fall9: a hero's shove braces first (the target leans into the wind, squats).
          a.lean = shoveLean(e.cause, first) / dur;
          // fall9: into a chasm it stops at the lip (the tile's near edge); the fall tips it over.
          const over = this.fellAt.get(u.id);
          if (over && over.x === e.to.x && over.y === e.to.y) {
            a.bx = e.to.x - (e.to.x - e.from.x) * LIP;
            a.by = e.to.y - (e.to.y - e.from.y) * LIP;
          }
          at(a);
          // fx11: a hurl never lands: it flies on until it slams (the slam is its stop).
          if (a.hurl) break;
          // The landing: a 40 ms micro-stop as the shove settles (feel7 A5); a slide lands once.
          hold -= this.dropLanding(u.id);
          hold += this.impactAt(
            a.start + a.dur * (a.lean + (1 - a.lean) * 0.55),
            2,
            u,
            0,
            false,
            'hit',
            null,
            false,
            0,
            0,
            LAND_STOP,
          );
          break;
        }
        case 'bump': {
          const u = m.byId.get(e.unit);
          if (!u) break;
          // fx11: a hurl's slam is a short, hard lurch at the end of its flight.
          const slamDur = hurling ? HURL_SLAM_DUR : TIMING.bump;
          const a = this.add('bump', this.slot(u.id), slamDur, u);
          a.ax = e.at.x;
          a.ay = e.at.y;
          a.bx = e.into.at.x;
          a.by = e.into.at.y;
          at(a);
          if (hurling) {
            hold += this.slam(a, e.into.kind === 'unit', j);
            if (e.into.kind === 'tile') {
              const t = m.tile(e.into.at.x, e.into.at.y);
              if (t) this.flash(t, SIGNAL, a.start, slamDur * 2, 0.6);
            }
            break;
          }
          {
            const dx = a.bx - a.ax;
            const dy = a.by - a.ay;
            // The kick runs along the shove: the source sits one step behind the bumper.
            this.srcX = a.ax - dx;
            this.srcY = a.ay - dy;
            this.hasSrc = true;
            // sync10: both sides of the bump take their blow (and a house its hit) at contact.
            this.bumpAt.set(e.at.x + e.at.y * 64, a.start + BUMP_CONTACT);
            this.bumpAt.set(e.into.at.x + e.into.at.y * 64, a.start + BUMP_CONTACT);
            hold += this.impactAt(
              a.start + BUMP_CONTACT,
              0,
              null,
              0,
              false,
              'bump',
              null,
              false,
              a.ax,
              a.ay,
            );
          }
          // label10 (critic9 P1): BUMP! is a stage word (one big word at a time); a bump that
          // killed says SMASHED! as its death's word instead, never both.
          if (!this.killingBumps.has(e))
            j?.pop(
              'bump',
              JUICE_WORDS.bump,
              (a.ax + a.bx) / 2,
              (a.ay + a.by) / 2,
              0.9,
              a.start - this.clock,
            );
          if (e.into.kind === 'tile') {
            const t = m.tile(e.into.at.x, e.into.at.y);
            if (t) this.flash(t, SIGNAL, a.start, TIMING.bump, 0.4);
          }
          break;
        }
        case 'pushEdge': {
          // fx11 (kit11 hurl): the storm wall at the board's edge stops it: a slam, a lurch out
          // toward the rim and back. Its blow (source 'bump') lands at contact, as a bump's.
          if (!hurling) break;
          const u = m.byId.get(e.unit);
          if (!u) break;
          const a = this.add('bump', this.slot(u.id), HURL_SLAM_DUR, u);
          a.ax = e.at.x;
          a.ay = e.at.y;
          a.bx = e.at.x + DX[e.dir];
          a.by = e.at.y + DY[e.dir];
          at(a);
          hold += this.slam(a, false, j, true);
          break;
        }
        case 'damage': {
          const u = m.byId.get(e.unit);
          if (!u) break;
          // sync10: the blow lands at its contact (fx/contact): lightning once its stroke is
          // down, a chain link with its arc, Rime as the lance arrives, Gust as the brace gives,
          // a bump at its wall, an attacker's after its wind-up. The recoil, the hp bar's drop,
          // the stop/kick/flash, the sound and the number all start there, not at the beat.
          const free = Math.max(this.clock, this.busyUntil.get(u.id) ?? this.clock);
          const land =
            e.source === 'bump'
              ? (this.bumpAt.get(e.at.x + e.at.y * 64) ?? free + BUMP_CONTACT)
              : free + blowContact(e, events);
          // The hit recoil (0.3 s), from contact.
          const a = this.add('hit', land, TIMING.damage, u);
          a.ax = e.hpAfter;
          // The wind's blow rides the shove: it must not hold the push (or bump) back behind
          // its recoil, as it did when the -2 rose ~0.7 s before the push.
          if (e.source === 'gust' || e.source === 'draft') end = Math.max(end, a.start + a.dur);
          else at(a);
          if (hurling && e.source === 'gust' && !this.bumpAt.has(e.at.x + e.at.y * 64)) {
            // fx11: braced or a boss, it can't fly: it takes its slam where it stands, as the
            // wind's blow lands (a hard stop and kick, the word).
            const s = this.add('bump', land - HURL_CONTACT, HURL_SLAM_DUR, null);
            s.ax = e.at.x;
            s.ay = e.at.y;
            s.bx = e.at.x;
            s.by = e.at.y;
            hold += this.slam(s, false, j);
          }
          const kill = e.hpAfter <= 0;
          this.lastSrc.set(u.id, e.source);
          this.landAt.set(u.id, land);
          if (e.amount > 0) {
            const shatter = e.mods.includes('shatter');
            const colour: ImpactColour | null =
              u.side === 'wright' ? 'hurt' : e.source === 'rime' || shatter ? 'rime' : null;
            const lightning = isLightning(e.source);
            if (lightning && !chained) this.hasSrc = false;
            hold += this.impactAt(
              land,
              e.source === 'bump' ? 1 : 0,
              u,
              e.amount,
              kill,
              shatter ? 'shatter' : 'hit',
              colour,
              chained && lightning,
              e.at.x,
              e.at.y,
            );
          }
          if (j && e.amount > 0) {
            // fx11: where the blow finds it (a hurled unit's number pops at the wall, not where it
            // stood as the beat opened).
            const cx = e.at.x + (u.size - 1) / 2;
            const cy = e.at.y + (u.size - 1) / 2;
            const dt0 = land - this.clock;
            j.pop(u.side === 'wright' ? 'hurt' : 'dmg', `-${e.amount}`, cx, cy, headOf(u), dt0, {
              size: e.amount >= 3 ? 3 : e.amount === 2 ? 2 : 1,
              kill: kill && u.side !== 'wright',
              hit: !this.reduced,
            });
            // fx8: the ice broke — its own word, in ice cyan, with the bonus it paid. Anchored at
            // the waist, under the number, so it has its own clear spot on time (a boss near the
            // top of the view clamps its number under the HUD, where a word over it would wait).
            // beat9: a kill says SHATTERED! as its death's word instead (one big word per blow).
            // hurl12 (critic11 P2: SHATTER! +2 at the waist covered the heroes beside it): over
            // the head, where the layer stacks it on the number (and clamps it under the HUD).
            if (e.mods.includes('shatter') && !kill)
              j.pop('shatter', JUICE_WORDS.shatter, cx, cy, headOf(u) * 1.3, dt0 + 0.05);
          }
          // hook28: the player's first shatter of the battle, when the Drowned lives through it
          // (a kill's is on its death, above).
          if (
            e.amount > 0 &&
            !kill &&
            this.mine &&
            u.side === 'drowned' &&
            !isBossUnit(u) &&
            e.mods.includes('shatter') &&
            !this.sigShatter
          ) {
            this.sigShatter = true;
            sig += this.signature(
              'sting.shatter',
              land,
              e.at.x + (u.size - 1) / 2,
              e.at.y + (u.size - 1) / 2,
            );
          }
          break;
        }
        case 'death': {
          const u = m.byId.get(e.unit);
          if (!u) break;
          // death7: the death says how (feel7 C1). A shatter goes at once, two frames after its
          // white flash; a sunk unit slumps as its hit recoil ends; a boss collapses.
          const boss = isBossUnit(u);
          const style = boss ? BOSS_DOWN : this.shattered.has(u.id) ? SHATTERED : SUNK;
          const land = this.landAt.get(u.id);
          const start =
            style === SHATTERED && land !== undefined
              ? land + 0.03
              : style === SUNK && land !== undefined
                ? Math.max(this.clock, land + 0.12)
                : this.slot(u.id);
          const dur = boss ? DEATH.boss : style === SHATTERED ? DEATH.shatter : DEATH.sunk;
          // A unit that fell this group already tumbled into the sea: its death is the splash.
          // (A die here would bring it back, hovering over the water past the edge.)
          let a: { start: number } = { start: this.slot(u.id) };
          if (!this.fell.has(u.id) || boss) {
            const die = this.add('die', start, dur, u);
            die.ax = style;
            at(die);
            a = die;
          }
          // bossfeel15: the set-piece's camera push-in, on the boss as it starts to go down,
          // held through the collapse and the banner (none under reduced motion).
          if (boss)
            this.pushAt(
              a.start,
              e.at.x + (u.size - 1) / 2,
              e.at.y + (u.size - 1) / 2,
              BOSS_PUSH_MS,
            );
          if (boss && !this.reduced) {
            for (const dt of BOSS_KICKS) {
              this.impactAt(
                a.start + dt,
                3,
                null,
                0,
                true,
                'death',
                null,
                false,
                0,
                0,
                BOSS_KICK_PX,
              );
            }
          }
          // hook28: the player's first fall kill of the battle: slow motion as it tips over the
          // lip, the camera in on it, and the gale's own sting.
          let sigFall = false;
          if (e.side === 'drowned' && this.mine && !boss && this.fell.has(u.id) && !this.sigFall) {
            const fp = this.fallPop.get(u.id);
            if (fp) {
              this.sigFall = true;
              sigFall = true;
              sig += this.signature('sting.gale', fp.t - DEATH.blown * 0.4, fp.x, fp.y);
            }
          } else if (
            e.side === 'drowned' &&
            this.mine &&
            !boss &&
            this.shattered.has(u.id) &&
            !this.sigShatter
          ) {
            // hook28: the player's first shatter of the battle (here, one that kills).
            this.sigShatter = true;
            sig += this.signature(
              'sting.shatter',
              a.start,
              e.at.x + (u.size - 1) / 2,
              e.at.y + (u.size - 1) / 2,
            );
          }
          if (e.side === 'drowned') {
            this.actionKills++;
            // A boss going down: its own big kick and stop (feel7 A1/A3).
            if (isBossUnit(u)) {
              hold += this.impactAt(a.start, 0, u, 0, true, 'death', null, false, e.at.x, e.at.y);
            } else if (this.finishes(state, u.id)) {
              // feel27: the blow that clears the shore.
              hold += this.impactAt(
                a.start,
                2,
                null,
                0,
                false,
                'death',
                null,
                false,
                0,
                0,
                FINISH_STOP_MS,
              );
              this.impactAt(a.start, 3, null, 0, false, 'death', null, false, 0, 0, FINISH_KICK_PX);
              this.pushAt(
                a.start,
                e.at.x + (u.size - 1) / 2,
                e.at.y + (u.size - 1) / 2,
                FINISH_PUSH_MS,
              );
            } else if (
              (this.actionKills === 2 && this.mine) ||
              (this.actionKills === 1 &&
                (this.weatherStep || (this.mine && this.slamQuiet.has(u.id))))
            ) {
              // depth24: the peak: one big stop, a hard kick and a short camera nudge on the
              // kill (the second of one action, a crush, or the weather's). Once per action.
              hold += this.impactAt(
                a.start,
                2,
                null,
                0,
                false,
                'death',
                null,
                false,
                0,
                0,
                PEAK_STOP_MS,
              );
              this.impactAt(a.start, 3, null, 0, false, 'death', null, false, 0, 0, PEAK_KICK_PX);
              this.pushAt(
                a.start,
                e.at.x + (u.size - 1) / 2,
                e.at.y + (u.size - 1) / 2,
                PEAK_PUSH_MS,
              );
            } else if (this.actionKills >= 2 && this.mine) {
              // bossfeel15 (combo scaling): each further kill in one of the player's actions
              // stops a little longer and kicks a little harder (MAX_HOLD still caps the lot).
              const more = Math.min(COMBO_STEPS, this.actionKills - 1);
              hold += this.impactAt(
                a.start,
                2,
                null,
                0,
                false,
                'death',
                null,
                false,
                0,
                0,
                COMBO_STOP_MS * more,
              );
              this.impactAt(a.start, 3, null, 0, false, 'death', null, false, 0, 0, 3 + 2 * more);
            }
            if (j) {
              let cx = e.at.x + (u.size - 1) / 2;
              let cy = e.at.y + (u.size - 1) / 2;
              // impact7's gap: a wright on the tile just above on screen would wear the stamp;
              // nudge it half a tile to the side (feel7 A4).
              if (this.wrightAbove(e.at.x, e.at.y)) {
                cx += NUDGE;
                cy -= NUDGE;
              }
              let dt0 = a.start - this.clock;
              const fall = this.fell.has(u.id) && !boss ? this.fallPop.get(u.id) : undefined;
              if (fall) {
                // fx8: blown off: FELL! where it meets the sea, as it splashes.
                dt0 = fall.t - this.clock;
                // hook28: the first one of the battle the player sends over says so.
                j.pop(
                  'fell',
                  sigFall ? JUICE_WORDS.overEdge : JUICE_WORDS.fell,
                  fall.x,
                  fall.y,
                  0.3,
                  dt0,
                );
              } else if (boss) {
                // bossfeel15: a boss's fall says its name in the set-piece banner (HUD), not a
                // word over its sinking body.
              } else if (this.slamQuiet.has(u.id)) {
                // fx11: SLAMMED! / CAROM! already said how it died (one big word per blow).
              } else if (this.actionKills < 2 || !this.mine) {
                // beat9, label10: the word says how it died (ZAPPED!, FROZEN!, BLOWN AWAY!, ...).
                const c = deathCallout(
                  deathCause({
                    fell: this.fell.has(u.id),
                    shattered: this.shattered.has(u.id),
                    source: this.lastSrc.get(u.id),
                    eaten: this.eatenNow.has(u.id),
                    water: m.tile(e.at.x, e.at.y)?.kind === 'water',
                  }),
                );
                j.pop(c.kind, c.word, cx, cy, headOf(u) + 0.15, dt0);
              }
              // polish9: one death word per action. A second kill in the same action (a Bolt
              // chain) escalates to COMBO! in the stamp's place, never a second word (that one
              // queued behind the first two callouts and slammed late, stacked high over the
              // board). label10 (critic9 P1): only on the player's own actions; on the Drowned's
              // turn each death keeps its own word (the stage queues them).
              if (this.actionKills >= 2 && this.mine && !this.slamQuiet.has(u.id)) {
                const word =
                  this.actionKills === 2
                    ? JUICE_WORDS.combo
                    : t('peak.chain', { n: this.actionKills });
                j.pop('combo', word, cx, cy, headOf(u) + 0.15, dt0);
              }
            }
          }
          break;
        }
        case 'fall': {
          const u = m.byId.get(e.unit);
          if (!u) break;
          // death7: blown off (feel7 C1) — a tumbling arc away along the shove, into the sea.
          const a = this.add('fall', this.slot(u.id), DEATH.blown, u);
          const p = this.pushes.get(u.id);
          a.ax = e.at.x;
          a.ay = e.at.y;
          // fall9: the way it was shoved (it tips over the lip that way), and whether it goes
          // out over the board's edge into the sea (lean 1) or down a hole in the board (0).
          a.bx = p ? Math.sign(p.to.x - p.from.x) : 0;
          a.by = p ? Math.sign(p.to.y - p.from.y) : 0;
          a.lean = (a.bx !== 0 || a.by !== 0) && !m.tile(e.at.x + a.bx, e.at.y + a.by) ? 1 : 0;
          at(a);
          {
            const fp = this.fallPop.get(u.id) ?? { t: 0, x: 0, y: 0 };
            // FELL! calls it mid-drop (over the lip, falling), not at the splash: a won battle's
            // panel follows the last death closely, and the word must land before it.
            fp.t = a.start + a.dur * 0.5;
            const out = a.lean ? BLOWN_OUT * 0.6 : 0;
            fp.x = a.ax + a.bx * out;
            fp.y = a.ay + a.by * out;
            this.fallPop.set(u.id, fp);
          }
          break;
        }
        case 'wrightDown': {
          const u = m.byId.get(e.unit);
          // As the fall, splash, shatter or swallow ends: that is when the hero is gone.
          const t = u ? this.slot(u.id) : this.clock + this.lead;
          hold += this.impactAt(
            t,
            2,
            u ?? null,
            0,
            true,
            'death',
            null,
            false,
            0,
            0,
            HERO_DOWN_STOP_MS,
          );
          this.impactAt(t, 3, null, 0, true, 'death', null, false, 0, 0, HERO_DOWN_KICK_PX);
          if (j && u) {
            const colour = (WRIGHT_PALETTE as Readonly<Record<string, string>>)[e.unit];
            j.pop('down', heroDownWord(e.unit), u.x, u.y, headOf(u) + 0.4, t - this.clock, {
              colour,
            });
          }
          end = Math.max(end, t + HERO_DOWN_BEAT);
          break;
        }
        case 'eaten': {
          const u = m.byId.get(e.unit);
          const by = m.byId.get(e.by);
          if (!u) break;
          const a = this.add('eaten', this.slot(u.id), TIMING.death, u);
          a.ax = u.x;
          a.ay = u.y;
          a.bx = by ? by.x + (by.size - 1) / 2 : u.x;
          a.by = by ? by.y + (by.size - 1) / 2 : u.y;
          at(a);
          break;
        }
        case 'tile': {
          const t = m.tile(e.at.x, e.at.y);
          if (!t) break;
          t.kind = e.to;
          if (e.to !== 'ground') t.wet = 0;
          m.terrainVersion++;
          const a = this.flash(t, e.to === 'ice' ? RIME : TIDE, this.clock, TIMING.tile, 1);
          at(a);
          break;
        }
        case 'wet':
        case 'dry': {
          for (const p of e.tiles) {
            const t = m.tile(p.x, p.y);
            if (t && t.kind === 'ground') t.wet = e.type === 'wet' ? e.turns : 0;
          }
          m.terrainVersion++;
          break;
        }
        case 'freeze':
        case 'thaw': {
          const u = m.byId.get(e.unit);
          if (!u) break;
          u.frozen = e.type === 'freeze';
          // Ice forming: a rime flash on the unit (the bite's own damage brings the stop).
          // sync10: Rime's ice forms as its lance arrives (fx/contact `RIME_LAND`).
          const t0 = this.slot(u.id) + (e.type === 'freeze' && e.cause === 'rime' ? RIME_LAND : 0);
          if (e.type === 'freeze') {
            hold += this.impactAt(t0, 1, u, 0, false, 'hit', 'rime', false, 0, 0);
            // fx11: each Drowned in the lance's wake: a small FROZEN over it (it skips its blow).
            if (lancing && e.cause === 'rime' && !this.lanced.has(u.id) && j)
              j.pop('frost', JUICE_WORDS.frozenWake, u.x, u.y, headOf(u) + 0.1, t0 - this.clock);
          }
          const t = m.tile(e.at.x, e.at.y);
          const a = t
            ? this.flash(t, RIME, t0, TIMING.freeze, 0.8)
            : this.add('flash', this.clock, TIMING.freeze, null);
          end = Math.max(end, a.start + a.dur);
          break;
        }
        case 'mired':
        case 'unmired': {
          const u = m.byId.get(e.unit);
          if (!u) break;
          u.mired = e.type === 'mired';
          // boss18: the jam says what it did, on the boss, as the bolt lands (its telegraph is
          // gone the same moment: overlays skip a mired unit's intent).
          if (e.type === 'mired' && j) {
            const t0 = this.slot(u.id);
            j.pop('saved', JUICE_WORDS.digStopped, u.x, u.y, headOf(u) + 0.25, t0 - this.clock);
            end = Math.max(end, t0 + JAM_BEAT);
          }
          break;
        }
        case 'attackSkipped': {
          // boss18: at the enemy phase the jammed boss's skipped turn shows: the board says so
          // over it, instead of nothing happening.
          const u = m.byId.get(e.unit);
          if (!u || e.reason !== 'mired') break;
          const t0 = this.slot(u.id);
          if (j) j.pop('saved', JUICE_WORDS.stuck, u.x, u.y, headOf(u) + 0.25, t0 - this.clock);
          end = Math.max(end, t0 + JAM_BEAT);
          break;
        }
        case 'siphonFed': {
          const u = m.byId.get(e.unit);
          if (u) u.charge = e.chargeAfter;
          break;
        }
        case 'houseHit': {
          const t = m.tile(e.at.x, e.at.y);
          if (!t) break;
          t.hits++;
          this.struck.add(e.at.x + e.at.y * 64);
          // After an attacker's wind-up the house jolts at the lunge's contact (feel7 C2), a glob
          // as it splats, a bump at its wall, lightning as it lands (sync10, fx/contact); pace7:
          // the beat still moves on at HOUSE_BEAT.
          const hitAt =
            (e.cause === 'bump' ? this.bumpAt.get(e.at.x + e.at.y * 64) : undefined) ??
            this.clock + Math.max(this.lead, houseContact(e, events));
          // An attacker's shake is shortened by its lead (pace7); a bump's runs its full length.
          const late = hitAt - this.clock;
          const dur = late <= this.lead + 1e-6 ? TIMING.houseHit - late : TIMING.houseHit;
          const a = this.add('shake', hitAt, dur, null, t);
          end = Math.max(end, this.clock + HOUSE_BEAT);
          hold += this.impactAt(a.start, 0, null, 1, false, 'house', null, false, e.at.x, e.at.y);
          // beat9 (critic8 P1): the house hit is a beat of its own: the board jolts with it
          // (impact.ts: 9 px, 90 ms stop) and the loss rises in big red over the house.
          if (j) {
            const lost = Math.max(1, e.glassBefore - e.glassAfter);
            // onboard13 (audit #15: an unexplained "-1"): the number names what was lost, a
            // heart from the row at the top.
            j.pop('house', `-${lost} \u2665`, e.at.x, e.at.y, 0.85, a.start - this.clock, {
              hit: !this.reduced,
            });
          }
          break;
        }
        case 'intent': {
          const u = m.byId.get(e.unit);
          if (u) u.intent = e.intent;
          end = Math.max(end, this.clock + TIMING.intent);
          break;
        }
        case 'spawnMarked':
          m.spawns = e.marks;
          end = Math.max(end, this.clock + TIMING.intent);
          break;
        case 'almanacDraw':
        case 'weather':
          m.card = e.card;
          break;
        case 'step':
          // The deploy marks go out as soon as the battle moves past deploy.
          if (e.step !== 'deploy') m.deploy = [];
          this.actionKills = 0;
          this.mine = e.step === 'player';
          this.weatherStep = e.step === 'weather';
          if (e.step === 'player') {
            this.snapAimed();
            j?.ribbon(JUICE_WORDS.yourTurn, 'you', RIBBON_MS.you);
          } else if (e.step === 'drowned') {
            j?.ribbon(JUICE_WORDS.theirTurn, 'foe', RIBBON_MS.foe);
            end = Math.max(end, this.clock + RIBBON_HOLD);
          } else if (e.step === 'surface' || e.step === 'roundEnd') {
            if (this.aimed.size > 0) this.resolveSaved(0.1);
          }
          break;
        case 'battleWon':
          if (e.reason === 'bossDefeated' || e.reason === 'engineBroken') {
            // bossfeel15: the boss set-piece owns the screen: no SAVED! under its banner, and no
            // number or word from the last blow left fading over the board.
            this.aimed.clear();
            this.struck.clear();
            this.later.length = 0;
            this.juice?.clear();
          } else {
            if (this.aimed.size > 0) this.resolveSaved(0.1);
            // feel27: the storm breaks. The town's word in gold, and every hero standing cheers.
            j?.ribbon(JUICE_WORDS.townSafe, 'win', WIN_RIBBON_MS);
            this.cheer();
            end = Math.max(end, this.clock + WIN_BEAT);
          }
          // Polish5 (critic5 #3): nothing rises after the last blow; the spawn marks go before
          // the boss-down FX play over them.
          m.spawns = [];
          break;
        case 'battleLost':
          this.aimed.clear();
          m.spawns = [];
          break;
        case 'cast':
        case 'attack': {
          this.actionKills = 0;
          this.mine = e.type === 'cast';
          const u = m.byId.get(e.unit);
          if (u) {
            this.srcX = Math.round(u.x);
            this.srcY = Math.round(u.y);
            this.hasSrc = true;
            if (e.type === 'attack') {
              // The wind-up rides inside the beat (feel7 C2, pace7 budget): it keeps the unit
              // busy but does not lengthen the group.
              const w = this.windUp(u, e.intent);
              this.busyUntil.set(u.id, w.start + w.dur);
            }
          }
          break;
        }
        case 'chain':
          this.srcX = e.from.x;
          this.srcY = e.from.y;
          this.hasSrc = true;
          break;
        case 'surface': {
          const s = findUnit(state, e.unit);
          let u = m.byId.get(e.unit);
          if (!u) {
            u = newUnitView(e.unit);
            m.byId.set(e.unit, u);
            m.units.push(u);
          }
          if (s) copyUnit(u, s);
          u.def = e.def;
          u.x = e.at.x;
          u.y = e.at.y;
          u.intent = null;
          u.alpha = 0;
          u.lift = -0.6;
          m.spawns = m.spawns.filter((p) => p.x !== e.at.x || p.y !== e.at.y);
          const a = this.add('surface', this.slot(u.id), TIMING.surface, u);
          at(a);
          break;
        }
        case 'spawnBlocked':
          m.spawns = m.spawns.filter((p) => p.x !== e.at.x || p.y !== e.at.y);
          break;
        case 'bossDive':
        case 'bossRise': {
          // bosses14: the boss sinks into its tile (or comes back up); the models ease it.
          for (const id of e.units) {
            const u = m.byId.get(id);
            if (u) {
              u.submerged = e.type === 'bossDive';
              if (u.submerged) u.intent = null;
            }
          }
          break;
        }
        case 'bossPhase': {
          const u = m.byId.get(e.unit);
          if (u) {
            u.def = e.def;
            u.hp = e.hp;
            u.maxHp = e.hp;
          }
          break;
        }
        default:
          break;
      }
    }
    this.carrySrc = this.hasSrc && events.length === 1 && events[0]!.type === 'cast';
    const only = events.length === 1 ? events[0]! : null;
    this.castWas = only && only.type === 'cast' ? only.ability : null;
    return Math.max(0, end - this.clock) + Math.min(MAX_HOLD, hold) + sig;
  }

  /**
   * fx11 (kit11 hurl): a slam at the end of a flight. Both sides take their blow at contact (the
   * damage events read `bumpAt`); the board stops hard and kicks along the throw; the one big
   * word says what happened: CAROM! when it hit a unit, SLAMMED! otherwise. Returns the stop.
   */
  private slam(a: Anim, carom: boolean, j: Pick<Floaters, 'pop'> | null, wall = false): number {
    const dx = a.bx - a.ax;
    const dy = a.by - a.ay;
    const t = a.start + HURL_CONTACT;
    this.srcX = a.ax - dx;
    this.srcY = a.ay - dy;
    this.hasSrc = dx !== 0 || dy !== 0;
    this.bumpAt.set(a.ax + a.ay * 64, t);
    this.bumpAt.set(a.bx + a.by * 64, t);
    // hurl12: the storm wall is the strongest tier (impact `wall`): the stop and the kick.
    const hold = this.impactAt(t, 0, null, 0, false, 'slam', null, false, a.ax, a.ay, 0, wall);
    // hurl12 (critic11 P2: CAROM!'s -3s rose ~1 s after the hit): the big word took the stage
    // at contact over both units' heads, so each number found no clear spot by its unit and waited
    // out MAX_WAIT behind it. The numbers are the hit: they pop at contact (one stagger apart) and
    // the word follows them, placed clear of them.
    const after = POP_STAGGER + 0.02;
    if (carom || !this.slamKill)
      j?.pop(
        carom ? 'combo' : 'sunk',
        carom ? JUICE_WORDS.carom : JUICE_WORDS.slammed,
        (a.ax + a.bx) / 2,
        (a.ay + a.by) / 2,
        1.25,
        t - this.clock + after,
      );
    return hold;
  }

  /**
   * feel7 C2: the attacker's tell (an ember flash, its act pose) and, for a melee blow, the
   * rear-and-lunge that carries the hit; the group's blows wait `ATTACK_LEAD` for it.
   */
  private windUp(u: UnitView, it: Extract<GameEvent, { type: 'attack' }>['intent']): Anim {
    this.impact.flash(u.id, TELL, TELL_MS);
    u.pose = 'act';
    const melee = it.kind === 'melee' || it.kind === 'sweep';
    // sync10: a lob's blow waits for its glob to land, as a melee one for its lunge.
    this.lead = Math.max(this.lead, attackLead(it));
    const a = this.add('lunge', this.clock, melee ? ATTACK_LEAD + LUNGE_BACK : 0.2, u);
    a.ax = u.x;
    a.ay = u.y;
    if (melee) {
      const l = Math.hypot(it.dx, it.dy) || 1;
      a.bx = it.dx / l;
      a.by = it.dy / l;
      this.face(u, it.dx, it.dy);
    }
    return a;
  }

  /** A living wright stands on a tile just above (x, y) on screen (the camera looks from +x+y). */
  private wrightAbove(x: number, y: number): boolean {
    for (const v of this.model.units) {
      if (v.gone || v.side !== 'wright') continue;
      const dx = Math.round(v.x) - x;
      const dy = Math.round(v.y) - y;
      if (dx <= 0 && dy <= 0 && dx >= -1 && dy >= -1 && dx + dy < 0) return true;
    }
    return false;
  }

  private flash(t: TileView, c: ArrayLike<number>, start: number, dur: number, k: number): Anim {
    t.flashColor[0] = c[0]! * k;
    t.flashColor[1] = c[1]! * k;
    t.flashColor[2] = c[2]! * k;
    return this.add('flash', start, dur, null, t);
  }

  /** sync10: the board time the latest pop went up at (tests time pops against contact). */
  popTime = 0;

  /** This board's clock, seconds (hit-stops hold it; the fx layer's clock keeps step). */
  get time(): number {
    return this.clock;
  }

  /** Put up every waiting pop whose time has come by board time `now`. */
  private flushPops(now: number): void {
    const l = this.later;
    if (l.length === 0) return;
    const j = this.juice;
    let w = 0;
    for (let i = 0; i < l.length; i++) {
      const p = l[i]!;
      if (p.t <= now + 1e-6) {
        this.popTime = now;
        j?.pop(p.kind, p.word, p.x, p.y, p.h, 0, p.opt);
      } else l[w++] = p;
    }
    l.length = w;
  }

  update(dt: number): void {
    this.idle(dt);
    // Hit-stop (impact.ts): a held clock first; then each impact whose time comes in this frame
    // fires, and the rest of the frame goes into the stop it starts.
    const im = this.impact;
    let adv = im.consume(dt);
    let moved = 0;
    while (this.npending > 0 && this.pending[0]!.t <= this.clock + moved + adv) {
      const p = this.pending[0]!;
      const pre = Math.max(0, Math.min(adv, p.t - (this.clock + moved)));
      moved += pre;
      adv -= pre;
      // Shift the pool down (the fired entry goes to the end, for reuse).
      for (let i = 1; i < this.npending; i++) this.pending[i - 1] = this.pending[i]!;
      this.pending[--this.npending] = p;
      // The blow's number goes up on its stop's first frame, with the flash and the sound.
      this.flushPops(this.clock + moved);
      this.fire(p);
      adv = im.consume(adv);
    }
    dt = moved + adv;
    if (dt <= 0) return;
    this.clock += dt;
    const now = this.clock;
    this.flushPops(now);
    let w = 0;
    for (let i = 0; i < this.anims.length; i++) {
      const a = this.anims[i]!;
      if (now < a.start) {
        this.anims[w++] = a;
        continue;
      }
      const f = a.dur > 0 ? Math.min(1, (now - a.start) / a.dur) : 1;
      this.apply(a, f);
      if (f < 1) this.anims[w++] = a;
    }
    this.anims.length = w;
  }

  /** The hop on the picked wright and the soft idle bob on the rest. Anims overwrite `lift`. */
  private idle(dt: number): void {
    if (this.reduced) {
      this.hopT = -1;
      return;
    }
    this.bobT += dt;
    const units = this.model.units;
    for (let i = 0; i < units.length; i++) {
      const u = units[i]!;
      if (u.gone || u.side !== 'wright' || u.pose !== 'idle') continue;
      let lift = BOB_H * (0.5 + 0.5 * Math.sin(this.bobT * BOB_W + u.seed * 6.283));
      if (this.hopT >= 0 && u.id === this.hopId) {
        const f = Math.min(1, this.hopT / HOP_T);
        lift += Math.sin(f * Math.PI) * HOP_H;
      }
      u.lift = lift;
    }
    if (this.hopT >= 0) {
      this.hopT += dt;
      if (this.hopT > HOP_T) this.hopT = -1;
    }
  }

  private apply(a: Anim, f: number): void {
    const u = a.unit;
    switch (a.kind) {
      case 'path': {
        if (!u || !a.path) break;
        const p = a.path;
        const segs = p.length - 1;
        const s = Math.min(segs - 1e-6, f * segs);
        const i = Math.floor(s);
        const k = s - i;
        const p0 = p[i]!;
        const p1 = p[i + 1]!;
        u.x = p0.x + (p1.x - p0.x) * k;
        u.y = p0.y + (p1.y - p0.y) * k;
        u.lift = Math.sin(k * Math.PI) * 0.08;
        this.face(u, p1.x - p0.x, p1.y - p0.y);
        if (f >= 1) {
          u.x = p[segs]!.x;
          u.y = p[segs]!.y;
          u.lift = 0;
          u.pose = 'idle';
        }
        break;
      }
      case 'step': {
        if (!u) break;
        if (a.hurl) hurlAt(u, a, f, this.reduced);
        else stepAt(u, a, f, this.reduced);
        break;
      }
      case 'bump': {
        if (!u) break;
        const k = Math.sin(f * Math.PI) * 0.28;
        u.x = a.ax + (a.bx - a.ax) * k;
        u.y = a.ay + (a.by - a.ay) * k;
        u.hit = Math.max(u.hit, f < 1 ? 1 - f : 0);
        break;
      }
      case 'hit': {
        if (!u) break;
        u.hp = a.ax;
        u.hit = f < 1 ? 1 - f : 0;
        u.pose = f < 1 ? 'hit' : 'idle';
        break;
      }
      case 'die': {
        if (!u) break;
        dieAt(u, a.ax, f, a.dur, this.reduced);
        break;
      }
      case 'fall': {
        if (!u) break;
        fallAt(u, a, f, this.reduced);
        break;
      }
      case 'cheer': {
        if (!u) break;
        // Two hops, the second a little lower.
        const h = f < 0.5 ? 1 : 0.6;
        u.lift = Math.abs(Math.sin(f * 2 * Math.PI)) * CHEER_H * h;
        if (f >= 1) u.lift = 0;
        break;
      }
      case 'lunge': {
        if (!u) break;
        const k = this.reduced ? 0 : lungeAt(f * a.dur, a.dur);
        u.x = a.ax + a.bx * k;
        u.y = a.ay + a.by * k;
        if (f >= 1) {
          u.x = a.ax;
          u.y = a.ay;
          if (u.pose === 'act') u.pose = 'idle';
        }
        break;
      }
      case 'eaten': {
        if (!u) break;
        const k = ease(f);
        u.x = a.ax + (a.bx - a.ax) * k;
        u.y = a.ay + (a.by - a.ay) * k;
        u.scale = 1 - 0.85 * k;
        u.lift = -0.2 * k;
        if (f >= 1) u.gone = true;
        break;
      }
      case 'surface': {
        if (!u) break;
        const k = ease(f);
        u.lift = -0.6 * (1 - k);
        u.alpha = Math.min(1, f * 2);
        break;
      }
      case 'shake': {
        if (a.tile) a.tile.shake = 1 - f;
        break;
      }
      case 'flash': {
        if (a.tile) a.tile.flash = 1 - f;
        break;
      }
    }
  }
}

/** The SUNK! stamp's sideways nudge off a wright above it, tiles along each axis (~½ tile on screen). */
const NUDGE = 0.35;

/** The lunge's reach (tiles toward the target) `t` s into a lunge of `dur` (feel7 C2). */
export function lungeAt(t: number, dur: number): number {
  const L = ATTACK_LEAD;
  if (t <= 0 || dur <= 0) return 0;
  if (dur < L) return 0;
  if (t < L * 0.45) return -REAR * ease(t / (L * 0.45));
  if (t < L) return -REAR + (LUNGE + REAR) * ease((t - L * 0.45) / (L * 0.55));
  return LUNGE * (1 - ease(Math.min(1, (t - L) / Math.max(1e-3, dur - L))));
}

/** A death `f` (0..1) of the way through, on the unit's view (feel7 C1/C3). */
export function dieAt(u: UnitView, style: number, f: number, dur: number, reduced: boolean): void {
  const t = f * dur;
  if (style === SHATTERED) {
    // Two frames of white, then nothing: the ice chunks are the body now.
    u.pose = 'hit';
    if (f >= 1) {
      u.gone = true;
      u.pose = 'idle';
      u.alpha = 0;
    }
    return;
  }
  if (style === BOSS_DOWN) {
    // The collapse: it shudders, then goes down turning, into the whirlpool fx draws under it.
    u.pose = t < 0.45 ? 'hit' : 'die';
    const k = ease(Math.min(1, t / dur));
    u.lift = -BOSS_SINK * k * k;
    u.spin = reduced ? 0 : 0.9 * Math.PI * k * k;
    u.tumble = reduced ? 0 : 0.06 * Math.sin(t * 40) * (1 - k);
    u.alpha = 1 - k;
    if (f >= 1) {
      u.gone = true;
      u.tumble = 0;
    }
    return;
  }
  // Sunk: slump to 0.6 tall over 120 ms, then whirl down half a tile into the brine.
  u.pose = 'die';
  u.squat = 1 - 0.4 * ease(Math.min(1, t / 0.12));
  u.spin = reduced ? 0 : 2.5 * Math.PI * f * f;
  u.lift = -0.5 * f * f;
  u.alpha = 1 - f;
  if (f >= 1) u.gone = true;
}

/**
 * fall9: how far a push step into a chasm goes, tiles: it stops at the lip (the chasm tile's
 * near edge), and the fall tips it over from there.
 */
export const LIP = 0.5;
/** fall9: the share of a fall spent tipping over the lip before it drops. */
export const FALL_TIP = 0.22;
/** fall9: how far a shoved unit leans back into the wind while it braces, rad. */
const BRACE_TILT = 0.32;
/** fall9: how far it tips over the lip before it drops, rad. */
const TIP_TILT = 1.25;

/**
 * Tilt unit `u` by `angle` (rad) toward world direction (dx, dy) on the board (a unit vector),
 * as the model's pitch and roll about its own yaw (units `trsFrom`: yaw, then pitch, then roll).
 */
export function tiltToward(u: UnitView, dx: number, dy: number, angle: number): void {
  const yaw = u.facing + u.spin + Math.PI / 2;
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  u.pitch = angle * (dx * sy + dy * cy);
  u.tumble = angle * (-dx * cy + dy * sy);
}

/** fx11: how far a hurled unit pitches into its flight, rad, and its spin per tile, rad. */
const HURL_PITCH = 0.42;
const HURL_SPIN = Math.PI;
/** hurl12: a hurl spins at least this far over its whole flight, rad (a 1-tile throw spins). */
const HURL_SPIN_MIN = Math.PI * 2;
/** hurl12: the flight's arc, tiles high at its peak: a lob for a short hurl, flatter for long. */
const HURL_ARC = 0.32;
/** hurl12: the stretch it leaves the brace with (height scale), easing back as it flies. */
const HURL_STRETCH = 0.2;

/**
 * fx11 (kit11 hurl): one tile of a hurl's flight `f` (0..1) of the way through. The first step
 * braces like a shove (`lean`); then it flies at a constant speed, pitched into the throw and
 * spinning, a little off the ground. The spin is folded into its facing at each tile's end, so
 * the next tile spins on without a jump. hurl12: `seg` of `segs` places the tile in the whole
 * flight: the unit rides one arc over all of it (higher for a short throw), leaves the brace
 * stretched tall and spins at least a full turn, so even a 1-tile hurl reads as a throw.
 */
export function hurlAt(
  u: UnitView,
  a: {
    ax: number;
    ay: number;
    bx: number;
    by: number;
    lean: number;
    seg?: number;
    segs?: number;
  },
  f: number,
  reduced: boolean,
): void {
  const L = a.lean;
  const dx = a.bx - a.ax;
  const dy = a.by - a.ay;
  if (L > 0 && f < L) {
    const k = f / L;
    u.x = a.ax;
    u.y = a.ay;
    if (!reduced) {
      tiltToward(u, -dx, -dy, BRACE_TILT * ease(k));
      u.squat = 1 - 0.18 * ease(k);
    }
    return;
  }
  const g = L > 0 ? (f - L) / (1 - L) : f;
  u.x = a.ax + dx * g;
  u.y = a.ay + dy * g;
  if (!reduced) {
    const segs = Math.max(1, a.segs ?? 1);
    const G = Math.min(1, ((a.seg ?? 0) + g) / segs);
    const arc = HURL_ARC / Math.sqrt(segs);
    u.squat = 1 + HURL_STRETCH * (1 - G) * (1 - G);
    u.lift = 0.12 + arc * Math.sin(G * Math.PI);
    u.spin = Math.max(HURL_SPIN, HURL_SPIN_MIN / segs) * g;
    tiltToward(u, dx, dy, HURL_PITCH);
  }
  if (f >= 1) {
    u.x = a.bx;
    u.y = a.by;
    u.facing += u.spin;
    u.spin = 0;
    u.pitch = 0;
    u.tumble = 0;
    u.lift = 0;
    u.squat = 1;
  }
}

/**
 * A push step `f` (0..1) of the way through (fall9). A hero's shove braces for its first `lean`
 * of the step: the unit leans back into the wind and squats; then it slides, eased out with a
 * little overshoot, and stands up straight as it settles.
 */
export function stepAt(
  u: UnitView,
  a: { ax: number; ay: number; bx: number; by: number; lean: number },
  f: number,
  reduced: boolean,
): void {
  const L = a.lean;
  const len = Math.hypot(a.bx - a.ax, a.by - a.ay) || 1;
  const dx = (a.bx - a.ax) / len;
  const dy = (a.by - a.ay) / len;
  if (L > 0 && f < L) {
    const k = f / L;
    u.x = a.ax;
    u.y = a.ay;
    if (!reduced) {
      // Into the wind: lean back against it and squat, a coil before the shove lets go.
      tiltToward(u, -dx, -dy, BRACE_TILT * ease(k));
      u.squat = 1 - 0.14 * ease(k);
    }
    return;
  }
  const g = L > 0 ? (f - L) / (1 - L) : f;
  const k = reduced ? g : easeBack(g);
  u.x = a.ax + (a.bx - a.ax) * k;
  u.y = a.ay + (a.by - a.ay) * k;
  if (L > 0 && !reduced) {
    // Released: springs up and straightens over the first third of the slide.
    const r = 1 - ease(Math.min(1, g * 3));
    tiltToward(u, -dx, -dy, BRACE_TILT * r);
    u.squat = 1 - 0.14 * r + 0.06 * Math.sin(Math.min(1, g * 3) * Math.PI);
  }
  if (f >= 1) {
    u.pitch = 0;
    u.tumble = 0;
    u.squat = 1;
  }
}

/**
 * A falling unit `f` of the way along its fall (fall9, critic8 P1). It starts at the chasm's lip
 * (the push step stopped it there) and tips over it along the shove (`bx, by`); then, down a hole
 * in the board (`lean` 0), it drops into the dark, shrinking and darkening as it goes; off the
 * board's edge (`lean` 1) it tumbles out and down to the sea, where fx splashes it.
 */
export function fallAt(
  u: UnitView,
  a: { ax: number; ay: number; bx: number; by: number; lean: number },
  f: number,
  reduced: boolean,
): void {
  const sea = a.lean > 0;
  const lipX = a.ax - a.bx * LIP;
  const lipY = a.ay - a.by * LIP;
  if (reduced) {
    // No tumble: it slides in from the lip and sinks away.
    const k = ease(f);
    u.x = lipX + a.bx * LIP * k;
    u.y = lipY + a.by * LIP * k;
    u.lift = (sea ? SEA_Y - 0.4 : HOLE_DROP) * f * f;
    u.alpha = 1 - f;
    if (f >= 1) u.gone = true;
    return;
  }
  if (f < FALL_TIP) {
    // Teeter and tip: its weight goes over the edge, a hair of a dip as the lip gives.
    const k = f / FALL_TIP;
    const e = k * k;
    u.x = lipX + a.bx * 0.22 * e;
    u.y = lipY + a.by * 0.22 * e;
    u.lift = -0.05 * e;
    tiltToward(u, a.bx, a.by, TIP_TILT * 0.55 * e);
    u.alpha = 1;
    u.scale = 1;
    return;
  }
  const g = (f - FALL_TIP) / (1 - FALL_TIP);
  if (sea) {
    // Out over the edge and down to the sea, still turning over.
    const out = 0.22 + (LIP - 0.22 + BLOWN_OUT) * g;
    u.x = lipX + a.bx * out;
    u.y = lipY + a.by * out;
    u.lift = -0.05 + (SEA_Y - 0.35) * g * g;
    tiltToward(u, a.bx, a.by, TIP_TILT * (0.55 + 1.6 * g));
    u.alpha = g < 0.8 ? 1 : 1 - (g - 0.8) / 0.2;
  } else {
    // Down the hole: it drops (gravity), falls on over, shrinks and goes dark under the veils.
    const out = 0.22 + 0.25 * ease(g);
    u.x = lipX + a.bx * out;
    u.y = lipY + a.by * out;
    u.lift = -0.05 + HOLE_DROP * g * g;
    tiltToward(u, a.bx, a.by, TIP_TILT * (0.55 + 0.45 * g));
    u.scale = 1 - 0.45 * g;
    u.alpha = 1 - g;
  }
  if (f >= 1) {
    u.gone = true;
    u.tumble = 0;
    u.pitch = 0;
    u.scale = 1;
  }
}

/** fall9: how deep a unit falls down a hole in the board before it is gone, world units. */
const HOLE_DROP = -1.5;

/** How far a blown-off unit flies past the board's edge, tiles (feel7 C1). */
export const BLOWN_OUT = 1.2;

function findUnit(state: GameState, id: UnitId): Unit | null {
  const units = state.battle?.units;
  if (!units) return null;
  for (const u of units) if (u.id === id) return u;
  return null;
}

/** Events that start a new beat: a step change, a unit acting, a strike, a card drawn. */
const BEAT_STARTS = new Set<GameEvent['type']>([
  'step',
  'move',
  'enemyMove',
  'undoMove',
  'deploy',
  'cast',
  'attack',
  'strike',
  'almanacDraw',
  'weather',
  'intent',
  'spawnMarked',
  'surface',
]);

/**
 * Split one action's events into the groups `play` takes: a new group at every beat start
 * (a step, a unit acting, a strike, a card), everything after it rides along (its chains,
 * pushes, damage and deaths). Consecutive intents and spawn marks share one group.
 */
export function groupEvents(events: readonly GameEvent[]): GameEvent[][] {
  const groups: GameEvent[][] = [];
  let cur: GameEvent[] = [];
  let prev: GameEvent['type'] | null = null;
  for (const e of events) {
    const marks =
      (e.type === 'intent' || e.type === 'spawnMarked') &&
      (prev === 'intent' || prev === 'spawnMarked');
    if (BEAT_STARTS.has(e.type) && !marks && cur.length > 0) {
      groups.push(cur);
      cur = [];
    }
    cur.push(e);
    prev = e.type;
  }
  if (cur.length > 0) groups.push(cur);
  return groups;
}

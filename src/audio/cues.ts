/**
 * Events to sounds. Pure: a group of simultaneous `GameEvent`s (and the state they resolve
 * into) becomes a list of plays (sound, delay, gain, rate, pan), how long the audio wants the
 * scene to hold the group, and how far to duck the music. `index.ts` sends the plays to the
 * engine; `cues.test.ts` checks every event type.
 *
 * Position: the board is iso, so a tile's screen x goes with (x - y); that is the pan. Thunder
 * follows its lightning after a delay that grows with distance from the board's centre (the
 * listener), and Bolt's own thunder (Hesper is on the board) comes sooner than the sky's.
 */
import type { Coord, GameEvent, GameState, WeatherKind } from '../rules/types';

export interface Play {
  sound: string;
  /** Seconds after the group starts. */
  delay: number;
  gain: number;
  rate: number;
  pan: number;
}

export interface CuePlan {
  plays: Play[];
  /** Seconds the audio would like the group held (0 when the sound needs no wait). */
  length: number;
  /** Music duck amount, 0..1. */
  duck: number;
}

const WRIGHTS = new Set(['wren', 'osric', 'hesper']);
/** Bosses that groan as they die (src/content/data/units.json). The Choir's singers sing out. */
const BOSSES = new Set(['maelstrom', 'engine', 'dredger', 'anchor']);
const SINGER = 'singer';

/** At most this many of one sound in a group; the rest only thicken the first few. */
const MAX_SAME = 3;
const STEP_STRIDE = 0.15;
const MAX_STEPS = 5;

/** Stereo pan for a tile on an 8x8 iso board. */
export function panFor(c: Coord | null | undefined, size = 8): number {
  if (!c) return 0;
  const span = Math.max(1, size - 1);
  return Math.max(-0.7, Math.min(0.7, ((c.x - c.y) / span) * 0.7));
}

/** Distance from the board centre, in tiles. */
function distance(c: Coord, size = 8): number {
  const m = (size - 1) / 2;
  return Math.hypot(c.x - m, c.y - m);
}

/** Thunder delay after a strike: the sky's lightning is farther than Hesper's. */
export function thunderDelay(source: 'bolt' | 'squall' | 'engine', c: Coord, size = 8): number {
  const base = source === 'bolt' ? 0.22 : source === 'engine' ? 0.35 : 0.5;
  return base + distance(c, size) * 0.09;
}

/** Chain segments rise in pitch with depth: two semitones a step, capped at an octave. */
export function chainRate(depth: number): number {
  return 2 ** (Math.min(12, Math.max(0, depth) * 2) / 12);
}

/** The storm-glass rings lower as it empties: rate 1 when full, 0.7 when nearly empty. */
export function glassRate(glassAfter: number, glassMax: number): number {
  const f = glassMax > 0 ? Math.max(0, Math.min(1, glassAfter / glassMax)) : 1;
  return 0.7 + 0.3 * f;
}

const WEATHER_STINGER: Record<WeatherKind, string> = {
  rain: 'weather.rain',
  gust: 'weather.gust',
  frost: 'weather.frost',
  squall: 'thunder.far.a',
  fog: 'weather.fog',
  calm: 'weather.calm',
};

/** A melee attacker's wind-up before its blow lands, s (= render/playback `ATTACK_LEAD`). */
export const MELEE_LEAD = 0.12;

const ATTACK_SOUND = {
  melee: 'attack.claw',
  lob: 'attack.spit',
  flood: 'attack.flood',
  pull: 'maelstrom.groan',
  line: 'attack.line',
  strikes: 'engine.clank',
} as const;

function unitPos(state: GameState, id: string): Coord | null {
  const u = state.battle?.units.find((v) => v.id === id);
  return u ? { x: u.x, y: u.y } : null;
}

function unitDef(state: GameState, id: string): string | null {
  return (state.battle?.units.find((v) => v.id === id)?.def as string | undefined) ?? null;
}

/**
 * Plan the sounds for one group of events. `rand` (0..1) adds a small pitch wobble so repeated
 * sounds don't sound stamped.
 */
export function planCues(
  events: readonly GameEvent[],
  state: GameState,
  rand: () => number = Math.random,
): CuePlan {
  const plays: Play[] = [];
  const counts = new Map<string, number>();
  const size = state.battle?.width ?? 8;
  let length = 0;
  let duck = 0;

  // What the group is in the middle of: the Anchor's chain (its drag pushes and bumps), or the
  // Choir's frost song (its ice and freezes, as against the Almanac's frost card).
  let dragging = false;
  let choirFrost = false;
  /** Dug or frozen tiles so far in the group: they sweep along the attack. */
  let tiles = 0;
  /** Juice (D-032): Drowned sunk in this group, and a Drowned hit by a Drowned (COMBO!). */
  let kills = 0;
  let friendlyFire = false;
  /**
   * death7 (feel7 C2/D6): after a melee attacker's claw (its wind-up, at 0) the blow's sounds
   * wait for the lunge to land (render/playback `ATTACK_LEAD`, mirrored here to keep audio pure).
   */
  let lead = 0;
  const wobble = (cents: number) => 2 ** (((rand() * 2 - 1) * cents) / 1200);
  const add = (
    sound: string,
    o: { at?: Coord | null; delay?: number; gain?: number; rate?: number; pan?: number } = {},
  ) => {
    const n = counts.get(sound) ?? 0;
    if (n >= MAX_SAME) return;
    counts.set(sound, n + 1);
    plays.push({
      sound,
      delay: (o.delay ?? 0) + lead + n * 0.04,
      gain: (o.gain ?? 1) / (1 + n * 0.5),
      rate: (o.rate ?? 1) * wobble(25),
      pan: o.pan ?? panFor(o.at, size),
    });
  };
  const hold = (s: number) => {
    length = Math.max(length, s);
  };
  const ducks = (d: number) => {
    duck = Math.max(duck, d);
  };
  const steps = (sound: string, path: readonly Coord[], gain: number) => {
    const n = Math.min(MAX_STEPS, Math.max(0, path.length - 1));
    for (let i = 0; i < n; i++) {
      // Steps are not capped by MAX_SAME: a walk is one gesture.
      plays.push({
        sound,
        delay: i * STEP_STRIDE,
        gain: gain * (i % 2 ? 0.8 : 1),
        rate: wobble(60),
        pan: panFor(path[i + 1], size),
      });
    }
  };

  for (const e of events) {
    switch (e.type) {
      case 'step':
        if (e.step === 'player') add('turn.player', { gain: 0.8 });
        else if (e.step === 'drowned') add('turn.drowned', { gain: 0.8 });
        break;
      case 'battleStart':
        add('battle.start');
        break;
      case 'battleWon':
        add('battle.won');
        ducks(1);
        hold(0.6);
        break;
      case 'battleLost':
        add('battle.lost');
        ducks(1);
        hold(0.6);
        break;
      case 'rewind':
        // D-032: one Undo step (`undone` set) is a quick whoosh, not the full restart's rewind.
        if (e.undone) {
          add('undo.whoosh');
          break;
        }
        add('rewind');
        hold(0.5);
        break;
      case 'deploy':
        add('deploy.land', { at: e.at });
        break;
      case 'move':
        steps('wright.step', e.path, 0.8);
        break;
      case 'undoMove':
        add('undo.whoosh', { at: e.from });
        break;
      case 'cast': {
        const at = e.target;
        if (e.ability === 'bolt') {
          add('bolt.charge', { at });
          hold(0.3);
        } else if (e.ability === 'gust') add('gust.whoosh', { at });
        else if (e.ability === 'draft') add('draft.pull', { at });
        else add('undo.whoosh', { at, rate: 0.75, gain: 0.6 });
        break;
      }
      case 'strike': {
        add('bolt.crack', { at: e.at, gain: e.source === 'bolt' ? 1 : 0.9 });
        const thunder = e.source === 'squall' ? 'thunder.far.b' : 'thunder.near';
        add(thunder, {
          at: e.at,
          delay: thunderDelay(e.source, e.at, size),
          gain: e.source === 'bolt' ? 0.55 : 0.75,
          rate: e.source === 'engine' ? 0.85 : 1,
        });
        ducks(0.7);
        hold(0.15);
        break;
      }
      case 'chain':
        add(e.jump ? 'chain.arc' : 'chain.zap', {
          at: e.to,
          gain: Math.max(0.5, 0.9 - e.depth * 0.06),
          rate: chainRate(e.depth),
        });
        break;
      case 'siphonFed':
        add('siphon.feed', { at: e.at });
        break;
      case 'push':
        if (e.cause === 'drag') {
          dragging = true;
          add('chain.drag', { at: e.to, gain: 0.9 });
        } else add(e.cause === 'slide' ? 'ice.slide' : 'push.slide', { at: e.to, gain: 0.8 });
        break;
      case 'pushResisted':
        add('push.resisted', { at: e.at });
        break;
      case 'pushEdge':
        // Nothing happens at the edge: no sound either.
        break;
      case 'bump':
        add('bump.thud', { at: e.at });
        if (dragging) add('chain.clank', { at: e.at, delay: 0.02, gain: 0.8 });
        ducks(0.3);
        break;
      case 'fall':
        add('fall.chasm', { at: e.at });
        break;
      case 'eaten':
        add('eaten.gulp', { at: e.from });
        ducks(0.4);
        break;
      case 'mired':
        add('mired.squelch', { at: e.at });
        break;
      case 'unmired':
        add('mired.squelch', { at: unitPos(state, e.unit), gain: 0.4, rate: 1.25 });
        break;
      case 'damage': {
        const gain = e.amount > 0 ? Math.min(1, 0.65 + e.amount * 0.15) : 0.45;
        if (e.mods.includes('shatter')) add('ice.shatter', { at: e.at });
        if (e.source === 'attack' && !WRIGHTS.has(e.unit) && e.amount > 0) friendlyFire = true;
        if (WRIGHTS.has(e.unit)) add('hit.wright', { at: e.at, gain });
        else if (e.mods.includes('armor')) add('hit.armor', { at: e.at, gain });
        else add('hit.drowned', { at: e.at, gain });
        break;
      }
      case 'death':
        if (e.side === 'wright') {
          add('death.wright', { at: e.at });
          ducks(0.8);
        } else {
          add('death.drowned', { at: e.at });
          // The juice sting lands just after the hit-stop (render HIT_STOP), rising per kill.
          add('sting.kill', { at: e.at, delay: 0.07, gain: 0.85, rate: 2 ** ((kills * 2) / 12) });
          kills++;
          if (e.def === SINGER) {
            add('choir.fall', { at: e.at });
            ducks(0.6);
          } else if (BOSSES.has(e.def)) {
            add('maelstrom.groan', { at: e.at, rate: 1.15 });
            ducks(0.9);
          }
        }
        break;
      case 'wrightDown':
        add('death.wright', { at: unitPos(state, e.unit) });
        ducks(0.8);
        break;
      case 'houseHit': {
        add('house.hit', { at: e.at });
        if (e.glassAfter <= 0) add('glass.shatter', { delay: 0.12 });
        else
          add('glass.clink', {
            delay: 0.12,
            gain: 0.8,
            rate: glassRate(e.glassAfter, state.battle?.glassMax ?? 7),
            pan: 0,
          });
        ducks(0.6);
        hold(0.2);
        break;
      }
      case 'freeze':
        add('frost.crystal', { at: e.at });
        if (choirFrost && e.cause === 'frost') add('ice.crackle', { at: e.at, rate: 0.85 });
        break;
      case 'thaw':
        if (e.cause === 'roundEnd') add('thaw.drip', { at: e.at, gain: 0.7 });
        break;
      case 'tile':
        if (e.cause === 'flood') add('tile.flood', { at: e.at });
        else if (e.cause === 'dig') add('tile.dig', { at: e.at, delay: 0.08 * tiles++ });
        else if (choirFrost && e.cause === 'frost')
          add('ice.crackle', { at: e.at, gain: 0.8, delay: 0.2 + 0.07 * tiles++ });
        else add('frost.crystal', { at: e.at, gain: 0.55, rate: 0.8 });
        break;
      case 'wet': {
        const mid = e.tiles[Math.floor(e.tiles.length / 2)];
        if (mid) add('rain.patter', { at: mid, gain: 0.8 });
        break;
      }
      case 'dry':
        break;
      case 'almanacDraw':
        add('almanac.draw', { gain: 0.8 });
        break;
      case 'weather':
        add(WEATHER_STINGER[e.card.kind], { gain: e.card.kind === 'squall' ? 0.8 : 0.7 });
        if (e.card.kind === 'squall') add('weather.rain', { gain: 0.5 });
        break;
      case 'calm':
        // The weather event already rang the calm bell.
        break;
      case 'enemyMove':
        steps('drowned.step', e.path, 0.7);
        break;
      case 'intent':
        if (e.intent) add('intent.tick', { at: unitPos(state, e.unit), gain: 0.6 });
        break;
      case 'attack': {
        const at = e.tiles[0] ?? unitPos(state, e.unit);
        const i = e.intent;
        dragging = i.kind === 'line' && (i.drag ?? 0) > 0;
        choirFrost = i.kind === 'flood' && i.frost === true;
        if (dragging) {
          // The Anchor's chain: cast from its edge (the first tile of the line).
          add('chain.cast', { at });
          ducks(0.5);
        } else if (choirFrost) {
          add('choir.frost', { at });
          ducks(0.6);
          hold(0.3);
        } else if (i.kind === 'flood' && unitDef(state, e.unit) === SINGER) {
          add('choir.swell', { at });
          add('attack.flood', { at, delay: 0.25, gain: 0.7 });
          ducks(0.6);
          hold(0.3);
        } else add(ATTACK_SOUND[i.kind], { at });
        if (i.kind === 'pull') ducks(0.8);
        if (i.kind === 'melee') lead = MELEE_LEAD;
        break;
      }
      case 'attackSkipped':
        add('hit.armor', { at: unitPos(state, e.unit), gain: 0.4, rate: 1.5 });
        break;
      case 'spawnMarked':
        if (e.marks.some((m) => !m.hidden)) add('spawn.bubbles', { gain: 0.8 });
        break;
      case 'spawnBlocked':
        add('bump.thud', { at: e.at });
        break;
      case 'surface':
        add('drowned.surface', { at: e.at });
        break;
      case 'bossPhase':
        add('maelstrom.groan', { at: unitPos(state, e.unit) });
        add('engine.clank', { delay: 0.8 });
        ducks(1);
        hold(0.8);
        break;
      case 'glassRestored':
        add('glass.restored');
        break;
      case 'coreGained':
        add('core.gained');
        break;
      case 'upgradePicked':
        add('core.gained', { rate: 1.12, gain: 0.8 });
        break;
      default: {
        const never: never = e;
        void never;
      }
    }
  }
  if (kills >= 2 || friendlyFire) add('sting.combo', { delay: 0.2, gain: 0.9, pan: 0 });
  return { plays, length, duck };
}

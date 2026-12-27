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
import { WEATHER, WEATHER_KINDS, WRIGHT_IDS } from '../content/registry';
import {
  ATTACK_LEAD,
  attackLead,
  BUMP_CONTACT,
  blowContact,
  houseContact,
  STRIKE_LAND,
} from '../fx/contact';
import { SHOVE_LEAN } from '../fx/durations';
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
  /**
   * The duck's shape when it is a hero's wind-up (D4): seconds to sink, to hold, and to come
   * back. Absent: the layer's default (fast in, long out) for big events.
   */
  duckShape?: { attack: number; hold: number; release: number };
}

const WRIGHTS: ReadonlySet<string> = new Set(WRIGHT_IDS);
/** Bosses that groan as they die (src/content/data/units.json). The Choir's singers sing out. */
const BOSSES = new Set(['maelstrom', 'engine', 'dredger', 'anchor']);
const SINGER = 'singer';

/** At most this many of one sound in a group; the rest only thicken the first few. */
const MAX_SAME = 3;
/** Hits may run longer: equal hits step up a semitone and down 1.5 dB each (D5). */
const MAX_SAME_HIT = 5;
/**
 * audiopass critic: the Drowned's every-turn chatter (marks bubbling, a Drowned surfacing, a
 * siphon drinking) measured 5 to 13 dB over the player's own kill and bolt (spawn.bubbles −16.6
 * dBFS short-term, sting.kill −29.6). It sits 6 dB down now, so the payoff is the loud part.
 */
export const ROUTINE = 0.5;
/** D5: the most sfx one group sends (a walk counts once), by priority. */
export const VOICE_CAP = 6;

/**
 * Hero wind-ups (feel7 §2(b), shared timeline): seconds from the confirm tap to the impact.
 * The audio hold for Bolt follows it (0.3 → 0.18), so sound and sight agree.
 */
export const CAST_LEAD = { bolt: 0.18, gust: 0.15, draft: 0.15, rime: 0.16 } as const;
/**
 * sync10: when blows land comes from fx/contact, shared with the board and the fx (it was
 * mirrored here, and had drifted: the melee lead was 0.12 to the board's 0.18). Lightning lands
 * as its stroke reaches the ground, a bump at its wall; D6: the Drowned's growl leads its blow
 * by the melee attacker's rear-and-lunge (`ATTACK_LEAD`).
 */
export { ATTACK_LEAD, BUMP_CONTACT, STRIKE_LAND };
/** D4: the music sinks −6 dB (gain 0.5 at `DUCK_DEPTH` 0.7) over the wind-up, back in 0.4 s. */
export const WINDUP_DUCK = 0.72;

/** Drowned voices by size: the small ones sit higher, the shellback lower (death, growl). */
const VOICE_RATE: Record<string, number> = {
  beetle: 1.15,
  spitter: 1.08,
  siphon: 1,
  tidecaller: 0.94,
  harpooner: 0.98,
  raker: 1.04,
  shellback: 0.84,
  singer: 1.2,
};
export function voiceRate(def: string | null | undefined): number {
  return (def && VOICE_RATE[def]) || 1;
}

/** D5 priority, low first: kill > damage > crack > thunder > the rest. */
export function priority(sound: string): number {
  if (
    sound.startsWith('death.') ||
    sound === 'sting.kill' ||
    sound === 'sting.combo' ||
    sound === 'choir.fall' ||
    sound === 'maelstrom.groan'
  )
    return 0;
  if (
    sound.startsWith('hit.') ||
    sound === 'ice.shatter' ||
    sound === 'bump.thud' ||
    sound === 'house.hit' ||
    sound.startsWith('glass.')
  )
    return 1;
  if (sound === 'bolt.crack' || sound.startsWith('chain.') || sound === 'gust.blast') return 2;
  if (sound.startsWith('thunder.')) return 3;
  return 4;
}

/** Keep the `cap` most important plays (D5); a walk's steps count as one. Order is kept. */
export function capVoices(plays: Play[], cap = VOICE_CAP): Play[] {
  const isStep = (p: Play) => p.sound.endsWith('.step');
  const voices = plays.filter((p) => !isStep(p));
  const stepped = voices.length < plays.length ? 1 : 0;
  if (voices.length + stepped <= cap) return plays;
  const keep = new Set(
    voices
      .map((p, i) => ({ p, i, k: priority(p.sound) }))
      .sort((a, b) => a.k - b.k || a.i - b.i)
      .slice(0, cap - stepped)
      .map((v) => v.p),
  );
  return plays.filter((p) => isStep(p) || keep.has(p));
}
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

const WEATHER_STINGER: Readonly<Record<WeatherKind, string>> = Object.fromEntries(
  WEATHER_KINDS.map((k) => [k, WEATHER[k].stinger]),
) as Record<WeatherKind, string>;

/** A melee attacker's wind-up before its blow lands, s (= render/playback `ATTACK_LEAD`). */
export const MELEE_LEAD = ATTACK_LEAD;

const ATTACK_SOUND = {
  melee: 'attack.claw',
  sweep: 'attack.claw',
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
  /** C1 death causes seen so far in the group, by unit. */
  const shattered = new Set<string>();
  const fell = new Set<string>();
  /** fx11: hurled units whose whoosh has sounded this group. */
  const hurled = new Set<string>();
  /** Where a bump landed (D3: a killing bump adds a thud an octave lower). */
  let bumped: Coord | null = null;
  const wobble = (cents: number) => 2 ** (((rand() * 2 - 1) * cents) / 1200);
  const add = (
    sound: string,
    o: { at?: Coord | null; delay?: number; gain?: number; rate?: number; pan?: number } = {},
  ) => {
    const n = counts.get(sound) ?? 0;
    const hitLayer = sound.startsWith('hit.');
    if (n >= (hitLayer ? MAX_SAME_HIT : MAX_SAME)) return;
    counts.set(sound, n + 1);
    plays.push({
      sound,
      delay: (o.delay ?? 0) + lead + n * 0.04,
      // D5: equal hits rise a semitone and fall 1.5 dB each, so a chain climbs, not smears.
      gain: hitLayer ? (o.gain ?? 1) * 10 ** ((-1.5 * n) / 20) : (o.gain ?? 1) / (1 + n * 0.5),
      rate: (o.rate ?? 1) * (hitLayer ? 2 ** (n / 12) : 1) * wobble(25),
      pan: o.pan ?? panFor(o.at, size),
    });
  };
  const hold = (s: number) => {
    length = Math.max(length, s);
  };
  const ducks = (d: number) => {
    duck = Math.max(duck, d);
  };
  let windup = false;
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
        add('rewind', { gain: 0.6 });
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
          hold(CAST_LEAD.bolt);
        } else if (e.ability === 'gust') {
          // D3: the breath in over the wind-up, the blast at the impact.
          add('gust.inhale', { at: unitPos(state, e.unit) ?? at });
          add('gust.blast', { at, delay: CAST_LEAD.gust });
        } else if (e.ability === 'draft') add('draft.pull', { at });
        else {
          add('rime.cast', { at });
          // fx11 (kit11 lance): the crystal charge, rising into the lance as it leaves her.
          add('frost.crystal', { at, delay: 0.06, gain: 0.7, rate: 1.35 });
        }
        // D4: the music draws back over the wind-up, so the impact lands in a gap.
        ducks(WINDUP_DUCK);
        windup = true;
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
        add('siphon.feed', { at: e.at, gain: ROUTINE });
        break;
      case 'push':
        if (e.cause === 'gust') {
          // fx11 (kit11 hurl): one whoosh for the throw (never a slide per tile), pitched up by
          // how far it flies; the slam's thud is the board's blow (blows.ts 'slam').
          if (hurled.has(e.unit)) break;
          let tiles = 0;
          for (const x of events) if (x.type === 'push' && x.unit === e.unit) tiles++;
          hurled.add(e.unit);
          add('gust.whoosh', {
            at: e.from,
            delay: SHOVE_LEAN,
            gain: 0.9,
            rate: 0.9 + Math.min(5, tiles) * 0.07,
          });
          break;
        }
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
        // The thud itself lands on the contact frame, from the board's blow (blows.ts).
        bumped = bumped ?? e.at;
        if (dragging) add('chain.clank', { at: e.at, delay: BUMP_CONTACT + 0.02, gain: 0.8 });
        ducks(0.3);
        break;
      case 'fall':
        add('fall.chasm', { at: e.at });
        fell.add(e.unit);
        break;
      case 'eaten':
        add('eaten.gulp', { at: e.from });
        ducks(0.4);
        break;
      case 'mired':
        add('mired.squelch', { at: e.at });
        // audiopass: DIG STOPPED! Lightning jams a digging boss: its works grind to a halt.
        if (BOSSES.has(unitDef(state, e.unit) ?? '')) add('jam.stop', { at: e.at, delay: 0.05 });
        break;
      case 'unmired':
        add('mired.squelch', { at: unitPos(state, e.unit), gain: 0.4, rate: 1.25 });
        break;
      case 'damage': {
        const gain = e.amount > 0 ? Math.min(1, 0.65 + e.amount * 0.15) : 0.45;
        // The hit layer meets the board's blow at its contact (fx/contact): lightning once its
        // stroke is down, a link with its arc, Rime's bite as the lance arrives, the wind's as the
        // brace gives, a bump at its wall; an attacker's waits on `lead`. The thump: blows.ts.
        const delay = e.source === 'attack' ? 0 : blowContact(e, events);
        if (e.mods.includes('shatter')) {
          add('ice.shatter', { at: e.at, delay });
          // fx11 (kit11 lance): the encased target bursts like a pane: glass breaking with it.
          if (e.source === 'rime') add('glass.shatter', { at: e.at, delay, gain: 0.55, rate: 1.4 });
          // fx8: a shatter that leaves the unit standing still breaks its ice audibly: the
          // shattering death's glass crack, a touch softer (the kill keeps the full one).
          if (e.hpAfter > 0) add('death.shatter', { at: e.at, delay: delay + 0.02, gain: 0.7 });
          shattered.add(e.unit);
        }
        if (e.source === 'attack' && !WRIGHTS.has(e.unit) && e.amount > 0) friendlyFire = true;
        if (WRIGHTS.has(e.unit)) add('hit.wright', { at: e.at, gain, delay });
        else if (e.mods.includes('armor')) add('hit.armor', { at: e.at, gain, delay });
        else add('hit.drowned', { at: e.at, gain, delay });
        break;
      }
      case 'death':
        if (e.side === 'wright') {
          add('death.wright', { at: e.at });
          ducks(0.8);
        } else {
          // C1: a death says how. Ice breaks into shards, a body over the edge is flung away
          // (the fall's whistle and splash follow), anything else sinks gurgling.
          const rate = voiceRate(e.def);
          if (shattered.has(e.unit)) add('death.shatter', { at: e.at, delay: 0.05 });
          else if (fell.has(e.unit)) add('death.blown', { at: e.at, rate });
          else add('death.drowned', { at: e.at, rate });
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
        // audiopass critic: the rules send `death` (side wright) and then `wrightDown` for the same
        // hero; both played the fall, 40 ms apart at two pans: a smeared double. One fall only.
        if (!events.some((x) => x.type === 'death' && x.unit === e.unit))
          add('death.wright', { at: unitPos(state, e.unit) });
        ducks(0.8);
        break;
      case 'houseHit': {
        // sync10: at contact (an attacker's lead is `lead`; a bump's wall, a stroke's landing).
        const hd = e.cause === 'attack' ? 0 : houseContact(e, events);
        add('house.hit', { at: e.at, delay: hd });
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
        else shattered.add(e.unit);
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
        } else {
          // D6: the rear's growl, then the blow (the anticipation carries the threat).
          add('drowned.growl', { at, rate: voiceRate(unitDef(state, e.unit)), gain: 0.8 });
          add(ATTACK_SOUND[i.kind], {
            at,
            delay: i.kind === 'melee' || i.kind === 'sweep' ? ATTACK_LEAD : 0,
          });
        }
        if (i.kind === 'pull') ducks(0.8);
        // sync10: a spitter's blow waits for its glob to land, as a melee one for its lunge.
        lead = attackLead(i);
        break;
      }
      case 'attackSkipped':
        // audiopass: the skip says why. Frozen: a thin crack of its ice. Jammed (STUCK! NO DIG):
        // the mud and the stalled works, softer than the jam itself.
        if (e.reason === 'mired') {
          add('mired.squelch', { at: unitPos(state, e.unit), gain: 0.6, rate: 0.85 });
          add('jam.stop', { at: unitPos(state, e.unit), gain: 0.6, delay: 0.08 });
        } else add('frost.crystal', { at: unitPos(state, e.unit), gain: 0.45, rate: 1.2 });
        break;
      case 'spawnMarked':
        if (e.marks.some((m) => !m.hidden)) add('spawn.bubbles', { gain: ROUTINE });
        break;
      case 'spawnBlocked':
        add('bump.thud', { at: e.at });
        break;
      case 'surface':
        add('drowned.surface', { at: e.at, gain: ROUTINE });
        break;
      case 'bossPhase':
        add('maelstrom.groan', { at: unitPos(state, e.unit) });
        add('engine.clank', { delay: 0.8 });
        ducks(1);
        hold(0.8);
        break;
      case 'bossDive':
        // bosses14: the boss goes under: one low groan, the called marks bubble on their own.
        add('maelstrom.groan', { at: unitPos(state, e.units[0] ?? ''), gain: 0.7, rate: 1.2 });
        ducks(1);
        break;
      case 'bossRise':
        add('drowned.surface', { at: unitPos(state, e.units[0] ?? ''), rate: 0.7 });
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
  // depth24 (chain-kill peak): two kills in one action ring louder; three or more add a second,
  // higher sting on the CHAIN ×n word.
  if (kills >= 2 || friendlyFire)
    add('sting.combo', { delay: 0.2, gain: kills >= 2 ? 1 : 0.9, pan: 0 });
  if (kills >= 3) add('sting.combo', { delay: 0.34, gain: 0.8, rate: 1.26, pan: 0 });
  // D3: a bump that kills slams: the thud again, an octave down, on the contact.
  if (bumped && kills > 0)
    add('bump.thud', { at: bumped, delay: BUMP_CONTACT, rate: 0.5, gain: 0.9 });
  const plan: CuePlan = { plays: capVoices(plays), length, duck };
  // D4: a wind-up with nothing bigger in it sinks over the anticipation and comes back fast.
  if (windup && duck <= WINDUP_DUCK)
    plan.duckShape = { attack: CAST_LEAD.bolt, hold: 0.25, release: 0.4 };
  return plan;
}

/**
 * audiopass (mix): loud onsets across groups. VOICE_CAP holds one group to 6 sounds, but a fast
 * enemy turn (Skip, or groups 0.2 s apart) landed 8 kills, hits and house hits inside 120 ms
 * (the critic render: peak 1.26 before the limiter). At most `LOUD_MAX` loud onsets (priority
 * 0 or 1) start in any `LOUD_WINDOW`; the rest step later by `LOUD_STAGGER` (twice at most, so
 * a sound never drifts far from its picture) and then only get quieter, −2 dB a step.
 */
export const LOUD_WINDOW = 0.12;
export const LOUD_MAX = 3;
export const LOUD_STAGGER = 0.045;

/**
 * Spread `plays` (a group starting at `now`, seconds) against `recent`, the start times of the
 * loud onsets already scheduled. `recent` is pruned and appended to. Returns new plays.
 */
export function spreadLoud(plays: readonly Play[], recent: number[], now: number): Play[] {
  for (let i = recent.length - 1; i >= 0; i--) if (recent[i]! < now - 1) recent.splice(i, 1);
  const order = plays.map((p, i) => ({ p, i })).sort((a, b) => a.p.delay - b.p.delay);
  const out = plays.slice();
  for (const { p, i } of order) {
    if (priority(p.sound) > 1) continue;
    let t = now + p.delay;
    let gain = p.gain;
    const busy = (at: number) =>
      recent.reduce((n, r) => n + (r > at - LOUD_WINDOW && r <= at + 1e-6 ? 1 : 0), 0);
    let steps = 0;
    while (busy(t) >= LOUD_MAX && steps < 4) {
      if (steps < 2) t += LOUD_STAGGER;
      gain *= 10 ** (-2 / 20);
      steps++;
    }
    recent.push(t);
    if (steps > 0) out[i] = { ...p, delay: t - now, gain };
  }
  return out;
}

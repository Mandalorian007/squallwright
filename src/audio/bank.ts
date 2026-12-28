/**
 * The Squallwright sound bank: every named sound as data (an engine `SoundSpec`, its bus, its
 * voice cap and its render group). Pure: `index.ts` defines these on the engine, and
 * `bank.test.ts` validates every spec in Node.
 *
 * Sonic identity: everything sits in D (D dorian, a shanty mode). Lightning is white noise and
 * crackle with a brown-noise body; the Drowned are wet, low and gurgling; cold is high glass;
 * houses ring the storm-glass, a glass bell that drops in pitch as the glass empties. The world
 * is an open fen under rain, so the shared reverb is long and dark (index.ts).
 */
import {
  type Envelope,
  type Layer,
  loopSafeFreq,
  midiToHz,
  type OutputBus,
  type SoundSpec,
} from '@thunderclap-engine/engine/audio';
import {
  at,
  bell,
  bp,
  crackle,
  formant,
  HOLD,
  hit,
  hp,
  loopSpec,
  lp,
  noise,
  oneShot,
  swell,
  tone,
  type Vowel,
} from './synth';

/** Render priority after boot: 0 first (UI), 3 last (music phrases). */
export type RenderGroup = 0 | 1 | 2 | 3;

export interface SoundDef {
  spec: SoundSpec;
  bus: OutputBus;
  maxVoices?: number;
  group: RenderGroup;
}

const hz = midiToHz;
const def = (spec: SoundSpec, bus: OutputBus, group: RenderGroup, maxVoices = 4): SoundDef => ({
  spec,
  bus,
  group,
  maxVoices,
});
const sfx = (spec: SoundSpec, group: RenderGroup = 1, maxVoices = 4) =>
  def(spec, 'sfx', group, maxVoices);

// ------------------------------------------------------------------------------------ UI

const ui = {
  /** A dry wooden tick. */
  'ui.tap': def(
    oneShot(
      [
        tone('sine', 1700, hit(0.035), { freqEnd: 1100, glide: 0.02, gain: 0.7 }),
        noise('white', 1, hit(0.012), { filter: hp(3200), gain: 0.35 }),
        noise('brown', 2, hit(0.03), { filter: bp(600, 2), gain: 0.4 }),
      ],
      0.45,
    ),
    'ui',
    0,
    6,
  ),
  /** Two rising glass notes, A5 then E6. */
  'ui.select': def(
    oneShot(
      [
        bell(hz(81), 0.22, { ratio: 3, index: 0.8, gain: 0.6 }),
        ...at(0.055, [bell(hz(88), 0.3, { ratio: 3, index: 0.6, gain: 0.5 })]),
        noise('white', 3, hit(0.01), { filter: hp(4000), gain: 0.2 }),
      ],
      0.42,
    ),
    'ui',
    0,
  ),
  /** A low muffled double knock: no. */
  'ui.invalid': def(
    oneShot(
      [
        tone('square', 150, hit(0.07), { filter: lp(700), gain: 0.6 }),
        ...at(0.1, [tone('square', 138, hit(0.09), { filter: lp(600), gain: 0.6 })]),
        noise('brown', 4, hit(0.05), { filter: lp(400), gain: 0.5 }),
      ],
      0.45,
    ),
    'ui',
    0,
  ),
  /** A lamp-warm bell, D5 with a fifth above. */
  'ui.confirm': def(
    oneShot(
      [
        bell(hz(74), 0.55, { ratio: 3.5, index: 1.4, gain: 0.6 }),
        ...at(0.07, [bell(hz(81), 0.6, { ratio: 2, index: 0.7, gain: 0.45 })]),
        tone('sine', hz(62), hit(0.4), { gain: 0.25 }),
      ],
      0.5,
    ),
    'ui',
    0,
  ),
  /** A soft fall. */
  'ui.cancel': def(
    oneShot(
      [
        tone('triangle', hz(81), hit(0.16), { freqEnd: hz(74), glide: 0.1, gain: 0.6 }),
        noise('pink', 5, hit(0.08), { filter: bp(1200, 1.2, 500), gain: 0.25 }),
      ],
      0.4,
    ),
    'ui',
    0,
  ),
  /**
   * audiopass: End turn's first tap asks ("Osric can still act"): D5 up to E5, a question left
   * open, softer than Confirm's bell so the second tap's bell is the answer.
   */
  'ui.ask': def(
    oneShot(
      [
        bell(hz(74), 0.25, { ratio: 3, index: 0.6, gain: 0.5 }),
        ...at(0.09, [bell(hz(76), 0.4, { ratio: 3, index: 0.5, gain: 0.45 })]),
      ],
      0.36,
    ),
    'ui',
    0,
    2,
  ),
  /**
   * audiopass: the aimed hit would hurt a hero (the amber chip, Bolt's amber path): a soft
   * falling half step on a wooden tone. A caution, not the refusal's knock and not an alarm.
   */
  'ui.warn': def(
    oneShot(
      [
        tone('triangle', hz(69), hit(0.14), { gain: 0.55, filter: lp(2400) }),
        ...at(0.11, [tone('triangle', hz(68), hit(0.2), { gain: 0.5, filter: lp(2000) })]),
        noise('brown', 6, hit(0.04), { filter: bp(700, 2), gain: 0.3 }),
      ],
      0.4,
    ),
    'ui',
    0,
    2,
  ),
  /** audiopass: a story line arrives: a short paper turn, nearly under the music. */
  'ui.page': def(
    oneShot(
      [
        noise('pink', 7, swell(0.03, 0.12), { filter: bp(2200, 0.9, 1400), gain: 0.5 }),
        tone('sine', hz(86), hit(0.18), { gain: 0.12, start: 0.03 }),
      ],
      0.22,
    ),
    'ui',
    0,
    2,
  ),
} satisfies Record<string, SoundDef>;

// ---------------------------------------------------------------------------- lightning

/** Distant thunder: a soft first edge, then a long uneven roll. */
function thunderFar(seed: number, length: number): SoundSpec {
  return oneShot(
    [
      noise('brown', seed, swell(0.25, 1.4), { filter: lp(420, 140), gain: 0.8 }),
      noise('brown', seed + 1, swell(0.5, length), {
        filter: lp(180),
        tremolo: { rate: 2.6, depth: 0.55 },
        start: 0.35,
        gain: 1,
      }),
      noise('pink', seed + 2, swell(0.3, length * 0.6), {
        filter: lp(260),
        tremolo: { rate: 4.4, depth: 0.7 },
        start: 0.9,
        gain: 0.5,
      }),
    ],
    0.7,
  );
}

const lightning = {
  /** Hesper drawing the bolt down: a rising buzz and gathering sparks. */
  'bolt.charge': sfx(
    oneShot([
      tone('sawtooth', 160, swell(0.32, 0.06), {
        freqEnd: 1400,
        glide: 0.34,
        filter: bp(900, 1.5, 3200),
        gain: 0.45,
      }),
      crackle(70, 11, swell(0.3, 0.06), { filter: hp(2200), gain: 0.6 }),
      noise('white', 12, swell(0.3, 0.05), { filter: bp(1500, 2, 5000), gain: 0.2 }),
    ]),
    1,
    3,
  ),
  /** The strike itself: a white crack, a sizzle and a body blow. */
  'bolt.crack': sfx(
    oneShot(
      [
        noise('white', 13, hit(0.13, 0.001), { filter: hp(1400), gain: 1 }),
        crackle(320, 14, hit(0.28), { filter: hp(1800), gain: 0.7 }),
        tone('sawtooth', 3200, hit(0.07, 0.001), { freqEnd: 180, glide: 0.06, gain: 0.35 }),
        noise('brown', 15, hit(0.45), { filter: lp(320), gain: 0.9 }),
        tone('sine', 70, hit(0.5), { freqEnd: 38, glide: 0.4, gain: 0.7 }),
      ],
      0.9,
    ),
    0,
    3,
  ),
  /** Thunder close by: a crack splitting into a heavy roll. */
  'thunder.near': sfx(
    oneShot(
      [
        noise('brown', 16, hit(1.6, 0.01), { filter: lp(1100, 160), gain: 1 }),
        noise('pink', 17, swell(0.15, 2.4), {
          filter: lp(380),
          tremolo: { rate: 6.5, depth: 0.5 },
          start: 0.1,
          gain: 0.7,
        }),
        noise('brown', 18, swell(0.4, 2.6), {
          filter: lp(120),
          tremolo: { rate: 2.2, depth: 0.4 },
          start: 0.25,
          gain: 1,
        }),
      ],
      0.85,
    ),
    1,
    3,
  ),
  'thunder.far.a': sfx(thunderFar(21, 2.8), 2, 2),
  'thunder.far.b': sfx(thunderFar(31, 3.6), 2, 2),
  /** One chain segment: a short electric snap. Played faster with each chain depth. */
  'chain.zap': sfx(
    oneShot(
      [
        crackle(420, 41, hit(0.1), { filter: bp(3000, 0.9), gain: 0.9 }),
        tone('square', 1300, hit(0.05), { freqEnd: 650, glide: 0.05, filter: lp(4000), gain: 0.3 }),
        noise('white', 42, hit(0.03, 0.001), { filter: hp(4500), gain: 0.5 }),
      ],
      0.7,
    ),
    0,
    6,
  ),
  /** An Arc jump over a gap: a longer, brighter sizzle through the air. */
  'chain.arc': sfx(
    oneShot(
      [
        crackle(520, 43, swell(0.04, 0.22), { filter: bp(4200, 0.8), gain: 0.9 }),
        tone('sawtooth', 900, swell(0.03, 0.2), {
          freqEnd: 2600,
          glide: 0.2,
          filter: bp(2400, 2),
          gain: 0.3,
        }),
        noise('white', 44, hit(0.05, 0.001), { filter: hp(5000), gain: 0.4 }),
      ],
      0.7,
    ),
    1,
    4,
  ),
  /** A Siphon drinking a chain: a down-sucking gurgle and a fed hum. */
  'siphon.feed': sfx(
    oneShot([
      noise('pink', 45, swell(0.05, 0.55), { filter: bp(3200, 2, 260), gain: 0.7 }),
      tone('sine', 900, swell(0.04, 0.55), {
        freqEnd: 110,
        glide: 0.5,
        vibrato: { rate: 17, depth: 70 },
        gain: 0.5,
      }),
      tone('sine', hz(38), swell(0.35, 0.5), { gain: 0.6, tremolo: { rate: 9, depth: 0.5 } }),
      crackle(160, 46, hit(0.25), { filter: hp(2500), gain: 0.35 }),
    ]),
    1,
    3,
  ),
} satisfies Record<string, SoundDef>;

// ------------------------------------------------------------- combat feel (wave 7, audio7)
//
// feel7 §2(d). Each blow is anticipation → impact → follow-through, and these are the layers
// the old bank lacked: a body thump on the hit-stop's first frame, Rime's own voice, Gust's
// breath-in and blast, the Drowned's growl before they strike, deaths that say how, and a boss
// that takes a hit like a hull. Phones can't play 60 Hz, so every low layer carries an upper
// partial (120–250 Hz) that a phone speaker does reproduce; headphones get the floor as well.

const feel = {
  /**
   * D1. The blow itself, on frame 1 of the hit-stop, under the `hit.*` layer: a sine falling
   * 60 → 40 Hz over 70 ms, its octave (120 → 80 Hz) so a phone hears it, and an 8 ms click.
   */
  'impact.thump': sfx(
    oneShot(
      [
        tone('sine', 60, hit(0.07, 0.001), { freqEnd: 40, glide: 0.07, gain: 1 }),
        tone('sine', 120, hit(0.05, 0.001), { freqEnd: 80, glide: 0.05, gain: 0.55 }),
        noise('white', 201, hit(0.008, 0.0005), { filter: bp(2800, 0.9), gain: 0.4 }),
        noise('brown', 202, hit(0.03, 0.001), { filter: lp(320), gain: 0.35 }),
      ],
      0.7,
      0.03,
    ),
    0,
    6,
  ),
  /**
   * A boss takes a hit: a hull struck under water. A 45 → 28 Hz drop with a 110 Hz body, a low
   * iron ring (FM, inharmonic) and a long brown-noise surge.
   */
  'boss.hit': sfx(
    oneShot(
      [
        tone('sine', 45, hit(0.32, 0.002), { freqEnd: 28, glide: 0.28, gain: 1 }),
        tone('sine', 110, hit(0.18, 0.002), { freqEnd: 62, glide: 0.16, gain: 0.6 }),
        bell(hz(38), 0.9, { ratio: 1.41, index: 3.2, gain: 0.45 }),
        noise('brown', 203, hit(0.45, 0.004), { filter: lp(380, 120), gain: 0.7 }),
        noise('white', 204, hit(0.015, 0.0005), { filter: bp(1900, 1.2), gain: 0.35 }),
      ],
      0.8,
    ),
    0,
    2,
  ),
  /**
   * D2. Hesper draws the cold: a rising glass gliss, 160 ms. Two sines a fifth apart sweep
   * 1.17 → 2.35 kHz (D6 to D7) under a breath of high air, and a struck glass partial at the top.
   */
  'rime.cast': sfx(
    oneShot(
      [
        tone('sine', hz(84), swell(0.12, 0.05), { freqEnd: hz(96), glide: 0.14, gain: 0.7 }),
        tone('triangle', hz(91), swell(0.12, 0.05), { freqEnd: hz(103), glide: 0.14, gain: 0.3 }),
        noise('white', 205, swell(0.13, 0.04), { filter: bp(5200, 1.4, 8000), gain: 0.3 }),
        bell(hz(98), 0.22, { ratio: 3.5, index: 1.1, gain: 0.28, start: 0.13 }),
      ],
      0.7,
    ),
    0,
    3,
  ),
  /** D2. Ice taking hold at the freeze: a crisp, dry crackle with a high glass tick, 140 ms. */
  'ice.grow': sfx(
    oneShot(
      [
        crackle(520, 206, swell(0.01, 0.13), { filter: hp(3200), gain: 1 }),
        noise('white', 207, hit(0.1, 0.001), { filter: bp(6400, 2.2), gain: 0.45 }),
        tone('sine', 3136, hit(0.06), { freqEnd: 3520, glide: 0.04, gain: 0.18 }),
        noise('brown', 208, hit(0.04), { filter: lp(500), gain: 0.25 }),
      ],
      0.65,
    ),
    0,
    4,
  ),
  /**
   * D3. Osric breathes in: a reverse swell, 150 ms. Pink noise rises 400 → 1800 Hz under a slow
   * attack and stops on a cliff (the blast takes over), with a low draw under it.
   */
  'gust.inhale': sfx(
    oneShot(
      [
        noise('pink', 209, swell(0.14, 0.012), { filter: bp(400, 1, 1800), gain: 1 }),
        noise('brown', 210, swell(0.13, 0.015), { filter: lp(240), gain: 0.45 }),
        noise('white', 211, swell(0.12, 0.01), { filter: bp(3400, 1.6), gain: 0.15 }),
      ],
      0.6,
      0.02,
    ),
    0,
    3,
  ),
  /**
   * D3. The gust lands: a hard-attack blast of air falling 1.6 kHz → 300 Hz over 350 ms, a body
   * of low wind and a 90 → 45 Hz punch on its front.
   */
  'gust.blast': sfx(
    oneShot(
      [
        noise('pink', 212, hit(0.35, 0.004), { filter: bp(1600, 0.7, 300), gain: 1 }),
        noise('brown', 213, hit(0.28, 0.003), { filter: lp(220), gain: 0.7 }),
        noise('white', 214, hit(0.12, 0.002), { filter: hp(2600), gain: 0.3 }),
        tone('sine', 90, hit(0.12, 0.001), { freqEnd: 45, glide: 0.1, gain: 0.6 }),
      ],
      0.8,
    ),
    0,
    3,
  ),
  /**
   * D6. A Drowned rears before it strikes: a wet throat growl, 80 ms. A sawtooth at 70 Hz
   * through a vowel-ish band, rattled at 32 Hz, over gurgling brown noise.
   */
  'drowned.growl': sfx(
    oneShot(
      [
        tone('sawtooth', 70, swell(0.025, 0.06), {
          freqEnd: 58,
          glide: 0.08,
          filter: bp(480, 2.5),
          tremolo: { rate: 32, depth: 0.6 },
          gain: 1,
        }),
        noise('brown', 215, swell(0.02, 0.06), { filter: lp(600), gain: 0.6 }),
      ],
      0.55,
      0.03,
    ),
    1,
    4,
  ),
  /**
   * C1/D. Shattered: the body was ice. Falling shards (four glass partials stepping down, staggered)
   * and a fine dry crackle, 0.6 s; it follows `ice.shatter`'s burst, so it has no attack of its own.
   */
  'death.shatter': sfx(
    oneShot(
      [
        ...[0, 0.06, 0.13, 0.22].map((t, i) =>
          bell(hz(100 - i * 3), 0.32, {
            ratio: 3.4,
            index: 1.4,
            gain: 0.35 - i * 0.05,
            start: t,
            pan: (i % 2 ? 1 : -1) * 0.35,
          }),
        ),
        crackle(260, 216, swell(0.02, 0.45), { filter: hp(4200), gain: 0.5 }),
      ],
      0.6,
    ),
    1,
    3,
  ),
  /**
   * C1/D. Blown off: a body flung over the edge, a short whoosh away (the `fall.chasm` whistle
   * and far splash follow it).
   */
  'death.blown': sfx(
    oneShot(
      [
        noise('pink', 217, swell(0.03, 0.32), { filter: bp(2000, 1, 600), gain: 1 }),
        tone('sine', 520, swell(0.02, 0.3), { freqEnd: 260, glide: 0.3, gain: 0.25 }),
      ],
      0.6,
    ),
    1,
    3,
  ),
  /**
   * C3/D. A boss goes down: a long hull groan into a sinking boom, 1.6 s. The low drop of
   * `boss.hit`, stretched, and a whirlpool of filtered noise draining downward.
   */
  'boss.fall': sfx(
    oneShot(
      [
        tone('sine', 52, hit(1.2, 0.004), { freqEnd: 24, glide: 1.1, gain: 1 }),
        tone('sine', 104, hit(0.6, 0.004), { freqEnd: 48, glide: 0.55, gain: 0.5 }),
        bell(hz(33), 1.5, { ratio: 1.41, index: 3.5, gain: 0.4 }),
        noise('pink', 218, swell(0.4, 1.1), {
          filter: bp(900, 1.2, 160),
          tremolo: { rate: 7, depth: 0.5 },
          gain: 0.7,
          start: 0.25,
        }),
        noise('brown', 219, hit(0.9, 0.006), { filter: lp(260), gain: 0.8 }),
      ],
      0.85,
    ),
    1,
    2,
  ),
} satisfies Record<string, SoundDef>;

// ------------------------------------------------------------------------- forces, water

const forces = {
  /** Osric's bellows: a wide push of air rising in pitch. */
  'gust.whoosh': sfx(
    oneShot([
      noise('pink', 51, swell(0.22, 0.65), { filter: bp(240, 0.8, 1500), gain: 1 }),
      noise('white', 52, swell(0.3, 0.5), { filter: bp(2600, 1.2, 900), gain: 0.25, start: 0.08 }),
      noise('brown', 53, swell(0.12, 0.5), { filter: lp(200), gain: 0.5 }),
    ]),
    1,
    3,
  ),
  /** Draft: air drawn inward, falling. */
  'draft.pull': sfx(
    oneShot([
      noise('pink', 54, swell(0.42, 0.18), { filter: bp(1600, 1, 280), gain: 1 }),
      noise('brown', 55, swell(0.4, 0.2), { filter: lp(260), gain: 0.4 }),
    ]),
    1,
    3,
  ),
  /** A unit shoved a tile: a wet scrape over stone. */
  'push.slide': sfx(
    oneShot([
      noise('brown', 56, swell(0.02, 0.2), {
        filter: bp(450, 2),
        tremolo: { rate: 24, depth: 0.5 },
        gain: 1,
      }),
      noise('white', 57, hit(0.08), { filter: bp(2200, 1.5), gain: 0.2 }),
    ]),
    1,
    6,
  ),
  /** Sliding on ice: a hiss with a skate's ring. */
  'ice.slide': sfx(
    oneShot([
      noise('white', 58, swell(0.03, 0.3), { filter: bp(3600, 1.4), gain: 0.6 }),
      tone('sine', 2400, swell(0.02, 0.3), { freqEnd: 2000, glide: 0.3, gain: 0.12 }),
    ]),
    1,
    6,
  ),
  /** A push that will not take: an anchor's iron clank. */
  'push.resisted': sfx(
    oneShot([
      bell(110, 0.55, { ratio: 2.76, index: 4, gain: 0.7 }),
      noise('brown', 59, hit(0.15), { filter: lp(220), gain: 0.9 }),
      noise('white', 60, hit(0.02), { filter: bp(1800, 2), gain: 0.3 }),
    ]),
    1,
    3,
  ),
  /** Two bodies colliding: a heavy wet thud. */
  'bump.thud': sfx(
    oneShot(
      [
        tone('sine', 120, hit(0.26), { freqEnd: 42, glide: 0.12, gain: 1 }),
        noise('brown', 61, hit(0.1), { filter: lp(520), gain: 0.8 }),
        noise('white', 62, hit(0.02, 0.001), { filter: hp(2200), gain: 0.25 }),
      ],
      0.85,
    ),
    0,
    4,
  ),
  /** Over the edge: a falling whistle, then a far splash in the sea below. */
  'fall.chasm': sfx(
    oneShot([
      tone('sine', 880, swell(0.05, 0.75), { freqEnd: 180, glide: 0.75, gain: 0.3 }),
      noise('pink', 63, swell(0.1, 0.7), { filter: bp(1400, 1, 260), gain: 0.6 }),
      ...at(0.9, [
        noise('white', 64, hit(0.4, 0.004), { filter: lp(1500, 400), gain: 0.5 }),
        noise('brown', 65, hit(0.3), { filter: lp(300), gain: 0.5 }),
      ]),
    ]),
    1,
    3,
  ),
  /** Into water: a slap, a body and droplets settling. */
  'water.splash': sfx(
    oneShot([
      noise('white', 66, hit(0.32, 0.003), { filter: lp(3200, 600), gain: 0.8 }),
      noise('brown', 67, hit(0.28), { filter: lp(420), gain: 0.8 }),
      crackle(110, 68, swell(0.04, 0.5), { filter: bp(2600, 0.8), gain: 0.5 }),
      tone('sine', 420, hit(0.1), { freqEnd: 900, glide: 0.08, gain: 0.15 }),
    ]),
    1,
    4,
  ),
  /** Eaten by the Maelstrom: a crunch swallowed by a low gulp. */
  'eaten.gulp': sfx(
    oneShot([
      tone('sine', 130, swell(0.06, 0.5), { freqEnd: 44, glide: 0.35, gain: 1 }),
      noise('brown', 69, swell(0.05, 0.45), { filter: lp(300), gain: 0.8 }),
      ...at(0.12, [noise('white', 70, hit(0.07, 0.001), { filter: bp(1500, 1.2), gain: 0.6 })]),
      ...at(0.3, [noise('pink', 71, hit(0.3), { filter: bp(500, 3), gain: 0.5 })]),
    ]),
    1,
    3,
  ),
  /**
   * audiopass: DIG STOPPED! (and STUCK! NO DIG): the Dredger's works grinding to a halt in the
   * mud: a low gear that slows and drops, then one dull clunk.
   */
  'jam.stop': sfx(
    oneShot(
      [
        tone('square', 96, swell(0.02, 0.22), {
          freqEnd: 52,
          glide: 0.2,
          gain: 0.5,
          filter: lp(520),
        }),
        noise('brown', 75, swell(0.02, 0.2), { filter: bp(320, 2.5), gain: 0.6 }),
        ...at(0.22, [
          tone('sine', 110, hit(0.14), { freqEnd: 48, glide: 0.08, gain: 0.8 }),
          noise('brown', 76, hit(0.06), { filter: lp(500), gain: 0.5 }),
        ]),
      ],
      0.7,
    ),
    1,
    2,
  ),
  /** Stuck in the mud. */
  'mired.squelch': sfx(
    oneShot([
      noise('brown', 72, hit(0.15), { filter: bp(360, 3), gain: 1 }),
      tone('sine', 220, hit(0.12), { freqEnd: 100, glide: 0.1, gain: 0.5 }),
      ...at(0.09, [noise('pink', 73, hit(0.1), { filter: bp(900, 4), gain: 0.5 })]),
    ]),
    1,
    3,
  ),
} satisfies Record<string, SoundDef>;

// --------------------------------------------------------------------------- damage

const damage = {
  /** A Drowned struck: a wet thwack. */
  'hit.drowned': sfx(
    oneShot([
      noise('white', 81, hit(0.06, 0.001), { filter: bp(1300, 1.2), gain: 0.7 }),
      tone('sine', 180, hit(0.12), { freqEnd: 85, glide: 0.1, gain: 0.8 }),
      noise('brown', 82, hit(0.12), { filter: lp(600), gain: 0.7 }),
    ]),
    0,
    4,
  ),
  /** Armour soaks part of it: the hit rings off a hull. */
  'hit.armor': sfx(
    oneShot([
      bell(340, 0.3, { ratio: 3.1, index: 3, gain: 0.6 }),
      noise('brown', 83, hit(0.1), { filter: lp(500), gain: 0.7 }),
      noise('white', 84, hit(0.03, 0.001), { filter: bp(2600, 2), gain: 0.4 }),
    ]),
    1,
    3,
  ),
  /** A wright hurt: a heavier blow with a short breath. */
  'hit.wright': sfx(
    oneShot([
      tone('sine', 140, hit(0.2), { freqEnd: 60, glide: 0.15, gain: 1 }),
      noise('brown', 85, hit(0.14), { filter: lp(700), gain: 0.7 }),
      tone('sawtooth', 190, hit(0.14), {
        freqEnd: 140,
        glide: 0.12,
        filter: bp(750, 3),
        gain: 0.3,
      }),
      noise('pink', 86, swell(0.03, 0.12), { filter: bp(1100, 2), gain: 0.25, start: 0.05 }),
    ]),
    0,
    3,
  ),
  /** A Drowned dies: it collapses into bubbling water. */
  'death.drowned': sfx(
    oneShot([
      noise('pink', 87, swell(0.02, 0.7), {
        filter: bp(900, 1.5, 180),
        tremolo: { rate: 13, depth: 0.75 },
        gain: 0.9,
      }),
      tone('sine', 210, swell(0.02, 0.6), { freqEnd: 55, glide: 0.55, gain: 0.7 }),
      ...at(0.25, [
        noise('white', 88, hit(0.3, 0.004), { filter: lp(2400, 500), gain: 0.45 }),
        crackle(60, 89, swell(0.1, 0.6), { filter: lp(900), gain: 0.5 }),
      ]),
    ]),
    1,
    3,
  ),
  /** A wright falls: a low, slow iron bell. */
  'death.wright': sfx(
    oneShot(
      [
        bell(hz(43), 2.2, { ratio: 1.4, index: 2.2, gain: 0.8 }),
        bell(hz(50), 1.8, { ratio: 2.01, index: 1, gain: 0.4, start: 0.02 }),
        noise('brown', 90, hit(0.25), { filter: lp(300), gain: 0.6 }),
      ],
      0.75,
    ),
    1,
    2,
  ),
  /** A house hit: timber cracks and a lamp gutters. Paired with a storm-glass clink. */
  'house.hit': sfx(
    oneShot([
      noise('brown', 91, hit(0.22), { filter: bp(480, 1.5), gain: 1 }),
      crackle(260, 92, hit(0.25), { filter: bp(1800, 0.8), gain: 0.6 }),
      noise('white', 93, hit(0.05, 0.001), { filter: bp(2400, 1.5), gain: 0.4 }),
      tone('sine', 95, hit(0.3), { freqEnd: 55, glide: 0.2, gain: 0.6 }),
    ]),
    0,
    3,
  ),
  /**
   * The storm-glass: a struck glass bell. Played slower as the glass empties, so each hit
   * rings lower than the last.
   */
  'glass.clink': sfx(
    oneShot(
      [
        bell(hz(86), 1.3, { ratio: 2.76, index: 1.2, gain: 0.6 }),
        bell(hz(93), 0.9, { ratio: 5.4, index: 0.6, gain: 0.3 }),
        tone('sine', hz(74), hit(1.1), { gain: 0.25 }),
      ],
      0.6,
    ),
    0,
    3,
  ),
  /** The storm-glass empties: it cracks and the shards fall. */
  'glass.shatter': sfx(
    oneShot([
      noise('white', 94, hit(0.35, 0.001), { filter: hp(2800), gain: 0.8 }),
      crackle(240, 95, swell(0.02, 0.9), { filter: hp(2600), gain: 0.7 }),
      bell(hz(91), 0.8, { ratio: 3.7, index: 2.5, gain: 0.5 }),
      bell(hz(98), 0.6, { ratio: 4.3, index: 2, gain: 0.35, start: 0.05 }),
      tone('sine', hz(38), hit(1.2), { gain: 0.6 }),
    ]),
    1,
    2,
  ),
} satisfies Record<string, SoundDef>;

// ----------------------------------------------------------------------------- cold

const cold = {
  /** Frost taking hold: glassy notes crystallising upward over a hiss. */
  'frost.crystal': sfx(
    oneShot(
      [
        ...[0, 0.05, 0.11, 0.18, 0.26].map((t, i) =>
          tone('sine', 1900 + i * 260, hit(0.22), {
            freqEnd: 2600 + i * 320,
            glide: 0.06,
            start: t,
            gain: 0.32,
            pan: (i % 2 ? 1 : -1) * 0.3,
          }),
        ),
        // audiopass critic: the hiss under the chimes was most of the sound (84 % above 5 kHz),
        // and a phone speaker is loudest up there; it is a breath now, the chimes carry it.
        noise('white', 101, swell(0.22, 0.25), { filter: bp(7000, 0.8), gain: 0.16 }),
        crackle(90, 102, swell(0.2, 0.3), { filter: bp(5200, 0.9), gain: 0.24 }),
      ],
      0.6,
    ),
    1,
    3,
  ),
  /** Ice letting go: a crack and a drip. */
  'thaw.drip': sfx(
    oneShot([
      noise('white', 103, hit(0.03, 0.001), { filter: bp(2600, 1.5), gain: 0.6 }),
      ...at(0.12, [tone('sine', 1500, hit(0.1), { freqEnd: 750, glide: 0.06, gain: 0.6 })]),
    ]),
    2,
    4,
  ),
  /** Shatter: a frozen thing broken apart. */
  'ice.shatter': sfx(
    oneShot([
      noise('white', 104, hit(0.2, 0.001), { filter: bp(3600, 0.8), gain: 0.9 }),
      crackle(420, 105, hit(0.4), { filter: hp(2200), gain: 0.8 }),
      bell(1250, 0.4, { ratio: 3.3, index: 3, gain: 0.4 }),
      noise('brown', 106, hit(0.15), { filter: lp(400), gain: 0.6 }),
    ]),
    1,
    3,
  ),
} satisfies Record<string, SoundDef>;

// --------------------------------------------------------------------------- terrain

const terrain = {
  /** Water rushing over ground. */
  'tile.flood': sfx(
    oneShot([
      noise('pink', 111, swell(0.18, 0.85), { filter: lp(1300, 450), gain: 0.9 }),
      noise('brown', 112, swell(0.12, 0.9), { filter: lp(300), gain: 0.8 }),
      crackle(160, 113, swell(0.1, 0.7), { filter: bp(2200, 0.8), gain: 0.4 }),
    ]),
    1,
    3,
  ),
  /**
   * The Dredger turning ground to water: a wet churn. A low grinding slurry, mud bubbling up
   * through it, a gurgle that sinks, and the new channel sloshing in at the end.
   */
  'tile.dig': sfx(
    oneShot([
      noise('brown', 114, swell(0.05, 0.7), {
        filter: bp(240, 1.8, 160),
        tremolo: { rate: 7, depth: 0.75 },
        gain: 1,
      }),
      tone('sine', 150, swell(0.04, 0.55), {
        freqEnd: 85,
        glide: 0.55,
        vibrato: { rate: 11, depth: 260 },
        gain: 0.35,
      }),
      crackle(55, 115, swell(0.1, 0.55), { filter: lp(1300), gain: 0.7 }),
      // Mud bubbles: short rising bloops.
      ...[0.06, 0.15, 0.21, 0.33, 0.41, 0.52].map((t, i) =>
        tone('sine', 190 + (i % 3) * 70, hit(0.05, 0.004), {
          freqEnd: 420 + (i % 2) * 160,
          glide: 0.04,
          start: t,
          gain: 0.3 - i * 0.03,
          pan: (i % 2 ? 1 : -1) * 0.25,
        }),
      ),
      ...at(0.32, [
        noise('pink', 216, swell(0.06, 0.45), { filter: lp(1600, 380), gain: 0.55 }),
        noise('white', 217, hit(0.05, 0.004), { filter: bp(1500, 1.2), gain: 0.2 }),
      ]),
    ]),
    2,
    3,
  ),
  /** Rain soaking a band of tiles. */
  'rain.patter': sfx(
    oneShot([
      // audiopass critic: centred lower and with less top hiss, so wet ground patters, not fizzes.
      crackle(220, 116, swell(0.15, 0.65), { filter: bp(2400, 0.8), gain: 0.8 }),
      noise('pink', 117, swell(0.2, 0.6), { filter: bp(3000, 0.7), gain: 0.2 }),
      crackle(40, 118, swell(0.15, 0.6), { filter: lp(1200), gain: 0.5 }),
    ]),
    1,
    2,
  ),
} satisfies Record<string, SoundDef>;

// ---------------------------------------------------------------------- the Almanac

const almanac = {
  /** The Almanac's page turning. */
  'almanac.draw': sfx(
    oneShot(
      [
        noise('white', 121, swell(0.03, 0.06), { filter: bp(2600, 0.8), gain: 0.7 }),
        noise('white', 122, swell(0.02, 0.07), { filter: bp(3400, 0.8), gain: 0.5, start: 0.07 }),
        tone('sine', 330, hit(0.06), { gain: 0.3, start: 0.13 }),
      ],
      0.45,
    ),
    0,
    2,
  ),
  /** Rain arrives: the hiss swells across the board. */
  'weather.rain': sfx(
    oneShot([
      noise('pink', 123, swell(0.6, 1.2), { filter: [hp(900), lp(6500)], gain: 0.8 }),
      crackle(260, 124, swell(0.5, 1.3), { filter: bp(3400, 0.7), gain: 0.8 }),
    ]),
    1,
    2,
  ),
  /** A gust: a long rising and falling wind. */
  'weather.gust': sfx(
    oneShot([
      noise('pink', 125, swell(0.55, 1.0), { filter: bp(220, 0.9, 1100), gain: 1 }),
      noise('white', 126, swell(0.35, 0.9), { filter: bp(1600, 1.3, 600), gain: 0.3, start: 0.2 }),
    ]),
    1,
    2,
  ),
  /** Frost: a held shimmer of high glass. */
  'weather.frost': sfx(
    oneShot(
      [
        ...[86, 90, 93, 98].map((m, i) =>
          tone('sine', hz(m), swell(0.35, 1.5), {
            vibrato: { rate: 5 + i, depth: 8 },
            start: i * 0.09,
            gain: 0.22,
            pan: (i - 1.5) * 0.3,
          }),
        ),
        noise('white', 127, swell(0.5, 1.0), { filter: hp(7000), gain: 0.25 }),
      ],
      0.55,
    ),
    1,
    2,
  ),
  /** Fog: a far foghorn, low and hollow. */
  'weather.fog': sfx(
    oneShot(
      [
        tone(
          'sawtooth',
          hz(38),
          { attack: 0.4, hold: 0.7, decay: 0.9, sustain: 0, release: 0.05 },
          {
            filter: lp(420),
            gain: 0.6,
          },
        ),
        tone(
          'sawtooth',
          hz(38) * 1.006,
          { attack: 0.45, hold: 0.6, decay: 0.9, sustain: 0, release: 0.05 },
          {
            filter: lp(380),
            gain: 0.5,
          },
        ),
        tone('sine', hz(26), swell(0.5, 1.4), { gain: 0.5 }),
      ],
      0.6,
    ),
    1,
    2,
  ),
  /** Calm: one clear bell, and the wind settles. */
  'weather.calm': sfx(
    oneShot(
      [
        bell(hz(74), 2.0, { ratio: 2, index: 0.9, gain: 0.6 }),
        ...at(0.35, [bell(hz(81), 1.6, { ratio: 2, index: 0.6, gain: 0.4 })]),
        noise('pink', 128, swell(0.1, 0.9), { filter: bp(500, 0.8, 200), gain: 0.2 }),
      ],
      0.5,
    ),
    1,
    2,
  ),
} satisfies Record<string, SoundDef>;

// ------------------------------------------------------------------------- the Drowned

const drowned = {
  /** A Drowned step: a squelch. */
  'drowned.step': sfx(
    oneShot(
      [
        noise('brown', 131, hit(0.08), { filter: bp(420, 2), gain: 1 }),
        noise('white', 132, hit(0.02), { filter: bp(1800, 2), gain: 0.3 }),
      ],
      0.5,
    ),
    1,
    6,
  ),
  /** A wright step: a boot on wet stone. */
  'wright.step': sfx(
    oneShot(
      [
        noise('white', 133, hit(0.035), { filter: bp(1100, 1.5), gain: 0.7 }),
        noise('brown', 134, hit(0.05), { filter: lp(300), gain: 0.8 }),
      ],
      0.45,
    ),
    0,
    6,
  ),
  /** A telegraph posted: a low tap with a hollow note. */
  'intent.tick': sfx(
    oneShot(
      [
        tone('triangle', hz(57), hit(0.16), { gain: 0.6 }),
        tone('sine', hz(45), hit(0.22), { gain: 0.5 }),
        noise('brown', 135, hit(0.04), { filter: bp(700, 2), gain: 0.4 }),
      ],
      0.4,
    ),
    1,
    4,
  ),
  /** A beetle's pincer snap. */
  'attack.claw': sfx(
    oneShot([
      noise('white', 136, hit(0.03, 0.001), { filter: bp(2600, 1.5), gain: 0.8 }),
      tone('square', 420, hit(0.06), { freqEnd: 150, glide: 0.04, filter: lp(1600), gain: 0.4 }),
      ...at(0.06, [noise('white', 137, hit(0.025, 0.001), { filter: bp(3200, 1.5), gain: 0.6 })]),
      noise('brown', 138, hit(0.1), { filter: lp(400), gain: 0.6 }),
    ]),
    1,
    4,
  ),
  /** A spitter's lob: a wet launch, an arcing whistle and a splat. */
  'attack.spit': sfx(
    oneShot([
      tone('sine', 320, hit(0.1), { freqEnd: 120, glide: 0.08, gain: 0.7 }),
      noise('pink', 139, hit(0.1), { filter: bp(700, 2), gain: 0.6 }),
      tone('sine', 520, swell(0.25, 0.25), { freqEnd: 300, glide: 0.5, gain: 0.12, start: 0.08 }),
      ...at(0.55, [
        noise('brown', 140, hit(0.2), { filter: lp(500), gain: 0.8 }),
        noise('white', 141, hit(0.12, 0.002), { filter: lp(2200), gain: 0.5 }),
      ]),
    ]),
    1,
    3,
  ),
  /** A flood attack: the water rises in a surge. */
  'attack.flood': sfx(
    oneShot([
      noise('brown', 142, swell(0.35, 1.0), { filter: lp(380), gain: 1 }),
      noise('pink', 143, swell(0.4, 0.8), { filter: bp(600, 1, 1500), gain: 0.6 }),
      crackle(120, 144, swell(0.3, 0.8), { filter: bp(2000, 0.8), gain: 0.4 }),
    ]),
    1,
    2,
  ),
  /** The Dredger's line: a churning grind. */
  'attack.line': sfx(
    oneShot([
      tone('sawtooth', hz(26), swell(0.1, 0.9), {
        filter: lp(280),
        tremolo: { rate: 12, depth: 0.6 },
        gain: 0.8,
      }),
      noise('brown', 145, swell(0.1, 0.9), {
        filter: bp(220, 1.5),
        tremolo: { rate: 9, depth: 0.6 },
        gain: 0.9,
      }),
    ]),
    2,
    2,
  ),
  /** The Maelstrom's groan: a huge low turning voice. */
  'maelstrom.groan': sfx(
    oneShot(
      [
        tone('sawtooth', hz(28), swell(0.6, 2.0), {
          freqEnd: hz(26),
          glide: 2,
          filter: lp(240),
          vibrato: { rate: 0.7, depth: 40 },
          gain: 0.8,
        }),
        tone('sine', hz(33), swell(0.5, 2.0), { freqEnd: hz(31), glide: 2, gain: 0.6 }),
        noise('brown', 146, swell(0.5, 2.0), {
          filter: lp(160),
          tremolo: { rate: 3, depth: 0.5 },
          gain: 0.8,
        }),
      ],
      0.85,
    ),
    2,
    2,
  ),
  /** The Engine: iron gears turning over. */
  'engine.clank': sfx(
    oneShot([
      bell(88, 0.6, { ratio: 2.41, index: 6, gain: 0.7 }),
      ...at(0.36, [bell(82, 0.7, { ratio: 2.41, index: 6, gain: 0.7 })]),
      noise('brown', 147, hit(0.2), { filter: lp(260), gain: 0.7 }),
      ...at(0.36, [noise('brown', 148, hit(0.25), { filter: lp(240), gain: 0.7 })]),
    ]),
    2,
    2,
  ),
  /** A Drowned surfacing: a rising gurgle that breaks the water. */
  'drowned.surface': sfx(
    oneShot([
      noise('pink', 149, swell(0.25, 0.5), {
        filter: bp(300, 1.5, 1200),
        tremolo: { rate: 15, depth: 0.8 },
        gain: 0.9,
      }),
      tone('sine', 90, swell(0.25, 0.4), { freqEnd: 170, glide: 0.5, gain: 0.5 }),
      ...at(0.5, [noise('white', 150, hit(0.25, 0.003), { filter: lp(2600, 600), gain: 0.5 })]),
    ]),
    1,
    4,
  ),
  /** Spawn marks: bubbles rising from below. */
  'spawn.bubbles': sfx(
    oneShot([
      crackle(28, 151, swell(0.3, 1.0), { filter: lp(900), gain: 0.9 }),
      tone('sine', 150, swell(0.3, 0.9), { vibrato: { rate: 9, depth: 160 }, gain: 0.2 }),
      noise('brown', 152, swell(0.4, 0.8), { filter: lp(200), gain: 0.4 }),
    ]),
    2,
    2,
  ),
} satisfies Record<string, SoundDef>;

// ------------------------------------------------------------------------------ flow

const flow = {
  /** The wrights' turn: a lamp bell. */
  'turn.player': sfx(
    oneShot(
      [
        bell(hz(74), 1.1, { ratio: 2, index: 1, gain: 0.5 }),
        ...at(0.14, [bell(hz(78), 1.0, { ratio: 2, index: 0.7, gain: 0.35 })]),
      ],
      0.45,
    ),
    1,
    2,
  ),
  /** The Drowned's turn: two low drum beats, like a heart. */
  'turn.drowned': sfx(
    oneShot(
      [
        tone('sine', 72, hit(0.5), { freqEnd: 46, glide: 0.2, gain: 1 }),
        noise('brown', 161, hit(0.25), { filter: lp(160), gain: 0.6 }),
        ...at(0.42, [
          tone('sine', 66, hit(0.6), { freqEnd: 42, glide: 0.25, gain: 0.9 }),
          noise('brown', 162, hit(0.3), { filter: lp(150), gain: 0.5 }),
        ]),
      ],
      0.6,
    ),
    1,
    2,
  ),
  /** Battle start: a low horn call, D and A. */
  'battle.start': sfx(
    oneShot(
      [
        tone(
          'sawtooth',
          hz(50),
          { attack: 0.3, hold: 0.7, decay: 1.0, sustain: 0, release: 0.05 },
          {
            filter: lp(900),
            vibrato: { rate: 4.5, depth: 6 },
            gain: 0.5,
          },
        ),
        tone(
          'sawtooth',
          hz(57),
          { attack: 0.35, hold: 0.6, decay: 1.0, sustain: 0, release: 0.05 },
          {
            filter: lp(800),
            start: 0.25,
            gain: 0.4,
          },
        ),
        tone('sine', hz(38), swell(0.4, 1.6), { gain: 0.6 }),
      ],
      0.6,
    ),
    1,
    1,
  ),
  /** Won: a D major arpeggio of bells, warm and open. */
  'battle.won': sfx(
    oneShot(
      [
        ...[62, 66, 69, 74, 78].map((m, i) =>
          bell(hz(m), 1.8, { ratio: 2, index: 1, gain: 0.45, start: i * 0.13, pan: (i - 2) * 0.2 }),
        ),
        tone('sine', hz(38), swell(0.3, 2.0), { gain: 0.5 }),
      ],
      0.65,
    ),
    2,
    1,
  ),
  /** Lost: the horn sinks in a minor fall. */
  'battle.lost': sfx(
    oneShot(
      [
        tone('sawtooth', hz(50), swell(0.3, 2.3), {
          freqEnd: hz(45),
          glide: 2,
          filter: lp(600, 200),
          gain: 0.5,
        }),
        tone('sawtooth', hz(53), swell(0.4, 2.2), {
          freqEnd: hz(48),
          glide: 2,
          filter: lp(500, 180),
          gain: 0.4,
        }),
        tone('sine', hz(26), swell(0.4, 2.4), { gain: 0.6 }),
      ],
      0.6,
    ),
    2,
    1,
  ),
  /** Stillwater rewind: a reversed shimmer, sucked backwards. */
  rewind: sfx(
    oneShot([
      noise('pink', 163, swell(0.7, 0.04), { filter: bp(400, 1, 3000), gain: 0.8 }),
      tone('sine', hz(86), swell(0.7, 0.05), { freqEnd: hz(74), glide: 0.7, gain: 0.3 }),
      tone('sine', hz(81), swell(0.7, 0.05), { freqEnd: hz(69), glide: 0.7, gain: 0.25 }),
    ]),
    1,
    1,
  ),
  /** A wright set down on the board. */
  'deploy.land': sfx(
    oneShot(
      [
        tone('sine', 140, hit(0.2), { freqEnd: 60, glide: 0.12, gain: 0.8 }),
        noise('brown', 164, hit(0.1), { filter: lp(500), gain: 0.6 }),
        ...at(0.05, [bell(hz(79), 0.5, { ratio: 3, index: 0.6, gain: 0.3 })]),
      ],
      0.6,
    ),
    0,
    3,
  ),
  /** A move taken back: a short reversed whoosh. */
  'undo.whoosh': sfx(
    oneShot([noise('pink', 165, swell(0.22, 0.04), { filter: bp(1600, 1, 500), gain: 1 })], 0.5),
    0,
    2,
  ),
  /** Storm-glass restored: three rising glass notes. */
  'glass.restored': sfx(
    oneShot(
      [74, 79, 86].map((m, i) =>
        bell(hz(m), 0.9, { ratio: 2.76, index: 1, gain: 0.45, start: i * 0.14 }),
      ),
      0.55,
    ),
    2,
    1,
  ),
  /** A charge core gained: a bright chime with a spark. */
  'core.gained': sfx(
    oneShot(
      [
        bell(hz(86), 1.2, { ratio: 3.5, index: 1.5, gain: 0.5 }),
        ...at(0.1, [bell(hz(93), 1.0, { ratio: 2, index: 0.8, gain: 0.35 })]),
        crackle(120, 166, hit(0.3), { filter: hp(3000), gain: 0.3 }),
      ],
      0.55,
    ),
    2,
    1,
  ),
} satisfies Record<string, SoundDef>;

// --------------------------------------------------------------------------- ambience

const ambience = {
  /** Steady rain on reeds and water. */
  'amb.rain': def(
    loopSpec(6, [
      noise('pink', 201, HOLD, { filter: [hp(700), lp(7000)], gain: 0.5 }),
      crackle(110, 202, HOLD, { filter: bp(3200, 0.7), gain: 0.9 }),
      crackle(28, 203, HOLD, { filter: lp(1400), gain: 0.6 }),
    ]),
    'sfx',
    1,
    1,
  ),
  /** A downpour: denser, closer and louder. */
  'amb.downpour': def(
    loopSpec(6, [
      noise('pink', 204, HOLD, { filter: [hp(400), lp(8000)], gain: 0.9 }),
      crackle(320, 205, HOLD, { filter: bp(2800, 0.6), gain: 0.9 }),
      crackle(80, 206, HOLD, { filter: lp(1200), gain: 0.7 }),
      noise('brown', 207, HOLD, { filter: lp(200), gain: 0.4 }),
    ]),
    'sfx',
    1,
    1,
  ),
  /** The black sea: a slow swell breathing against the stones. */
  'amb.sea': def(
    loopSpec(8, [
      noise('brown', 208, HOLD, {
        filter: lp(380),
        tremolo: { rate: loopSafeFreq(0.125, 8), depth: 0.6 },
        gain: 1,
      }),
      noise('pink', 209, HOLD, {
        filter: bp(900, 0.7),
        tremolo: { rate: loopSafeFreq(0.25, 8), depth: 0.8 },
        gain: 0.25,
        pan: 0.3,
      }),
      noise('pink', 210, HOLD, {
        filter: bp(700, 0.7),
        tremolo: { rate: loopSafeFreq(0.375, 8), depth: 0.8 },
        gain: 0.2,
        pan: -0.3,
      }),
    ]),
    'sfx',
    1,
    1,
  ),
  /** Wind over the fen, rising and falling. */
  'amb.wind': def(
    loopSpec(8, [
      noise('pink', 211, HOLD, {
        filter: bp(420, 0.8),
        tremolo: { rate: loopSafeFreq(0.25, 8), depth: 0.7 },
        gain: 1,
      }),
      noise('white', 212, HOLD, {
        filter: bp(1500, 1.5),
        tremolo: { rate: loopSafeFreq(0.375, 8), depth: 0.9 },
        gain: 0.2,
      }),
    ]),
    'sfx',
    1,
    1,
  ),
  /** Frost: ice ticking and a thin cold air. */
  'amb.frost': def(
    loopSpec(6, [
      crackle(14, 213, HOLD, { filter: hp(4200), gain: 0.9 }),
      noise('white', 214, HOLD, {
        filter: bp(5200, 2),
        tremolo: { rate: loopSafeFreq(0.5, 6), depth: 0.7 },
        gain: 0.25,
      }),
    ]),
    'sfx',
    1,
    1,
  ),
} satisfies Record<string, SoundDef>;

// ---------------------------------------------------------------------------- bosses

/**
 * Iron chain links knocking: one small inharmonic bell and a click per link. `times` are the
 * knocks; pitches walk a fixed pattern so the rattle never rings as a tune.
 */
function links(times: readonly number[], seed: number, base = 1450, gain = 0.5): Layer[] {
  const steps = [0, 0.31, -0.12, 0.47, 0.18, -0.2, 0.38];
  return times.flatMap((t, i) => {
    const f = base * (1 + steps[i % steps.length]!);
    const g = gain * (1 - (i / Math.max(1, times.length)) * 0.45);
    const pan = (((i * 5) % 7) / 6 - 0.5) * 0.5;
    return [
      bell(f, 0.09 + (i % 3) * 0.03, { start: t, ratio: 3.71, index: 2.4, gain: g, pan }),
      noise('white', seed + i, hit(0.012, 0.001), {
        start: t,
        filter: bp(f * 2.2, 2.5),
        gain: g * 0.6,
        pan,
      }),
    ];
  });
}

/** A sung chord by formant synthesis: every note two voices, a few cents apart. */
function sung(
  midis: readonly number[],
  vowel: Vowel,
  env: Envelope,
  o: { to?: Vowel; start?: number; gain?: number; rise?: number } = {},
): Layer[] {
  const { to, start = 0, gain = 1, rise = 0 } = o;
  return midis.flatMap((m, i) =>
    [-7, 6].flatMap((cents, k) => {
      const f = hz(m) * 2 ** (cents / 1200);
      return formant(f * 2 ** (-rise / 12), vowel, env, {
        ...(to ? { to } : {}),
        ...(rise ? { freqEnd: f, glide: env.attack } : {}),
        vibrato: { rate: 4.6 + k * 0.7 + i * 0.2, depth: 14 },
        start: start + i * 0.03,
        gain: gain * (k ? 0.8 : 1),
        pan: ((i / Math.max(1, midis.length - 1)) * 2 - 1) * 0.5 * (k ? -1 : 1),
      });
    }),
  );
}

const bosses = {
  /** The Anchor throws its chain down the lane: an iron clank, then the links pay out. */
  'chain.cast': sfx(
    oneShot(
      [
        bell(96, 0.7, { ratio: 2.41, index: 5, gain: 0.7 }),
        noise('brown', 220, hit(0.22), { filter: lp(260), gain: 0.9 }),
        ...links([0.05, 0.1, 0.14, 0.19, 0.23, 0.28, 0.33, 0.37, 0.43, 0.48, 0.55, 0.63], 221),
        noise('white', 240, swell(0.08, 0.5), {
          filter: bp(2600, 1.2),
          tremolo: { rate: 26, depth: 0.7 },
          gain: 0.25,
        }),
      ],
      0.8,
    ),
    1,
    2,
  ),
  /** A unit dragged a tile by the chain: a heavy scrape over stone under rattling links. */
  'chain.drag': sfx(
    oneShot(
      [
        noise('brown', 241, swell(0.03, 0.34), {
          filter: bp(320, 1.6, 200),
          tremolo: { rate: 21, depth: 0.6 },
          gain: 1,
        }),
        noise('pink', 242, swell(0.02, 0.28), {
          filter: bp(1100, 2.2, 700),
          tremolo: { rate: 33, depth: 0.7 },
          gain: 0.35,
        }),
        tone('sine', 62, hit(0.3), { gain: 0.45 }),
        ...links([0.02, 0.07, 0.13, 0.2, 0.26], 243, 1250, 0.38),
      ],
      0.75,
    ),
    1,
    4,
  ),
  /** Dragged into something hard: iron against bone. Plays over the bump's thud. */
  'chain.clank': sfx(
    oneShot([
      bell(132, 0.5, { ratio: 2.41, index: 6, gain: 0.6 }),
      bell(311, 0.25, { ratio: 3.1, index: 3, gain: 0.3 }),
      ...links([0.03, 0.08, 0.15], 250, 1600, 0.35),
    ]),
    1,
    3,
  ),
  /** The Choir's flood: a minor chord swelling from a hum to an open ah, over rising water. */
  'choir.swell': sfx(
    oneShot(
      [
        ...sung([52, 59, 64, 67], 'u', swell(0.7, 1.3), { to: 'a', rise: 1 }),
        noise('pink', 260, swell(0.6, 1.0), { filter: lp(700, 300), gain: 0.25 }),
        noise('white', 261, swell(0.5, 0.9), { filter: bp(1150, 3), gain: 0.06 }),
      ],
      0.75,
    ),
    2,
    2,
  ),
  /** The Choir's frost: a high, thin chord closing to oo while the glass shimmers. */
  'choir.frost': sfx(
    oneShot(
      [
        ...sung([71, 76, 79], 'e', swell(0.25, 1.2), { to: 'u', gain: 0.8 }),
        ...[0.1, 0.22, 0.31, 0.45, 0.58].map((t, i) =>
          bell(hz(88 + [0, 3, 7, 10, 12][i]!), 0.9, {
            start: t,
            ratio: 2.76,
            index: 0.9,
            gain: 0.12,
            pan: (i % 2 ? 1 : -1) * 0.4,
          }),
        ),
      ],
      0.7,
    ),
    2,
    2,
  ),
  /** Water glassing over: a dry, bright crackle that hardens, with a ring of ice under it. */
  'ice.crackle': sfx(
    oneShot([
      crackle(260, 270, swell(0.12, 0.35), { filter: hp(3800), gain: 0.85 }),
      crackle(70, 271, swell(0.05, 0.3), { filter: bp(1800, 1.5), gain: 0.55 }),
      noise('white', 272, swell(0.15, 0.2), { filter: hp(7000), gain: 0.25 }),
      bell(2350, 0.45, { start: 0.18, ratio: 3.3, index: 1.2, gain: 0.22, pan: 0.2 }),
      bell(3140, 0.35, { start: 0.27, ratio: 2.9, index: 0.9, gain: 0.16, pan: -0.2 }),
    ]),
    1,
    3,
  ),
  /** A singer falls silent: one voice sliding down and away. */
  'choir.fall': sfx(
    oneShot(
      [
        ...formant(hz(64), 'a', swell(0.05, 1.3), {
          to: 'u',
          freqEnd: hz(52),
          glide: 1.2,
          vibrato: { rate: 5.2, depth: 18 },
        }),
        noise('pink', 280, swell(0.05, 0.6), { filter: lp(900, 300), gain: 0.2 }),
      ],
      0.7,
    ),
    2,
    2,
  ),
} satisfies Record<string, SoundDef>;

// ------------------------------------------------------------------------------ music

/*
 * The themes themselves are rendered by the music director (`orchestra.ts`); the bank keeps
 * only the fen life Reedwater scatters between its phrases.
 */

/** Fen life between phrases: a frog. */
const frog = oneShot(
  [0, 0.11, 0.22].map((t) =>
    tone('square', 95, hit(0.07), { start: t, filter: bp(380, 4), gain: 0.8 }),
  ),
  0.4,
);
/** And a curlew, far off. */
const curlew = oneShot(
  [
    tone('sine', 1500, swell(0.15, 0.5), { freqEnd: 2300, glide: 0.5, gain: 0.5 }),
    tone('sine', 1700, swell(0.12, 0.45), { freqEnd: 2500, glide: 0.4, start: 0.7, gain: 0.4 }),
  ],
  0.35,
);

const music = {
  'music.frog': def(frog, 'music', 3, 2),
  'music.curlew': def(curlew, 'music', 3, 2),
} satisfies Record<string, SoundDef>;

/** Every sound in the game, by name. */
// ------------------------------------------------------------------------------- stings
// Juice (D-032): short, bright, celebratory. Everything in D major so they sit on the score.

const stings = {
  /** A kill: a punchy thump under a bright two-note pop (D6 to A6). */
  'sting.kill': sfx(
    oneShot(
      [
        tone('sine', 160, hit(0.16), { freqEnd: 55, glide: 0.1, gain: 0.9 }),
        noise('white', 171, hit(0.04), { filter: hp(2500), gain: 0.35 }),
        bell(hz(86), 0.35, { ratio: 2, index: 1.2, gain: 0.45 }),
        ...at(0.07, [bell(hz(93), 0.45, { ratio: 2, index: 0.9, gain: 0.45 })]),
      ],
      0.6,
    ),
    0,
    3,
  ),
  /** A combo: a fast rising run of three bells and a sparkle. */
  'sting.combo': sfx(
    oneShot(
      [
        ...[81, 86, 90, 93].map((m, i) =>
          bell(hz(m), 0.4, {
            ratio: 2,
            index: 1,
            gain: 0.4,
            start: i * 0.06,
            pan: (i - 1.5) * 0.25,
          }),
        ),
        noise('white', 172, swell(0.2, 0.3), { filter: hp(5000), gain: 0.25, start: 0.18 }),
      ],
      0.6,
    ),
    0,
    2,
  ),
  /** A house saved: a warm, rising major third, like a lamp lit again. */
  'sting.saved': sfx(
    oneShot(
      [
        bell(hz(74), 0.6, { ratio: 3, index: 0.8, gain: 0.45 }),
        ...at(0.1, [bell(hz(78), 0.6, { ratio: 3, index: 0.7, gain: 0.45 })]),
        ...at(0.2, [bell(hz(81), 0.8, { ratio: 2, index: 0.6, gain: 0.45 })]),
      ],
      0.55,
    ),
    0,
    3,
  ),
  /** One star stamped: a bright ding that rises a step per star (rate is set by the caller). */
  'sting.star': sfx(
    oneShot(
      [
        bell(hz(86), 0.7, { ratio: 3.5, index: 1.4, gain: 0.55 }),
        tone('sine', hz(62), hit(0.12), { gain: 0.4 }),
        noise('white', 173, hit(0.05), { filter: hp(4500), gain: 0.25 }),
      ],
      0.6,
    ),
    0,
    3,
  ),
  /** Victory: a short ta-da, D major brass-ish chord on bells over a drum. */
  'sting.win': sfx(
    oneShot(
      [
        tone('sine', 90, hit(0.3), { freqEnd: 50, glide: 0.15, gain: 0.9 }),
        ...[74, 78, 81].map((m) => bell(hz(m), 0.35, { ratio: 2, index: 1.1, gain: 0.35 })),
        ...at(
          0.18,
          [74, 78, 81, 86].map((m) => bell(hz(m), 1.2, { ratio: 2, index: 0.9, gain: 0.38 })),
        ),
      ],
      0.6,
    ),
    0,
    1,
  ),
  /**
   * hook28: Gust's signature (the first Drowned of a battle sent over an edge): a long wind
   * whoosh that falls away, a low drop under it, and two airy bells a fifth apart.
   */
  'sting.gale': sfx(
    oneShot(
      [
        noise('pink', 181, swell(0.12, 0.7), { filter: bp(900, 0.9, 2600), gain: 0.55 }),
        noise('white', 182, swell(0.2, 0.5), { filter: hp(3800), gain: 0.2, start: 0.05 }),
        tone('sine', 420, hit(0.6), { freqEnd: 70, glide: 0.55, gain: 0.5 }),
        bell(hz(69), 0.9, { ratio: 2, index: 0.6, gain: 0.35, start: 0.08, pan: -0.2 }),
        bell(hz(76), 1.1, { ratio: 2, index: 0.5, gain: 0.35, start: 0.2, pan: 0.2 }),
      ],
      0.6,
    ),
    0,
    1,
  ),
  /**
   * hook28: Rime's signature (the first frozen Drowned of a battle shattered): a crack, then a
   * bright falling scatter of glassy bells, like ice raining down.
   */
  'sting.shatter': sfx(
    oneShot(
      [
        noise('white', 183, hit(0.06), { filter: hp(3000), gain: 0.5 }),
        tone('sine', 220, hit(0.12), { freqEnd: 80, glide: 0.08, gain: 0.6 }),
        ...[100, 96, 93, 88, 84].map((m, i) =>
          bell(hz(m), 0.5, {
            ratio: 3.5,
            index: 1.5,
            gain: 0.3,
            start: 0.05 + i * 0.07,
            pan: (i - 2) * 0.3,
          }),
        ),
        noise('white', 184, swell(0.1, 0.5), { filter: hp(6000), gain: 0.2, start: 0.1 }),
      ],
      0.6,
    ),
    0,
    1,
  ),
  /** hook28: a new best star on a replay: a rising fourth-and-octave fanfare, brighter than a star's ding. */
  'sting.best': sfx(
    oneShot(
      [
        tone('sine', 110, hit(0.2), { freqEnd: 60, glide: 0.12, gain: 0.6 }),
        ...[81, 86, 93].map((m, i) =>
          bell(hz(m), 0.9, { ratio: 2, index: 1.1, gain: 0.42, start: i * 0.09 }),
        ),
        noise('white', 185, swell(0.2, 0.5), { filter: hp(5500), gain: 0.22, start: 0.27 }),
      ],
      0.6,
    ),
    0,
    1,
  ),
  /** A loss: soft rain and a gentle falling pair, not a defeat horn. */
  'sting.rain': sfx(
    oneShot(
      [
        noise('pink', 174, swell(0.4, 1.4), { filter: bp(2500, 0.8, 1200), gain: 0.4 }),
        bell(hz(78), 0.9, { ratio: 2, index: 0.5, gain: 0.3, start: 0.1 }),
        bell(hz(74), 1.2, { ratio: 2, index: 0.5, gain: 0.3, start: 0.45 }),
      ],
      0.5,
    ),
    1,
    1,
  ),
} satisfies Record<string, SoundDef>;

export const BANK: Readonly<Record<string, SoundDef>> = {
  ...ui,
  ...stings,
  ...feel,
  ...lightning,
  ...forces,
  ...damage,
  ...cold,
  ...terrain,
  ...almanac,
  ...drowned,
  ...flow,
  ...bosses,
  ...ambience,
  ...music,
};

export type SoundName = keyof typeof BANK & string;

/** Names in render order: group 0 first. */
export function renderGroups(): string[][] {
  const groups: string[][] = [[], [], [], []];
  for (const [name, d] of Object.entries(BANK)) groups[d.group]?.push(name);
  return groups;
}

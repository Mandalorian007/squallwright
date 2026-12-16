/**
 * The score: every theme as data and pure functions. Which notes each looping stem holds, which
 * motifs the melody draws from, how tension picks a layer, which theme a game state wants and
 * which stinger an event earns. No audio context here: `orchestra.ts` turns notes into synth
 * specs, and `music.ts` (the director) plays them on the engine's beat grid.
 *
 * Every theme is built the same way, so the director treats them alike:
 *   - `bed`: the theme's ground (drone, pad, chords). Always on.
 *   - three tension tiers in one layer, crossfaded by intensity: `calm` (the wrights plan),
 *     `act` (the Drowned act) and `dire` (the storm-glass is nearly empty). Each tier keeps the
 *     tier below's figure, so a crossfade adds weight rather than swapping songs.
 *   - a melody: seeded phrases from the theme's motifs, one-shot notes placed on the grid.
 */
import type { GameEvent, GameState, RegionId } from '../rules/types';

// ---------------------------------------------------------------------------------- types

export const THEME_IDS = [
  'title',
  'reedwater',
  'gale-cliffs',
  'rime-fens',
  'drowned-bay',
  'maelstrom',
  'engine',
  'dredger',
  'anchor',
  'choir',
] as const;
export type ThemeId = (typeof THEME_IDS)[number];

/** The region themes, keyed by `RegionId` (content `regions.json`). */
export const REGION_THEMES: Readonly<Record<string, ThemeId>> = {
  reedwater: 'reedwater',
  'gale-cliffs': 'gale-cliffs',
  'rime-fens': 'rime-fens',
  'drowned-bay': 'drowned-bay',
};

/** Instruments. Each is a small synth patch in `orchestra.ts`. */
export type VoiceId =
  | 'drone'
  | 'pad'
  | 'reed'
  | 'pluck'
  | 'bowed'
  | 'tremolo'
  | 'whistle'
  | 'harmonic'
  | 'glass'
  | 'celesta'
  | 'horn'
  | 'iron'
  | 'swirl'
  | 'sub'
  | 'drum'
  | 'tom'
  | 'tick'
  | 'shaker'
  | 'surf'
  | 'choir'
  | 'hum'
  | 'churn'
  | 'chain';

/** One note in a stem or a stinger. Times are in beats. */
export interface NoteEv {
  beat: number;
  midi: number;
  beats: number;
  voice: VoiceId;
  gain: number;
  pan: number;
}

/** A motif: [scale degree (0 = the theme's root), beats]. */
export type Motif = readonly (readonly [number, number])[];

export const TIERS = ['calm', 'act', 'dire'] as const;
export type Tier = (typeof TIERS)[number];

/**
 * Intensity ranges of the tier stems (engine `Stem.intensity`). Between two ranges the stems
 * crossfade; the gains always sum to 1.
 */
export const TIER_RANGES: Readonly<Record<Tier, readonly [number, number]>> = {
  calm: [0, 0.2],
  act: [0.45, 0.7],
  dire: [0.9, 1],
};

/** The intensity each game situation asks for. */
export const LEVEL = { calm: 0, act: 0.6, dire: 1, bossFloor: 0.45 } as const;

export interface Theme {
  id: ThemeId;
  /** Player-facing name (dev scene). */
  name: string;
  /** One line: what it sounds like. */
  line: string;
  bpm: number;
  beatsPerBar: number;
  /** Stem length in bars (every stem of a theme loops at this length). */
  bars: number;
  /** MIDI of scale degree 0. */
  root: number;
  /** Seven semitone offsets: the mode. */
  mode: readonly number[];
  melodyVoice: VoiceId;
  /** Melody gain scale (the instrument's loudness against the stems). */
  melodyGain: number;
  motifs: readonly Motif[];
  /** Scale-degree shifts a phrase may take (0 = as written). */
  shifts: readonly number[];
  /** Bars of rest after a phrase when calm: [min, max]. */
  rest: readonly [number, number];
  bed: NoteEv[];
  /** The tier stems. A theme without tension (the title) has only `calm`. */
  tiers: Partial<Record<Tier, NoteEv[]>>;
  /** Frogs and a curlew between phrases. */
  fen: boolean;
}

// ---------------------------------------------------------------------------------- modes

export const MODES = {
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
} as const;

/** MIDI of scale degree `d` (negative and > 6 wrap by octaves). */
export function degMidi(root: number, mode: readonly number[], d: number): number {
  const oct = Math.floor(d / 7);
  const i = d - oct * 7;
  return root + oct * 12 + (mode[i] ?? 0);
}

// ---------------------------------------------------------------------------------- builders

/** A small deterministic generator for pattern choices (mulberry32), so stems never vary. */
export function patternRand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ev = (
  voice: VoiceId,
  beat: number,
  midi: number,
  beats: number,
  gain = 1,
  pan = 0,
): NoteEv => ({ voice, beat, midi, beats, gain, pan });

/** A chord's tones: degrees r, r+2, r+4 as MIDI. */
const triad = (root: number, mode: readonly number[], r: number, octave = 0): number[] =>
  [0, 2, 4].map((k) => degMidi(root, mode, r + k) + octave * 12);

/** Percussion: `hits` is [beat in bar, gain] repeated every bar. */
function perc(
  voice: VoiceId,
  bars: number,
  perBar: number,
  hits: readonly (readonly [number, number])[],
  midi = 0,
  pan = 0,
): NoteEv[] {
  const out: NoteEv[] = [];
  for (let b = 0; b < bars; b++)
    for (const [t, g] of hits) out.push(ev(voice, b * perBar + t, midi, 0.5, g, pan));
  return out;
}

/** A held note across the whole loop (a drone): seamless when wrapped. */
const held = (voice: VoiceId, len: number, midi: number, gain: number, pan = 0): NoteEv =>
  ev(voice, 0, midi, len, gain, pan);

// ---------------------------------------------------------------------------------- themes

/**
 * Reedwater: D dorian, 72 bpm, 4/4. The fen in the rain. A reed shanty over a hurdy-gurdy
 * drone; rain falls as harp plucks; the Drowned bring a muffled heartbeat drum.
 */
function reedwater(): Theme {
  const root = 50;
  const mode = MODES.dorian;
  const bars = 4;
  const L = bars * 4;
  const chords = [0, -1, 3, 0]; // Dm, C, G, Dm
  const r = patternRand(101);
  const bed: NoteEv[] = [held('drone', L, 38, 0.8), held('drone', L, 45, 0.55)];
  chords.forEach((c, b) => {
    for (const m of triad(root, mode, c)) bed.push(ev('pad', b * 4, m, 4, 0.35));
  });
  // Raindrops: plucked chord tones high up, sparse and seeded.
  const drops = (density: number, gain: number): NoteEv[] => {
    const out: NoteEv[] = [];
    chords.forEach((c, b) => {
      const tones = triad(root, mode, c, 1);
      for (let e = 0; e < 8; e++) {
        if (r() > density && e !== 0) continue;
        const m = tones[Math.floor(r() * 3)]! + (r() < 0.3 ? 12 : 0);
        out.push(ev('pluck', b * 4 + e * 0.5, m, 1, gain * (e % 2 ? 0.7 : 1), r() * 1.2 - 0.6));
      }
    });
    return out;
  };
  const roots = (gain: number, step: number): NoteEv[] => {
    const out: NoteEv[] = [];
    chords.forEach((c, b) => {
      for (let t = 0; t < 4; t += step)
        out.push(ev('sub', b * 4 + t, degMidi(root, mode, c) - 24, step, gain));
    });
    return out;
  };
  const calm = drops(0.3, 0.8);
  const act = [
    ...drops(0.35, 0.7),
    ...perc('drum', bars, 4, [
      [0, 1],
      [0.5, 0.55],
      [2, 0.9],
      [2.5, 0.5],
    ]),
    ...roots(0.7, 2),
  ];
  const dire = [
    ...drops(0.6, 0.6),
    ...perc('drum', bars, 4, [
      [0, 1],
      [0.5, 0.5],
      [1, 0.7],
      [1.5, 0.45],
      [2, 0.95],
      [2.5, 0.5],
      [3, 0.7],
      [3.5, 0.6],
    ]),
    ...perc('tom', 1, 0, [
      [L - 1, 0.7],
      [L - 0.5, 0.9],
    ]),
    ...roots(0.8, 1),
    ev('tremolo', 0, 50, L, 0.5, -0.3),
    ev('tremolo', 0, 57, L, 0.4, 0.3),
  ];
  return {
    id: 'reedwater',
    name: 'Reedwater',
    line: 'D dorian at 72: a far reed shanty over a hurdy-gurdy drone, rain as harp plucks.',
    bpm: 72,
    beatsPerBar: 4,
    bars,
    root,
    mode,
    melodyVoice: 'reed',
    melodyGain: 1,
    motifs: [
      [
        [0, 1],
        [2, 0.5],
        [3, 0.5],
        [4, 1.5],
        [2, 0.5],
        [0, 2],
      ],
      [
        [4, 1],
        [3, 0.5],
        [2, 0.5],
        [0, 1],
        [-1, 1],
        [0, 2],
      ],
      [
        [-3, 1],
        [0, 1],
        [2, 1.5],
        [1, 0.5],
        [0, 2],
      ],
      [
        [2, 1],
        [4, 1],
        [5, 1],
        [4, 0.5],
        [2, 0.5],
        [0, 2],
      ],
      [
        [0, 0.5],
        [0, 0.5],
        [0, 0.5],
        [0, 0.5],
        [2, 1],
        [4, 1],
        [0, 2],
      ],
      [
        [7, 1.5],
        [5, 0.5],
        [4, 1],
        [2, 1],
        [3, 0.5],
        [2, 0.5],
        [0, 2],
      ],
    ],
    shifts: [7, 7, 0, 9],
    rest: [3, 6],
    bed,
    tiers: { calm, act, dire },
    fen: true,
  };
}

/**
 * Gale Cliffs: A mixolydian, 96 bpm, 3/4. Wind on the old sea wall. A tin whistle in the
 * gale over bowed open fifths that swell like gusts; a bodhrán in three, then a hemiola
 * (three against two) when everything that isn't braced starts to move.
 */
function galeCliffs(): Theme {
  const root = 57;
  const mode = MODES.mixolydian;
  const bars = 8;
  const L = bars * 3;
  const chords = [0, 0, -1, -1, 3, 3, 0, 4]; // A A G G D D A E
  const r = patternRand(202);
  const bed: NoteEv[] = [
    held('bowed', L, 45, 0.7, -0.2),
    held('bowed', L, 52, 0.5, 0.2),
    ev('harmonic', 0, 76, 6, 0.4, 0.5),
    ev('harmonic', 6, 81, 6, 0.35, -0.5),
    ev('harmonic', 12, 73, 6, 0.4, 0.4),
    ev('harmonic', 18, 76, 6, 0.35, -0.4),
  ];
  const arps = (gain: number, every: number): NoteEv[] => {
    const out: NoteEv[] = [];
    chords.forEach((c, b) => {
      if (b % every) return;
      const t = triad(root, mode, c);
      [t[0]!, t[1]!, t[2]!, t[0]! + 12].forEach((m, i) => {
        out.push(ev('pluck', b * 3 + i * 0.25, m, 1.5, gain * (1 - i * 0.1), -0.5 + i * 0.3));
      });
    });
    return out;
  };
  const roots = (gain: number): NoteEv[] =>
    chords.map((c, b) => ev('sub', b * 3, degMidi(root, mode, c) - 24, 3, gain));
  const calm = arps(0.7, 2);
  const act = [
    ...arps(0.6, 1),
    ...perc('tom', bars, 3, [
      [0, 1],
      [1, 0.45],
      [2, 0.55],
      [2.5, 0.35],
    ]),
    ...roots(0.6),
  ];
  const ostinato: NoteEv[] = [];
  chords.forEach((c, b) => {
    const base = degMidi(root, mode, c) - 12;
    [0, 0, 7, 0, 5, 7].forEach((iv, k) => {
      ostinato.push(ev('bowed', b * 3 + k * 0.5, base + iv, 0.5, 0.45, r() * 0.6 - 0.3));
    });
  });
  const dire = [
    ...arps(0.5, 1),
    // Hemiola: accents every three eighths across the bar of three beats.
    ...perc('tom', bars, 3, [
      [0, 1],
      [0.5, 0.4],
      [1, 0.5],
      [1.5, 0.9],
      [2, 0.45],
      [2.5, 0.5],
    ]),
    ...perc('shaker', bars, 3, [
      [0.5, 0.5],
      [1, 0.4],
      [2, 0.5],
      [2.5, 0.4],
    ]),
    ...ostinato,
    ...roots(0.7),
  ];
  return {
    id: 'gale-cliffs',
    name: 'Gale Cliffs',
    line: 'A mixolydian at 96 in three: a tin whistle over swelling bowed fifths, a bodhrán in the wind.',
    bpm: 96,
    beatsPerBar: 3,
    bars,
    root,
    mode,
    melodyVoice: 'whistle',
    melodyGain: 0.85,
    motifs: [
      [
        [0, 0.5],
        [4, 0.5],
        [7, 1.5],
        [6, 0.5],
        [4, 1],
        [2, 1],
        [0, 2],
      ],
      [
        [4, 1],
        [7, 1],
        [9, 1],
        [8, 0.5],
        [7, 0.5],
        [4, 1],
        [0, 2],
      ],
      [
        [0, 1],
        [2, 0.5],
        [4, 0.5],
        [3, 1],
        [1, 1],
        [-1, 1],
        [0, 2],
      ],
      [
        [7, 0.5],
        [6, 0.5],
        [4, 0.5],
        [2, 0.5],
        [4, 1],
        [0, 3],
      ],
    ],
    shifts: [7, 7, 9, 4],
    rest: [3, 6],
    bed,
    tiers: { calm, act, dire },
    fen: false,
  };
}

/**
 * Rime Fens: E aeolian, 60 bpm, 4/4. The Frostwarden's lanterns on the ice. Glass bells over
 * a still sine pad and a celesta ostinato; ice creaks on the off-beats, then a clockwork tick
 * and a low minor-second cluster when the glass runs low.
 */
function rimeFens(): Theme {
  const root = 64;
  const mode = MODES.aeolian;
  const bars = 4;
  const L = bars * 4;
  const r = patternRand(303);
  const bed: NoteEv[] = [
    held('pad', L, 40, 0.7),
    held('pad', L, 47, 0.5),
    ev('pad', 0, 55, 8, 0.3),
    ev('pad', 8, 57, 8, 0.3),
    ev('glass', 2.5, 83, 2, 0.35, 0.6),
    ev('glass', 9, 88, 2, 0.3, -0.6),
    ev('glass', 13.5, 79, 2, 0.35, 0.3),
  ];
  // The celesta figure: E B G B / E B A B, an eighth apart with gaps.
  const figure = [0, 4, 2, 4, 0, 4, 3, 4];
  const ostinato = (gain: number, step: number): NoteEv[] => {
    const out: NoteEv[] = [];
    let k = 0;
    for (let t = 0; t < L; t += step) {
      const d = figure[k % figure.length]!;
      k++;
      if (step >= 1 && r() < 0.2) continue;
      out.push(ev('celesta', t, degMidi(root, mode, d) + 12, 1, gain, k % 2 ? 0.45 : -0.45));
    }
    return out;
  };
  const heart = (gain: number, every: number): NoteEv[] => {
    const out: NoteEv[] = [];
    for (let t = 0; t < L; t += every) {
      out.push(ev('sub', t, 28, 0.5, gain));
      out.push(ev('sub', t + 0.4, 28, 0.5, gain * 0.6));
    }
    return out;
  };
  const creaks = (offbeats: readonly number[], gain: number): NoteEv[] =>
    perc(
      'tick',
      bars,
      4,
      offbeats.map((t) => [t, gain] as const),
    ).map((n) => ({
      ...n,
      midi: 84 + Math.floor(r() * 8),
      pan: r() * 1.4 - 0.7,
    }));
  const calm = ostinato(0.6, 1);
  const act = [...ostinato(0.55, 1), ...heart(0.8, 4), ...creaks([1.5, 3.5], 0.5)];
  const dire = [
    ...ostinato(0.45, 0.5),
    ...heart(0.9, 2),
    ...creaks([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], 0.4),
    ev('tremolo', 0, 48, L, 0.45, -0.3),
    ev('tremolo', 0, 47, L, 0.45, 0.3),
  ];
  return {
    id: 'rime-fens',
    name: 'Rime Fens',
    line: 'E aeolian at 60: glass bells and a celesta over a still pad, ice creaking off the beat.',
    bpm: 60,
    beatsPerBar: 4,
    bars,
    root,
    mode,
    melodyVoice: 'glass',
    melodyGain: 0.9,
    motifs: [
      [
        [4, 1],
        [2, 1],
        [0, 1.5],
        [-1, 0.5],
        [0, 2],
      ],
      [
        [7, 1],
        [5, 1],
        [4, 1],
        [2, 1],
        [0, 2],
      ],
      [
        [2, 1.5],
        [4, 0.5],
        [3, 1],
        [1, 1],
        [-1, 1],
        [0, 2],
      ],
    ],
    shifts: [0, 7, 7, 2],
    rest: [2, 4],
    bed,
    tiers: { calm, act, dire },
    fen: false,
  };
}

/**
 * The Drowned Bay: D phrygian, 66 bpm, 4/4. Where the Engine cracked the Tidewall. A low horn
 * over a deep sea drone and surf; a war drum; the flat second (E♭ to D) as a grinding
 * tremolo when the glass is nearly gone.
 */
function drownedBay(): Theme {
  const root = 50;
  const mode = MODES.phrygian;
  const bars = 4;
  const L = bars * 4;
  const pedals = [0, 1, 0, -1]; // D Eb D C
  const bed: NoteEv[] = [
    held('drone', L, 38, 0.8),
    held('drone', L, 45, 0.45),
    ...[0, 4, 8, 12].map((t, i) => ev('surf', t, 0, 3.5, 0.55, i % 2 ? 0.5 : -0.5)),
  ];
  const horn = (gain: number): NoteEv[] =>
    pedals.map((d, b) => ev('horn', b * 4, degMidi(root, mode, d) - 12, 3.5, gain));
  const roots = (gain: number, step: number): NoteEv[] => {
    const out: NoteEv[] = [];
    pedals.forEach((d, b) => {
      for (let t = 0; t < 4; t += step)
        out.push(ev('sub', b * 4 + t, degMidi(root, mode, d) - 24, step, gain));
    });
    return out;
  };
  const calm = horn(0.6);
  const act = [
    ...horn(0.55),
    ...perc('drum', bars, 4, [
      [0, 1],
      [1.5, 0.6],
      [2, 0.85],
    ]),
    ...roots(0.6, 2),
  ];
  const dire = [
    ...horn(0.5),
    ...perc('drum', bars, 4, [
      [0, 1],
      [0.5, 0.55],
      [1, 0.75],
      [1.5, 0.6],
      [2, 0.95],
      [2.5, 0.55],
      [3, 0.75],
      [3.5, 0.65],
    ]),
    ...perc('tom', bars, 4, [
      [1.75, 0.5],
      [3.75, 0.6],
    ]),
    ...roots(0.75, 1),
    ev('tremolo', 0, 51, L, 0.45, -0.3),
    ev('tremolo', 0, 50, L, 0.45, 0.3),
  ];
  return {
    id: 'drowned-bay',
    name: 'The Drowned Bay',
    line: 'D phrygian at 66: a low horn over a deep sea drone and surf, the flat second grinding.',
    bpm: 66,
    beatsPerBar: 4,
    bars,
    root,
    mode,
    melodyVoice: 'horn',
    melodyGain: 0.9,
    motifs: [
      [
        [1, 1],
        [0, 1],
        [2, 1],
        [1, 1],
        [0, 2],
      ],
      [
        [0, 1],
        [2, 1],
        [3, 1.5],
        [2, 0.5],
        [1, 1],
        [0, 2],
      ],
      [
        [4, 2],
        [3, 1],
        [1, 1],
        [0, 3],
      ],
    ],
    shifts: [0, 0, 7, -2],
    rest: [3, 5],
    bed,
    tiers: { calm, act, dire },
    fen: false,
  };
}

/** The Maelstrom's turning figure: five notes cycling in eighths, so it never sits on the bar. */
export const MAELSTROM_CYCLE = [0, 1, 2, 4, 1] as const;

function swirlFigure(
  root: number,
  mode: readonly number[],
  L: number,
  gain: number,
  octave: number,
): NoteEv[] {
  const out: NoteEv[] = [];
  let k = 0;
  for (let t = 0; t < L; t += 0.5, k++) {
    const d = MAELSTROM_CYCLE[k % MAELSTROM_CYCLE.length]!;
    const bar = Math.floor(t / 4);
    out.push(
      ev(
        'swirl',
        t,
        degMidi(root, mode, d) + octave * 12,
        0.5,
        gain * (t % 4 === 0 ? 1 : 0.75),
        Math.sin(k * 0.7 + bar) * 0.6,
      ),
    );
  }
  return out;
}

/**
 * The Maelstrom: D phrygian dominant, 84 bpm, 4/4. The Engine's eye, still turning. A
 * five-note swirl that cycles against the bar, a groaning tritone drone, toms in 3+3+2, horn
 * stabs when it is close to eating the coast.
 */
function maelstrom(): Theme {
  const root = 50;
  const mode = MODES.phrygianDominant;
  const bars = 4;
  const L = bars * 4;
  const bed: NoteEv[] = [
    held('drone', L, 38, 0.85),
    held('drone', L, 44, 0.4),
    ...[0, 8].map((t, i) => ev('surf', t, 0, 6, 0.5, i ? 0.4 : -0.4)),
  ];
  const roots = (gain: number, step: number): NoteEv[] => {
    const out: NoteEv[] = [];
    for (let t = 0; t < L; t += step) out.push(ev('sub', t, 26, step, gain));
    return out;
  };
  const calm = swirlFigure(root, mode, L, 0.55, 0);
  const act = [
    ...swirlFigure(root, mode, L, 0.5, 0),
    ...perc('tom', bars, 4, [
      [0, 1],
      [1.5, 0.75],
      [3, 0.85],
    ]),
    ...roots(0.65, 2),
  ];
  const dire = [
    ...swirlFigure(root, mode, L, 0.45, 1),
    ...swirlFigure(root, mode, L, 0.3, 0),
    ...perc('drum', bars, 4, [
      [0, 1],
      [0.5, 0.5],
      [1, 0.65],
      [1.5, 0.8],
      [2, 0.6],
      [2.5, 0.5],
      [3, 0.85],
      [3.5, 0.55],
    ]),
    ...perc('tom', bars, 4, [
      [0, 0.8],
      [1.5, 0.7],
      [3, 0.75],
    ]),
    ...[0, 4, 8, 12].flatMap((t) => [ev('horn', t, 50, 1, 0.6), ev('horn', t, 51, 1, 0.45)]),
    ...roots(0.75, 1),
  ];
  return {
    id: 'maelstrom',
    name: 'The Maelstrom',
    line: 'D phrygian dominant at 84: a five-note swirl turning against the bar, toms in 3+3+2.',
    bpm: 84,
    beatsPerBar: 4,
    bars,
    root,
    mode,
    melodyVoice: 'horn',
    melodyGain: 0.95,
    motifs: [
      [
        [0, 1],
        [1, 0.5],
        [2, 0.5],
        [1, 1],
        [0, 1],
        [-1, 1],
        [0, 3],
      ],
      [
        [4, 1.5],
        [3, 0.5],
        [2, 1],
        [1, 1],
        [0, 2],
      ],
      [
        [0, 0.5],
        [1, 0.5],
        [2, 0.5],
        [4, 0.5],
        [1, 1],
        [0, 2],
      ],
    ],
    shifts: [0, 0, 7],
    rest: [2, 4],
    bed,
    tiers: { calm, act, dire },
    fen: false,
  };
}

/**
 * The Engine: D locrian, 84 bpm (the Maelstrom's grid, so the change lands on the bar). The
 * machine under the bay. Iron pistons on every beat, a gear ratchet in sixteenths, an anvil
 * on two and four; the Maelstrom's swirl comes back in iron when it is close to winning.
 */
function engine(): Theme {
  const root = 50;
  const mode = MODES.locrian;
  const bars = 4;
  const L = bars * 4;
  const bed: NoteEv[] = [
    held('drone', L, 38, 0.8),
    held('drone', L, 44, 0.5),
    ...perc('tick', bars, 4, [
      [0.25, 0.25],
      [0.75, 0.3],
      [1.25, 0.25],
      [1.75, 0.3],
      [2.25, 0.25],
      [2.75, 0.3],
      [3.25, 0.25],
      [3.75, 0.3],
    ]).map((n) => ({ ...n, midi: 96 })),
  ];
  const pistons = (gain: number): NoteEv[] => {
    const out: NoteEv[] = [];
    for (let t = 0; t < L; t++)
      out.push(ev('iron', t, t % 2 ? 44 : 38, 0.75, gain * (t % 4 === 0 ? 1 : 0.7)));
    return out;
  };
  const anvil = (gain: number): NoteEv[] =>
    perc('iron', bars, 4, [
      [1, gain],
      [3, gain],
    ]).map((n) => ({ ...n, midi: 74, pan: 0.3 }));
  const roots = (gain: number, step: number): NoteEv[] => {
    const out: NoteEv[] = [];
    for (let t = 0; t < L; t += step) out.push(ev('sub', t, t % 8 < 4 ? 26 : 25, step, gain));
    return out;
  };
  const calm = [...pistons(0.6), ...roots(0.5, 4)];
  const act = [
    ...pistons(0.55),
    ...anvil(0.6),
    ...perc('drum', bars, 4, [
      [0, 1],
      [2, 0.9],
    ]),
    ...roots(0.65, 2),
  ];
  const dire = [
    ...pistons(0.5),
    ...anvil(0.65),
    ...perc('drum', bars, 4, [
      [0, 1],
      [0.5, 0.5],
      [1, 0.7],
      [1.5, 0.55],
      [2, 0.95],
      [2.5, 0.5],
      [3, 0.7],
      [3.5, 0.6],
    ]),
    ...swirlFigure(root, mode, L, 0.35, 1),
    ...roots(0.75, 1),
  ];
  return {
    id: 'engine',
    name: 'The Engine',
    line: 'D locrian at 84: iron pistons on every beat, a gear ratchet, the swirl returning in iron.',
    bpm: 84,
    beatsPerBar: 4,
    bars,
    root,
    mode,
    melodyVoice: 'iron',
    melodyGain: 0.8,
    // The Maelstrom's first motif, slowed to half speed: the eye was the Engine all along.
    motifs: [
      [
        [0, 2],
        [1, 1],
        [2, 1],
        [1, 2],
        [0, 2],
        [-1, 2],
        [0, 4],
      ],
      [
        [4, 2],
        [3, 2],
        [1, 2],
        [0, 4],
      ],
    ],
    shifts: [7, 7, 0],
    rest: [2, 4],
    bed,
    tiers: { calm, act, dire },
    fen: false,
  };
}

/**
 * The title: D dorian, 76 bpm, 3/4. The guild's shanty, whole: a harp waltz under the reed,
 * with bowed thirds answering. No tension.
 */
function title(): Theme {
  const root = 50;
  const mode = MODES.dorian;
  const bars = 8;
  const L = bars * 3;
  const chords = [0, 0, -1, -1, 3, 3, 0, 4]; // Dm Dm C C G G Dm Am
  const bed: NoteEv[] = [held('drone', L, 38, 0.6), held('drone', L, 45, 0.4)];
  chords.forEach((c, b) => {
    const t = triad(root, mode, c);
    bed.push(ev('pluck', b * 3, degMidi(root, mode, c) - 12, 2, 0.9, -0.2));
    bed.push(ev('pluck', b * 3 + 1, t[1]!, 1, 0.55, 0.3));
    bed.push(ev('pluck', b * 3 + 1, t[2]!, 1, 0.5, 0.35));
    bed.push(ev('pluck', b * 3 + 2, t[1]!, 1, 0.5, 0.3));
    bed.push(ev('pluck', b * 3 + 2, t[2]!, 1, 0.45, 0.35));
  });
  const calm: NoteEv[] = [];
  chords.forEach((c, b) => {
    if (b % 2) return;
    calm.push(ev('bowed', b * 3, degMidi(root, mode, c + 2), 6, 0.45, -0.3));
    calm.push(ev('bowed', b * 3, degMidi(root, mode, c + 4) - 12, 6, 0.35, 0.3));
  });
  return {
    id: 'title',
    name: 'Title',
    line: 'D dorian at 76 in three: the guild shanty on reed over a harp waltz and bowed thirds.',
    bpm: 76,
    beatsPerBar: 3,
    bars,
    root,
    mode,
    melodyVoice: 'reed',
    melodyGain: 1,
    motifs: [
      // The Squallwright theme: up to the fifth, a turn, home.
      [
        [0, 1],
        [2, 1],
        [4, 1],
        [5, 1.5],
        [4, 0.5],
        [2, 1],
        [3, 1],
        [1, 1],
        [-1, 1],
        [0, 3],
      ],
      [
        [4, 1],
        [7, 2],
        [6, 1],
        [4, 1],
        [2, 1],
        [3, 1.5],
        [2, 0.5],
        [1, 1],
        [0, 3],
      ],
      [
        [0, 1],
        [1, 0.5],
        [2, 0.5],
        [3, 2],
        [1, 1],
        [0, 3],
      ],
    ],
    shifts: [7, 7, 0],
    rest: [1, 2],
    bed,
    tiers: { calm },
    fen: false,
  };
}

/** Every theme, built once. */
// ---------------------------------------------------------------------------- region bosses

/*
 * Each region boss plays a boss treatment of its region's theme: the same key, mode and grid
 * (so a theme change from the region lands on the bar), the region's motifs on a heavier
 * voice, and a shared boss pulse (a war drum and a low pedal) under the boss's own sound: the
 * Dredger's churning engine, the Anchor's chain, the Choir's voices. A boss battle never drops
 * below the act tier (`LEVEL.bossFloor`), so act is the boss's groove and calm its breath.
 */

/** The shared boss pulse: a war drum with a pickup into each bar. */
function bossDrum(bars: number, perBar: number, busy: boolean, gain = 1): NoteEv[] {
  const hits: [number, number][] =
    perBar === 3
      ? busy
        ? [
            [0, 1],
            [1, 0.55],
            [2, 0.7],
            [2.5, 0.6],
          ]
        : [
            [0, 1],
            [2.5, 0.55],
          ]
      : busy
        ? [
            [0, 1],
            [1, 0.6],
            [2, 0.85],
            [3, 0.6],
            [3.5, 0.7],
          ]
        : [
            [0, 1],
            [2, 0.75],
            [3.5, 0.5],
          ];
  return perc(
    'drum',
    bars,
    perBar,
    hits.map(([t, g]) => [t, g * gain] as const),
  );
}

/**
 * The Dredger: Reedwater's D dorian at 72, dragged down into the mud. A grinding churn in
 * 3+3+2 under the hurdy-gurdy, a diminished turn (Dm, B dim, C, Dm), and the shanty on the reed
 * a register lower. When the glass runs low, a minor second grinds on top.
 */
function dredger(): Theme {
  const base = reedwater();
  const root = base.root;
  const mode = base.mode;
  const bars = 4;
  const L = bars * 4;
  const chords = [0, 5, -1, 0];
  const r = patternRand(404);
  const bed: NoteEv[] = [held('drone', L, 38, 0.85), held('drone', L, 33, 0.45, -0.2)];
  chords.forEach((c, b) => {
    for (const m of triad(root, mode, c, -1)) bed.push(ev('pad', b * 4, m, 4, 0.3));
  });
  /** The engine: 3+3+2 eighths on the low D, with ghosts when `ghosts`. */
  const churn = (gain: number, ghosts: boolean): NoteEv[] => {
    const out: NoteEv[] = [];
    chords.forEach((c, b) => {
      const m = degMidi(root, mode, c) - 12;
      for (const [t, g] of [
        [0, 1],
        [1.5, 0.8],
        [3, 0.9],
      ] as const)
        out.push(ev('churn', b * 4 + t, m, 1, gain * g, -0.2));
      if (ghosts)
        for (const t of [0.5, 2, 2.5, 3.5])
          out.push(ev('churn', b * 4 + t, m, 0.5, gain * 0.45, 0.3));
    });
    return out;
  };
  const drops = (density: number, gain: number): NoteEv[] => {
    const out: NoteEv[] = [];
    chords.forEach((c, b) => {
      const tones = triad(root, mode, c);
      for (let e = 0; e < 8; e++) {
        if (r() > density) continue;
        const m = tones[Math.floor(r() * 3)]!;
        out.push(ev('pluck', b * 4 + e * 0.5, m, 1, gain * (e % 2 ? 0.7 : 1), r() * 1.2 - 0.6));
      }
    });
    return out;
  };
  const roots = (gain: number, step: number): NoteEv[] => {
    const out: NoteEv[] = [];
    chords.forEach((c, b) => {
      for (let t = 0; t < 4; t += step)
        out.push(ev('sub', b * 4 + t, degMidi(root, mode, c) - 24, step, gain));
    });
    return out;
  };
  const calm = [...churn(0.5, false), ...drops(0.2, 0.6)];
  const act = [
    ...churn(0.65, false),
    ...drops(0.25, 0.55),
    ...bossDrum(bars, 4, false, 0.9),
    ...roots(0.65, 2),
  ];
  const dire = [
    ...churn(0.75, true),
    ...drops(0.35, 0.5),
    ...bossDrum(bars, 4, true),
    ...perc('tom', 1, 0, [
      [L - 1, 0.7],
      [L - 0.5, 0.9],
    ]),
    ...roots(0.75, 1),
    ev('tremolo', 0, 50, L, 0.45, -0.3),
    ev('tremolo', 0, 51, L, 0.35, 0.3),
  ];
  return {
    ...base,
    id: 'dredger',
    name: 'The Dredger',
    line: 'Reedwater dragged into the mud: a churning engine in 3+3+2, the shanty low on the reed.',
    melodyGain: 0.95,
    shifts: [0, 0, 2, -3],
    rest: [2, 4],
    bed,
    tiers: { calm, act, dire },
    fen: false,
  };
}

/**
 * The Anchor: Gale Cliffs' A mixolydian at 96 in three, gone heavy. Low bowed fifths for the
 * shellback's bulk, an iron toll and a chain that hauls on the last beat of each bar; the
 * gale's tunes on a low bowed voice. A, F#m, G, then home through E.
 */
function anchor(): Theme {
  const base = galeCliffs();
  const root = base.root;
  const mode = base.mode;
  const bars = 8;
  const L = bars * 3;
  const chords = [0, 0, -2, -2, -1, -1, 0, 4];
  const bed: NoteEv[] = [
    held('bowed', L, 33, 0.75, -0.2),
    held('bowed', L, 40, 0.55, 0.2),
    ev('iron', 0, 45, 3, 0.5, -0.3),
    ev('iron', 12, 45, 3, 0.45, 0.3),
    ev('harmonic', 6, 76, 6, 0.3, 0.5),
    ev('harmonic', 18, 73, 6, 0.3, -0.5),
  ];
  const arps = (gain: number, every: number): NoteEv[] => {
    const out: NoteEv[] = [];
    chords.forEach((c, b) => {
      if (b % every) return;
      const t = triad(root, mode, c, -1);
      [t[0]!, t[1]!, t[2]!, t[0]! + 12].forEach((m, i) => {
        out.push(ev('pluck', b * 3 + i * 0.25, m, 1.5, gain * (1 - i * 0.1), -0.5 + i * 0.3));
      });
    });
    return out;
  };
  /** The chain hauled: links knocking at `beats` in every bar. */
  const haul = (beats: readonly number[], gain: number): NoteEv[] => {
    const out: NoteEv[] = [];
    for (let b = 0; b < bars; b++)
      beats.forEach((t, i) => {
        out.push(ev('chain', b * 3 + t, 84 + ((b + i) % 3) * 2, 0.5, gain, ((b % 2) - 0.5) * 0.8));
      });
    return out;
  };
  const roots = (gain: number): NoteEv[] =>
    chords.map((c, b) => ev('sub', b * 3, degMidi(root, mode, c) - 24, 3, gain));
  const calm = [...arps(0.6, 2), ...haul([2.5], 0.4)];
  const act = [
    ...arps(0.5, 1),
    ...bossDrum(bars, 3, false, 0.9),
    ...haul([2, 2.5], 0.5),
    ...roots(0.65),
  ];
  const ostinato: NoteEv[] = [];
  chords.forEach((c, b) => {
    const m = degMidi(root, mode, c) - 24;
    [0, 7, 0, 12, 7, 0].forEach((iv, k) => {
      ostinato.push(ev('bowed', b * 3 + k * 0.5, m + 12 + iv, 0.5, 0.4, k % 2 ? 0.25 : -0.25));
    });
  });
  const dire = [
    ...arps(0.45, 1),
    ...bossDrum(bars, 3, true),
    // Hemiola on the toms: three against the bar of three.
    ...perc('tom', bars, 3, [
      [0.5, 0.45],
      [1.5, 0.8],
      [2.5, 0.5],
    ]),
    ...haul([1, 2, 2.5], 0.55),
    ...ostinato,
    ...roots(0.75),
  ];
  return {
    ...base,
    id: 'anchor',
    name: 'The Anchor',
    line: 'Gale Cliffs gone heavy: low bowed fifths, an iron toll and the chain hauled every bar.',
    melodyVoice: 'bowed',
    melodyGain: 0.9,
    shifts: [0, 0, 4, -3],
    rest: [2, 4],
    bed,
    tiers: { calm, act, dire },
    fen: false,
  };
}

/**
 * The Choir: Rime Fens' E aeolian at 60, sung. The linked Tidecallers hum `oo` chords
 * (Em, C, Am, Bm) under the fens' celesta; a sung `ah` answers when the Drowned act, and the
 * rime motifs are sung by a voice. When the glass runs low the hum closes to a minor second.
 */
function choir(): Theme {
  const base = rimeFens();
  const root = base.root;
  const mode = base.mode;
  const bars = 4;
  const L = bars * 4;
  const chords = [0, 5, 3, 4];
  const r = patternRand(505);
  const bed: NoteEv[] = [held('pad', L, 40, 0.6)];
  chords.forEach((c, b) => {
    triad(root, mode, c, -1).forEach((m, i) => {
      bed.push(ev('hum', b * 4, m, 4, 0.4, (i - 1) * 0.3));
    });
  });
  bed.push(ev('glass', 2.5, 83, 2, 0.3, 0.6), ev('glass', 10.5, 79, 2, 0.25, -0.6));
  const figure = [0, 4, 2, 4, 0, 4, 3, 4];
  const ostinato = (gain: number, step: number): NoteEv[] => {
    const out: NoteEv[] = [];
    let k = 0;
    for (let t = 0; t < L; t += step) {
      const d = figure[k % figure.length]!;
      k++;
      if (step >= 1 && r() < 0.25) continue;
      out.push(ev('celesta', t, degMidi(root, mode, d) + 12, 1, gain, k % 2 ? 0.45 : -0.45));
    }
    return out;
  };
  /** The answer: an `ah` chord on beat 3 of the given bars. */
  const answer = (every: number, gain: number): NoteEv[] => {
    const out: NoteEv[] = [];
    chords.forEach((c, b) => {
      if (b % every !== every - 1) return;
      triad(root, mode, c).forEach((m, i) => {
        out.push(ev('choir', b * 4 + 2, m, 2, gain * (i ? 0.8 : 1), (i - 1) * 0.4));
      });
    });
    return out;
  };
  const heart = (gain: number, every: number): NoteEv[] => {
    const out: NoteEv[] = [];
    for (let t = 0; t < L; t += every) {
      out.push(ev('sub', t, 28, 0.5, gain));
      out.push(ev('sub', t + 0.4, 28, 0.5, gain * 0.6));
    }
    return out;
  };
  const calm = ostinato(0.55, 1);
  const act = [
    ...ostinato(0.5, 1),
    ...answer(2, 0.45),
    ...heart(0.75, 4),
    ...bossDrum(bars, 4, false, 0.6),
  ];
  const dire = [
    ...ostinato(0.4, 0.5),
    ...answer(1, 0.5),
    ...heart(0.85, 2),
    ...bossDrum(bars, 4, true, 0.75),
    ev('hum', 0, 52, L, 0.4, -0.3),
    ev('hum', 0, 53, L, 0.35, 0.3),
  ];
  return {
    ...base,
    id: 'choir',
    name: 'The Choir',
    line: 'Rime Fens sung: oo chords under the celesta, an ah that answers, the rime tunes on a voice.',
    melodyVoice: 'choir',
    melodyGain: 0.9,
    shifts: [0, 0, 7],
    rest: [2, 4],
    bed,
    tiers: { calm, act, dire },
    fen: false,
  };
}

export const THEMES: Readonly<Record<ThemeId, Theme>> = {
  title: title(),
  reedwater: reedwater(),
  'gale-cliffs': galeCliffs(),
  'rime-fens': rimeFens(),
  'drowned-bay': drownedBay(),
  maelstrom: maelstrom(),
  engine: engine(),
  dredger: dredger(),
  anchor: anchor(),
  choir: choir(),
};

/** Seconds per beat and the stem loop length. */
export const beatSec = (t: Theme): number => 60 / t.bpm;
export const loopSec = (t: Theme): number => t.bars * t.beatsPerBar * beatSec(t);

// ---------------------------------------------------------------------------------- melody

export interface PhraseNote {
  /** Beats from the phrase start. */
  beat: number;
  midi: number;
  beats: number;
  gain: number;
  pan: number;
}

export interface Phrase {
  notes: PhraseNote[];
  /** Whole bars the phrase spans (it starts on a bar). */
  bars: number;
  /** Bars of rest after it. */
  rest: number;
}

/** Highest and lowest MIDI a melody may reach for a theme (shifts included). */
function phraseMidi(t: Theme, d: number, shift: number): number {
  return degMidi(t.root, t.mode, d + shift);
}

/** Every MIDI note a theme's melody can play: the note bank the director renders. */
export function melodyNotes(t: Theme): number[] {
  const set = new Set<number>();
  for (const m of t.motifs)
    for (const s of t.shifts) for (const [d] of m) set.add(phraseMidi(t, d, s));
  return [...set].sort((a, b) => a - b);
}

/**
 * One phrase at intensity `level`: a motif, maybe shifted, sometimes an octave down when
 * tense; rests shorten as tension rises. Pure and seeded.
 */
export function planPhrase(t: Theme, rand: () => number, level: number): Phrase {
  const motif = t.motifs[Math.floor(rand() * t.motifs.length)] ?? t.motifs[0]!;
  let shift = t.shifts[Math.floor(rand() * t.shifts.length)] ?? 0;
  // Under pressure, phrases often sink to the theme's lowest register.
  if (level >= 0.9 && rand() < 0.5) shift = Math.min(...t.shifts);
  const pan = (rand() * 2 - 1) * 0.35;
  const notes: PhraseNote[] = [];
  let beat = 0;
  for (const [d, beats] of motif) {
    notes.push({
      beat,
      midi: phraseMidi(t, d, shift),
      beats,
      gain: t.melodyGain * (0.85 + rand() * 0.15) * (beat === 0 ? 1 : 0.9),
      pan,
    });
    beat += beats;
  }
  const bars = Math.max(1, Math.ceil(beat / t.beatsPerBar));
  const [lo, hi] = t.rest;
  const calmRest = lo + Math.floor(rand() * (hi - lo + 1));
  const rest = Math.max(1, Math.round(calmRest * (1 - 0.5 * Math.min(1, level))));
  return { notes, bars, rest };
}

// ---------------------------------------------------------------------------------- selection

/** The tier a level sits in most (for the dev board and logs). */
export function tierOf(level: number): Tier {
  if (level >= (TIER_RANGES.act[1] + TIER_RANGES.dire[0]) / 2) return 'dire';
  if (level >= (TIER_RANGES.calm[1] + TIER_RANGES.act[0]) / 2) return 'act';
  return 'calm';
}

/**
 * The gain of each tier stem at a level: the engine's `intensityGains` rule (full inside a
 * range, linear between ranges), restated here so it can be tested and used offline.
 */
export function tierGains(level: number, out: Record<Tier, number>): Record<Tier, number> {
  const x = Math.min(1, Math.max(0, level));
  out.calm = 0;
  out.act = 0;
  out.dire = 0;
  for (let i = 0; i < TIERS.length; i++) {
    const tier = TIERS[i]!;
    const [lo, hi] = TIER_RANGES[tier];
    if (x >= lo && x <= hi) {
      out[tier] = 1;
      return out;
    }
    const next = TIERS[i + 1];
    if (!next) break;
    const nlo = TIER_RANGES[next][0];
    if (x > hi && x < nlo) {
      const k = (x - hi) / (nlo - hi);
      out[tier] = 1 - k;
      out[next] = k;
      return out;
    }
  }
  out.dire = x > TIER_RANGES.dire[1] ? 1 : out.dire;
  return out;
}

export interface TensionInput {
  /** The Drowned are acting (their step, the surface step). */
  drownedActing: boolean;
  /** Storm-glass marks left, and the max. */
  glass: number;
  /** A region boss battle: never quite calm. */
  boss: boolean;
  /** A level the scene set by hand (0 if none). */
  manual: number;
}

/** Glass at or below this is "low": the top tier. */
export const LOW_GLASS = 2;

/** Calm planning → the Drowned act → low glass. */
export function tensionLevel(i: TensionInput): number {
  let l = Math.max(0, Math.min(1, i.manual));
  if (i.boss) l = Math.max(l, LEVEL.bossFloor);
  if (i.drownedActing) l = Math.max(l, LEVEL.act);
  if (i.glass <= LOW_GLASS) l = Math.max(l, LEVEL.dire);
  return l;
}

/** Boss unit defs with their own music. */
const BOSS_THEMES: Readonly<Record<string, ThemeId>> = {
  maelstrom: 'maelstrom',
  engine: 'engine',
  dredger: 'dredger',
  anchor: 'anchor',
  singer: 'choir',
};

/** The theme a region plays (unknown regions fall back to Reedwater). */
export function regionTheme(region: RegionId | null | undefined): ThemeId {
  return (region && REGION_THEMES[region]) || 'reedwater';
}

/**
 * The theme a state wants: a live battle plays its boss's theme if a boss with music is on the
 * board, else its region's. A finished battle and a state with no battle want nothing (null:
 * the director keeps what it has).
 */
export function themeFor(state: GameState): ThemeId | null {
  const b = state.battle;
  if (!b || b.phase === 'won' || b.phase === 'lost') return null;
  for (const u of b.units ?? []) {
    const id = BOSS_THEMES[u.def as string];
    if (id) return id;
  }
  return regionTheme(b.regionId ?? state.run?.region);
}

/** Each region's boss theme (the boss on its boss map). */
export const REGION_BOSS_THEMES: Readonly<Record<string, ThemeId>> = {
  reedwater: 'dredger',
  'gale-cliffs': 'anchor',
  'rime-fens': 'choir',
  'drowned-bay': 'maelstrom',
};

/**
 * The boss theme to render ahead of time: the run's next battle is its region's boss battle
 * (the boss map is the last in `regionMaps`), and the battle before it is over or not begun.
 * Null otherwise. A boss theme takes seconds to render on a slow phone; rendered on the reward
 * screen, it is ready when the boss battle opens.
 */
export function bossThemeAhead(state: GameState): ThemeId | null {
  const run = state.run;
  const region = run?.region;
  if (!run || !region) return null;
  const maps = run.regionMaps[region];
  if (!maps || maps.length < 2) return null;
  const phase = state.battle?.phase;
  if (phase !== undefined && phase !== 'won') return null;
  return run.battleIndex === maps.length - 2 ? (REGION_BOSS_THEMES[region] ?? null) : null;
}

// ---------------------------------------------------------------------------------- stingers

export const STINGERS = [
  'battleWon',
  'battleLost',
  'runWon',
  'runLost',
  'glassMended',
  'upgradeChosen',
  'regionChosen',
] as const;
export type StingerName = (typeof STINGERS)[number];

export interface StingerPlay {
  name: StingerName;
  /** Seconds after the event group starts. */
  delay: number;
}

/** Where a stinger enters after its event: after the sfx have said their piece. */
const AFTER_SFX = 0.9;

/**
 * The stingers an event group earns, in order. A run's end replaces the battle's; a mended
 * glass after a win follows the win's stinger.
 */
export function stingersFor(events: readonly GameEvent[], state: GameState): StingerPlay[] {
  const out: StingerPlay[] = [];
  const inRun = state.run !== null && state.run !== undefined;
  let t = AFTER_SFX;
  for (const e of events) {
    if (e.type === 'battleWon') {
      const runWon = inRun && (state.run!.stage === 'won' || state.battle?.kind === 'final');
      out.push({ name: runWon ? 'runWon' : 'battleWon', delay: t });
      t += STINGER_LENGTH[runWon ? 'runWon' : 'battleWon'] - 0.6;
    } else if (e.type === 'battleLost') {
      out.push({ name: inRun ? 'runLost' : 'battleLost', delay: t });
      t += STINGER_LENGTH[inRun ? 'runLost' : 'battleLost'] - 0.6;
    }
  }
  for (const e of events) {
    if (e.type === 'glassRestored' && e.glassAfter > e.glassBefore)
      out.push({ name: 'glassMended', delay: out.length ? t : 0.2 });
    else if (e.type === 'upgradePicked') out.push({ name: 'upgradeChosen', delay: 0.1 });
  }
  return out;
}

/** Stinger lengths in seconds (the spec durations, tails included). */
export const STINGER_LENGTH: Readonly<Record<StingerName, number>> = {
  battleWon: 3.2,
  battleLost: 4,
  runWon: 7,
  runLost: 6.9,
  glassMended: 3.4,
  upgradeChosen: 1.9,
  regionChosen: 3.2,
};

/** Stinger tempo: a slow 80, in D. */
const SB = 60 / 80;

/** Each stinger as notes (beats at 80 bpm). All in D, so they sit with any theme's ending. */
export const STINGER_NOTES: Readonly<Record<StingerName, NoteEv[]>> = {
  // A warm D major arpeggio on harp, the reed landing on the high D.
  battleWon: [
    ev('drone', 0, 38, 3, 0.45),
    ev('pluck', 0, 62, 2, 0.8, -0.3),
    ev('pluck', 0.33, 66, 2, 0.75, -0.1),
    ev('pluck', 0.66, 69, 2, 0.75, 0.1),
    ev('pluck', 1, 74, 2.5, 0.8, 0.3),
    ev('reed', 1, 69, 1, 0.7),
    ev('reed', 2, 74, 1.5, 0.75),
  ],
  // A falling minor toll on the horn, a muffled drum under it.
  battleLost: [
    ev('drum', 0, 0, 1, 0.8),
    ev('horn', 0, 57, 1, 0.75),
    ev('horn', 1, 53, 1, 0.7),
    ev('horn', 2, 50, 2, 0.75),
    ev('drone', 2, 38, 2, 0.5),
    ev('glass', 2.2, 75, 1, 0.3, 0.4),
  ],
  // The guild shanty in D major on reed and bells, a drum roll into the last chord.
  runWon: [
    ev('drone', 0, 38, 8, 0.5),
    ev('reed', 0, 62, 1, 0.8),
    ev('reed', 1, 66, 1, 0.8),
    ev('reed', 2, 69, 1, 0.8),
    ev('reed', 3, 71, 1.5, 0.8),
    ev('reed', 4.5, 69, 0.5, 0.75),
    ev('reed', 5, 74, 3, 0.85),
    ev('pluck', 0, 50, 2, 0.6, -0.3),
    ev('pluck', 3, 55, 2, 0.6, -0.3),
    ev('pluck', 5, 50, 3, 0.7, -0.3),
    ev('pluck', 5, 57, 3, 0.6, 0.3),
    ev('pluck', 5, 66, 3, 0.6, 0.3),
    ev('glass', 5, 86, 2, 0.4, 0.5),
    ev('glass', 5.5, 81, 2, 0.35, -0.5),
    ...[4, 4.25, 4.5, 4.75].map((b, i) => ev('drum', b, 0, 0.5, 0.4 + i * 0.15)),
    ev('drum', 5, 0, 1, 1),
  ],
  // Three slow tolls under a falling horn; the storm-glass cracks at the end.
  runLost: [
    ev('iron', 0, 38, 2, 0.7),
    ev('iron', 2, 38, 2, 0.6),
    ev('iron', 4, 37, 2, 0.6),
    ev('horn', 0, 50, 1.5, 0.7),
    ev('horn', 1.5, 48, 1.5, 0.65),
    ev('horn', 3, 46, 1.5, 0.65),
    ev('horn', 4.5, 45, 2.5, 0.7),
    ev('drone', 3, 38, 4, 0.5),
    ev('glass', 6, 87, 1, 0.3, 0.5),
    ev('glass', 6.1, 86, 1, 0.25, -0.5),
  ],
  // The storm-glass rings true again: a rising glass figure to the high D.
  glassMended: [
    ev('glass', 0, 81, 1, 0.6, -0.3),
    ev('glass', 0.5, 86, 1, 0.6, 0),
    ev('glass', 1, 88, 1, 0.55, 0.2),
    ev('glass', 1.5, 90, 1.5, 0.6, 0.35),
    ev('celesta', 1.5, 74, 1.5, 0.4),
  ],
  // A charge core set in copper: a hum and a bright arpeggio.
  upgradeChosen: [
    ev('bowed', 0, 50, 1.5, 0.45),
    ev('celesta', 0, 74, 1, 0.6, -0.3),
    ev('celesta', 0.25, 81, 1, 0.6, 0),
    ev('celesta', 0.5, 86, 1.5, 0.65, 0.3),
  ],
  // A horn call, D then A then D, over a drum: the wrights set out.
  regionChosen: [
    ev('drum', 0, 0, 1, 0.8),
    ev('horn', 0, 50, 0.75, 0.7),
    ev('horn', 0.75, 57, 0.75, 0.7),
    ev('horn', 1.5, 62, 1.5, 0.8),
    ev('drum', 1.5, 0, 1, 0.6),
    ev('drone', 1.5, 38, 1.5, 0.4),
  ],
};

export const STINGER_BEAT = SB;

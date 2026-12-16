/**
 * `?scene=audio`: the sound board. A button for every sound in the bank, a row of event
 * groups played through the real `AudioLayer` (so pans, thunder delays and the music duck are
 * what the battle gets), the weather the ambience follows, ambience/music/tension toggles,
 * and the mixer (master, music, sfx, mute). Audio unlocks on the first tap.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { BANK, createAudioLayer, type MixBus, type SwAudio, type UiCue } from '../../audio';
import type { SwCtx } from '../../game/engine';
import { linearRgb, PALETTE as P } from '../../game/palette';
import type { DevRoutes } from '../../game/routes';
import type { AlmanacCard, Coord, GameEvent, GameState, WeatherKind } from '../../rules/types';

const SEA = linearRgb(P.deepSea);

const CSS = `
.swa { position: absolute; inset: 0; overflow-y: auto; padding: 12px 16px 32px; box-sizing: border-box;
  color: ${P.bone}; font-family: var(--sw-font-body, sans-serif); pointer-events: auto; }
.swa h1 { margin: 0 0 4px; font-family: var(--sw-font-display, sans-serif); font-size: 28px;
  letter-spacing: 0.04em; text-transform: uppercase; color: ${P.whitewash}; }
.swa h2 { margin: 14px 0 6px; font-family: var(--sw-font-display, sans-serif); font-size: 18px;
  letter-spacing: 0.06em; text-transform: uppercase; color: ${P.bone}; }
.swa p { margin: 0; font-size: 13px; opacity: 0.8; }
.swa__row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.swa button { min-height: 44px; min-width: 44px; padding: 0 12px; font: inherit; font-size: 13px;
  color: ${P.bone}; background: ${P.slate}; border: 2px solid ${P.outline}; border-radius: 3px;
  cursor: pointer; }
.swa button:hover { background: ${P.tide}; }
.swa button[aria-pressed='true'] { border-color: ${P.lamp}; color: ${P.whitewash}; }
.swa label { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; font-size: 13px;
  margin-right: 12px; }
.swa input[type='range'] { width: 140px; height: 44px; accent-color: ${P.bone}; }
`;

const c = (x: number, y: number): Coord => ({ x, y });
const card = (kind: WeatherKind): AlmanacCard => ({ kind, wide: false }) as unknown as AlmanacCard;

/** A stand-in battle for the event groups: just what the cue planner reads. */
function fakeState(kind: WeatherKind | null): GameState {
  return {
    version: 1,
    run: null,
    battle: {
      width: 8,
      height: 8,
      glass: 5,
      glassMax: 7,
      phase: 'player',
      units: [
        { id: 'wren', x: 1, y: 5 },
        { id: 'osric', x: 2, y: 6 },
        { id: 'hesper', x: 1, y: 6 },
        { id: 'd1', x: 5, y: 2 },
        { id: 'b1', x: 2, y: 1, def: 'singer' },
        { id: 'b2', x: 4, y: 0, def: 'anchor' },
        { id: 'b3', x: 6, y: 3, def: 'dredger' },
      ],
      almanac: { current: kind ? card(kind) : null },
    },
  } as unknown as GameState;
}

const dmg = (unit: string, at: Coord, mods: ('armor' | 'shatter')[] = []): GameEvent => ({
  type: 'damage',
  unit,
  at,
  source: 'bolt',
  base: 2,
  amount: 2,
  hpBefore: 3,
  hpAfter: 1,
  mods,
});

/** Event groups, each played as the battle scene would play it (one group, one layer call). */
const GROUPS: [string, GameEvent[][]][] = [
  [
    'Bolt and chain',
    [
      [{ type: 'cast', unit: 'hesper', ability: 'bolt', target: c(3, 3), dir: 'n' as never }],
      [{ type: 'strike', at: c(3, 3), source: 'bolt', from: c(1, 6) }],
      [{ type: 'chain', from: c(3, 3), to: c(3, 4), depth: 1, jump: false }],
      [{ type: 'chain', from: c(3, 4), to: c(4, 4), depth: 2, jump: false }],
      [{ type: 'chain', from: c(4, 4), to: c(6, 4), depth: 3, jump: true }],
      [{ type: 'chain', from: c(6, 4), to: c(6, 5), depth: 4, jump: false }],
      [dmg('d1', c(6, 5))],
    ],
  ],
  ['Squall far', [[{ type: 'strike', at: c(0, 7), source: 'squall', from: null }]]],
  [
    'Gust and bump',
    [
      [{ type: 'cast', unit: 'osric', ability: 'gust', target: c(3, 6), dir: 'e' as never }],
      [{ type: 'push', unit: 'd1', from: c(4, 6), to: c(5, 6), dir: 'e' as never, cause: 'gust' }],
      [
        {
          type: 'bump',
          unit: 'd1',
          at: c(5, 6),
          dir: 'e' as never,
          into: { kind: 'unit', unit: 'wren', at: c(6, 6) },
        },
        dmg('d1', c(5, 6)),
      ],
    ],
  ],
  [
    'Rime and shatter',
    [
      [{ type: 'freeze', unit: 'd1', at: c(5, 2), cause: 'rime' }],
      [{ type: 'push', unit: 'd1', from: c(5, 2), to: c(5, 3), dir: 's' as never, cause: 'slide' }],
      [
        dmg('d1', c(5, 3), ['shatter']),
        { type: 'thaw', unit: 'd1', at: c(5, 3), cause: 'shatter' },
      ],
    ],
  ],
  [
    'House hit',
    [[{ type: 'houseHit', at: c(6, 1), cause: 'attack', glassBefore: 5, glassAfter: 4 }]],
  ],
  [
    'Glass breaks',
    [[{ type: 'houseHit', at: c(6, 1), cause: 'flood', glassBefore: 1, glassAfter: 0 }]],
  ],
  [
    'The Drowned turn',
    [
      [{ type: 'step', step: 'drowned', turn: 2 }],
      [{ type: 'enemyMove', unit: 'd1', path: [c(5, 2), c(5, 3), c(4, 3)] }],
      [{ type: 'attack', unit: 'd1', intent: { kind: 'melee' } as never, tiles: [c(3, 3)] }],
      [{ type: 'attack', unit: 'd1', intent: { kind: 'lob' } as never, tiles: [c(1, 1)] }],
    ],
  ],
  [
    'Surface',
    [
      [{ type: 'spawnMarked', marks: [{ x: 7, y: 0, hidden: false }] as never }],
      [{ type: 'surface', unit: 'd2', def: 'grub' as never, at: c(7, 0) }],
    ],
  ],
  [
    'Siphon feeds',
    [[{ type: 'siphonFed', unit: 'd1', at: c(5, 2), chargeBefore: 0, chargeAfter: 1 }]],
  ],
  [
    'Maelstrom',
    [
      [{ type: 'attack', unit: 'd1', intent: { kind: 'pull' } as never, tiles: [c(4, 4)] }],
      [{ type: 'bossPhase', unit: 'd1', phase: 2, def: 'maelstrom' as never, hp: 6 }],
    ],
  ],
  [
    'The Anchor drags',
    [
      [
        {
          type: 'attack',
          unit: 'b2',
          intent: { kind: 'line', dir: 'w', length: 4, damage: 0, dig: false, drag: 2 } as never,
          tiles: [c(3, 0), c(2, 0), c(1, 0), c(0, 0)],
        },
        { type: 'push', unit: 'd1', from: c(1, 0), to: c(2, 0), dir: 'e' as never, cause: 'drag' },
      ],
      [
        { type: 'push', unit: 'd1', from: c(2, 0), to: c(3, 0), dir: 'e' as never, cause: 'drag' },
        {
          type: 'bump',
          unit: 'd1',
          at: c(3, 0),
          dir: 'e' as never,
          into: { kind: 'unit', unit: 'b2', at: c(4, 0) },
        },
      ],
    ],
  ],
  [
    'The Dredger digs',
    [
      [
        {
          type: 'attack',
          unit: 'b3',
          intent: { kind: 'line', dir: 's', length: 4, damage: 1, dig: true } as never,
          tiles: [c(6, 4), c(6, 5), c(6, 6), c(6, 7)],
        },
        ...[4, 5, 6, 7].map(
          (y): GameEvent => ({
            type: 'tile',
            at: c(6, y),
            from: 'ground',
            to: 'water',
            cause: 'dig',
          }),
        ),
      ],
    ],
  ],
  [
    'The Choir floods',
    [
      [
        {
          type: 'attack',
          unit: 'b1',
          intent: { kind: 'flood', x: 2, y: 2 } as never,
          tiles: [c(2, 2), c(3, 2), c(2, 3), c(3, 3)],
        },
        { type: 'tile', at: c(2, 2), from: 'ground', to: 'water', cause: 'flood' },
        { type: 'tile', at: c(3, 3), from: 'ground', to: 'water', cause: 'flood' },
      ],
    ],
  ],
  [
    'The Choir freezes',
    [
      [
        {
          type: 'attack',
          unit: 'b1',
          intent: { kind: 'flood', x: 2, y: 2, frost: true } as never,
          tiles: [c(2, 2), c(3, 2), c(2, 3), c(3, 3)],
        },
        ...[c(2, 2), c(3, 2), c(3, 3)].map(
          (at): GameEvent => ({ type: 'tile', at, from: 'water', to: 'ice', cause: 'frost' }),
        ),
        { type: 'freeze', unit: 'osric', at: c(2, 3), cause: 'frost' },
      ],
    ],
  ],
  [
    'A singer falls',
    [[{ type: 'death', unit: 'b1', at: c(2, 1), side: 'drowned', def: 'singer' as never }]],
  ],
  [
    'Wright falls',
    [
      [dmg('wren', c(1, 5))],
      [
        { type: 'death', unit: 'wren', at: c(1, 5), side: 'wright', def: 'wren' as never },
        { type: 'wrightDown', unit: 'wren' },
      ],
    ],
  ],
  [
    'Weather turn',
    [
      [{ type: 'almanacDraw', card: card('rain'), reshuffled: false }],
      [{ type: 'weather', card: card('rain') }],
      [{ type: 'wet', tiles: [c(0, 3), c(1, 3), c(2, 3), c(3, 3)], turns: 2 }],
    ],
  ],
  ['Won', [[{ type: 'battleWon', reason: 'survived' as never }]]],
  ['Lost', [[{ type: 'battleLost', reason: 'glass' as never }]]],
];

const WEATHERS: (WeatherKind | null)[] = [null, 'rain', 'gust', 'frost', 'squall', 'fog', 'calm'];
const CUES: UiCue[] = ['tap', 'select', 'invalid', 'confirm', 'cancel'];

export default function audioScene(ctx: SwCtx, _routes: DevRoutes): Scene<unknown, Frame, Camera> {
  let root: HTMLElement | null = null;
  let style: HTMLStyleElement | null = null;
  let layer: SwAudio | null = null;
  let weather: WeatherKind | null = 'rain';
  let wide = false;
  /** Pending event groups: [seconds until due, events]. */
  const queue: [number, GameEvent[]][] = [];
  let status: HTMLElement | null = null;
  let statusText = '';

  const runGroups = (groups: GameEvent[][]) => {
    let t = 0;
    for (const g of groups) {
      queue.push([t, g]);
      // The battle waits ~0.35 s per group on top of what the audio asks for.
      t += 0.35;
    }
  };

  return {
    name: 'dev:audio',
    enter() {
      const doc = ctx.ui.layers.panels.ownerDocument;
      layer = createAudioLayer(ctx.audio, 1);
      const a = layer;
      style = doc.createElement('style');
      style.textContent = CSS;
      doc.head.append(style);
      root = doc.createElement('section');
      root.className = 'swa';
      root.dataset.testid = 'audio-board';

      const h = (tag: string, text: string) => {
        const e = doc.createElement(tag);
        e.textContent = text;
        return e;
      };
      const row = () => {
        const r = doc.createElement('div');
        r.className = 'swa__row';
        return r;
      };
      const btn = (text: string, on: () => void, testid?: string) => {
        const b = doc.createElement('button');
        b.type = 'button';
        b.textContent = text;
        if (testid) b.dataset.testid = testid;
        b.addEventListener('click', on);
        return b;
      };
      const toggle = (text: string, get: () => boolean, set: (v: boolean) => void) => {
        const b = btn(text, () => {
          set(!get());
          b.setAttribute('aria-pressed', String(get()));
        });
        b.setAttribute('aria-pressed', String(get()));
        return b;
      };

      root.append(h('h1', 'Sound board'));
      status = h('p', '');
      root.append(status);

      // Mixer.
      root.append(h('h2', 'Mix'));
      const mixRow = row();
      for (const bus of ['master', 'music', 'sfx'] as MixBus[]) {
        const label = doc.createElement('label');
        label.textContent = bus;
        const range = doc.createElement('input');
        range.type = 'range';
        range.min = '0';
        range.max = '1';
        range.step = '0.05';
        range.value = String(a.volume(bus));
        range.addEventListener('input', () => a.setVolume(bus, Number(range.value)));
        label.append(range);
        mixRow.append(label);
      }
      mixRow.append(
        toggle(
          'Mute',
          () => a.muted,
          (v) => a.setMuted(v),
        ),
      );
      root.append(mixRow);

      // Bed.
      root.append(h('h2', 'Storm and music'));
      const bedRow = row();
      bedRow.append(
        toggle(
          'Ambience',
          () => a.ambienceOn,
          (v) => a.setAmbience(v),
        ),
        toggle(
          'Music',
          () => a.musicOn,
          (v) => a.setMusic(v),
        ),
      );
      let tense = false;
      bedRow.append(
        toggle(
          'Tension',
          () => tense,
          (v) => {
            tense = v;
            a.setTension(v ? 1 : 0);
          },
        ),
      );
      root.append(bedRow);
      const wxRow = row();
      const wxButtons: HTMLButtonElement[] = [];
      const markWeather = () => {
        WEATHERS.forEach((w, i) => {
          wxButtons[i]?.setAttribute('aria-pressed', String(w === weather));
        });
      };
      for (const w of WEATHERS) {
        const b = btn(w ?? 'none', () => {
          weather = w;
          a.setWeather(weather, wide);
          markWeather();
        });
        wxButtons.push(b);
        wxRow.append(b);
      }
      wxRow.append(
        toggle(
          'Wide',
          () => wide,
          (v) => {
            wide = v;
            a.setWeather(weather, wide);
          },
        ),
      );
      markWeather();
      root.append(wxRow);

      // Event groups through the real layer.
      root.append(h('h2', 'Events'));
      const evRow = row();
      for (const [name, groups] of GROUPS) evRow.append(btn(name, () => runGroups(groups)));
      root.append(evRow);

      // UI cues.
      root.append(h('h2', 'Cues'));
      const cueRow = row();
      for (const cue of CUES) cueRow.append(btn(cue, () => a.cue(cue), `cue-${cue}`));
      root.append(cueRow);

      // Every sound, by family.
      const families = new Map<string, string[]>();
      for (const name of Object.keys(BANK)) {
        if (name.startsWith('ui.')) continue;
        const fam = name.split('.')[0] ?? name;
        const list = families.get(fam) ?? [];
        list.push(name);
        families.set(fam, list);
      }
      root.append(h('h2', 'Every sound'));
      for (const names of families.values()) {
        const r = row();
        for (const name of names) r.append(btn(name, () => a.sound(name), `sound-${name}`));
        root.append(r);
      }

      ctx.ui.layers.panels.append(root);
      a.setWeather(weather, wide);
    },
    exit() {
      layer?.dispose();
      layer = null;
      root?.remove();
      root = null;
      style?.remove();
      style = null;
      queue.length = 0;
    },
    update(dt) {
      const a = layer;
      if (!a) return;
      for (let i = queue.length - 1; i >= 0; i--) {
        const q = queue[i]!;
        q[0] -= dt;
        if (q[0] <= 0) {
          queue.splice(i, 1);
          a.play(q[1], fakeState(weather));
        }
      }
      a.update(dt);
      const s = ctx.audio.state;
      const text =
        s === 'running'
          ? 'Sound is on. Tap any button.'
          : s === 'unavailable'
            ? 'No audio on this device.'
            : 'Tap anywhere to start the sound.';
      if (text !== statusText && status) {
        statusText = text;
        status.textContent = text;
      }
    },
    render(frame) {
      frame.clearColor.r = SEA.r;
      frame.clearColor.g = SEA.g;
      frame.clearColor.b = SEA.b;
    },
  };
}

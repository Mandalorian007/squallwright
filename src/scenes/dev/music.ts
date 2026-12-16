/**
 * `?scene=music`: the music board. A button for every theme, the three tension tiers, the boss
 * phase (Maelstrom to Engine), every stinger, the battle cues that drive the music (the
 * Drowned act, low glass) and an offline measurement of every theme against the sfx. Audio
 * unlocks on the first tap. In dev, `window.__swMusic` exposes the layer and the measurement.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import {
  createAudioLayer,
  STINGERS,
  type StingerName,
  type SwAudio,
  THEME_IDS,
  type ThemeId,
} from '../../audio';
import { measureAll } from '../../audio/preview';
import { LEVEL, THEMES } from '../../audio/score';
import type { SwCtx } from '../../game/engine';
import { linearRgb, PALETTE as P } from '../../game/palette';
import type { DevRoutes } from '../../game/routes';

const SEA = linearRgb(P.deepSea);

const CSS = `
.swm { position: absolute; inset: 0; overflow-y: auto; padding: 12px 16px 32px; box-sizing: border-box;
  color: ${P.bone}; font-family: var(--sw-font-body, sans-serif); pointer-events: auto; }
.swm h1 { margin: 0 0 4px; font-family: var(--sw-font-display, sans-serif); font-size: 28px;
  letter-spacing: 0.04em; text-transform: uppercase; color: ${P.whitewash}; }
.swm h2 { margin: 14px 0 6px; font-family: var(--sw-font-display, sans-serif); font-size: 18px;
  letter-spacing: 0.06em; text-transform: uppercase; color: ${P.bone}; }
.swm p { margin: 0 0 4px; font-size: 13px; opacity: 0.85; }
.swm__row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.swm button { min-height: 44px; min-width: 44px; padding: 0 12px; font: inherit; font-size: 13px;
  color: ${P.bone}; background: ${P.slate}; border: 2px solid ${P.outline}; border-radius: 3px;
  cursor: pointer; }
.swm button:hover { background: ${P.tide}; }
.swm button[aria-pressed='true'] { border-color: ${P.lamp}; color: ${P.whitewash}; }
.swm pre { font-size: 12px; white-space: pre-wrap; opacity: 0.9; }
`;

const STINGER_LABELS: Record<StingerName, string> = {
  battleWon: 'Battle won',
  battleLost: 'Battle lost',
  runWon: 'Run won',
  runLost: 'Run lost',
  glassMended: 'Glass mended',
  upgradeChosen: 'Upgrade chosen',
  regionChosen: 'Region chosen',
};

const TIER_BUTTONS = [
  ['Calm', LEVEL.calm],
  ['The Drowned act', LEVEL.act],
  ['Low glass', LEVEL.dire],
] as const;

declare global {
  interface Window {
    __swMusic?: {
      layer: SwAudio;
      measure: typeof measureAll;
    };
  }
}

export default function musicScene(ctx: SwCtx, _routes: DevRoutes): Scene<unknown, Frame, Camera> {
  let root: HTMLElement | null = null;
  let style: HTMLStyleElement | null = null;
  let layer: SwAudio | null = null;
  let status: HTMLElement | null = null;
  let statusText = '';
  const themeButtons = new Map<ThemeId, HTMLButtonElement>();
  const tierButtons: HTMLButtonElement[] = [];
  let level: number = LEVEL.calm;

  return {
    name: 'dev:music',
    enter() {
      const doc = ctx.ui.layers.panels.ownerDocument;
      layer = createAudioLayer(ctx.audio, 1);
      const a = layer;
      // The board plays music only: the storm ambience would mask it.
      a.setAmbience(false);
      if (import.meta.env.DEV) window.__swMusic = { layer: a, measure: measureAll };
      style = doc.createElement('style');
      style.textContent = CSS;
      doc.head.append(style);
      root = doc.createElement('section');
      root.className = 'swm';
      root.dataset.testid = 'music-board';

      const h = (tag: string, text: string) => {
        const e = doc.createElement(tag);
        e.textContent = text;
        return e;
      };
      const row = () => {
        const r = doc.createElement('div');
        r.className = 'swm__row';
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

      root.append(h('h1', 'Music board'));
      status = h('p', '');
      root.append(status);

      root.append(h('h2', 'Themes'));
      for (const id of THEME_IDS) {
        const t = THEMES[id];
        const r = row();
        const b = btn(t.name, () => a.setTheme(a.theme === id ? null : id), `theme-${id}`);
        themeButtons.set(id, b);
        r.append(b, h('p', t.line));
        root.append(r);
      }
      const stopRow = row();
      stopRow.append(btn('Stop', () => a.setTheme(null), 'theme-stop'));
      stopRow.append(
        btn(
          'Boss phase',
          () => {
            a.setTheme('maelstrom');
            // The Maelstrom breaks open a few bars in, as in battle.
            setTimeout(() => a.setTheme('engine'), 6000);
          },
          'boss-phase',
        ),
      );
      root.append(stopRow);

      root.append(h('h2', 'Tension'));
      const tierRow = row();
      for (const [label, l] of TIER_BUTTONS) {
        const b = btn(
          label,
          () => {
            level = l;
            a.setTension(l);
          },
          `tier-${label.split(' ').at(-1)?.toLowerCase()}`,
        );
        tierButtons.push(b);
        tierRow.append(b);
      }
      root.append(tierRow);

      root.append(h('h2', 'Stingers'));
      const stRow = row();
      for (const s of STINGERS)
        stRow.append(btn(STINGER_LABELS[s], () => a.playStinger(s), `stinger-${s}`));
      root.append(stRow);

      root.append(h('h2', 'Measure'));
      const out = doc.createElement('pre');
      const mRow = row();
      mRow.append(
        btn(
          'Measure every theme',
          () => {
            out.textContent = 'Rendering…';
            void measureAll(THEME_IDS, STINGERS, 6).then((r) => {
              const lines: string[] = [];
              const db = (x: number) => `${(20 * Math.log10(Math.max(1e-9, x))).toFixed(1)} dB`;
              lines.push(`sfx rain bed ${db(r.sfx.ambience.rms)}, peak ${db(r.sfx.ambience.peak)}`);
              for (const [k, v] of Object.entries(r.sfx.events))
                lines.push(`sfx ${k} ${db(v.rms)}, peak ${db(v.peak)}`);
              for (const [id, tiers] of Object.entries(r.themes))
                lines.push(
                  `${id}: ${Object.entries(tiers)
                    .map(([t, v]) => `${t} ${db(v.rms)} (peak ${db(v.peak)})`)
                    .join(', ')}`,
                );
              for (const [s, v] of Object.entries(r.stingers))
                lines.push(`stinger ${s} ${db(v.rms)}, peak ${db(v.peak)}`);
              out.textContent = lines.join('\n');
            });
          },
          'measure',
        ),
      );
      root.append(mRow, out);

      ctx.ui.layers.panels.append(root);
      a.setTension(level);
    },
    exit() {
      layer?.dispose();
      layer = null;
      if (import.meta.env.DEV) delete window.__swMusic;
      root?.remove();
      root = null;
      style?.remove();
      style = null;
      themeButtons.clear();
      tierButtons.length = 0;
    },
    update(dt) {
      const a = layer;
      if (!a) return;
      a.update(dt);
      const s = ctx.audio.state;
      const m = a.musicStats();
      const text =
        s === 'running'
          ? `Playing: ${m.theme ? THEMES[m.theme].name : 'nothing'}${
              m.wanted && m.wanted !== m.theme ? ` (preparing ${THEMES[m.wanted].name})` : ''
            }. Tier ${m.tier}. Voices: ${m.stems} stems, ${m.melodyVoices} melody, ${m.stingerVoices} stingers.`
          : s === 'unavailable'
            ? 'No audio on this device.'
            : 'Tap anywhere to start the sound.';
      if (text !== statusText && status) {
        statusText = text;
        status.textContent = text;
        for (const [id, b] of themeButtons) b.setAttribute('aria-pressed', String(id === m.wanted));
        TIER_BUTTONS.forEach(([, l], i) => {
          tierButtons[i]?.setAttribute('aria-pressed', String(l === level));
        });
      }
    },
    render(frame) {
      frame.clearColor.r = SEA.r;
      frame.clearColor.g = SEA.g;
      frame.clearColor.b = SEA.b;
    },
  };
}

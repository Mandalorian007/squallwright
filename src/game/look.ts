/**
 * Looks (wave 7, artdir7): whole-world colour moods behind the dev param `?look=a|b|c`, so the PM
 * can compare real screenshots and promote one to the default cheaply. A look is data only:
 *
 *   palette  overrides for game/palette.ts PALETTE (the HUD shell, the board, the overlays)
 *   units    overrides for the unit material tones (render/units/colors.ts UNIT_HEX)
 *   light    the board's ambient fill and key light
 *   sky      the backdrop plane's paint: a layered storm sky with cloud bands over the sea
 *   tint     how hard each board material's tint is driven (linear scale on the palette hex)
 *   post     bloom / vignette / grade over the board
 *   css      the HUD token set (--sc-*) and any panel restyle, appended after carnival.ts
 *
 * No param (or production) means `LOOK = null`: every consumer keeps today's constants, so the
 * default is pixel-identical. To make a look the default, fold its values into those constants
 * (or set DEFAULT_LOOK below and drop the null paths).
 */

export type LookId = 'a' | 'b' | 'c';

export interface SkyPaint {
  /** Top of the screen (the far sky), the band just above the island, and the horizon glow. */
  top: string;
  mid: string;
  horizon: string;
  /** The open sea round the island (near side, bottom of the screen) and the lagoon. */
  sea: string;
  deep: string;
  shallow: string;
  /** Cloud underside (dark) and its lit edge. */
  cloud: string;
  cloudLit: string;
  /** 0..1: how much cloud there is, and how strongly it is drawn. */
  cover: number;
  cloudK: number;
  /** A glow in the sky (lantern moon, setting sun, sunbreak): screen-horizontal u, vertical v. */
  glow: string;
  glowU: number;
  glowV: number;
  glowR: number;
  glowK: number;
  /** Sea swell bands on the near side, 0..1. */
  swell: number;
  /** The backdrop material: lit tint scale and self-lit emissive (paint reads as painted). */
  lit: number;
  emit: number;
  /** Twinkling lagoon sparkles (the "stars" of the current look). */
  sparkles: boolean;
}

export interface Look {
  id: LookId;
  name: string;
  palette: Record<string, string>;
  units: Record<string, string>;
  light: { ambient: string; ambientK: number; key: string; keyK: number };
  clear: string;
  sky: SkyPaint;
  tint: {
    side: number;
    dry: number;
    dryAlt: number;
    wet: number;
    water: number;
    rock: number;
    wall: number;
    roof: number;
  };
  post: {
    bloom: number;
    vignette: number;
    vignetteColor: [number, number, number];
    exposure: number;
    saturation: number;
    contrast: number;
    lift: [number, number, number];
    gamma: [number, number, number];
    gain: [number, number, number];
  };
  /** Title backdrop's scrim (CSS background value, portrait then landscape). */
  scrim: [string, string];
  css: string;
}

const PP = '.tc-overlay[data-form-factor="phone-portrait"]';

/* ── a) Stormlit ─────────────────────────────────────────────────────────────────────────────── */
const STORMLIT: Look = {
  id: 'a',
  name: 'Stormlit',
  palette: {
    deepSea: '#0b1a1f',
    slate: '#22363b',
    moss: '#3f6b55',
    tide: '#17484d',
    bone: '#e9dfc4',
    lamp: '#ffb347',
    skyTop: '#0e1c26',
    skyBottom: '#28434c',
    sea: '#123a44',
    grass: '#2f7d5c',
    grassAlt: '#2c7656',
    earth: '#5a6268',
    earthDark: '#3c434b',
    water: '#2aa3b8',
    wall: '#efe3c8',
    roof: '#b8442e',
    stone: '#7e8a8c',
    threat: '#ff5233',
    signal: '#ff6a2b',
    gold: '#f7b538',
    wren: '#ffd23f',
    osric: '#3ee6a8',
    hesper: '#62c2ff',
    panel: '#16262b',
    ink: '#081316',
  },
  units: {},
  light: { ambient: '#5f8fa8', ambientK: 0.72, key: '#ffbe7a', keyK: 1.6 },
  clear: '#0e1c26',
  sky: {
    top: '#1a2d38',
    mid: '#345661',
    horizon: '#8aa39a',
    sea: '#22606c',
    deep: '#1d4f5c',
    shallow: '#2fa3ae',
    cloud: '#12232c',
    cloudLit: '#a7c0bb',
    cover: 0.55,
    cloudK: 0.85,
    glow: '#e8a860',
    glowU: -6,
    glowV: -12,
    glowR: 5,
    glowK: 0.22,
    swell: 0.5,
    sparkles: false,
    lit: 0.04,
    emit: 2.0,
  },
  tint: {
    side: 0.8,
    dry: 0.66,
    dryAlt: 0.62,
    wet: 0.6,
    water: 0.75,
    rock: 0.62,
    wall: 0.7,
    roof: 0.8,
  },
  post: {
    bloom: 0.9,
    vignette: 0.32,
    vignetteColor: [0.0, 0.01, 0.015],
    exposure: 1.05,
    saturation: 1.0,
    contrast: 1.08,
    lift: [0.0, 0.006, 0.01],
    gamma: [1.0, 1.0, 1.0],
    gain: [1.04, 1.0, 0.96],
  },
  scrim: [
    `radial-gradient(ellipse 85% 26% at 50% 50%, rgba(10, 22, 27, 0.66) 0%, rgba(10, 22, 27, 0) 100%),
    linear-gradient(to bottom, rgba(10, 20, 29, 0.9) 0%, rgba(29, 52, 64, 0.55) 40%, rgba(29, 52, 64, 0) 66%),
    linear-gradient(to top, rgba(8, 19, 22, 0.55), rgba(8, 19, 22, 0) 12%)`,
    `radial-gradient(ellipse 60% 40% at 50% 50%, rgba(10, 22, 27, 0.6) 0%, rgba(10, 22, 27, 0) 100%),
    linear-gradient(to bottom, rgba(10, 20, 29, 0.88) 0%, rgba(29, 52, 64, 0.5) 45%, rgba(29, 52, 64, 0) 72%),
    linear-gradient(to top, rgba(8, 19, 22, 0.5), rgba(8, 19, 22, 0) 14%)`,
  ],
  css: `
  --sc-panel: #16262b; --sc-panel-hi: #24393f; --sc-panel-lo: #101c20; --sc-line: #060f12;
  --sc-gold: #f7b538; --sc-gold-hi: #ffd47a; --sc-gold-lo: #a86d12;
  --sc-threat: #ff5233; --sc-threat-lo: #a8301c; --sc-heal: #45d68e; --sc-friend: #4bb3ff;
  --sc-text: #f6f1e4; --sc-soft: #b7cccb; --sc-cream: #f3ead2;
  --sc-wren: #ffd23f; --sc-osric: #3ee6a8; --sc-hesper: #62c2ff;
`,
};

/* ── b) Painted squall ───────────────────────────────────────────────────────────────────────── */
const PAINTED: Look = {
  id: 'b',
  name: 'Painted squall',
  palette: {
    deepSea: '#2a2340',
    slate: '#4a3f5e',
    moss: '#7a9a5a',
    tide: '#3c6f86',
    bone: '#f4e6c8',
    lamp: '#ffbf5e',
    skyTop: '#3b3166',
    skyBottom: '#c98a6a',
    sea: '#3f7f9a',
    grass: '#64a444',
    grassAlt: '#5e9c40',
    earth: '#b07a52',
    earthDark: '#8a5a3c',
    water: '#4fc1d6',
    wall: '#fff1d6',
    roof: '#c9483a',
    stone: '#b3a08c',
    threat: '#ff3d2e',
    gold: '#ffb43a',
    wren: '#ffd22e',
    osric: '#22c98e',
    hesper: '#3fa6ff',
    panel: '#f2e4c4',
    ink: '#2b1d14',
  },
  units: {},
  light: { ambient: '#a89ad8', ambientK: 0.6, key: '#ffc890', keyK: 1.4 },
  clear: '#3b3166',
  sky: {
    top: '#2d2554',
    mid: '#6d4f86',
    horizon: '#f0a86a',
    sea: '#4a6f95',
    deep: '#3a4f7e',
    shallow: '#58bccd',
    cloud: '#4a3a6e',
    cloudLit: '#f6b98a',
    cover: 0.5,
    cloudK: 0.8,
    glow: '#ffcf7a',
    glowU: 6,
    glowV: -10,
    glowR: 7,
    glowK: 0.55,
    swell: 0.35,
    sparkles: false,
    lit: 0.04,
    emit: 0.8,
  },
  tint: {
    side: 0.78,
    dry: 0.62,
    dryAlt: 0.6,
    wet: 0.56,
    water: 0.72,
    rock: 0.62,
    wall: 0.66,
    roof: 0.76,
  },
  post: {
    bloom: 0.8,
    vignette: 0.28,
    vignetteColor: [0.05, 0.02, 0.05],
    exposure: 1.0,
    saturation: 1.12,
    contrast: 1.02,
    lift: [0.012, 0.004, 0.016],
    gamma: [1.0, 1.0, 1.0],
    gain: [1.05, 1.0, 0.94],
  },
  scrim: [
    `radial-gradient(ellipse 85% 26% at 50% 50%, rgba(43, 29, 20, 0.35) 0%, rgba(43, 29, 20, 0) 100%),
    linear-gradient(to bottom, rgba(45, 37, 84, 0.85) 0%, rgba(109, 79, 134, 0.5) 40%, rgba(240, 168, 106, 0) 66%),
    linear-gradient(to top, rgba(43, 29, 20, 0.4), rgba(43, 29, 20, 0) 10%)`,
    `radial-gradient(ellipse 60% 40% at 50% 50%, rgba(43, 29, 20, 0.35) 0%, rgba(43, 29, 20, 0) 100%),
    linear-gradient(to bottom, rgba(45, 37, 84, 0.82) 0%, rgba(109, 79, 134, 0.5) 45%, rgba(240, 168, 106, 0) 72%),
    linear-gradient(to top, rgba(43, 29, 20, 0.4), rgba(43, 29, 20, 0) 14%)`,
  ],
  css: `
  --sc-panel: #f2e4c4; --sc-panel-hi: #fcf3dc; --sc-panel-lo: #e2cfa6; --sc-line: #2b1d14;
  --sc-gold: #ffb43a; --sc-gold-hi: #ffd37a; --sc-gold-lo: #b06a10;
  --sc-threat: #d8382a; --sc-threat-lo: #8e2015; --sc-heal: #1f9a5c; --sc-friend: #1d78d6;
  --sc-text: #2b1d14; --sc-soft: #5c4634; --sc-cream: #fff8e8;
  --sc-wren: #ffd22e; --sc-osric: #22c98e; --sc-hesper: #3fa6ff;
`,
};

/* ── c) Sunbreak ─────────────────────────────────────────────────────────────────────────────── */
const SUNBREAK: Look = {
  id: 'c',
  name: 'Sunbreak',
  palette: {
    deepSea: '#14203a',
    slate: '#2c3a58',
    moss: '#5f9a4e',
    tide: '#1f6f86',
    bone: '#fff2d6',
    lamp: '#ffd27a',
    skyTop: '#26314f',
    skyBottom: '#ffb877',
    sea: '#1d8fb0',
    grass: '#66a84f',
    grassAlt: '#60a04a',
    earth: '#a8794e',
    earthDark: '#7d5636',
    water: '#46d0e6',
    wall: '#fff6e2',
    roof: '#e0533f',
    stone: '#a9a39a',
    threat: '#ff3b5c',
    signal: '#ff5a3a',
    gold: '#ffc23d',
    wren: '#ffd43b',
    osric: '#2fe0a0',
    hesper: '#58b8ff',
    panel: '#1e2a48',
    ink: '#101830',
  },
  units: {},
  light: { ambient: '#8fa6d6', ambientK: 0.6, key: '#ffdcaa', keyK: 1.55 },
  clear: '#26314f',
  sky: {
    top: '#1c2440',
    mid: '#4e5a88',
    horizon: '#ffcf96',
    sea: '#1f7ea2',
    deep: '#174a74',
    shallow: '#45d2e2',
    cloud: '#56628c',
    cloudLit: '#ffe2bc',
    cover: 0.62,
    cloudK: 0.92,
    glow: '#fff0c0',
    glowU: 0,
    glowV: -11,
    glowR: 5,
    glowK: 0.8,
    swell: 0.45,
    sparkles: false,
    lit: 0.04,
    emit: 0.8,
  },
  tint: {
    side: 0.8,
    dry: 0.62,
    dryAlt: 0.6,
    wet: 0.56,
    water: 0.72,
    rock: 0.64,
    wall: 0.66,
    roof: 0.76,
  },
  post: {
    bloom: 0.85,
    vignette: 0.32,
    vignetteColor: [0.01, 0.012, 0.04],
    exposure: 1.02,
    saturation: 1.06,
    contrast: 1.06,
    lift: [0.0, 0.004, 0.012],
    gamma: [1.0, 1.0, 1.0],
    gain: [1.04, 1.0, 0.96],
  },
  scrim: [
    `radial-gradient(ellipse 85% 26% at 50% 50%, rgba(16, 24, 48, 0.6) 0%, rgba(16, 24, 48, 0) 100%),
    linear-gradient(to bottom, rgba(28, 36, 64, 0.9) 0%, rgba(70, 80, 122, 0.5) 40%, rgba(255, 197, 138, 0) 66%),
    linear-gradient(to top, rgba(16, 24, 48, 0.45), rgba(16, 24, 48, 0) 10%)`,
    `radial-gradient(ellipse 60% 40% at 50% 50%, rgba(16, 24, 48, 0.55) 0%, rgba(16, 24, 48, 0) 100%),
    linear-gradient(to bottom, rgba(28, 36, 64, 0.88) 0%, rgba(70, 80, 122, 0.5) 45%, rgba(255, 197, 138, 0) 72%),
    linear-gradient(to top, rgba(16, 24, 48, 0.45), rgba(16, 24, 48, 0) 14%)`,
  ],
  css: `
  --sc-panel: #1e2a48; --sc-panel-hi: #2e3d66; --sc-panel-lo: #172038; --sc-line: #0e1428;
  --sc-gold: #ffc23d; --sc-gold-hi: #ffe08a; --sc-gold-lo: #c47a12;
  --sc-threat: #ff3b5c; --sc-threat-lo: #a81c3a; --sc-heal: #3fdc8e; --sc-friend: #4aa8ff;
  --sc-text: #ffffff; --sc-soft: #d2dbf2; --sc-cream: #fff6e2;
  --sc-wren: #ffd43b; --sc-osric: #2fe0a0; --sc-hesper: #58b8ff;
`,
};

/** Panel restyles that go beyond tokens, per look (appended after the tokens rule). */
const RESTYLE: Record<LookId, string> = {
  // Storm glass: translucent slate with a cool hairline and one warm accent (the gold).
  a: `
body .sw-run { background: linear-gradient(180deg, #152731 0%, #22404a 50%, #2f5560 100%); }
body .sw-run__detail, body .sw-run__pick, body .sw-run__card, body .sw-run__chip {
  background: linear-gradient(180deg, rgba(40, 62, 68, 0.95) 0%, rgba(20, 36, 41, 0.95) 60%); border-color: #060f12; }
.sw-card { background: linear-gradient(180deg, rgba(40, 62, 68, 0.94) 0%, rgba(20, 36, 41, 0.94) 60%, rgba(16, 28, 32, 0.95) 100%);
  border-color: var(--sc-line); box-shadow: inset 0 0 0 1px rgba(150, 200, 200, 0.16), inset 0 2px 0 rgba(200, 235, 230, 0.12), 0 3px 0 rgba(0, 0, 0, 0.5); }
.sw-hb { background: linear-gradient(180deg, #2a4248 0%, #1b2d32 100%);
  box-shadow: inset 0 0 0 1px rgba(150, 200, 200, 0.16), inset 0 2px 0 rgba(200, 235, 230, 0.14), 0 4px 0 var(--sc-line); }
.sw-hud .sw-hb:disabled { color: rgba(183, 204, 203, 0.5); }
.sw-hb.sw-hb--primary, .sw-btn { background: linear-gradient(180deg, #ffd47a 0%, #f7b538 55%, #e89a22 100%); }
.sw-title__rule { background: #f7b538 !important; }
.sw-title__name { -webkit-text-stroke-color: #060f12 !important; text-shadow: 0 6px 0 #060f12, 0 0 28px rgba(255, 179, 71, 0.35) !important; }
.sw-title__ask, .sw-title .sw-disc-entry { background: #16262b !important; }
`,
  // Parchment and ink: cream panels, ink outlines and words, an amber primary.
  b: `
body .sw-run { background: linear-gradient(180deg, #2d2554 0%, #6d4f86 50%, #d99a72 100%); }
body .sw-run__detail, body .sw-run__pick, body .sw-run__card, body .sw-run__chip {
  background: linear-gradient(180deg, #fcf3dc 0%, #f2e4c4 45%, #ead9b4 100%); border-color: #2b1d14; color: #2b1d14; }
body .sw-run__pick *, body .sw-run__card *, body .sw-run__detail * { color: #2b1d14 !important; }
body .sw-run__pick .sw-run__uicon { color: #2b1d14; }
.sw-card { background: linear-gradient(180deg, #fcf3dc 0%, #f2e4c4 45%, #ead9b4 100%);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.7), inset 0 -2px 0 rgba(120, 80, 40, 0.12), 0 3px 0 rgba(43, 29, 20, 0.45); }
.sw-hb { background: linear-gradient(180deg, #fcf3dc 0%, #ecdcb8 100%); color: var(--sc-text);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.7), 0 4px 0 var(--sc-line); }
.sw-hud .sw-hb:disabled { background: #e2cfa6; color: rgba(43, 29, 20, 0.5); }
.sw-glass__num, .sw-turn__text { text-shadow: none; }
.sw-glass__mark { background: rgba(43, 29, 20, 0.22); }
.sw-wcard__name { color: var(--sc-text); text-shadow: none; }
.sw-wcard { border-left: 6px solid var(--sc-hero); }
.sw-pip { background: rgba(43, 29, 20, 0.2); }
.sw-hb.sw-hb--warn { color: #fff; }
.sw-title__ask, .sw-title .sw-disc-entry { background: #f2e4c4 !important; color: #2b1d14 !important; }
.sw-title .sw-btn.sw-btn--quiet, .sw-title .sw-hb { color: #2b1d14; }
.sw-title__rule { background: #ffb43a !important; }
body .sw-turn { --sc-text: #fff8e8; --sc-soft: #fff1d6; }
body .sw-turn .sw-hb { --sc-text: #2b1d14; color: #2b1d14; }
body .sw-turn__text { text-shadow: 0 2px 0 #2b1d14, 0 0 8px #2b1d14 !important; }
.sw-alm__band { color: #8a4a00; }
`,
  // Sunbreak: chunky dusk-blue panels, a warm sunlit top edge, peach-gold primary.
  c: `
body .sw-run { background: linear-gradient(180deg, #1c2440 0%, #46507a 55%, #f0b07e 100%); }
body .sw-run__detail, body .sw-run__pick, body .sw-run__card, body .sw-run__chip {
  background: linear-gradient(180deg, #34446f 0%, #1e2a48 40%, #1a2440 100%); }
.sw-card { background: linear-gradient(180deg, #34446f 0%, #1e2a48 40%, #1a2440 100%);
  box-shadow: inset 0 2px 0 rgba(255, 214, 160, 0.28), 0 3px 0 rgba(10, 14, 28, 0.55); }
.sw-hb { box-shadow: inset 0 2px 0 rgba(255, 214, 160, 0.3), 0 4px 0 var(--sc-line); }
.sw-hb.sw-hb--primary, .sw-btn { background: linear-gradient(180deg, #ffe08a 0%, #ffc23d 50%, #ff9f3a 100%); }
`,
};

for (const id of ['a', 'b', 'c'] as const) {
  RESTYLE[id] += `body .sw-run__pick { border-top: 6px solid var(--sw-wright, var(--sc-gold)); }\n`;
}

const LOOKS: Record<LookId, Look> = { a: STORMLIT, b: PAINTED, c: SUNBREAK };

function readLook(): Look | null {
  // game/ is also typechecked without vite types (tsconfig.rules.json).
  if (!(import.meta as { env?: { DEV?: boolean } }).env?.DEV) return null;
  if (typeof location === 'undefined') return null;
  const id = new URLSearchParams(location.search).get('look');
  return id === 'a' || id === 'b' || id === 'c' ? LOOKS[id] : null;
}

/** The look in force: null is today's default (every consumer keeps its own constants). */
export const LOOK: Look | null = readLook();

/** A palette with the look's overrides over it (the same object type; the default is untouched). */
export function withLook<T extends Record<string, string>>(base: T, part: 'palette' | 'units'): T {
  if (!LOOK) return base;
  return { ...base, ...LOOK[part] } as T;
}

/** The look's HUD CSS: tokens on the overlay roots, its restyle, and the title scrim. */
export function lookCss(): string {
  if (!LOOK) return '';
  const [portrait, landscape] = LOOK.scrim;
  return `
.tc-overlay, .tc-panel.sw-panel-host, #app { ${LOOK.css} }
${RESTYLE[LOOK.id]}
body .sw-title-art__scrim { background: ${landscape}; }
@media (orientation: portrait) { body .sw-title-art__scrim { background: ${portrait}; } }
body .sw-title-art__veil { background: ${LOOK.clear}; }
${PP} .sw-hud { --sc-look: ${LOOK.id}; }
`;
}

/**
 * Dev only: install the look's CSS and keep it the head's last sheet, so it wins over the HUD,
 * carnival and title sheets that later scenes append.
 */
function installLookCss(): void {
  if (!LOOK || typeof document === 'undefined') return;
  const el = document.createElement('style');
  el.id = 'sw-look-style';
  el.textContent = lookCss();
  const head = document.head;
  head.append(el);
  new MutationObserver(() => {
    if (head.lastElementChild !== el) head.append(el);
  }).observe(head, { childList: true });
  document.documentElement.dataset.look = LOOK.id;
}
installLookCss();

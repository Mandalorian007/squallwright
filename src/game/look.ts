/**
 * The look (wave 7): "Stormlit", the one colour mood of the game. A diorama in a storm: a teal
 * and slate sky with cloud bands, a warm lantern glow, wet deep greens, a warm key light against
 * a cool fill. Data only:
 *
 *   palette  overrides for game/palette.ts PALETTE (the HUD shell, the board, the overlays)
 *   units    overrides for the unit material tones (render/units/colors.ts UNIT_HEX)
 *   light    the board's ambient fill and key light
 *   sky      the backdrop plane's paint: a layered storm sky with cloud bands over the sea
 *   tint     how hard each board material's tint is driven (linear scale on the palette hex)
 *   post     bloom / vignette / grade over the board
 *   css      the HUD token set (--sc-*) and panel restyle (HUD side owned by the HUD lane)
 */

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

/* ── a) Stormlit ─────────────────────────────────────────────────────────────────────────────── */
const STORMLIT: Look = {
  name: 'Stormlit',
  palette: {
    slate: '#22363b',
    moss: '#3f6b55',
    tide: '#17484d',
    bone: '#e9dfc4',
    skyTop: '#0e1c26',
    skyBottom: '#28434c',
    sea: '#123a44',
    grass: '#26705c',
    grassAlt: '#246a55',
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
    top: '#172a35',
    mid: '#345661',
    horizon: '#6f9696',
    sea: '#276c79',
    deep: '#235c6a',
    shallow: '#2fa3ae',
    cloud: '#0f1f27',
    cloudLit: '#9fbcbc',
    cover: 0.55,
    cloudK: 0.95,
    glow: '#e8a860',
    glowU: -6,
    glowV: -12,
    glowR: 5,
    glowK: 0.14,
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
    vignette: 0.27,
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

/** Panel restyles that go beyond tokens, per look (appended after the tokens rule). */
/** Panel restyles that go beyond tokens (appended after the tokens rule). Storm glass: translucent
 * slate with a cool hairline and one warm accent (the gold). */
const RESTYLE = `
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
body .sw-run__pick { border-top: 6px solid var(--sw-wright, var(--sc-gold)); }
`;

/** The look in force: Stormlit is the one look (wave 7). */
export const LOOK: Look = STORMLIT;

/** A palette with the look's overrides over it (the same object type; the default is untouched). */
export function withLook<T extends Record<string, string>>(base: T, part: 'palette' | 'units'): T {
  return { ...base, ...LOOK[part] } as T;
}

/** The look's HUD CSS: tokens on the overlay roots, its restyle, and the title scrim. */
export function lookCss(): string {
  const [portrait, landscape] = LOOK.scrim;
  return `
.tc-overlay, .tc-panel.sw-panel-host, #app { ${LOOK.css} }
${RESTYLE}
body .sw-title-art__scrim { background: ${landscape}; }
@media (orientation: portrait) { body .sw-title-art__scrim { background: ${portrait}; } }
body .sw-title-art__veil { background: ${LOOK.clear}; }
`;
}

/**
 * Install the look's CSS and keep it the head's last sheet, so it wins over the HUD,
 * carnival and title sheets that later scenes append.
 */
function installLookCss(): void {
  if (typeof document === 'undefined') return;
  const el = document.createElement('style');
  el.id = 'sw-look-style';
  el.textContent = lookCss();
  const head = document.head;
  head.append(el);
  new MutationObserver(() => {
    if (head.lastElementChild !== el) head.append(el);
  }).observe(head, { childList: true });
}
installLookCss();

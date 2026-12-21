/**
 * The HUD's one token file (wave 7, hud7): "Stormlit" storm-glass. Every DOM screen (battle HUD,
 * panels, title, run screens, intro cards, fallback card) reads these, as `--sc-*` CSS variables
 * or, where a sheet is built before any variable is in scope, as the `HUD` constants.
 *
 * The values are look a's (game/look.ts, docs/research/artdir7-looks.md): dark translucent slate
 * with a cool rim and a soft inner glow, bone words, and ONE warm lantern gold for the primary
 * action and the selection. Hero colours stay on the hero chips; threat red stays red.
 *
 * Contrast (WCAG, over the panel's lightest stop #24393f): text 10.3:1, soft 7.3:1, gold 6.7:1;
 * ink on gold 10.1:1. hud-tokens.test.ts pins all of them at 4.5:1 or better.
 */
export const HUD = {
  /** Slate glass, solid stops (a panel's top, middle and foot). */
  panelHi: '#24393f',
  panel: '#16262b',
  panelLo: '#101c20',
  /** The outline under icons and the dark edge of every panel. */
  line: '#060f12',
  /** The lantern: the one warm accent (primary button, selection, "good" news). */
  gold: '#f7b538',
  goldHi: '#ffd889',
  goldLo: '#8a5612',
  /** Words on gold. */
  ink: '#1d1407',
  threat: '#ff5233',
  threatLo: '#a8301c',
  heal: '#45d68e',
  friend: '#4bb3ff',
  /** Bone: the words. */
  text: '#f3ecdc',
  soft: '#b9cdca',
  cream: '#f3ead2',
  wren: '#ffd23f',
  osric: '#3ee6a8',
  hesper: '#62c2ff',
  /** The cool rim on glass (a 1 px hairline inside the dark edge). */
  rim: 'rgba(156, 214, 214, 0.26)',
  /** The portraits' cloak and hat: storm slate, not navy. */
  cloak: '#2a4049',
  hat: '#365560',
  /** Modal backdrop. */
  scrim: 'rgba(5, 12, 15, 0.74)',
} as const;

/** The glass fill: translucent slate, a touch lighter at the top. */
export const GLASS_BG =
  'linear-gradient(180deg, rgba(44, 68, 74, 0.92) 0%, rgba(24, 40, 45, 0.9) 46%, rgba(16, 28, 32, 0.92) 100%)';
/** A modal panel's glass: the same, near opaque (its words sit over a busy board). */
export const GLASS_BG_SOLID =
  'linear-gradient(180deg, rgba(42, 66, 72, 0.97) 0%, rgba(22, 38, 43, 0.97) 30%, rgba(15, 27, 31, 0.98) 100%)';
/** The glass edge: cool rim, top sheen, soft inner glow, then a short dark lip and a soft drop. */
export const GLASS_SHADOW = `inset 0 0 0 1px ${HUD.rim}, inset 0 1px 0 rgba(225, 245, 240, 0.2), inset 0 0 16px rgba(120, 190, 195, 0.1), 0 3px 0 rgba(2, 8, 10, 0.6), 0 8px 18px rgba(0, 0, 0, 0.28)`;
/** The lantern button: warm gold with a lit top and a low amber glow. */
export const GOLD_BG = `linear-gradient(180deg, ${HUD.goldHi} 0%, ${HUD.gold} 52%, #e39a2c 100%)`;
export const GOLD_SHADOW = `inset 0 2px 0 rgba(255, 246, 220, 0.6), inset 0 -3px 6px rgba(150, 80, 10, 0.25), 0 4px 0 ${HUD.goldLo}, 0 4px 0 3px ${HUD.line}, 0 0 20px rgba(255, 170, 60, 0.3)`;
export const GOLD_SHADOW_DOWN = `inset 0 2px 0 rgba(255, 246, 220, 0.5), 0 1px 0 ${HUD.goldLo}, 0 0 14px rgba(255, 170, 60, 0.25)`;

/** The token set as CSS custom properties, for any rule's root. */
export const HUD_VARS = `
  --sc-panel: ${HUD.panel};
  --sc-panel-hi: ${HUD.panelHi};
  --sc-panel-lo: ${HUD.panelLo};
  --sc-line: ${HUD.line};
  --sc-gold: ${HUD.gold};
  --sc-gold-hi: ${HUD.goldHi};
  --sc-gold-lo: ${HUD.goldLo};
  --sc-ink: ${HUD.ink};
  --sc-threat: ${HUD.threat};
  --sc-threat-lo: ${HUD.threatLo};
  --sc-heal: ${HUD.heal};
  --sc-friend: ${HUD.friend};
  --sc-text: ${HUD.text};
  --sc-soft: ${HUD.soft};
  --sc-cream: ${HUD.cream};
  --sc-wren: ${HUD.wren};
  --sc-osric: ${HUD.osric};
  --sc-hesper: ${HUD.hesper};
  --sc-rim: ${HUD.rim};
  --sc-cloak: ${HUD.cloak};
  --sc-hat: ${HUD.hat};
  --sc-scrim: ${HUD.scrim};
  --sc-glass: ${GLASS_BG};
  --sc-glass-solid: ${GLASS_BG_SOLID};
  --sc-glass-shadow: ${GLASS_SHADOW};
  --sc-gold-bg: ${GOLD_BG};
  --sc-gold-shadow: ${GOLD_SHADOW};
  --sc-gold-shadow-down: ${GOLD_SHADOW_DOWN};
  --sc-radius: 14px;
  --sc-font: var(--sw-font-display);
`;

/** Where the tokens live: the document root, the HUD overlay, engine panels and the shell. */
export const HUD_ROOTS = ':root, .tc-overlay, .tc-panel.sw-panel-host, #app';

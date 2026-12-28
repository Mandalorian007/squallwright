/**
 * The shell's look: the overlay theme (game palette, D-002), the CSS vars other lanes read, the
 * title and placeholder screens, and the engine's unsupported-WebGPU screen restyled in the
 * palette (its words and browser list stay the engine's).
 *
 * CSS vars for other lanes, on the overlay root and on `#app`:
 *   --sw-font-display, --sw-font-body   the bundled faces (game/fonts.ts)
 *   --sw-<palette name>                 each palette colour, e.g. --sw-deep-sea, --sw-lamp
 *
 * And on `:root` (so any element can read them), the safe-area insets (D-012), CSS px:
 *   --sw-safe-top, --sw-safe-right, --sw-safe-bottom, --sw-safe-left
 * These follow `env(safe-area-inset-*)`, or the engine's `--tc-safe-*` when set (emulation in
 * tests). Pad HUD edges with them: `padding-left: max(12px, var(--sw-safe-left))`.
 * game/mobile.ts gives the same numbers to TS, with the orientation and a resize hook.
 */
import type { ThemeOverrides } from '@thunderclap-engine/engine/ui';
import { FONT_BODY, FONT_DISPLAY } from './fonts';
import { PALETTE } from './palette';

const P = PALETTE;
/** Bone at 72%: secondary text, from the palette rather than a twelfth colour. */
const MUTED = 'rgba(221, 210, 179, 0.72)';

export const THEME: ThemeOverrides = {
  fontDisplay: FONT_DISPLAY,
  fontBody: FONT_BODY,
  fontUi: FONT_DISPLAY,
  colorBg: P.deepSea,
  colorSurface: P.slate,
  colorSurfaceAlt: P.tide,
  colorBorder: P.moss,
  colorText: P.bone,
  colorTextMuted: MUTED,
  colorAccent: P.lamp,
  colorAccentText: P.outline,
  colorFocus: P.whitewash,
  colorBackdrop: 'rgba(9, 18, 19, 0.72)',
  colorInfo: P.rime,
  colorSuccess: P.moss,
  colorWarn: P.lamp,
  colorDanger: P.signal,
};

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const VARS = [
  `--sw-font-display: ${FONT_DISPLAY};`,
  `--sw-font-body: ${FONT_BODY};`,
  ...Object.entries(P).map(([k, v]) => `--sw-${kebab(k)}: ${v};`),
].join('\n  ');

/**
 * The engine's unsupported and device-lost screens (`.engine-msg`, platform/screens.ts), in the
 * palette. `#app` makes these win over the engine's sheet, which it injects later.
 */
const ENGINE_MSG_CSS = `
#app .engine-msg {
  background: radial-gradient(ellipse at 50% 35%, ${P.tide} 0%, ${P.deepSea} 72%);
  font-family: ${FONT_BODY};
  color: ${P.bone};
}
#app .engine-msg__card {
  background: ${P.deepSea};
  border: 1px solid ${P.moss};
  border-radius: 4px;
  box-shadow: 0 0 0 4px ${P.outline}, 0 0 0 5px ${P.slate}, 0 20px 60px #000a;
}
#app .engine-msg__eyebrow {
  font-family: ${FONT_DISPLAY};
  font-weight: 700;
  font-size: 14px;
  color: ${P.lamp};
}
#app .engine-msg__heading {
  font-family: ${FONT_DISPLAY};
  font-weight: 900;
  font-size: 34px;
  letter-spacing: 0.02em;
  color: ${P.whitewash};
  text-shadow: none;
}
#app .engine-msg__small { color: ${MUTED}; }
#app .engine-msg__btn {
  font-family: ${FONT_DISPLAY};
  font-weight: 700;
  min-height: 44px;
  color: ${P.outline};
  background: ${P.lamp};
  border: 1px solid ${P.outline};
  border-radius: 3px;
}
#app .engine-msg__btn:focus-visible { outline: 2px solid ${P.whitewash}; }
@media (max-height: 520px), (max-width: 600px) {
  #app .engine-msg__heading { font-size: 26px; }
}
`;

/** The insets as CSS vars; `--tc-safe-*` overrides (the engine's emulation hook) win. */
const SAFE_VARS = (['top', 'right', 'bottom', 'left'] as const)
  .map((side) => `--sw-safe-${side}: var(--tc-safe-${side}, env(safe-area-inset-${side}, 0px));`)
  .join('\n  ');

const SHELL_CSS = `
:root {
  ${SAFE_VARS}
}
html, body { background: ${P.deepSea}; }
#app, .tc-overlay {
  ${VARS}
}
.sw-screen {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: clamp(8px, 2.2vmin, 24px);
  padding: clamp(12px, 4vmin, 48px);
  padding-top: max(clamp(12px, 4vmin, 48px), var(--sw-safe-top));
  padding-right: max(clamp(12px, 4vmin, 48px), var(--sw-safe-right));
  padding-bottom: max(clamp(12px, 4vmin, 48px), var(--sw-safe-bottom));
  padding-left: max(clamp(12px, 4vmin, 48px), var(--sw-safe-left));
  box-sizing: border-box;
  text-align: center;
  color: ${P.bone};
  font-family: ${FONT_BODY};
  pointer-events: none;
}
.sw-screen button { pointer-events: auto; }
/* title36 (panel23k-b #1): the screens and the panel stack share the panels layer, and a panel's
   host was z auto, so any decoration a screen lifts with a z-index (the title's 🔥 streak badge,
   z 1) drew over How to play, Settings, Records and Battles. An open panel sits above every
   screen's own lifts (they stay under 10); the full-screen cards (intro, story) still sit above. */
.tc-layer > .tc-panel-host { z-index: 10; }
.sw-title__name {
  margin: 0;
  font-family: ${FONT_DISPLAY};
  font-weight: 900;
  font-size: clamp(48px, min(17vmin, 15vw), 184px);
  line-height: 0.9;
  letter-spacing: 0.01em;
  text-transform: uppercase;
  color: ${P.whitewash};
}
.sw-title__rule {
  width: clamp(64px, 14vmin, 160px);
  height: 3px;
  background: ${P.lamp};
}
.sw-title__tag {
  margin: 0;
  max-width: 34em;
  font-size: clamp(13px, 2.4vmin, 20px);
  line-height: 1.4;
  color: ${P.bone};
}
.sw-btn {
  min-width: 160px;
  min-height: 48px;
  padding: 0 28px;
  font-family: ${FONT_DISPLAY};
  font-weight: 700;
  font-size: clamp(20px, 3.4vmin, 30px);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${P.outline};
  background: ${P.lamp};
  border: 2px solid ${P.outline};
  border-radius: 3px;
  cursor: pointer;
  touch-action: manipulation;
}
/* Hover only where there is one: a tap must not leave the button lit (D-012). */
@media (hover: hover) {
  .sw-btn:hover { background: ${P.charge}; }
}
.sw-btn:active { background: ${P.charge}; transform: translateY(1px); }
.sw-btn:focus-visible { outline: 2px solid ${P.whitewash}; outline-offset: 3px; }
.sw-title__version {
  position: absolute;
  right: max(clamp(8px, 2vmin, 20px), var(--sw-safe-right));
  bottom: max(clamp(6px, 1.6vmin, 16px), var(--sw-safe-bottom));
  margin: 0;
  font-size: 12px;
  color: ${MUTED};
}
.sw-battle__label {
  margin: 0;
  font-family: ${FONT_DISPLAY};
  font-weight: 700;
  font-size: clamp(24px, 6vmin, 56px);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${P.bone};
}
.sw-battle__note { margin: 0; font-size: 14px; color: ${MUTED}; }
`;

const STYLE_ID = 'sw-shell-style';

/** The shell's sheet (and the engine screens' palette), once per document. */
export function ensureShellStyles(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = SHELL_CSS + ENGINE_MSG_CSS;
  doc.head.append(style);
}

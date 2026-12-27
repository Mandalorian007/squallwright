/**
 * a11y23 (panel23 P6, fix #1): the colour-blind palette. The threat crimson (#e8323c) goes olive
 * under deuteranopia and protanopia, the same olive as Wren's gold, the grass and the roofs. The
 * setting moves every threat mark (the board's hit tiles, attack lines and house targets, the
 * DOM threat badges, the HUD's threat chips) to a vivid magenta, which both dichromacies see as a
 * strong blue: well off the board's yellows, darker and more saturated than Hesper's sky blue and
 * the Drowned's grey lavender. The hit tiles keep their dark hatching in either mode (the shape
 * cue that needs no hue, D-032).
 *
 * Module state like the motion choice (motion.ts): set by game/settings.ts at boot and on each
 * change; the renderer listens (`onColourBlind`) and repaints its marks in place. The CSS side is
 * one sheet keyed on `:root[data-sw-cb]`, so the HUD follows live with no rebuild.
 */

/** The threat family in each mode: the mark, its dark stripe partner, a deep fill, a light core. */
export interface ThreatHues {
  readonly mark: string;
  readonly stripe: string;
  readonly deep: string;
  readonly core: string;
}

export const THREAT_STD: ThreatHues = {
  mark: '#e8323c',
  stripe: '#a3151f',
  deep: '#c8202c',
  core: '#ffb0b5',
};

export const THREAT_CB: ThreatHues = {
  mark: '#e040fb',
  stripe: '#7b1fa2',
  deep: '#9c27b0',
  core: '#f6c8ff',
};

let on = false;
const subs = new Set<(on: boolean) => void>();

/** Whether the colour-blind palette is on. */
export function colourBlind(): boolean {
  return on;
}

/** The threat hues in force. */
export function threatHues(): ThreatHues {
  return on ? THREAT_CB : THREAT_STD;
}

/** Call `fn` whenever the setting flips. Returns the unsubscribe. */
export function onColourBlind(fn: (on: boolean) => void): () => void {
  subs.add(fn);
  return () => subs.delete(fn);
}

const STYLE_ID = 'sw-cb-style';
const R = ':root[data-sw-cb]';
const C = THREAT_CB;

/**
 * The CSS overrides. The HUD tokens are declared on several roots (hud-tokens HUD_ROOTS), so the
 * override names each under the marked root to win on specificity.
 */
export const CB_CSS = `
${R}, ${R} .tc-overlay, ${R} .tc-panel.sw-panel-host, ${R} #app {
  --sc-threat: ${C.mark}; --sc-threat-lo: ${C.deep}; --sw-threat: ${C.mark}; }
${R} .sw-bdg--threat:not(.sw-bdg--stopped)::before {
  background: repeating-linear-gradient(45deg, ${C.mark} 0 4px, ${C.stripe} 4px 7px); }
${R} .sw-bdg--threat.sw-bdg--house {
  background: repeating-linear-gradient(45deg, ${C.deep} 0 4px, ${C.stripe} 4px 7px); }
${R} .sw-bdg--hit { background: ${C.deep}; }
${R} .sw-bdg--hit i { color: ${C.deep}; }
${R} .sw-hp i[data-s="risk"], ${R} .sw-hp[data-risk] { border-color: ${C.mark}; }
${R} .sw-hp__loss { color: ${C.mark}; }
${R} .sw-hero-panel[data-tone="danger"] { border-color: ${C.mark}; }
${R} .sw-hero-panel[data-tone="danger"] .sw-hero-panel__chip { background: ${C.deep}; }
`;

/** Turn the palette on or off: the module state, the root mark and the CSS sheet. */
export function setColourBlind(next: boolean, doc: Document | null = null): void {
  if (doc) {
    const root = doc.documentElement;
    if (next) root.dataset.swCb = 'on';
    else delete root.dataset.swCb;
    if (doc.head && !doc.getElementById(STYLE_ID)) {
      const el = doc.createElement('style');
      el.id = STYLE_ID;
      el.textContent = CB_CSS;
      doc.head.append(el);
    }
  }
  if (next === on) return;
  on = next;
  for (const fn of [...subs]) fn(on);
}

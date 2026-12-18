/**
 * Storm Carnival (D-032, docs/research/casual-visual.md): the casual skin over the HUD and its
 * panels. It is one layer, appended after the HUD sheet (styles.ts) so it wins: chunky navy
 * panels with a 3 px outline and a 14 px radius, pressable buttons with a lip, one gold primary
 * per screen, a 14 px text floor and big hero numerals.
 *
 * The tokens are `--sc-*`, set here on the overlay and the panels; the shell's `--sw-*` palette
 * (game/palette, world lane) is untouched.
 */

const PL = '.tc-overlay[data-form-factor="phone-landscape"]';
const PP = '.tc-overlay[data-form-factor="phone-portrait"]';

/** A heart, as a mask for the glass marks (hearts, D-032). */
const HEART =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 21.3C5.6 16.3 1.5 12.8 1.5 8.3 1.5 5.1 4 2.7 7 2.7c2 0 3.8 1 5 2.6 1.2-1.6 3-2.6 5-2.6 3 0 5.5 2.4 5.5 5.6 0 4.5-4.1 8-10.5 13z'/%3E%3C/svg%3E\")";

export const TOKENS = `
  --sc-panel: #1f2a44;
  --sc-panel-hi: #2f3e66;
  --sc-panel-lo: #18213a;
  --sc-line: #141a2e;
  --sc-gold: #ffc83d;
  --sc-gold-hi: #ffe07a;
  --sc-gold-lo: #c98a12;
  --sc-threat: #ff4d3a;
  --sc-threat-lo: #b42a1d;
  --sc-heal: #4fd18b;
  --sc-friend: #3aa0ff;
  --sc-text: #ffffff;
  --sc-soft: #c9d4f2;
  --sc-cream: #fff6dc;
  --sc-wren: #ffcf33;
  --sc-osric: #38d39f;
  --sc-hesper: #5ab8ff;
  --sc-radius: 14px;
  --sc-font: var(--sw-font-display);
`;

export const CARNIVAL_CSS = `
.tc-overlay, .tc-panel.sw-panel-host, #app { ${TOKENS} }

/* ---- Icons (glyphs.ts iconSvg): filled, with a dark outline drawn under the fill ---- */
.sw-ico { width: 22px; height: 22px; flex: none; fill: currentColor; stroke: var(--sc-line);
  stroke-width: 1.6; stroke-linejoin: round; stroke-linecap: round; paint-order: stroke; overflow: visible; }
.sw-ico [data-line] { fill: none; stroke: currentColor; stroke-width: 2.4; }
.sw-hb .sw-ico { width: 22px; height: 22px; fill: currentColor; stroke: var(--sc-line); stroke-width: 1.6; }
.sw-hb .sw-ico [data-line] { fill: none; stroke: currentColor; stroke-width: 2.4; }

/* ---- Panels: navy, 14 px radius, 3 px outline, a bevel on top ---- */
.sw-card { background: linear-gradient(180deg, var(--sc-panel-hi) 0%, var(--sc-panel) 38%, var(--sc-panel) 100%);
  border: 3px solid var(--sc-line); border-radius: var(--sc-radius);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.12), 0 3px 0 rgba(10, 14, 28, 0.55); color: var(--sc-text); }
.sw-hud { color: var(--sc-text); }
.sw-label { color: var(--sc-soft); letter-spacing: 0.04em; }
.sw-muted { color: var(--sc-soft); }

/* ---- Buttons: chunky, a 4 px lip, a press drops 3 px ---- */
.sw-hud .sw-hb, .sw-panel .sw-hb { font-family: var(--sc-font); font-weight: 800; }
.sw-hb { border: 3px solid var(--sc-line); border-radius: 12px; background: var(--sc-panel-hi); color: var(--sc-text);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.18), 0 4px 0 var(--sc-line);
  font-family: var(--sc-font); font-weight: 800; letter-spacing: 0.02em;
  transition: transform 0.06s ease-out, box-shadow 0.06s ease-out; margin-bottom: 4px; }
.sw-hb:active:not(:disabled) { transform: translateY(3px); border-color: var(--sc-line);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.18), 0 1px 0 var(--sc-line); }
.sw-hb:disabled { opacity: 0.45; box-shadow: 0 2px 0 var(--sc-line); }
/* An off HUD button stays solid: at 45 % the board's rain and fences showed through it as stray
   grey bars (uxa11y #15). Its words and icon dim instead. */
.sw-hud .sw-hb:disabled { opacity: 1; background: var(--sc-panel-lo); color: rgba(201, 212, 242, 0.42); }
.sw-hud .sw-hb:disabled .sw-ico { opacity: 0.42; }
.sw-hb[aria-pressed="true"] { border-color: var(--sc-line); box-shadow: inset 0 0 0 3px var(--sc-gold), 0 4px 0 var(--sc-line); }
.sw-hb--ghost { background: var(--sc-panel); border-color: var(--sc-line); }
/* The one gold button on a screen. */
.sw-hb.sw-hb--primary { background: linear-gradient(180deg, var(--sc-gold-hi) 0%, var(--sc-gold) 55%, #f5b52a 100%);
  color: var(--sc-line); border-color: var(--sc-line);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.55), 0 4px 0 var(--sc-gold-lo), 0 4px 0 3px var(--sc-line); }
.sw-hb.sw-hb--primary:active:not(:disabled) { box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.55), 0 1px 0 var(--sc-gold-lo); }
/* A warning End turn: coral, still loud, still one. */
.sw-hb.sw-hb--warn { background: linear-gradient(180deg, #ff8a6e 0%, var(--sc-threat) 60%); color: var(--sc-text);
  border-color: var(--sc-line); text-shadow: 0 2px 0 rgba(20, 26, 46, 0.6);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.35), 0 4px 0 var(--sc-threat-lo), 0 4px 0 3px var(--sc-line); }
.sw-hb:focus-visible, .sw-wcard:focus-visible, .sw-alm:focus-visible { outline: 3px solid var(--sc-text); outline-offset: 2px; }
/* The help lane's "look here" (data-hl): a gold, rounded, breathing glow, never the thin pale
   square that read as a stray focus ring around the ability row (uxa11y #33). */
.sw-hud [data-hl], .sw-hud[data-hl] { outline: 3px solid var(--sc-gold); outline-offset: 0; border-radius: 16px;
  animation: sc-hl 1.4s ease-in-out infinite; }
@keyframes sc-hl { 0%, 100% { outline-color: var(--sc-gold); box-shadow: 0 0 14px rgba(255, 200, 61, 0.5); }
  50% { outline-color: rgba(255, 200, 61, 0.4); box-shadow: 0 0 0 rgba(255, 200, 61, 0); } }
/* A row is never a stop of its own (uxa11y #33): only its buttons show focus. */
.sw-abil:focus, .sw-ctl:focus, .sw-units:focus, .sw-end:focus, .sw-abil__row:focus { outline: none; }
.sw-ctl[data-over] .sw-hb, .sw-end__btn[data-over] { opacity: 0.3; }

/* ---- Hearts: the glass ---- */
.sw-glass__heart { color: var(--sc-threat); width: 24px; height: 24px; }
/* No hearts left: the big heart empties too (uxa11y #7). */
.sw-glass[data-empty] .sw-glass__heart { color: rgba(201, 212, 242, 0.35); }
.sw-glass__num { font-family: var(--sc-font); font-weight: 900; color: var(--sc-text);
  text-shadow: 0 2px 0 var(--sc-line); }
.sw-glass__marks { gap: 2px; }
.sw-glass__mark { border: none; border-radius: 0; background: rgba(201, 212, 242, 0.28);
  -webkit-mask: ${HEART} center / contain no-repeat; mask: ${HEART} center / contain no-repeat; }
.sw-glass__mark[data-on] { background: var(--sc-threat); border: none; }
.sw-glass__mark[data-on][data-pending] { border: none; background: var(--sc-gold);
  animation: sc-heart-pending 0.9s steps(1, end) infinite; }
@keyframes sc-heart-pending { 50% { background: rgba(201, 212, 242, 0.28); } }
@keyframes sw-crack { 0% { background: var(--sc-text); transform: scale(1.5); } 100% { background: rgba(201, 212, 242, 0.28); transform: none; } }
@keyframes sw-gain { 0% { transform: scale(0.2); background: var(--sc-heal); } 100% { transform: none; } }

/* ---- Weather chip (the Almanac card) ---- */
.sw-alm { border-left: 3px solid var(--sc-line); }
.sw-alm .sw-glyph { stroke: var(--sc-text); }
.sw-alm__name { color: var(--sc-text); }
.sw-alm__band { color: var(--sc-gold); }
.sw-alm__short, .sw-alm__fx { color: var(--sc-soft); }
.sw-alm__when, .sw-alm__next, .sw-alm__more { color: var(--sc-soft); }
.sw-alm__next { border-top-color: var(--sc-panel-hi); }

/* ---- Turn ---- */
.sw-turn__text { color: var(--sc-text); }
.sw-turn__word { color: var(--sc-soft); }
.sw-turn__btns .sw-hb { border-radius: 50%; padding: 0; width: 44px; height: 44px; min-height: 44px; }

/* ---- Hero buttons (wright cards) ---- */
.sw-wcard { --sc-hero: var(--sw-wright); border-left: 3px solid var(--sc-line); position: relative; }
.sw-wcard[data-wright="wren"] { --sc-hero: var(--sc-wren); }
.sw-wcard[data-wright="osric"] { --sc-hero: var(--sc-osric); }
.sw-wcard[data-wright="hesper"] { --sc-hero: var(--sc-hesper); }
.sw-wcard__name { color: var(--sc-hero); text-shadow: 0 2px 0 var(--sc-line); }
.sw-wcard__role, .sw-wcard__kit { color: var(--sc-soft); }
.sw-wcard__state { color: var(--sc-soft); font-size: 14px; }
.sw-wcard__state[data-ready] { color: var(--sc-text); }
.sw-pip { border: 2px solid var(--sc-line); border-radius: 50%; background: rgba(201, 212, 242, 0.25); }
.sw-pip[data-on] { background: var(--sc-heal); }
.sw-wcard[aria-pressed="true"] { border-color: var(--sc-line); border-left-color: var(--sc-line);
  box-shadow: inset 0 0 0 3px var(--sc-hero), 0 0 0 3px var(--sc-line), 0 0 16px 2px var(--sc-hero); }
.sw-wcard[data-state="done"] { border-left-color: var(--sc-line); filter: saturate(0.25); }
.sw-wcard[data-state="done"] .sw-wcard__name { opacity: 0.75; }
.sw-wcard[data-state="down"] { opacity: 0.45; filter: grayscale(1); }
.sw-wcard[data-next] { animation: sc-ready 1.6s ease-in-out infinite; }
@keyframes sc-ready { 0%, 100% { box-shadow: inset 0 2px 0 rgba(255,255,255,0.12), 0 3px 0 rgba(10,14,28,0.55); }
  50% { box-shadow: inset 0 0 0 2px var(--sc-hero), 0 0 14px 1px var(--sc-hero); } }

/* The portrait: a round face in a hero-colour ring, an HP badge, a tick once done. */
.sw-wcard__face { display: none; position: relative; flex: none; width: 52px; height: 52px; border-radius: 50%;
  background: var(--sc-hero); border: 3px solid var(--sc-line); box-shadow: inset 0 -3px 0 rgba(0,0,0,0.18); }
.sw-face { width: 100%; height: 100%; border-radius: 50%; display: block; }
.sw-face__bg { fill: var(--sc-hero); }
.sw-face__glow { fill: rgba(255, 255, 255, 0.35); }
.sw-face__cloak { fill: #2a3561; stroke: var(--sc-line); stroke-width: 1.5; }
.sw-face__skin { fill: #ffd7b0; stroke: var(--sc-line); stroke-width: 1.5; }
.sw-face__eye { fill: var(--sc-line); }
.sw-face__mouth { fill: none; stroke: var(--sc-line); stroke-width: 1.5; stroke-linecap: round; }
.sw-face__hat { fill: #3b4a80; stroke: var(--sc-line); stroke-width: 1.5; stroke-linejoin: round; }
.sw-face__band { fill: var(--sc-hero); stroke: var(--sc-line); stroke-width: 1.2; }
.sw-face__mark { fill: var(--sc-gold); stroke: var(--sc-line); stroke-width: 1.2; stroke-linejoin: round; }
.sw-wcard__hpnum { position: absolute; right: -6px; bottom: -4px; min-width: 22px; height: 22px; padding: 0 4px;
  border-radius: 11px; background: var(--sc-heal); color: var(--sc-line); border: 2px solid var(--sc-line);
  font-family: var(--sc-font); font-weight: 900; font-size: 15px; line-height: 18px; text-align: center; }
.sw-wcard__tick { display: none; position: absolute; left: -4px; top: -4px; width: 22px; height: 22px;
  color: var(--sc-text); background: var(--sc-heal); border-radius: 50%; border: 2px solid var(--sc-line); padding: 2px; }
.sw-wcard[data-state="done"] .sw-wcard__tick, .sw-wcard[data-state="moved"] .sw-wcard__tick { display: block; }
.sw-wcard[data-state="moved"] .sw-wcard__tick { background: var(--sc-gold); }
.sw-wcard[data-state="down"] .sw-wcard__hpnum { background: var(--sc-threat); color: var(--sc-text); }

/* ---- Ability chips: icon + number ---- */
.sw-abtn__ico { color: var(--sc-gold); }
.sw-abtn[data-ability="bolt"] .sw-abtn__ico { color: var(--sc-gold); }
.sw-abtn[data-ability="gust"] .sw-abtn__ico, .sw-abtn[data-ability="draft"] .sw-abtn__ico { color: var(--sc-osric); }
.sw-abtn[data-ability="rime"] .sw-abtn__ico { color: var(--sc-hesper); }
.sw-abtn__num { position: absolute; top: -8px; right: -6px; min-width: 24px; height: 24px; padding: 0 5px;
  border-radius: 12px; background: var(--sc-threat-lo); color: var(--sc-text); border: 2px solid var(--sc-line);
  font-family: var(--sc-font); font-weight: 900; font-size: 15px; line-height: 20px; text-align: center;
  box-shadow: 0 2px 0 var(--sc-line); pointer-events: none; }
.sw-abtn { position: relative; }
.sw-abtn__text, .sw-abtn__tip, .sw-abtn__stat { color: var(--sc-soft); }
.sw-abtn[aria-pressed="true"] .sw-abtn__text { color: var(--sc-text); }
.sw-abtn[data-aiming], .sw-abil__move[data-aiming] { background: var(--sc-cream); color: var(--sc-line); }
.sw-abtn[data-aiming] .sw-abtn__text, .sw-abtn[data-aiming] .sw-abtn__tip, .sw-abtn[data-aiming] .sw-abtn__stat,
.sw-abil__move[data-aiming] .sw-abtn__text { color: var(--sc-line); }
.sw-abtn[data-aiming] .sw-abtn__ico { color: var(--sc-line); }
.sw-abtn[data-pending] { background: var(--sc-panel); color: var(--sc-text); }
.sw-abtn[data-pending] .sw-abtn__text { color: var(--sc-text); }
.sw-abtn[data-pending] .sw-abtn__tip, .sw-abtn[data-pending] .sw-abtn__stat { color: var(--sc-soft); }
.sw-abil[data-wright] .sw-abtn, .sw-abil[data-wright] .sw-abil__move { border-left: 3px solid var(--sc-line); }
.sw-abil[data-wright] .sw-abil__who { color: var(--sc-text); }
.sw-abil__hint { color: var(--sc-soft); }
.sw-abil__confirm { background: linear-gradient(180deg, var(--sc-gold-hi) 0%, var(--sc-gold) 60%); color: var(--sc-line);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.55), 0 4px 0 var(--sc-gold-lo), 0 4px 0 3px var(--sc-line); }
.sw-abil__move .sw-abtn__ico { color: var(--sc-heal); }
/* The card's line 2 (portrait only): icon-and-number chips, or one short word. */
.sw-abtn__line { display: none; }
.sw-chip { display: inline-flex; align-items: center; gap: 2px; padding: 2px 5px 2px 3px; border-radius: 8px;
  font-family: var(--sw-font-body); font-weight: 800; font-size: 15px; line-height: 1; letter-spacing: 0;
  background: rgba(255, 255, 255, 0.12); color: var(--sc-text); }
.sw-hb .sw-chip__ico { width: 15px; height: 15px; flex: none; stroke-width: 1.2; }
.sw-chip--word { padding: 2px 0; background: none; color: var(--sc-soft); font-weight: 700; font-size: 14px; }
.sw-chip[data-tone="good"]:not(.sw-chip--word) { background: var(--sc-heal); color: var(--sc-line); }
.sw-chip[data-tone="bad"]:not(.sw-chip--word) { background: var(--sc-threat); color: var(--sc-text); }
/* The reach ring reads as a ring at 15 px, not a filled disc. */
.sw-chip__ico[data-icon="target"] path:not([data-line]) { fill: none; stroke: currentColor; stroke-width: 2.6; }
.sw-abtn[data-aiming]:not([data-pending]) .sw-chip { background: rgba(20, 26, 46, 0.1); color: var(--sc-line); }
.sw-abtn[data-aiming]:not([data-pending]) .sw-chip--word { background: none; }
.sw-abtn[data-pending] .sw-abtn__ico { color: var(--sc-gold); }
.sw-abtn:disabled .sw-chip { opacity: 0.75; }

/* ---- Undo, restart, hint, End turn ---- */
.sw-ctl__sub { color: var(--sc-soft); }
.sw-ctl .sw-hb .sw-ico { color: var(--sc-text); }
.sw-ctl__hint .sw-ico { color: var(--sc-gold); }
.sw-end__btn { font-family: var(--sc-font); font-weight: 900; letter-spacing: 0.03em; }
/* End turn is the HUD's one gold button whenever it can be pressed (D-032). */
.sw-end__btn.sw-hb:not(.sw-hb--warn):not([data-over]):not(:disabled) {
  background: linear-gradient(180deg, var(--sc-gold-hi) 0%, var(--sc-gold) 55%, #f5b52a 100%);
  color: var(--sc-line);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.55), 0 4px 0 var(--sc-gold-lo), 0 4px 0 3px var(--sc-line); }
.sw-end__btn.sw-hb:not(.sw-hb--warn):not([data-over]):not(:disabled):active {
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.55), 0 1px 0 var(--sc-gold-lo); }
.sw-end__sub { color: inherit; opacity: 0.85; }
/* Spoken only (a separator in an accessible name). Opacity 0 also tells the clipped-text check
   (ui/clip.ts) it is not a cut line; screen readers still read it. */
.sw-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; opacity: 0; }
/* The pause sheet's Sound switch: "On" reads as lit, "Off" as dim. */
.sw-switch { min-width: 72px; }
.sw-switch[aria-checked="true"] { background: var(--sc-gold); color: var(--sc-line); border-color: var(--sc-line); }
.sw-switch[aria-checked="false"] { background: var(--sc-panel-hi); color: var(--sc-soft); }
.sw-end__fc { color: var(--sc-text); }
.sw-end__fc[data-warn] { color: var(--sc-gold); }

/* ---- The help bubble: cream, navy text, a tail pointing at the board ---- */
.sw-read__lead { color: var(--sc-line); }
.sw-read__part[data-tone="good"] { color: #17784a; }
.sw-read__part[data-tone="bad"] { color: #c0281a; }
.sw-read__sep { color: #5a6283; }

/* ---- Banner: a ribbon ---- */
.sw-banner { background: linear-gradient(180deg, var(--sc-panel-hi), var(--sc-panel)); }
.sw-banner__title { color: var(--sc-text); text-shadow: 0 3px 0 var(--sc-line); }
.sw-banner__note { color: var(--sc-soft); }
.sw-banner[data-step="drowned"] .sw-banner__title, .sw-banner[data-step="phase"] .sw-banner__title { color: var(--sc-threat); }
.sw-banner[data-step="player"] .sw-banner__title { color: var(--sc-gold); }

/* ---- Inspect card ---- */
.sw-insp { background: var(--sc-panel); }
.sw-insp[data-wright] { border-left: 3px solid var(--sc-line); }
.sw-insp__meta, .sw-insp__line[data-tag] { color: var(--sc-soft); }
.sw-insp__line[data-intent] { color: #ff8a6e; }
.sw-insp__pip { border-color: var(--sc-line); background: rgba(201, 212, 242, 0.25); border-radius: 2px; }
.sw-insp__pip[data-on] { background: var(--sc-heal); }
.sw-insp__hp[data-wounded] .sw-insp__pip[data-on] { background: var(--sc-threat); border-color: var(--sc-line); }
.sw-insp__tag { border-color: var(--sc-soft); color: var(--sc-text); }
.sw-insp__tag[data-tag="wounded"] { border-color: var(--sc-threat); color: #ff8a6e; }

/* ---- Engine panels (pause, Almanac, result): the chunky card ---- */
.tc-panel.sw-panel-host { background: linear-gradient(180deg, var(--sc-panel-hi) 0%, var(--sc-panel) 22%);
  border: 3px solid var(--sc-line); border-radius: 20px; color: var(--sc-text);
  box-shadow: inset 0 3px 0 rgba(255, 255, 255, 0.14), 0 6px 0 var(--sc-line), 0 18px 40px rgba(0, 0, 0, 0.45); }
.tc-panel-host:has(.sw-panel-host) .tc-backdrop { background: rgba(18, 24, 48, 0.72); }
.sw-panel { color: var(--sc-text); }
.sw-panel__title { font-family: var(--sc-font); color: var(--sc-text); text-shadow: 0 3px 0 var(--sc-line); }
.sw-panel__note { color: var(--sc-soft); font-size: 16px; }
.sw-panel__stats dt { color: var(--sc-soft); }
.sw-panel__stats dd[data-tone="bad"] { color: #ff8a6e; }
.sw-panel__good { color: var(--sc-gold); font-size: 16px; }
.sw-panel .sw-hb { min-height: 52px; font-size: 20px; }
.sw-panel .sw-hb.sw-hb--primary { min-height: 60px; font-size: 24px; }
.sw-seg__label { font-size: 16px; }
.sw-vol { accent-color: var(--sc-gold); }
.sw-panel p.sw-alm__fx { color: var(--sc-text); font-size: 16px; }

/* The result: big stars on a win, a warm heart on a loss, then the words. */
.sw-result { align-items: stretch; text-align: center; }
.sw-result .sw-panel__title { font-size: 48px; text-align: center; }
.sw-result[data-outcome="won"] .sw-panel__title { color: var(--sc-gold); }
.sw-result .sw-panel__stats { text-align: left; background: rgba(20, 26, 46, 0.45); border-radius: 12px;
  padding: 8px 12px; }
.sw-result__stars { display: flex; justify-content: center; align-items: flex-end; gap: 6px; margin: -4px 0 0; }
.sw-result__star { display: block; color: rgba(201, 212, 242, 0.22); animation: sc-star-in 0.42s cubic-bezier(.3,1.6,.5,1) both; }
.sw-result__star .sw-ico { width: 64px; height: 64px; stroke-width: 1.4; }
.sw-result__star:nth-child(2) .sw-ico { width: 84px; height: 84px; }
.sw-result__star:nth-child(2) { animation-delay: 0.18s; }
.sw-result__star:nth-child(3) { animation-delay: 0.36s; }
.sw-result__star[data-on] { color: var(--sc-gold); filter: drop-shadow(0 0 10px rgba(255, 200, 61, 0.65)); }
@keyframes sc-star-in { 0% { transform: scale(0) rotate(-30deg); opacity: 0; } 100% { transform: none; opacity: 1; } }
.sw-result[data-outcome="lost"] .sw-panel__title { font-size: 38px; color: var(--sc-gold);
  text-shadow: 0 3px 0 var(--sc-line); text-transform: none; }
/* One gold button, full width; the rest step back as quiet text buttons (D-032: "Give up"). */
.sw-result .sw-panel__row { flex-direction: column; align-items: stretch; gap: 6px; }
.sw-result .sw-panel__row .sw-hb:not(.sw-hb--primary) { background: transparent; border-color: transparent;
  box-shadow: none; color: var(--sc-soft); font-size: 18px; min-height: 44px; margin: 0; text-decoration: underline;
  text-decoration-thickness: 2px; text-underline-offset: 4px; }
.sw-result .sw-panel__row .sw-hb:not(.sw-hb--primary):active { transform: none; color: var(--sc-text); }
.sw-result__crest { display: flex; justify-content: center; color: var(--sc-threat); }
.sw-result__crest .sw-ico { width: 64px; height: 64px; filter: drop-shadow(0 0 10px rgba(255, 77, 58, 0.5)); }
/* 0 hearts left: the heart is empty, never a full one beside "0 / 10" (uxa11y #7). */
.sw-result__crest[data-empty] .sw-ico { fill: rgba(20, 26, 46, 0.55); stroke: var(--sc-threat); stroke-width: 2; filter: none; }
.sw-result .sw-panel__title { text-wrap: balance; }
${PP} .sw-result[data-outcome="lost"] .sw-panel__title { font-size: 32px; line-height: 1.05; }
/* Short landscape phones (844x390, 667x375): smaller stars and the buttons side by side, so the
   whole result (Back to title included) fits without a scroll (buttons e2e). */
${PL} .sw-result__star .sw-ico { width: 44px; height: 44px; }
${PL} .sw-result__star:nth-child(2) .sw-ico { width: 56px; height: 56px; }
${PL} .sw-result__crest .sw-ico { width: 40px; height: 40px; }
${PL} .sw-result .sw-panel__title { font-size: 36px; }
${PL} .sw-result .sw-panel__row { flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: center; }
${PL} .sw-result .sw-panel__row .sw-hb--primary { flex: 1 1 auto; }
${PL} .sw-result .sw-panel__row .sw-hb:not(.sw-hb--primary) { flex: 0 0 auto; }

/* ================= Phone portrait: the casual layout (D-032) ================= */
/* Top bar: hearts, weather chip, turn + pause. */
${PP} .tc-region[data-region="top"] { gap: 6px; align-items: stretch; }
${PP} .sw-glass { width: 104px; flex: none; padding: 4px 6px; gap: 2px; }
${PP} .sw-glass .sw-label { display: none; }
${PP} .sw-glass__row { justify-content: flex-start; gap: 6px; }
${PP} .sw-glass__heart { width: 22px; height: 22px; }
${PP} .sw-glass__num { font-size: 22px; }
${PP} .sw-glass__marks { display: grid; grid-template-columns: repeat(5, 14px); gap: 1px 2px; }
${PP} .sw-glass__mark { height: 13px; width: 14px; min-width: 0; }
/* No vertical padding, an 18 px name and a 15 px band: two lines, never three (hud5, uxa11y #2,
   critic4 #9: "RAIN / On / stripes" and "SQUALL / 3 marked / tiles" spilled out of the chip). The
   chip takes the top bar's spare width, and the band is the short chip word ("3 marks", "On
   stripes"); the long one is in its label and in the sheet a tap opens. */
${PP} .sw-alm { flex: 1 1 auto; min-width: 0; flex-direction: row; align-items: center; padding: 0 8px; gap: 6px;
  border-radius: 26px; }
${PP} .sw-alm__head, ${PP} .sw-alm__titles { min-width: 0; }
${PP} .sw-alm > .sw-label { display: none; }
${PP} .sw-alm__head { gap: 6px; }
${PP} .sw-alm .sw-glyph { width: 30px; height: 30px; }
${PP} .sw-alm__name { font-size: 18px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
${PP} .sw-alm__band { font-size: 15px; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  max-width: 100%; }
${PP} .sw-alm__name { line-height: 1; }
${PP} .sw-alm__short { display: none; }
${PP} .sw-alm[data-none] .sw-glyph { display: none; }
/* A boss battle's "14 · Boss" widens the turn box: the weather chip gives up its icon so the band's
   two lines still fit (boss-turn e2e at 390 and 360 px). */
${PP} .tc-region[data-region="top"]:has(.sw-turn__boss:not([hidden])) .sw-alm .sw-glyph { display: none; }
${PP} .sw-turn { flex-direction: row; gap: 4px; padding: 0; align-items: center; }
${PP} .sw-turn__text { display: flex; flex-direction: column; align-items: center; font-size: 22px; line-height: 1;
  text-shadow: 0 2px 0 var(--sc-line); }
${PP} .sw-turn__word { font-size: 15px; letter-spacing: 0.04em; }
/* "Turn 1 of 5" (refine1): a calm count, not a countdown. Plain body type, soft colour, no shout. */
.sw-turn__text { text-transform: none; }
.sw-turn__num { font-family: var(--sw-font-body); font-weight: 800; letter-spacing: 0;
  color: var(--sc-text); white-space: nowrap; }
${PP} .sw-turn__text { text-shadow: none; }
${PP} .sw-turn__word { font-family: var(--sw-font-body); font-weight: 700; color: var(--sc-soft);
  text-transform: none; letter-spacing: 0; }
${PP} .sw-turn__num { font-size: 16px; line-height: 1.1; }
${PP} .sw-abil__hint { font-size: 15px; }
${PL} .sw-turn__num { font-size: 15px; }
/* refine3 #10: a boss battle's "Turn 14 · Boss" reads on one line in portrait; landscape's box is
   35 px wide, so "Boss" stacks small under the number there. */
.sw-turn__boss[hidden] { display: none; }
${PL} .sw-turn__boss:not([hidden]) { display: block; font-size: 10px; line-height: 1; color: var(--sc-gold); }
${PL} .sw-turn__dot { display: none; }
${PL} .sw-turn__word { text-transform: none; letter-spacing: 0; }
${PP} .sw-turn__btns { gap: 4px; }
${PP} .sw-turn__btns .sw-hb { margin-bottom: 0; }

/* The help bubble. */
${PP} .sw-read { background: var(--sc-cream); color: var(--sc-line); border: 3px solid var(--sc-line);
  border-radius: 16px; font-size: 16px; padding: 0 12px; box-shadow: 0 3px 0 var(--sc-line); position: relative; }
${PP} .sw-read[data-empty] { visibility: hidden; }
${PP} .sw-read[data-help] { font-size: 16px; }
${PP} .sw-read .sw-read__body, ${PP} .sw-read[data-help] .sw-read__body { color: var(--sc-line); font-weight: 700; }
${PP} .sw-read__line { line-height: 1.15; }
${PP} .sw-read[data-more] .sw-read__body::after { border-color: var(--sc-line); color: var(--sc-line);
  background: var(--sc-gold); border-width: 2px; }

/* Three round hero buttons. */
${PP} .sw-units { gap: 6px; }
${PP} .sw-wcard { display: flex; align-items: center; gap: 6px; padding: 4px 8px 4px 5px; border-radius: 40px;
  min-height: 60px; flex-wrap: nowrap; }
${PP} .sw-wcard__face { display: block; width: 46px; height: 46px; }
${PP} .sw-wcard { padding-right: 4px; gap: 4px; }
${PP} .sw-wcard__name { font-size: 18px; letter-spacing: 0; flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
${PP} .sw-wcard__hp { display: none; }
${PP} .sw-wcard__state { display: none; }

/* Bottom: the picked hero's chips, then Undo, Restart, Hint and the gold End turn. */
${PP} .tc-region[data-region="bottom"] { row-gap: 4px; column-gap: 6px; padding-top: 6px; }
${PP} .sw-abil { height: 58px; gap: 6px; }
/* refine3 #2, #8: every ability card is two lines in portrait, whatever its state. Line 1 is the
   icon and the name; line 2 one short status, or icon-and-number chips. The long words (what it
   does, what it will do, what to tap) live in its label and on the coach bar, never stacked here.
   [class] lifts these over styles.ts's aiming and pending card rules. */
${PP} .sw-abil .sw-abtn[class] { display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: auto auto;
  align-content: center; align-items: center; justify-items: start; column-gap: 5px; row-gap: 3px;
  padding: 2px 8px; min-height: 50px; text-align: left; }
${PP} .sw-abil .sw-abtn[class] > .sw-abtn__ico { display: block; grid-row: 1; grid-column: 1; width: 22px; height: 22px; }
${PP} .sw-abil .sw-abtn[class] > .sw-abtn__head { display: flex; grid-row: 1; grid-column: 2; flex-wrap: nowrap; min-width: 0; }
${PP} .sw-abtn__name { font-size: 18px; line-height: 1; flex: none; }
${PP} .sw-abil .sw-abtn[class] .sw-abtn__stat, ${PP} .sw-abil .sw-abtn[class] > .sw-abtn__text,
${PP} .sw-abil .sw-abtn[class] > .sw-abtn__tip, ${PP} .sw-abil .sw-abtn[class] > .sw-abtn__num { display: none; }
${PP} .sw-abil .sw-abtn[class] > .sw-abtn__line { display: flex; grid-row: 2; grid-column: 1 / -1; flex-wrap: nowrap;
  gap: 4px; min-width: 0; max-width: 100%; white-space: nowrap; overflow: hidden; }
${PP} .sw-abil__move .sw-abtn__text { display: none; }
${PP} .sw-abil__move { flex-direction: row; align-items: center; gap: 6px; }
${PP} .sw-abil__confirm { font-size: 20px; }
${PP} .sw-abil__cancel { width: 50px; }
${PP} .sw-ctl { height: 58px; gap: 6px; }
${PP} .sw-ctl .sw-hb { flex-direction: column; gap: 0; padding: 2px 4px; font-size: 15px; min-width: 52px; }
${PP} .sw-ctl .sw-ico { width: 24px; height: 24px; }
${PP} .sw-ctl__sub, ${PP} .sw-ctl__long { display: none; }
/* refine2 #8: the button says what it does, "Restart turn", on two short lines under its icon. */
${PP} .sw-ctl .sw-hb[aria-label^="Restart turn"] .sw-ctl__long { display: inline; }
${PP} .sw-ctl .sw-hb[aria-label^="Restart turn"] .sw-ctl__lines { white-space: normal; text-align: center; }
/* refine2 integrator: icon plus two 15 px lines was 52 px in the 48 px button; a smaller icon and
   14 px lines fit. */
${PP} .sw-ctl .sw-hb[aria-label^="Restart turn"] { padding-top: 0; padding-bottom: 0; font-size: 14px; }
${PP} .sw-ctl .sw-hb[aria-label^="Restart turn"] .sw-ico { width: 20px; height: 20px; }
${PP} .sw-ctl__lines { align-items: center; line-height: 1; }
${PP} .sw-end { height: 58px; width: 150px; }
${PP} .sw-end__btn { font-size: 24px; }
${PP} .sw-end__sub { font-size: 15px; }

/* Desktop and tablet: Undo and Restart side by side, Hint on its own row under them (as landscape). */
.tc-overlay:not([data-form-factor^="phone"]) .sw-ctl { flex-wrap: wrap; row-gap: 6px; }
.tc-overlay:not([data-form-factor^="phone"]) .sw-ctl .sw-ctl__hint { flex-basis: 100%; }

/* Narrow phones (360 px): the top bar and the hero buttons give up a little so no word is cut. */
@media (max-width: 380px) {
  ${PP} .tc-region[data-region="top"] { gap: 4px; }
  ${PP} .sw-glass { width: 94px; padding: 4px 5px; }
  ${PP} .sw-glass__marks { grid-template-columns: repeat(5, 13px); gap: 1px 2px; }
  ${PP} .sw-glass__mark { width: 13px; height: 12px; }
  ${PP} .sw-glass__num { font-size: 20px; }
  ${PP} .sw-alm { padding: 0 6px; gap: 4px; min-width: 0; }
  ${PP} .sw-alm .sw-glyph { width: 24px; height: 24px; }
  ${PP} .sw-alm__name { font-size: 17px; }
  ${PP} .sw-alm__band { font-size: 14px; }
  ${PP} .sw-glass__heart { width: 18px; height: 18px; }
  ${PP} .sw-glass__row { gap: 4px; }
  ${PP} .sw-units { gap: 4px; }
  ${PP} .sw-wcard { padding-left: 3px; }
  ${PP} .sw-wcard__face { width: 36px; height: 36px; }
  ${PP} .sw-wcard__name { font-size: 15px; }
  ${PP} .sw-read, ${PP} .sw-read[data-help] { font-size: 15px; padding: 0 8px; }
}

/* ================= Phone landscape: same skin, the corners stay tight ================= */
/* Short landscape phones: the weather card keeps its name and band; the long line is a tap away. */
@media (max-height: 420px) {
  ${PL} .sw-alm__short, ${PL} .sw-alm__more { display: none !important; }
  ${PL} .sw-alm { justify-content: center; }
  ${PL} .sw-alm > .sw-label { display: none; }
}
${PL} .sw-glass .sw-label { display: none; }
/* Landscape's hearts box is 34 px high (layout.ts GLASS_H): the count and the two rows of hearts
   sit side by side in it, so the count never rides the border and no heart spills out (hud5,
   uxa11y #4). The marks are hearts already, so the big heart steps aside here. */
${PL} .sw-glass { flex-direction: row; align-items: center; justify-content: space-between; gap: 4px;
  padding: 2px 6px; overflow: hidden; }
${PL} .sw-glass__row { justify-content: flex-start; gap: 4px; flex: none; }
${PL} .sw-glass__heart { display: none; }
${PL} .sw-glass__num { font-size: 17px; line-height: 1; }
${PL} .sw-glass__marks { display: grid; grid-template-columns: repeat(5, 11px); gap: 1px 2px; flex: none; }
${PL} .sw-glass__mark { height: 10px; width: 11px; min-width: 0; }
@media (max-width: 700px) {
  ${PL} .sw-glass__marks { grid-template-columns: repeat(5, 9px); gap: 1px; }
  ${PL} .sw-glass__mark { width: 9px; height: 9px; }
  ${PL} .sw-glass__num { font-size: 15px; }
}
${PL} .sw-turn { background: linear-gradient(180deg, var(--sc-panel-hi), var(--sc-panel)); border: 3px solid var(--sc-line);
  border-radius: var(--sc-radius); }
${PL} .sw-turn__btns .sw-hb { width: 44px; height: 44px; min-height: 44px; min-width: 44px; margin: 0; }
${PL} .sw-hb { margin-bottom: 3px; }
${PL} .sw-read { background: var(--sc-cream); color: var(--sc-line); border: 2px solid var(--sc-line); border-radius: 12px; }
${PL} .sw-read .sw-read__body, ${PL} .sw-read[data-help] .sw-read__body { color: var(--sc-line); font-weight: 700; }
${PL} .sw-wcard { border-radius: 12px; padding-top: 5px; padding-bottom: 3px; align-content: center; }
${PL} .sw-wcard__name { line-height: 1.1; }
${PL} .sw-abtn > .sw-abtn__ico, ${PL} .sw-abil__move > .sw-abtn__ico { display: none; }
${PL} .sw-abtn__num { top: -6px; right: -4px; min-width: 20px; height: 20px; font-size: 13px; line-height: 16px; }
${PL} .sw-ctl { min-width: 0; flex-wrap: wrap; align-content: stretch; }
${PL} .sw-ctl .sw-hb { flex: 1 1 40%; min-width: 44px; padding: 2px 3px; height: auto; min-height: 44px; }
${PL} .sw-ctl .sw-ctl__hint { flex-basis: 100%; }
${PL} .sw-ctl__hint .sw-ico { display: block; width: 20px; height: 20px; }
${PL} .sw-ctl .sw-ctl__lines { min-width: 0; overflow: hidden; text-align: center; }
/* The same words in both orientations (hud5, uxa11y #15): "Undo" and "Restart turn", no sub. */
${PL} .sw-ctl__sub { display: none; }
${PL} .sw-ctl .sw-ctl__long { display: inline; }
${PL} .sw-ctl .sw-hb[aria-label^="Restart turn"] .sw-ctl__lines { display: block; white-space: normal; line-height: 1.05; }

@media (prefers-reduced-motion: reduce) {
  .sw-hb { transition: none; }
  .sw-wcard[data-next] { animation: none; box-shadow: inset 0 0 0 2px var(--sc-hero); }
  .sw-result__star { animation: none; }
  .sw-hud [data-hl], .sw-hud[data-hl] { animation: none; }
  .sw-glass__mark[data-on][data-pending] { animation: none; }
}
@media (prefers-contrast: more) {
  .sw-card, .sw-hb { border-color: #000; }
  .sw-label, .sw-muted, .sw-wcard__state, .sw-abtn__text, .sw-ctl__sub, .sw-panel__note { color: var(--sc-text); }
}
`;

/** A heart mask, for any meter drawn as hearts (the run screens' glass, D-032). */
export const HEART_MASK = HEART;

/**
 * The shell's own buttons (`.sw-btn`, game/styles.ts) in the Storm Carnival skin: a gold
 * primary with a lip, the quiet variant navy. Installed by the title and the run screens.
 */
const SHELL_CSS = `
#app { ${TOKENS} }
.sw-btn { font-family: var(--sw-font-display); font-weight: 900; letter-spacing: 0.04em;
  color: var(--sc-line); background: linear-gradient(180deg, var(--sc-gold-hi) 0%, var(--sc-gold) 55%, #f5b52a 100%);
  border: 3px solid var(--sc-line); border-radius: 16px; min-height: 56px; margin-bottom: 5px;
  box-shadow: inset 0 3px 0 rgba(255, 255, 255, 0.55), 0 5px 0 var(--sc-gold-lo), 0 5px 0 3px var(--sc-line);
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.4); transition: transform 0.06s ease-out, box-shadow 0.06s ease-out; }
@media (hover: hover) { .sw-btn:hover { background: linear-gradient(180deg, #fff0b0 0%, var(--sc-gold-hi) 60%, var(--sc-gold) 100%); } }
.sw-btn:active { transform: translateY(4px); background: var(--sc-gold);
  box-shadow: inset 0 3px 0 rgba(255, 255, 255, 0.45), 0 1px 0 var(--sc-gold-lo), 0 1px 0 3px var(--sc-line); }
.sw-btn:focus-visible { outline: 3px solid var(--sc-text); outline-offset: 4px; }
.sw-btn.sw-btn--quiet { color: var(--sc-text); background: linear-gradient(180deg, var(--sc-panel-hi), var(--sc-panel));
  border-color: var(--sc-line); text-shadow: 0 2px 0 var(--sc-line);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.16), 0 5px 0 var(--sc-line); }
@media (hover: hover) { .sw-btn.sw-btn--quiet:hover { background: var(--sc-panel-hi); } }
.sw-btn.sw-btn--quiet:active { background: var(--sc-panel); box-shadow: 0 1px 0 var(--sc-line); }
@media (prefers-reduced-motion: reduce) { .sw-btn { transition: none; } }
`;

/** Install the shell's Storm Carnival buttons once per document. */
export function ensureCarnivalShell(doc: Document = document): void {
  if (doc.getElementById('sw-carnival-shell')) return;
  const el = doc.createElement('style');
  el.id = 'sw-carnival-shell';
  el.textContent = SHELL_CSS;
  doc.head.append(el);
}

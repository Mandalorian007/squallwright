/**
 * The casual skin over the HUD and its panels (D-032's layout, wave 7's "Stormlit" colour, hud7).
 * It is one layer, appended after the HUD sheet (styles.ts) so it wins: storm-glass panels
 * (translucent slate, a cool rim, a soft inner glow) with a 14 px radius, pressable buttons with a
 * short lip, bone words, ONE lantern-gold primary per screen, a 14 px text floor and big hero
 * numerals. The file keeps its old name so other lanes' imports hold.
 *
 * The tokens are `--sc-*` from game/hud-tokens.ts (the one token file), set here on the overlay
 * and the panels; the shell's `--sw-*` palette (game/palette, world lane) is untouched.
 */
import { heroCss } from '../content/registry';
import { THREAT_STD } from '../game/a11y/cb';
import { HUD_ROOTS, HUD_VARS } from '../game/hud-tokens';

const PL = '.tc-overlay[data-form-factor="phone-landscape"]';
const PP = '.tc-overlay[data-form-factor="phone-portrait"]';

/** A heart, as a mask for the glass marks (hearts, D-032). */
const HEART =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 21.3C5.6 16.3 1.5 12.8 1.5 8.3 1.5 5.1 4 2.7 7 2.7c2 0 3.8 1 5 2.6 1.2-1.6 3-2.6 5-2.6 3 0 5.5 2.4 5.5 5.6 0 4.5-4.1 8-10.5 13z'/%3E%3C/svg%3E\")";

/**
 * a11y23: large text that fits. The battle's fixed chrome (the upright top bar, the help strip
 * and the dock; every landscape corner widget) sits in boxes the board leaves, so there its text
 * grows to 110 % and wraps rather than clip: the scale token is pinned on those subtrees (every
 * scaled size reads it). The rest (sheets, How to play, the ability card, menus, the end screen)
 * grows to the full step. The wraps below are the i18n22 ones, for every locale at a large step.
 * The tightest labels (the weather names, the turn count, the help strip, END TURN and its line)
 * stay at their Normal size: fix24a (panel23b N4) found their old fixed px here drew them SMALLER
 * at Larger than at Normal. A large step never shrinks a label; the scale here is max(1, ...).
 */
const LT = ':root[data-sw-text]';
/**
 * fix26b (panel23d #3): at Larger (130 %) the capped chrome above still floors every scaled size
 * at this many px (css-prefs `--sw-text-floor`), so the bonus pill, the prompt and the weather
 * words read about 15 px, not 13; the uncapped text (sheets, the result, the bonus card) takes the
 * full step.
 */
export const CAPPED_FLOOR_PX = 15;
const LARGER = ':root[data-sw-text="130"]';
const AIM = '.tc-region[data-region="top"]:has(.sw-turn__aim:not([hidden]))';
const LARGE_FIT_CSS = `
${LT} ${PP} .tc-region[data-region="top"], ${LT} ${PP} .tc-region[data-region="captionLane"],
${LT} ${PP} .tc-region[data-region="bottom"], ${LT} ${PL} .sw-hud { --tc-text-scale: 1.1; }
${LT} ${PP} .sw-glass__num { --tc-text-scale: 1; }
${LT} ${PP} .sw-alm__now { flex-wrap: wrap; row-gap: 0; }
${LT} ${PP} .sw-alm__name { --tc-text-scale: 1; }
${LT} ${PP} .sw-alm__band, ${LT} ${PP} .sw-alm__then, ${LT} ${PP} ${AIM} .sw-alm__band {
  white-space: normal; overflow: visible; text-overflow: clip; overflow-wrap: break-word; --tc-text-scale: 1;
  line-height: 1.05; }
${LT} ${PP} .sw-alm__then-name { --tc-text-scale: 1; }
${LT} ${PP} .sw-turn__num { --tc-text-scale: 1; line-height: 1; }
${LT} ${PP} .sw-turn__aim { --tc-text-scale: 1; line-height: 1; }
${LT} ${PP} .sw-read, ${LT} ${PP} .sw-read[data-help] { --tc-text-scale: 1; }
${LT} ${PP} .sw-read[data-long="1"] { --tc-text-scale: 1; }
${LT} ${PP} .sw-read[data-long="2"] { --tc-text-scale: 1; }
${LT} ${PP} .sw-end > .sw-end__btn, ${LT} ${PP} .sw-end > .sw-abil__confirm { --tc-text-scale: 1; line-height: 1;
  letter-spacing: 0; padding: 2px; }
${LT} ${PP} .sw-end__sub, ${LT} ${PP} .sw-abil__confirm-sub { --tc-text-scale: 1; line-height: 1.05;
  white-space: normal; overflow: visible; text-overflow: clip; }
/* polish32 (panel23h-a #1): at 110 % the landscape weather card ran 4 px over its 56 px rect, so
   the fit (hud/render.ts fitRail) shed its "Next: Wind." line. Tighter lines keep it. */
${LT} ${PL} .sw-alm { padding-top: 2px; padding-bottom: 1px; }
${LT} ${PL} .sw-alm__next { line-height: 1.05; padding-top: 1px; }
${LT} ${PL} .sw-turn__text, ${LT} ${PL} .sw-turn__num { white-space: normal; overflow-wrap: anywhere; min-width: 0; }
${LT} ${PL} .sw-turn__num { --tc-text-scale: 1; }
${LT} ${PL} .sw-glass__num { --tc-text-scale: 1; }
${LT} ${PL} .sw-glass .sw-label.sw-glass__label { --tc-text-scale: 1; letter-spacing: 0.02em; }
${LT} ${PL} .sw-wcard__name { --tc-text-scale: 1; }
${LT} ${PL} .sw-wcard__state { --tc-text-scale: 1; white-space: normal; }
${LT} ${PL} .sw-abil__head > .sw-abil__who { white-space: normal; overflow: visible; --tc-text-scale: 1; line-height: 1.05; }
/* fit34: End turn and Confirm in the side column keep tight lines, so a wrapped word and a
   wrapped count stay near their 50 px slot. */
${PL} .sw-end > .sw-end__btn, ${PL} .sw-end > .sw-abil__confirm { line-height: 1; }
${PL} .sw-end__sub, ${PL} .sw-end .sw-abil__confirm-sub { line-height: 1.05; }
${LT} ${PL} .sw-end > .sw-end__btn, ${LT} ${PL} .sw-end > .sw-abil__confirm { --tc-text-scale: 1; }
${PL} .sw-end[data-fit="tight"] .sw-end__sub, ${PL} .sw-end[data-fit="tight"] .sw-abil__confirm-sub { display: none; }
${LT} ${PL} .sw-ctl .sw-hb { --tc-text-scale: 1; }
${LT}[data-locale] ${PL} .sw-ctl .sw-ctl__lines, ${LT} ${PL} .sw-ctl .sw-ctl__lines { --tc-text-scale: 1; line-height: 1.05; overflow: visible; }
${LARGER} ${PP} .tc-region[data-region="top"], ${LARGER} ${PP} .tc-region[data-region="captionLane"],
${LARGER} ${PP} .tc-region[data-region="bottom"], ${LARGER} ${PL} .sw-read, ${LARGER} ${PL} .sw-turn,
${LARGER} ${PL} .sw-alm__band { --sw-text-floor: ${CAPPED_FLOOR_PX}px; }
/* The fixed-size buttons (CONFIRM, END TURN) keep their capped faces: a 15 px floor clipped
   CONFIRM's "Can take back" line at 375x667 and 390x844 (a11y23). */
${LARGER} ${PP} .sw-abil__confirm, ${LARGER} ${PP} .sw-end { --sw-text-floor: 0px; }
/* fix30a: a help line that would still be cut at the floor steps it down (readout.ts data-fit). */
${LARGER} ${PP} .sw-read[data-fit="1"] { --sw-text-floor: 13.5px; }
${LARGER} ${PP} .sw-read[data-fit="2"] { --sw-text-floor: 12px; }
/* gap33a: the same on a phone on its side: a three-line Spanish tutorial line ("Las marcas de
   golpe muestran dónde golpean después los Ahogados.") was cut top and bottom at 667x375. The
   card holds three lines at 13 px (styles.ts), so the last step is that size. */
${LARGER} ${PL} .sw-read[data-fit="1"] { --tc-text-scale: 1; --sw-text-floor: 13.5px; }
${LARGER} ${PL} .sw-read[data-fit="2"] { --tc-text-scale: 1; --sw-text-floor: 0px; }
/* Spanish's longer weather card ("Próximo: Lluvia") spilled the portrait top bar at a 15 px floor
   (fix25a, 375x667 and 390x844): there it keeps its capped sizes. */
${LARGER}[data-locale]:not([data-locale="en"]) ${PP} .sw-alm { --sw-text-floor: 0px; }
/* fix30a: at Larger text, a turn box carrying the bonus pill ("★Chasm drop 0/2") leaves the
   weather card 68 px inside, and its three wrapped lines ("Rain / On puddles / → Next: Wind")
   spilled at 390x844. fix30a hid the forecast there, and polish31 brought it back only once the
   goal settled; but a pending goal ("Win by T3", "Chasm drop 0/2") stays pending all battle, so
   players never saw it (panel23h-a #1). polish32: the card's fit (hud/render.ts fitRail) sheds
   the word "Next:" and then the band ("RAIN / → Frost"), as the band gives way to the goal line on
   a 360 px phone; the board's tiles show where, and the card's sheet, a tap away, says it. */
${PP} .sw-alm[data-fit~="label"] .sw-alm__then-label, ${PP} .sw-alm[data-fit~="band"] .sw-alm__band { display: none; }
/* gap33a: a phone on its side at Larger text (667x375) has a 56 px card, and name + band + "Next:
   Rain." ran over it, so the fit shed the forecast. The fit now sheds the band first, then swaps
   the sentence for the upright chip's short form ("→ Rain"); the forecast goes last of the three. */
${PL} .sw-alm[data-fit~="band"] .sw-alm__band { display: none; }
${PL} .sw-alm[data-fit~="label"] .sw-alm__next { display: none; }
${PL} .sw-alm[data-fit~="label"] .sw-alm__then:not([hidden]) { display: block; font-size: 11px; font-weight: 700;
  line-height: 1.05; color: var(--sc-soft); white-space: nowrap; overflow: hidden; text-overflow: clip; min-width: 0; }
${PL} .sw-alm[data-fit~="label"] .sw-alm__then::before { content: '→ '; }
${PL} .sw-alm[data-fit~="label"] .sw-alm__then-label { display: none; }
${PL} .sw-alm[data-fit~="label"] .sw-alm__then-name { font-size: inherit; font-weight: 800; color: var(--sc-text); }
${PL} .sw-alm[data-fit~="next"] .sw-alm__then { display: none; }
/* polish31 (panel23g-b #3): once the goal is settled the pill is a compact mark ("★✓", "☆"). */
${LARGER} ${PP} .sw-turn__bonus[data-state="failed"] .sw-turn__bonusmiss { display: none; }
/* The floor is for read chrome only: board badges (spawn words, scaled to their tile) and the
   landscape turn box's small "Boss" line keep their drawn sizes (i18n22 xx, fix26b e2e). */
.sw-bdg, ${PL} .sw-turn__boss { --sw-text-floor: 0px; }
/* The spawn words are fitted to their tile (overlays-dom), so they do not grow with Larger either:
   at 130 % "rise here, then move" spilled its 100 px box on the calm turn (on main too). */
.sw-bdg--spawn { --tc-text-scale: 1; }
/* Non-English turn counts keep their 13 px landscape size (a longer "Turn 2 of 5" wrapped down). */
:root[data-locale]:not([data-locale="en"]) ${PL} .sw-turn__head { --sw-text-floor: 0px; }
@media (max-width: 700px) {
  ${LT} ${PL} .sw-wcard { --tc-text-scale: 1; }
  ${LT} ${PL} .sw-wcard__hp { gap: 1px; }
  ${LT} ${PL} .sw-ctl .sw-ctl__lines { white-space: normal; }
}
`;

/** The HUD's tokens (game/hud-tokens.ts, the one token file): kept under this name for howto.ts. */
export const TOKENS = HUD_VARS;

export const CARNIVAL_CSS = `
${HUD_ROOTS} { ${TOKENS} }

/* ---- Icons (glyphs.ts iconSvg): filled, with a dark outline drawn under the fill ---- */
.sw-ico { width: 22px; height: 22px; flex: none; fill: currentColor; stroke: var(--sc-line);
  stroke-width: 1.6; stroke-linejoin: round; stroke-linecap: round; paint-order: stroke; overflow: visible; }
.sw-ico [data-line] { fill: none; stroke: currentColor; stroke-width: 2.4; }
.sw-hb .sw-ico { width: 22px; height: 22px; fill: currentColor; stroke: var(--sc-line); stroke-width: 1.6; }
.sw-hb .sw-ico [data-line] { fill: none; stroke: currentColor; stroke-width: 2.4; }

/* ---- Panels: storm glass, 14 px radius, a dark edge with a cool rim inside it ---- */
.sw-card { background: var(--sc-glass); border: 3px solid rgba(6, 15, 18, 0.8); border-radius: var(--sc-radius);
  box-shadow: var(--sc-glass-shadow); color: var(--sc-text); }
.sw-hud { color: var(--sc-text); }
.sw-label { color: var(--sc-soft); letter-spacing: 0.04em; }
.sw-muted { color: var(--sc-soft); }

/* ---- Buttons: glass, a short lip, a press drops 3 px ---- */
.sw-hud .sw-hb, .sw-panel .sw-hb { font-family: var(--sc-font); font-weight: 800; }
.sw-hb { border: 3px solid rgba(6, 15, 18, 0.85); border-radius: 12px; color: var(--sc-text);
  background: linear-gradient(180deg, rgba(50, 76, 82, 0.94) 0%, rgba(28, 46, 51, 0.94) 100%);
  box-shadow: inset 0 0 0 1px var(--sc-rim), inset 0 1px 0 rgba(225, 245, 240, 0.22), 0 4px 0 rgba(2, 8, 10, 0.75);
  font-family: var(--sc-font); font-weight: 800; letter-spacing: 0.02em;
  transition: transform 0.06s ease-out, box-shadow 0.06s ease-out; margin-bottom: 4px; }
.sw-hb:active:not(:disabled) { transform: translateY(3px);
  box-shadow: inset 0 0 0 1px var(--sc-rim), inset 0 1px 0 rgba(225, 245, 240, 0.22), 0 1px 0 rgba(2, 8, 10, 0.75); }
.sw-hb:disabled { opacity: 0.45; box-shadow: 0 2px 0 rgba(2, 8, 10, 0.75); }
/* An off HUD button stays solid: at 45 % the board's rain and fences showed through it as stray
   grey bars (uxa11y #15). Its words and icon dim instead. */
.sw-hud .sw-hb:disabled { opacity: 1; background: rgba(16, 28, 32, 0.94); color: rgba(185, 205, 202, 0.5); }
.sw-hud .sw-hb:disabled .sw-ico { opacity: 0.42; }
.sw-hb[aria-pressed="true"] { box-shadow: inset 0 0 0 3px var(--sc-gold), 0 0 12px rgba(243, 227, 189, 0.3), 0 4px 0 rgba(2, 8, 10, 0.75); }
.sw-hb--ghost { background: rgba(22, 38, 43, 0.9); }
/* The one lantern-gold button on a screen. */
.sw-hb.sw-hb--primary { background: var(--sc-gold-bg); color: var(--sc-ink); border-color: var(--sc-line);
  box-shadow: var(--sc-gold-shadow); }
.sw-hb.sw-hb--primary:active:not(:disabled) { box-shadow: var(--sc-gold-shadow-down); }
/* A warning End turn: threat crimson (marks17b), still loud, still one (bone words at 5:1 on its foot). */
.sw-hb.sw-hb--warn { background: linear-gradient(180deg, ${THREAT_STD.mark} 0%, #c01f2a 50%, ${THREAT_STD.stripe} 100%); color: var(--sc-text);
  border-color: var(--sc-line); text-shadow: 0 2px 0 rgba(6, 15, 18, 0.6);
  box-shadow: inset 0 2px 0 rgba(255, 220, 200, 0.3), 0 4px 0 #5e0b12, 0 4px 0 3px var(--sc-line), 0 0 18px rgba(232, 50, 60, 0.3); }
.sw-hb:focus-visible, .sw-wcard:focus-visible, .sw-alm:focus-visible { outline: 3px solid var(--sc-text); outline-offset: 2px; }
/* The help lane's "look here" (data-hl): a gold, rounded, breathing glow, never the thin pale
   square that read as a stray focus ring around the ability row (uxa11y #33). */
.sw-hud [data-hl], .sw-hud[data-hl] { outline: 3px solid var(--sc-gold); outline-offset: 0; border-radius: 16px;
  animation: sc-hl 1.4s ease-in-out infinite; }
@keyframes sc-hl { 0%, 100% { outline-color: var(--sc-gold); box-shadow: 0 0 16px rgba(243, 227, 189, 0.55); }
  50% { outline-color: rgba(243, 227, 189, 0.4); box-shadow: 0 0 0 rgba(243, 227, 189, 0); } }
/* A row is never a stop of its own (uxa11y #33): only its buttons show focus. */
.sw-abil:focus, .sw-ctl:focus, .sw-units:focus, .sw-end:focus, .sw-abil__row:focus { outline: none; }
.sw-ctl[data-over] .sw-hb, .sw-end__btn[data-over] { opacity: 0.3; }

/* ---- The town (the code's glass), hearts18: a house and a count, in the houses' window light.
   Hearts are the heroes' alone; red stays the threat's. ---- */
.sw-glass__house { color: var(--sc-town); width: 24px; height: 24px; flex: none; }
/* The town spent: the house empties too (uxa11y #7). */
.sw-glass[data-empty] .sw-glass__house { color: rgba(185, 205, 202, 0.35); }
.sw-glass__num { font-family: var(--sc-font); font-weight: 900; color: var(--sc-text);
  text-shadow: 0 2px 0 var(--sc-line); }
.sw-glass__label { color: var(--sc-soft); }
.sw-glass__marks { gap: 2px; }
.sw-glass__mark { border: none; border-radius: 2px; background: rgba(185, 205, 202, 0.28); }
.sw-glass__mark[data-on] { background: var(--sc-town); border: none; }
.sw-glass__mark[data-on][data-pending] { border: none; background: var(--sc-threat);
  animation: sc-town-pending 0.9s steps(1, end) infinite; }
@keyframes sc-town-pending { 50% { background: rgba(185, 205, 202, 0.28); } }
/* A previewed action that costs the town now: the count blinks with the marks it will take. */
.sw-glass[data-pending] .sw-glass__num { animation: sc-town-num 0.9s steps(1, end) infinite; }
@keyframes sc-town-num { 50% { color: var(--sc-soft); } }
/* A house hit lands: the count jolts (the marks are hidden in portrait). */
.sw-glass:has(.sw-glass__mark[data-lost]) .sw-glass__num { animation: sc-town-hit 0.5s ease-out; }
@keyframes sc-town-hit { 0% { transform: scale(1.35); color: var(--sc-threat); } 100% { transform: none; } }
@keyframes sw-crack { 0% { background: var(--sc-text); transform: scale(1.5); } 100% { background: rgba(185, 205, 202, 0.28); transform: none; } }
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
${heroCss('.sw-wcard[data-wright="$"]', '--sc-hero: var(--sc-$);')}
.sw-wcard__name { color: var(--sc-hero); text-shadow: 0 2px 0 var(--sc-line); }
.sw-wcard__role, .sw-wcard__kit { color: var(--sc-soft); }
.sw-wcard__state { color: var(--sc-soft); font-size: 14px; }
.sw-wcard__state[data-ready] { color: var(--sc-text); }
/* polish22: the card's health is rose hearts, the portrait badge's and hero panel's marker, not
   green dots (green is the heal colour). A lost heart stays as a faint outline of itself. */
.tc-overlay .sw-wcard .sw-pip, .tc-overlay .sw-wcard .sw-pip[data-on] { width: auto; height: auto; border: 0;
  border-radius: 0; background: none; color: var(--sc-heart); font-size: 13px; line-height: 1;
  text-shadow: 0 1px 0 var(--sc-line); }
.sw-pip::before { content: '\\2665'; }
.tc-overlay .sw-wcard .sw-pip:not([data-on]) { opacity: 0.28; }
/* Picked (hud8, critic8 P1): a bone rim, a lift and a breathing bone glow. Never a hero hue or
   gold: Wren's own colour is gold, so a hero-colour ring made her card read as picked when no
   one was. Bone is the HUD's "this one" (focus, the board's selection ring), hue-free. */
.sw-wcard[aria-pressed="true"] { border-color: var(--sc-text); border-left-color: var(--sc-text);
  background: linear-gradient(180deg, rgba(70, 100, 106, 0.96) 0%, rgba(36, 58, 64, 0.96) 100%);
  transform: translateY(-3px); box-shadow: 0 0 0 2px var(--sc-line), 0 0 16px 3px rgba(243, 236, 220, 0.5);
  animation: sc-picked 1.3s ease-in-out infinite; }
@keyframes sc-picked { 0%, 100% { box-shadow: 0 0 0 2px var(--sc-line), 0 0 12px 2px rgba(243, 236, 220, 0.38); }
  50% { box-shadow: 0 0 0 2px var(--sc-line), 0 0 22px 6px rgba(243, 236, 220, 0.72); } }
.sw-wcard[data-state="done"] { border-left-color: var(--sc-line); filter: saturate(0.25); }
.sw-wcard[data-state="done"] .sw-wcard__name { opacity: 0.75; }
.sw-wcard[data-state="down"] { opacity: 0.45; filter: grayscale(1); }
/* Who's next: the hero's face and name breathe in their own colour. No ring round the card, so
   it never looks like the picked one (hud8). */
/* hud13 (audit #8): never two lit heroes. A held hero with nothing left (the scene keeps her
   picked after her action) steps down while the next one breathes: one "this one" at a time. */
.sw-units:has(.sw-wcard[data-next]) .sw-wcard[aria-pressed="true"]:not([data-next]) {
  border-color: rgba(6, 15, 18, 0.85); border-left-color: var(--sc-line);
  background: linear-gradient(180deg, rgba(50, 76, 82, 0.94) 0%, rgba(28, 46, 51, 0.94) 100%);
  transform: none; box-shadow: 0 4px 0 rgba(2, 8, 10, 0.75); animation: none; }
.sw-wcard[data-next] .sw-wcard__face { animation: sc-ready 1.6s ease-in-out infinite; }
.sw-wcard[data-next] .sw-wcard__name { animation: sc-ready-name 1.6s ease-in-out infinite; }
@keyframes sc-ready { 0%, 100% { transform: none; } 50% { transform: scale(1.08); } }
@keyframes sc-ready-name { 0%, 100% { text-shadow: 0 2px 0 var(--sc-line); }
  50% { text-shadow: 0 2px 0 var(--sc-line), 0 0 10px var(--sc-hero); } }

/* The portrait: a round face in a hero-colour ring, an HP badge, a tick once done. */
.sw-wcard__face { display: none; position: relative; flex: none; width: 52px; height: 52px; border-radius: 50%;
  background: var(--sc-hero); border: 3px solid var(--sc-line); box-shadow: inset 0 -3px 0 rgba(0,0,0,0.18), 0 0 10px -2px var(--sc-hero); }
.sw-face { width: 100%; height: 100%; border-radius: 50%; display: block; }
.sw-wcard__hpnum { position: absolute; right: -4px; bottom: -4px; display: flex; align-items: center; gap: 0;
  height: 22px; padding: 0 4px 0 3px; border-radius: 11px; background: var(--sc-panel); color: var(--sc-text);
  border: 2px solid var(--sc-line); font-family: var(--sc-font); font-weight: 900; font-size: 15px; line-height: 18px; }
/* flow15: the heart says what the number is (health). */
.sw-wcard__heart { color: var(--sc-heart); font-size: 13px; line-height: 1; }
.sw-wcard__tick { display: none; position: absolute; left: -4px; top: -4px; width: 22px; height: 22px;
  color: var(--sc-text); background: var(--sc-heal); border-radius: 50%; border: 2px solid var(--sc-line); padding: 2px; }
.sw-wcard[data-state="done"] .sw-wcard__tick, .sw-wcard[data-state="moved"] .sw-wcard__tick { display: block; }
.sw-wcard[data-state="moved"] .sw-wcard__tick { background: var(--sc-gold); }
.sw-wcard[data-state="down"] .sw-wcard__hpnum { background: var(--sc-threat); color: var(--sc-text); }
.sw-wcard[data-state="down"] .sw-wcard__heart { color: var(--sc-text); }

/* ---- Ability chips: icon + number ---- */
.sw-abtn__ico { color: var(--sc-gold); }
.sw-abtn[data-ability="bolt"] .sw-abtn__ico { color: var(--sc-wren); }
.sw-abtn[data-ability="gust"] .sw-abtn__ico, .sw-abtn[data-ability="draft"] .sw-abtn__ico { color: var(--sc-osric); }
.sw-abtn[data-ability="rime"] .sw-abtn__ico { color: var(--sc-hesper); }
.sw-abtn__num { position: absolute; top: -8px; right: -6px; min-width: 24px; height: 24px; padding: 0 5px;
  border-radius: 12px; background: var(--sc-panel-hi); color: var(--sc-text); border: 2px solid var(--sc-line);
  font-family: var(--sc-font); font-weight: 900; font-size: 15px; line-height: 20px; text-align: center;
  box-shadow: 0 2px 0 var(--sc-line); pointer-events: none; }
.sw-abtn { position: relative; }
.sw-abtn__text, .sw-abtn__tip, .sw-abtn__stat { color: var(--sc-soft); }
.sw-abtn[aria-pressed="true"] .sw-abtn__text { color: var(--sc-text); }
/* Aiming: the card is lit by the lantern (a warm glass and a gold ring), bone words. */
.sw-abtn[data-aiming], .sw-abil__move[data-aiming] { color: var(--sc-text);
  background: linear-gradient(180deg, rgba(96, 74, 36, 0.96) 0%, rgba(58, 45, 24, 0.96) 100%);
  box-shadow: inset 0 0 0 3px var(--sc-gold), 0 0 14px rgba(243, 227, 189, 0.35), 0 4px 0 rgba(2, 8, 10, 0.75); }
.sw-abtn[data-aiming] .sw-abtn__text, .sw-abtn[data-aiming] .sw-abtn__tip, .sw-abtn[data-aiming] .sw-abtn__stat,
.sw-abil__move[data-aiming] .sw-abtn__text { color: var(--sc-text); }
.sw-abtn[data-aiming] .sw-abtn__ico { color: var(--sc-gold-hi); }
.sw-abtn[data-pending] { background: rgba(22, 38, 43, 0.94); color: var(--sc-text); }
.sw-abtn[data-pending] .sw-abtn__text { color: var(--sc-text); }
.sw-abtn[data-pending] .sw-abtn__tip, .sw-abtn[data-pending] .sw-abtn__stat { color: var(--sc-soft); }
.sw-abil[data-wright] .sw-abtn, .sw-abil[data-wright] .sw-abil__move { border-left: 3px solid var(--sc-line); }
.sw-abil[data-wright] .sw-abil__who { color: var(--sc-text); }
.sw-abil__hint { color: var(--sc-soft); }
.sw-abil__confirm { background: var(--sc-gold-bg); color: var(--sc-ink); box-shadow: var(--sc-gold-shadow); }
/* ally8: Confirm would drop one of your own heroes: it turns red and says who, under the word. */
.sw-abil__confirm[data-danger] { background: linear-gradient(180deg, #e8493d 0%, #b3211a 100%); color: #fff;
  box-shadow: inset 0 0 0 2px #ff9a8c, 0 4px 0 rgba(2, 8, 10, 0.75); text-shadow: 0 2px 0 #4a0805; }
.sw-abil__confirm[data-danger] .sw-abil__confirm-sub { color: #fff; font-weight: 800; }
.sw-abil__move .sw-abtn__ico { color: var(--sc-heal); }
/* The card's line 2 (portrait only): icon-and-number chips, or one short word. */
.sw-abtn__line { display: none; }
.sw-chip { display: inline-flex; align-items: center; gap: 2px; padding: 2px 5px 2px 3px; border-radius: 8px;
  font-family: var(--sw-font-body); font-weight: 800; font-size: 15px; line-height: 1; letter-spacing: 0;
  background: rgba(200, 235, 230, 0.12); color: var(--sc-text); }
.sw-hb .sw-chip__ico { width: 15px; height: 15px; flex: none; stroke-width: 1.2; }
.sw-chip--word { padding: 2px 0; background: none; color: var(--sc-soft); font-weight: 700; font-size: 14px; }
.sw-chip[data-tone="good"]:not(.sw-chip--word) { background: var(--sc-heal); color: var(--sc-ink); }
.sw-chip[data-tone="bad"]:not(.sw-chip--word) { background: var(--sc-threat-lo); color: var(--sc-text); }
/* The reach ring reads as a ring at 15 px, not a filled disc. */
.sw-chip__ico[data-icon="target"] path:not([data-line]) { fill: none; stroke: currentColor; stroke-width: 2.6; }
.sw-abtn[data-aiming]:not([data-pending]) .sw-chip { background: rgba(6, 15, 18, 0.35); color: var(--sc-text); }
.sw-abtn[data-aiming]:not([data-pending]) .sw-chip--word { background: none; }
.sw-abtn[data-pending] .sw-abtn__ico { color: var(--sc-gold); }
.sw-abtn:disabled .sw-chip { opacity: 0.75; }

/* ---- Undo, restart, hint, End turn ---- */
.sw-ctl__sub { color: var(--sc-soft); }
.sw-ctl .sw-hb .sw-ico { color: var(--sc-text); }
.sw-ctl__hint .sw-ico { color: var(--sc-gold); }
.sw-end__btn { font-family: var(--sc-font); font-weight: 900; letter-spacing: 0.03em; }
/* End turn is the HUD's one lantern-gold button whenever it can be pressed (D-032). */
.sw-end__btn.sw-hb:not(.sw-hb--warn):not(.sw-hb--ghost):not([data-over]):not(:disabled) {
  background: var(--sc-gold-bg); color: var(--sc-ink); border-color: var(--sc-line); box-shadow: var(--sc-gold-shadow); }
.sw-end__btn.sw-hb:not(.sw-hb--warn):not(.sw-hb--ghost):not([data-over]):not(:disabled):active { box-shadow: var(--sc-gold-shadow-down); }
.sw-end__sub { color: inherit; opacity: 0.85; }
/* Spoken only (a separator in an accessible name). Opacity 0 also tells the clipped-text check
   (ui/clip.ts) it is not a cut line; screen readers still read it. */
.sw-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; opacity: 0; }
/* The pause sheet's Sound switch: "On" reads as lit, "Off" as dim. */
.sw-switch { min-width: 72px; }
.sw-switch[aria-checked="true"] { background: var(--sc-gold-bg); color: var(--sc-ink); border-color: var(--sc-line); }
.sw-switch[aria-checked="false"] { background: rgba(16, 28, 32, 0.94); color: var(--sc-soft); }
.sw-end__fc { color: var(--sc-text); }
.sw-end__fc[data-warn] { color: var(--sc-gold); }

/* ---- The coach strip: storm glass, bone words; good news green, bad news ember ---- */
.sw-read__lead { color: var(--sc-text); }
.sw-read__part[data-tone="good"] { color: #7fe3ad; }
.sw-read__part[data-tone="bad"] { color: #ff9a82; }
.sw-read__sep { color: var(--sc-soft); }

/* ---- Banner: a ribbon ---- */
.sw-banner { background: var(--sc-glass-solid); }
.sw-banner__title { color: var(--sc-text); text-shadow: 0 3px 0 var(--sc-line); }
.sw-banner__note { color: var(--sc-soft); }
/* calm15 (one meaning per colour): red is a threat on the board, not the enemy's turn banner. */
.sw-banner[data-step="drowned"] .sw-banner__title, .sw-banner[data-step="phase"] .sw-banner__title { color: var(--sc-text); }
.sw-banner[data-step="player"] .sw-banner__title { color: var(--sc-gold); }

/* ---- Inspect card ---- */
.sw-insp { background: var(--sc-glass-solid); box-shadow: var(--sc-glass-shadow); }
.sw-insp[data-wright] { border-left: 3px solid var(--sc-line); }
.sw-insp__meta, .sw-insp__line[data-tag] { color: var(--sc-soft); }
.sw-insp__line[data-intent] { color: #ff8a6e; }
.sw-insp__pip { border-color: var(--sc-line); background: rgba(185, 205, 202, 0.25); border-radius: 2px; }
.sw-insp__pip[data-on] { background: var(--sc-heal); }
.sw-insp__hp[data-wounded] .sw-insp__pip[data-on] { background: var(--sc-threat); border-color: var(--sc-line); }
.sw-insp__tag { border-color: var(--sc-soft); color: var(--sc-text); }
.sw-insp__tag[data-tag="wounded"] { border-color: var(--sc-threat); color: #ff8a6e; }
/* hud17: the boss card's "More": the only live control on a pass-through card. */
.sw-insp__more[hidden], .sw-insp__morebtn[hidden] { display: none; }
.sw-insp__morebtn { pointer-events: auto; align-self: flex-start; margin: 2px -6px -4px; padding: 6px 6px; min-height: 32px;
  background: none; border: 0; color: var(--sc-soft); font: inherit; font-size: 13px; font-weight: 800;
  text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
/* A tile's tip (hud8): a small glass bubble over the tapped tile with a tail pointing at it, so
   the action bar under the thumb never goes away. */
.sw-insp[data-tip] { overflow: visible; padding: 7px 12px 8px; gap: 2px; border-width: 2px; border-radius: 12px;
  animation: sc-tip-in 0.14s ease-out both; }
.sw-insp[data-tip] .sw-insp__meta { display: none; }
.tc-overlay .sw-insp[data-tip] .sw-insp__name { font-size: 16px; }
.tc-overlay .sw-insp[data-tip] .sw-insp__line { font-size: 14px; line-height: 1.3; }
.sw-insp[data-tip]::after { content: ''; position: absolute; left: var(--sw-tip-x, 50%); bottom: -11px;
  margin-left: -9px; border: 9px solid transparent; border-bottom: 0; border-top: 10px solid rgba(16, 28, 32, 0.98);
  filter: drop-shadow(0 2px 0 rgba(6, 15, 18, 0.8)); }
.sw-insp[data-tip][data-below]::after { bottom: auto; top: -11px; border-top: 0;
  border-bottom: 10px solid rgba(42, 66, 72, 0.98); filter: drop-shadow(0 -2px 0 rgba(6, 15, 18, 0.8)); }
@keyframes sc-tip-in { from { opacity: 0; transform: translateY(4px) scale(0.96); } to { opacity: 1; transform: none; } }

/* ---- Engine panels (pause, Almanac, result): the chunky card ---- */
.tc-panel.sw-panel-host { background: var(--sc-glass-solid); border: 3px solid var(--sc-line); border-radius: 20px;
  color: var(--sc-text); box-shadow: inset 0 0 0 1px var(--sc-rim), inset 0 1px 0 rgba(225, 245, 240, 0.22),
  inset 0 0 28px rgba(120, 190, 195, 0.1), 0 5px 0 rgba(2, 8, 10, 0.8), 0 18px 40px rgba(0, 0, 0, 0.5); }
.tc-panel-host:has(.sw-panel-host) .tc-backdrop { background: var(--sc-scrim); }
.sw-panel { color: var(--sc-text); }
.sw-panel__title { font-family: var(--sc-font); color: var(--sc-text); text-shadow: 0 3px 0 var(--sc-line); }
.sw-panel__note { color: var(--sc-soft); font-size: 16px; }
.sw-panel__stats dt { color: var(--sc-soft); }
.sw-panel__stats dd[data-tone="bad"] { color: #ff8a6e; }
.sw-panel__good { color: var(--sc-gold); font-size: 16px; }
/* hearts18: the heroes' health, by name, beside a hero heart. */
.sw-panel__heroes { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 0;
  color: var(--sc-text); font-size: 16px; font-weight: 700; }
.sw-panel__heart { color: var(--sc-heart); font-size: 1.2em; line-height: 1; }
.sw-panel .sw-hb { min-height: 52px; font-size: 20px; }
.sw-panel .sw-hb.sw-hb--primary { min-height: 60px; font-size: 24px; }
.sw-seg__label { font-size: 16px; }
.sw-vol { accent-color: var(--sc-gold); }
.sw-panel p.sw-alm__fx { color: var(--sc-text); font-size: 16px; }

/* The result: big stars on a win, a warm heart on a loss, then the words. */
.sw-result { align-items: stretch; text-align: center; }
.sw-result .sw-panel__title { font-size: 48px; text-align: center; }
.sw-result[data-outcome="won"] .sw-panel__title { color: var(--sc-gold); }
.sw-result .sw-panel__stats { text-align: left; background: rgba(6, 15, 18, 0.45); border-radius: 12px;
  padding: 8px 12px; }
.sw-result__stars { display: flex; justify-content: center; align-items: flex-end; gap: 6px; margin: -4px 0 0; }
/* polish14: the pop never grows a star past its own box (no overshoot past scale 1, the turn
   ends before full size), so the panel's scroll box never widens mid-animation: the layout
   check (and buttons.spec) read it stable at any moment. */
.sw-result__star { display: block; color: rgba(185, 205, 202, 0.22); animation: sc-star-in 0.42s cubic-bezier(.2,.9,.3,1) both; }
.sw-result__star .sw-ico { width: 64px; height: 64px; stroke-width: 1.4; }
.sw-result__star:nth-child(2) .sw-ico { width: 84px; height: 84px; }
.sw-result__star:nth-child(2) { animation-delay: 0.18s; }
.sw-result__star:nth-child(3) { animation-delay: 0.36s; }
/* fix26a (panel23d #4): the bonus goal's star pops, then shimmers twice (gone under reduced motion). */
.sw-result__star[data-bonus] { animation: sc-star-in 0.42s cubic-bezier(.2,.9,.3,1) both,
  sw-result-shimmer 0.56s ease-in-out 2; }
.sw-result__star:nth-child(2)[data-bonus] { animation-delay: 0.18s, 0.6s; }
.sw-result__star:nth-child(3)[data-bonus] { animation-delay: 0.36s, 0.78s; }
@keyframes sw-result-shimmer { 0%, 100% { filter: drop-shadow(0 0 12px rgba(243, 227, 189, 0.6)); }
  50% { filter: brightness(1.45) drop-shadow(0 0 20px rgba(255, 236, 170, 0.95)); } }
.sw-result__star[data-on] { color: var(--sc-gold); filter: drop-shadow(0 0 12px rgba(243, 227, 189, 0.6)); }
@keyframes sc-star-in { 0% { transform: scale(0.3) rotate(-20deg); opacity: 0; } 60% { transform: scale(0.9) rotate(0deg); opacity: 1; }
  100% { transform: none; opacity: 1; } }
.sw-result[data-outcome="lost"] .sw-panel__title { font-size: 38px; color: var(--sc-gold);
  text-shadow: 0 3px 0 var(--sc-line); text-transform: none; }
/* One gold button, full width; the rest step back as quiet text buttons (D-032: "Give up"). */
.sw-result .sw-panel__row { flex-direction: column; align-items: stretch; gap: 6px; }
.sw-result .sw-panel__row .sw-hb:not(.sw-hb--primary) { background: transparent; border-color: transparent;
  box-shadow: none; color: var(--sc-soft); font-size: 18px; min-height: 44px; margin: 0; text-decoration: underline;
  text-decoration-thickness: 2px; text-underline-offset: 4px; }
.sw-result .sw-panel__row .sw-hb:not(.sw-hb--primary):active { transform: none; color: var(--sc-text); }
.sw-result__crest { display: flex; justify-content: center; color: var(--sc-town); }
.sw-result__crest .sw-ico { width: 64px; height: 64px; filter: drop-shadow(0 0 10px rgba(232, 50, 60, 0.5)); }
/* 0 hearts left: the heart is empty, never a full one beside "0 / 10" (uxa11y #7). */
.sw-result__crest[data-empty] .sw-ico { fill: rgba(6, 15, 18, 0.55); stroke: var(--sc-threat); stroke-width: 2; filter: none; }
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
/* hearts18: the town is a house, its count and the word "Town" under it; no row of marks (the
   count says it, and ten marks read as ten houses or ten lives). */
${PP} .sw-glass { width: 104px; flex: none; padding: 4px 6px; gap: 0; justify-content: center; }
${PP} .sw-glass .sw-label.sw-glass__label { display: block; text-align: center; font-size: 13px; line-height: 1.1;
  letter-spacing: 0.12em; text-transform: uppercase; }
${PP} .sw-glass__row { justify-content: center; gap: 6px; }
${PP} .sw-glass__house { width: 24px; height: 24px; }
${PP} .sw-glass__num { font-size: 24px; line-height: 1; }
${PP} .sw-glass__marks { display: none; }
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
${PP} .sw-alm__name { font-size: 18px; flex: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
${PP} .sw-alm__band { font-size: 13px; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  max-width: 100%; }
${PP} .sw-alm__name { line-height: 1; }
${PP} .sw-alm__short { display: none; }
/* hud17 (casual 025, itb #10): one weather widget, now and next. Line 1 is this turn ("RAIN on
   puddles"), line 2 next turn ("Next: Wind"); the floating "Next turn" chip that disagreed with
   the badge is gone. Other layouts keep the card's own "Next" line. */
.sw-alm__now { display: contents; }
${PP} .sw-alm__now { display: flex; align-items: baseline; gap: 5px; min-width: 0; }
.sw-alm__then { display: none; }
${PP} .sw-alm__then { display: block; font-size: 12px; font-weight: 700; line-height: 1.15; color: var(--sc-soft);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
${PP} .sw-alm__then[hidden] { display: none; }
${PP} .sw-alm__then-name { font-size: 13px; font-weight: 800; color: var(--sc-text); }
${PP} .sw-alm__then::before { content: '→ '; }
${PP} .sw-alm__titles { justify-content: center; gap: 1px; }
/* Sound lives in the pause sheet upright (hud17: two rows, not three); the bar keeps pause. */
${PP} .sw-turn__btns .sw-hb[data-act="sound"] { display: none; }
${PP} .sw-alm[data-none] .sw-glyph { display: none; }
/* A boss battle's "14 · Boss" widens the turn box: the weather chip gives up its icon so the band's
   two lines still fit (boss-turn e2e at 390 and 360 px). */
${PP} .tc-region[data-region="top"]:has(.sw-turn__boss:not([hidden])) .sw-alm .sw-glyph { display: none; }
/* battles13: so does a regular battle's goal line ("Turn 2/4 ★★☆ / Hold the shore"). */
${PP} .tc-region[data-region="top"]:has(.sw-turn__aim:not([hidden])) .sw-alm .sw-glyph { display: none; }
/* integrate15: with the goal line at 390 wide the band ("On puddles") fits in the display face but
   not in the fallback face shown while the fonts load (68 px in 66): the clip check caught it as
   the first battle laid out (mobile.spec, story13). 2 px less side padding each way and 14 px
   (the 360 px size) leave room in either face. */
${PP} .tc-region[data-region="top"]:has(.sw-turn__aim:not([hidden])) .sw-alm { padding: 0 6px; }
${PP} .tc-region[data-region="top"]:has(.sw-turn__aim:not([hidden])) .sw-alm__band { font-size: 13px; }
/* On the narrowest phones (360 px) the chip keeps its name and the sheet a tap opens; the band
   ("On puddles") gives way to the goal line. */
@media (max-width: 379px) {
  ${PP} .tc-region[data-region="top"]:has(.sw-turn__aim:not([hidden])) .sw-alm__band { display: none; }
  /* gate37: at Larger text with the Tempest tag the forecast ("→ Frost") has under a word's width
     here and split mid-word ("Fro/st"); it gives way, and stays in the sheet. */
  ${LT} ${PP} .tc-region[data-region="top"]:has(.sw-turn__aim:not([hidden])):has(.sw-turn__level:not([hidden])) .sw-alm__then { display: none; }
}
/* i18n22: another locale's words run longer ("En charcos", "Próximo: Lluvia"): the chip's two
   lines wrap and shrink instead of clipping. English keeps its one-line layout. */
:root[data-locale]:not([data-locale="en"]) ${PP} .sw-alm__now { flex-wrap: wrap; row-gap: 0; }
:root[data-locale]:not([data-locale="en"]) ${PP} .sw-alm__name { font-size: clamp(13px, 4vw, 16px); }
:root[data-locale]:not([data-locale="en"]) ${PP} .sw-alm__band,
:root[data-locale]:not([data-locale="en"]) ${PP} .sw-alm__then { white-space: normal; overflow: visible;
  text-overflow: clip; overflow-wrap: break-word; font-size: 11px; line-height: 1.05; }
:root[data-locale]:not([data-locale="en"]) ${PP} .sw-alm__then-name { font-size: 11px; }
:root[data-locale]:not([data-locale="en"]) ${PP} .tc-region[data-region="top"]:has(.sw-turn__aim:not([hidden])) .sw-alm__band { font-size: 11px; }
:root[data-locale]:not([data-locale="en"]) ${PP} .sw-end > .sw-end__btn,
:root[data-locale]:not([data-locale="en"]) ${PP} .sw-end > .sw-abil__confirm { font-size: 14px; line-height: 1;
  letter-spacing: 0; padding: 2px; }
/* fix30a (panel23f-b: "¿TERMINAR TURNO?" was clipped): the button's word may wrap to two lines,
   balanced, rather than run past the button's edge. */
:root[data-locale]:not([data-locale="en"]) ${PP} .sw-end__btn > .sw-end__word { white-space: normal;
  text-wrap: balance; max-width: 100%; overflow-wrap: anywhere; }
:root[data-locale]:not([data-locale="en"]) ${PP} .sw-end__sub,
:root[data-locale]:not([data-locale="en"]) ${PP} .sw-abil__confirm-sub { font-size: 10px; line-height: 1.05;
  white-space: normal; overflow: visible; text-overflow: clip; }
/* fit34 (panel23i-b): the same button on a phone on its side. Its slot is 50 px and the column
   100 px, so "FIN DEL TURNO" over "2 golpes a casas" is two lines twice: set tight and a size
   down, it stays short enough for the controls over it to step clear (hud/render.ts fitEnd). */
:root[data-locale]:not([data-locale="en"]) ${PL} .sw-end > .sw-end__btn,
:root[data-locale]:not([data-locale="en"]) ${PL} .sw-end > .sw-abil__confirm { font-size: 15px; letter-spacing: 0; }
:root[data-locale]:not([data-locale="en"]) ${PL} .sw-end__btn > .sw-end__word { text-wrap: balance; max-width: 100%; }
:root[data-locale]:not([data-locale="en"]) ${PL} .sw-ctl .sw-ctl__lines { font-size: 12px; line-height: 1.05;
  overflow: visible; }
/* fix26b: Tempest drops the Hint, and es "Último paso" spilled its narrow Undo at 640x360. */
@media (max-width: 700px) {
  :root[data-locale]:not([data-locale="en"]) ${PL} .sw-ctl .sw-ctl__lines { white-space: normal; }
}
:root[data-locale]:not([data-locale="en"]) ${PL} .sw-turn__text,
:root[data-locale]:not([data-locale="en"]) ${PL} .sw-turn__num { white-space: normal; overflow-wrap: anywhere; min-width: 0; }
:root[data-locale]:not([data-locale="en"]) ${PL} .sw-turn__num { font-size: 13px; }
${LARGE_FIT_CSS}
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
/* battles13: the one goal badge, portrait only: three small lines in the 60 px bar, "★★☆" over
   "Turn 2/4" over "Hold the shore". Calm: body type, soft colour, the stars small and gold (an
   unlit one is faint). Kept narrow so the weather chip's two lines still fit beside it. Elsewhere
   the head unwraps and the slot reads as before ("Turn" over "2/4"). */
.sw-turn__head { display: contents; }
.sw-turn__stars, .sw-turn__aim { display: none; }
${PP} .sw-turn__text { gap: 1px; }
${PP} .sw-turn__head { display: inline-flex; align-items: baseline; white-space: pre; }
${PP} .sw-turn__head .sw-turn__word { font-size: 15px; line-height: 1.05; color: var(--sc-text); font-weight: 800; }
${PP} .sw-turn__head .sw-turn__num { font-size: 15px; line-height: 1.05; }
${PP} .sw-turn__stars { display: inline-flex; gap: 1px; line-height: 1; }
/* A boss fight has no stars row and no goal line: one line, "Turn 2 · Boss", as a regular
   battle's "Turn 1 of 5" (tidy18: it wrapped to "Turn" over "2 · Boss"; boss-turn e2e). */
${PP} .sw-turn__text:has(.sw-turn__boss:not([hidden])) .sw-turn__stars { display: none; }
.sw-turn__star::before { content: '★'; font-size: 11px; color: rgba(221, 210, 179, 0.28); }
.sw-turn__star[data-lit]::before { color: var(--sc-gold); }
${PP} .sw-turn__aim { display: block; font-family: var(--sw-font-body); font-weight: 700; font-size: 12px;
  line-height: 1.1; color: var(--sc-soft); white-space: nowrap; text-transform: none; letter-spacing: 0; }
${PP} .sw-turn__aim[hidden] { display: none; }
/* depth24: the bonus goal's chip (the third star). fix25a (panel23c #2): a labelled pill in every
   layout ("★ Chasm drop 0/2", "★ Win by T4"), 12 px+ (px sizes follow the text scale).
   Desktop: its own line under the turn count. Portrait: the third line of the turn box, in place
   of the aim (the turn's title still names the goals). Phone landscape: the 35 px box has no room,
   so the pill hangs in the top-bar corner beside it. */
.sw-turn__bonus { display: flex; align-items: center; width: fit-content; margin-top: 4px; font-size: 13px;
  gap: 3px; padding: 2px 7px 2px 5px; border-radius: 999px; text-transform: none; white-space: nowrap;
  letter-spacing: 0; font-family: var(--sw-font-body); font-weight: 800; line-height: 1.15; }
.sw-turn__bonus[hidden] { display: none; }
/* fix26a (panel23d #3): the pill is a button; it opens the bonus card below. */
button.sw-turn__bonus { border: 0; cursor: pointer; pointer-events: auto; }
/* As a button it lost its words' size to '.sw-hud button { font: inherit }' (22 px on desktop,
   overflowing the turn box): restate them at a specificity that beats it, under the PP/PL sizes. */
.sw-hud button.sw-turn__bonus { font-family: var(--sw-font-body); font-size: 13px; font-weight: 800; line-height: 1.15; }
/* The pill's tap area is 44 px tall (the HUD's tap-size rule) while it looks as before: a
   transparent border the background does not paint, pulled back by a negative margin so the
   layout is unchanged. Desktop grows it upward over the turn words (nothing tappable there);
   portrait mostly upward, 3 px down, so it stays inside the top bar in every scene and text size
   (the pill sits 28-42 px down); landscape, whose pill hangs centred beside the box, both ways. */
.sw-hud button.sw-turn__bonus { background-clip: padding-box; border: 0 solid transparent;
  border-top-width: 25px; margin-top: -21px; }
${PP} button.sw-turn__bonus { border-top-width: 28px; border-bottom-width: 3px; margin: -28px 0 -3px; }
/* At Larger (130%) text the pill sits lower in a fuller turn box: the 3 px down would spill the box, and 28 up already reaches 44 px. */
${LARGER} ${PP} button.sw-turn__bonus { border-bottom-width: 0; margin-bottom: 0; }
/* fix30a (panel23f-b #2: at Larger text the earned "★✓" pill's lower half sat under the bar below):
   the stars' row was a 24 px line for 15 px stars, and the three lines ran 61 px in the 48 px box.
   The row takes its stars' height and the pill a tight line, so the box holds all three. */
${LARGER} ${PP} .sw-turn__stars { --tc-text-scale: 1; font-size: 15px; line-height: 1; }
${LARGER} ${PP} .sw-hud button.sw-turn__bonus, ${LARGER} ${PP} button.sw-turn__bonus { line-height: 1.05; }
/* polish32 (panel23h-b: "the ★✓ pill's tab tucks under Turn 1 of 5"): a 999 px radius on the 44 px
   tap box left the painted pill (its padding box, under a 28 px clear top border) a flat top, a
   tab hanging off the turn words. The radius is the painted pill's own (outer = inner + border),
   and at Larger it sits 2 px lower, clear of the turn line. */
${PP} button.sw-turn__bonus { border-radius: 9px / 37px 37px 12px 12px; }
${LARGER} ${PP} button.sw-turn__bonus { border-radius: 9px / 37px 37px 9px 9px; margin-top: -26px; }
${PL} button.sw-turn__bonus { border: 12px solid transparent; border-left-width: 0; border-right-width: 0;
  margin: 0; box-shadow: inset 0 0 0 2px rgba(6, 15, 18, 0.8); }
/* fix29a (panel23e #1): the done/missed tones ('.sw-chip[data-tone]', the landscape done rule) set
   the 'background' shorthand, which resets the clip to border-box: the green/red then filled the
   whole 44 px tap border, a blob over the turn count and stars. The clip always wins here. */
.sw-hud button.sw-turn__bonus, .sw-hud button.sw-turn__bonus[data-tone] { background-clip: padding-box !important; }
/* A missed goal adds a "Missed" tag. Desktop: the tag wraps under the goal rather than widen the
   turn box past its slot. Portrait: just "☆ Missed" (the card and aria label keep the goal), and
   on narrow phones the pill stops at 132 px so the weather chip keeps its room (fix26c measured). */
.sw-turn__text { min-width: 0; }
.sw-turn__bonus { max-width: 100%; flex-wrap: wrap; }
${PL} .sw-turn__bonus { max-width: none; flex-wrap: nowrap; }
${PP} .sw-turn__bonus { flex-wrap: nowrap; }
${PP} .sw-turn__bonus[data-state="failed"] .sw-turn__bonuslabel { display: none; }
/* fix29a: at Larger text an earned goal's name ("★Bolt through water✓") left the weather card too
   narrow and its words spilled down: upright it is "★✓" in green there, as a miss is "☆ Missed"
   (the bonus card and the aria label keep the goal). */
${LARGER} ${PP} .sw-turn__bonus[data-state="done"] .sw-turn__bonuslabel { display: none; }
/* fix26a's "Chasm drop" is longer than "Edge drop" was: at 360 px the pill widened the turn box
   until the weather chip's "Next: Wind" was cut. Phones up to 400 px trim the pill's padding and weight
   and the turn box's gap (about 8 px back). */
@media (max-width: 400px) {
  ${PP} button.sw-turn__bonus { padding: 0 4px 0 1px; gap: 0; font-weight: 700; }
  ${PP} .sw-turn { gap: 3px; }
}
/* fix29a (panel23e #4): the round end no longer clips the last glyph ("Rayo por agua 0/2") and
   the pill keeps a 3 px gap from the pause button (it sat 1 px from it). */
@media (max-width: 380px) { ${PP} button.sw-turn__bonus { max-width: 132px; } }
/* fix29a: at 380 px and under the weather chip's "Next: Wind" needs those 4 px back (board5 at
   360 px measured): the pill keeps the old tight padding and gap there. */
@media (max-width: 380px) {
  ${PP} button.sw-turn__bonus { padding: 0 2px 0 1px; }
  /* polish32 (panel23h-b: at 360 "★Win by T3" touched the pause button, 1 px apart): 4 px. The
     weather card gives the room; when it runs short its fit drops "Next:" (hud/render.ts). */
  ${PP} .sw-turn { gap: 4px; }
}
.sw-turn__bonus:focus-visible { outline: 2px solid var(--sc-gold); outline-offset: 2px; }
.sw-bonus-card { position: fixed; left: 50%; top: 84px; transform: translateX(-50%); z-index: 32;
  width: min(320px, calc(100vw - 24px)); box-sizing: border-box; padding: 10px 36px 12px 14px;
  border-radius: 14px; background: var(--sc-glass-solid, rgba(16, 28, 32, 0.96)); color: var(--sc-text);
  border: 3px solid rgba(6, 15, 18, 0.85); box-shadow: var(--sc-glass-shadow); pointer-events: auto;
  font-family: var(--sw-font-body); font-size: 15px; line-height: 1.3; text-transform: none; letter-spacing: 0; }
.sw-bonus-card[hidden] { display: none; }
.sw-bonus-card p { margin: 4px 0 0; }
.sw-bonus-card__title { font-family: var(--sw-font-display); font-weight: 900; font-size: 16px; color: var(--sc-gold); }
.sw-bonus-card__goal { font-weight: 800; }
.sw-bonus-card__progress { color: var(--sc-soft); font-weight: 700; }
.sw-bonus-card[data-state="done"] .sw-bonus-card__progress { color: var(--sc-heal); }
.sw-bonus-card__where { color: var(--sc-soft); font-size: 14px; }
.sw-bonus-card__close { position: absolute; top: 6px; right: 6px; width: 28px; height: 28px; border: 0;
  border-radius: 8px; background: rgba(200, 235, 230, 0.12); color: var(--sc-text); font-size: 14px; cursor: pointer; }
.sw-bonus-card__close:focus-visible { outline: 2px solid var(--sc-gold); outline-offset: 1px; }
${PP} .sw-bonus-card { top: calc(env(safe-area-inset-top, 0px) + 96px); }
${PL} .sw-bonus-card { top: calc(env(safe-area-inset-top, 0px) + 52px); left: auto;
  right: calc(env(safe-area-inset-right, 0px) + 12px); transform: none; width: min(300px, 46vw); }
.sw-turn__bonusnum { display: none; }
.sw-turn__bonus::before { content: '★'; color: var(--sc-gold); }
.sw-turn__bonus[data-state="done"]::before { color: var(--sc-ink); }
.sw-turn__bonus[data-state="done"]::after { content: '✓'; }
/* fix26b (panel23d #6): a missed goal is a hollow star, the goal still readable, and a small
   "Missed" tag (battle.bonus.state.failed) in place of the struck-through ✕. */
.sw-turn__bonus[data-state="failed"]::before { content: '☆'; color: rgba(221, 210, 179, 0.7); }
.sw-turn__bonusmiss:empty { display: none; }
.sw-turn__bonusmiss { flex: 0 0 auto; margin-left: 3px; padding: 0 5px; border-radius: 999px;
  background: rgba(190, 74, 58, 0.9); color: #fff4ea; font-size: 0.85em; font-weight: 900; line-height: 1.35; }
.sw-turn__bonus[data-state="failed"] .sw-turn__bonuslabel { color: rgba(221, 210, 179, 0.85); }
/* gap33b (PM: the ★ outlook without a Hint tap): a pending goal's tag in the same slot says where
   following the Hint leads it: "On track" (green) or "At risk" (amber). Dark ink on both. */
.sw-turn__bonus[data-outlook="track"] .sw-turn__bonusmiss { background: var(--sc-heal); color: var(--sc-ink); }
.sw-turn__bonus[data-outlook="risk"] .sw-turn__bonusmiss { background: var(--sc-gold); color: var(--sc-ink); }
/* Upright, the tag takes the goal's name's place (the count stays: "★ 0/2 At risk"), so the turn
   box is no wider than with the name and the weather card keeps its room at 360 px and at Larger
   text. The bonus card (a tap) and the aria label still name the goal. */
${PP} .sw-turn__bonus[data-state="pending"][data-outlook] .sw-turn__bonuslabel { display: none; }
${PP} .sw-turn__bonus[data-state="pending"][data-outlook] .sw-turn__bonusnum:not(:empty) { display: inline; margin-left: 1px; }
${PL} .sw-turn { position: relative; }
${PL} .sw-turn__bonus { position: absolute; right: calc(100% + 6px); top: 50%; transform: translateY(-50%);
  margin: 0; font-size: 12px; padding: 3px 8px 3px 6px; background: var(--sc-glass-solid, rgba(16, 28, 32, 0.92));
  border: 2px solid rgba(6, 15, 18, 0.8); box-shadow: var(--sc-glass-shadow); color: var(--sc-text); }
${PL} .sw-turn__bonus[data-state="done"] { background: var(--sc-heal); color: var(--sc-ink); }
/* fix26b (panel23d #4): a small "Tempest" tag in the turn slot while that level is on. */
.sw-turn__level[hidden] { display: none; }
.sw-turn__level { display: block; font-family: var(--sw-font-body); font-size: 10px; font-weight: 900; line-height: 1.1;
  letter-spacing: 0.04em; text-transform: uppercase; color: #f2b48a; white-space: nowrap; }
/* fix26b (panel23d #2): landscape showed neither the stars in reach nor the battle's name (portrait
   reads both in its badge). fix26c: the stars sat as a tab under the turn box, on the first hero
   card's top border; they now sit left of the turn box under the bonus chip (the third star's goal
   over the stars in reach), with the battle's name and the level tag below them. */
${PL} .sw-turn__stars { display: flex; position: absolute; right: calc(100% + 6px); top: calc(50% + 16px);
  gap: 0; padding: 1px 4px; border-radius: 6px; background: var(--sc-line); line-height: 1; pointer-events: none;
  --tc-text-scale: 1; --sw-text-floor: 0px; }
${PL} .sw-turn__aim[data-name], ${PL} .sw-turn__level { display: block; position: absolute;
  right: calc(100% + 6px); top: calc(50% + 38px); padding: 3px 7px; border-radius: 8px; background: var(--sc-line);
  color: var(--sc-gold); pointer-events: none; font-family: var(--sw-font-body); font-size: 11px; font-weight: 800;
  line-height: 1; white-space: nowrap; text-transform: none; letter-spacing: 0; }
${PL} .sw-turn__level { color: #f2b48a; text-transform: uppercase; letter-spacing: 0.04em; }
${PL} .sw-turn__aim[data-name]:not([hidden]) ~ .sw-turn__level { top: calc(50% + 60px); }
${PL} .sw-turn__text:has(.sw-turn__boss:not([hidden])) .sw-turn__aim[data-name],
${PL} .sw-turn__text:has(.sw-turn__boss:not([hidden])) .sw-turn__level { top: calc(50% + 16px); }
${PL} .sw-turn__text:has(.sw-turn__boss:not([hidden])) .sw-turn__aim[data-name]:not([hidden]) ~ .sw-turn__level {
  top: calc(50% + 38px); }
${PL} .sw-turn__level[hidden] { display: none; }
${PL} .sw-turn__text:has(.sw-turn__boss:not([hidden])) .sw-turn__stars { display: none; }
${PP} .sw-turn__text { display: grid; grid-template-columns: auto; justify-content: center;
  justify-items: center; align-items: center; row-gap: 1px; }
${PP} .sw-turn__bonus { grid-column: 1 / -1; margin: 0; font-size: 12px; padding: 0 4px 0 3px; gap: 1px;
  max-width: 100%; overflow: hidden; box-shadow: inset 0 0 0 1px rgba(221, 210, 179, 0.22); }
${PP} .sw-turn__bonus[data-state="pending"] { background: rgba(6, 15, 18, 0.55); }
${PP} .sw-turn__bonuslabel { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
${PP} .sw-turn__head, ${PP} .sw-turn__aim { grid-column: 1 / -1; }
${PP} .sw-turn__text:has(.sw-turn__bonus:not([hidden])) .sw-turn__aim { display: none; }
/* fix30a (panel23f-a: the TEMPEST tag, a fourth line, was cut under the bar below on battle 3):
   upright it sits beside the stars, on their row, so the box keeps three lines. A boss fight has
   no stars row: there the tag keeps a row of its own (its turn line is one line). */
${PP} .sw-turn__stars { grid-column: 1; grid-row: 1; }
${PP} .sw-turn__text:has(.sw-turn__level:not([hidden])) { grid-template-columns: auto auto; column-gap: 4px; }
${PP} .sw-turn__level { grid-column: 2; grid-row: 1; justify-self: start; line-height: 1; }
/* A tag, not read chrome: at Larger text a 15 px floor made it and the stars beside it wider than
   the turn line, and squeezed the weather card (360x640). Both keep their drawn sizes there. */
${LARGER} ${PP} .sw-turn__level, ${LARGER} ${PP} .sw-turn__text:has(.sw-turn__level:not([hidden])) .sw-turn__stars {
  --tc-text-scale: 1; --sw-text-floor: 0px; }
${LARGER} ${PP} .sw-turn__level { font-size: 11px; }
${PP} .sw-turn__text:has(.sw-turn__boss:not([hidden])) .sw-turn__level { grid-column: 1 / -1; grid-row: auto;
  justify-self: center; }
/* fix25a: "Bonus ★ earned", a brief stamp over the board the moment the goal is met. */
.sw-bonus-stamp { position: fixed; left: 50%; top: 34%; z-index: 31; pointer-events: none;
  transform: translate(-50%, -50%) rotate(-4deg); padding: 6px 16px; border-radius: 14px;
  background: var(--sc-gold); color: var(--sc-ink); border: 3px solid var(--sc-line, #060f12);
  box-shadow: 0 4px 0 rgba(2, 8, 10, 0.5); font-family: var(--sw-font-display); font-weight: 900;
  font-size: 22px; white-space: nowrap; animation: sw-bonus-stamp 1.6s ease-out forwards; }
@keyframes sw-bonus-stamp {
  0% { opacity: 0; transform: translate(-50%, -50%) rotate(-4deg) scale(1.6); }
  12% { opacity: 1; transform: translate(-50%, -50%) rotate(-4deg) scale(1); }
  80% { opacity: 1; }
  100% { opacity: 0; transform: translate(-50%, -60%) rotate(-4deg) scale(1); } }
${PL} .sw-bonus-stamp { top: 22%; font-size: 18px; }
/* fix29b: earned by the winning blow, low and late, so SAVED! and TOWN SAFE! both read. */
.sw-bonus-stamp[data-win] { top: 70%; animation-fill-mode: both; }
${PL} .sw-bonus-stamp[data-win] { top: 80%; }
@media (prefers-reduced-motion: reduce) { .sw-bonus-stamp { animation: none; } }
${PP} .sw-turn__btns { gap: 4px; }
${PP} .sw-turn__btns .sw-hb { margin-bottom: 0; }

/* The help bubble. */
${PP} .sw-read { background: var(--sc-glass-solid); color: var(--sc-text); border: 3px solid rgba(6, 15, 18, 0.85);
  border-radius: 16px; font-size: 16px; padding: 0 12px; box-shadow: var(--sc-glass-shadow); position: relative; }
${PP} .sw-read[data-empty] { visibility: hidden; }
${PP} .sw-read[data-help] { font-size: 16px; }
${PP} .sw-read .sw-read__body, ${PP} .sw-read[data-help] .sw-read__body { color: var(--sc-text); font-weight: 700; }
${PP} .sw-read__line { line-height: 1.15; }
/* polish14 (D-037): the cue's "Next ›" is a secondary step, not a second gold button beside End
   turn: a neutral outlined chip in the bubble's own ink. */
${PP} .sw-read[data-more] .sw-read__body::after { border-color: rgba(255, 255, 255, 0.55); color: var(--sc-text);
  background: rgba(255, 255, 255, 0.1); border-width: 2px; }

/* hud13 (wave 13): the dock. One row: three hero faces (HP on the badge), Undo, Hint and the one
   gold button. The names are in each face's label and on the ability card; the face is the
   button. Above it, the picked hero's ability card and its ✕ (the card lane). */
${PP} .tc-region[data-region="bottom"] { column-gap: 6px; align-items: center; flex-wrap: nowrap; }
/* fix25b (panel23c: Hint moved x=137/195/253 as the roster grew): the face row always holds three
   slots, so Undo, Hint and the gold button keep one place from the first battle to the last. */
${PP} .sw-units { gap: 6px; flex: none; min-width: calc(3 * 52px + 2 * 6px); justify-content: flex-start; }
${PP} .sw-wcard { display: flex; align-items: center; justify-content: center; padding: 0; border-radius: 50%;
  width: 52px; height: 52px; min-height: 52px; flex-wrap: nowrap; border-left-width: 3px; }
${PP} .sw-wcard__face { display: block; width: 46px; height: 46px; }
${PP} .sw-wcard__name, ${PP} .sw-wcard__hp, ${PP} .sw-wcard__state { display: none; }
${PP} .sw-wcard[aria-pressed="true"] { transform: translateY(-4px); }
${PP} .sw-units:has(.sw-wcard[data-next]) .sw-wcard[aria-pressed="true"]:not([data-next]) { transform: none; }

/* The card lane: the ability card fills it, the ✕ sits at its end. Move and the ability buttons
   are the card's own taps here (tap the card to aim, tap it again to put it away). */
${PP} .tc-region[data-region="cardLane"] { flex-direction: row; gap: 6px; align-items: stretch; flex-wrap: nowrap; padding-top: 4px; }
${PP} .tc-region[data-region="cardLane"] > .sw-kit { flex: 1 1 auto; min-width: 0; height: auto; }
${PP} .sw-abil { flex: none; height: auto; gap: 0; padding: 0; background: none; border: 0; box-shadow: none;
  min-width: 0; }
${PP} .sw-abil__who, ${PP} .sw-abil__hint, ${PP} .sw-abil__row, ${PP} .sw-abil__move { display: none !important; }
${PP} .sw-abil__act { display: flex; height: 100%; }
${PP} .sw-abil__cancel { width: 48px; min-height: 48px; height: 100%; }
${PP} .sw-abil:not(:has(.sw-abil__cancel:not([hidden]))) { display: none; }

${PP} .sw-ctl { height: 54px; gap: 6px; flex: none; }
${PP} .sw-ctl .sw-hb { flex-direction: column; gap: 0; padding: 2px 4px; font-size: 14px; min-width: 46px; width: 46px; }
${PP} .sw-ctl .sw-ico { width: 24px; height: 24px; }
${PP} .sw-ctl__sub, ${PP} .sw-ctl__long, ${PP} .sw-ctl__lines { display: none; }
/* Restart turn lives in the pause sheet in portrait: two icons and one gold button, no more. */
${PP} .sw-ctl .sw-hb[data-act="restart"] { display: none; }
${PP} .sw-end { height: 54px; flex: 1 1 auto; min-width: 96px; width: auto; }
${PP} .sw-end > .sw-end__btn, ${PP} .sw-end > .sw-abil__confirm { font-size: 20px; width: 100%; height: 100%;
  min-height: 44px; flex: 1 1 auto; flex-direction: column; justify-content: center; gap: 0; padding: 2px 4px;
  overflow: hidden; line-height: 1; }
/* fix25b (panel23c bug 7: "the battle is l…" under END TURN with three heroes): the sublabel wraps
   to a second line, as the Spanish one already did, and is cut only past two. */
${PP} .sw-end__sub, ${PP} .sw-abil__confirm-sub { font-size: 11px; line-height: 1.1; max-width: 100%;
  white-space: normal; text-align: center; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical;
  -webkit-line-clamp: 2; flex: none; }
${PP} .sw-end__fc { display: none !important; }

/* The help line, one slim bubble under the top bar: two short lines at most. */
${PP} .sw-read, ${PP} .sw-read[data-help] { font-size: 14.5px; }
${PP} .sw-read__line { line-height: 1.1; }
${PP} .sw-read[data-long="1"] { font-size: 13px; }
${PP} .sw-read[data-long="2"] { font-size: 12px; }

/* Desktop and tablet: Undo and Restart side by side, Hint on its own row under them (as landscape). */
.tc-overlay:not([data-form-factor^="phone"]) .sw-ctl { flex-wrap: wrap; row-gap: 6px; }
.tc-overlay:not([data-form-factor^="phone"]) .sw-ctl .sw-ctl__hint { flex-basis: 100%; }
/* ipad37: a tablet's right rail is 200 px (1024x680): "Turn 2 of 4" (and at Larger text "Turno 1
   de 4", 144 px) ran under Sound and Pause, and "Deshacer" was cut in its 51 px. The turn words
   wrap between the word and the count when they must, and at Larger text Undo and Restart keep
   their Normal labels with a little less inset, as on a phone on its side (above). */
.tc-overlay:not([data-form-factor^="phone"]) .sw-turn__text { white-space: normal; min-width: 0; }
.tc-overlay:not([data-form-factor^="phone"]) .sw-turn__count,
.tc-overlay:not([data-form-factor^="phone"]) .sw-turn__bonuslabel { white-space: nowrap; }
${LT} .tc-overlay:not([data-form-factor^="phone"]) .sw-ctl .sw-hb:not(.sw-ctl__hint) { --tc-text-scale: 1;
  padding-left: 3px; padding-right: 3px; }
${LT} .tc-overlay:not([data-form-factor^="phone"]) .sw-ctl .sw-ctl__lines { line-height: 1.05; }

/* Narrow phones (360 px): the top bar and the hero buttons give up a little so no word is cut. */
@media (max-width: 380px) {
  ${PP} .tc-region[data-region="top"] { gap: 4px; }
  ${PP} .sw-glass { width: 94px; padding: 4px 5px; }
  ${PP} .sw-glass__num { font-size: 20px; }
  ${PP} .sw-alm { padding: 0 6px; gap: 4px; min-width: 0; }
  ${PP} .sw-alm .sw-glyph { width: 24px; height: 24px; }
  ${PP} .sw-alm__name { font-size: 17px; }
  ${PP} .sw-alm__band { font-size: 12px; }
  ${PP} .sw-glass__house { width: 20px; height: 20px; }
  ${PP} .sw-glass__row { gap: 4px; }
  ${PP} .sw-units { gap: 4px; min-width: calc(3 * 50px + 2 * 4px); }
  ${PP} .sw-wcard { width: 50px; height: 50px; min-height: 50px; }
  ${PP} .sw-wcard__face { width: 42px; height: 42px; }
  ${PP} .tc-region[data-region="bottom"] { column-gap: 4px; }
  ${PP} .sw-ctl { gap: 4px; }
  ${PP} .sw-ctl .sw-hb { min-width: 44px; width: 44px; }
  ${PP} .sw-read, ${PP} .sw-read[data-help] { font-size: 14px; padding: 0 8px; }
  ${PP} .sw-end { min-width: 88px; }
  ${PP} .sw-abil__cancel { width: 46px; }
}

/* ================= Phone landscape: same skin, the corners stay tight ================= */
/* Short landscape phones: the weather card keeps its name and band; the long line is a tap away. */
@media (max-height: 420px) {
  ${PL} .sw-alm__short, ${PL} .sw-alm__more { display: none !important; }
  ${PL} .sw-alm { justify-content: center; }
  ${PL} .sw-alm > .sw-label { display: none; }
  /* hearts18 added the heroes line: smaller stars and title keep the result's buttons on a
     375 px high screen. */
  ${PL} .sw-result__star .sw-ico { width: 40px; height: 40px; }
  ${PL} .sw-result__star:nth-child(2) .sw-ico { width: 52px; height: 52px; }
  ${PL} .sw-result .sw-panel__title { font-size: 30px; }
  ${PL} .sw-panel.sw-result { gap: 4px; }
}
${PL} .sw-glass .sw-label { display: none; }
/* Landscape's town box is 34 px high (layout.ts GLASS_H). hearts18: as in portrait, one line,
   the house, the count and the word, side by side; no row of marks (the count says it), so
   nothing spills out of the box (hud5, uxa11y #4). */
${PL} .sw-glass { flex-direction: row; align-items: center; justify-content: center; gap: 5px;
  padding: 2px 6px; overflow: hidden; }
${PL} .sw-glass__row { justify-content: flex-start; gap: 4px; flex: none; }
${PL} .sw-glass__house { width: 18px; height: 18px; }
${PL} .sw-glass__num { font-size: 17px; line-height: 1; }
${PL} .sw-glass .sw-label.sw-glass__label { display: block; font-size: 11px; line-height: 1;
  text-transform: uppercase; letter-spacing: 0.06em; flex: none; }
${PL} .sw-glass__marks { display: none; }
@media (max-width: 700px) {
  ${PL} .sw-glass__num { font-size: 15px; }
  ${PL} .sw-glass__house { width: 16px; height: 16px; }
  ${PL} .sw-glass { gap: 3px; padding: 2px 4px; }
}
${PL} .sw-turn { background: var(--sc-glass); border: 3px solid rgba(6, 15, 18, 0.8);
  border-radius: var(--sc-radius); box-shadow: var(--sc-glass-shadow); }
${PL} .sw-turn__btns .sw-hb { width: 44px; height: 44px; min-height: 44px; min-width: 44px; margin: 0; }
${PL} .sw-hb { margin-bottom: 3px; }
${PL} .sw-read { background: var(--sc-glass-solid); color: var(--sc-text); border: 2px solid rgba(6, 15, 18, 0.85);
  border-radius: 12px; box-shadow: var(--sc-glass-shadow); }
${PL} .sw-read .sw-read__body, ${PL} .sw-read[data-help] .sw-read__body { color: var(--sc-text); font-weight: 700; }
${PL} .sw-wcard { border-radius: 12px; padding-top: 5px; padding-bottom: 3px; align-content: center; }
${PL} .sw-wcard__name { line-height: 1.1; }
${PL} .sw-abtn > .sw-abtn__ico, ${PL} .sw-abil__move > .sw-abtn__ico { display: none; }
${PL} .sw-abtn__num { top: -6px; right: -4px; min-width: 20px; height: 20px; font-size: 13px; line-height: 16px; }
${PL} .sw-ctl { min-width: 0; flex-wrap: wrap; align-content: stretch; }
${PL} .sw-ctl .sw-hb { flex: 1 1 40%; min-width: 44px; padding: 2px 3px; height: auto; min-height: 44px; }
${PL} .sw-ctl .sw-ctl__hint { flex-basis: 100%; }
${PL} .sw-ctl__hint .sw-ico { display: block; width: 20px; height: 20px; }
${PL} .sw-ctl .sw-ctl__lines { min-width: 0; overflow: hidden; text-align: center; }
/* focus35 (panel23j-b: "Desha-cer", "Reini-ciar turno" at 667x375, Spanish, Larger): a label is
   never cut inside a word, with or without a hyphen. A word too wide for its button sets the
   label a size down instead (hud/render.ts fitLabels). */
${PL} .sw-ctl .sw-ctl__lines { hyphens: manual; overflow-wrap: normal; word-break: normal; }
/* The same words in both orientations (hud5, uxa11y #15): "Undo" and "Restart turn", no sub. */
${PL} .sw-ctl__sub { display: none; }
${PL} .sw-ctl .sw-ctl__long { display: inline; }
${PL} .sw-ctl .sw-hb[data-act="restart"] .sw-ctl__lines { display: block; white-space: normal; line-height: 1.05; }
/* title36 (panel23k-b #4): when Undo's or Restart's word won't fit its half of the column at 12 px
   (Spanish at 667 px: "Deshacer", "Reiniciar"), both show their icons, as upright does
   (hud/render.ts fitLabels). Their names stay their accessible names. */
${PL} .sw-ctl .sw-hb.sw-hb[data-fit="icon"] .sw-ctl__lines { display: none; }
${PL} .sw-ctl .sw-hb.sw-hb[data-fit="icon"] svg.sw-ico { display: block; width: 24px; height: 24px; }
/* cap38: ↶ and ↻ alone read as "redo". Where the full words won't fit, the icon sits over a short
   word ("Atrás", "Repetir"); upright, Undo and Hint always wear theirs. 12 px, one line, never cut:
   a word that won't fit leaves the icon alone (hud/render.ts fitLabels). */
.sw-ctl__cap { display: none; }
${PL} .sw-ctl .sw-hb.sw-hb[data-fit="short"] { flex-direction: column; gap: 1px; }
${PL} .sw-ctl .sw-hb.sw-hb[data-fit="short"] .sw-ctl__lines { display: none; }
${PL} .sw-ctl .sw-hb.sw-hb[data-fit="short"] svg.sw-ico { display: block; width: 18px; height: 18px; }
${PL} .sw-ctl .sw-hb[data-fit="short"] .sw-ctl__cap,
${PP} .sw-ctl .sw-hb:not([data-fit="icon"]) .sw-ctl__cap { display: block; max-width: 100%; overflow: hidden;
  white-space: nowrap; font-size: 12px; line-height: 1; letter-spacing: 0; }
${PP} .sw-ctl .sw-hb:not([data-fit="icon"]) .sw-ico { width: 22px; height: 22px; }
${PP} .sw-ctl .sw-ctl__hint:not([data-fit="icon"]) .sw-ctl__lines { display: flex; max-width: 100%;
  overflow: hidden; white-space: nowrap; font-size: 12px; line-height: 1; letter-spacing: 0; }

@media (prefers-reduced-motion: reduce) {
  .sw-hb { transition: none; }
  .sw-wcard[data-next] .sw-wcard__face, .sw-wcard[data-next] .sw-wcard__name { animation: none; }
  .sw-wcard[aria-pressed="true"] { animation: none; }
  .sw-insp[data-tip] { animation: none; }
  .sw-result__star, .sw-result__star[data-bonus] { animation: none; }
  .sw-hud [data-hl], .sw-hud[data-hl] { animation: none; }
  .sw-glass__mark[data-on][data-pending], .sw-glass[data-pending] .sw-glass__num,
  .sw-glass:has(.sw-glass__mark[data-lost]) .sw-glass__num { animation: none; }
}
@media (prefers-contrast: more) {
  .sw-card, .sw-hb { border-color: #000; }
  .sw-label, .sw-muted, .sw-wcard__state, .sw-abtn__text, .sw-ctl__sub, .sw-panel__note { color: var(--sc-text); }
}
`;

/** A heart mask, for any meter drawn as hearts (the run screens' glass, D-032). */
export const HEART_MASK = HEART;

/**
 * The shell's own buttons (`.sw-btn`, game/styles.ts) in the storm-glass skin: a lantern-gold
 * primary with a lip, the quiet variant glass. Installed by the title and the run screens.
 */
const SHELL_CSS = `
${HUD_ROOTS} { ${TOKENS} }
.sw-btn { font-family: var(--sw-font-display); font-weight: 900; letter-spacing: 0.04em;
  color: var(--sc-ink); background: var(--sc-gold-bg);
  border: 3px solid var(--sc-line); border-radius: 16px; min-height: 56px; margin-bottom: 5px;
  box-shadow: var(--sc-gold-shadow); text-shadow: 0 1px 0 rgba(255, 240, 200, 0.4);
  transition: transform 0.06s ease-out, box-shadow 0.06s ease-out; }
@media (hover: hover) { .sw-btn:hover { background: linear-gradient(180deg, #ffe6ad 0%, var(--sc-gold-hi) 55%, var(--sc-gold) 100%); } }
.sw-btn:active { transform: translateY(4px); background: var(--sc-gold); box-shadow: var(--sc-gold-shadow-down); }
.sw-btn:focus-visible { outline: 3px solid var(--sc-text); outline-offset: 4px; }
.sw-btn.sw-btn--quiet { color: var(--sc-text); background: var(--sc-glass); border-color: rgba(6, 15, 18, 0.85);
  text-shadow: 0 2px 0 var(--sc-line); box-shadow: var(--sc-glass-shadow); }
@media (hover: hover) { .sw-btn.sw-btn--quiet:hover { background: linear-gradient(180deg, rgba(58, 86, 92, 0.94), rgba(30, 50, 55, 0.94)); } }
.sw-btn.sw-btn--quiet:active { background: rgba(22, 38, 43, 0.94);
  box-shadow: inset 0 0 0 1px var(--sc-rim), 0 1px 0 rgba(2, 8, 10, 0.75); }
@media (prefers-reduced-motion: reduce) { .sw-btn { transition: none; } }
`;

/** Install the shell's storm-glass buttons once per document. */
export function ensureCarnivalShell(doc: Document = document): void {
  if (doc.getElementById('sw-carnival-shell')) return;
  const el = doc.createElement('style');
  el.id = 'sw-carnival-shell';
  el.textContent = SHELL_CSS;
  doc.head.append(el);
}

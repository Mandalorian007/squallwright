/**
 * The HUD's stylesheet, installed once. Palette and fonts come from the shell's CSS vars
 * (`--sw-*`, src/game/styles.ts), so this file names no colour the palette doesn't have, apart
 * from alpha mixes of palette colours. The wrights' identity colours (words.ts WRIGHT_COLOR) are
 * PALETTE.wren/osric/hesper (D-023), set per card as `--sw-wright`.
 *
 * Phone landscape is the primary layout (D-012); the desktop rules widen it, and the portrait
 * rules fold the rails into strips. Form factor comes from `.tc-overlay[data-form-factor]`.
 */

import { heroCss } from '../content/registry';
import { THREAT_STD } from '../game/a11y/cb';
import { CARNIVAL_CSS } from './carnival';

const STYLE_ID = 'sw-hud-styles';

const PL = '.tc-overlay[data-form-factor="phone-landscape"]';
const PP = '.tc-overlay[data-form-factor="phone-portrait"]';
const PHONE = `${PL}, ${PP}`;

/** Deep sea at 88%: the HUD's card ground, so the board shows a little through the edges. */
const CARD_BG = 'rgba(12, 24, 25, 0.9)';
const MUTED = 'rgba(221, 210, 179, 0.72)';

const CSS = `
.sw-hud { pointer-events: auto; font-family: var(--sw-font-body); color: var(--sw-bone);
  -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent; box-sizing: border-box; min-width: 0; }
.sw-hud *, .sw-hud *::before, .sw-hud *::after { box-sizing: border-box; }
.sw-card { background: ${CARD_BG}; border: 1px solid var(--sw-slate); border-radius: 4px;
  box-shadow: 0 0 0 1px var(--sw-outline); }
.sw-hud button, .sw-panel button { font: inherit; color: inherit; cursor: pointer; touch-action: manipulation;
  -webkit-tap-highlight-color: transparent; }
.sw-hb { min-height: 44px; min-width: 44px; padding: 4px 10px; border-radius: 4px;
  border: 1px solid var(--sw-moss); background: var(--sw-slate); color: var(--sw-bone);
  font-family: var(--sw-font-display); font-weight: 700; font-size: 16px; letter-spacing: 0.02em;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; line-height: 1.05; }
.sw-hb:disabled { opacity: 0.42; cursor: default; }
/* A tap on a switched-off command reaches the rail, which says why (input3). */
.sw-abil button:disabled, .sw-ctl button:disabled { pointer-events: none; }
/* The battle is over (polish11): its controls fade right back, so none reads as still usable. */
.sw-ctl[data-over] .sw-hb, .sw-end__btn[data-over] { opacity: 0.22; }
.sw-abil { pointer-events: auto; }
/* A press shows at once, before the game answers (input3). */
.sw-hb:active:not(:disabled), .sw-wcard:active:not(:disabled) { transform: scale(0.96); border-color: var(--sw-bone); }
.sw-hb:focus-visible, .sw-wcard:focus-visible, .sw-alm:focus-visible { outline: 2px solid var(--sw-whitewash); outline-offset: 1px; }
.sw-hb[aria-pressed="true"] { border-color: var(--sw-lamp); box-shadow: inset 0 0 0 1px var(--sw-lamp); }
.sw-hud [hidden], .sw-panel [hidden] { display: none !important; }
/* Primary is bone, not lamp: lamp is the houses' light (design.md, three lights only). */
.sw-hb.sw-hb--primary { background: var(--sw-bone); color: var(--sw-outline); border-color: var(--sw-bone); }
.sw-hb.sw-hb--warn { background: var(--sw-deep-sea); color: var(--sw-lamp); border-color: var(--sw-lamp); }
.sw-hb--ghost { background: transparent; border-color: var(--sw-slate); }
.sw-hb svg { width: 20px; height: 20px; flex: none; fill: none; stroke: currentColor; stroke-width: 2;
  stroke-linecap: round; stroke-linejoin: round; }
.sw-label { font-family: var(--sw-font-display); font-weight: 700; font-size: 12px; letter-spacing: 0.12em;
  text-transform: uppercase; color: ${MUTED}; }
.sw-muted { color: ${MUTED}; }
.sw-glyph { fill: none; stroke: var(--sw-bone); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.sw-glyph[data-kind="frost"] { stroke: var(--sw-rime); }
.sw-glyph[data-kind="none"] { stroke: var(--sw-slate); }

/* Region tweaks: the rails push their bottom group to the thumbs. */
.tc-region > .sw-hud { flex: none; }
.tc-region[data-region="left"] > .sw-abil, .tc-region[data-region="right"] > .sw-ctl { margin-top: auto; }
.tc-region[data-region="top"] > .sw-read, .tc-region[data-region="captionLane"] > .sw-read { flex: 1 1 auto; }

/* ---- Almanac card ---- */
.sw-alm { display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; text-align: left; width: 100%;
  border-left: 3px solid var(--sw-bone); }
.sw-alm__head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sw-alm .sw-glyph { width: 40px; height: 40px; }
.sw-alm__titles { display: flex; flex-direction: column; min-width: 0; }
.sw-alm__name { font-family: var(--sw-font-display); font-weight: 900; font-size: 30px; line-height: 0.95;
  letter-spacing: 0.01em; text-transform: uppercase; }
.sw-alm__band { font-family: var(--sw-font-display); font-weight: 700; font-size: 16px; color: var(--sw-whitewash); }
.sw-alm__wide { color: var(--sw-lamp); }
.sw-alm__fx { font-size: 14px; line-height: 1.3; }
.sw-alm__short { display: none; font-size: 12px; line-height: 1.25; }
.sw-alm__when, .sw-alm__next { font-size: 12px; line-height: 1.25; color: ${MUTED}; }
.sw-alm__next { border-top: 1px solid var(--sw-slate); padding-top: 4px; }
.sw-alm__more { font-size: 11px; color: ${MUTED}; display: none; }
.sw-alm[data-flip] { animation: sw-flip 0.3s ease-out; }
@keyframes sw-flip { from { transform: perspective(400px) rotateY(70deg); opacity: 0.3; } }

/* A short rail sheds the Almanac's extra lines, least useful first (hud.ts fitRail); a tap on
   the card still opens it whole. */
.sw-alm[data-fit~="more"] .sw-alm__more, .sw-alm[data-fit~="next"] .sw-alm__next,
.sw-alm[data-fit~="when"] .sw-alm__when, .sw-alm[data-fit~="fx"] .sw-alm__fx,
.sw-alm[data-fit~="short"] .sw-alm__short { display: none !important; }

${PL} .sw-alm { padding: 9px 8px 6px; gap: 2px; }
${PL} .sw-alm .sw-glyph { width: 28px; height: 28px; }
${PL} .sw-alm__name { font-size: 20px; }
${PL} .sw-alm__band { font-size: 13px; }
${PL} .sw-alm__fx, ${PL} .sw-alm__when { display: none; }
${PL} .sw-alm__short { display: block; }
${PL} .sw-alm__more { display: block; }
${PL} .sw-alm__next { font-size: 11px; padding-top: 2px; }

${PP} .sw-alm { flex: 1 1 auto; height: 100%; padding: 4px 8px; gap: 2px; justify-content: center; }
${PP} .sw-alm .sw-glyph { width: 28px; height: 28px; }
${PP} .sw-alm__name { font-size: 18px; }
${PP} .sw-alm__band { font-size: 12px; }
${PP} .sw-alm__fx, ${PP} .sw-alm__when, ${PP} .sw-alm__next { display: none; }
/* Two lines at most, whole words (hud4); hud.ts fitRail sheds the line if the card is too short. */
${PP} .sw-alm__short { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
  line-clamp: 2; overflow: hidden; font-size: 11px; line-height: 1.2; }

/* ---- Storm-glass ---- */
.sw-glass { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; }
.sw-glass__row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.sw-glass__num { font-family: var(--sw-font-display); font-weight: 900; font-size: 22px; line-height: 1; }
.sw-glass__marks { display: flex; gap: 4px; }
.sw-glass__mark { flex: 1 1 0; height: 22px; min-width: 8px; border-radius: 3px; border: 1px solid var(--sw-moss);
  background: transparent; }
/* The glass is rime blue (design.md palette). Rime is a colour, not one of the three lights, so
   the marks are flat: no glow. */
.sw-glass__mark[data-on] { background: var(--sw-rime); border-color: var(--sw-rime); }
.sw-glass__mark[data-lost] { animation: sw-crack 0.5s ease-out; }
.sw-glass__mark[data-gain] { animation: sw-gain 0.5s ease-out; }
@keyframes sw-crack { 0% { background: var(--sw-signal); transform: scaleY(1.2); } 100% { background: transparent; } }
@keyframes sw-gain { 0% { transform: scaleY(0.2); } 100% { transform: none; } }
/* truth6: the marks a previewed action will crack on Confirm go hollow and blink while the
   preview is up. Flat rime, no glow (rime is a colour, not a light). */
.sw-glass__mark[data-on][data-pending] { background: transparent; border: 2px dashed var(--sw-rime);
  animation: sw-pending 0.9s steps(1, end) infinite; }
@keyframes sw-pending { 0% { background: transparent; } 50% { background: rgba(168, 225, 255, 0.4); } }
${PL} .sw-glass { padding: 6px 8px; gap: 4px; }
${PL} .sw-glass__mark { height: 16px; }
${PL} .sw-glass__num { font-size: 18px; }
${PL} .sw-glass .sw-label { font-size: 10px; letter-spacing: 0.06em; white-space: nowrap; }
${PP} .sw-glass { height: 100%; width: 104px; padding: 4px 6px; justify-content: center; gap: 3px; }
${PP} .sw-glass__mark { height: 18px; min-width: 6px; }
${PP} .sw-glass__num { font-size: 16px; }
${PP} .sw-glass__row { gap: 4px; }
${PP} .sw-glass .sw-label { font-size: 10px; letter-spacing: 0.02em; white-space: nowrap; }

/* ---- Turn and pause ---- */
.sw-turn { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 0 0 0 10px; }
.sw-turn__text { font-family: var(--sw-font-display); font-weight: 900; font-size: 22px; text-transform: uppercase;
  white-space: nowrap; }
${PL} .sw-turn__text { font-size: 16px; min-width: 0; display: flex; flex-direction: column; line-height: 1; }
${PL} .sw-turn__word { font-size: 10px; letter-spacing: 0.12em; color: var(--sw-whitewash); }
.sw-turn__btns { display: flex; gap: 2px; flex: none; }
.sw-turn__btns .sw-hb { min-width: 44px; padding: 0 8px; }
${PL} .sw-turn { padding: 0; gap: 2px; }
${PL} .sw-turn__btns { gap: 2px; }
${PL} .sw-turn__btns .sw-hb { width: 44px; padding: 0; }
${PP} .sw-turn { flex-direction: column; height: 100%; padding: 0; gap: 0; justify-content: center; }
${PP} .sw-turn__text { font-size: 14px; line-height: 20px; }

/* ---- Wright cards ---- */
.sw-units { display: flex; flex-direction: column; gap: 6px; }
.sw-wcard { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; align-items: center; text-align: left;
  min-height: 44px; padding: 6px 8px 6px 10px; border-left: 4px solid var(--sw-wright); width: 100%; }
.sw-wcard[aria-pressed="true"] { border-color: var(--sw-lamp); border-left-color: var(--sw-wright);
  box-shadow: 0 0 0 1px var(--sw-lamp); }
.sw-wcard[data-state="down"] { opacity: 0.5; filter: grayscale(1); }
/* ally8: a hero going down. The card flashes red and shakes as they go, then greys out: a
   moment, not a quiet fade at the turn's end. Reduced motion: no shake, the grey still comes. */
.sw-wcard[data-downing] { animation: sw-downing 0.9s ease-out var(--sw-down-at, 0.5s) both; }
@keyframes sw-downing {
  0% { transform: translateX(-7px); box-shadow: inset 0 0 0 3px ${THREAT_STD.mark}; background-color: #5a1410; }
  8% { transform: translateX(7px); }
  16% { transform: translateX(-6px); }
  24% { transform: translateX(5px); }
  32% { transform: translateX(-3px); box-shadow: inset 0 0 0 3px ${THREAT_STD.mark}; background-color: #5a1410; }
  40% { transform: none; filter: none; opacity: 1; }
  100% { transform: none; filter: grayscale(1); opacity: 0.5; box-shadow: none; }
}
@keyframes sw-downing-calm {
  0%, 30% { filter: none; opacity: 1; box-shadow: inset 0 0 0 3px ${THREAT_STD.mark}; }
  100% { filter: grayscale(1); opacity: 0.5; box-shadow: none; }
}
@media (prefers-reduced-motion: reduce) {
  .sw-wcard[data-downing] { animation: sw-downing-calm 0.9s linear var(--sw-down-at, 0.5s) both; }
}
/* The next wright that can act (input3): the card's edge breathes in bone. Not a light: no glow,
   no new colour. */
.sw-wcard[data-next] { animation: sw-next 1.8s ease-in-out infinite; }
@keyframes sw-next { 50% { border-top-color: var(--sw-bone); border-right-color: var(--sw-bone);
  border-bottom-color: var(--sw-bone); } }
@media (prefers-reduced-motion: reduce) {
  .sw-wcard[data-next] { animation: none; border-top-color: var(--sw-bone); border-right-color: var(--sw-bone);
    border-bottom-color: var(--sw-bone); }
}
/* Spent this turn: the card steps back, so the wrights that can still act stand out. */
.sw-wcard[data-state="done"] .sw-wcard__name, .sw-wcard[data-state="done"] .sw-wcard__hp { opacity: 0.55; }
.sw-wcard[data-state="done"] { border-left-color: var(--sw-slate); }
.sw-wcard__name { font-family: var(--sw-font-display); font-weight: 900; font-size: 20px; line-height: 1;
  text-transform: uppercase; color: var(--sw-wright); white-space: nowrap; }
.sw-wcard__role { font-weight: 400; font-size: 11px; color: ${MUTED}; text-transform: none; letter-spacing: 0;
  font-family: var(--sw-font-body); margin-left: 4px; display: inline-block; white-space: normal; }
/* fix29b: a long title ("Guardiana de la escarcha") drops under the name as a block, not past the
   hearts; the name's own word still never breaks. */
.sw-wcard__name { white-space: normal; }
.sw-wcard__hp { display: flex; gap: 3px; justify-self: end; }
.sw-pip { width: 10px; height: 10px; border-radius: 2px; border: 1px solid var(--sw-bone); }
.sw-pip[data-on] { background: var(--sw-bone); }
.sw-wcard__state { font-size: 12px; font-weight: 600; color: ${MUTED}; white-space: nowrap; }
.sw-wcard__state[data-ready] { color: var(--sw-bone); }
.sw-wcard__kit { grid-column: 1 / -1; font-size: 12px; line-height: 1.25; color: ${MUTED}; }
${PL} .sw-units { gap: 4px; }
${PL} .sw-wcard { padding: 3px 6px 3px 8px; gap: 0 6px; }
${PL} .sw-wcard__name { font-size: 16px; }
${PL} .sw-pip { width: 9px; height: 9px; }
${PL} .sw-wcard__role, ${PL} .sw-wcard__kit { display: none; }
/* es37 (panel23l-b #3, D-106): the status words are a HUD label, 12 px or more. */
${PL} .sw-wcard__state { font-size: 12px; }
${PP} .sw-units { flex-direction: row; height: 100%; gap: 4px; }
${PP} .sw-wcard { flex: 1 1 0; min-width: 0; padding: 3px 6px 3px 8px; gap: 0 4px; }
${PP} .sw-wcard__name { font-size: 16px; }
${PP} .sw-wcard__role, ${PP} .sw-wcard__kit { display: none; }
${PP} .sw-wcard__state { font-size: 11px; }
${PP} .sw-pip { width: 8px; height: 8px; }

/* ---- Abilities ---- */
.sw-abil { display: flex; flex-direction: column; gap: 6px; }
.sw-abil__who { font-size: 12px; color: ${MUTED}; }
.sw-abil__row { display: flex; flex-direction: column; gap: 6px; }
.sw-abtn { flex-direction: column; align-items: flex-start; justify-content: center; text-align: left; width: 100%;
  padding: 6px 10px; min-height: 52px; }
.sw-abtn__name { font-size: 18px; text-transform: uppercase; }
.sw-abtn__text { font-family: var(--sw-font-body); font-weight: 400; font-size: 12px; letter-spacing: 0; line-height: 1.2;
  color: ${MUTED}; }
.sw-abtn[aria-pressed="true"] .sw-abtn__text { color: var(--sw-bone); }
.sw-abil__head { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
.sw-abil__head > .sw-abil__who { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; }
.sw-abil__cancel { flex: none; padding: 4px 12px; }
.sw-abil__act { display: flex; align-items: stretch; gap: 6px; min-width: 0; }
/* truth6: Move / Confirm and Cancel sit last, at the foot of the column, so they never move
   while the panel over them grows and shrinks. (Portrait's row lays its commands out itself.) */
.sw-abil__act { order: 1; flex: none; }
.sw-abil__move { flex: 1 1 auto; min-width: 0; min-height: 44px; flex-direction: column; align-items: flex-start;
  justify-content: center; text-align: left; padding: 4px 10px; }
.sw-abil__move[data-aiming] { background: var(--sw-bone); color: var(--sw-outline); }
.sw-abil__move[data-aiming] .sw-abtn__text { color: var(--sw-outline); font-weight: 600; }
.sw-abil__confirm { flex: 1 1 auto; min-width: 0; font-size: 16px; font-weight: 900; text-transform: uppercase;
  flex-direction: column; gap: 0; line-height: 1.05; }
.sw-abil__confirm-sub { font-family: var(--sw-font-body); font-size: 10px; font-weight: 600; letter-spacing: 0;
  text-transform: none; line-height: 1.1; }
.sw-abil__confirm-sub[hidden] { display: none; }
.sw-abtn[data-aiming] { background: var(--sw-bone); color: var(--sw-outline); }
.sw-abtn[data-aiming] .sw-abtn__text { color: var(--sw-outline); font-weight: 600; }
/* The armed ability is its own panel (input3): name and numbers, what it does, what to tap. */
.sw-abtn__head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between;
  gap: 0 8px; width: 100%; min-width: 0; }
.sw-abtn__stat { font-family: var(--sw-font-body); font-weight: 600; font-size: 11px; letter-spacing: 0;
  white-space: nowrap; }
.sw-abtn__tip { font-family: var(--sw-font-body); font-weight: 700; font-size: 12px; letter-spacing: 0;
  line-height: 1.2; }
.sw-abtn[data-aiming] { gap: 2px; }
/* A target waits: the panel says who it touches and steps back a shade, so Confirm is the one
   filled button on the rail. Still pressed: the lamp edge stays. */
.sw-abtn[data-pending] { background: var(--sw-deep-sea); color: var(--sw-bone); }
.sw-abtn[data-pending] .sw-abtn__text { color: var(--sw-whitewash); font-weight: 600; }
.sw-abtn[data-pending] .sw-abtn__tip { color: ${MUTED}; font-weight: 400; }
/* ally8: the aimed ability would drop one of your own heroes. The panel turns blood-red and its
   line says who, in bold; Confirm turns red and says it under the word. */
.sw-abtn[data-pending][data-danger] { background: #7a1410; box-shadow: inset 0 0 0 2px #ff6a5a; }
.sw-abil .sw-abtn[data-pending][data-danger] .sw-abtn__text { color: #fff; font-weight: 900;
  text-shadow: 0 1px 0 #2a0504, 0 0 3px #2a0504; }
.sw-abil__confirm[data-danger] { background: #c62828; color: #fff; border-color: #2a0504; }
.sw-abil__confirm[data-danger] .sw-abil__confirm-sub { font-weight: 800; color: #fff; }
/* The other ability while one is armed: its name and one line (hud5: a bare "DRAFT" said
   nothing), what it does or what it needs. */
.sw-abtn[data-aside] .sw-abtn__text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  max-width: 100%; }
.sw-abtn[data-aside] { min-height: 44px; gap: 0; }
${PL} .sw-abil { gap: 4px; }
${PL} .sw-abil__row { gap: 4px; }
${PL} .sw-abtn { min-height: 46px; padding: 3px 6px; }
${PL} .sw-abtn__name { font-size: 16px; }
${PL} .sw-abtn__text { font-size: 11px; }
${PL} .sw-abtn__tip { font-size: 11px; }
${PL} .sw-abtn__stat { font-size: 10px; }
${PL} .sw-abtn[data-aside] { min-height: 44px; }
${PL} .sw-abil__confirm { font-size: 14px; letter-spacing: 0; padding: 2px 4px; min-height: 48px; }
${PL} .sw-abil__cancel { width: 44px; padding: 0; }
${PL} .sw-abil__cancel-word { display: none; }
/* Portrait (input3): the bottom strip is two rows. The picked wright's commands get a full row
   of their own (Move or Confirm, the two abilities, Cancel), so nothing is squeezed under 44 px;
   undo, rewind and End turn sit under it. */
${PP} .tc-region[data-region="bottom"] { flex-wrap: wrap; align-content: flex-start; overflow: hidden; }
${PP} .sw-abil { flex-direction: row; flex: 0 0 100%; min-width: 0; height: 52px; align-items: stretch; gap: 4px; }
${PP} .sw-abil__head { display: contents; }
${PP} .sw-abil__who { display: none; }
/* Every command is one flex item of the row, so Move, the abilities and Confirm share it evenly. */
${PP} .sw-abil__row { display: contents; }
${PP} .sw-abtn { flex: 1 1 0; min-width: 0; padding: 2px 6px; min-height: 44px; gap: 0; }
${PP} .sw-abtn__head { line-height: 1.05; }
${PP} .sw-abtn__name { font-size: 15px; }
/* The panel takes the room in the row; the buttons beside it keep their thumb width. */
${PP} .sw-abtn[data-aiming] { flex: 2.4 1 0; gap: 0; justify-content: center; }
${PP} .sw-abtn__tip { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
${PP} .sw-abtn[data-pending] .sw-abtn__tip { display: none; }
${PP} .sw-abil .sw-abtn[data-pending] .sw-abtn__text { white-space: normal; display: -webkit-box;
  -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
/* Two lines, never cut mid-word (hud4: "Push the next 3 ti…"). */
${PP} .sw-abil .sw-abtn__text { font-size: 11px; line-height: 1.15; max-width: 100%; white-space: normal;
  overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
  line-clamp: 2; }
${PP} .sw-abil__cancel { width: 44px; flex: none; padding: 0; order: 3; }
${PP} .sw-abil__cancel-word { display: none; }
${PP} .sw-abil__act { display: contents; }
${PP} .sw-abil__move { flex: 1 1 0; padding: 2px 6px; }
${PL} .sw-abil__act { gap: 4px; }
${PL} .sw-abil__move { padding: 2px 6px; }
${PP} .sw-abil__confirm { flex: 1 1 0; padding: 2px 6px; font-size: 15px; }
/* polish7: the commit slot (Move, then Confirm) keeps one width whether a wright is picked,
   aiming or waiting (it was 165, 104, then 102 px), as truth6 did in landscape. */
${PP} .sw-abil__move, ${PP} .sw-abil__confirm { flex: 0 0 100px; }
${PP} .sw-abil__hint { flex: 1 1 auto; text-align: center; }
.sw-abil__hint { font-size: 12px; color: ${MUTED}; line-height: 1.3; align-self: center; }
/* The picked wright's colour band on its commands and its name, as on its card (hud4). */
.sw-abil[data-wright] .sw-abtn, .sw-abil[data-wright] .sw-abil__move {
  border-left: 4px solid var(--sw-wright); }
.sw-abil[data-wright] .sw-abil__who { color: var(--sw-wright); font-weight: 700; }

/* ---- Undo, rewind, end turn ---- */
.sw-ctl { display: flex; gap: 6px; }
.sw-ctl .sw-hb { flex: 1 1 0; font-size: 14px; padding: 2px 6px; }
.sw-ctl__sub { font-family: var(--sw-font-body); font-weight: 400; font-size: 11px; color: ${MUTED}; }
.sw-ctl__lines { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; }
${PL} .sw-ctl { gap: 4px; }
${PL} .sw-ctl .sw-hb { font-size: 12px; gap: 0; padding: 2px 3px; min-width: 0; }
${PL} .sw-ctl svg { display: none; }
${PL} .sw-ctl__lines { align-items: center; }
${PL} .sw-ctl__sub { font-size: 10px; }
${PP} .sw-ctl { gap: 4px; height: 52px; flex: 1 1 0; min-width: 0; }
${PP} .sw-ctl .sw-hb { min-width: 44px; padding: 2px 6px; font-size: 13px; }
${PP} .sw-ctl__sub { font-size: 10px; }
.sw-end { display: flex; flex-direction: column; gap: 4px; }
.sw-end__btn { width: 100%; min-height: 56px; font-size: 22px; font-weight: 900; text-transform: uppercase; flex-direction: column; gap: 0; }
.sw-end__sub { font-family: var(--sw-font-body); font-weight: 600; font-size: 12px; text-transform: none; letter-spacing: 0; }
.sw-end__fc { font-size: 12px; line-height: 1.25; text-align: center; }
.sw-end__fc[data-warn] { color: var(--sw-lamp); }
${PL} .sw-end__btn { min-height: 50px; font-size: 18px; padding: 2px 4px; }
${PL} .sw-end__fc { font-size: 11px; }
${PP} .sw-end { height: 52px; width: 138px; flex: none; }
${PP} .sw-end__btn { height: 100%; min-height: 44px; font-size: 16px; padding: 2px 4px; white-space: nowrap; }
${PP} .sw-end__sub { font-size: 10px; }
${PP} .sw-end__fc { display: none; }

/* ---- Readout / help line ----
   One line box, centred in the band. A long line wraps to two (D-025), and only past two lines
   is it clamped with an ellipsis: the band is 44 px, two lines take 32. */
.sw-read { display: flex; align-items: center; justify-content: center; min-width: 0; height: 100%;
  padding: 0 10px; font-size: 14px; overflow: hidden; pointer-events: none; }
.sw-read[data-empty] { visibility: hidden; }
.sw-read__line { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2;
  overflow: hidden; min-width: 0; max-width: 100%; line-height: 1.15; text-align: center; overflow-wrap: anywhere; }
.sw-read__lead { font-weight: 600; color: var(--sw-whitewash); margin-right: 0.3em; }
.sw-read__part { white-space: nowrap; }
.sw-read__part[data-tone="good"] { color: var(--sw-bone); font-weight: 600; }
.sw-read__part[data-tone="bad"] { color: var(--sw-lamp); font-weight: 600; }
.sw-read[data-help] .sw-read__part { white-space: normal; }
/* The help line is the thing to read (screens2): upright, a touch heavier, never italic. */
.sw-read[data-help] .sw-read__body { color: var(--sw-whitewash); font-weight: 600; }
/* depth24: the calm turn's bonus goal, after the help line, in the stars' gold. */
.sw-read__bonus { color: var(--sc-gold); font-weight: 800; margin-left: 0.4em; }
.sw-read__bonus[hidden] { display: none; }
/* The help line is a tap target while it shows help (D-023): the whole band, 44 px high. */
.sw-read[data-help] { pointer-events: auto; cursor: pointer; }
.sw-read[data-more] .sw-read__body::after { content: attr(data-next) ' \\203A'; display: inline-block; margin-left: 0.6em;
  padding: 1px 8px; border: 1px solid var(--sw-bone); border-radius: 10px; font-style: normal;
  font-size: 0.86em; font-weight: 600; color: var(--sw-bone); white-space: nowrap; }
.sw-read[data-help]:focus-visible { outline: 2px solid var(--sw-whitewash); outline-offset: -2px; }
.sw-read[data-help]:active .sw-read__body { color: var(--sw-bone); }

/* ---- Tutorial highlight (D-023): a charge outline that breathes. Charge is the wrights' own
   light, so it may glow; one part at a time. ---- */
.sw-hud [data-hl], .sw-hud[data-hl] { outline: 2px solid var(--sw-charge); outline-offset: 1px;
  animation: sw-hl 1.4s ease-in-out infinite; }
@keyframes sw-hl { 0%, 100% { outline-color: var(--sw-charge); box-shadow: 0 0 10px rgba(255, 241, 194, 0.45); }
  50% { outline-color: rgba(255, 241, 194, 0.35); box-shadow: 0 0 0 rgba(255, 241, 194, 0); } }
@media (prefers-reduced-motion: reduce) { .sw-hud [data-hl], .sw-hud[data-hl] { animation: none; } }
.sw-read__sep { color: ${MUTED}; }
/* The last tap changed nothing else: the line moves once (input3). */
.sw-read[data-nudge] .sw-read__line { animation: sw-nudge 0.28s ease-out 1; }
@keyframes sw-nudge { 0% { transform: translateX(0); } 25% { transform: translateX(-5px); }
  60% { transform: translateX(4px); } 100% { transform: translateX(0); } }
@media (prefers-reduced-motion: reduce) {
  .sw-read[data-nudge] .sw-read__line { animation: sw-nudge-still 0.4s linear 1; }
  @keyframes sw-nudge-still { 0%, 60% { text-decoration: underline; } 100% { text-decoration: none; } }
}
${PHONE} .sw-read { font-size: 13px; padding: 0 8px; }
/* Help reads a size up in phone portrait; landscape sets its own under the board5 rules below. */
${PP} .sw-read[data-help] { font-size: 15px; }

/* ---- Floating: banner and inspect card (positioned in code from layout.freeRect) ---- */
.sw-float { position: absolute; left: 0; top: 0; pointer-events: none; }
/* fix25b (panel23c: the MOSS card drew under a house-target badge): the inspect card sits over the
   board's badge and chip layers (z-index 1), never under them. */
.sw-float.sw-insp { z-index: 3; }
.sw-banner { text-align: center; padding: 6px 18px 8px; transform: translateX(-50%); white-space: nowrap;
  opacity: 0; transition: opacity 0.18s ease-out; }
.sw-banner[data-on] { opacity: 1; }
/* pace7: the Drowned turn's strip changes its words in place, a 120 ms crossfade (no fade out). */
.sw-banner[data-swap] .sw-banner__title, .sw-banner[data-swap] .sw-banner__note { animation: sw-banner-swap 0.12s ease-out; }
@keyframes sw-banner-swap { from { opacity: 0.15; } to { opacity: 1; } }
.sw-banner__title { font-family: var(--sw-font-display); font-weight: 900; font-size: 30px; line-height: 1;
  text-transform: uppercase; letter-spacing: 0.02em; }
.sw-banner__note { font-size: 13px; color: ${MUTED}; }
.sw-banner[data-step="drowned"] .sw-banner__title, .sw-banner[data-step="phase"] .sw-banner__title { color: var(--sw-signal); }
.sw-banner[data-step="player"] .sw-banner__title { color: var(--sw-lamp); }
${PHONE} .sw-banner { padding: 4px 12px 5px; }
${PHONE} .sw-banner__title { font-size: 22px; }
${PHONE} .sw-banner__note { font-size: 11px; }
/* bossfeel15: the boss set-piece banner: the title lands with a scale pop (transform only),
   then the story beat, then one hero's line in their colour. */
.sw-banner[data-boss] { white-space: normal; max-width: min(92vw, 420px); padding: 10px 20px 10px; }
.sw-banner[data-boss] .sw-banner__title { color: var(--sw-lamp); animation: sw-fall-title 0.32s cubic-bezier(.2,1.5,.4,1) both; }
.sw-banner[data-boss] .sw-banner__note { font-size: 14px; color: var(--sw-bone); margin-top: 4px; }
@keyframes sw-fall-title { from { transform: scale(1.6); } to { transform: scale(1); } }
.sw-banner__bark { margin-top: 6px; font-size: 14px; font-weight: 600; }
.sw-banner__bark[hidden] { display: none; }
.sw-banner__who { font-family: var(--sw-font-display); font-weight: 900; margin-right: 6px; color: var(--sc-hero, var(--sw-lamp)); }
${heroCss('.sw-banner__bark[data-who="$"]', '--sc-hero: var(--sc-$, $ui);')}
.sw-banner[data-band] .sw-banner__bark { display: none; }
${PHONE} .sw-banner[data-boss] .sw-banner__title { font-size: 26px; }
${PHONE} .sw-banner[data-boss] .sw-banner__note, ${PHONE} .sw-banner__bark { font-size: 13px; }
/* In the top band (with rails): one line, as high as the band, so it covers no tile. */
.sw-banner[data-band] { display: flex; align-items: center; justify-content: center; gap: 10px;
  padding: 0 14px; overflow: hidden; }
.sw-banner[data-band] .sw-banner__title { font-size: 26px; flex: none; }
/* hud13: the help line under a banner is hidden (one message at a time); the banner leaves at
   once, so its fading words never sit over the line coming back. */
.sw-read[data-under] { visibility: hidden; }
.sw-banner[data-band]:not([data-on]) { transition: none; }
${PP} .sw-banner[data-band] { border-radius: 16px; }
.sw-banner[data-band] .sw-banner__note { font-size: 13px; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
${PL} .sw-banner[data-band] { gap: 8px; padding: 0 10px; }
${PL} .sw-banner[data-band] .sw-banner__title { font-size: 20px; }
${PL} .sw-banner[data-band] .sw-banner__note { font-size: 12px; }
/* polish7: a note too long for the band at 667 px wraps (up to three lines in the 44 px band), never an ellipsis. */
.sw-banner[data-band] .sw-banner__note { white-space: normal; text-overflow: clip; line-height: 1.1;
  text-align: left; }
/* fix29a (panel23e #4): at a larger text size the band's fixed height cut the note ("Every Drowned
   is beaten. Nice work." took three lines beside SHORE CLEARED!): there the band grows to hold
   its words (never shorter than the band), and the win's banner stacks its note under the title. */
:root[data-sw-text] .sw-banner[data-band] { height: auto !important; min-height: var(--sw-band-h, 0px); }
:root[data-sw-text] ${PP} .sw-banner[data-band][data-step="won"] { flex-direction: column; gap: 2px;
  padding: 5px 12px 6px; }
:root[data-sw-text] ${PP} .sw-banner[data-band][data-step="won"] .sw-banner__note { text-align: center; }
.sw-insp { padding: 8px 10px; display: flex; flex-direction: column; gap: 3px; overflow: hidden;
  background: var(--sw-deep-sea); }
.sw-insp[hidden] { display: none; }
.sw-insp__name { font-family: var(--sw-font-display); font-weight: 900; font-size: 20px; line-height: 1;
  text-transform: uppercase; }
.sw-insp__meta { font-size: 12px; color: ${MUTED}; }
.sw-insp__line { font-size: 13px; line-height: 1.3; }
.sw-insp__line[data-intent] { color: var(--sw-signal); font-weight: 600; }
.sw-insp[data-wright] { border-left: 3px solid var(--sw-wright); }
.sw-insp[data-wright] .sw-insp__name { color: var(--sw-wright); }
.sw-insp__line[data-upgrade] { color: var(--sw-whitewash); }
.sw-insp__line[data-tag] { color: ${MUTED}; }
.sw-insp__hp { display: flex; gap: 2px; margin: 3px 0 2px; max-width: 220px; }
.sw-insp__hp[hidden], .sw-insp__tags[hidden] { display: none; }
.sw-insp__pip { flex: 1 1 0; min-width: 3px; height: 8px; border: 1px solid var(--sw-bone);
  box-sizing: border-box; }
.sw-insp__pip[data-on] { background: var(--sw-bone); }
.sw-insp__pip[data-line] { margin-right: 4px; }
.sw-insp__hp[data-wounded] .sw-insp__pip[data-on] { background: var(--sw-signal); border-color: var(--sw-signal); }
.sw-insp__tags { display: flex; flex-wrap: wrap; gap: 4px; }
.sw-insp__tag { font-size: 11px; line-height: 1; padding: 3px 6px; border-radius: 9px;
  border: 1px solid ${MUTED}; color: var(--sw-bone); white-space: nowrap; }
.sw-insp__tag[data-tag="wounded"] { border-color: var(--sw-signal); color: var(--sw-signal); font-weight: 700; }
.sw-insp__tag[data-tag="frost"] { border-color: var(--sw-rime); color: var(--sw-rime); }
${PHONE} .sw-insp { padding: 6px 8px; }
${PHONE} .sw-insp__name { font-size: 17px; }
${PHONE} .sw-insp__line { font-size: 12px; }
${PL} .sw-insp { padding: 5px 6px; gap: 2px; }
${PL} .sw-insp__name { font-size: 15px; }
${PL} .sw-insp__meta { font-size: 11px; line-height: 1.2; }
${PL} .sw-insp__line { font-size: 11px; line-height: 1.25; }
${PL} .sw-insp__line[data-tip] { display: none; }
${PL} .sw-insp__tags { gap: 3px; }
${PL} .sw-insp__tag { font-size: 10px; padding: 2px 5px; }

/* ---- Panels (pushed on ctx.ui.stack) ---- */
.sw-panel { font-family: var(--sw-font-body); color: var(--sw-bone); display: flex; flex-direction: column; gap: 10px;
  max-width: 440px; }
.sw-panel__title { font-family: var(--sw-font-display); font-weight: 900; font-size: 34px; line-height: 1;
  text-transform: uppercase; margin: 0; }
.sw-panel__note { margin: 0; color: ${MUTED}; font-size: 14px; }
.sw-panel__stats { display: grid; grid-template-columns: 1fr auto; gap: 4px 16px; margin: 0; }
.sw-panel__stats dt { color: ${MUTED}; font-size: 14px; }
.sw-panel__stats dd { margin: 0; font-family: var(--sw-font-display); font-weight: 900; font-size: 20px; text-align: right; }
.sw-panel__stats dd[data-tone="bad"] { color: var(--sw-lamp); }
${PL} .sw-result .sw-panel__stats { grid-template-columns: 1fr auto 1fr auto; gap: 2px 14px; align-items: baseline; }
${PL} .sw-panel:has(.sw-result), ${PL} .sw-result { max-width: 560px; }
.sw-panel__good { color: var(--sw-lamp); font-size: 14px; margin: 0; }
.sw-panel__row { display: flex; gap: 8px; flex-wrap: wrap; }
.sw-panel__row .sw-hb { flex: 1 1 auto; }
/* clarity: the opened Almanac card. Its glyph had no size here (it filled the panel and pushed the
   name and Close off it), and the phone rails' "hide the effect line" rule also hid it here. */
.sw-panel .sw-glyph { width: 44px; height: 44px; flex: none; }
.sw-panel p.sw-alm__fx { font-size: 15px; display: block !important; margin: 0; color: var(--sw-whitewash); }
.sw-panel .sw-alm__name { font-size: 30px; }
.sw-seg { display: flex; gap: 6px; align-items: center; }
.sw-seg__label { flex: 1 1 auto; font-size: 14px; }
.sw-vol { flex: 0 1 180px; min-width: 120px; min-height: 44px; accent-color: var(--sw-bone); cursor: pointer; }
${PHONE} .sw-panel { gap: 8px; }
.sw-pause { display: grid; grid-template-columns: 1fr; gap: 8px 20px; }
.sw-pause__col { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
${PL} .sw-pause { grid-template-columns: 1fr 1fr; }
${PL} .sw-panel:has(.sw-pause) { max-width: 600px; }
${PL} .sw-panel__title { font-size: 26px; }
${PHONE} .sw-panel__title { font-size: 26px; }
${PHONE} .sw-panel__stats dd { font-size: 17px; }

/* ---- Phone landscape (board5): the HUD in the corners the board's diamond leaves ----
   Every widget is placed by rect (layout.ts landscapeRects) and fills it. Kept after the
   per-widget rules so it wins. */
${PL} .sw-alm { overflow: hidden; }
${PL} .sw-alm { height: 100%; padding: 3px 6px; gap: 2px; justify-content: flex-start; }
${PL} .sw-alm .sw-label { font-size: 11px; line-height: 1; letter-spacing: 0.08em; }
${PL} .sw-alm__head { gap: 5px; }
${PL} .sw-alm .sw-glyph { width: 26px; height: 26px; }
${PL} .sw-alm__name { font-size: 17px; }
/* A two-word band wraps in the slimmest column (667 px): label, name and two band lines are
   the least the card shows, and they fit its 56 px floor. */
${PL} .sw-alm__band { font-size: 12px; line-height: 1; }
${PL} .sw-alm__short { font-size: 11px; line-height: 1.2; }
${PL} .sw-alm__next { font-size: 11px; line-height: 1.2; padding-top: 2px; }
${PL} .sw-alm__more { display: none; }
${PL} .sw-glass { height: 100%; padding: 3px 6px 4px; gap: 3px; justify-content: center; }
${PL} .sw-glass .sw-label { line-height: 1; }
${PL} .sw-glass__num { font-size: 15px; }
${PL} .sw-glass__mark { height: 9px; min-width: 5px; border-radius: 2px; }
${PL} .sw-turn { height: 100%; padding: 0 0 0 8px; background: ${CARD_BG}; border-radius: 4px; }
${PL} .sw-units { height: 100%; gap: 4px; }
${PL} .sw-wcard { flex: 1 1 0; min-height: 44px; padding: 2px 5px 2px 6px; gap: 1px 4px; }
${PL} .sw-wcard__name { font-size: 15px; }
${PL} .sw-pip { width: 8px; height: 8px; }
${PL} .sw-wcard__hp { gap: 2px; }
${PL} .sw-wcard__state { grid-column: 1 / -1; overflow: hidden; text-overflow: ellipsis; }
${PL} .sw-abil { height: 100%; justify-content: flex-end; gap: 4px; }
${PL} .sw-abil__who { font-size: 11px; }
@media (max-width:700px){ ${PL} .sw-abil__who { font-size: 10px; letter-spacing: -0.1px; } }
${PL} .sw-abil__hint { font-size: 11px; align-self: flex-start; }
${PL} .sw-abtn { min-height: 44px; padding: 3px 5px; }
${PL} .sw-abtn__name { font-size: 15px; }
${PL} .sw-abtn__text, ${PL} .sw-abtn__tip, ${PL} .sw-abtn__stat { font-size: 11px; line-height: 1.15; }
${PL} .sw-abil__move { padding: 2px 5px; }
/* hud5: at 667 wide the Move button is 52 px: its name fits at 13 px. */
@media (max-width: 700px) { ${PL} .sw-abil__move .sw-abtn__name { font-size: 13px; letter-spacing: 0; } }
/* polish7: Move's second line is one line ("Tap a tile", "Moved", or none while aiming), never two. */
${PL} .sw-abil__move .sw-abtn__text { white-space: nowrap; }
@media (max-width: 700px) { ${PL} .sw-abil__move .sw-abtn__text { font-size: 10px; letter-spacing: -0.1px; } }
/* title36 (panel23k-b #4): never under 12 px; a line that won't fit the button at that size goes
   (hud/render.ts fitMove), as "Toca una casilla" was cut at the foot of a 52 px Move. */
${PL} .sw-abil__move .sw-abtn__text, :root[data-sw-text] ${PL} .sw-abil__move .sw-abtn__text { font-size: 12px; letter-spacing: 0; }
${PL} .sw-abil__move[data-fit="name"] .sw-abtn__text { display: none; }
${PL} .sw-abil__move[data-fit="name"] { justify-content: center; }
${PL} .sw-abil__confirm { font-size: 13px; padding: 2px; min-height: 44px; }
/* truth6: one height for the commit row whatever it holds (Move, or Confirm), so Cancel and
   Confirm keep one spot. */
${PL} .sw-abil__act { height: 48px; }
${PL} .sw-abil__act > .sw-hb { min-height: 0; height: 100%; }
${PL} .sw-ctl { height: 100%; gap: 4px; }
${PL} .sw-ctl .sw-hb { font-size: 12px; line-height: 1; padding: 2px; min-width: 44px; }
${PL} .sw-ctl__lines { align-items: center; text-align: center; line-height: 1; }
${PL} .sw-ctl__sub { line-height: 1.05; }
/* hud5: one word over one short line, centred, legible in a 48 px button at 667 px. */
${PL} .sw-ctl__long { display: none; }
${PL} .sw-ctl .sw-hb { font-size: 13px; }
${PL} .sw-ctl__lines { gap: 2px; white-space: nowrap; }
/* polish7: at 667 px the buttons are 46 px; "Rewind" at 13 px is 44 px and spilled its 42. */
@media (max-width: 700px) { ${PL} .sw-ctl .sw-hb { font-size: 12px; letter-spacing: -0.2px; } }
/* The Almanac's name keeps to one line ("None yet" wrapped at 667 px and overflowed the card);
   with no card yet the empty glyph steps aside to give it the room. */
${PL} .sw-alm__name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
${PL} .sw-alm[data-none] .sw-glyph { display: none; }
/* es37: a long weather name ("BORRASCA" at Larger) takes the glyph's room rather than be cut. */
${PL} .sw-alm[data-tight] .sw-glyph { display: none; }
${PL} .sw-abtn__stat { white-space: normal; }
${PL} .sw-end { height: 100%; justify-content: flex-end; }
${PL} .sw-end__btn { min-height: 50px; flex: none; }
/* hud13: Confirm stands in End turn's place (one gold button), the same size. */
${PL} .sw-end > .sw-abil__confirm { min-height: 50px; flex: none; width: 100%; flex-direction: column; gap: 0; }
.tc-overlay:not([data-form-factor^="phone"]) .sw-end > .sw-abil__confirm { width: 100%; min-height: 56px;
  flex: none; flex-direction: column; gap: 0; font-size: 22px; }
/* The narrowest landscape phones (667 px: 100 px columns): End turn and Confirm on one line. */
@media (max-width: 720px) {
  ${PL} .sw-end__btn { font-size: 17px; letter-spacing: 0; }
  ${PL} .sw-abil__confirm { font-size: 10.5px; padding: 0 1px; }
}
${PL} .sw-end__fc { font-size: 11px; line-height: 1.2; background: ${CARD_BG}; border-radius: 4px; padding: 1px 3px; }
/* hud4: the forecast keeps to its own box over End turn and never spills up over Undo/Rewind. */
${PL} .sw-end__fc { flex: 0 1 auto; min-height: 0; overflow: hidden; display: -webkit-box;
  -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; }
${PL} .sw-end__fc[hidden] { display: none; }
/* The readout floats over the sea, top left: a card only while it says something. Up to three
   lines of 12 px in its 44 px. */
${PL} .sw-read { font-size: 12px; padding: 0 6px; background: ${CARD_BG}; border: 1px solid var(--sw-slate);
  border-radius: 4px; }
${PL} .sw-read__line { -webkit-line-clamp: 3; line-clamp: 3; line-height: 1.12; }
/* Help (screens2) is heavier and a size up, but 14 px cannot hold three lines in this 44 px
   card without cutting descenders: 13 px is the most that fits. */
${PL} .sw-read[data-help] { font-size: 13px; }
${PL} .sw-read[data-help] .sw-read__line { line-height: 1.07; }
${PL} .sw-insp { padding: 4px 5px; }

/* ---- a11y (docs/archive/workstreams/a11y.md): additive only, kept last so it wins ---- */
.sw-vol:focus-visible, .sw-panel button:focus-visible { outline: 2px solid var(--sw-whitewash); outline-offset: 2px; }
/* The engine's canvas is focusable (tabIndex 0) but sets an inline outline: none. */
#app canvas:focus-visible { outline: 2px solid var(--sw-whitewash) !important; outline-offset: -2px; }
${PL} .sw-glass .sw-label, ${PP} .sw-glass .sw-label, ${PL} .sw-turn__word, ${PL} .sw-ctl__sub { font-size: 11px; }
@media (prefers-reduced-motion: reduce) {
  .sw-alm[data-flip], .sw-glass__mark[data-lost], .sw-glass__mark[data-gain],
  .sw-glass__mark[data-pending] { animation: none; }
  .sw-banner { transition: none; }
  .sw-banner[data-boss] .sw-banner__title { animation: none; }
}
@media (prefers-contrast: more) {
  .sw-label, .sw-muted, .sw-alm__when, .sw-alm__next, .sw-alm__more, .sw-wcard__role,
  .sw-wcard__state, .sw-wcard__kit, .sw-abil__who, .sw-abtn__text, .sw-abil__hint, .sw-ctl__sub,
  .sw-read__sep, .sw-banner__note, .sw-insp__meta, .sw-panel__note, .sw-panel__stats dt { color: var(--sw-bone); }
  .sw-card { background: var(--sw-deep-sea); border-color: var(--sw-bone); }
  .sw-hb, .sw-glass__mark { border-color: var(--sw-bone); }
  .sw-hb:disabled { opacity: 0.6; }
}
`;

/** Install the stylesheet once per document. */
export function ensureHudStyles(doc: Document = document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const el = doc.createElement('style');
  el.id = STYLE_ID;
  // Storm Carnival (D-032) goes last, so its skin wins over the base rules.
  el.textContent = CSS + CARNIVAL_CSS;
  doc.head.append(el);
}

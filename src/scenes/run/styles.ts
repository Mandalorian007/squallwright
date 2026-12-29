/**
 * The run screens' sheet. Palette and fonts come from the shell's CSS vars (game/styles.ts):
 * `--sw-<palette name>`, `--sw-font-display`, `--sw-font-body`, `--sw-safe-*`.
 *
 * Three lights only (design.md): lamp is what you protect and what you press (the primary
 * button, the lit windows of a region you hold); charge is focus (the choice you are about to
 * confirm); rime is the storm-glass and cold. Nothing here glows: no shadows of light, no blur.
 * Signal orange is enemy intent only, so it never appears between battles.
 *
 * Phone-first (D-012): every control is at least 44 px, nothing waits on hover, the safe-area
 * insets pad every edge, and each screen fits 667×375 without scrolling.
 */

import { heroCss } from '../../content/registry';
import { ensureCarnivalShell } from '../../ui/carnival';

const MUTED = 'rgba(221, 210, 179, 0.72)';
const FAINT = 'rgba(221, 210, 179, 0.4)';
const PANEL = 'rgba(40, 53, 54, 0.92)';

const CSS = `
.sw-run {
  pointer-events: auto;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  grid-template-columns: minmax(0, 1fr);
  align-items: stretch;
  justify-content: stretch;
  gap: clamp(6px, 1.8vmin, 16px);
  padding: clamp(8px, 2.4vmin, 28px);
  padding-top: max(clamp(8px, 2.4vmin, 28px), var(--sw-safe-top));
  padding-right: max(clamp(10px, 3vmin, 36px), var(--sw-safe-right));
  padding-bottom: max(clamp(8px, 2.4vmin, 28px), var(--sw-safe-bottom));
  padding-left: max(clamp(10px, 3vmin, 36px), var(--sw-safe-left));
  background: radial-gradient(ellipse at 50% 30%, var(--sw-tide) -40%, var(--sw-deep-sea) 70%);
  text-align: left;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.sw-run[hidden] { display: none; }
:where(.sw-run) button { font: inherit; color: inherit; touch-action: manipulation; }
.sw-run__in { animation: sw-run-in 200ms ease-out both; }
@keyframes sw-run-in { from { opacity: 0; transform: translateY(6px); } }

/* ---- The progress strip ---- */
.sw-run__strip {
  display: flex;
  align-items: center;
  gap: clamp(8px, 2vmin, 20px);
  min-height: 36px;
  min-width: 0;
}
.sw-run__where {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  flex: 1 1 auto;
  font-family: var(--sw-font-display);
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
}
.sw-run__region { font-size: clamp(16px, 3.6vmin, 26px); color: var(--sw-whitewash); }
.sw-run__battle { font-size: clamp(13px, 2.8vmin, 20px); color: ${MUTED}; }
.sw-run__pips { display: flex; gap: 5px; align-items: center; flex: none; }
.sw-run__pip {
  width: 12px;
  height: 12px;
  border: 2px solid ${FAINT};
  border-radius: 50%;
  box-sizing: border-box;
}
.sw-run__pip[data-boss] { border-radius: 2px; transform: rotate(45deg) scale(0.9); }
.sw-run__pip[data-state='done'] { background: var(--sw-lamp); border-color: var(--sw-lamp); }
.sw-run__pip[data-state='now'] { border-color: var(--sw-charge); }
.sw-run__mode {
  flex: none;
  font-size: 12px;
  color: ${MUTED};
  white-space: nowrap;
}
.sw-run__saved {
  flex: none;
  padding: 2px 8px;
  border: 1px solid var(--sw-lamp);
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  color: var(--sw-lamp);
  white-space: nowrap;
}
.sw-run__glasslabel {
  font-family: var(--sw-font-display);
  font-size: 12px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${MUTED};
}
.sw-run__glass {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  font-family: var(--sw-font-display);
  font-weight: 700;
  font-size: clamp(14px, 3vmin, 20px);
  letter-spacing: 0.04em;
  color: var(--sw-rime);
  white-space: nowrap;
}
.sw-run__cores {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: none;
  font-family: var(--sw-font-display);
  font-weight: 700;
  font-size: clamp(14px, 3vmin, 20px);
  color: var(--sw-bone);
}
.sw-run__core {
  width: 10px;
  height: 10px;
  border: 2px solid var(--sw-bone);
  transform: rotate(45deg);
  box-sizing: border-box;
}

/* ---- The storm-glass meter (rime: the glass and the cold) ---- */
.sw-meter { display: flex; gap: 3px; align-items: flex-end; }
.sw-meter__mark {
  width: 7px;
  height: 18px;
  border: 1.5px solid rgba(168, 225, 255, 0.45);
  border-radius: 2px;
  box-sizing: border-box;
}
.sw-meter__mark[data-on] { background: var(--sw-rime); border-color: var(--sw-rime); }
.sw-meter--big { gap: clamp(4px, 1vmin, 8px); }
.sw-meter--big .sw-meter__mark { width: clamp(12px, 3vmin, 22px); height: clamp(30px, 8vmin, 60px); border-width: 2px; }
.sw-meter__mark[data-mended] { animation: sw-mend 520ms cubic-bezier(.2,.9,.3,1.3) both; }
@keyframes sw-mend {
  0% { background: transparent; border-color: rgba(168, 225, 255, 0.45); transform: scaleY(0.4); }
  100% { background: var(--sw-rime); border-color: var(--sw-rime); transform: none; }
}

/* ---- Shared type and buttons ---- */
.sw-run__eyebrow {
  margin: 0;
  font-family: var(--sw-font-display);
  font-weight: 700;
  font-size: clamp(13px, 2.6vmin, 18px);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--sw-lamp);
}
.sw-run__h {
  margin: 0;
  font-family: var(--sw-font-display);
  font-weight: 900;
  font-size: clamp(26px, 7vmin, 60px);
  line-height: 0.95;
  letter-spacing: 0.01em;
  text-transform: uppercase;
  color: var(--sw-whitewash);
}
.sw-run__p { margin: 0; font-size: clamp(13px, 2.8vmin, 18px); line-height: 1.35; color: var(--sw-bone); }
/* fix24a: the win's next step: a quiet line (short of three stars) or a quiet link (Try Tempest). */
.sw-run__next { display: block; margin: 6px auto 0; font-size: 14px; font-weight: 600; line-height: 1.3;
  color: var(--sw-bone); opacity: 0.85; }
.sw-run__nudge { min-height: 44px; padding: 4px 12px; border: 0; background: none; font: inherit;
  font-size: 15px; font-weight: 800; color: var(--sw-bone); text-decoration: underline; text-underline-offset: 3px;
  cursor: pointer; touch-action: manipulation; }
@media (max-height: 460px) {
  .sw-run__next { display: inline; margin: 0 0 0 0.5em; }
  .sw-run__nudge { min-height: 0; padding: 0 4px; }
  /* fix30a (panel23f-a): the nudge wraps to a row of its own beside "Three stars!", and an
     inline button sat at that row's left edge in a centred card. Its own centred row. */
  .sw-run__next.sw-run__nudge { display: block; width: fit-content; margin: 0 auto; }
  /* The stars' line may wrap to a second row with it: the stars and the gaps give that row back. */
  .sw-run__win:has(.sw-run__next) { gap: 2px; }
  .sw-run__win:has(.sw-run__next) .sw-stars--big { margin: -6px 0; }
  .sw-run__win:has(.sw-run__next) .sw-stars--big .sw-star { font-size: 28px; }
  .sw-run__win:has(.sw-run__next) .sw-stars__words { line-height: 1.2; }
}
.sw-run__nudge:focus-visible { outline: 3px solid var(--sw-bone); outline-offset: 2px; }
.sw-run__muted { color: ${MUTED}; }
.sw-run__foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: clamp(8px, 2vmin, 16px);
  min-height: 48px;
  min-width: 0;
}
.sw-run__next {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  font-size: clamp(13px, 2.8vmin, 17px);
  line-height: 1.25;
  color: var(--sw-bone);
  text-align: right;
  text-wrap: balance;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
.sw-run .sw-btn { flex: none; min-width: 140px; padding: 0 22px; font-size: clamp(18px, 3.6vmin, 26px); }
.sw-run .sw-btn:disabled {
  background: transparent;
  color: ${FAINT};
  border-color: ${FAINT};
  cursor: default;
}
.sw-run__ghost {
  flex: none;
  min-height: 48px;
  min-width: 44px;
  padding: 0 18px;
  font-family: var(--sw-font-display);
  font-weight: 700;
  font-size: clamp(15px, 3vmin, 20px);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--sw-bone);
  background: transparent;
  border: 2px solid ${FAINT};
  border-radius: 3px;
  cursor: pointer;
}
.sw-run__ghost:active { border-color: var(--sw-bone); }
.sw-run__ghost:focus-visible, .sw-run__pick:focus-visible, .sw-run__marker:focus-visible {
  outline: 2px solid var(--sw-whitewash);
  outline-offset: 2px;
}

/* ---- chooseRegion ---- */
.sw-run__regions {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  gap: clamp(10px, 2.4vmin, 28px);
  min-height: 0;
}
.sw-run__mapcell { container-type: size; min-height: 0; min-width: 0; display: flex; align-items: center; justify-content: center; }
.sw-run__map {
  position: relative;
  width: min(100cqw, 100cqh * 100 / 64);
  height: min(100cqh, 100cqw * 64 / 100);
}
.sw-run__map svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.sw-run__marker {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 44px;
  min-height: 44px;
  padding: 0 4px 2px;
  transform: translate(-50%, -14px);
  background: none;
  border: 0;
  cursor: pointer;
}
.sw-run__marker:disabled, .sw-run__marker[aria-disabled='true'] { cursor: default; }
/* focus35: a tap on a region you can't pick gives a small no-shake, and the line says why. */
.sw-run__marker[data-nope] .sw-run__dot { animation: sw-run-nope 260ms ease-out; }
@keyframes sw-run-nope { 25% { translate: -4px 0; } 50% { translate: 4px 0; } 75% { translate: -2px 0; } }
@media (prefers-reduced-motion: reduce) { .sw-run__marker[data-nope] .sw-run__dot { animation: none; } }
.sw-run__dot {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2px solid var(--sw-whitewash);
  background: var(--sw-deep-sea);
  box-sizing: border-box;
}
.sw-run__marker[data-done] .sw-run__dot { background: var(--sw-lamp); border-color: var(--sw-outline); }
.sw-run__marker[data-locked] .sw-run__dot { border-color: ${FAINT}; border-style: dashed; }
.sw-run__marker[aria-pressed='true'] .sw-run__dot {
  border-color: var(--sw-charge);
  box-shadow: 0 0 0 3px var(--sw-deep-sea), 0 0 0 5px var(--sw-charge);
}
.sw-run__mname {
  padding: 1px 6px;
  font-family: var(--sw-font-display);
  font-weight: 700;
  font-size: clamp(12px, 2.6vmin, 17px);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--sw-bone);
  background: rgba(12, 24, 25, 0.78);
  border-radius: 2px;
}
.sw-run__marker[data-locked] .sw-run__mname { color: ${FAINT}; }
.sw-run__marker[aria-pressed='true'] .sw-run__mname { color: var(--sw-charge); }
.sw-run__detail {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: clamp(6px, 1.6vmin, 14px);
  min-width: 0;
  min-height: 0;
  padding: clamp(10px, 2.4vmin, 22px);
  background: ${PANEL};
  border: 1px solid var(--sw-moss);
  border-radius: 4px;
}
.sw-run__detail .sw-run__h { font-size: clamp(24px, 6vmin, 46px); }
.sw-run__facts { font-size: clamp(12px, 2.5vmin, 15px); color: ${MUTED}; margin: 0; }
.sw-run__decklabel {
  margin: 0;
  font-family: var(--sw-font-display);
  font-weight: 700;
  font-size: 13px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${MUTED};
}
.sw-run__deck { display: flex; flex-wrap: wrap; gap: clamp(4px, 1vmin, 8px); }
.sw-run__card {
  display: grid;
  grid-template-columns: auto auto;
  grid-template-rows: auto auto;
  align-items: center;
  column-gap: 3px;
  /* At least this wide, and never narrower than its icon and count (390 px: "×4" spilled). */
  min-width: clamp(44px, 9vmin, 64px);
  padding: 4px 4px 3px;
  box-sizing: border-box;
  background: var(--sw-deep-sea);
  border: 1px solid rgba(86, 112, 79, 0.9);
  border-radius: 3px;
}
.sw-run__card .sw-glyph {
  grid-column: 1;
  width: clamp(18px, 4.4vmin, 28px);
  height: clamp(18px, 4.4vmin, 28px);
  fill: none;
  stroke: var(--sw-bone);
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.sw-run__card .sw-glyph[data-kind='frost'] { stroke: var(--sw-rime); }
.sw-run__count {
  grid-column: 2;
  font-family: var(--sw-font-display);
  font-weight: 900;
  font-size: clamp(15px, 3.4vmin, 22px);
  color: var(--sw-whitewash);
}
.sw-run__cname {
  grid-column: 1 / 3;
  font-size: 11px;
  line-height: 1.2;
  color: ${MUTED};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---- reward ---- */
.sw-run__center {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: clamp(6px, 2vmin, 18px);
  min-height: 0;
  text-align: center;
}
.sw-run__mend { display: flex; align-items: center; gap: clamp(10px, 2.4vmin, 22px); }
.sw-run__plus {
  font-family: var(--sw-font-display);
  font-weight: 900;
  font-size: clamp(30px, 8vmin, 64px);
  color: var(--sw-rime);
  line-height: 1;
}
.sw-run__chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.sw-run__chip {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 2px 12px;
  font-size: clamp(12px, 2.6vmin, 16px);
  color: var(--sw-bone);
  border: 1px solid rgba(86, 112, 79, 0.9);
  border-radius: 15px;
  background: ${PANEL};
}
.sw-run__chip b { font-family: var(--sw-font-display); font-weight: 900; font-size: 1.2em; color: var(--sw-whitewash); }
.sw-run__chip[data-kind='core'], .sw-run__chip[data-kind='page'] { border-color: var(--sw-lamp); }

/* ---- the guild record page (paper: bone, outline ink) ---- */
.sw-run__sheet {
  display: flex;
  flex-direction: column;
  gap: clamp(4px, 1.4vmin, 12px);
  width: min(100%, 36em);
  max-height: 100%;
  box-sizing: border-box;
  padding: clamp(12px, 3vmin, 32px) clamp(16px, 4vmin, 40px);
  color: var(--sw-outline);
  background: var(--sw-bone);
  border-radius: 2px;
  box-shadow: 0 0 0 1px var(--sw-outline), 6px 8px 0 rgba(9, 18, 19, 0.6);
  text-align: left;
}
.sw-run__sheet .sw-run__eyebrow { color: var(--sw-slate); }
.sw-run__sheet .sw-run__h { color: var(--sw-outline); font-size: clamp(22px, 5.4vmin, 40px); }
.sw-run__sheet .sw-run__p { color: var(--sw-outline); font-size: clamp(13px, 2.8vmin, 18px); }
.sw-run__hand { margin: 0; font-size: clamp(12px, 2.4vmin, 15px); font-style: italic; color: var(--sw-slate); text-align: right; }

/* ---- upgrade: spend a charge core ---- */
.sw-run__shop {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  /* refine3: three upgrades on offer, so one row of cards (and the hearts card beside them). */
  grid-template-rows: auto minmax(0, 1fr);
  grid-auto-flow: row;
  gap: clamp(5px, 1.4vmin, 12px);
  min-height: 0;
}
.sw-run__shop[data-mend] { grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 0.9fr); }
.sw-run__shophead { grid-column: 1 / -1; grid-row: 1; display: flex; align-items: baseline; gap: 12px; min-width: 0; }
.sw-run__shophead .sw-run__h { font-size: clamp(22px, 5.6vmin, 44px); white-space: nowrap; }
.sw-run__pick {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  min-width: 0;
  min-height: 44px;
  padding: clamp(6px, 1.6vmin, 14px);
  text-align: left;
  background: ${PANEL};
  border: 2px solid rgba(86, 112, 79, 0.9);
  border-top: 4px solid var(--sw-wright, var(--sw-moss));
  border-radius: 4px;
  cursor: pointer;
  overflow: hidden;
}
.sw-run__pick[aria-pressed='true'] { border-color: var(--sw-charge); border-top-color: var(--sw-charge); background: var(--sw-slate); }
.sw-run__pick:disabled { cursor: default; opacity: 0.55; }
.sw-run__who {
  font-size: clamp(10px, 2.1vmin, 13px);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${MUTED};
}
.sw-run__uname {
  font-family: var(--sw-font-display);
  font-weight: 900;
  font-size: clamp(17px, 4vmin, 28px);
  line-height: 1;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--sw-whitewash);
}
.sw-run__utext { font-size: clamp(15px, 2.5vmin, 17px); line-height: 1.25; color: var(--sw-bone); }
.sw-run__utop { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sw-run__uicon { flex: none; width: clamp(26px, 6vmin, 36px); height: clamp(26px, 6vmin, 36px);
  color: var(--sw-wright, var(--sc-gold)); fill: currentColor; stroke: currentColor; }
.sw-run__pick[data-kind='mend'] .sw-run__uicon { color: var(--sc-threat); }
.sw-run__tag {
  margin-top: auto;
  font-family: var(--sw-font-display);
  font-weight: 700;
  font-size: 12px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--sw-lamp);
}
.sw-run__pick[data-kind='mend'] { grid-column: 4; grid-row: 2; border-top-color: var(--sw-rime); justify-content: center; }
.sw-run__pick[data-kind='mend'] .sw-run__uname { color: var(--sw-rime); }

/* ---- won / lost ---- */
.sw-run__totals {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, auto));
  gap: clamp(4px, 1.2vmin, 10px) clamp(14px, 4vmin, 40px);
  margin: 0;
}
.sw-run__total { display: flex; flex-direction: column; align-items: center; min-width: 0; }
.sw-run__total dt { order: 2; font-size: clamp(11px, 2.4vmin, 14px); color: ${MUTED}; white-space: nowrap; }
.sw-run__total dd {
  order: 1;
  margin: 0;
  font-family: var(--sw-font-display);
  font-weight: 900;
  font-size: clamp(22px, 5.6vmin, 44px);
  line-height: 1;
  color: var(--sw-whitewash);
}
.sw-run__epilogue { max-width: 38em; }

/* ---- Portrait: stack what sits side by side ---- */
@media (orientation: portrait) {
  .sw-run__regions { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto; align-content: center; }
  .sw-run__shop, .sw-run__shop[data-mend] { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: auto; grid-auto-flow: row; align-content: start; }
  .sw-run__strip { flex-wrap: wrap; row-gap: 4px; }
  .sw-run__where { flex-basis: 100%; }
  .sw-run__mapcell { aspect-ratio: 100 / 64; max-height: 46vh; }
  .sw-run__pick[data-kind='mend'] { grid-column: 1 / -1; grid-row: auto; }
  /* refine1: one card per row, so each effect reads on one line. */
  .sw-run__shop, .sw-run__shop[data-mend] { grid-template-columns: minmax(0, 1fr); }
  .sw-run__utext { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  /* i18n2: another locale's effect lines run longer; they wrap to two lines instead of clipping. */
  :root[data-locale]:not([data-locale="en"]) .sw-run__utext { white-space: normal; overflow: visible;
    text-overflow: clip; }
  .sw-run__shophead { flex-direction: column; gap: 2px; }
  .sw-run__totals { grid-template-columns: repeat(2, minmax(0, auto)); }
  .sw-run__foot { flex-wrap: wrap; }
  .sw-run__next { flex-basis: 100%; -webkit-line-clamp: 3; }
}
/* A short landscape phone: tighten so everything fits in one screen. */
@media (orientation: landscape) and (max-height: 430px) {
  /* depth24 hid the bonus / unlock line here. fix25a (panel23c #6): it stays, as one compact
     line (small, no wrap, cut with … rather than pushing the buttons off the screen). */
  .sw-run__extra { font-size: 12px; line-height: 1.2; margin: 0; white-space: nowrap; overflow: hidden;
    text-overflow: ellipsis; max-width: 100%; }
  /* clarity (critic C4): the weather keeps its name here too, on one line: "Rain ×4". */
  .sw-run__deck .sw-run__card { width: auto; grid-template-columns: auto auto auto;
    grid-template-rows: auto; column-gap: 4px; padding: 3px 6px; }
  .sw-run__deck .sw-run__cname { grid-column: 2; grid-row: 1; font-size: 12px; white-space: nowrap; }
  .sw-run__deck .sw-run__count { grid-column: 3; grid-row: 1; }
  .sw-run__deck .sw-run__card .sw-glyph { width: 16px; height: 16px; }
  .sw-run__shophead .sw-run__p { font-size: 13px; min-width: 0; }
}

/* critic3 #10: the run-win beat. The three heroes cheer, confetti falls; the stars, totals and
   buttons wait (data-beat on the root), then fade in. */
.sw-run__heroes { display: flex; justify-content: center; gap: clamp(10px, 4vmin, 22px); margin: 0 0 8px; }
.sw-run__hero { width: clamp(56px, 17vmin, 84px); height: clamp(56px, 17vmin, 84px); border-radius: 50%;
  border: 3px solid var(--sc-line); box-shadow: 0 4px 0 var(--sc-line); --sc-hero: var(--sc-wren);
  animation: sw-run-cheer 900ms cubic-bezier(.3, 1.6, .5, 1) both; }
${heroCss('.sw-run__hero[data-wright="$"]', '--sc-hero: var(--sc-$); animation-delay: calc($n * 150ms);')}
@keyframes sw-run-cheer { 0% { transform: translateY(40px) scale(0.4); opacity: 0; }
  60% { transform: translateY(-14px) scale(1.08); opacity: 1; } 80% { transform: translateY(0) scale(0.97); }
  100% { transform: none; opacity: 1; } }
/* The faces carry their own paint (portraits16); this only sizes them. */
.sw-run__hero .sw-face { width: 100%; height: 100%; border-radius: 50%; display: block; }
/* The Stormwatch end line sits under the stats now (polish4), not in the foot's row: there it was
   flex 1 1 auto, which in this column grew it down past a landscape phone's height. */
.sw-run__center > .sw-disc-end { flex: 0 0 auto; justify-content: center; max-width: min(100%, 560px); }
.sw-run [data-after], .sw-run[data-screen="won"] .sw-run__foot { transition: opacity 450ms ease-out; }
.sw-run[data-beat] [data-after], .sw-run[data-beat] .sw-run__foot { opacity: 0; pointer-events: none; }

@media (prefers-reduced-motion: reduce) {
  .sw-run__in, .sw-meter__mark[data-mended], .sw-run__hero { animation: none; }
}
`;

/**
 * The run screens in the casual skin (D-032 layout, wave 7 "Stormlit" colour): a storm sky
 * behind, storm-glass panels with a 14 px radius, hearts for the glass, one lantern-gold primary.
 * Last, so it wins over the rules above.
 */
const CARNIVAL_RUN = `
.sw-run { background: linear-gradient(180deg, #0f1d24 0%, #1c3540 50%, #2a4a52 100%); color: var(--sc-text); }
.sw-run__region, .sw-run__h { color: var(--sc-text); text-shadow: 0 3px 0 var(--sc-line); }
.sw-run__battle, .sw-run__mode, .sw-run__glasslabel, .sw-run__muted, .sw-run__facts, .sw-run__decklabel,
.sw-run__total dt { color: var(--sc-soft); }
.sw-run__p, .sw-run__next { color: var(--sc-text); }
.sw-run__eyebrow { color: var(--sc-gold); text-shadow: 0 2px 0 var(--sc-line); }
.sw-run__pip { border-color: rgba(243, 236, 220, 0.55); }
.sw-run__pip[data-state='done'] { background: var(--sc-gold); border-color: var(--sc-line); }
.sw-run__pip[data-state='now'] { border-color: var(--sc-text); background: rgba(243, 236, 220, 0.3); }
.sw-run__glass { color: var(--sc-text); text-shadow: 0 2px 0 var(--sc-line); }
.sw-meter { gap: 2px; align-items: center; }
/* hearts18: the town's marks are plain bone bars (never hearts: hearts are the heroes'). */
.sw-meter__mark, .sw-meter--big .sw-meter__mark { border: none; border-radius: 2px; width: 10px; height: 15px;
  background: rgba(6, 15, 18, 0.45); }
.sw-meter__mark[data-on] { background: var(--sc-town); }
.sw-run__townico, .sw-run__healico { width: 22px; height: 22px; flex: none; fill: var(--sc-town);
  stroke: var(--sc-line); stroke-width: 1.6; stroke-linejoin: round; }
.sw-run__townico [data-line], .sw-run__healico [data-line] { fill: none; stroke: var(--sc-town); stroke-width: 2.4; }
.sw-meter--big { gap: clamp(4px, 1vmin, 8px); }
.sw-meter--big .sw-meter__mark { width: clamp(12px, 3vmin, 22px); height: clamp(22px, 5.6vmin, 40px); }
@keyframes sw-mend { 0% { background: var(--sc-heal); transform: scale(0.3); } 100% { background: var(--sc-town); transform: none; } }
.sw-run__core { border-color: var(--sc-gold); background: var(--sc-gold); box-shadow: 0 0 0 2px var(--sc-line); }
.sw-run__cores { color: var(--sc-text); }
.sw-run__detail, .sw-run__pick, .sw-run__card, .sw-run__chip {
  background: var(--sc-glass); border: 3px solid rgba(6, 15, 18, 0.8); border-radius: 14px;
  box-shadow: var(--sc-glass-shadow); color: var(--sc-text); }
.sw-run__chip { border-radius: 18px; }
.sw-run__card { border-radius: 10px; box-shadow: inset 0 0 0 1px var(--sc-rim), 0 3px 0 rgba(2, 8, 10, 0.6); }
.sw-run__pick { border-top: 6px solid var(--sw-wright, var(--sc-panel-hi)); }
.sw-run__pick[aria-pressed='true'] { border-color: var(--sc-line); border-top-color: var(--sw-wright, var(--sc-gold));
  background: linear-gradient(180deg, rgba(82, 66, 36, 0.96), rgba(40, 36, 26, 0.96));
  box-shadow: inset 0 0 0 3px var(--sc-gold), 0 0 18px rgba(243, 227, 189, 0.3), 0 4px 0 var(--sc-line); }
.sw-run__dot { width: 28px; height: 28px; border: 3px solid var(--sc-line); background: var(--sc-text); box-shadow: 0 3px 0 var(--sc-line); }
.sw-run__marker[data-done] .sw-run__dot { background: var(--sc-gold); border-color: var(--sc-line); }
.sw-run__marker[data-locked] .sw-run__dot { background: rgba(243, 236, 220, 0.35); border-color: var(--sc-line); border-style: dashed; }
.sw-run__marker[aria-pressed='true'] .sw-run__dot { background: var(--sc-gold); border-color: var(--sc-line);
  box-shadow: 0 0 0 4px var(--sc-text), 0 0 0 7px var(--sc-line), 0 0 18px 6px rgba(243, 227, 189, 0.6); }
.sw-run__mname { background: rgba(16, 28, 32, 0.94); color: var(--sc-text); border: 2px solid var(--sc-line); border-radius: 10px; padding: 2px 8px;
  box-shadow: 0 2px 0 var(--sc-line); }
.sw-run__marker[data-locked] .sw-run__mname { color: var(--sc-soft); }
.sw-run__marker[aria-pressed='true'] .sw-run__mname { color: var(--sc-ink); background: var(--sc-gold); }
.sw-run__ghost { color: var(--sc-text); background: var(--sc-glass); border: 3px solid rgba(6, 15, 18, 0.85);
  border-radius: 14px; box-shadow: var(--sc-glass-shadow); margin-bottom: 4px; }
.sw-run__ghost:active { transform: translateY(3px); box-shadow: inset 0 0 0 1px var(--sc-rim), 0 1px 0 rgba(2, 8, 10, 0.75); }
.sw-run .sw-btn:disabled { background: rgba(22, 38, 43, 0.6); color: var(--sc-soft); border-color: var(--sc-line);
  box-shadow: none; text-shadow: none; }
.sw-run__sheet { border-radius: 14px; border: 3px solid var(--sc-line); box-shadow: var(--sc-glass-shadow); }
.sw-run__total dd { color: var(--sc-text); text-shadow: 0 2px 0 var(--sc-line); }
.sw-run__ghost:focus-visible, .sw-run__pick:focus-visible, .sw-run__marker:focus-visible { outline: 3px solid var(--sc-text); }
/* The guild's page: optional lore, a quiet link under the results (refine1, critic #10). */
.sw-run__link { align-self: center; min-height: 44px; padding: 0 12px; background: none; border: none;
  font-size: 16px; font-weight: 600; color: var(--sc-soft); text-decoration: underline; text-underline-offset: 3px;
  cursor: pointer; }
.sw-run__link:focus-visible { outline: 3px solid var(--sc-text); border-radius: 8px; }
/* The won screen (refine1): one tight block, lifted toward the optical centre. */
.sw-run__center--win { justify-content: center; padding-bottom: min(12vh, 110px); }
.sw-run__win { display: flex; flex-direction: column; align-items: center; gap: clamp(8px, 1.6vmin, 14px);
  width: min(100%, 420px); box-sizing: border-box; padding: clamp(14px, 3vmin, 26px) clamp(14px, 3vmin, 26px) clamp(16px, 3.4vmin, 28px);
  background: radial-gradient(120% 70% at 50% 0%, rgba(243, 227, 189, 0.24), rgba(243, 227, 189, 0) 60%), var(--sc-glass-solid);
  border: 3px solid var(--sc-line); border-radius: 22px; box-shadow: var(--sc-glass-shadow); }
.sw-run__win .sw-run__eyebrow, .sw-run__win .sw-run__h { margin: 0; }
.sw-run__win .sw-run__h { font-size: clamp(28px, 7.4vmin, 52px); line-height: 1.05; }
.sw-run__win .sw-stars__words { margin: 0; font-size: clamp(17px, 2.6vmin, 22px); font-weight: 700; }
.sw-run__heal { display: inline-flex; align-items: center; gap: 8px; margin: 0; padding: 6px 16px 6px 10px;
  font-size: clamp(17px, 2.6vmin, 22px); font-weight: 700; color: var(--sc-text); background: rgba(6, 15, 18, 0.55);
  border: 2px solid var(--sc-line); border-radius: 999px; }
.sw-run__heal b { font-family: var(--sw-font-display); font-weight: 900; font-size: 1.3em; color: #7dffb0;
  text-shadow: 0 2px 0 var(--sc-line); }
.sw-run__healico { width: 1.3em; height: 1.3em; }
.sw-run__heal:has(> .sw-run__healwhy) { flex-wrap: wrap; justify-content: center; row-gap: 0; }
.sw-run__healwhy { font-size: 0.8em; font-weight: 600; color: var(--sc-soft); }
/* hearts18: the heroes' health, true and by name ("All heroes unhurt", "Osric hurt (2/3)"). */
.sw-run__heroes { display: inline-flex; align-items: center; gap: 8px; margin: 0; padding: 4px 14px 4px 10px;
  font-size: clamp(16px, 2.4vmin, 20px); font-weight: 700; color: var(--sc-text); }
.sw-run__heroheart { color: var(--sc-heart); font-size: 1.3em; line-height: 1; text-shadow: 0 2px 0 var(--sc-line); }
.sw-run__heal[data-kind='healed'] { border-color: var(--sc-heal); box-shadow: 0 0 14px rgba(69, 214, 142, 0.45); }
/* Room for the stars' pop overshoot and the bonus shimmer's 1.12x, net zero to the card. road29:
   4 px let a desktop's 76 px star read 11 px over its box mid-pop at 1024x768, a spill the layout
   guard caught or missed by timing; a phone's small stars (and its own margins below) keep 4 px. */
.sw-run__win .sw-stars--big { margin: -4px 0; padding: 4px 14px; }
@media (min-height: 461px) { .sw-run__win .sw-stars--big { margin-block: -10px; padding-block: 10px; } }
.sw-run__win .sw-stars--big .sw-star { font-size: clamp(52px, 14vmin, 76px); }
.sw-run__win .sw-star[data-on] { text-shadow: 0 3px 0 var(--sc-line), 0 0 18px rgba(243, 227, 189, 0.6); }
/* bossfeel15: what the fight saved, in the display face (gold when every house came through). */
.sw-run__saved { margin: 0; font-family: var(--sw-font-display); font-weight: 900;
  font-size: clamp(20px, 3.4vmin, 28px); line-height: 1.1; color: var(--sc-text); text-shadow: 0 2px 0 var(--sc-line); }
.sw-run__saved[data-all] { color: var(--sc-gold); }
.sw-run__win .sw-run__chips { margin-top: 2px; }
.sw-run__win .sw-run__chip { font-size: clamp(15px, 2.4vmin, 18px); }
/* depth24: a laptop-height landscape screen (1280x720, 1024x768) needs the lift's room for the
   bonus words in the stars' line: no lift, and a wider card so the lines wrap less. */
@media (orientation: landscape) and (max-height: 800px) {
  .sw-run__center--win { padding-bottom: 0; }
  .sw-run__win { width: min(100%, 560px); }
}
@media (max-height: 460px) {
  /* No room for the portraits on a landscape phone: the beat keeps its confetti and its pause. */
  .sw-run__heroes { display: none; }
  .sw-run__center--win { gap: 4px; }
  /* With the Stormwatch line under the stats, the won page's second epilogue paragraph has no room
     on a landscape phone (17 px over at 844x390): the first one carries it. */
  .sw-run__center:has(> .sw-disc-end) .sw-run__epilogue ~ .sw-run__epilogue { display: none; }
  .sw-run__center--win { padding-bottom: 0; }
  .sw-run__win { gap: 4px; padding: 6px 16px 8px; width: min(100%, 760px); }
  .sw-run__win .sw-run__h { font-size: 24px; }
  .sw-run__win .sw-stars--big .sw-star { font-size: 36px; }
  .sw-run__win .sw-stars__words, .sw-run__heal { font-size: 16px; }
  .sw-run__saved { font-size: 18px; }
  .sw-run__heal { padding: 2px 14px 2px 10px; }
  .sw-run__win .sw-run__chips { gap: 6px; }
  .sw-run__win .sw-run__chip { min-height: 28px; }
}
`;

/**
 * screens5 (critic4 #11, #12, #14; uxa11y #7, #8, #20, #26, #27, #30): the storm sky gets a low
 * lantern glow and soft clouds; the reward and run-end buttons sit centred under their panel; the upgrade
 * cards share one even row in landscape; the run-end stats sit evenly; the confetti falls behind
 * the words.
 */
const SCREENS5 = `
.sw-run {
  background:
    radial-gradient(70% 30% at 50% 0%, rgba(120, 170, 175, 0.16), rgba(120, 170, 175, 0) 70%),
    radial-gradient(42% 11% at 14% 20%, rgba(150, 190, 190, 0.10), rgba(150, 190, 190, 0) 70%),
    radial-gradient(34% 9% at 84% 38%, rgba(150, 190, 190, 0.08), rgba(150, 190, 190, 0) 70%),
    radial-gradient(48% 10% at 26% 68%, rgba(150, 190, 190, 0.06), rgba(150, 190, 190, 0) 70%),
    radial-gradient(110% 38% at 50% 110%, rgba(232, 168, 96, 0.30), rgba(232, 168, 96, 0) 70%),
    linear-gradient(180deg, #0f1d24 0%, #1c3540 50%, #2a4a52 100%);
}
/* fix25a (panel23c bug 1): the screen is its own stacking context, so its children's z-index
   stays inside it and a sheet pushed on the stack (Settings from "Try Tempest") draws above it. */
.sw-run { isolation: isolate; }
.sw-run > .sw-party[data-behind] { position: absolute; z-index: 0; }
.sw-run > :not(.sw-party) { position: relative; z-index: 1; }
/* The map's weather: icon chips with names, then one plain line. */
.sw-run .sw-run__deck .sw-run__card { display: inline-flex; align-items: center; gap: 6px; width: auto;
  min-width: 0; padding: 4px 12px 4px 8px; }
.sw-run .sw-run__deck .sw-run__card .sw-glyph { width: 22px; height: 22px; }
.sw-run .sw-run__deck .sw-run__cname { font-size: 15px; font-weight: 700; color: var(--sc-text); white-space: nowrap; }
.sw-run__card[data-most] { box-shadow: inset 0 0 0 2px var(--sc-gold), 0 3px 0 var(--sc-line); }
.sw-run__decknote { margin: 0; font-size: clamp(13px, 2.6vmin, 16px); line-height: 1.3; color: var(--sc-soft); }
@media (orientation: landscape) and (max-height: 400px) {
  .sw-run .sw-run__deck .sw-run__card { padding: 2px 10px 2px 6px; }
  .sw-run .sw-run__deck .sw-run__card .sw-glyph { width: 18px; height: 18px; }
  .sw-run .sw-run__deck .sw-run__cname { font-size: 13px; }
  .sw-run__decknote { font-size: 12px; line-height: 1.2; }
}
/* Upgrade cards: the hero's name is readable, and the cards fill one row however many there are. */
.sw-run .sw-run__who { font-size: clamp(12px, 2.2vmin, 14px); font-weight: 700; color: var(--sc-soft); }
.sw-run__shop, .sw-run__shop[data-mend] { grid-template-columns: repeat(var(--sw-cards, 3), minmax(0, 1fr)); }
.sw-run__pick[data-kind='mend'] { grid-column: auto; grid-row: auto; }
.sw-run .sw-run__shop { grid-template-rows: auto auto; align-content: center; }
.sw-run .sw-run__pick { min-height: clamp(120px, 30vh, 220px); }
/* The run's stars: one group per battle, never one lonely group on its own line. */
.sw-stars-sum__row { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 14px;
  margin: 6px auto 0; max-width: 100%; letter-spacing: 1px; }
.sw-stars-sum__group { white-space: nowrap; font-size: 17px; }
@media (max-width: 560px) {
  .sw-stars-sum__row[data-count='7'], .sw-stars-sum__row[data-count='8'] { max-width: 290px; }
  .sw-stars-sum__group { font-size: 16px; }
}
/* The run's totals: centred rows, so an odd count never leaves one alone in a column. */
.sw-run .sw-run__totals { display: flex; flex-wrap: wrap; justify-content: center;
  gap: clamp(6px, 1.6vmin, 12px) clamp(14px, 4vmin, 34px); max-width: 520px; }
.sw-run .sw-run__total { flex: 0 0 auto; min-width: 84px; }
/* Reward and run end: the buttons sit centred under the panel, not far off at the bottom right. */
.sw-run[data-screen='reward'] .sw-run__foot, .sw-run[data-screen='won'] .sw-run__foot,
.sw-run[data-screen='lost'] .sw-run__foot { justify-content: center; flex-wrap: wrap; }
.sw-run[data-screen='reward'] .sw-run__next, .sw-run[data-screen='won'] .sw-run__next,
.sw-run[data-screen='lost'] .sw-run__next { flex-basis: 100%; text-align: center; }
.sw-run[data-screen='reward'] .sw-run__center--win { padding-bottom: 0; }
/* uxa11y #24: the run end's Discord line reads in bone, with a friendly button beside it. */
.sw-run .sw-disc-end { justify-content: center; }
.sw-run .sw-disc-end__text { color: var(--sc-soft); }
.sw-run .sw-disc-end__link { color: var(--sc-text); background: linear-gradient(180deg, rgba(56, 62, 104, 0.96), rgba(30, 36, 60, 0.96));
  border: 3px solid var(--sc-line); border-radius: 12px; text-shadow: 0 2px 0 var(--sc-line);
  box-shadow: inset 0 0 0 2px rgba(124, 136, 255, 0.55), 0 3px 0 rgba(2, 8, 10, 0.75); }
/* uxa11y #30, #8: the buttons dock under the panel; the space left over sits above and below the
   pair, not between them. */
.sw-run[data-screen='reward'], .sw-run[data-screen='won'], .sw-run[data-screen='lost'] {
  grid-template-rows: auto minmax(min-content, 1fr) auto minmax(0, 0.6fr); align-content: start; }
.sw-run[data-screen='reward'] .sw-run__center, .sw-run[data-screen='won'] .sw-run__center,
.sw-run[data-screen='lost'] .sw-run__center { justify-content: safe flex-end; min-height: min-content; }
.sw-run__strip { align-self: start; align-content: flex-start; }
@media (orientation: portrait) {
  /* Every screen's foot: the hint, the quiet buttons sharing a row, then the gold one, full width. */
  .sw-run__foot { justify-content: center; width: 100%; max-width: 480px; justify-self: center; }
  .sw-run__next { text-align: center; }
  .sw-run__foot > .sw-run__ghost { flex: 1 1 0; min-width: 0; padding-left: 8px; padding-right: 8px; }
  .sw-run__foot > .sw-btn { flex: 1 1 100%; min-width: 0; }
  .sw-run__shop, .sw-run__shop[data-mend] { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; }
  .sw-run .sw-run__pick { min-height: 0; }
}
/* fix26b (panel23d #4): a landscape phone's reward keeps the heroes line (it was hidden with the
   portraits) and fits at Larger text: the town chip, the heroes line and the counts share one
   row (.sw-run__tail), the title and its stars share another (at Larger, the saved banner and the star words a third),
   and the bonus line may wrap. */
.sw-run__tail { display: flex; flex-direction: column; align-items: center; gap: inherit; }
@media (orientation: landscape) and (max-height: 460px) {
  .sw-run__tail { flex-flow: row wrap; justify-content: center; column-gap: 10px; row-gap: 4px; }
  .sw-run__tail > p.sw-run__heroes { display: inline-flex; padding: 0 4px; }
  .sw-run__tail > .sw-run__heal { padding-top: 3px; padding-bottom: 3px; }
  .sw-run__tail > .sw-run__chips { margin-top: 0; }
  /* The title and its stars share a row; every other line keeps its own. */
  .sw-run__win { flex-flow: row wrap; justify-content: center; align-items: center; align-content: center; column-gap: 12px; }
  .sw-run__win > * { flex: 0 0 100%; }
  .sw-run__win > .sw-run__h, .sw-run__win > .sw-stars--big { flex: 0 0 auto; }
  :root[data-sw-text] .sw-run__win > .sw-run__saved, :root[data-sw-text] .sw-run__win > .sw-stars__words { flex: 0 1 auto; }
  :root[data-sw-text] .sw-run__win > .sw-run__saved { padding-left: 12px; padding-right: 12px; }
  .sw-run__win .sw-stars--big { margin: -4px 0; }
  .sw-run__win .sw-stars--big .sw-star { font-size: clamp(30px, 9vmin, 40px); }
  .sw-run__win .sw-run__h { font-size: clamp(22px, 6vmin, 30px); }
  :root[data-sw-text] .sw-run__win { padding-top: 4px; padding-bottom: 6px; }
  :root[data-sw-text] .sw-run__win > .sw-run__eyebrow { display: none; }
  :root[data-sw-text] .sw-run__extra { white-space: normal; }
  /* fit34 (panel23i-b): the Spanish 2★ card ("Dos estrellas. La próxima vez: ...") stood 300 px
     in the 232 the screen leaves it. Its counts (town, heroes, Drowned beaten) and the road keep
     their Normal size, so the counts share one row; the lines a player reads keep Larger. */
  :root[data-sw-text] .sw-run__tail, :root[data-sw-text] .sw-run__road { --tc-text-scale: 1; }
  :root[data-sw-text] .sw-run__road { padding-top: 2px; padding-bottom: 2px; }
  /* The foot's empty line still took a row gap over Continue. */
  .sw-run__foot > .sw-run__next:empty { display: none; }
}
/* fix26b: a short portrait phone (360x640) at Larger text: the card sheds its eyebrow and its
   stars shrink a little, so Continue stays on screen. */
@media (orientation: portrait) and (max-height: 700px) {
  :root[data-sw-text] .sw-run__win > .sw-run__eyebrow { display: none; }
  :root[data-sw-text] .sw-run__win .sw-stars--big .sw-star { font-size: clamp(30px, 8vmin, 40px); }
  :root[data-sw-text] .sw-run__win { padding-top: 8px; padding-bottom: 8px; }
  /* polish32 (panel23h-b #1): the 1★ card (a two-line "Next time", the replay line) still put
     Continue at y 633–689 on a 640 px screen. The town chip, heroes line and counts share rows,
     and the gaps close up. */
  :root[data-sw-text] .sw-run__win { gap: 5px; }
  :root[data-sw-text] .sw-run__tail { flex-flow: row wrap; justify-content: center; column-gap: 10px; row-gap: 4px; }
  :root[data-sw-text] .sw-run__tail > p.sw-run__heroes { display: inline-flex; padding: 0 4px; }
  :root[data-sw-text] .sw-run__tail > .sw-run__heal { padding-top: 3px; padding-bottom: 3px; }
  :root[data-sw-text] .sw-run__tail > .sw-run__chips { margin-top: 0; }
  :root[data-sw-text] .sw-run__win .sw-stars__words { line-height: 1.22; }
}
/* ipad37 (owner, iPad landscape 1180x700 in Safari: Continue cut off under the reward card): on a
   tablet or laptop the card's row is never taller than the room the strip and the buttons leave
   it, so the buttons always sit on screen and a card too tall for that room scrolls inside. Rows:
   strip, the space above, the card, the buttons, the space below (1 : 0.6, as before). The card's
   row keeps room for its shadow, since a scrolling box clips what hangs outside it. */
@media (orientation: landscape) and (min-height: 461px), (orientation: portrait) and (min-width: 700px) and (min-height: 701px) {
  .sw-run[data-screen='reward'], .sw-run[data-screen='won'], .sw-run[data-screen='lost'] {
    grid-template-rows: auto minmax(0, 1fr) minmax(0, max-content) auto minmax(0, 0.6fr); }
  .sw-run[data-screen='reward'] > .sw-run__strip, .sw-run[data-screen='won'] > .sw-run__strip,
  .sw-run[data-screen='lost'] > .sw-run__strip { grid-row: 1; }
  .sw-run[data-screen='reward'] > .sw-run__center, .sw-run[data-screen='won'] > .sw-run__center,
  .sw-run[data-screen='lost'] > .sw-run__center { grid-row: 3; min-height: 0; overflow-y: auto;
    overscroll-behavior: contain; touch-action: pan-y; justify-content: safe center;
    padding-top: 6px; padding-bottom: 12px; }
  .sw-run[data-screen='reward'] .sw-run__center > *, .sw-run[data-screen='won'] .sw-run__center > *,
  .sw-run[data-screen='lost'] .sw-run__center > * { flex-shrink: 0; }
  .sw-run[data-screen='reward'] > .sw-run__foot, .sw-run[data-screen='won'] > .sw-run__foot,
  .sw-run[data-screen='lost'] > .sw-run__foot { grid-row: 4; }
}
/* ipad37: on a landscape tablet or laptop the card's type and spacing follow the screen's height
   (dvh, so Safari's bars count), not its short side alone: at 700 px tall the headline, stars and
   gaps step down so the card and Continue share the screen. At Larger text the town chip, the
   heroes line and the counts share rows in a wider card instead of stacking. */
@media (orientation: landscape) and (min-height: 461px) and (max-height: 1000px) {
  .sw-run__win { gap: clamp(6px, 1.2dvh, 14px);
    padding: clamp(12px, 2.4dvh, 26px) clamp(14px, 3vmin, 26px) clamp(14px, 2.6dvh, 28px); }
  .sw-run__win .sw-run__h { font-size: clamp(28px, 5.8dvh, 52px); }
  .sw-run__win .sw-stars--big .sw-star { font-size: clamp(44px, 8.6dvh, 76px); }
  .sw-run__saved { font-size: clamp(20px, 3.2dvh, 28px); }
  .sw-run__win .sw-stars__words, .sw-run__heal { font-size: clamp(17px, 2.5dvh, 22px); }
  :root[data-sw-text] .sw-run__win { width: min(100%, 820px); }
  :root[data-sw-text] .sw-run__tail { flex-flow: row wrap; justify-content: center; column-gap: 10px; row-gap: 4px; }
  :root[data-sw-text] .sw-run__tail > .sw-run__chips { margin-top: 0; }
}
/* ipad37: an upright tablet (820x1100) gave the card a phone's 420 px, so its lines wrapped twice
   and the card stood 890 px tall at Larger text. It takes the room a tablet has. */
@media (orientation: portrait) and (min-width: 700px) and (min-height: 701px) {
  .sw-run__win { width: min(100%, 600px); }
  :root[data-sw-text] .sw-run__win { width: min(100%, 680px); }
  :root[data-sw-text] .sw-run__tail { flex-flow: row wrap; justify-content: center; column-gap: 10px; row-gap: 4px; }
  :root[data-sw-text] .sw-run__tail > .sw-run__chips { margin-top: 0; }
}
/* polish32 (panel23h-b #1): whatever a card holds, its button is never off screen. On a short
   upright phone the card's row may shrink below its content and scroll inside (it was overflow
   hidden: the 360x640 tester dragged and nothing moved), so the foot keeps its place under it.
   fit34 (panel23i-b: CONTINUAR cut by 9 px at 667x375, Larger text, Spanish): the same on a phone
   on its side, where the whole screen used to scroll and took the button with it. */
@media (orientation: portrait) and (max-height: 700px), (orientation: landscape) and (max-height: 460px) {
  .sw-run[data-screen='reward'], .sw-run[data-screen='won'], .sw-run[data-screen='lost'] {
    grid-template-rows: auto minmax(0, 1fr) auto 0; }
  .sw-run[data-screen='reward'] .sw-run__center, .sw-run[data-screen='won'] .sw-run__center,
  .sw-run[data-screen='lost'] .sw-run__center { min-height: 0; overflow-y: auto; overscroll-behavior: contain;
    touch-action: pan-y; }
  .sw-run[data-screen='reward'] .sw-run__center > *, .sw-run[data-screen='won'] .sw-run__center > *,
  .sw-run[data-screen='lost'] .sw-run__center > * { flex-shrink: 0; }
}
/* fit34: the region map. A marker is a box as wide as its name, and the corner of one box lay over
   the next marker's dot row (Spanish "Los Acantilados" under "Las Ciénagas Heladas": a tap on
   the corner picked the wrong region). A marker now takes taps only where it shows: a 44 px
   column round its dot, and its name. The cut runs wide of the box so no glow is trimmed. */
.sw-run__marker { clip-path: polygon(calc(50% - 30px) -30px, calc(50% + 30px) -30px, calc(50% + 30px) 29px,
  calc(100% + 8px) 29px, calc(100% + 8px) calc(100% + 8px), -8px calc(100% + 8px), -8px 29px,
  calc(50% - 30px) 29px); }
/* fit34: at Larger text on a short phone the region card stood taller than its cell and ran down
   under Back and Set out, and the longest Spanish name ran off the map's edge. There the card and
   the map names keep their Normal size, the map gives up a little height, and a card that is
   still too tall scrolls inside instead of running under the buttons. */
@media (orientation: portrait) and (max-height: 700px), (orientation: landscape) and (max-height: 460px) {
  :root[data-sw-text] .sw-run__detail, :root[data-sw-text] .sw-run__mname { --tc-text-scale: 1; }
  .sw-run__detail { justify-content: safe center; overflow-y: auto; overscroll-behavior: contain;
    touch-action: pan-y; }
  .sw-run__detail > * { flex-shrink: 0; }
  /* More below: a fade and an arrow at the card's foot, gone at the end of the scroll. */
  .sw-run__detail[data-more]::after { content: '\\25BE'; position: sticky; bottom: -10px; flex: none; height: 34px;
    margin-top: calc(-34px - clamp(6px, 1.6vmin, 14px)); display: flex; align-items: flex-end;
    justify-content: center; font-size: 22px; line-height: 1; color: var(--sc-gold);
    text-shadow: 0 2px 0 rgba(2, 8, 10, 0.9); pointer-events: none;
    background: linear-gradient(to bottom, transparent, var(--sc-glass-solid, #14262b) 55%); }
}
/* On its side the card sheds its "Region" eyebrow at Larger text, and then it fits whole. */
@media (orientation: landscape) and (max-height: 460px) {
  :root[data-sw-text] .sw-run__detail > .sw-run__eyebrow { display: none; }
}
@media (orientation: portrait) and (max-height: 700px) {
  :root[data-sw-text] .sw-run__mapcell { max-height: 34vh; }
  :root[data-sw-text] .sw-run__regions { grid-template-rows: auto minmax(0, 1fr); align-content: stretch; }
}
/* Anywhere else a card taller than the screen scrolls the whole screen. */
.sw-run[data-screen='reward'], .sw-run[data-screen='won'], .sw-run[data-screen='lost'] {
  overflow-y: auto; overscroll-behavior: contain; }
`;

const STYLE_ID = 'sw-run-style';

/** The run screens' sheet, once per document. */
export function ensureRunStyles(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS + CARNIVAL_RUN + SCREENS5;
  doc.head.append(style);
  ensureCarnivalShell(doc);
}

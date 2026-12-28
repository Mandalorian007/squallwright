/**
 * clarity12 (owner playtest: "these abilities need to be way more intuitive … it should be
 * obvious when a character is selected what they can do"): the kit strip. The moment a hero is
 * picked it says, in the strip right over their ability button:
 *
 * - what the ability does, as a verb and one plain line with its live numbers;
 * - a tiny Into-the-Breach style card: the caster, the target and what happens to it;
 * - where it works right now ("2 Drowned marked on the board: tap one"), or why it can't.
 *
 * The first time each hero is picked in a session it glows once and reads "New" (the coach mark):
 * no card over the board, and a tap on the strip dismisses it (and aims the ability).
 */

import { loadContent } from '../content';
import { t, tx as tKey } from '../content/copy';
import { BOLT_SHOCK } from '../rules/lightning';
import type { AbilityId, BattleState } from '../rules/types';
import { ABILITY_NAME, WRIGHT_COLOR, WRIGHT_NAME } from './words';

/** What one ability is, in a verb and one line (the strip's words). Live numbers come in. */
export interface KitWords {
  verb: string;
  line: string;
}

type Live = { hit: number; min: number; max: number };

const span = (l: Live) => (l.min === l.max ? `${l.max}` : `${l.min}\u2013${l.max}`);

/**
 * Friendly fire, in the words: Bolt's shock on another hero (BOLT_SHOCK, R-7) and the nudge a
 * thrown hero takes. Rule constants in TS, not data, so the kit passes them in as values.
 */
const SHOCK = BOLT_SHOCK;
const NUDGE = 1;

/**
 * One plain line per ability (kit11). Short enough for two lines of the 360 px strip. The words
 * are `kit.<ability>` in text.json; the live numbers (upgrades included) fill its holes.
 */
export function kitWords(a: AbilityId, l: Live, b: Pick<BattleState, 'upgrades'> | null): KitWords {
  const ups = b?.upgrades ?? [];
  const vars = {
    range: span(l),
    max: l.max,
    damage: l.hit,
    size: loadContent().abilities[a]?.size ?? 0,
    shock: SHOCK,
    nudge: NUDGE,
  };
  // truth18 (panel 17: "1–3 away" read as how far it flies; "3 damage to both" while the
  // preview said "Osric takes 1"): Gust's reach is where it finds its unit, the flight has no
  // limit (R-6.7), and a slam deals `impact` to a Drowned, 1 to a hero.
  const extra = a === 'gust' && ups.includes('crosswind') ? t('kit.gust.crosswind') : '';
  return { verb: tKey(`kit.${a}.verb`), line: tKey(`kit.${a}.line`, vars) + extra };
}

/** What the strip's last line says about where the ability works right now. */
export type KitState =
  /** `n` Drowned marked on the board: tap one. */
  | { kind: 'targets'; n: number }
  /** Targets, but none of them a Drowned (Bolt on empty sand). */
  | { kind: 'noFoe'; canMove: boolean }
  /** Nothing in its lines from here. */
  | { kind: 'empty'; canMove: boolean }
  /** The ability is chosen: lit tiles wait for a tap. */
  /** `foesOnly`: every target is a Drowned (or a fellow hero: Gust, Rime), marked with a chip, not a lit tile. */
  | { kind: 'aiming'; foesOnly?: boolean }
  /** A target waits for Confirm. */
  | { kind: 'waiting' }
  /** The hero has acted (or is frozen, or done). */
  | { kind: 'done'; why: string }
  /** Unknown (no command from the scene): say nothing. */
  | { kind: 'none' };

/** The strip's "where" line, in the player's words. */
export function kitWhere(s: KitState, tap: 'Tap' | 'Click'): string {
  const word = t(tap === 'Click' ? 'model.click' : 'model.tap');
  const vars = { tap: word, tapLower: word.toLowerCase() };
  switch (s.kind) {
    case 'targets':
      return t('kit.where.targets', { ...vars, n: s.n });
    case 'noFoe':
      return t(s.canMove ? 'kit.where.noFoeMove' : 'kit.where.noFoe');
    case 'empty':
      return t(s.canMove ? 'kit.where.emptyMove' : 'kit.where.empty');
    case 'aiming':
      return t(s.foesOnly ? 'kit.where.aimFoes' : 'kit.where.aimTiles', vars);
    case 'waiting':
      return t('kit.where.waiting', vars);
    case 'done':
      return s.why;
    case 'none':
      return '';
  }
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const T = 18;
const G = 2;
const Y = 16;
const tx = (i: number) => 1 + i * (T + G);
const cx = (i: number) => tx(i) + T / 2;
const CY = Y + T / 2;

const GROUND = '#46664a';
const WATER = '#2f86b5';
const ICE = '#bfe6ff';
const ROCK = '#8c7a62';
const FOE = '#1d242b';
const FOE_RIM = '#ff6b5a';
const INK = '#10181c';
/** kit17: another hero on the card (Bolt's shock): Osric's colour (cream is the CTA's). */
const ALLY = (WRIGHT_COLOR as Record<string, string>).osric ?? '#5fd38a';

function tile(i: number, fill: string): string {
  return `<rect x="${tx(i)}" y="${Y}" width="${T}" height="${T}" rx="3" fill="${fill}"/>`;
}
function hero(i: number, color: string): string {
  return `<circle cx="${cx(i)}" cy="${CY}" r="6" fill="${color}" stroke="${INK}" stroke-width="1.6"/>`;
}
function foe(i: number, ghost = false): string {
  const o = ghost ? ' opacity="0.35" stroke-dasharray="2 1.5"' : '';
  return `<circle cx="${cx(i)}" cy="${CY}" r="5.5" fill="${FOE}" stroke="${FOE_RIM}" stroke-width="1.6"${o}/>`;
}
function num(i: number, text: string, color = '#fff', dx = 0): string {
  return `<text x="${cx(i) + dx}" y="11" text-anchor="middle" font-size="10" font-weight="900" fill="${color}" stroke="${INK}" stroke-width="2.6" paint-order="stroke" font-family="system-ui, sans-serif">${text}</text>`;
}
function burst(x: number, y: number, color: string): string {
  const pts: string[] = [];
  for (let k = 0; k < 16; k++) {
    const r = k % 2 === 0 ? 7 : 3;
    const a = (k / 16) * Math.PI * 2;
    pts.push(`${(x + Math.cos(a) * r).toFixed(1)},${(y + Math.sin(a) * r).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${color}" stroke="${INK}" stroke-width="1"/>`;
}
const flake = (i: number) =>
  `<path d="M${cx(i)} ${CY - 6}v12M${cx(i) - 5.2} ${CY - 3}l10.4 6M${cx(i) - 5.2} ${CY + 3}l10.4 -6" stroke="${ICE}" stroke-width="1.5" stroke-linecap="round"/>`;

/** preview13: wrap SVG markup in a group the loop animates (`fly`, `draw`, `pop`, `late`). */
const g = (cls: string, inner: string, style = '') =>
  `<g class="sw-kd-${cls}"${style ? ` style="${style}"` : ''}>${inner}</g>`;
/** A dotted flight trail from tile `a` to tile `b` (centre to centre, trimmed at both ends). */
const trail = (a: number, b: number, color: string) => {
  const dir = Math.sign(b - a);
  return `<path d="M${cx(a) + dir * 6} ${CY}H${cx(b) - dir * 7}" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="0.1 4.2" fill="none"/>`;
};

/**
 * The ability's card: a row of five tiles, the caster on the left, the target and what happens to
 * it, the hit's numbers over the tiles they land on.
 *
 * preview13 (ITB's animated weapon demos, the research's "a thousand times more effective" than
 * text): the card plays as a 2.6 s loop. The thrown Drowned flies and slams, the lance pierces
 * then the line freezes, the bolt strikes then chains. Each moving part sits in a group the
 * stylesheet animates (`sw-kd-*`); with no animation (reduced motion, or a test) every group
 * rests at its last frame, so the static card is the outcome.
 */
export function kitDiagramMarkup(a: AbilityId, color: string, hit: number): string {
  const n = String(hit);
  const step = T + G;
  switch (a) {
    case 'bolt':
      return [
        tile(0, GROUND),
        tile(1, GROUND),
        tile(2, GROUND),
        tile(3, WATER),
        tile(4, WATER),
        hero(0, color),
        foe(3),
        // kit17: a hero standing in the same water takes the shock (1), the card's trade-off.
        hero(4, ALLY),
        g(
          'draw',
          `<path d="M${cx(0) + 6} ${CY - 2}l10 -4l4 5l12 -5l4 5l10 -4" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`,
        ),
        g(
          'late',
          `<path d="M${cx(3) + 4} ${CY + 5}l4 -3l4 3l4 -3" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>`,
        ),
        g('pop', num(3, n, color)),
        g('late', num(4, '1', FOE_RIM)),
      ].join('');
    case 'gust':
      return [
        tile(0, GROUND),
        tile(1, GROUND),
        tile(2, GROUND),
        tile(3, GROUND),
        tile(4, ROCK),
        `<rect x="${tx(4) + 2}" y="${Y - 3}" width="${T - 4}" height="${T}" rx="2" fill="${ROCK}" stroke="${INK}" stroke-width="1.4"/>`,
        hero(0, color),
        foe(1, true),
        g('draw', trail(1, 3, color)),
        // The thrown Drowned starts on tile 1 and flies 2 tiles; at rest it stands on tile 3.
        g('fly', foe(3), `--sw-kd-from:${-2 * step}px`),
        g(
          'pop',
          burst(tx(4) - 1, CY, '#ffd34d') + num(3, n, '#ffd34d', -2) + num(4, n, '#ffd34d', 2),
        ),
      ].join('');
    case 'rime':
      // kit17: the lance freezes the first unit ahead. The Drowned takes its hit, turns to ice and
      // its attack is off (the flake); the one behind it is untouched.
      return [
        tile(0, GROUND),
        tile(1, GROUND),
        tile(2, GROUND),
        tile(3, GROUND),
        tile(4, GROUND),
        hero(0, color),
        foe(2),
        foe(4),
        g(
          'draw',
          `<path d="M${cx(0) + 6} ${CY}H${cx(2) - 6}" stroke="${color}" stroke-width="2.6" stroke-linecap="round"/>` +
            `<path d="M${cx(2) - 9} ${CY - 4}l4 4l-4 4" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
        ),
        g(
          'pop',
          `<rect x="${tx(2) + 2}" y="${Y + 2}" width="${T - 4}" height="${T - 4}" rx="3" fill="${ICE}" fill-opacity="0.55" stroke="${ICE}" stroke-width="1.4"/>` +
            flake(2) +
            num(2, n, ICE),
        ),
      ].join('');
    case 'draft':
      return [
        tile(0, GROUND),
        tile(1, GROUND),
        tile(2, GROUND),
        tile(3, GROUND),
        tile(4, GROUND),
        hero(0, color),
        foe(4, true),
        g('draw', trail(4, 2, color)),
        g('fly', foe(2), `--sw-kd-from:${2 * step}px`),
        g('pop', num(2, n, color)),
      ].join('');
  }
}

/** A fresh diagram element (an SVG, 100×36), for `a` in `hero`'s colour. */
export function kitDiagram(doc: Document, a: AbilityId, hero: string, hit: number): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 36');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'sw-kit__pic');
  const color = (WRIGHT_COLOR as Record<string, string>)[hero] ?? '#ffcf33';
  svg.innerHTML = kitDiagramMarkup(a, color, hit);
  return svg;
}

const STYLE_ID = 'sw-kit-style';
const STYLE = `
/* Upright phones (hud13): the card fills the dock's card lane, beside its ✕. The help line under
   the top bar says where and how (tap, Confirm), so the strip is the ability's card only. */
.tc-region[data-region="cardLane"] > .sw-kit { flex: 1 1 auto; height: auto; min-height: 44px; }
.tc-region[data-region="cardLane"] > .sw-kit .sw-kit__where { display: none; }
.tc-region[data-region="cardLane"] > .sw-kit .sw-kit__picbox { width: 96px; height: 50px; }
.tc-region[data-region="cardLane"] > .sw-kit .sw-kit__title { font-size: 15px; }
.tc-region[data-region="cardLane"] > .sw-kit .sw-kit__line { font-size: 11.5px; line-height: 1.12;
  -webkit-line-clamp: 3; line-clamp: 3; }
.tc-region[data-region="cardLane"] > .sw-kit[data-fit] .sw-kit__line { font-size: 10.5px;
  line-height: 1.1; }
.tc-region[data-region="cardLane"] > .sw-kit[data-fit="2"] .sw-kit__picbox,
.tc-region[data-region="cardLane"] > .sw-kit[data-fit="3"] .sw-kit__picbox { width: 58px; }
.tc-region[data-region="cardLane"] > .sw-kit[data-fit="3"] .sw-kit__line { -webkit-line-clamp: 4;
  line-clamp: 4; }
.tc-region[data-region="left"] > .sw-kit { height: auto; min-height: 64px; align-items: flex-start;
  padding-top: 6px; padding-bottom: 6px; }
.tc-region[data-region="left"] > .sw-kit .sw-kit__where { white-space: normal; }
.tc-region[data-region="left"] > .sw-kit .sw-kit__line { display: block; overflow: visible; }
.sw-kit { display: flex; align-items: center; gap: 8px; width: 100%; height: 100%; min-height: 52px;
  padding: 2px 10px 2px 6px; text-align: left; border-radius: 12px;
  background: rgba(14, 22, 27, 0.88); border: 1.5px solid rgba(255, 255, 255, 0.12);
  border-left: 4px solid var(--sw-wright, #ffcf33); color: var(--sw-bone, #f4ead2); }
.sw-kit[data-off] { visibility: hidden; pointer-events: none; }
.tc-region[data-region="free"] > .sw-kit, .sw-kit[data-gone] { display: none; }
.sw-kit__picbox { flex: none; display: flex; width: 92px; height: 34px; border-radius: 6px;
  background: rgba(0, 0, 0, 0.35); padding: 1px 2px; }
.sw-kit__pic { width: 100%; height: 100%; }
.sw-kit__body { display: flex; flex-direction: column; min-width: 0; flex: 1 1 auto; gap: 1px; }
.sw-kit__head { display: flex; align-items: center; gap: 6px; min-width: 0; }
.sw-kit__title { font-family: var(--sw-font-display); font-weight: 900; font-size: 15px; line-height: 1;
  letter-spacing: 0.03em; text-transform: uppercase; color: var(--sw-wright, #ffcf33); white-space: nowrap; }
.sw-kit__new { display: none; font: 800 10px/14px var(--sw-font-body); padding: 0 6px; border-radius: 7px;
  background: var(--sc-cream, #f3ead2); color: #10181c; text-transform: uppercase; letter-spacing: 0.06em; }
.sw-kit[data-coach] .sw-kit__new { display: inline-block; }
.sw-kit__line { font-size: 12px; line-height: 1.18; font-weight: 600; color: var(--sw-whitewash, #fff);
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
.sw-kit__where { font-size: 11px; line-height: 1.15; font-weight: 700; color: var(--sw-wright, #ffcf33);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sw-kit[data-state="empty"] .sw-kit__where, .sw-kit[data-state="noFoe"] .sw-kit__where,
.sw-kit[data-state="done"] .sw-kit__where { color: rgba(244, 234, 210, 0.7); }
.sw-kit[data-coach] { animation: sw-kit-coach 1.6s ease-in-out 3; }
@keyframes sw-kit-coach { 50% { box-shadow: 0 0 0 2px var(--sw-wright, #ffcf33), 0 0 14px var(--sw-wright, #ffcf33); } }
@media (prefers-reduced-motion: reduce) {
  .sw-kit[data-coach] { animation: none; box-shadow: 0 0 0 2px var(--sw-wright, #ffcf33); }
}
.sw-kd-fly { animation: sw-kd-fly 2.6s ease-in infinite; }
.sw-kd-draw { animation: sw-kd-draw 2.6s linear infinite; }
.sw-kd-pop { animation: sw-kd-pop 2.6s ease-out infinite; transform-box: fill-box; transform-origin: center; }
.sw-kd-late { animation: sw-kd-late 2.6s ease-out infinite; }
.sw-kd-gone { opacity: 0; animation: sw-kd-gone 2.6s linear infinite; }
@keyframes sw-kd-fly { 0%, 18% { transform: translateX(var(--sw-kd-from, 0)); opacity: 1; }
  40%, 86% { transform: translateX(0); opacity: 1; } 96%, 100% { transform: translateX(0); opacity: 0; } }
@keyframes sw-kd-draw { 0%, 14% { opacity: 0; } 20%, 86% { opacity: 1; } 96%, 100% { opacity: 0; } }
@keyframes sw-kd-pop { 0%, 38% { opacity: 0; transform: scale(0.4); } 44% { opacity: 1; transform: scale(1.25); }
  50%, 86% { opacity: 1; transform: scale(1); } 96%, 100% { opacity: 0; transform: scale(1); } }
@keyframes sw-kd-gone { 0%, 38% { opacity: 1; } 46%, 100% { opacity: 0; } }
@keyframes sw-kd-late { 0%, 52% { opacity: 0; } 60%, 86% { opacity: 1; } 96%, 100% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .sw-kd-fly, .sw-kd-draw, .sw-kd-pop, .sw-kd-late, .sw-kd-gone { animation: none; }
}
.sw-kit:focus-visible { outline: 2px solid var(--sw-whitewash, #fff); outline-offset: -2px; }
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const st = doc.createElement('style');
  st.id = STYLE_ID;
  st.textContent = STYLE;
  doc.head.append(st);
}

/** Heroes whose strip has shown its coach mark this session (memory only: no storage). */
const coached = new Set<string>();

/** What the HUD hands the strip each render. */
export interface KitView {
  hero: string | null;
  ability: AbilityId | null;
  /** The ability's live numbers (upgrades included). */
  live: Live;
  state: KitState;
  battle: Pick<BattleState, 'upgrades'> | null;
  tap: 'Tap' | 'Click';
}

export interface KitStrip {
  el: HTMLButtonElement;
  update(v: KitView): void;
  /** Tests: forget which heroes were coached. */
  resetCoach(): void;
}

/**
 * The strip. `onTap`: the player tapped it (aim the ability, as its button does). Its accessible
 * name is the whole of what it says.
 */
export function createKitStrip(doc: Document, onTap: () => void): KitStrip {
  ensureStyle(doc);
  const el = doc.createElement('button');
  el.type = 'button';
  el.className = 'sw-hud sw-kit';
  el.setAttribute('data-off', '');
  el.tabIndex = -1;
  const pic = doc.createElement('span');
  pic.className = 'sw-kit__picbox';
  const body = doc.createElement('span');
  body.className = 'sw-kit__body';
  const head = doc.createElement('span');
  head.className = 'sw-kit__head';
  const badge = doc.createElement('span');
  badge.className = 'sw-kit__new';
  badge.textContent = t('kit.new');
  const title = doc.createElement('span');
  title.className = 'sw-kit__title';
  head.append(badge, title);
  const line = doc.createElement('span');
  line.className = 'sw-kit__line';
  const where = doc.createElement('span');
  where.className = 'sw-kit__where';
  body.append(head, line, where);
  el.append(pic, body);
  let picKey = '';
  let coachHero: string | null = null;
  el.addEventListener('click', () => {
    if (coachHero) {
      coachHero = null;
      el.removeAttribute('data-coach');
    }
    onTap();
  });
  const set = (n: HTMLElement, t: string) => {
    if (n.textContent !== t) n.textContent = t;
  };
  // polish31 (panel23g-b: the Gust card read "…Pushes hi…"): in the upright card lane, a rule
  // that its three lines would cut steps down (smaller type, then a narrower picture, then a
  // fourth line) until all of it shows. Measured only when what it says, or the room it has, changes.
  let fitKey = '';
  const fitLine = () => {
    const lane = el.parentElement?.dataset.region === 'cardLane';
    const key = lane ? `${line.textContent}|${el.clientWidth}` : '';
    if (key === fitKey) return;
    fitKey = key;
    el.removeAttribute('data-fit');
    if (!lane || el.clientWidth === 0) return;
    const cut = () => line.scrollHeight > line.clientHeight + 1;
    for (const step of ['1', '2', '3']) {
      if (!cut()) return;
      el.dataset.fit = step;
    }
  };
  return {
    el,
    update(v) {
      const on = v.hero !== null && v.ability !== null;
      // Off, it keeps its room (the buttons under it never jump) and is out of reach.
      if (on === el.hasAttribute('data-off')) {
        if (on) el.removeAttribute('data-off');
        else el.setAttribute('data-off', '');
        el.tabIndex = on ? 0 : -1;
        if (on) el.removeAttribute('aria-hidden');
        else el.setAttribute('aria-hidden', 'true');
      }
      if (!on || !v.hero || !v.ability) {
        coachHero = null;
        el.removeAttribute('data-coach');
        return;
      }
      const a = v.ability;
      const w = kitWords(a, v.live, v.battle);
      const key = `${v.hero}:${a}:${v.live.hit}`;
      if (key !== picKey) {
        picKey = key;
        pic.replaceChildren(kitDiagram(doc, a, v.hero, v.live.hit));
      }
      el.style.setProperty('--sw-wright', (WRIGHT_COLOR as Record<string, string>)[v.hero] ?? '');
      el.dataset.wright = v.hero;
      el.dataset.state = v.state.kind;
      const name = (WRIGHT_NAME as Record<string, string>)[v.hero] ?? v.hero;
      const abilityName = ABILITY_NAME[a] ?? a;
      // words36: the ability's one name, no second verb beside it ("GUST · THROW").
      set(title, abilityName);
      set(line, w.line);
      const whereText = kitWhere(v.state, v.tap);
      set(where, whereText);
      where.hidden = whereText === '';
      fitLine();
      // The coach mark: the first pick of each hero this session, until it is tapped or the
      // hero is let go (then it never shows for them again).
      if (!coached.has(v.hero)) {
        coached.add(v.hero);
        coachHero = v.hero;
      }
      if (coachHero !== null && coachHero !== v.hero) coachHero = null;
      const coach = coachHero === v.hero && v.state.kind !== 'waiting';
      if (coach) el.setAttribute('data-coach', '');
      else el.removeAttribute('data-coach');
      el.setAttribute(
        'aria-label',
        t('kit.aria', {
          name,
          ability: abilityName,
          line: w.line,
          where: whereText,
        }).trim(),
      );
    },
    resetCoach() {
      coached.clear();
      coachHero = null;
    },
  };
}

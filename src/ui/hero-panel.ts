/**
 * boardspace (owner: "map needs to take up more screen, too hard to tap"): the hero panel, phone
 * portrait only. The width binds the board on an upright phone, so its height always leaves
 * spare; the camera keeps up to HERO_PANEL_ROOM px of it at the foot of the board's space
 * (layout.ts `boardRoom`) and this calm card lives there, between the board and the dock.
 *
 * - A hero picked: their face, name and health as hearts, a one-word state chip, and one plain
 *   line: what they can still do, or, once a target is chosen, what the action will do in the
 *   rules' own preview ("Will do: …", red when it would down one of your heroes).
 * - No hero picked: "Pick a hero" and, for each hero who can still act, their name and verb as
 *   a chip (a tap picks them, as their face in the dock does). The dock's faces carry no names.
 *
 * It repeats nothing from the top bar (town hearts, weather, turn) or the help line, and the
 * ability's rule stays on the ability card in the dock. Hidden during the Drowned turn, deploy,
 * landscape and desktop, and when the phone is too short to give it room.
 */
import { t } from '../content/copy';
import { THREAT_STD } from '../game/a11y/cb';
import { HUD } from '../game/hud-tokens';
import type { AbilityId, BattleState, GameEvent, Unit, WrightId } from '../rules/types';
import { wrightFace } from './glyphs';
import { kitWords } from './kit-card';
import { outcomeChips, outcomeWords } from './outcome';
import { ABILITY_NAME, WRIGHT_ABILITIES, WRIGHT_COLOR, WRIGHT_NAME } from './words';

export interface HeroPanelView {
  /** Phone portrait, the player's turn, not deploying, no panel over it. */
  on: boolean;
  battle: BattleState | null;
  /** The picked hero (a wright), or null. */
  hero: WrightId | null;
  unit: Unit | null;
  /** The armed ability, or null (walking). */
  aiming: AbilityId | null;
  /** A target waits for Confirm: 'move', an ability id, or null. */
  waiting: string | null;
  /** The waiting action's preview events (the rules' result), or null. */
  events: readonly GameEvent[] | null;
  /** A line naming a hero the waiting action would down, or null. */
  danger: string | null;
  canAct: boolean;
  canMove: boolean;
  /** Heroes still able to act this turn, in dock order (the idle chips). */
  ready: readonly WrightId[];
}

export type HeroTone = 'plain' | 'good' | 'danger';

export interface HeroWords {
  /** 'hero' with a pick, 'idle' with the chips, 'off' hidden. */
  mode: 'hero' | 'idle' | 'off';
  title: string;
  /** The state chip ("Moved", "Done", "Frozen", "Aiming", "Moving"); '' when fresh or idle. */
  chip: string;
  line: string;
  tone: HeroTone;
}

/**
 * words36 (panel23k-a #2: the picker said "Zap, Throw, Freeze" while the card and Hint said
 * Bolt, Gust, Rime): the picker names each hero's ability by its one name.
 */
const abilityOf = (id: WrightId): string => {
  const a = WRIGHT_ABILITIES[id]?.[0];
  return a ? (ABILITY_NAME[a] ?? a) : '';
};

const verbOf = (id: WrightId, b: BattleState | null): string => {
  const a = WRIGHT_ABILITIES[id]?.[0];
  return a ? kitWords(a, { hit: 0, min: 0, max: 0 }, b).verb : '';
};

/** What the panel says (pure: the tests read it). */
export function heroPanelWords(v: HeroPanelView): HeroWords {
  if (!v.on || !v.battle) return { mode: 'off', title: '', chip: '', line: '', tone: 'plain' };
  const b = v.battle;
  if (!v.hero || !v.unit) {
    if (v.ready.length === 0) return { mode: 'off', title: '', chip: '', line: '', tone: 'plain' };
    return { mode: 'idle', title: t('heroPanel.pick'), chip: '', line: '', tone: 'plain' };
  }
  const name = WRIGHT_NAME[v.hero];
  const u = v.unit;
  const verb = verbOf(v.hero, b);
  const hero = (chip: string, line: string, tone: HeroTone = 'plain'): HeroWords => ({
    mode: 'hero',
    title: name,
    chip,
    line,
    tone,
  });
  if (u.frozen) return hero(t('heroPanel.chip.frozen'), t('heroPanel.frozen', { name }));
  if (!v.canAct) return hero(t('heroPanel.chip.done'), t('heroPanel.done', { name }));
  if (v.waiting !== null && v.waiting !== 'move' && v.events) {
    if (v.danger)
      return hero(
        t('heroPanel.chip.aiming'),
        t('heroPanel.careful', { danger: v.danger }),
        'danger',
      );
    const none = outcomeChips(b, v.events, 1)[0]?.kind === 'none';
    if (none) return hero(t('heroPanel.chip.aiming'), t('heroPanel.nothing'));
    const words = outcomeWords(b, v.events, v.waiting === 'draft' ? 'pulls' : 'pushes');
    return hero(t('heroPanel.chip.aiming'), t('heroPanel.willDo', { words }), 'good');
  }
  if (v.waiting === 'move') return hero(t('heroPanel.chip.moving'), t('heroPanel.step', { name }));
  if (v.aiming) return hero(t('heroPanel.chip.aiming'), t('heroPanel.aim'));
  // No chip when fresh: "Ready" would read as the dock's READY (end turn) button.
  if (v.canMove)
    return hero('', verb ? t('heroPanel.canMoveThen', { verb }) : t('heroPanel.canMove'));
  return hero(
    t('heroPanel.chip.moved'),
    verb ? t('heroPanel.movedThen', { verb }) : t('heroPanel.moved'),
  );
}

const STYLE_ID = 'sw-hero-panel-style';
const STYLE = `
.sw-hero-panel { position: absolute; left: 0; top: 0; z-index: 2; box-sizing: border-box;
  display: flex; align-items: center; gap: 10px; padding: 8px 12px 8px 8px; border-radius: 14px;
  background: rgba(14, 22, 27, 0.82); border: 1.5px solid rgba(255, 255, 255, 0.12);
  border-left: 4px solid var(--sw-wright, var(--sw-bone, #f4ead2));
  color: var(--sw-bone, #f4ead2); font-family: var(--sw-font-body); pointer-events: none;
  transition: opacity 140ms ease-out; }
.sw-hero-panel[hidden] { display: none; }
.sw-hero-panel__face { flex: none; width: 48px; height: 48px; border-radius: 50%;
  box-shadow: 0 0 0 2px var(--sw-wright, #f4ead2); background: rgba(0, 0, 0, 0.3); }
.sw-hero-panel__face > svg { width: 100%; height: 100%; display: block; }
.sw-hero-panel__body { display: flex; flex-direction: column; gap: 4px; min-width: 0; flex: 1 1 auto; }
.sw-hero-panel__head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sw-hero-panel__name { font-family: var(--sw-font-display); font-weight: 900; font-size: 20px;
  line-height: 1; letter-spacing: 0.03em; text-transform: uppercase; color: var(--sw-wright, #f4ead2);
  white-space: nowrap; }
.sw-hero-panel__hearts { font-size: 15px; line-height: 1; letter-spacing: 1px; color: var(--sc-heart, ${HUD.heart});
  white-space: nowrap; }
.sw-hero-panel__hearts .sw-hero-panel__lost { opacity: 0.28; }
.sw-hero-panel__chip { margin-left: auto; flex: none; font: 800 11px/18px var(--sw-font-body);
  padding: 0 8px; border-radius: 9px; text-transform: uppercase; letter-spacing: 0.06em;
  background: rgba(244, 234, 210, 0.14); color: var(--sw-bone, #f4ead2); }
.sw-hero-panel__chip:empty { display: none; }
.sw-hero-panel[data-chip="Aiming"] .sw-hero-panel__chip { background: var(--sw-bone, #f4ead2); color: #10181c; }
.sw-hero-panel__line { font-size: 14px; line-height: 1.22; font-weight: 600; color: var(--sw-whitewash, #fff);
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
.sw-hero-panel[data-tone="danger"] { border-color: ${THREAT_STD.mark}; }
.sw-hero-panel[data-tone="danger"] .sw-hero-panel__line { color: #fff; font-weight: 800; }
.sw-hero-panel[data-tone="danger"] .sw-hero-panel__chip { background: ${THREAT_STD.mark}; color: #fff; }
.sw-hero-panel[data-mode="idle"] { border-left-color: rgba(244, 234, 210, 0.4); flex-direction: column;
  align-items: stretch; gap: 6px; padding: 6px 10px 7px; }
.sw-hero-panel__title { font-family: var(--sw-font-display); font-weight: 900; font-size: 16px; line-height: 1;
  letter-spacing: 0.06em; text-transform: uppercase; color: rgba(244, 234, 210, 0.78); }
.sw-hero-panel__chips { display: flex; gap: 6px; }
.sw-hero-panel__pick { flex: 1 1 0; min-width: 0; min-height: 44px; pointer-events: auto; cursor: pointer;
  display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px;
  padding: 3px 8px; border-radius: 10px; text-align: left; font: inherit; color: inherit;
  background: rgba(0, 0, 0, 0.28); border: 1.5px solid rgba(255, 255, 255, 0.1);
  border-left: 3px solid var(--sw-wright, #f4ead2); }
.sw-hero-panel__pick b { font-family: var(--sw-font-display); font-weight: 900; font-size: 15px; line-height: 1;
  letter-spacing: 0.03em; text-transform: uppercase; color: var(--sw-wright, #f4ead2); }
.sw-hero-panel__pick span { font-size: 12px; line-height: 1.1; font-weight: 600; color: rgba(244, 234, 210, 0.8); }
.sw-hero-panel__pick:active { transform: scale(0.96); }
.sw-hero-panel__pick:focus-visible { outline: 2px solid var(--sw-whitewash, #fff); outline-offset: 1px; }
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const st = doc.createElement('style');
  st.id = STYLE_ID;
  st.textContent = STYLE;
  doc.head.append(st);
}

export interface HeroPanel {
  el: HTMLElement;
  update(v: HeroPanelView): void;
  /** Lay it in the board's space: `room` px tall at the rect's foot; hidden when `room` is short. */
  place(rect: { x: number; y: number; width: number; height: number }, room: number): void;
  /** What it says now (tests, aria). */
  words(): HeroWords;
}

/** The panel. `onPick`: a hero's idle chip was tapped (pick them, as their dock face does). */
export function createHeroPanel(
  doc: Document,
  onPick: (id: WrightId) => void,
  minRoom: number,
): HeroPanel {
  ensureStyle(doc);
  const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string) => {
    const e = doc.createElement(tag);
    e.className = cls;
    return e;
  };
  const el = mk('div', 'sw-hud sw-hero-panel');
  el.hidden = true;
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  const face = mk('span', 'sw-hero-panel__face');
  face.setAttribute('aria-hidden', 'true');
  const body = mk('span', 'sw-hero-panel__body');
  const head = mk('span', 'sw-hero-panel__head');
  const name = mk('span', 'sw-hero-panel__name');
  const hearts = mk('span', 'sw-hero-panel__hearts');
  const chip = mk('span', 'sw-hero-panel__chip');
  head.append(name, hearts, chip);
  const line = mk('span', 'sw-hero-panel__line');
  body.append(head, line);
  const title = mk('span', 'sw-hero-panel__title');
  const chips = mk('span', 'sw-hero-panel__chips');
  let now: HeroWords = { mode: 'off', title: '', chip: '', line: '', tone: 'plain' };
  let faceKey = '';
  let heartKey = '';
  let chipKey = '';
  let fits = false;
  let mode: HeroWords['mode'] = 'off';
  const set = (n: HTMLElement, t: string) => {
    if (n.textContent !== t) n.textContent = t;
  };
  const showNow = () => {
    const hide = mode === 'off' || !fits;
    if (el.hidden !== hide) el.hidden = hide;
  };
  return {
    el,
    update(v) {
      const w = heroPanelWords(v);
      now = w;
      if (w.mode !== mode) {
        mode = w.mode;
        el.dataset.mode = w.mode;
        el.replaceChildren(
          ...(w.mode === 'hero' ? [face, body] : w.mode === 'idle' ? [title, chips] : []),
        );
      }
      showNow();
      if (w.mode === 'off') return;
      el.dataset.tone = w.tone;
      el.dataset.chip = w.chip;
      if (w.mode === 'idle') {
        el.style.removeProperty('--sw-wright');
        el.removeAttribute('data-wright');
        set(title, w.title);
        const key = v.ready.join(',');
        if (key !== chipKey) {
          chipKey = key;
          chips.replaceChildren(
            ...v.ready.map((id) => {
              const bt = mk('button', 'sw-hero-panel__pick');
              bt.type = 'button';
              bt.dataset.wright = id;
              bt.style.setProperty('--sw-wright', WRIGHT_COLOR[id]);
              const n = doc.createElement('b');
              n.textContent = WRIGHT_NAME[id];
              const s = doc.createElement('span');
              s.textContent = abilityOf(id);
              bt.append(n, s);
              bt.setAttribute(
                'aria-label',
                t('heroPanel.pickOne', { name: WRIGHT_NAME[id], verb: s.textContent ?? '' }),
              );
              bt.addEventListener('click', () => onPick(id));
              return bt;
            }),
          );
        }
        el.setAttribute(
          'aria-label',
          t('heroPanel.pickAll', {
            list: v.ready
              .map((id) => t('heroPanel.pickItem', { name: WRIGHT_NAME[id], verb: abilityOf(id) }))
              .join('; '),
          }),
        );
        return;
      }
      const id = v.hero as WrightId;
      const u = v.unit as Unit;
      el.dataset.wright = id;
      el.style.setProperty('--sw-wright', WRIGHT_COLOR[id]);
      if (faceKey !== id) {
        faceKey = id;
        face.replaceChildren(wrightFace(id));
      }
      set(name, w.title);
      const max = Math.max(1, u.maxHp);
      const hp = Math.max(0, Math.min(max, u.hp));
      const hk = `${hp}/${max}`;
      if (hk !== heartKey) {
        heartKey = hk;
        hearts.replaceChildren();
        for (let i = 0; i < max; i++) {
          const s = doc.createElement('span');
          s.textContent = '\u2665';
          if (i >= hp) s.className = 'sw-hero-panel__lost';
          hearts.append(s);
        }
        hearts.setAttribute('aria-label', t('heroPanel.health', { hp, max }));
      }
      set(chip, w.chip);
      set(line, w.line);
      el.setAttribute(
        'aria-label',
        `${w.title}, ${t('heroPanel.health', { hp, max })}${w.chip ? `, ${w.chip}` : ''}. ${w.line}`,
      );
    },
    place(rect, room) {
      fits = room >= minRoom && rect.width >= 200;
      if (fits) {
        const m = 6;
        const gap = 6;
        const h = Math.max(minRoom, room - gap) - m;
        const s = el.style;
        s.width = `${Math.round(rect.width - 2 * m)}px`;
        s.height = `${Math.round(Math.min(h, 84))}px`;
        // Bottom-anchored at the rect's foot, just over the dock.
        const top = rect.y + rect.height - Math.min(h, 84) - m;
        s.transform = `translate(${Math.round(rect.x + m)}px, ${Math.round(top)}px)`;
      }
      showNow();
    },
    words: () => now,
  };
}

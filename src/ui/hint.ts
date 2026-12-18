/**
 * The Hint (D-032, lane help): one tap and the suggested next action is outlined on the board,
 * with a line for the help bubble ("Try: Wren bolts the beetle"). Unlimited and free.
 *
 * This module is pure words and DOM: the scene asks the controller for the suggestion
 * (`suggest` in src/game/controller/assist.ts) and hands the action here to describe and outline.
 * The button itself is the skin lane's (`data-action="hint"` in the HUD's bottom bar); if the HUD
 * has none, `bindHintButton` adds a fallback so the feature is never missing.
 */
import type { Action, Coord, GameState, Unit } from '../rules/types';
import { unitShort, WRIGHT_NAME } from './words';

/** What the board shows for a hint: the wright to ring, the tiles to pulse, the selection. */
export interface HintFocus {
  /** The help bubble's line. */
  text: string;
  /** The wright to outline (null: End turn). */
  unit: string | null;
  /** The tile to pulse: the move's end or the ability's target. Empty for End turn. */
  tiles: Coord[];
  /** What the scene should select so the target lights: the wright and, for an ability, it. */
  select: { unit: string; ability: string | null } | null;
}

/** The verb an ability takes in a hint ("Wren bolts the beetle"). */
const VERB: Record<string, string> = {
  bolt: 'bolts',
  gust: 'gusts',
  rime: 'freezes',
  draft: 'pulls',
};

const wrightName = (id: string): string =>
  (WRIGHT_NAME as Record<string, string>)[id] ?? id.charAt(0).toUpperCase() + id.slice(1);

function unitOn(state: GameState, x: number, y: number): Unit | undefined {
  return state.battle?.units.find(
    (u) => x >= u.x && x < u.x + u.size && y >= u.y && y < u.y + u.size,
  );
}

/** "the beetle", "Osric", "the Anchor". */
function nameOf(u: Unit): string {
  const n = unitShort(u.def);
  if (u.side === 'wright' || n.startsWith('the ')) return n;
  return `the ${n}`;
}

/**
 * Words and marks for a suggested action. null: nothing to suggest (not the player's turn).
 * `none` is the line when the bot has no suggestion at all.
 */
export function describeHint(state: GameState, action: Action | null): HintFocus | null {
  if (state.battle?.phase !== 'player') return null;
  if (!action || action.type === 'endTurn') {
    return {
      text: 'Try: end the turn. Nothing else helps right now.',
      unit: null,
      tiles: [],
      select: null,
    };
  }
  if (action.type === 'move') {
    const who = wrightName(action.unit);
    return {
      text: `Try: move ${who} to the pulsing tile.`,
      unit: action.unit,
      tiles: [{ x: action.x, y: action.y }],
      select: { unit: action.unit, ability: null },
    };
  }
  if (action.type === 'ability') {
    const who = wrightName(action.unit);
    const verb = VERB[action.ability] ?? 'uses';
    const there = unitOn(state, action.x, action.y);
    let what: string;
    if (there && there.id !== action.unit) what = nameOf(there);
    else if (action.ability === 'gust') what = 'that way';
    else {
      const t = state.battle.tiles[action.y * state.battle.width + action.x];
      what = t?.kind === 'water' ? 'the water' : 'that tile';
    }
    // Gust names its direction's first target when there is one; otherwise "that way".
    const text =
      action.ability === 'gust' && there && there.id !== action.unit
        ? `Try: ${who} gusts toward ${what}.`
        : `Try: ${who} ${verb} ${what}.`;
    return {
      text,
      unit: action.unit,
      tiles: [{ x: action.x, y: action.y }],
      select: { unit: action.unit, ability: action.ability },
    };
  }
  return null;
}

/** The selector the skin lane gives the Hint button. */
export const HINT_SELECTOR = '[data-action="hint"]';

const FALLBACK_CSS = `
.sw-hint-fallback { position: fixed; z-index: 30; left: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px));
  min-width: 56px; min-height: 48px; padding: 6px 14px; border-radius: 14px; border: 3px solid #0f1830;
  background: #2b3d6e; color: #fff6df; font: 700 16px/1 system-ui, sans-serif; letter-spacing: 0.02em;
  box-shadow: 0 4px 0 #0f1830; cursor: pointer; pointer-events: auto; touch-action: manipulation; }
.sw-hint-fallback:active { transform: translateY(3px); box-shadow: 0 1px 0 #0f1830; }
.sw-hint-fallback[disabled] { opacity: 0.45; cursor: default; }
`;

/**
 * Wire every Hint button under `root` (event delegation, so a HUD rebuilt later still works).
 * When the HUD shows none, a fallback button is added to `host`. Returns a dispose function and
 * a setter to switch the button(s) on and off with the turn.
 */
export function bindHintButton(
  doc: Document,
  root: HTMLElement,
  host: HTMLElement,
  fire: () => void,
): { dispose(): void; setEnabled(on: boolean): void } {
  let fallback: HTMLButtonElement | null = null;
  let style: HTMLStyleElement | null = null;
  const onClick = (e: Event) => {
    const t = e.target as Element | null;
    const btn = t?.closest?.(HINT_SELECTOR);
    if (!btn || (btn as HTMLButtonElement).disabled) return;
    // The skin's button may also raise a HUD intent; firing twice shows the same hint.
    e.preventDefault();
    fire();
  };
  root.addEventListener('click', onClick);
  // Give the skin's HUD a frame to mount before adding the fallback.
  const raf = doc.defaultView?.requestAnimationFrame ?? ((f: () => void) => setTimeout(f, 16));
  raf(() => {
    if (root.querySelector(HINT_SELECTOR)) return;
    style = doc.createElement('style');
    style.textContent = FALLBACK_CSS;
    doc.head.append(style);
    fallback = doc.createElement('button');
    fallback.type = 'button';
    fallback.className = 'sw-hint-fallback';
    fallback.dataset.action = 'hint';
    fallback.dataset.testid = 'hint';
    fallback.setAttribute('aria-label', 'Hint: show a good next move');
    fallback.textContent = 'Hint';
    host.append(fallback);
    if (!root.contains(fallback)) fallback.addEventListener('click', onClick);
  });
  return {
    dispose() {
      root.removeEventListener('click', onClick);
      fallback?.remove();
      style?.remove();
    },
    setEnabled(on) {
      for (const b of root.querySelectorAll<HTMLButtonElement>(HINT_SELECTOR)) b.disabled = !on;
      if (fallback) fallback.disabled = !on;
    },
  };
}

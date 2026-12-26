/**
 * The Hint (D-032, lane help): one tap and the suggested next action is outlined on the board,
 * with a line for the help bubble ("Try: Wren bolts the beetle"). Unlimited and free.
 *
 * This module is pure words and DOM: the scene asks the controller for the plan (`hintPlan` in
 * src/game/controller/assist.ts) and hands it here to describe and outline.
 * The button itself is the skin lane's (`data-action="hint"` in the HUD's bottom bar); if the HUD
 * has none, `bindHintButton` adds a fallback so the feature is never missing.
 */

import type { Action, Coord, GameState, Unit } from '../rules/types';
import { HINT_WORDS, unitName, unitShort, WRIGHT_NAME } from './words';

/**
 * The Hint's plan as this module reads it: the shape `hintPlan` (controller/assist.ts) returns.
 * Declared here because ui/ must not import the controller.
 */
export interface HintPlan {
  kind: 'step' | 'safe' | 'helpless';
  action: Action | null;
  follow: Action | null;
  risk: number;
  after: number;
  kills: number;
  /**
   * refine3 #4 (rules3): the health each wright pays for the step, `{ unit, damage }` per wright
   * that pays. Optional: a plan without it (or empty) reads as free.
   */
  cost?: readonly { unit: string; damage: number; next?: boolean; by?: string }[] | null;
  /**
   * refine4 #5: what the plan does, counted the way the ability card's chips and the board's
   * "Saves house" badges count it. Optional: without it the words fall back to risk/after/kills.
   */
  gain?: {
    win: boolean;
    saved: number;
    housesHit: number;
    kills: number;
    hits: number;
    shields: readonly { unit: string; damage: number }[];
    rule: 'dredger' | 'choir' | 'maelstrom' | 'anchor' | null;
    ruleCount: number;
  } | null;
  /** refine4 #2: 2 when this step finishes the plan the last hint made. */
  part?: 1 | 2;
  /** A free step closer to the Drowned (nothing can be hit this turn, nothing threatens). */
  approach?: boolean;
  /** critic5 #10: on safe/helpless, the heroes who could still act but have nothing useful. */
  idle?: readonly string[];
  /** hint9: on safe/helpless, the heroes ending the turn now would lose (weather or Drowned). */
  doomed?: readonly { unit: string; falls: boolean }[];
}

/**
 * hint9: "Wren will fall!", "Osric will go down!", "Wren and Osric will go down!": the warning
 * for heroes the coming turn takes off the board. Shared by the Hint, the readout and End turn.
 */
export function doomWords(doomed: readonly { unit: string; falls: boolean }[]): string | null {
  if (doomed.length === 0) return null;
  if (doomed.length === 1) {
    const d = doomed[0]!;
    return `${wrightName(d.unit)} will ${d.falls ? 'fall' : 'go down'}!`;
  }
  const names = doomed.map((d) => wrightName(d.unit));
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} will go down!`;
}

/** hint9: where a doomed hero's warning points instead of End turn. */
export const DOOM_UNDO = 'Tap Undo or Restart turn to try another way.';

/** A help line that warns of a hero lost (hint9): the readout shows it in threat red. */
export const isDoomLine = (text: string | null | undefined): boolean =>
  !!text && /\bwill (fall|go down)!/.test(text);

/** What the board shows for a hint: the wright to ring, the tiles to pulse, the selection. */
export interface HintFocus {
  /** The help bubble's line. */
  text: string;
  /** The wright to outline (null: End turn). */
  unit: string | null;
  /**
   * The tiles to pulse, in order: the move's end (or the ability's target), then, after a move,
   * the target of the ability it sets up. Empty for End turn.
   */
  tiles: Coord[];
  /**
   * What the scene should select so the step shows as it would by hand: the wright, the ability
   * (for an ability step) and the action to arm, so its preview chip and ghost show at once and
   * one more tap on the target does it. null: End turn.
   */
  select: { unit: string; ability: string | null; armed: Action | null } | null;
  /** The plan's kind: a step to take, nothing threatened, or nothing that helps. */
  kind: HintPlan['kind'];
  /** hint9: ending the turn now loses a hero: the scene must not point at End turn. */
  doomed?: boolean;
}

/** The verb each ability takes in a hint ("Wren zaps the beetle"): one name, one verb. */
const VERB: Record<string, string> = {
  bolt: 'zap',
  gust: 'hurl',
  rime: 'shatter',
  draft: 'pull',
};

/** The ability's one name (Bolt, Gust, Rime). */
const ABILITY: Record<string, string> = {
  bolt: 'Bolt',
  gust: 'Gust',
  rime: 'Rime',
  draft: 'Draft',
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

/** The Drowned nearest (x, y), for "the water by the beetle". */
function nearestFoe(state: GameState, x: number, y: number): Unit | undefined {
  let best: Unit | undefined;
  let d = Number.POSITIVE_INFINITY;
  for (const u of state.battle?.units ?? []) {
    if (u.side !== 'drowned') continue;
    const dx = Math.max(u.x - x, 0, x - (u.x + u.size - 1));
    const dy = Math.max(u.y - y, 0, y - (u.y + u.size - 1));
    if (dx + dy < d) {
      d = dx + dy;
      best = u;
    }
  }
  return best;
}

/** What an ability is aimed at, in a few plain words: "the beetle", "the water by the beetle". */
function targetWords(state: GameState, a: Extract<Action, { type: 'ability' }>): string {
  const there = unitOn(state, a.x, a.y);
  if (there && there.id !== a.unit) return nameOf(there);
  const b = state.battle;
  const t = b?.tiles[a.y * (b?.width ?? 0) + a.x];
  const place = t?.kind === 'water' ? 'the water' : 'the lit tile';
  const foe = nearestFoe(state, a.x, a.y);
  return foe ? `${place} by ${nameOf(foe)}` : place;
}

/** "Bolt on the beetle": the step in the words the ability chips use. */
function abilityWords(state: GameState, a: Extract<Action, { type: 'ability' }>): string {
  return `${ABILITY[a.ability] ?? a.ability} on ${targetWords(state, a)}`;
}

/** "Bolt zaps in a straight line": the ability's one name with its verb, for the aim line. */
export function abilityVerb(ability: string): string {
  return VERB[ability] ?? 'use';
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

/**
 * refine4 #4: the boss rule a step plays, in the words of the boss's intro tip, so the hint
 * teaches it ("Bolt the water it dug": "The water zaps the Dredger.").
 */
export function ruleWords(rule: NonNullable<HintPlan['gain']>['rule'], count = 1): string {
  switch (rule) {
    case 'dredger':
      return 'The water zaps and jams the Dredger.';
    case 'choir':
      return count > 1 ? `The pool zaps ${count} singers.` : 'The pool carries it to a singer.';
    case 'maelstrom':
      return count > 1 ? `The Maelstrom eats ${count} of them.` : 'The Maelstrom eats it.';
    case 'anchor':
      return "The Anchor's chain grabs a Drowned instead.";
    default:
      return '';
  }
}

/**
 * What the step wins, in at most two short phrases so the line fits on a phone (refine4 #5):
 * the win, else houses saved (the board's "Saves house" badges), the Drowned it sinks (the skull
 * chip), the boss rule it plays, the damage it deals (the sword chip), the hero it shields. Every
 * number is the chips' own: the hint never claims what the board doesn't show.
 */
export function gains(plan: HintPlan): string {
  const g = plan.gain;
  if (!g) {
    const saved = plan.risk - plan.after;
    if (saved > 0) return ` Saves ${plural(saved, 'a house', 'houses')}.`;
    if (plan.kills > 0) return ` Kills ${plural(plan.kills, 'one', 'of them')}.`;
    return '';
  }
  if (g.win) return ' Wins the battle!';
  const out: string[] = [];
  if (g.saved > 0) out.push(`Saves ${plural(g.saved, 'a house', 'houses')}.`);
  if (g.kills > 0) out.push(`Kills ${plural(g.kills, 'one', 'of them')}.`);
  if (g.rule) out.push(ruleWords(g.rule, g.ruleCount));
  if (g.hits > 0) out.push(`Hits for ${g.hits}.`);
  const shield = g.shields.find((c) => c.damage > 0);
  if (shield) out.push(`Shields ${wrightName(shield.unit)} from ${shield.damage}.`);
  return out.length ? ` ${out.slice(0, 2).join(' ')}` : '';
}

/** A Drowned in a sentence: "the Anchor" (a boss keeps its capital), "the beetle". */
const foe = (def: string): string => {
  const n = unitName(def);
  return n.startsWith('The ') ? `the ${n.slice(4)}` : unitShort(def).replace(/^(?!the )/, 'the ');
};

/**
 * What the step costs the heroes, after its gains so it reads as the price: " Osric takes 2."
 * Empty when the plan pays nothing or says nothing (refine3 #8, hud3).
 */
export function costWords(plan: Pick<HintPlan, 'cost'>): string {
  const paid = (plan.cost ?? []).filter((c) => c && c.damage > 0);
  if (paid.length === 0) return '';
  // skip12 (critic11 P1): health lost on the Drowned's turn says so, and whose attack takes it
  // ("Hesper takes 2 from the Anchor next turn"), so it never reads as the step's own price.
  const parts = paid.map((c) => {
    const from = c.next && c.by ? ` from ${foe(c.by)}` : '';
    return `${wrightName(c.unit)} takes ${c.damage}${from}${c.next ? ' next turn' : ''}`;
  });
  const line = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  return ` ${line}.`;
}

/**
 * Words and marks for the Hint's plan (`hintPlan` in src/game/controller/assist.ts). null:
 * nothing to show (not the player's turn). It never goes quiet while a house is threatened: a
 * step names the wright, the tile or target and what it saves; with no step it says why.
 */
/** A touch screen (a coarse main pointer): the copy says "Tap". */
function touchScreen(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

export function describeHint(
  state: GameState,
  plan: HintPlan | null,
  /**
   * critic5 #9: a touch player sees a Confirm button for the armed step; a mouse taps the tile.
   * The tap goes before the gains, so a clipped readout still says what to do.
   */
  confirm = true,
): HintFocus | null {
  if (state.battle?.phase !== 'player' || !plan) return null;
  // hud13 (audit #13): a phone never reads "Click", even when its last pointer looked like a
  // mouse (a touch's hover): a coarse pointer always taps.
  const go = confirm ? ' Tap Confirm.' : ` ${touchScreen() ? 'Tap' : 'Click'} the marked tile.`;
  const a = plan.action;
  if (plan.kind !== 'step' || !a || (a.type !== 'move' && a.type !== 'ability')) {
    // hint9 (critic8 P0): never "Every house is safe. Tap End turn." over a hero the weather or
    // the Drowned will take: say who, and point back at Undo / Restart turn, not End turn.
    const doom = doomWords(plan.doomed ?? []);
    if (doom) {
      const text = `${doom} ${DOOM_UNDO}`;
      return { text, unit: null, tiles: [], select: null, kind: plan.kind, doomed: true };
    }
    // The Hint offers any hit that costs at most 1 health first, so say why no hero acts (critic4 #21).
    // critic5 #10: name the heroes still standing by, so ending with them unused reads as a choice.
    const idle = (plan.idle ?? []).map(wrightName);
    const names = idle.length > 1 ? `${idle.slice(0, -1).join(', ')} and ${idle.at(-1)}` : idle[0];
    const why = names
      ? ` ${names} ${idle.length > 1 ? 'have' : 'has'} nothing useful to do this turn, so tap End turn.`
      : ' Tap End turn.';
    const text =
      plan.kind === 'helpless'
        ? `Nothing can stop ${plan.risk === 1 ? 'that hit' : 'those hits'} this turn.${why}`
        : `Every house is safe.${why}`;
    return { text, unit: null, tiles: [], select: null, kind: plan.kind };
  }
  const who = wrightName(a.unit);
  if (a.type === 'move' && plan.approach) {
    return {
      text: `Hint: nothing is in reach yet. Move ${who} to the arrow to close in.${go}`,
      unit: a.unit,
      tiles: [{ x: a.x, y: a.y }],
      select: { unit: a.unit, ability: null, armed: a },
      kind: 'step',
    };
  }
  if (a.type === 'move') {
    const then = plan.follow?.type === 'ability' ? plan.follow : null;
    const next = then
      ? `, then use ${ABILITY[then.ability] ?? then.ability} on ${targetWords(movedState(state, a), then)}`
      : '';
    return {
      text: `Hint: move ${who} to the arrow${next}.${go}${gains(plan)}${costWords(plan)}`,
      unit: a.unit,
      tiles: then
        ? [
            { x: a.x, y: a.y },
            { x: then.x, y: then.y },
          ]
        : [{ x: a.x, y: a.y }],
      select: { unit: a.unit, ability: null, armed: a },
      kind: 'step',
    };
  }
  return {
    text: `${plan.part === 2 ? 'Step 2' : 'Hint'}: ${who}'s ${abilityWords(state, a)}.${go}${gains(plan)}${costWords(plan)}`,
    unit: a.unit,
    tiles: [{ x: a.x, y: a.y }],
    select: { unit: a.unit, ability: a.ability, armed: a },
    kind: 'step',
  };
}

/** The state with `move`'s wright stood on its end tile, for naming what it then aims at. */
function movedState(state: GameState, move: Extract<Action, { type: 'move' }>): GameState {
  const b = state.battle;
  if (!b) return state;
  return {
    ...state,
    battle: {
      ...b,
      units: b.units.map((u) => (u.id === move.unit ? { ...u, x: move.x, y: move.y } : u)),
    },
  };
}

/** The selector the skin lane gives the Hint button. */
export const HINT_SELECTOR = '[data-action="hint"]';

/** The HUD's own Hint button (`hud.ts`), which raises its own intent rather than this binding's. */
export const HUD_HINT_SELECTOR = '.sw-ctl__hint';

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
  let disposed = false;
  const onClick = (e: Event) => {
    const t = e.target as Element | null;
    const btn = t?.closest?.(HINT_SELECTOR);
    if (!btn || (btn as HTMLButtonElement).disabled) return;
    // The HUD's own Hint button raises `{ kind: 'hint' }`, which the scene already answers:
    // firing here too would run the hint search (and its cue) twice for one tap.
    if (btn.matches(HUD_HINT_SELECTOR)) return;
    e.preventDefault();
    fire();
  };
  root.addEventListener('click', onClick);
  // Give the skin's HUD a frame to mount before adding the fallback. A scene that exits within
  // that frame must not get a button afterwards, so the frame checks `disposed`.
  const win = doc.defaultView;
  const raf = win?.requestAnimationFrame?.bind(win) ?? ((f: () => void) => setTimeout(f, 16));
  raf(() => {
    if (disposed || root.querySelector(HINT_SELECTOR)) return;
    style = doc.createElement('style');
    style.textContent = FALLBACK_CSS;
    doc.head.append(style);
    fallback = doc.createElement('button');
    fallback.type = 'button';
    fallback.className = 'sw-hint-fallback';
    fallback.dataset.action = 'hint';
    fallback.dataset.testid = 'hint';
    fallback.setAttribute('aria-label', `${HINT_WORDS.label}: ${HINT_WORDS.tip}`);
    fallback.textContent = HINT_WORDS.label;
    host.append(fallback);
    if (!root.contains(fallback)) fallback.addEventListener('click', onClick);
  });
  return {
    dispose() {
      disposed = true;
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

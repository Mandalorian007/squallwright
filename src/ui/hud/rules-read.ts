/**
 * Read-only rules questions the HUD asks without calling the controller: is an action legal now,
 * does an ability aim at foes only, what the forecast looks like after an action (`noActAfter`),
 * and the stars a won battle earns (`starsShown`).
 */

import { loadContent } from '../../content';
import { t } from '../../content/copy';
import { createRules } from '../../rules';
import { battleStars } from '../../rules/goals';
import type {
  AbilityId,
  BattleState,
  GameState,
  Preview,
  RulesApi,
  UnitId,
} from '../../rules/types';
import { aimsFoesOnly } from '../../scenes/battle-model';
import { helpsFromHere } from '../../scenes/guide-truth';
import { WRIGHT_NAME } from '../words';

// Cached DOM writes.
/**
 * The rules, for one thing only: the end-turn forecast after a previewed action
 * (`forecastTurn` on the preview's own state), so the action readout can say what it changes.
 * The same code the controller runs on a copy; made on first use.
 */
let forecastRules: RulesApi | null = null;
/**
 * D-032 (lane help): does the rules' own step undo apply here? Core adds an `undo` action that
 * takes back the last action of the turn, abilities included. Until it lands this is false and
 * Undo stays a move undo. SWAP POINT: once core's `canUndo(state)` exists, it can replace this.
 */
export function stepUndoLegal(g: GameState | null): boolean {
  return actionLegal(g, 'undo');
}

/**
 * Whether every target the aimed ability can take is a Drowned (Rime): the board marks those with
 * a chip, not a lit tile, so the ability card's line says "a marked Drowned" (onboard13 #10).
 */
export function aimsFoesOnlyNow(g: GameState | null, unit: UnitId, ability: AbilityId): boolean {
  if (g?.battle?.phase !== 'player') return false;
  try {
    forecastRules ??= createRules(loadContent());
    return aimsFoesOnly(g, forecastRules.legalActions(g), unit, ability);
  } catch {
    return false;
  }
}

/** Is an action of this type legal now (player phase only)? Undo and Restart turn read this. */
export function actionLegal(g: GameState | null, type: string): boolean {
  if (!g?.battle || g.battle.phase !== 'player') return false;
  try {
    forecastRules ??= createRules(loadContent());
    return forecastRules.legalActions(g).some((a) => (a.type as string) === type);
  } catch {
    return false;
  }
}

export function forecastAfter(p: Preview): Preview | null {
  try {
    forecastRules ??= createRules(loadContent());
    return forecastRules.forecastTurn(p.state);
  } catch {
    return null; // a stand-in state the real rules can't read: the line just leaves it out
  }
}

/**
 * truth15 (ITB critic: "the move silently used up Osric's action"): a hero may always act after
 * moving (R-0.2), but a move can leave them where no ability reaches anything. The move's line
 * says so before it is made: "Osric can't act from there". Null when the hero acts from the new
 * tile, already acted, or the state can't be read.
 */
export function noActAfter(p: Preview, unit: string | null): string | null {
  if (!unit) return null;
  const w = p.state.battle?.units.find((u) => u.id === unit);
  if (w?.side !== 'wright' || w.acted || w.frozen || p.state.battle?.phase !== 'player') {
    return null;
  }
  try {
    forecastRules ??= createRules(loadContent());
    const name = WRIGHT_NAME[w.def as keyof typeof WRIGHT_NAME] ?? w.def;
    const acts = forecastRules
      .legalActions(p.state)
      .some((a) => a.type === 'ability' && a.unit === unit);
    if (!acts) return t('hud.forecast.cantAct', { who: name });
    // guide17 (casual 090: a move left Hesper nothing to hit, silently): Wren can always zap
    // empty grass, so "can act" alone never warned. With Drowned on the board, the line also
    // shows when nothing the hero can do from the new tile hits one (or saves a house).
    const foes = p.state.battle?.units.some((u) => u.side === 'drowned' && u.hp > 0);
    if (foes && !helpsFromHere(forecastRules, p.state, unit)) {
      return t('hud.forecast.cantHit', { who: name });
    }
    return null;
  } catch {
    return null;
  }
}

/** Stars for a won battle (battles13): the rules' `battleStars`, so the panel and the run agree. */
export function starsShown(b: BattleState): 0 | 1 | 2 | 3 {
  return battleStars(b);
}

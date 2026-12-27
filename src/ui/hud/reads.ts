/**
 * Reads of the battle the HUD's buttons depend on (never rules calls): who is picked, whether the
 * player can act or end, what Undo and Restart turn would take back and why not, who can still act.
 */

import { t } from '../../content/copy';
import type { BattleState, Unit, UnitId } from '../../rules/types';
import { isWright, UNDO_WORDS, unitAt, WRIGHT_NAME } from '../words';
import type { HudCore } from './core';
import { actionLegal, stepUndoLegal } from './rules-read';

export function mountReads(hud: HudCore): void {
  hud.undoTarget = undoTarget;
  hud.canStepUndo = canStepUndo;
  hud.canRewind = canRewind;
  hud.whyNoUndo = whyNoUndo;
  hud.whyNoRewind = whyNoRewind;
  hud.canStill = canStill;
  hud.idleWrights = idleWrights;
  hud.idleWho = idleWho;
  hud.idleShort = idleShort;
  hud.noDrowned = noDrowned;

  // ---- Rules reads (never rules calls) ----
  hud.battle = (): BattleState | null => hud.game?.battle ?? null;
  hud.wright = (id: UnitId | null): Unit | null => {
    if (!id) return null;
    const b = hud.battle();
    const u = b?.units.find((x) => x.id === id);
    return u && u.side === 'wright' ? u : null;
  };
  hud.playing = (): boolean => !hud.busy && hud.battle()?.phase === 'player';
  /** Deploy (R-3): End turn reads Begin and confirms the deploy in one tap; it has no risk. */
  hud.deploying = (): boolean => !hud.busy && hud.battle()?.phase === 'deploy';
  hud.canEnd = (): boolean => hud.playing() || hud.deploying();
  /** calm16 (R-10.1b): the calm opening turn: End turn reads Ready, one tap, and is the CTA. */
  hud.calmTurn = (): boolean => hud.playing() && hud.battle()?.calm === true;

  /** UndoMove's legality (R-13.1) read from the state: selected wright first, then the latest. */
  function undoTarget(): UnitId | null {
    const b = hud.battle();
    if (!b || !hud.playing()) return null;
    const ok = (u: Unit) =>
      u.side === 'wright' &&
      u.moved &&
      !u.acted &&
      u.moveSeq > b.lastAbilitySeq &&
      u.moveFrom !== null &&
      unitAt(b, u.moveFrom.x, u.moveFrom.y) === null;
    const s = hud.wright(hud.sel.unit);
    if (s && ok(s)) return s.id;
    let best: Unit | null = null;
    for (const u of b.units) if (ok(u) && (!best || u.moveSeq > best.moveSeq)) best = u;
    return best?.id ?? null;
  }

  /** D-032: core's step undo can take back the turn's last action (abilities too). */
  function canStepUndo(): boolean {
    return hud.playing() && stepUndoLegal(hud.game);
  }

  /** D-032: Restart turn is unlimited; it is on whenever the rules allow `{ type: 'rewind' }`. */
  function canRewind(): boolean {
    return hud.playing() && actionLegal(hud.game, 'rewind');
  }

  /** Why Undo is switched off, in the player's words (null: it is on). */
  function whyNoUndo(): string | null {
    if (undoTarget() !== null || canStepUndo()) return null;
    const b = hud.battle();
    if (!b) return null;
    if (hud.busy) return t('hud.undo.wait');
    if (b.phase !== 'player') return UNDO_WORDS.none;
    let moved = false;
    let blocked: Unit | null = null;
    for (const u of b.units) {
      if (u.side !== 'wright' || !u.moved || u.moveFrom === null) continue;
      moved = true;
      if (!u.acted && u.moveSeq > b.lastAbilitySeq) blocked = u;
    }
    if (blocked)
      return t('hud.undo.blocked', {
        who: isWright(blocked.def) ? WRIGHT_NAME[blocked.def] : t('hud.undo.their'),
      });
    if (!moved) return `${UNDO_WORDS.none} ${UNDO_WORDS.tip}`;
    return canRewind() ? t('hud.undo.moveOrRestart') : t('hud.undo.move');
  }

  /** Why Rewind turn is switched off (null: it is on). */
  function whyNoRewind(): string | null {
    if (canRewind()) return null;
    const b = hud.battle();
    if (!b) return null;
    if (hud.busy) return t('hud.undo.wait');
    return t('hud.undo.noRestart');
  }

  /**
   * Can this wright still act (polish7: one definition for the headline, its card and End
   * turn): a legal move or ability target left, as `setActive` said; else not acted, not frozen.
   */
  function canStill(u: Unit): boolean {
    if (hud.active) return hud.active.includes(u.id);
    return !u.acted && !u.frozen;
  }

  /** Wrights that can still act (what End turn would waste). */
  function idleWrights(): number {
    const b = hud.battle();
    if (!b || !hud.playing()) return 0;
    let n = 0;
    for (const u of b.units) if (u.side === 'wright' && canStill(u)) n++;
    return n;
  }

  /**
   * intro10 (critic9 P2: "3 can still act" right after Osric moved read as a miscount): the
   * confirm names who can still act: "Osric can still act", "Osric, Hesper to act" (two names
   * fit the button at 360 only that short); all three read "All 3 can still act" (a hero who
   * has only moved still has their ability).
   */
  function idleWho(): string {
    const b = hud.battle();
    if (!b || !hud.playing()) return '';
    const names: string[] = [];
    for (const u of b.units) {
      if (u.side === 'wright' && canStill(u)) {
        names.push(isWright(u.def) ? WRIGHT_NAME[u.def] : u.def);
      }
    }
    if (names.length === 1) return t('hud.idle.one', { who: names[0] ?? '' });
    if (names.length === 2) return t('hud.idle.two', { a: names[0] ?? '', b: names[1] ?? '' });
    return names.length > 2 ? t('hud.idle.all', { n: names.length }) : '';
  }
  /** hud13: the dock's End turn is narrow upright: "Osric can act", "2 can act". */
  function idleShort(): string {
    const b = hud.battle();
    if (!b || !hud.playing()) return '';
    const left = b.units.filter((u) => u.side === 'wright' && canStill(u));
    if (left.length === 1) {
      const d = left[0]!.def;
      return t('hud.idle.shortOne', { who: isWright(d) ? WRIGHT_NAME[d] : d });
    }
    return left.length > 1 ? t('hud.idle.shortMany', { n: left.length }) : '';
  }

  /**
   * No Drowned stands on the board and no shown mark is pending: nothing is left for a wright to
   * kill or block (a mark hidden in Fog may still surface). With a shown mark, the confirm stays:
   * a wright can still stand on it (situation 1).
   */
  function noDrowned(): boolean {
    const b = hud.battle();
    if (!b) return false;
    for (const u of b.units) if (u.side === 'drowned') return false;
    for (const m of b.spawns) if (!m.hidden) return false;
    return true;
  }
}

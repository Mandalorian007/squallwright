/**
 * Selection feedback: applySelection mirrors the pick on the board and HUD, and the one help line,
 * the command (what the picked hero can do) and the end-turn forecast follow it.
 */

import { t } from '../../content/copy';
import type { GameState, Preview } from '../../rules/types';
import { ABILITY_NAME, WRIGHT_NAME } from '../../ui';
import { DOOM_UNDO, doomWords } from '../../ui/hint';
import { forecastDooms } from '../../ui/readout';
import {
  abilitiesOf,
  canStillAct,
  flowHint,
  foesOf,
  helpLine,
  highlightOf,
  reachOf,
  type Selection,
} from '../battle-model';
import { helpsFromHere, reachesFoeAtACost } from '../guide-truth';
import { chipsNameKills, peekLabel, peekTiles, peekWarn } from '../peek';
import { type Setup, setupKind, setupMarks, setupsFor } from '../setups';
import type { BattleCore } from './core';
import { COARSE } from './input';
import { forMouse } from './tutorial';

export function mountSelection(scene: BattleCore): void {
  scene.showPreview = showPreview;
  scene.applySelection = applySelection;
  scene.disarm = disarm;
  scene.showHelp = showHelp;
  scene.showForecast = showForecast;

  // ---- feedback --------------------------------------------------------------------------------

  function showPreview(p: Preview | null) {
    scene.render.showPreview(p);
    scene.ui.showPreview(p);
  }

  scene.abilityName = (a: NonNullable<Selection['ability']>): string => ABILITY_NAME[a] ?? a;
  scene.wrightName = (id: string): string => (WRIGHT_NAME as Record<string, string>)[id] ?? id;

  /** hero29: the picked hero's set-up tiles (scenes/setups.ts), as the board last drew them. */
  let setups: Setup[] = [];
  function setupsNow(): Setup[] {
    const u = scene.sel.unit;
    if (
      scene.opts.bot ||
      u === null ||
      scene.sel.ability !== null ||
      scene.sel.armed ||
      scene.ended
    )
      return [];
    return setupsFor(scene.rules, scene.state(), scene.legal(), u);
  }
  /**
   * hero29: with a set-up tile lit, the one line says what the gold (or blue) tile is for. It
   * takes the move line's place (and the tutorial practice line's, at its `yield` step), since a
   * coloured tile nobody explains is the confetti the panels complain of.
   */
  function setupHint(line: string | null): string | null {
    if (!line || scene.sel.unit === null || scene.sel.ability !== null || scene.sel.armed)
      return line;
    const kind = setupKind(setups);
    if (!kind) return line;
    const first = setups.find((x) => x.kind === kind)!;
    // The best sink names its count ("sinks 2 Drowned at once"): find the tile that sinks most.
    let n = first.n ?? 1;
    if (kind === 'sink') for (const x of setups) if (x.kind === 'sink' && (x.n ?? 0) > n) n = x.n!;
    return t(kind === 'sink' && n > 1 ? 'battle.setup.sinkMany' : `battle.setup.${kind}`, {
      what: scene.abilityName(first.ability),
      n,
    });
  }

  /** Mirror the selection on the board and HUD; preview the armed action from the cache. */
  scene.missNote = null;
  // The cue on screen arrived with the last change: a note keeps the line until the next tap.
  scene.cueFresh = false;

  /**
   * `_focus` is kept for the call sites: the camera no longer moves on a selection (D-030c), so
   * whether a change would have focused the wright no longer matters.
   */
  function applySelection(next: Selection, _focus = true) {
    // A cancelled selection drops the Hint's outline; anything else keeps it until the action.
    if (scene.hintOn && next.unit === null) scene.clearHint();
    if (next.unit !== scene.hintHero) scene.hintHero = null;
    // Refine3 #3: the hint's ghost and arrow belong to its wright; picking another drops them.
    if (scene.hintUnit !== null && next.unit !== scene.hintUnit) scene.showHintMarks(null);
    scene.sel = next;
    const hl = highlightOf(
      scene.legal(),
      scene.sel,
      scene.state(),
      scene.rangeOf,
      scene.render.camera.pitch,
    );
    // Polish5 (critic4 #18): the armed ability's tile is marked on the board, strongly.
    const aimed =
      scene.sel.armed?.type === 'ability' ? { x: scene.sel.armed.x, y: scene.sel.armed.y } : null;
    // clarity12: picked with no ability chosen, the Drowned the ability can hit are marked too.
    const peek = scene.peekNow();
    const lit = hl && aimed ? { ...hl, armed: aimed } : hl;
    // hero29: the move tiles that set a chasm drop or a shatter up, marked beside the plain ones.
    setups = setupsNow();
    const peeked =
      lit && peek.length > 0 && scene.sel.ability === null
        ? { ...lit, peek: peekTiles(peek) }
        : lit;
    scene.render.select(
      peeked && setups.length > 0 ? { ...peeked, setups: setupMarks(setups) } : peeked,
    );
    scene.peekChips?.set(
      scene.sel.unit,
      peek.map((t) => {
        // chain18: a hit that hurts another hero says so on its chip, in amber.
        const warn = peekWarn(t);
        return {
          x: t.x,
          y: t.y,
          ability: t.ability,
          label: peekLabel(t, chipsNameKills(scene.state().battle)),
          ...(t.at ? { ax: t.at.x, ay: t.at.y } : {}),
          ...(warn ? { warn } : {}),
        };
      }),
    );
    scene.ui.setSelection({ unit: scene.sel.unit, ability: scene.sel.ability });
    showCommand();
    const preview = scene.sel.armed ? scene.controller.preview(scene.sel.armed) : null;
    showPreview(preview);
    scene.cueFresh = false;
    scene.stepTutorial(preview && scene.sel.armed?.type !== 'move' ? preview : null);
    showHelp();
    // D-030c: the board keeps one framing all turn; picking a wright, an ability or Move never
    // re-zooms or pans it, so a tile stays under the finger between pick and confirm.
  }

  function disarm() {
    scene.rewindArmed = false;
  }

  /**
   * One line of help at most (D-014): what the next tap does. A waiting second tap first, then
   * the tutorial's cue, then the command line for the selection (critic2 C3).
   */
  function showHelp() {
    const s = scene.state();
    // A touch screen never reads "Click" (launch1): a stray mouse-typed event on a phone
    // (an emulated hover, a synthetic click) does not turn the copy.
    const device = scene.lastDevice === 'mouse' && !COARSE ? 'mouse' : 'touch';
    const L = scene.legal();
    // hint9 (critic8 P0): with nothing picked, a hero the end of the turn would lose (the weather
    // sliding them into a chasm, a Drowned's blow) is the line, never "End the turn".
    const doom =
      !scene.opts.bot && scene.sel.unit === null && s.battle?.phase === 'player' && !scene.ended
        ? doomWords(forecastDooms(scene.controller.forecast().events))
        : null;
    const free = doom ? canStillAct(L, s) : [];
    // guard35 (panel23j-a #1: "Osric is set. Tap Wren next." then Hint's "Wren: nothing useful
    // left."): the command line names a hero only when the Hint does not say nobody has anything
    // useful. The hero the Hint would point at always counts, even for a step closer, so the line
    // and End turn's confirm name the same hero. Read lazily: only a line that names heroes asks.
    let read = false;
    let said: string | null | undefined;
    const verdict = (): string | null | undefined => {
      if (!read) {
        read = true;
        said = scene.usefulHero();
      }
      return said;
    };
    const useful = (u: string, guess: () => boolean): boolean => {
      const v = verdict();
      if (v === null) return false;
      return u === v || guess();
    };
    const hint = scene.opts.bot
      ? null
      : doom
        ? free.length > 0
          ? t('battle.doomHint', { doom })
          : `${doom} ${DOOM_UNDO}`
        : setupHint(
            scene.peekHint(
              flowHint(
                s,
                L,
                scene.sel,
                device,
                scene.abilityName,
                scene.wrightName,
                scene.rangeOf,
                {
                  // guard35: a hero is named only when the Hint agrees (`useful`).
                  helps: (u) => useful(u, () => scene.canHelpNow(s, u)),
                  none: () => verdict() === null,
                  helpsHere: (u) => helpsFromHere(scene.rules, s, u),
                  costlyHere: (u) => reachesFoeAtACost(scene.rules, s, u),
                  // guide17 (calm16 note): never "All set. Tap Ready." over a hero the turn hurts.
                  hurt:
                    scene.sel.unit === null && s.battle?.phase === 'player' && !scene.ended
                      ? scene.hurtWrights(scene.controller.forecast().events)
                      : [],
                  houses:
                    s.battle?.phase === 'player' && !scene.ended && !s.battle.calm
                      ? scene.controller.forecast().summary.housesHit
                      : 0,
                },
              ),
            ),
          );
    // Why the last tap did nothing, until the next thing happens.
    const note = scene.missNote;
    scene.missNote = null;
    const { text: line, more } = helpLine({
      rewind: scene.rewindArmed,
      note,
      hint,
      cue: scene.cue,
      fresh: scene.cueFresh,
      sel: scene.sel,
      live: scene.sel.unit !== null && canStillAct(L).includes(scene.sel.unit),
      // D-032: no deploy phase (auto-deploy), so no deploy line.
      deploy: null,
      device,
      marked:
        !!hint && scene.sel.ability === null && !scene.sel.armed && scene.peekNow().length > 0,
    });
    scene.ui.setHelp(
      // A mouse player clicks (critic C16): the lines are written for a finger.
      line && scene.lastDevice === 'mouse' && !COARSE ? forMouse(line) : line,
      // A tutorial note goes on a tap: the line says so ("Next").
      more,
    );
  }
  /** Tell the HUD what the selected wright can do and what waits for Confirm. */
  function showCommand() {
    if (scene.sel.unit === null || scene.state().battle?.phase !== 'player')
      return scene.ui.setCommand(null);
    const L = scene.legal();
    // hud5: while a move waits for Confirm, the abilities read from the previewed spot.
    const moving = scene.sel.armed?.type === 'move' ? scene.sel.armed : null;
    scene.ui.setCommand({
      canMove: reachOf(L, scene.sel.unit).length > 0,
      usable: abilitiesOf(L, scene.sel.unit),
      // clarity12: how many Drowned the board marks for the bare pick (the kit strip counts them).
      peek: scene.sel.ability === null && !scene.sel.armed ? scene.peekNow().length : null,
      // rime1: which of those touch a Drowned; the rest say "No Drowned in reach".
      foes: foesOf(scene.state(), L, scene.sel.unit, (a) => scene.controller.preview(a)),
      afterMove: moving
        ? abilitiesOf(
            scene.rules.legalActions(scene.controller.preview(moving).state),
            scene.sel.unit,
          )
        : null,
      confirm:
        scene.sel.armed && scene.lastDevice !== 'mouse'
          ? scene.sel.armed.type === 'ability'
            ? scene.sel.armed.ability
            : 'move'
          : null,
    });
  }

  /** The end-turn forecast under End turn, whenever the player could end the turn. */
  function showForecast(s: GameState) {
    const live = s.battle?.phase === 'player' && !scene.ended;
    // Who can still act, one definition for the headline, the cards and End turn (polish7).
    // refine2 #9: the cards, the glow and the coach line read one list (an acted wright is done).
    scene.ui.setActive?.(live ? canStillAct(scene.legal(), s) : null);
    scene.render.setReady?.(live ? canStillAct(scene.legal(), s) : null);
    scene.hintButton?.setEnabled(live);
    scene.ui.setForecast(live ? scene.controller.forecast() : null);
  }
}

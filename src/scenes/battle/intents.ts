/**
 * HUD intents and extras: what each HUD button does (pick, ability, cancel, undo, rewind, End turn,
 * hint, move, confirm, resume, speed, quit, continue, retry, help tap) and opening the pause sheet.
 */

import { t } from '../../content/copy';
import { restartTurn, turnTouched, undoStep } from '../../game/controller';
import { addRetrySeconds } from '../../game/retry';
import type { UiIntent } from '../../game/view';
import { easyStart } from '../../rules/goals';
import { abilityNeed, type HudExtra } from '../../ui';
import {
  aimHighlight,
  findLegal,
  highlightOf,
  NO_SELECTION,
  reachOf,
  type Selection,
  selectionAfter,
  settle,
  stepBack,
  targetsOf,
  unitById,
} from '../battle-model';
import type { BattleCore } from './core';
import { openRetryStore } from './end';

export function mountIntents(scene: BattleCore): void {
  scene.onIntent = onIntent;
  scene.onExtra = onExtra;
  scene.openPause = openPause;

  // ---- HUD intents -----------------------------------------------------------------------------

  function onIntent(i: UiIntent) {
    const t0 = scene.now();
    if (i.kind === 'skip') return scene.queue.skip();
    if (i.kind === 'pause') {
      // The HUD opens its pause panel; the battle holds until it says resume.
      scene.paused = true;
      scene.gestures.reset();
      return;
    }
    if (scene.gameInputLocked()) return;
    const L = scene.legal();
    switch (i.kind) {
      case 'selectUnit':
        scene.disarm();
        scene.applySelection(settle(L, { unit: i.unit, ability: null, armed: null }));
        scene.audio.cue('select');
        break;
      case 'chooseAbility': {
        scene.disarm();
        const ability = i.ability as Selection['ability'] & string;
        const moving =
          scene.sel.unit === i.unit && scene.sel.armed?.type === 'move' ? scene.sel.armed : null;
        if (moving && findLegal(L, moving)) {
          // Into the Breach (ux10, critic9 P2): an ability tapped while a move waits for Confirm
          // commits the move, then aims from the new tile. Undo still takes the move back.
          const after = scene.rules.legalActions(scene.controller.preview(moving).state);
          if (targetsOf(after, i.unit, ability as never).length > 0) {
            scene.armedAt = null;
            scene.audio.cue('confirm');
            scene.sel = { unit: i.unit, ability: ability as never, armed: null };
            scene.dispatch(moving);
          } else {
            scene.missNote = t('battle.noTargetThere', {
              name: scene.abilityName(ability as never),
              need: abilityNeed(ability as never),
            });
            scene.showHelp();
            scene.ui.nudgeHelp();
            scene.audio.cue('invalid');
          }
          break;
        }
        if (scene.sel.unit === i.unit && scene.sel.ability === ability && !scene.sel.auto) {
          // input12 (critic11 P1): the aimed ability tapped again puts it away, back to the bare
          // wright (her lit move tiles). With Cancel and the wright herself, the only ways out.
          scene.applySelection(settle(L, { unit: i.unit, ability: null, armed: null }));
          scene.audio.cue('cancel');
        } else if (scene.sel.unit === i.unit && scene.sel.ability === ability) {
          // One `settle` picked after a move (she can't move, it's all she has): it stays chosen
          // (critic2 C2), and `auto` goes, since the player has now asked for it by name.
          scene.applySelection({ unit: i.unit, ability: ability as never, armed: scene.sel.armed });
          scene.audio.cue('select');
        } else if (targetsOf(L, i.unit, ability as never).length > 0) {
          scene.applySelection({ unit: i.unit, ability: ability as never, armed: null });
          scene.audio.cue('select');
        } else {
          // No target from here: say so (input3: no tap goes unanswered).
          scene.missNote =
            reachOf(L, i.unit).length > 0
              ? t('battle.noTargetMove', {
                  name: scene.abilityName(ability as never),
                  need: abilityNeed(ability as never),
                })
              : t('battle.noTargetHere', {
                  name: scene.abilityName(ability as never),
                  need: abilityNeed(ability as never),
                });
          scene.showHelp();
          scene.ui.nudgeHelp();
          scene.audio.cue('invalid');
        }
        break;
      }
      case 'cancel':
        // One step back: the waiting tap, then the ability, then the wright.
        scene.disarm();
        scene.applySelection(stepBack(L, scene.sel), false);
        scene.audio.cue('cancel');
        break;
      case 'undoMove': {
        // D-032: Undo takes back the last action of this turn, step by step (assist.undoStep:
        // core's step undo once it lands, today's undoMove until then).
        const a = undoStep(scene.state(), L, i.unit);
        if (!a) return scene.audio.cue('invalid');
        scene.audio.cue('confirm');
        scene.dispatch(a);
        break;
      }
      case 'rewind': {
        // D-032: Restart turn is unlimited (assist.restartTurn: core's restartTurn, else rewind).
        const a = restartTurn(L);
        if (!a || !turnTouched(scene.state())) return scene.audio.cue('invalid');
        if (!scene.rewindArmed) {
          scene.rewindArmed = true;
          scene.showHelp();
          scene.audio.cue('tap');
          return;
        }
        scene.audio.cue('confirm');
        scene.sel = NO_SELECTION;
        scene.dispatch(a);
        break;
      }
      case 'endTurn': {
        const a = L.find((x) => x.type === 'endTurn' || x.type === 'confirmDeploy');
        if (!a) return scene.audio.cue('invalid');
        // The HUD has already taken the two taps (D-012): the first showed the forecast. In deploy
        // its End turn reads Begin and raises this at once: it confirms the deploy (R-3).
        scene.audio.cue('confirm');
        scene.sel = NO_SELECTION;
        scene.dispatch(a);
        break;
      }
      case 'hint':
        scene.showHint();
        break;
      case 'hoverAbility':
        if (i.ability && scene.sel.unit === i.unit) {
          scene.render.select(
            aimHighlight(L, i.unit, i.ability as never, scene.state(), scene.rangeOf),
          );
        } else
          scene.render.select(
            highlightOf(L, scene.sel, scene.state(), scene.rangeOf, scene.render.camera.pitch),
          );
        break;
      case 'hoverEndTurn':
        // End turn is armed or hovered: the board shows what the Drowned will do.
        if (i.on) {
          scene.rewindArmed = false;
          scene.showHelp();
        }
        if (!scene.sel.armed && scene.state().battle?.phase === 'player')
          scene.render.showPreview(i.on ? scene.controller.forecast() : null);
        break;
    }
    scene.mark(t0);
  }

  // ---- the HUD's panels (D-021) --------------------------------------------------------------

  function onExtra(e: HudExtra) {
    switch (e.kind) {
      case 'hint': {
        // The HUD's own Hint button (one path: bindHintButton leaves it alone and only wires a
        // fallback button). A bot-driven battle has no hint.
        if (scene.opts.bot) break;
        const t0 = scene.now();
        scene.showHint();
        scene.mark(t0);
        break;
      }
      case 'move': {
        // The Move button: back to the lit tiles, whatever was aimed.
        if (scene.gameInputLocked() || scene.sel.unit === null) break;
        if (reachOf(scene.legal(), scene.sel.unit).length === 0) {
          const u = unitById(scene.state(), scene.sel.unit);
          scene.missNote = u?.moved
            ? t('battle.moved', { who: scene.wrightName(scene.sel.unit) })
            : t('battle.cantMove', { who: scene.wrightName(scene.sel.unit) });
          scene.showHelp();
          scene.ui.nudgeHelp();
          scene.audio.cue('invalid');
          break;
        }
        scene.applySelection({ unit: scene.sel.unit, ability: null, armed: null }, false);
        scene.audio.cue('select');
        break;
      }
      case 'confirm': {
        // The Confirm button is the second tap: the same armed action, checked legal again.
        if (scene.gameInputLocked() || !scene.sel.armed || scene.wouldDoNothing(scene.sel.armed))
          break;
        const a = scene.sel.armed;
        scene.armedAt = null;
        scene.audio.cue('confirm');
        scene.sel = selectionAfter(a);
        scene.dispatch(a);
        break;
      }
      case 'resume':
        scene.paused = false;
        break;
      case 'speed':
        scene.drownedSpeed = e.speed;
        break;
      case 'quit':
        scene.exit({ kind: 'title' });
        break;
      case 'continue':
        // The battle the tutorial teaches never ends the run (D-030a): its loss only retries.
        if (scene.retry === 'tutorial' && scene.retryState) {
          addRetrySeconds(openRetryStore(), scene.state(), scene.liveSeconds);
          scene.exit({ kind: 'restart', state: scene.retryState });
          break;
        }
        scene.pendingEnd?.();
        scene.pendingEnd = null;
        scene.exit(scene.onward ?? { kind: 'title' });
        break;
      case 'retry':
        if (scene.retryState) {
          addRetrySeconds(openRetryStore(), scene.state(), scene.liveSeconds);
          // battles13: "Try again on Easy" is the same start with every wave halved.
          const b = scene.retryState.battle;
          const start =
            e.easy && b ? { ...scene.retryState, battle: easyStart(b) } : scene.retryState;
          scene.exit({ kind: 'restart', state: start });
        }
        break;
      case 'helpTap':
        // D-023: a tap on the help line sends an `onTap` note away and brings the next cue.
        if (scene.tutorial) {
          scene.showCue(scene.tutorial.tap());
          scene.showHelp();
        }
        break;
    }
  }

  /** Escape, back and the phone going to the background open the HUD's pause panel. */
  function openPause() {
    if (scene.ended || scene.paused) return;
    scene.ui.openPause();
  }
}

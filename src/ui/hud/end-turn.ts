/**
 * End turn: the button and its forecast line, the two-tap confirm (`onEnd`, `commitEnd`,
 * `disarm`, `raiseEndHover`), one-tap cases (deploy, calm turn, a safe mouse hover), the SKIP and
 * double-tap guards, presses held through the player's own playback, and `renderEnd`.
 */

import { h } from '@thunderclap-engine/engine/ui';
import { sting } from '../../audio/stings';
import { t } from '../../content/copy';
import { endSubtitle } from '../readout';
import { END_ARIA, isWright, keepNumbers, WRIGHT_NAME } from '../words';
import type { HudCore } from './core';
import { attr, disable, flag, show, text } from './dom';

export function mountEndTurn(hud: HudCore): void {
  hud.raiseEndHover = raiseEndHover;
  hud.disarm = disarm;
  hud.renderEnd = renderEnd;

  // ---- End turn ----
  /** How long SKIP ignores presses after End turn is committed or playback starts. */
  const SKIP_GUARD_MS = 600;
  hud.now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  hud.busySince = Number.NEGATIVE_INFINITY;
  let committedAt = Number.NEGATIVE_INFINITY;
  let endDownAt = Number.NEGATIVE_INFINITY;
  /** End turn was just committed: the playback that follows is the Drowned's turn. */
  hud.endPending = false;
  /** The playback now running is the enemy's turn (it has a step in it), not a wright's move. */
  hud.enemyPlay = false;
  /**
   * camera17 (panel16 itb #6: "taps get eaten"): a press on a hero's portrait or End turn made
   * while the player's own action (a move, a cast) still plays. The buttons used to be dead for
   * that half second, so the first tap after a move did nothing. It now runs once the playback
   * settles (after the battle has read the new state), like the tap had come a moment later.
   */
  hud.pressAfter = null;
  /** The playback running is one the battle named as the player's own (`setBusy(on, own)`). */
  hud.ownBusy = false;
  /**
   * An End press that begins this soon after a press on Confirm is the second half of a double
   * tap on Confirm (End takes its slot once it hides), not a request to end the turn
   * (harden-polish5): dropped. Any other End press during the player's own playback is held.
   */
  const PRESS_GUARD_MS = 250;
  let confirmDownAt = Number.NEGATIVE_INFINITY;
  /** pace7: the Drowned turn's strip is up (the banner, held until "Your turn" or the settle). */
  hud.strip = false;
  /** What the dispatch being played will show (from `heard`): the strip skips empty steps. */
  hud.turnHas = { weather: true, surface: true };
  hud.toll = null;
  hud.playTurn = null;
  hud.playHits = 0;
  const endWord = h('span', { class: 'sw-end__word' }, t('hud.end.word'));
  const endSub = h('span', { class: 'sw-end__sub' });
  // Read aloud, the word and the line under it are two phrases ("End turn, 1 house hit"), never
  // one run-on ("End turn1 house hit", uxa11y #13). The comma is for the ear only.
  const endSep = h('span', { class: 'sw-sr' }, ', ');
  hud.endBtn = h(
    'button',
    { class: 'sw-hb sw-hb--primary sw-end__btn', type: 'button', 'aria-describedby': 'sw-end-fc' },
    endWord,
    endSep,
    endSub,
  );
  hud.endFc = h('div', { class: 'sw-end__fc', id: 'sw-end-fc' });
  hud.end = h('div', { class: 'sw-hud sw-end' }, hud.endFc, hud.endBtn, hud.confirmBtn);
  hud.endBtn.addEventListener('pointerdown', hud.pointer);
  hud.endBtn.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse' && hud.playing()) raiseEndHover(true);
  });
  hud.endBtn.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && !hud.armed) raiseEndHover(false);
  });
  // A SKIP press counts only from a tap that began on SKIP, well after the turn was committed
  // (harden-polish5 P1: a double tap on Confirm landed on SKIP and cut the Drowned's turn from 4 s
  // to 1 s, hearts lost unseen). A keyboard press (no pointer) needs only the wait.
  hud.endBtn.addEventListener('pointerdown', () => {
    endDownAt = hud.now();
  });
  hud.confirmBtn.addEventListener('pointerdown', () => {
    confirmDownAt = hud.now();
  });
  hud.endBtn.addEventListener('click', (e) => onEnd(e.detail === 0));

  // ---- End turn: two taps ----
  function raiseEndHover(on: boolean): void {
    if (hud.endHover === on) return;
    hud.endHover = on;
    if (!on && hud.hoverForecast) {
      hud.forecast = null;
      hud.hoverForecast = false;
    }
    hud.emit({ kind: 'hoverEndTurn', on });
    hud.render();
  }

  function disarm(): void {
    if (!hud.armed) return;
    hud.armed = false;
    raiseEndHover(false);
    hud.render();
  }

  function commitEnd(): void {
    committedAt = hud.now();
    hud.endPending = true;
    hud.emit({ kind: 'endTurn' });
  }

  function onEnd(keyboard = false): void {
    if (hud.busy && hud.ownBusy) {
      if (keyboard || endDownAt - confirmDownAt >= PRESS_GUARD_MS) {
        hud.pressAfter = () => onEnd(keyboard);
      }
      return;
    }
    if (hud.busy) {
      const t = hud.now();
      const fresh = keyboard || endDownAt >= hud.busySince;
      if (fresh && t - Math.max(hud.busySince, committedAt) >= SKIP_GUARD_MS)
        hud.emit({ kind: 'skip' });
      return;
    }
    if (!hud.canEnd()) return;
    if (hud.deploying()) {
      commitEnd();
      return;
    }
    if (hud.armed) {
      hud.armed = false;
      raiseEndHover(false);
      commitEnd();
      hud.render();
      return;
    }
    // hint9 (critic8 P0): ending now loses a hero. Never one tap: the first arms End turn, which
    // shows the forecast (the hero's red FALLS!/DOWN! chip, "Wren will fall!"), the second ends.
    if (!hud.forecast?.alert && oneTapEnd()) {
      raiseEndHover(false);
      commitEnd();
      return;
    }
    hud.armed = true;
    raiseEndHover(true);
    // audiopass: the first tap asks out loud; a hero about to fall warns instead.
    sting(hud.forecast?.alert ? 'ui.warn' : 'ui.ask');
    hud.render();
  }

  /**
   * End turn may end at once, with no Confirm (only asked when no hero would be lost).
   *
   * truth18 (panel 17: Ready on the boss's calm turn ended at once with three heroes free, while
   * End turn asked elsewhere): one rule everywhere. While a hero can still act and a Drowned
   * stands, the first tap asks ("Osric can still act"); the Hint pointing at End turn, a mouse
   * hover's forecast and the calm turn no longer skip it.
   */
  function oneTapEnd(): boolean {
    // No Drowned on the board and no shown mark: nothing a wright does now can be wasted, so End
    // turn needs no "can still act" confirm (squad8).
    if (hud.noDrowned()) return true;
    // Every wright is done (rime1): there is nothing left to waste, and the forecast already
    // sits on or under the button, so a Confirm would only be an extra tap every turn.
    if (hud.idleWrights() === 0) return true;
    // calm16: the calm opening turn with only marks on the board: no one can be hit yet. A boss
    // or a practice target standing on it can be (truth18), so that turn asks like any other.
    if (hud.calmTurn() && !hud.battle()?.units.some((u) => u.side === 'drowned' && u.hp > 0))
      return true;
    // guard35 (panel23j-a #1: "Wren and Osric: nothing useful left." then "END TURN? 2 can act"):
    // the confirm asks only about a hero the Hint would point at. When the Hint says nobody has
    // anything useful left, End turn takes the player at their word.
    if (usefulNow() === null) return true;
    return false;
  }

  /** guard35: the Hint's verdict (`setUseful`): a hero's id, null for nobody, undefined: none. */
  function usefulNow(): string | null | undefined {
    if (!hud.useful || !hud.playing()) return undefined;
    const id = hud.useful();
    if (id === undefined || id === null) return id;
    // Only a hero who can still act: else no verdict, and the count reads as before.
    return hud.battle()?.units.some((u) => u.id === id && u.side === 'wright') ? id : undefined;
  }

  /** guard35: "Osric can act" (portrait) / "Osric can still act": the hero the Hint names. */
  function usefulWho(id: string): string {
    const u = hud.battle()?.units.find((x) => x.id === id);
    const d = u?.def ?? id;
    const who = isWright(d) ? WRIGHT_NAME[d] : d;
    return t(hud.portrait() ? 'hud.idle.shortOne' : 'hud.idle.one', { who });
  }

  function renderEnd(): void {
    // While an action preview is armed, the readout line carries the forecast after it, said
    // once; the line under End turn would be the one from before it (qa 15), so it steps aside.
    const fcNow = hud.action ? null : hud.forecast;
    const showFc = fcNow !== null;
    const ended = hud.over(hud.battle());
    flag(hud.endBtn, 'over', ended && !hud.busy);
    // hint9: the e2e hook for "End turn warns that a hero will be lost".
    flag(hud.endBtn, 'doom', !ended && !hud.busy && !!hud.forecast?.alert);
    if (ended && !hud.busy) {
      // Won or lost: End turn is off and plain, never the loud bone button (critic10).
      text(endWord, t('hud.end.word'));
      text(endSub, '');
      attr(hud.endBtn, 'aria-label', null);
      attr(hud.endBtn, 'class', 'sw-hb sw-end__btn');
      flag(hud.endBtn, 'idle', false);
      disable(hud.endBtn, true);
    } else if (hud.busy) {
      // Skip says what it skips (uxa11y #12): the enemy's turn, or the playback of your own move.
      const enemy =
        hud.enemyPlay || (hud.battle()?.phase !== undefined && hud.battle()?.phase !== 'player');
      // hud13: Skip is a quiet ghost button, never the gold one: the slot does not turn into
      // a second loud call to action while the board plays.
      text(endWord, t('hud.end.skip'));
      text(endSub, enemy ? t('hud.end.enemy') : '');
      attr(hud.endBtn, 'aria-label', enemy ? t('hud.end.skipEnemy') : END_ARIA.skip);
      attr(hud.endBtn, 'class', 'sw-hb sw-hb--ghost sw-end__btn');
      flag(hud.endBtn, 'idle', false);
      disable(hud.endBtn, false);
    } else if (hud.armed) {
      // One confirm, and it says what ending now would waste: wrights that can still act first
      // (the forecast line above the button already carries the houses).
      // hud13: it stays End turn (gold, same place), asked as a question: "End turn?" with who
      // would be wasted under it. Only a hero the turn would take turns it red (hint9).
      const idle = hud.idleWrights();
      const named = idle > 0 ? usefulNow() : undefined;
      text(endWord, t('hud.end.ask'));
      attr(hud.endBtn, 'aria-label', END_ARIA.confirm);
      text(
        endSub,
        hud.forecast?.alert
          ? hud.forecast.alert
          : idle > 0 && named
            ? usefulWho(named)
            : idle > 0 && named === undefined
              ? hud.portrait()
                ? hud.idleShort()
                : hud.idleWho()
              : hud.forecast
                ? endSubtitle(hud.forecast)
                : t('hud.end.tapAgain'),
      );
      flag(hud.endBtn, 'idle', idle > 0 && named !== null);
      attr(
        hud.endBtn,
        'class',
        `sw-hb sw-end__btn ${hud.forecast?.alert ? 'sw-hb--warn' : 'sw-hb--primary'}`,
      );
      disable(hud.endBtn, false);
    } else {
      const calm = hud.calmTurn();
      text(
        endWord,
        hud.deploying() ? t('hud.end.begin') : calm ? t('hud.end.ready') : t('hud.end.word'),
      );
      attr(hud.endBtn, 'aria-label', calm ? t('hud.end.readyAria') : null);
      // Portrait (and a short landscape, 844×390: critic5 #4) has no line under End turn: when
      // the readout line is busy with something else, the forecast rides in the button itself.
      text(
        endSub,
        hud.fcInLine() &&
          fcNow &&
          hud.playing() &&
          (!calm || !!fcNow.alert) &&
          hud.readMode() !== 'forecast'
          ? endSubtitle(fcNow)
          : '',
      );
      // End turn is the loud button only once every wright has acted (or in deploy, as Begin):
      // until then the wrights' cards are where the eye should go.
      // calm16: on the calm turn Ready is the call to action from the start.
      // tidy36: "acted" means what the Hint and the confirm mean (`usefulHero`): a hero who can
      // still act but has nothing useful left does not keep End turn quiet. When the Hint says
      // nobody has anything useful left, End turn is the loud, ready button. No verdict (Tempest,
      // no reader): the count, as before. Read only while someone can still act (cached per state).
      const idle = calm ? 0 : hud.idleWrights();
      const quiet = idle > 0 && usefulNow() !== null;
      // hint9 (critic8 P0): a hero the turn would take turns End turn threat red, so the warning
      // is never only words in a corner.
      const doom = !!fcNow?.alert && hud.playing();
      attr(
        hud.endBtn,
        'class',
        doom
          ? 'sw-hb sw-hb--warn sw-end__btn'
          : quiet
            ? 'sw-hb sw-end__btn'
            : 'sw-hb sw-hb--primary sw-end__btn',
      );

      flag(hud.endBtn, 'idle', quiet);
      disable(hud.endBtn, !hud.canEnd());
    }
    show(endSep, (endSub.textContent ?? '') !== '');
    flag(hud.endBtn, 'armed', hud.armed && !hud.busy && !ended);
    // hud13: one gold button. While a target waits, Confirm takes End turn's place.
    show(hud.endBtn, hud.confirmBtn.hidden === true);
    text(hud.endFc, fcNow ? keepNumbers(fcNow.text) : '');
    flag(hud.endFc, 'warn', !!fcNow?.warn);
    show(hud.endFc, showFc && !ended && !(hud.landscape() && hud.fcInLine()));
  }
}

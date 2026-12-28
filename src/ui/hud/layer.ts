/**
 * The `HudLayer` API the battle scene calls: sync, play (the event timeline: banners, glass marks,
 * hero downs, results), update, dispose, the selection, preview, forecast, busy, help and command
 * setters, highlight, retry offer, heard, insets and speed.
 */

import { t } from '../../content/copy';
import type { WrightId } from '../../rules/types';
import { idleLine } from '../idle';
import { boardRoom } from '../layout';
import { readPreview } from '../readout';
import { diveWords, isBossDef, riseWords, stepBanner } from '../words';
import { turnNumber } from './copy';
import type { HudCore } from './core';
import { text } from './dom';
import { FALL_BANNER_AT, HOUSE_S, STEP_S, TOLL_S } from './timing';
import { enemyToll, tollWords } from './toll';
import type { HudLayer } from './types';

export function mountLayer(hud: HudCore): HudLayer {
  const layer: HudLayer = {
    sync(state) {
      hud.game = state;
      hud.playTurn = null;
      hud.playHits = 0;
      hud.wake();
      hud.glassShown = -1;
      const b = state.battle;
      if (b && hud.armed && b.phase !== 'player') hud.armed = false;
      hud.render();
    },
    play(events, state) {
      if (hud.busy && !hud.enemyPlay && events.some((e) => e.type === 'step')) {
        hud.enemyPlay = true;
        hud.ownBusy = false;
        hud.renderEnd();
      }
      let secs = 0;
      const b = state.battle;
      let result: { outcome: 'won' | 'lost'; reason: string } | null = null;
      let mended = 0;
      let woke: string | null = null;
      let turned: { title: string; note: string } | null = null;
      for (const e of events) {
        switch (e.type) {
          case 'step': {
            const own = hud.stripStep(e);
            if (own === null) hud.showBanner(e, b);
            text(hud.turnCount, turnNumber(e.turn, b?.turnLimit ?? 0));
            if (hud.busy) hud.playTurn = e.turn;
            if (own !== null) secs = Math.max(secs, own);
            else if (stepBanner(e.step)) secs = Math.max(secs, STEP_S);
            break;
          }
          case 'houseHit': {
            hud.glassShown = e.glassAfter;
            const m = hud.marks[e.glassAfter];
            if (m) {
              m.removeAttribute('data-lost');
              void m.offsetWidth;
              m.setAttribute('data-lost', '');
            }
            if (b) hud.renderGlass(b);
            // fix24a (N1): the "No house hit" star goes out with the hit, not after the toll.
            if (hud.busy) {
              hud.playHits++;
              hud.render();
            }
            secs = Math.max(secs, HOUSE_S);
            break;
          }
          case 'glassRestored': {
            mended += e.glassAfter - e.glassBefore;
            // Held for the reward screen's reveal (see renderGlass).
            if (result?.outcome === 'won' && hud.onToRunScreen(state)) break;
            hud.glassShown = e.glassAfter;
            const m = hud.marks[e.glassAfter - 1];
            if (m) {
              m.removeAttribute('data-gain');
              void m.offsetWidth;
              m.setAttribute('data-gain', '');
            }
            if (b) hud.renderGlass(b);
            secs = Math.max(secs, HOUSE_S);
            break;
          }
          case 'wrightDown': {
            // ally8: the card shakes, then greys, as the hero goes (styles: sw-downing); the
            // board's "HESPER DOWN" and hit-stop are in playback. Restarted for a second loss.
            const c = hud.cards.get(e.unit as WrightId);
            if (c) {
              // In step with the board: after a fall's tumble, else after the blow lands.
              const fell = events.some((f) => f.type === 'fall' && f.unit === e.unit);
              c.el.style.setProperty('--sw-down-at', fell ? '0.85s' : '0.45s');
              c.el.removeAttribute('data-downing');
              void c.el.offsetWidth;
              c.el.setAttribute('data-downing', '');
            }
            break;
          }
          case 'battleWon':
          case 'battleLost':
            result = { outcome: e.type === 'battleWon' ? 'won' : 'lost', reason: e.reason };
            break;
          case 'bossPhase':
            woke = e.def;
            break;
          case 'bossDive':
            turned = diveWords(e.def);
            break;
          case 'bossRise':
            turned = riseWords(e.def);
            break;
          case 'rewind':
            // D-032: a rewind with `undone` is one Undo step: no toast, the board just resyncs.
            if (!e.undone) hud.ui.toasts.show(t('hud.restarted'), { duration: 1800 });
            break;
          default:
            break;
        }
      }
      // The Engine wakes (qa 4): its banner goes up last, so no step banner in the same batch
      // covers the turning point.
      if (woke && !result) secs = Math.max(secs, hud.showPhaseBanner(woke));
      // bosses14: the dive and the rise take the same calm banner, last in the batch.
      // On the player's own action it waits for the hit to land (the cast's wind-up first), so the
      // words don't spoil the blow.
      else if (turned && !result) {
        const wait = hud.enemyPlay ? 0 : hud.landsAt(events);
        if (wait > 0) hud.turnedIn = { words: turned, left: wait };
        else secs = Math.max(secs, hud.showPhaseBanner('', turned));
      }
      // bossfeel15: the boss set-piece goes up as the boss starts to go down (just after the
      // blow lands), not after its collapse: the battleWon beat that follows only confirms it.
      const won = b?.result?.outcome === 'won' ? b.result.reason : null;
      if (
        !result &&
        b &&
        (won === 'bossDefeated' || won === 'engineBroken') &&
        hud.onToRunScreen(state) &&
        events.some((e) => e.type === 'death' && isBossDef(e.def))
      ) {
        hud.fallIn = { reason: won, b, left: FALL_BANNER_AT };
      }
      // After the loop: the run's mending (glassRestored) follows the battle's end event.
      if (result && b) {
        hud.fallIn = null;
        // fix26a (#4): a goal the win itself meets (Win by T3) stamps as the win lands.
        if (result.outcome === 'won') hud.renderBonus(b);
        // One win screen (osric9, critic P3): a run's won battle goes straight on to the run's
        // reward screen, which shows the glass, the mend and the spoils. The HUD only says why it
        // was won, in the banner, while the battle scene holds a beat before it moves on.
        if (result.outcome === 'won' && hud.onToRunScreen(state))
          hud.showWinBanner(result.reason, b);
        else if (result.outcome === 'won') {
          // fix29a (panel23e #3): the daily's and a replay's win get the same beat as the
          // campaign's: the banner now, the panel when the scene's win hold ends.
          hud.showWinBanner(result.reason, b);
          const hits = hud.turnHits;
          const r = result;
          hud.heldResult = () => hud.openResult(r.outcome, r.reason, b, state, mended, hits);
        } else hud.openResult(result.outcome, result.reason, b, state, mended, hud.turnHits);
      }
      return secs;
    },
    lead(events) {
      // flow23: "Your turn" waits for the enemy turn's toll, once its last hit has played.
      const toll = hud.toll;
      if (!toll || !events.some((e) => e.type === 'step' && e.step === 'player')) return 0;
      hud.toll = null;
      hud.showToll(tollWords(toll));
      return TOLL_S * hud.speed;
    },
    update(dt) {
      // boardspace: the camera's room for the hero panel lands a frame after a layout change.
      if (boardRoom.below !== hud.heroRoom) hud.placeHero();
      if (hud.fallIn) {
        hud.fallIn.left -= dt;
        if (hud.fallIn.left <= 0) {
          const f = hud.fallIn;
          hud.fallIn = null;
          hud.showWinBanner(f.reason, f.b);
        }
      }
      if (hud.turnedIn) {
        hud.turnedIn.left -= dt;
        if (hud.turnedIn.left <= 0) {
          const w = hud.turnedIn.words;
          hud.turnedIn = null;
          hud.showPhaseBanner('', w);
        }
      }
      if (hud.bannerLeft > 0) {
        hud.bannerLeft -= dt;
        if (hud.bannerLeft <= 0) hud.hideBanner();
      }
      if (!hud.idle.spent && hud.idle.tick(dt, hud.idleWaiting())) {
        const b = hud.game?.battle;
        if (b) {
          hud.idleNudge = idleLine(b, hud.mouseSeen);
          hud.render();
        }
      }
    },
    openHeldResult() {
      const open = hud.heldResult;
      hud.heldResult = null;
      if (!open) return false;
      hud.hideBanner();
      open();
      return true;
    },
    dispose() {
      if (hud.disposed) return;
      hud.disposed = true;
      hud.doc.removeEventListener('pointerdown', hud.onAnyInput, true);
      hud.doc.removeEventListener('keydown', hud.onAnyInput, true);
      hud.closePanel();
      hud.offLayout();
      hud.layout.batch(() => {
        for (const hd of hud.handles) hd.remove();
      });
      hud.layout.setForms(null);
      hud.settings.dispose();
      hud.banner.remove();
      hud.bonusCard?.dispose();
      if (hud.tipTimer !== null) clearTimeout(hud.tipTimer);
      hud.insp.remove();
      // fix23a (panel23 bug 3): the hero panel lives in the shared layout host too; left behind,
      // a replay's new HUD stacked a second "Pick a hero" with the old battle's ghost chips.
      hud.heroPanel.el.remove();
      hud.hlEl?.removeAttribute('data-hl');
      hud.intentSubs.clear();
      hud.extraSubs.clear();
    },
    onIntent(fn) {
      hud.intentSubs.add(fn);
      return () => hud.intentSubs.delete(fn);
    },
    onExtra(fn) {
      hud.extraSubs.add(fn);
      return () => hud.extraSubs.delete(fn);
    },
    setSelection(s) {
      if (s.unit !== hud.sel.unit || s.ability !== hud.sel.ability) {
        hud.ctlNote = null;
        hud.wake();
      }
      hud.sel = { unit: s.unit, ability: s.ability };
      // The player has started their move: "Your move" has done its job.
      if (s.unit && hud.bannerLeft > 0 && hud.banner.getAttribute('data-step') === 'player')
        hud.hideBanner();
      if (s.ability === null && hud.action) {
        hud.action = null;
        hud.actionPreview = null;
      }
      hud.render();
    },
    showPreview(p) {
      // truth15 (ITB critic P0: "If you end turn now: houses safe" over a Rime that left a house
      // hit): only a forecast (its events step through the turn) reads as one. An action preview
      // that arrives while End turn is armed (the Hint arming a target, a tap on the board) is
      // the player's next move: End turn lets go and the line reads the action against the
      // forecast, never the action's own events as if they were the Drowned's turn.
      const isForecast = !!p && p.events.some((e) => e.type === 'step');
      if (hud.endHover && (isForecast || !p)) {
        hud.forecast = p ? readPreview(p, true, { what: '', bonusFrom: hud.battle() }) : null;
        hud.hoverForecast = true;
      } else {
        if (p && hud.endHover) {
          hud.armed = false;
          hud.raiseEndHover(false);
        }
        hud.action = p ? hud.readAction(p) : null;
        hud.actionPreview = p;
        if (p) hud.ctlNote = null;
      }
      hud.render();
    },
    setForecast(p) {
      hud.forecastNow = p;
      // fix25a: the turn's end tags a bonus it would lose (a hero hurt, the quick goal's turn).
      hud.forecast = p ? readPreview(p, true, { what: '', bonusFrom: hud.battle() }) : null;
      hud.hoverForecast = false;
      hud.render();
    },
    setBusy(on, own = false) {
      if (on) hud.wake();
      if (on && !hud.busy) {
        hud.busySince = hud.now();
        hud.enemyPlay = hud.endPending;
        // camera17: only a playback the battle names as the player's own holds a press; any other
        // (End turn's, an unnamed one) keeps the old dead-button/Skip path, so a held press can
        // never land on the next turn.
        hud.ownBusy = own && !hud.endPending;
        hud.endPending = false;
        hud.pressAfter = null;
      }
      // A press held for this playback, if it was the player's own (the Drowned's clears it).
      const press = !on && hud.busy && hud.ownBusy ? hud.pressAfter : null;
      if (!on) {
        hud.pressAfter = null;
        hud.ownBusy = false;
        hud.enemyPlay = false;
        hud.toll = null;
        hud.playTurn = null;
        hud.playHits = 0;
        // The strip goes with the turn it named (a skip lands here without a "Your turn" step).
        if (hud.strip) hud.hideBanner();
      }
      hud.busy = on;
      if (on) {
        hud.ctlNote = null;
        hud.armed = false;
        hud.endHover = false;
        hud.action = null;
      }
      hud.render();
      // After the battle's own settle (it runs on from this call): the press sees the new state.
      if (press) queueMicrotask(() => !hud.busy && press());
    },
    inspect: hud.inspect,
    setHelp(t, more = false) {
      if (t !== hud.help) hud.ctlNote = null;
      if (t !== null && t !== hud.help) hud.wake();
      hud.help = t;
      hud.helpMore = more && t !== null;
      // A line that arrives under "Your move" takes its place at once (critic C6).
      if (t && hud.bannerLeft > 0 && hud.banner.getAttribute('data-step') === 'player')
        hud.hideBanner();
      else hud.render();
    },
    setBonusOff(off) {
      if (hud.bonusOff === off) return;
      hud.bonusOff = off;
      hud.render();
    },
    setCommand(c) {
      hud.command = c;
      hud.render();
    },
    setActive(ids) {
      if (ids === hud.active || (ids && hud.active && ids.join() === hud.active.join())) return;
      hud.active = ids;
      hud.render();
    },
    setUseful(read) {
      hud.useful = read;
    },
    nudgeHelp: hud.nudge,
    setBonusOutlook(o) {
      if (hud.bonusOutlook === o) return;
      hud.bonusOutlook = o;
      hud.render();
    },
    sayNote(t) {
      hud.ctlNote = t;
      hud.render();
    },
    highlight(part) {
      const changed = part !== hud.hlPart;
      hud.hlPart = part;
      // Move's pressed look follows the cue (hud13), so the commands render again.
      if (changed) hud.render();
      hud.renderHighlight();
    },
    offerRetry(offer) {
      hud.retryOffer = offer;
      hud.turnHits = 0;
      hud.hitsTurn = -1;
    },
    heard(events) {
      hud.turnHas = {
        weather: events.some((e) => e.type === 'weather' && e.card.kind !== 'calm'),
        surface: events.some((e) => e.type === 'surface'),
      };
      // flow23: only an enemy turn (it has steps) gets a toll; a hero's own blow does not.
      hud.toll = events.some((e) => e.type === 'step') ? enemyToll(events, hud.game, null) : null;
      for (const e of events) {
        if (e.type === 'step' && e.turn !== hud.hitsTurn) {
          hud.hitsTurn = e.turn;
          hud.turnHits = 0;
        } else if (e.type === 'houseHit') hud.turnHits++;
      }
    },
    safeInsets: hud.safeInsets,
    get speed() {
      return hud.speed;
    },
    openPause: hud.openPause,
    setSpeed(s) {
      hud.saveSpeed(s);
    },
  };
  return layer;
}

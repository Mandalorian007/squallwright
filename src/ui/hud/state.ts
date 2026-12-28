/**
 * The HUD's own state (everything else is read from the last GameState): selection, busy, the
 * action and forecast readouts, End turn's arming, help line, idle nudge, speed, the glass as
 * shown, the loss panel's retry offer and the boss banners waiting for their blow.
 */

import { createIdleNudge } from '../idle';
import type { HudCore } from './core';

export function mountState(hud: HudCore): void {
  // ---- State the HUD keeps (everything else is read from the last GameState) ----
  hud.game = null;
  /** The tutorial cue's highlighted part (D-023); null when none. */
  hud.hlPart = null;
  hud.sel = { unit: null, ability: null };
  hud.busy = false;
  hud.action = null;
  /** The action preview itself: the armed ability's panel names who it touches (input3). */
  hud.actionPreview = null;
  hud.forecast = null;
  /** Why a switched-off Undo or Rewind did nothing, on the help line until the next thing. */
  hud.ctlNote = null;
  /** The end-turn forecast as handed to setForecast (what action readouts are read against). */
  hud.forecastNow = null;
  /** The forecast came from our own hoverEndTurn (true) rather than setForecast. */
  hud.hoverForecast = false;
  /** We raised hoverEndTurn{on:true} and have not lowered it. */
  hud.endHover = false;
  hud.armed = false;
  hud.lastPointer = '';
  hud.help = null;
  hud.bonusOff = false;
  hud.bonusWas = null;
  hud.bonusOutlook = null;
  hud.bonusSaid = null;
  hud.bonusCard = null;
  /**
   * The idle nudge (screens2, ui/idle.ts): one plain line, once a battle, when it is the
   * player's move and nothing has happened for a while. It borrows the help line and the
   * tutorial's charge outline, and any tap, key or move sends it away.
   */
  hud.idle = createIdleNudge();
  hud.idleNudge = null;
  hud.mouseSeen = false;
  hud.command = null;
  /** `setActive`'s list: who can still act. null: read it from the state. */
  hud.active = null;
  hud.useful = null;
  hud.speed = hud.settings.get().speed;
  hud.saveSpeed = (s: 1 | 2) => {
    hud.speed = s;
    if (hud.settings.get().speed !== s) hud.settings.set({ speed: s });
  };
  /** Glass as the HUD shows it: moves with houseHit during play, snaps to the state on sync. */
  hud.glassShown = -1;
  /** D-030a: what this battle's loss panel offers (`offerRetry`). */
  hud.retryOffer = null;
  /** D-030b: houses hit in the turn last dispatched (`heard`), for the loss panel's cause line. */
  hud.turnHits = 0;
  hud.hitsTurn = -1;
  hud.cardKey = '';
  hud.bannerLeft = 0;
  /** bosses14: a dive or rise banner waiting for its blow to land (s left), or null. */
  hud.turnedIn = null;
  /** bossfeel15: the boss set-piece banner, waiting for the killing blow to land (s). */
  hud.fallIn = null;
  hud.heldResult = null;
  hud.disposed = false;

  hud.pointer = (e: PointerEvent) => {
    hud.lastPointer = e.pointerType;
  };
}

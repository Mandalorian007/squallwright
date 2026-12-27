/**
 * The idle nudge's clock: what counts as waiting, `wake()` on any input, and the document-level
 * pointer and key listeners (which also pick "Click" or "Tap").
 */

import { clickWord } from './copy';
import type { HudCore } from './core';

export function mountWake(hud: HudCore): void {
  hud.idleWaiting = idleWaiting;
  hud.wake = wake;

  // ---- Idle nudge ----
  /** The player's move, a quiet board, nothing chosen and the tutorial not pointing. */
  function idleWaiting(): boolean {
    return (
      hud.game?.battle?.phase === 'player' &&
      !hud.busy &&
      hud.bannerLeft <= 0 &&
      hud.panel === null &&
      // A prompt line may be up (input2's "Tap a wright…"); a tutorial note or highlight may not.
      (hud.help === null || !hud.helpMore) &&
      hud.hlPart === null &&
      hud.action === null &&
      hud.sel.unit === null &&
      !hud.armed &&
      !hud.endHover
    );
  }
  /** Something happened: the wait starts again, and a nudge that is up goes away. */
  function wake(): void {
    hud.idle.poke();
    if (!hud.idleNudge) return;
    hud.idleNudge = null;
    hud.render();
  }
  hud.doc = hud.floatHost.ownerDocument;
  hud.onAnyInput = (e: Event): void => {
    if (e.type === 'pointerdown') {
      // The most recent press anywhere says which word the copy uses (launch1).
      hud.lastPointer = (e as PointerEvent).pointerType;
      hud.mouseSeen = clickWord(hud.lastPointer) === 'Click';
      // The tile tip goes at the next press anywhere (a tap on another tile opens its own).
      if (hud.tip) hud.dropTip();
    }
    wake();
  };
  hud.doc.addEventListener('pointerdown', hud.onAnyInput, true);
  hud.doc.addEventListener('keydown', hud.onAnyInput, true);
}

/**
 * Placement of what floats over the board: the banner, the inspect card and the hero panel
 * (`placeFloats`, `placeInspect`, `placeHero`), the HUD's `safeInsets`, and the tile tip.
 */

import type { FormFactor } from '@thunderclap-engine/engine/ui';
import type { ScreenInsets } from '../../game/view';
import { boardRoom } from '../layout';
import type { HudCore } from './core';
import { attr, flag, INSPECT_MIN, show } from './dom';

export function mountFloats(hud: HudCore): void {
  hud.placeFloats = placeFloats;
  hud.placeHero = placeHero;
  hud.safeInsets = safeInsets;
  hud.placeInspect = placeInspect;
  hud.dropTip = dropTip;

  // ---- Floating placement ----
  /**
   * The turn banner. With rails it fills the top band, one line high, so it covers no tile: the
   * band's readout is empty while events play (the help line steps aside for the banner, and
   * previews and the armed forecast end when play starts). In portrait it floats two lines high
   * at the top of the board's space, which has room to spare there.
   */
  function placeFloats(): void {
    const r = hud.layout.freeRect;
    const ff: FormFactor = hud.layout.formFactor;
    // Phone landscape has no band: the banner takes the readout's place, top left over the sea.
    // integrate12: phone portrait lays it over the help line under the board (the caption lane),
    // one line high like the rails' band, so the board no longer keeps a banner's height of sky
    // over its far corner and can grow up into it.
    const top =
      ff === 'phone-portrait'
        ? (hud.layout.state.regions.captionLane ?? null)
        : ff === 'phone-landscape'
          ? hud.rects().readout
          : hud.layout.state.regions.top;
    const bs = hud.banner.style;
    // bossfeel15: the boss set-piece is a card at the top of the board's space, never the band
    // (three lines: the fall, the story beat and a hero's line).
    if (top && top.height > 0 && !hud.banner.hasAttribute('data-boss')) {
      flag(hud.banner, 'band', true);
      bs.transform = `translate(${Math.round(top.x + top.width / 2)}px, ${Math.round(top.y)}px) translateX(-50%)`;
      bs.height = `${Math.round(top.height)}px`;
      bs.setProperty('--sw-band-h', bs.height);
      bs.maxWidth = `${Math.max(120, Math.round(top.width))}px`;
      // hud13 (audit #5): upright, the banner covers the whole help line, never half of it
      // with the words under it showing at the sides.
      bs.width = ff === 'phone-portrait' ? `${Math.round(top.width)}px` : '';
    } else {
      bs.width = '';
      const m = 6;
      flag(hud.banner, 'band', false);
      bs.transform = `translate(${Math.round(r.x + r.width / 2)}px, ${Math.round(r.y + m)}px) translateX(-50%)`;
      bs.height = '';
      bs.removeProperty('--sw-band-h');
      bs.maxWidth = `${Math.max(120, r.width - 2 * m)}px`;
    }
    placeInspect();
    placeHero();
  }

  /** boardspace: the hero panel at the board space's foot, in the room the camera kept. */
  function placeHero(): void {
    hud.heroRoom = boardRoom.below;
    hud.heroPanel.place(hud.layout.freeRect, hud.portrait() ? hud.heroRoom : 0);
  }

  function safeInsets(): ScreenInsets {
    if (hud.landscape()) {
      const st = hud.layout.state;
      const k = hud.rects();
      return {
        top: Math.round(k.readout.y + k.readout.height),
        right: Math.round(st.width - k.right.x),
        bottom: Math.round(st.safeArea.bottom),
        left: Math.round(k.left.x + k.left.width),
      };
    }
    const r = hud.layout.freeRect;
    const w = hud.floatHost.clientWidth || window.innerWidth;
    const ht = hud.floatHost.clientHeight || window.innerHeight;
    return {
      top: Math.max(0, Math.round(r.y)),
      right: Math.max(0, Math.round(w - (r.x + r.width))),
      bottom: Math.max(0, Math.round(ht - (r.y + r.height))),
      left: Math.max(0, Math.round(r.x)),
    };
  }

  /**
   * The inspect card never sits on the board. With rails (landscape, desktop) it lives in a side
   * column and never covers the Almanac, the glass or a command (hud5): Move, the abilities,
   * Confirm, Cancel, Undo and Rewind. Under the storm-glass while the left column has the room
   * above the picked wright's commands; else in the right column, over the wrights' cards (they
   * are not commands: a tap passes through the card to them), above Undo and Rewind. In
   * portrait it spans the board's width at the foot of the board's space, above the wright
   * cards; the commands live in the strip below.
   */
  function placeInspect(): void {
    if (hud.insp.hidden) return;
    if (hud.tip) {
      placeTip();
      return;
    }
    const r = hud.layout.freeRect;
    const wide = hud.landscape();
    const rail = wide ? hud.rects().left : hud.layout.state.regions.left;
    const right = wide ? hud.rects().right : hud.layout.state.regions.right;
    const s = hud.insp.style;
    if (!rail || hud.layout.formFactor === 'phone-portrait') {
      const m = 6;
      s.width = `${Math.max(140, Math.round(r.width - 2 * m))}px`;
      s.maxHeight = '';
      s.minHeight = '';
      s.left = `${Math.round(r.x + m)}px`;
      s.top = 'auto';
      s.bottom = `${Math.round(hud.floatHost.clientHeight - (r.y + r.height) + m)}px`;
      return;
    }
    // Phone landscape: the column rects are already inside the margins.
    const pad = wide ? 0 : 10;
    const gap = wide ? 4 : pad;
    const host = hud.floatHost.getBoundingClientRect();
    s.bottom = 'auto';
    s.minHeight = '';
    // Under both the glass and the Almanac: the rails stack the glass first since D-032 (hearts,
    // then weather), phone landscape the Almanac first.
    const below =
      Math.max(
        hud.glass.getBoundingClientRect().bottom,
        hud.almanac.getBoundingClientRect().bottom,
      ) -
      host.top +
      gap;
    const cmdTop =
      topOfShown(hud.abilities, rail.y + rail.height - pad + host.top) - host.top - gap;
    const put = (col: { x: number; width: number }, top: number, bottom: number): number => {
      s.width = `${Math.round(col.width - 2 * pad)}px`;
      s.left = `${Math.round(col.x + pad)}px`;
      s.top = `${Math.round(top)}px`;
      const room = Math.max(0, Math.round(bottom - top));
      s.maxHeight = `${room}px`;
      return room;
    };
    const toRight = (): void => {
      if (!right) return;
      // The right column: from under the turn row down to Undo and Rewind.
      const top = hud.turn.getBoundingClientRect().bottom - host.top + gap;
      const bottom =
        topOfShown(hud.controls, right.y + right.height - pad + host.top) - host.top - gap;
      // It covers the wrights' cards whole: a card cut off under it read as a stray word
      // ("Ready") (polish7).
      s.minHeight = `${put(right, top, bottom)}px`;
    };
    if (cmdTop - below < INSPECT_MIN && right) {
      toRight();
      return;
    }
    const room = put(rail, below, cmdTop);
    // The card's words never clip (polish7, critic6 P2-2: the beetle's card was cut mid-line at
    // 844×390): when they need more than the room under the glass, the card moves right.
    if (hud.insp.scrollHeight > room + 1) toRight();
  }

  /** The top (client px) of the first shown button in `el`, or `fallback` when none shows. */
  function topOfShown(el: HTMLElement, fallback: number): number {
    let top = fallback;
    for (const b of el.querySelectorAll('button')) {
      const r = b.getBoundingClientRect();
      if (r.height > 0 && r.top < top) top = r.top;
    }
    return top;
  }

  // ---- Tile tip (hud8) ----
  /**
   * A tile's words are a small bubble over the tapped tile (critic8 P1: the full-width card for
   * "River" read as the action bar going away). It never covers a command, goes at the next
   * press anywhere, and on its own after TIP_MS. A unit keeps the full inspect card.
   */
  hud.tip = null;
  /** The tile the tip last went away from by itself: a settle's re-read does not bring it back. */
  hud.tipGone = null;
  hud.tipTimer = null;
  hud.TIP_MS = 4000;
  function dropTip(): void {
    if (hud.tipTimer !== null) clearTimeout(hud.tipTimer);
    hud.tipTimer = null;
    if (!hud.tip) return;
    hud.tipGone = { x: hud.tip.x, y: hud.tip.y };
    hud.tip = null;
    attr(hud.insp, 'data-tip', null);
    show(hud.insp, false);
  }
  /** Over the tile (under it when there is no room above), inside the board's space. */
  function placeTip(): void {
    if (!hud.tip) return;
    const r = hud.layout.freeRect;
    const host = hud.floatHost.getBoundingClientRect();
    const s = hud.insp.style;
    const m = 6;
    s.minHeight = '';
    s.maxHeight = '';
    s.bottom = 'auto';
    s.width = `${Math.round(Math.min(260, r.width - 2 * m))}px`;
    const w = hud.insp.offsetWidth;
    const ht = hud.insp.offsetHeight;
    // Without a point (a dev call), it sits at the foot of the board's space, centred.
    const ax = hud.tip.at ? hud.tip.at.x - host.left : r.x + r.width / 2;
    const ay = hud.tip.at ? hud.tip.at.y - host.top : r.y + r.height - m;
    const gap = 26;
    let top = hud.tip.at ? ay - gap - ht : ay - ht;
    if (top < r.y + m) top = Math.min(ay + gap, r.y + r.height - ht - m);
    top = Math.max(r.y + m, top);
    const left = Math.max(r.x + m, Math.min(ax - w / 2, r.x + r.width - w - m));
    s.left = `${Math.round(left)}px`;
    s.top = `${Math.round(top)}px`;
    // The tail points at the tile, wherever the clamp put the bubble.
    hud.insp.style.setProperty(
      '--sw-tip-x',
      `${Math.round(Math.max(14, Math.min(w - 14, ax - left)))}px`,
    );
    attr(hud.insp, 'data-below', top > ay ? '' : null);
  }

  placeFloats();
}

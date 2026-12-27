/**
 * Places the HUD widgets in the engine layout (HUD_PLACES), one-shot animation cleanup, the
 * reading (tab) order of the layout lanes, and the layout-change hook.
 */

import { HUD_PLACES, type WidgetName } from '../layout';
import type { HudCore } from './core';

export function mountPlace(hud: HudCore): void {
  // ---- Place the widgets ----
  const els: Record<WidgetName, HTMLElement> = {
    almanac: hud.almanac,
    glass: hud.glass,
    turn: hud.turn,
    units: hud.units,
    abilities: hud.abilities,
    kit: hud.kitStrip.el,
    controls: hud.controls,
    end: hud.end,
    readout: hud.readout,
  };
  hud.handles = [];
  hud.layout.batch(() => {
    for (const name of Object.keys(els) as WidgetName[]) {
      const p = HUD_PLACES[name];
      hud.handles.push(
        hud.layout.add(els[name], { place: p.place, order: p.order, id: `hud-${name}` }),
      );
    }
  });
  // One-shot animations drop their trigger once played (polish1). The layout re-parents a widget
  // when the form factor changes (a phone rotated), and a re-inserted node restarts any CSS
  // animation its attributes still ask for: the Almanac flipped again on every rotation, and the
  // layout measured it mid-flip (its rotateY box) and reported it overflowing its region.
  const ONE_SHOT: Readonly<Record<string, string>> = {
    'sw-flip': 'data-flip',
    'sw-crack': 'data-lost',
    'sw-gain': 'data-gain',
  };
  const endOneShot = (e: AnimationEvent) => {
    const a = ONE_SHOT[e.animationName];
    if (a && e.target instanceof Element) e.target.removeAttribute(a);
  };
  hud.almanac.addEventListener('animationend', endOneShot);
  hud.glass.addEventListener('animationend', endOneShot);
  // Tab order follows the screen, top to bottom (uxa11y #32): the engine lays its regions out as
  // top, left, right, bottom, then the card and caption lanes, so in portrait Undo and End turn
  // came before the heroes above them. The regions are placed by grid area, not by order, so the
  // lanes can step in front of the bottom bar without moving on screen. Once, while nothing in
  // them has focus.
  const readingOrder = () => {
    const root = hud.floatHost.matches('.tc-layout')
      ? hud.floatHost
      : hud.floatHost.querySelector<HTMLElement>('.tc-layout');
    const region = (n: string) =>
      root?.querySelector<HTMLElement>(`:scope > .tc-region[data-region="${n}"]`) ?? null;
    const bottom = region('bottom');
    const lanes = [region('captionLane'), region('cardLane')].filter(
      (e): e is HTMLElement => e !== null,
    );
    if (!bottom || lanes.length === 0) return;
    const after = lanes.some(
      (e) => bottom.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    if (after) bottom.before(...lanes);
  };
  readingOrder();
  hud.offLayout = hud.layout.onChange(() => {
    readingOrder();
    hud.placeFloats();
    hud.render(); // the form factor decides where the forecast shows
  });
}

/**
 * The title: the name in Big Shoulders Display over the deep-sea field, a lamp-gold rule, the
 * one line of what the game is, and Start. DOM in the overlay's panels layer; the canvas only
 * clears to deep sea.
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import type { SwCtx } from '../game/engine';
import { linearRgb, PALETTE } from '../game/palette';

export const TAGLINE =
  "Three wrights hold back the Drowned by aiming the storm, while the valley's storm-glass falls with every house that's hit.";

const SEA = linearRgb(PALETTE.deepSea);

export interface TitleOptions {
  version: string;
  onStart(): void;
}

export function createTitleScene(ctx: SwCtx, opts: TitleOptions): Scene<unknown, Frame, Camera> {
  let el: HTMLElement | null = null;
  // Enter on the focused button is both a click and a `confirm`: start once.
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    opts.onStart();
  };
  return {
    name: 'title',
    enter() {
      const doc = ctx.ui.layers.panels.ownerDocument;
      el = doc.createElement('section');
      el.className = 'sw-screen sw-title';
      el.dataset.testid = 'title';
      const name = doc.createElement('h1');
      name.className = 'sw-title__name';
      name.textContent = 'Stormwright';
      const rule = doc.createElement('div');
      rule.className = 'sw-title__rule';
      const tag = doc.createElement('p');
      tag.className = 'sw-title__tag';
      tag.textContent = TAGLINE;
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'sw-btn';
      button.dataset.testid = 'start';
      button.textContent = 'Start';
      button.addEventListener('click', start);
      const version = doc.createElement('p');
      version.className = 'sw-title__version';
      version.textContent = `v${opts.version}`;
      el.append(name, rule, tag, button, version);
      ctx.ui.layers.panels.append(el);
      started = false;
    },
    exit() {
      el?.remove();
      el = null;
    },
    update() {
      if (ctx.input.pressed('confirm')) start();
    },
    render(frame) {
      frame.clearColor.r = SEA.r;
      frame.clearColor.g = SEA.g;
      frame.clearColor.b = SEA.b;
    },
  };
}

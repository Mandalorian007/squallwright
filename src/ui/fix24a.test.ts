// @vitest-environment happy-dom
/**
 * fix24a (panel23b): HUD fixes that a happy-dom HUD can prove.
 * - N2: in portrait, a unit's inspect card and the hero panel never share the board's foot.
 */
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { createOverlay } from '@thunderclap-engine/engine/ui';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SwCtx } from '../game/engine';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { GameState } from '../rules/types';
import { createHud, type HudLayer } from './hud';
import { boardRoom } from './layout';
import { battleOf } from './testing';

let root: HTMLElement;
let overlay: ReturnType<typeof createOverlay>;
let hud: HudLayer;
let state: GameState;

beforeEach(() => {
  (window as unknown as { happyDOM: { setViewport(v: object): void } }).happyDOM.setViewport({
    width: 390,
    height: 844,
  });
  boardRoom.below = 120;
  root = document.createElement('div');
  document.body.append(root);
  Object.defineProperty(root, 'clientWidth', { value: 390 });
  Object.defineProperty(root, 'clientHeight', { value: 844 });
  overlay = createOverlay({ parent: root });
  state = { version: 1, run: null, battle: battleOf(SITUATIONS[4] as (typeof SITUATIONS)[number]) };
  state.battle!.phase = 'player';
  hud = createHud({ ui: overlay } as unknown as SwCtx, { storage: new MemoryStorage() });
  hud.sync(state);
});

afterEach(() => {
  hud.dispose();
  overlay.destroy();
  root.remove();
  boardRoom.below = 0;
});

describe('N2: the inspect card and the hero panel', () => {
  it('a Drowned tapped with a hero picked takes the slot; closing it brings the panel back', () => {
    const b = state.battle!;
    const hero = b.units.find((u) => u.side === 'wright')!;
    const foe = b.units.find((u) => u.side === 'drowned')!;
    hud.setSelection({ unit: hero.id, ability: null });
    const panel = () => document.querySelector('.sw-hero-panel') as HTMLElement;
    const card = () => document.querySelector('.sw-insp') as HTMLElement;
    expect(panel().hidden).toBe(false);
    hud.inspect({ kind: 'unit', unit: foe.id, x: foe.x, y: foe.y }, state);
    expect(card().hidden).toBe(false);
    expect(panel().hidden).toBe(true);
    hud.inspect(null, state);
    expect(card().hidden).toBe(true);
    expect(panel().hidden).toBe(false);
  });
});

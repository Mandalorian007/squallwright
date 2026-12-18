// @vitest-environment happy-dom
// Polish wave 5 code review (docs/research/codereview-polish5.md): proving tests.
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { createOverlay } from '@thunderclap-engine/engine/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SwCtx } from '../game/engine';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { GameState } from '../rules/types';
import { bindHintButton } from './hint';
import { createHud } from './hud';
import { battleOf } from './testing';

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('codereview polish5: the Hint button', () => {
  // P2: the HUD's Hint button raises { kind: 'hint' } (battle.ts onExtra -> showHint) AND the
  // click bubbles to bindHintButton's delegation on document.body (-> showHint again). One tap
  // runs the hint search twice and plays the select cue twice.
  it.fails('one tap on the HUD Hint button asks for one hint', () => {
    const root = document.createElement('div');
    document.body.append(root);
    const overlay = createOverlay({ parent: root });
    const hud = createHud({ ui: overlay } as unknown as SwCtx, { storage: new MemoryStorage() });
    const state: GameState = {
      version: 1,
      run: null,
      battle: battleOf(SITUATIONS[4] as (typeof SITUATIONS)[number]),
    };
    expect(state.battle?.phase).toBe('player');
    let hints = 0;
    // The battle scene wires both of these to showHint().
    hud.onExtra((e) => {
      if (e.kind === 'hint') hints++;
    });
    const bound = bindHintButton(document, document.body, root, () => hints++);
    hud.sync(state);
    const btn = root.querySelector<HTMLButtonElement>('[data-action="hint"]');
    expect(btn).toBeTruthy();
    btn!.click();
    expect(hints).toBe(1);
    bound.dispose();
    hud.dispose();
    overlay.destroy();
  });

  // P2: dispose() before the first animation frame leaves the fallback button (and its style)
  // that the pending frame adds afterwards, wired to the dead scene's showHint.
  it.fails('disposing before the first frame leaves no fallback button behind', () => {
    let frame: (() => void) | null = null;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => {
      frame = () => f(0);
      return 1;
    });
    const host = document.createElement('div');
    document.body.append(host);
    const fire = vi.fn();
    const bound = bindHintButton(document, document.body, host, fire);
    bound.dispose(); // the scene exits at once
    (frame as (() => void) | null)?.();
    expect(host.querySelector('.sw-hint-fallback')).toBeNull();
  });
});

// @vitest-environment happy-dom
import { createOverlay } from '@thunderclap-engine/engine/ui';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SwCtx } from '../game/engine';
import type { UiIntent } from '../game/view';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { GameEvent, GameState } from '../rules/types';
import { createHud, type HudAudio, type HudLayer } from './hud';
import { battleOf } from './testing';

let root: HTMLElement;
let overlay: ReturnType<typeof createOverlay>;
let hud: HudLayer;
let intents: UiIntent[];
let state: GameState;

function make(audio?: HudAudio): void {
  hud?.dispose();
  hud = createHud({ ui: overlay } as unknown as SwCtx, { audio });
  intents = [];
  hud.onIntent((i) => intents.push(i));
  hud.sync(state);
}

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  overlay = createOverlay({ parent: root });
  state = { version: 1, run: null, battle: battleOf(SITUATIONS[4] as (typeof SITUATIONS)[number]) };
  make();
});

afterEach(() => {
  hud.dispose();
  overlay.destroy();
  root.remove();
});

const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector(sel) as T | null;
const byText = (text: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) ?? null;

describe('HUD', () => {
  it('shows the Almanac card and the glass from state', () => {
    expect(q('.sw-alm')?.textContent).toMatch(/Frost/);
    expect(q('.sw-glass')?.textContent).toContain(String(state.battle?.glass));
  });

  it('end turn takes two taps on touch', () => {
    const end = q<HTMLButtonElement>('.sw-end button, button.sw-end__btn') ?? byText('End turn');
    expect(end).toBeTruthy();
    end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    end?.click();
    expect(intents.map((i) => i.kind)).toEqual(['hoverEndTurn']);
    end?.click();
    expect(intents.map((i) => i.kind)).toContain('endTurn');
  });

  it('plays a step banner and a house hit with durations', () => {
    const t = hud.play([{ type: 'step', step: 'drowned', turn: 1 } as GameEvent], state);
    expect(t).toBeGreaterThan(0);
    expect(root.textContent).toMatch(/The Drowned act/);
    const h = hud.play(
      [
        {
          type: 'houseHit',
          at: { x: 0, y: 0 },
          cause: 'attack',
          glassBefore: 4,
          glassAfter: 3,
        } as GameEvent,
      ],
      state,
    );
    expect(h).toBeGreaterThan(0);
  });

  it('a mute toggle is always there when audio is handed in', () => {
    let muted = false;
    const vols: Record<string, number> = { master: 1, music: 0.6, sfx: 0.8 };
    make({
      get muted() {
        return muted;
      },
      setMuted: (m) => {
        muted = m;
      },
      volume: (b) => vols[b] ?? 0,
      setVolume: (b, v) => {
        vols[b] = v;
      },
    });
    const mute = root.querySelector<HTMLButtonElement>('button[aria-label^="Sound on"]');
    expect(mute).toBeTruthy();
    mute?.click();
    expect(muted).toBe(true);
    expect(mute?.getAttribute('aria-label')).toMatch(/^Sound off/);
  });

  it('hides the mute toggle with no audio', () => {
    expect(root.querySelector('button[aria-label^="Sound"]')).toBeNull();
  });
});

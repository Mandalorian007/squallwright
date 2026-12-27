// @vitest-environment happy-dom
/**
 * pace7 (feel7 E1): the Drowned turn's one banner strip. It goes up with the turn, changes its
 * words in place (no fade out between them), skips steps with nothing to show, and goes at
 * "Your turn" or when the turn is skipped.
 */
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { createOverlay } from '@thunderclap-engine/engine/ui';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../content/copy';
import type { SwCtx } from '../game/engine';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { GameEvent, GameState } from '../rules/types';
import { createHud, type HudLayer, STRIP_STEP_S } from './hud';
import { battleOf } from './testing';

let root: HTMLElement;
let overlay: ReturnType<typeof createOverlay>;
let hud: HudLayer;
let state: GameState;

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  overlay = createOverlay({ parent: root });
  state = { version: 1, run: null, battle: battleOf(SITUATIONS[4] as (typeof SITUATIONS)[number]) };
  hud = createHud({ ui: overlay } as unknown as SwCtx, { storage: new MemoryStorage() });
  hud.sync(state);
});

afterEach(() => {
  hud.dispose();
  overlay.destroy();
  root.remove();
});

const banner = () => root.querySelector('.sw-banner') as HTMLElement;
const on = () => banner().hasAttribute('data-on');
const title = () => banner().querySelector('.sw-banner__title')?.textContent ?? '';
// calm16: turn 2 by default; the end of turn 1 is the calm opening's first rise (R-10.1b).
const step = (s: string, turn = 2) => ({ type: 'step', step: s, turn }) as GameEvent;
const weather = (kind: string) =>
  ({
    type: 'weather',
    card: { kind, wide: false, axis: null, bands: [], dir: null, marks: [], hide: 0 },
  }) as unknown as GameEvent;

/** Commit End turn as a player would (two taps), and start the Drowned turn's playback. */
function endTurn(events: GameEvent[]): void {
  const end = root.querySelector<HTMLButtonElement>('button.sw-end__btn');
  const tap = () => {
    end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    end?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  };
  tap();
  tap();
  hud.heard?.(events);
  hud.setBusy(true);
}

describe('the Drowned turn strip', () => {
  it('stays up through the turn and changes its words in place', () => {
    const surfaced = { type: 'surface', unit: 'd9', def: 'beetle', at: { x: 0, y: 0 } };
    const events = [
      step('weather'),
      weather('rain'),
      step('drowned'),
      step('surface'),
      surfaced as GameEvent,
      step('telegraph'),
      step('player', 3),
    ];
    endTurn(events);
    const seen: string[] = [];
    let dur = 0;
    for (const e of events) {
      dur += hud.play([e], state);
      if (e.type === 'step' && e.step !== 'player') {
        expect(on()).toBe(true);
        // hud13: "Heads up" is the board's red badges; the strip keeps its words for it.
        if (e.step === 'telegraph') {
          expect(title()).toBe(t('words.banner.surface.title'));
          continue;
        }
        seen.push(title());
        // Every change after the first is an in-place crossfade.
        expect(banner().hasAttribute('data-swap')).toBe(seen.length > 1);
        // The strip outlasts any old banner's hold: it never goes between two of its words.
        hud.update(3);
        expect(on()).toBe(true);
      }
    }
    expect(seen).toEqual([
      t('words.banner.weather.title'),
      t('words.banner.drowned.title'),
      t('words.banner.surface.title'),
    ]);
    // "Your turn" is the ribbon's: the strip goes.
    expect(on()).toBe(false);
    // The strip's words cost at most two crossfades of the whole turn.
    expect(dur).toBeCloseTo(STRIP_STEP_S.surface! + STRIP_STEP_S.telegraph!, 5);
  });

  it('a Calm turn says nothing about the weather, and costs no time for it', () => {
    const events = [step('weather'), weather('calm'), step('drowned'), step('surface')];
    endTurn(events);
    expect(hud.play([events[0]!], state)).toBe(0);
    expect(on()).toBe(false);
    hud.play([events[2]!], state);
    expect(title()).toBe(t('words.banner.drowned.title'));
    // No one surfaced: the strip keeps its words, no time spent.
    expect(hud.play([events[3]!], state)).toBe(0);
    expect(title()).toBe(t('words.banner.drowned.title'));
  });

  it('the calm opening turn ends with the first rise, under its own words (calm16)', () => {
    const surfaced = { type: 'surface', unit: 'd1', def: 'beetle', at: { x: 0, y: 0 } };
    const events = [step('weather', 1), step('surface', 1), surfaced as GameEvent];
    endTurn(events);
    for (const e of events) hud.play([e], state);
    expect(on()).toBe(true);
    expect(title()).toBe(t('words.banner.firstRise.title'));
  });

  it('a skipped turn takes the strip with it', () => {
    endTurn([step('drowned')]);
    hud.play([step('drowned')], state);
    expect(on()).toBe(true);
    hud.setBusy(false);
    expect(on()).toBe(false);
  });
});

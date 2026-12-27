// @vitest-environment happy-dom
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { createOverlay } from '@thunderclap-engine/engine/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../content/copy';
import { HEROES } from '../content/registry';
import { copyPattern } from '../content/testing';
import type { SwCtx } from '../game/engine';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { GameState } from '../rules/types';
import { bindHintButton, describeHint, doomWords, isDoomLine } from './hint';
import { createHud } from './hud';
import { battleOf } from './testing';

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('the Hint button binding', () => {
  // The HUD's Hint button raises { kind: 'hint' } (battle.ts onExtra -> showHint); the click also
  // bubbles to bindHintButton's delegation on document.body, which must leave it alone.
  it('one tap on the HUD Hint button asks for one hint', () => {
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

  // dispose() before the first animation frame: the pending frame must not add the fallback
  // button (wired to the dead scene's showHint) afterwards.
  it('disposing before the first frame leaves no fallback button behind', () => {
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

  it('with no HUD Hint button, the fallback is added and one tap fires once', () => {
    let frame: (() => void) | null = null;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => {
      frame = () => f(0);
      return 1;
    });
    const host = document.createElement('div');
    document.body.append(host);
    const fire = vi.fn();
    const bound = bindHintButton(document, document.body, host, fire);
    (frame as (() => void) | null)?.();
    const btn = host.querySelector<HTMLButtonElement>('.sw-hint-fallback');
    expect(btn).toBeTruthy();
    btn!.click();
    expect(fire).toHaveBeenCalledTimes(1);
    bound.setEnabled(false);
    btn!.click();
    expect(fire).toHaveBeenCalledTimes(1);
    bound.dispose();
    expect(host.querySelector('.sw-hint-fallback')).toBeNull();
  });
});

describe('the Hint words (critic5)', () => {
  const state: GameState = {
    version: 1,
    run: null,
    battle: battleOf(SITUATIONS[4] as (typeof SITUATIONS)[number]),
  };
  const none = { action: null, follow: null, after: 0, kills: 0 } as const;

  it('names an unused hero when it says End turn (#10)', () => {
    const f = describeHint(state, { ...none, kind: 'helpless', risk: 1, idle: ['osric'] });
    expect(f?.text).toBe(
      t('hint.idle', { head: t('hint.helpless', { n: 1 }), names: HEROES.osric.name, n: 1 }),
    );
    const g = describeHint(state, { ...none, kind: 'safe', risk: 0, idle: [] });
    expect(g?.text).toBe(t('hint.endTurn', { head: t('hint.safe') }));
  });

  // flow15: the Hint teaches, never plays: stage 1 names the hero, stage 2 the step, and
  // neither arms it (the player taps the target and Confirm).
  it('rings the hero first, then shows the step, and never arms it (flow15)', () => {
    const a = state.battle!;
    const w = a.units.find((u) => u.side === 'wright')!;
    const f = describeHint(state, {
      ...none,
      kind: 'step',
      risk: 0,
      action: { type: 'move', unit: w.id, x: w.x, y: w.y },
    });
    expect(f?.text).toBe(t('hint.move', { who: HEROES[w.def as keyof typeof HEROES].name }));
    expect(f?.select?.armed).toBeNull();
    const one = describeHint(
      state,
      { ...none, kind: 'step', risk: 0, action: { type: 'move', unit: w.id, x: w.x, y: w.y } },
      true,
      1,
    );
    expect(one?.text).toMatch(copyPattern('hint.try', {}, { anchor: true }));
    expect(one?.tiles).toEqual([]);
    expect(one?.select).toMatchObject({ unit: w.id, ability: null, armed: null });
  });
});

describe('hint9: the Hint never calls a turn safe over a hero the forecast takes', () => {
  const state: GameState = {
    version: 1,
    run: null,
    battle: battleOf(SITUATIONS[4] as (typeof SITUATIONS)[number]),
  };
  const none = { action: null, follow: null, after: 0, kills: 0 } as const;

  it('a safe plan with Wren falling warns and points at Undo, not End turn', () => {
    const f = describeHint(state, {
      ...none,
      kind: 'safe',
      risk: 0,
      idle: [],
      doomed: [{ unit: 'wren', falls: true }],
    });
    expect(f?.text).toBe(`${t('hint.doom.fall', { who: HEROES.wren.name })} ${t('hint.undo')}`);
    expect(f?.text).not.toContain(t('hint.safe'));
    expect(f?.text).not.toContain(t('hint.endTurn', { head: '' }).trim());
    expect(f?.doomed).toBe(true);
    expect(isDoomLine(f?.text)).toBe(true);
  });

  it('words for one or more heroes lost', () => {
    expect(doomWords([])).toBeNull();
    expect(doomWords([{ unit: 'osric', falls: false }])).toBe(
      t('hint.doom.down', { who: HEROES.osric.name }),
    );
    expect(
      doomWords([
        { unit: 'wren', falls: true },
        { unit: 'hesper', falls: false },
      ]),
    ).toBe(t('hint.doom.many', { list: HEROES.wren.name, last: HEROES.hesper.name }));
    expect(isDoomLine(t('hint.endTurn', { head: t('hint.safe') }))).toBe(false);
  });

  it('a doom line is told by its copy keys, whatever the words around it', () => {
    for (const unit of ['wren', 'osric', 'hesper'] as const)
      for (const falls of [true, false]) {
        const doom = doomWords([{ unit, falls }])!;
        expect(isDoomLine(doom)).toBe(true);
        expect(isDoomLine(`${doom} ${t('hint.undo')}`)).toBe(true);
        expect(isDoomLine(t('battle.doomHint', { doom }))).toBe(true);
      }
    const many = doomWords([
      { unit: 'wren', falls: true },
      { unit: 'osric', falls: false },
      { unit: 'hesper', falls: false },
    ]);
    expect(isDoomLine(many)).toBe(true);
    expect(isDoomLine(null)).toBe(false);
    expect(isDoomLine('')).toBe(false);
    expect(isDoomLine(t('hint.calm'))).toBe(false);
    expect(isDoomLine(t('hint.undo'))).toBe(false);
  });
});

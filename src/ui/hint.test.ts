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
import {
  bindHintButton,
  describeHint,
  doomWords,
  gains,
  HINT_KEPT_WORDS,
  type HintPlan,
  isDoomLine,
  wordCount,
} from './hint';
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

describe('fix26a (panel23d bugs 1, 6): every hint line says its outcome, the bonus included', () => {
  const state: GameState = {
    version: 1,
    run: null,
    battle: battleOf(SITUATIONS[4] as (typeof SITUATIONS)[number]),
  };
  const b = state.battle!;
  const w = b.units.find((u) => u.side === 'wright')!;
  const who = HEROES[w.def as keyof typeof HEROES].name;
  // An empty, non-water tile, so the target reads "the lit tile by the <foe>" (the long form).
  let empty = { x: 0, y: 0 };
  for (let y = 0; y < b.height; y++)
    for (let x = 0; x < b.width; x++) {
      const k = b.tiles[y * b.width + x]?.kind;
      if (k === 'ground' && !b.units.some((u) => u.x === x && u.y === y)) empty = { x, y };
    }
  const gain = {
    win: false,
    saved: 0,
    housesHit: 0,
    kills: 0,
    hits: 0,
    shields: [],
    rule: null,
    ruleCount: 0,
  } as const;
  const step = (g: Partial<NonNullable<HintPlan['gain']>>, move = false): HintPlan => ({
    kind: 'step',
    risk: 1,
    after: 0,
    kills: 0,
    action: move
      ? { type: 'move', unit: w.id, x: w.x, y: w.y }
      : { type: 'ability', unit: w.id, ability: 'bolt', x: empty.x, y: empty.y },
    follow: move ? { type: 'ability', unit: w.id, ability: 'bolt', x: empty.x, y: empty.y } : null,
    gain: { ...gain, ...g },
  });

  it('a step at a lit tile keeps its outcome (bug 6: "Bolt the lit tile by the beetle.")', () => {
    for (const g of [{ saved: 1 }, { kills: 2 }, { hits: 3 }, { bonus: 'earns' as const }]) {
      const f = describeHint(state, step(g))!;
      expect(wordCount(f.text), f.text).toBeLessThanOrEqual(10);
      expect(f.text, JSON.stringify(g)).toMatch(
        g.saved
          ? t('hint.saves', { n: 1 })
          : g.kills
            ? t('hint.kills', { n: 2 })
            : g.hits
              ? t('hint.hits', { n: 3 })
              : t('hint.earns'),
      );
      expect(f.text.startsWith(`${who}:`)).toBe(true);
    }
  });

  it('fix30a: a kill the coming turn makes is "Sets up a kill", never "Kills one"', () => {
    for (const move of [false, true]) {
      const set = describeHint(state, step({ setsUp: 1, hits: 2 }, move))!;
      // (A two-step line may have no room for it in 10 words; it still never says "Kills".)
      if (!move) expect(set.text).toContain(t('hint.setsUp', { n: 1 }));
      expect(set.text).not.toContain(t('hint.kills', { n: 1 }));
      // A kill the cast itself makes is still a kill, and says nothing of what it sets up.
      const own = describeHint(state, step({ kills: 1, setsUp: 1 }, move))!;
      expect(own.text).toContain(t('hint.kills', { n: 1 }));
      expect(own.text).not.toContain(t('hint.setsUp', { n: 1 }));
    }
  });

  it('polish31: a move-then step still says what it does', () => {
    const f = describeHint(state, step({ setsUp: 1 }, true))!;
    expect(f.text).toContain(t('hint.setsUp', { n: 1 }));
    // hint37: one move wording ("Move … to the arrow, then …"), the gain kept past ten words.
    expect(wordCount(f.text), f.text).toBeLessThanOrEqual(HINT_KEPT_WORDS);
  });

  it('polish31: a line whose own step hits a house says so, whatever else it does', () => {
    for (const move of [false, true])
      for (const g of [{ housesHit: 1 }, { housesHit: 1, saved: 1 }, { housesHit: 2, kills: 1 }]) {
        const f = describeHint(state, step(g, move))!;
        expect(f.text, f.text).toContain(t('hint.costsHouse', { n: g.housesHit }));
        // hint37: the gain and the price are both kept, past ten words when they must be.
        expect(wordCount(f.text), f.text).toBeLessThanOrEqual(HINT_KEPT_WORDS);
        if (g.saved) expect(f.text).toContain(t('hint.saves', { n: 1 }));
      }
    // Free of houses: never says it.
    expect(describeHint(state, step({ saved: 1 }))!.text).not.toContain(
      t('hint.costsHouse', { n: 1 }),
    );
  });

  it('hint32: a line whose own step hurts a hero names the hero and the health', () => {
    const hurt = [{ unit: w.id, damage: 1 }];
    for (const move of [false, true])
      for (const g of [{ saved: 1 }, { kills: 1 }, { housesHit: 1, saved: 1 }, {}]) {
        const f = describeHint(state, { ...step(g, move), cost: hurt })!;
        expect(f.text, f.text).toContain(t('hint.costsHero', { who, n: 1 }));
        // With a house too, the line has room only for "House −1, Wren −1." after the gain.
        if (g.housesHit) expect(f.text).toMatch(/House −1, /);
        // hint37: the gain leads the price, and neither is dropped to fit ten words.
        if (g.saved) expect(f.text).toContain(t('hint.saves', { n: 1 }));
        if (g.kills) expect(f.text).toContain(t('hint.kills', { n: 1 }));
        expect(wordCount(f.text), f.text).toBeLessThanOrEqual(HINT_KEPT_WORDS);
      }
    // The panel's line: what it saves, then what it costs.
    expect(describeHint(state, { ...step({ saved: 1 }), cost: hurt })!.text).toMatch(
      new RegExp(`${t('hint.saves', { n: 1 })} ${who} −1\\.$`),
    );
    // Health the Drowned take next turn is not the step's own price; a win has none.
    const next = describeHint(state, {
      ...step({ saved: 1 }),
      cost: [{ ...hurt[0]!, next: true }],
    })!;
    expect(next.text).not.toContain('−');
    // hint34: a winning blow names it too (health carries on through a run).
    expect(describeHint(state, { ...step({ win: true }), cost: hurt })!.text).toContain(
      t('hint.costsHero', { who, n: 1 }),
    );
    // hint34: two heroes, each by name ("Wren −1, Zz −2.").
    const two = describeHint(state, {
      ...step({ saved: 1 }),
      cost: [...hurt, { unit: 'zz', damage: 2 }],
    })!;
    expect(two.text).toContain(
      t('hint.costsHeroes', {
        list: `${t('hint.costsItem', { who, n: 1 })}, ${t('hint.costsItem', { who: 'Zz', n: 2 })}`,
      }),
    );
  });

  it('hint32: the ★ back in reach is said on the "Try X" line, in ten words or fewer', () => {
    const f = describeHint(state, { ...step({}), bonusBack: true }, true, 1)!;
    expect(f.text).toBe(t('hint.tryBack', { who }));
    expect(wordCount(f.text)).toBeLessThanOrEqual(10);
    expect(describeHint(state, step({}), true, 1)!.text).toBe(t('hint.try', { who }));
  });

  it('a win that forfeits the bonus says so; one that earns it says that (bug 1)', () => {
    const lose = describeHint(state, step({ win: true, bonus: 'loses' }))!;
    expect(lose.text).toContain(t('hint.winNoBonus'));
    const moveLose = describeHint(state, step({ win: true, bonus: 'loses' }, true))!;
    expect(wordCount(moveLose.text)).toBeLessThanOrEqual(10);
    expect(
      moveLose.text.includes(t('hint.winNoBonus')) ||
        moveLose.text.includes(t('hint.winNoBonusShort')),
      moveLose.text,
    ).toBe(true);
    const earn = describeHint(state, step({ win: true, bonus: 'earns' }))!;
    expect(earn.text).toContain(t('hint.winBonus'));
    // No bonus goal in play: the plain win.
    expect(describeHint(state, step({ win: true }))!.text).toContain(t('hint.win'));
    expect(gains(step({ win: true, bonus: 'loses' }), true)).toBe(` ${t('hint.winNoBonusShort')}`);
  });
});

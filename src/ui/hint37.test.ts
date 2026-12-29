// @vitest-environment happy-dom
/**
 * hint37 (panel23l-a, live fb72c31):
 *  #1 "Wren: Bolt through Osric. Osric −1, Hesper −1." over a Bolt that saved a house: a Hint
 *     line names its gain before its price, and a Bolt at a hero's tile names the tile.
 *  #2 the Hint button was off (its tap fell to the row) through a ★ playback: it stays live
 *     through the player's own playback and the tap runs once it settles.
 *  #3 the ★ note was a tap of its own with no pin: the same tap shows the move.
 *  #4 "Osric to the arrow, then Gust." was the one move line without "Move".
 */
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { createOverlay } from '@thunderclap-engine/engine/ui';
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '../content/copy';
import textEs from '../content/data/text.es.json';
import text from '../content/data/text.json';
import { HEROES } from '../content/registry';
import type { SwCtx } from '../game/engine';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { GameState, Unit } from '../rules/types';
import { describeHint, HINT_KEPT_WORDS, type HintPlan, wordCount } from './hint';
import { createHud } from './hud';
import { battleOf } from './testing';

afterEach(() => {
  document.body.replaceChildren();
});

const state: GameState = {
  version: 1,
  run: null,
  battle: battleOf(SITUATIONS[4] as (typeof SITUATIONS)[number]),
};
const b = state.battle!;
const heroes = b.units.filter((u) => u.side === 'wright') as Unit[];
const [w, friend] = heroes as [Unit, Unit];
const nameOf = (u: Unit) => HEROES[u.def as keyof typeof HEROES].name;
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

/** The panel's step: Wren's Bolt at a hero's tile, a house saved, two heroes hurt. */
const throughFriend = (g: Partial<NonNullable<HintPlan['gain']>>): HintPlan => ({
  kind: 'step',
  risk: 1,
  after: 0,
  kills: 0,
  action: { type: 'ability', unit: w.id, ability: 'bolt', x: friend.x, y: friend.y },
  follow: null,
  gain: { ...gain, ...g },
});

describe('hint37 #1: the gain leads the price', () => {
  it('the panel line: "Wren: Bolt Osric\'s tile. Saves a house. Osric −1, Hesper −1."', () => {
    const hurt = [
      { unit: friend.id, damage: 1 },
      { unit: w.id, damage: 1 },
    ];
    const f = describeHint(state, throughFriend({ saved: 1, kills: 3, hurt }))!;
    const saves = t('hint.saves', { n: 1 });
    expect(f.text).toContain(t('hint.to.tileOf', { name: nameOf(friend) }));
    expect(f.text).not.toMatch(/\bthrough\b/);
    expect(f.text).toContain(saves);
    // The gain comes before the first price.
    expect(f.text.indexOf(saves)).toBeLessThan(f.text.indexOf('−'));
    expect(f.text).toMatch(new RegExp(`${nameOf(friend)} −1, ${nameOf(w)} −1\\.$`));
    expect(wordCount(f.text), f.text).toBeLessThanOrEqual(HINT_KEPT_WORDS);
  });

  it('every gain survives every price, on a step and on a move-then step', () => {
    const prices: HintPlan['gain'][] = [];
    for (const g of [{ saved: 1 }, { kills: 2 }, { hits: 3 }, { bonus: 'earns' as const }])
      for (const extra of [
        { hurt: [{ unit: w.id, damage: 1 }] },
        { hurt: heroes.map((h) => ({ unit: h.id, damage: 1 })) },
        { housesHit: 1, hurt: [{ unit: w.id, damage: 2 }] },
      ])
        prices.push({ ...gain, ...g, ...extra });
    for (const g of prices)
      for (const move of [false, true]) {
        const plan: HintPlan = {
          ...throughFriend({}),
          gain: g,
          ...(move
            ? {
                action: { type: 'move', unit: w.id, x: w.x, y: w.y },
                follow: { type: 'ability', unit: w.id, ability: 'bolt', x: friend.x, y: friend.y },
              }
            : {}),
        };
        const f = describeHint(state, plan)!;
        const said = g!.saved
          ? t('hint.saves', { n: 1 })
          : g!.kills
            ? /Kills 2/
            : g!.hits
              ? t('hint.hits', { n: 3 })
              : t('hint.earns');
        expect(f.text, f.text).toMatch(said);
        const at = typeof said === 'string' ? f.text.indexOf(said) : f.text.search(said);
        expect(at, f.text).toBeLessThan(f.text.indexOf('−'));
        expect(wordCount(f.text), f.text).toBeLessThanOrEqual(HINT_KEPT_WORDS);
      }
  });

  it('the tile words, in en and es, never "through"', () => {
    expect(text.hint.to.tileOf).toBe("{name}'s tile");
    expect(textEs.hint.to.tileOf).toBe('a la casilla de {name}');
    expect(JSON.stringify(text.hint)).not.toMatch(/through \{name\}/);
  });
});

describe('hint37 #3: the ★ note comes with its move', () => {
  it('one tap: the note, then the move line, the pin and the move hero selected', () => {
    const s: GameState = { ...state, battle: { ...b, bonus: { kind: 'fallKill', n: 1 } as never } };
    const plan: HintPlan = { ...throughFriend({ saved: 1 }), bonusOut: true };
    const one = describeHint(s, plan, false, 1)!;
    const two = describeHint(s, { ...plan, bonusOut: false }, false, 2)!;
    expect(one.note).toMatch(/★/);
    expect(one.text).toBe(`${one.note} ${two.text}`);
    expect(one.tiles).toEqual([{ x: friend.x, y: friend.y }]);
    expect(one.select?.unit).toBe(w.id);
    expect(one.select?.ability).toBe('bolt');
    // Without the note the first tap still rings the hero alone ("Try Wren.").
    const plain = describeHint(s, { ...plan, bonusOut: false }, false, 1)!;
    expect(plain.note).toBeUndefined();
    expect(plain.tiles).toEqual([]);
  });
});

describe('hint37 #4: every move line says "Move"', () => {
  it('the move wordings, en and es', () => {
    for (const [table, verb] of [
      [text, 'Move'],
      [textEs, 'Mueve'],
    ] as const) {
      const h = table.hint as Record<string, unknown>;
      expect(h.moveThenShort).toBeUndefined();
      for (const k of ['move', 'moveThen', 'approach'] as const)
        expect(String(h[k]), k).toMatch(new RegExp(`^${verb} `));
    }
  });

  it('a move-then line that kills two keeps "Move" and its gain', () => {
    const plan: HintPlan = {
      ...throughFriend({ kills: 2 }),
      action: { type: 'move', unit: w.id, x: w.x, y: w.y },
      follow: { type: 'ability', unit: w.id, ability: 'gust', x: friend.x, y: friend.y },
    };
    const f = describeHint(state, plan)!;
    expect(f.text).toMatch(
      new RegExp(`^${t('hint.moveThen', { who: nameOf(w), ability: 'Gust' })}`),
    );
    expect(f.text).toMatch(/Kills 2/);
    expect(wordCount(f.text), f.text).toBeLessThanOrEqual(10);
  });
});

describe("hint37 #2: Hint stays live through the player's own playback", () => {
  it("a tap while it plays is held and asks once it settles; the Drowned's turn holds nothing", async () => {
    const root = document.createElement('div');
    document.body.append(root);
    const overlay = createOverlay({ parent: root });
    const hud = createHud({ ui: overlay } as unknown as SwCtx, { storage: new MemoryStorage() });
    let hints = 0;
    hud.onExtra((e) => {
      if (e.kind === 'hint') hints++;
    });
    hud.sync(state);
    const btn = root.querySelector<HTMLButtonElement>('.sw-ctl__hint')!;
    hud.setBusy(true, true);
    expect(btn.disabled).toBe(false);
    btn.click();
    expect(hints).toBe(0);
    hud.setBusy(false);
    await Promise.resolve();
    expect(hints).toBe(1);
    // A playback that is not the player's own (the Drowned's turn): off, as before.
    hud.setBusy(true, false);
    expect(btn.disabled).toBe(true);
    hud.setBusy(false);
    await Promise.resolve();
    expect(hints).toBe(1);
    hud.dispose();
    overlay.destroy();
  });
});

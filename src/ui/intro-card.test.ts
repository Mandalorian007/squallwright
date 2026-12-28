// @vitest-environment happy-dom

import { createSaveStore, MemoryStorage } from '@thunderclap-engine/engine/save';
import { afterEach, describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { t } from '../content/copy';
import TEXT from '../content/data/text.json';
import { HEROES } from '../content/registry';
import type { GameState } from '../rules/types';
import {
  createIntros,
  INTRO_GUARD_MS,
  INTRO_KINDS,
  type IntroRecord,
  introCopy,
  introStoreOptions,
  introsDue,
  PER_TURN,
  showIntroCard,
} from './intro-card';

const board = (...defs: string[]): GameState => weathered(null, ...defs);

const weathered = (weather: string | null, ...defs: string[]): GameState =>
  ({
    battle: {
      almanac: { current: weather ? { kind: weather } : null },
      units: defs.map((def, i) => ({
        id: `u${i}`,
        def,
        side: ['wren', 'osric', 'hesper'].includes(def) ? 'wright' : 'drowned',
        hp: 3,
      })),
    },
  }) as unknown as GameState;

const store = () =>
  createSaveStore<IntroRecord>(
    introStoreOptions({ storage: new MemoryStorage(), debounceMs: 0, autoFlush: false }),
  );

afterEach(() => {
  document.body.innerHTML = '';
});

describe('intro cards (refine2 #5, #6)', () => {
  it('has short, friendly words for every Drowned and boss, and a boss says there is no clock', () => {
    for (const k of INTRO_KINDS) {
      const c = introCopy(k)!;
      expect(c.line.length).toBeLessThanOrEqual(90);
      expect(c.line).not.toMatch(/telegraph|glass|almanac/i);
    }
    expect(introCopy('dredger')?.kicker).toBe(t('intro.kicker.boss'));
    expect(introCopy('dredger')?.foot).toBe(t('intro.bossFoot'));
    expect(introCopy('beetle')?.kicker).toBe(t('intro.kicker.newDrowned'));
    expect(introCopy('wren')).toBeNull();
  });

  it('has a card for every Drowned with intro words, as the e2e list reads them', () => {
    // tests/e2e/fixtures.ts INTRO_KINDS is text.json `intro.unit` and `intro.weather`.
    const units = loadContent().units;
    for (const id of Object.keys(TEXT.intro.unit)) {
      expect(units[id]?.side, id).toBe('drowned');
      expect(INTRO_KINDS).toContain(id);
    }
    for (const w of Object.keys(TEXT.intro.weather)) expect(INTRO_KINDS).toContain(`weather:${w}`);
    for (const m of Object.keys(TEXT.intro.mode)) expect(INTRO_KINDS).toContain(`mode:${m}`);
    expect(INTRO_KINDS.length).toBe(
      Object.keys(TEXT.intro.unit).length +
        Object.keys(TEXT.intro.weather).length +
        Object.keys(TEXT.intro.mode).length,
    );
  });

  it('fix25b: a first daily leads its first card with the Daily Squall, once per profile', () => {
    const s = board('wren', 'beetle');
    expect(introsDue(s, new Set(), ['mode:daily'])).toEqual(['mode:daily', 'beetle']);
    expect(introsDue(s, new Set(['mode:daily']), ['mode:daily'])).toEqual(['beetle']);
    expect(introsDue(s, new Set())).toEqual(['beetle']);
    expect(introCopy('mode:daily')?.kicker).toBe(t('intro.kicker.mode'));
    const st = store();
    const it = createIntros({ doc: document, store: st, modes: ['mode:daily'] });
    it.check(s);
    const card = document.querySelector<HTMLElement>('[data-testid="intro-card"]');
    expect(card?.dataset.kinds).toBe('mode:daily beetle');
    card?.click();
    it.dispose();
    const again = createIntros({ doc: document, store: st, modes: ['mode:daily'] });
    again.check(board('wren', 'beetle'));
    expect(document.querySelector('[data-testid="intro-card"]')).toBeNull();
    again.dispose();
  });

  it('fix26b (panel23d #3): the first daily names all 3 heroes and the three weathers', () => {
    const foot = introCopy('mode:daily')?.foot ?? '';
    for (const h of Object.values(HEROES)) expect(foot).toContain(h.name);
    for (const w of ['rain', 'frost', 'gust'] as const)
      expect(foot).toContain(t(`intro.weather.${w}.name`));
    showIntroCard('mode:daily', { doc: document });
    expect(document.querySelector('.sw-intro__foot')?.textContent).toBe(foot);
  });

  it('lists the unseen kinds on the board once each, bosses first', () => {
    const s = board('wren', 'beetle', 'beetle', 'dredger', 'spitter');
    expect(introsDue(s, new Set())).toEqual(['dredger', 'beetle', 'spitter']);
    expect(introsDue(s, new Set(['beetle']))).toEqual(['dredger', 'spitter']);
  });

  it('closes with one tap anywhere, and the tap stops there', () => {
    let done = 0;
    let board = 0;
    document.body.addEventListener('click', () => board++);
    const h = showIntroCard('shellback', { onDone: () => done++ })!;
    expect(h.el.textContent).toContain(t('intro.unit.shellback.name'));
    h.el.querySelector<HTMLElement>('.sw-intro__line')!.click();
    expect(done).toBe(1);
    expect(board).toBe(0);
    expect(document.querySelector('[data-testid="intro-card"]')).toBeNull();
  });

  it('shows each kind once per profile, never two at once', () => {
    const st = store();
    const a = createIntros({ doc: document, store: st });
    const card = () => document.querySelector<HTMLElement>('[data-testid="intro-card"]');
    const cards = () => document.querySelectorAll('[data-testid="intro-card"]').length;
    const onTurn = (turn: number) => {
      const s = board('beetle', 'spitter', 'shellback');
      (s.battle as unknown as { turn: number }).turn = turn;
      return s;
    };
    a.check(onTurn(1));
    // intro9: the two most urgent kinds share one card; the third waits a turn.
    expect(card()?.dataset.kinds).toBe('beetle spitter');
    expect(card()?.dataset.kind).toBe('beetle');
    expect(card()?.querySelectorAll('.sw-intro__sec').length).toBe(2);
    expect(card()?.querySelectorAll('[data-testid="intro-go"]').length).toBe(1);
    // Checking again while it is up never stacks a second card.
    a.check(onTurn(1));
    expect(cards()).toBe(1);
    card()!.click();
    expect(card()).toBeNull();
    a.check(onTurn(1));
    expect(card()).toBeNull();
    expect(a.pending()).toEqual(['shellback']);
    a.check(onTurn(2));
    expect(card()?.dataset.kinds).toBe('shellback');
    card()!.click();
    a.check(onTurn(3));
    expect(card()).toBeNull();
    expect(st.get().seen).toEqual(['beetle', 'spitter', 'shellback']);
    // A new page with the same profile remembers.
    const b = createIntros({ doc: document, store: st });
    b.check(board('beetle', 'shellback', 'anchor'));
    expect(card()?.dataset.kinds).toBe('anchor');
    b.dispose();
    expect(card()).toBeNull();
  });

  it('introduces at most two kinds a player turn, on one card, the rest on later turns', () => {
    expect(PER_TURN).toBe(2);
    const a = createIntros({ doc: document, store: store() });
    const card = () => document.querySelector<HTMLElement>('[data-testid="intro-card"]');
    const onTurn = (turn: number) => {
      const s = board('beetle', 'spitter', 'shellback', 'siphon');
      (s.battle as unknown as { turn: number }).turn = turn;
      return s;
    };
    a.check(onTurn(2));
    expect(card()?.dataset.kinds).toBe('beetle spitter');
    card()!.click();
    // More settles on the same turn bring nothing.
    a.check(onTurn(2));
    a.check(onTurn(2));
    expect(card()).toBeNull();
    a.check(onTurn(3));
    expect(card()?.dataset.kinds).toBe('shellback siphon');
    a.dispose();
  });

  it('a queued card never shown stays due for the next battle', () => {
    const st = store();
    const a = createIntros({ doc: document, store: st });
    a.check(board('beetle', 'spitter', 'shellback'));
    document.querySelector<HTMLElement>('[data-testid="intro-card"]')!.click();
    a.dispose();
    expect(st.get().seen).toEqual(['beetle', 'spitter']);
    const b = createIntros({ doc: document, store: st });
    b.check(board('shellback'));
    expect(document.querySelector<HTMLElement>('[data-testid="intro-card"]')?.dataset.kind).toBe(
      'shellback',
    );
    b.dispose();
  });

  it('gives each weather a one-line first card, after a boss and before the Drowned', () => {
    for (const w of ['rain', 'gust', 'frost', 'squall', 'fog', 'calm']) {
      const c = introCopy(`weather:${w}`)!;
      expect(c.kicker).toBe(t('intro.kicker.newWeather'));
      expect(c.foot).toBeNull();
      expect(c.line.length).toBeLessThanOrEqual(90);
      // intro9 (critic8 P2): the board draws no stripes any more.
      expect(c.line).not.toMatch(/stripe/i);
    }
    expect(introCopy('weather:gust')?.name).toBe(t('intro.weather.gust.name'));
    const s = weathered('gust', 'wren', 'beetle', 'dredger');
    expect(introsDue(s, new Set())).toEqual(['dredger', 'weather:gust', 'beetle']);
    expect(introsDue(s, new Set(['weather:gust', 'beetle']))).toEqual(['dredger']);
    const h = showIntroCard('weather:frost')!;
    expect(h.el.dataset.weather).toBe('');
    expect(h.el.textContent).toContain(t('intro.weather.frost.name'));
    h.close();
  });

  it('a boss and its weather share one card on turn 1; a third kind waits a turn (critic8 P1)', () => {
    const a = createIntros({ doc: document, store: store() });
    const card = () => document.querySelector<HTMLElement>('[data-testid="intro-card"]');
    const at = (turn: number, weather: string, ...defs: string[]) => {
      const s = weathered(weather, ...defs);
      (s.battle as unknown as { turn: number }).turn = turn;
      return s;
    };
    // The Dredger opens under Rain: one card, the boss's section then the Rain's (the rain lands
    // before turn 2), one "Got it". The beetle waits a turn: no wall of three.
    a.check(at(1, 'rain', 'wren', 'dredger', 'beetle'));
    expect(card()?.dataset.kinds).toBe('dredger weather:rain');
    expect(card()?.dataset.boss).toBe('');
    expect(a.kinds()).toEqual(['dredger', 'weather:rain']);
    const secs = [...card()!.querySelectorAll<HTMLElement>('.sw-intro__sec')];
    expect(secs.map((e) => e.querySelector('.sw-intro__kicker')?.textContent)).toEqual([
      t('intro.kicker.boss'),
      t('intro.kicker.newWeather'),
    ]);
    expect(card()!.textContent).toContain(t('intro.bossFoot'));
    card()!.click();
    expect(card()).toBeNull();
    a.check(at(1, 'rain', 'wren', 'dredger', 'beetle'));
    expect(card()).toBeNull();
    // Turn 2: the beetle gets its card; the new Gust does not (onboard13, audit #9; pace17: one
    // weather card a battle, and the Rain had it; the Now ribbon tells the rest).
    a.check(at(2, 'gust', 'wren', 'dredger', 'beetle'));
    expect(card()?.dataset.kinds).toBe('beetle');
    card()!.click();
    a.check(at(3, 'gust', 'wren', 'dredger', 'beetle'));
    expect(card()).toBeNull();
    a.dispose();
  });

  it('a new weather that comes in mid-battle gets its card the turn it comes, once (pace17)', () => {
    const st = store();
    // Rain was played under in the battles before (the tutorial's three).
    const first = createIntros({ doc: document, store: st });
    first.check(weathered('rain', 'wren', 'beetle'));
    first.dispose();
    const a = createIntros({ doc: document, store: st });
    const card = () => document.querySelector<HTMLElement>('[data-testid="intro-card"]');
    const at = (turn: number, weather: string, ...defs: string[]) => {
      const s = weathered(weather, ...defs);
      (s.battle as unknown as { turn: number }).turn = turn;
      return s;
    };
    // The Dredger opens under the old Rain: the boss alone. Wind turns over on turn 3: its card.
    a.check(at(1, 'rain', 'wren', 'dredger'));
    expect(card()?.dataset.kinds).toBe('dredger');
    card()!.click();
    a.check(at(2, 'rain', 'wren', 'dredger'));
    expect(card()).toBeNull();
    a.check(at(3, 'gust', 'wren', 'dredger'));
    expect(card()?.dataset.kinds).toBe('weather:gust');
    expect(card()!.textContent).toContain(t('intro.weather.gust.name'));
    card()!.click();
    // A second new weather in the same battle waits: one weather card a battle.
    a.check(at(4, 'frost', 'wren', 'dredger'));
    expect(card()).toBeNull();
    a.dispose();
  });

  it('the final shows the Engine and the Squall it opens under on one card (critic5 #1)', () => {
    const a = createIntros({ doc: document, store: store() });
    const card = () => document.querySelector<HTMLElement>('[data-testid="intro-card"]');
    const at = (turn: number, weather: string, ...defs: string[]) => {
      const s = weathered(weather, ...defs);
      (s.battle as unknown as { turn: number }).turn = turn;
      return s;
    };
    // Turn 2 opens under Squall with the boss; turn 3 is Frost. The Squall card must not be lost.
    a.check(at(2, 'squall', 'wren', 'engine'));
    expect(card()?.dataset.kinds).toBe('engine weather:squall');
    card()!.click();
    // onboard13 (audit #9): no second weather card in the same battle; Frost waits for a later one.
    a.check(at(3, 'frost', 'wren', 'engine'));
    expect(card()).toBeNull();
    expect(a.kinds()).not.toContain('weather:frost');
    a.dispose();
  });

  it('drops a queued weather card once that weather is gone, due again when it returns', () => {
    const a = createIntros({ doc: document, store: store() });
    const card = () => document.querySelector<HTMLElement>('[data-testid="intro-card"]');
    const at = (turn: number, weather: string, ...defs: string[]) => {
      const s = weathered(weather, ...defs);
      (s.battle as unknown as { turn: number }).turn = turn;
      return s;
    };
    // Two bosses and the frost are due: the frost waits a turn behind them.
    a.check(at(1, 'frost', 'anchor', 'dredger'));
    expect(card()?.dataset.kinds).toBe('anchor dredger');
    expect(a.pending()).toEqual(['weather:frost']);
    a.check(at(2, 'rain', 'anchor', 'dredger'));
    card()!.click();
    // Frost is gone: its card never shows under rain. The Rain that is on now gets the battle's
    // one weather card (pace17; onboard13 held it to the first card), and Frost coming back after
    // it waits for a later battle: never a weather card every turn (audit #9).
    a.check(at(2, 'rain', 'anchor', 'dredger'));
    expect(card()?.dataset.kinds).toBe('weather:rain');
    expect(a.pending()).not.toContain('weather:frost');
    card()!.click();
    a.check(at(3, 'frost', 'anchor', 'dredger'));
    expect(card()).toBeNull();
    expect(a.kinds()).not.toContain('weather:frost');
    a.dispose();
  });

  it('a weather already played under is never "new" again, this battle or the next (flow15)', () => {
    const st = store();
    const card = () => document.querySelector<HTMLElement>('[data-testid="intro-card"]');
    const at = (turn: number, weather: string, ...defs: string[]) => {
      const s = weathered(weather, ...defs);
      (s.battle as unknown as { turn: number }).turn = turn;
      return s;
    };
    // A boss card opens the battle, so the rain under it is told by the chip, not a card.
    const a = createIntros({ doc: document, store: st });
    a.check(at(1, 'frost', 'wren', 'dredger'));
    card()!.click();
    a.check(at(2, 'rain', 'wren', 'dredger'));
    a.check(at(3, 'rain', 'wren', 'dredger'));
    a.check(at(4, 'frost', 'wren', 'dredger'));
    expect(card()).toBeNull();
    a.dispose();
    // The next battle opens under rain: the player has had a whole battle of it. No card.
    const b = createIntros({ doc: document, store: st });
    b.check(at(1, 'rain', 'wren', 'beetle'));
    expect(b.kinds()).not.toContain('weather:rain');
    b.dispose();
  });

  it('never shows a card over the result: a won or lost battle closes and drops them (uxa11y #1)', () => {
    const st = store();
    const a = createIntros({ doc: document, store: st });
    const card = () => document.querySelector<HTMLElement>('[data-testid="intro-card"]');
    const at = (turn: number, phase: string, weather: string, ...defs: string[]) => {
      const s = weathered(weather, ...defs);
      Object.assign(s.battle as object, { turn, phase });
      return s;
    };
    // A boss and its weather are up, the spitter queued behind; then the battle is lost.
    a.check(at(1, 'player', 'gust', 'anchor', 'spitter'));
    expect(card()?.dataset.kinds).toBe('anchor weather:gust');
    expect(a.pending()).toContain('spitter');
    a.check(at(1, 'lost', 'gust', 'anchor', 'spitter'));
    expect(card()).toBeNull();
    expect(a.open()).toBe(false);
    expect(a.pending()).toEqual([]);
    // A later check of the over state shows nothing either.
    a.check(at(2, 'lost', 'rain', 'anchor', 'spitter'));
    expect(card()).toBeNull();
    a.dispose();
    // The kinds never shown stay due for the next battle.
    expect(st.get().seen).toEqual(['anchor', 'weather:gust']);
    const b = createIntros({ doc: document, store: st });
    b.check(at(1, 'player', 'gust', 'spitter'));
    expect(card()?.dataset.kind).toBe('spitter');
    b.dispose();
  });

  it('says ahead of time whether a check would open a card, so the battle can hold the first tap (final5)', () => {
    const a = createIntros({ doc: document, store: store() });
    const card = () => document.querySelector<HTMLElement>('[data-testid="intro-card"]');
    const onTurn = (turn: number, ...defs: string[]) => {
      const s = board(...defs);
      (s.battle as unknown as { turn: number; phase: string }).turn = turn;
      (s.battle as unknown as { turn: number; phase: string }).phase = 'player';
      return s;
    };
    // A new kind on the board: a card is coming, and asking does not open or queue it.
    expect(a.wouldShow(onTurn(1, 'wren', 'beetle', 'spitter'))).toBe(true);
    expect(card()).toBeNull();
    expect(a.pending()).toEqual([]);
    a.check(onTurn(1, 'wren', 'beetle', 'spitter'));
    expect(card()?.dataset.kinds).toBe('beetle spitter');
    // A card is up: nothing more is coming over it.
    expect(a.wouldShow(onTurn(1, 'wren', 'beetle', 'spitter'))).toBe(false);
    card()!.click();
    // This turn's cards are done.
    expect(a.wouldShow(onTurn(1, 'wren', 'beetle', 'spitter', 'shellback'))).toBe(false);
    expect(a.wouldShow(onTurn(2, 'wren', 'beetle', 'spitter', 'shellback'))).toBe(true);
    a.check(onTurn(2, 'wren', 'beetle', 'spitter', 'shellback'));
    card()!.click();
    // Everything seen: no card is coming, so the board never waits for one.
    expect(a.wouldShow(onTurn(3, 'wren', 'beetle', 'spitter'))).toBe(false);
    // A queued kind that has left the board is not coming either.
    const b = createIntros({ doc: document, store: store() });
    b.check(onTurn(1, 'beetle', 'spitter', 'shellback'));
    card()!.click();
    expect(b.wouldShow(onTurn(2, 'beetle'))).toBe(false);
    // Won or lost: never.
    const c = createIntros({ doc: document, store: store() });
    const won = onTurn(1, 'beetle');
    (won.battle as unknown as { phase: string }).phase = 'won';
    expect(c.wouldShow(won)).toBe(false);
    a.dispose();
    b.dispose();
    c.dispose();
  });

  it('swallows a tap that lands as the card pops in, or whose press began off the card (intro9)', () => {
    let done = 0;
    const h = showIntroCard(['dredger', 'weather:rain'], { onDone: () => done++ })!;
    const click = (detail: number) =>
      h.el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
    // A finger that went down on the board before the card was there: its click is not "Got it".
    click(1);
    expect(done).toBe(0);
    // A press on the card while it is still popping in does not count either.
    h.el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    click(1);
    expect(done).toBe(0);
    // Enter for the board as the card arrives does not close it.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(done).toBe(0);
    // A screen reader's (synthetic) click always does.
    click(0);
    expect(done).toBe(1);
  });

  it('closes on a real tap once the card has settled (intro9)', async () => {
    let done = 0;
    const h = showIntroCard('beetle', { onDone: () => done++ })!;
    await new Promise((r) => setTimeout(r, INTRO_GUARD_MS + 30));
    h.el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    h.el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(done).toBe(1);
  });

  it('a held kind waits while the weather opens at the turn start; released, it comes next turn (polish9)', () => {
    const a = createIntros({ doc: document, store: store() });
    const card = () => document.querySelector<HTMLElement>('[data-testid="intro-card"]');
    const at = (turn: number) => {
      const s = weathered('rain', 'wren', 'beetle');
      (s.battle as unknown as { turn: number; phase: string }).turn = turn;
      (s.battle as unknown as { turn: number; phase: string }).phase = 'player';
      return s;
    };
    // The taught battle's hands-on lesson: Drowned cards wait, the weather's does not.
    a.hold((k) => !k.startsWith('weather:'));
    expect(a.wouldShow(at(1))).toBe(true);
    a.check(at(1));
    expect(card()?.dataset.kind).toBe('weather:rain');
    card()!.click();
    // The beetle is held: no second card follows the weather's "Got it".
    expect(card()).toBeNull();
    expect(a.pending()).toEqual(['beetle']);
    expect(a.wouldShow(at(1))).toBe(false);
    // The lesson is done (released) mid-turn: a card already showed this turn, so it waits for turn 2.
    a.hold(null);
    a.check(at(1));
    expect(card()).toBeNull();
    expect(a.wouldShow(at(2))).toBe(true);
    a.check(at(2));
    expect(card()?.dataset.kind).toBe('beetle');
    a.dispose();
  });

  it('reports the kind of the card that is up', () => {
    const a = createIntros({ doc: document, store: store() });
    expect(a.current()).toBeNull();
    a.check(weathered('rain'));
    expect(a.current()).toBe('weather:rain');
    a.dispose();
  });
});

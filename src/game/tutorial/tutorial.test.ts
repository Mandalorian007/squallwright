// The tutorial on real Millrace: the real rules and content, a stand-in for the battle scene
// that mirrors selection and preview into `step`, and a plausible first player's line.

import { createSaveStore, MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../../content';
import { intentTiles as rulesIntentTiles } from '../../rules/drowned';
import { createRules } from '../../rules/index';
import { createRng } from '../../rules/rng';
import type { AbilityId, Action, GameEvent, GameState, Unit, UnitId } from '../../rules/types';
import { chooseBotAction } from '../controller/bot';
import {
  CUE_TEXT,
  createTutorial,
  intentTiles,
  isProgress,
  loadProgress,
  resetProgress,
  saveProgress,
  type Tutorial,
  type TutorialCue,
  type TutorialProgress,
  type TutorialUi,
  tutorialStoreOptions,
} from './index';

const content = loadContent();
const rules = createRules(content);

/** A stand-in for the battle scene: dispatches through the rules and mirrors its UI into `step`. */
function harness(tutorial: Tutorial, map = 'millrace', seed = 'tut') {
  let state: GameState = {
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, map, { seed })),
  };
  let ui: TutorialUi = { selection: { unit: null, ability: null }, preview: null };
  /** Every distinct cue that came up, in order (a cue staying up is listed once). */
  const shown: string[] = [];
  let current: TutorialCue | null = null;
  const feed = (events: readonly GameEvent[]) => {
    const cue = tutorial.step(state, events, ui);
    // `step` hands back one cue or none: never two. A new object means a new cue.
    if (cue && cue !== current) shown.push(cue.id);
    if (cue && current && cue !== current) expect(cue.id).not.toBe(current.id);
    current = cue;
    expect(tutorial.active).toBe(cue);
    return cue;
  };
  return {
    get state() {
      return state;
    },
    shown,
    start: () => feed([]),
    dispatch(action: Action): TutorialCue | null {
      const r = rules.applyAction(state, action);
      state = r.state;
      ui = { selection: { unit: ui.selection.unit, ability: null }, preview: null };
      return feed(r.events);
    },
    select(unit: UnitId | null) {
      ui = { selection: { unit, ability: null }, preview: null };
      return feed([]);
    },
    choose(ability: AbilityId) {
      ui = { selection: { unit: ui.selection.unit, ability }, preview: null };
      return feed([]);
    },
    aim(x: number, y: number) {
      const unit = ui.selection.unit as UnitId;
      const ability = ui.selection.ability as AbilityId;
      ui = { ...ui, preview: rules.previewAction(state, { type: 'ability', unit, ability, x, y }) };
      return feed([]);
    },
    /** Aim, then confirm on the same tile (the scene's two taps). */
    cast(unit: UnitId, ability: AbilityId, x: number, y: number) {
      this.select(unit);
      this.choose(ability);
      this.aim(x, y);
      return this.dispatch({ type: 'ability', unit, ability, x, y });
    },
    tap() {
      const cue = tutorial.tap();
      if (cue && cue !== current) shown.push(cue.id);
      current = cue;
      return cue;
    },
  };
}

type H = ReturnType<typeof harness>;

/** Into the player's turn: a deploy phase (pre-D-032 rules) is confirmed; auto-deploy skips it. */
function begin(h: H) {
  const first = h.start();
  if (h.state.battle?.phase === 'deploy') return h.dispatch({ type: 'confirmDeploy' });
  return first;
}

/**
 * Turn 1 of Millrace (seed 'tut'), as a first player might: Hesper steps aside, Osric wades to the
 * race and blows the beetle in it back onto the one at the mill, Wren bolts the race, which
 * chains through both, and the turn ends.
 */
function playTurnOne(h: H, opts: { readNotes: boolean }) {
  const ids: (string | undefined)[] = [];
  ids.push(begin(h)?.id);
  ids.push(h.select('hesper')?.id);
  ids.push(h.dispatch({ type: 'move', unit: 'hesper', x: 4, y: 6 })?.id);
  ids.push(h.select('osric')?.id);
  ids.push(h.dispatch({ type: 'move', unit: 'osric', x: 2, y: 4 })?.id);
  ids.push(h.choose('gust')?.id);
  ids.push(h.aim(2, 3)?.id);
  ids.push(h.dispatch({ type: 'ability', unit: 'osric', ability: 'gust', x: 2, y: 3 })?.id);
  if (opts.readNotes) ids.push(h.tap()?.id);
  ids.push(h.select('wren')?.id);
  ids.push(h.dispatch({ type: 'move', unit: 'wren', x: 1, y: 4 })?.id);
  ids.push(h.choose('bolt')?.id);
  ids.push(h.aim(1, 2)?.id);
  ids.push(h.dispatch({ type: 'ability', unit: 'wren', ability: 'bolt', x: 1, y: 2 })?.id);
  ids.push(h.select(null)?.id);
  ids.push(h.dispatch({ type: 'endTurn' })?.id);
  return ids;
}

/** Let the seeded bot finish the battle, feeding every dispatch to the tutorial. */
function playOut(h: H, seed = 'tut-bot') {
  const rng = createRng(seed);
  for (
    let i = 0;
    i < 400 && h.state.battle?.phase !== 'won' && h.state.battle?.phase !== 'lost';
    i++
  ) {
    const a = chooseBotAction(rules, h.state, rng);
    if (!a) break;
    if (a.type === 'ability') h.cast(a.unit, a.ability, a.x, a.y);
    else h.dispatch(a);
  }
}

describe('tutorial on Millrace (D-032: five cues)', () => {
  it('teaches the five cues in order, one line at a time', () => {
    const h = harness(createTutorial());
    playTurnOne(h, { readNotes: true });
    expect(h.shown).toEqual(['select', 'move', 'ability', 'intents', 'endTurn']);
    expect(h.state.battle?.turn).toBe(2);
  });

  it('says each line in a few warm words, naming Hint and Undo once', () => {
    const lines = Object.values(CUE_TEXT);
    expect(lines).toHaveLength(5);
    for (const l of lines) {
      expect(l.split(/\s+/).length).toBeLessThanOrEqual(12);
      expect(l.length).toBeLessThanOrEqual(75);
      expect(l).not.toMatch(/glass|almanac|telegraph|deploy|begin/i);
    }
    expect(lines.filter((l) => /\bHint\b/.test(l))).toHaveLength(1);
    expect(lines.filter((l) => /\bUndo\b/.test(l))).toHaveLength(1);
  });

  it('points at the right things', () => {
    const h = harness(createTutorial());
    expect(begin(h)).toMatchObject({ id: 'select', dismiss: 'onAction' });
    expect(h.select('wren')).toMatchObject({ id: 'move', highlight: { unit: 'wren' } });
    h.dispatch({ type: 'move', unit: 'wren', x: 1, y: 4 });
    // The battle scene's settle() selects Bolt for a moved Wren: the line asks for a target and
    // stays up through the preview, until the bolt lands.
    expect(h.choose('bolt')).toMatchObject({
      id: 'ability',
      highlight: { unit: 'wren', hudPart: 'abilities' },
    });
    expect(h.aim(1, 2)?.id).toBe('ability');
    const intents = h.dispatch({ type: 'ability', unit: 'wren', ability: 'bolt', x: 1, y: 2 });
    expect(intents?.id).toBe('intents');
    expect(intents?.highlight?.tiles?.length).toBeGreaterThan(0);
  });

  it('never repeats a cue, holds at most one, and goes quiet once Millrace is finished', () => {
    const saved: TutorialProgress[] = [];
    const t = createTutorial(undefined, { onProgress: (p) => saved.push(p) });
    const h = harness(t);
    playTurnOne(h, { readNotes: true });
    playOut(h);
    expect(h.state.battle?.phase).toBe('won');
    expect(new Set(h.shown).size).toBe(h.shown.length);
    expect(t.finished).toBe(true);
    expect(t.active).toBeNull();
    const last = saved[saved.length - 1] as TutorialProgress;
    expect(last.finished).toBe(true);
    expect(isProgress(last)).toBe(true);

    // A second Millrace with that progress: not a word.
    const again = harness(createTutorial(undefined, { progress: last }), 'millrace', 'second');
    expect(playTurnOne(again, { readNotes: false }).every((id) => id === undefined)).toBe(true);
    expect(again.shown).toEqual([]);
  });

  it('says it has taught once the last cue is gone, before the battle ends (refine3 #7)', () => {
    const t = createTutorial();
    const h = harness(t);
    expect(t.taught).toBe(false);
    begin(h);
    expect(t.taught).toBe(false);
    playTurnOne(h, { readNotes: true });
    // Turn 2: every cue has had its line and none is up, so the battle's own cards may show.
    expect(h.state.battle?.turn).toBe(2);
    expect(t.active).toBeNull();
    expect(t.finished).toBe(false);
    expect(t.taught).toBe(true);
  });

  it('lets a player who never taps the notes play on', () => {
    const h = harness(createTutorial());
    playTurnOne(h, { readNotes: false });
    expect(new Set(h.shown).size).toBe(h.shown.length);
    expect(h.shown).toContain('intents');
  });

  it('resumes mid-battle without repeating, through the engine save store', () => {
    const storage = new MemoryStorage();
    const open = () =>
      createSaveStore<TutorialProgress>({
        ...tutorialStoreOptions(),
        storage,
        debounceMs: 0,
        autoFlush: false,
      });
    const store = open();
    const t = createTutorial(undefined, {
      progress: loadProgress(store),
      onProgress: (p) => saveProgress(store, p),
    });
    const h = harness(t);
    begin(h);
    h.select('wren'); // select done, move up
    store.flush();

    // The page reloads: the move line was on screen, so it counts as seen.
    const reopened = open();
    expect(loadProgress(reopened).seen).toEqual(['select', 'move']);
    const t2 = createTutorial(undefined, { progress: loadProgress(reopened) });
    expect(t2.step(h.state, [])).toBeNull();

    resetProgress(reopened);
    expect(loadProgress(open())).toEqual({ version: 1, seen: [], finished: false });
  });

  it('reset plays the cues again', () => {
    const t = createTutorial(undefined, { progress: { version: 1, seen: [], finished: true } });
    const h = harness(t);
    expect(begin(h)).toBeNull();
    t.reset();
    expect(t.finished).toBe(false);
    expect(h.select(null)?.id).toBe('select');
  });

  it('stays silent on every other map, and on unreadable saves starts fresh', () => {
    const h = harness(createTutorial(), 'reedbeds', 'x');
    expect(begin(h)).toBeNull();
    expect(loadProgress({ get: () => ({ junk: true }), set: () => true })).toEqual({
      version: 1,
      seen: [],
      finished: false,
    });
    expect(
      loadProgress({
        get: () => {
          throw new Error('denied');
        },
        set: () => false,
      }).seen,
    ).toEqual([]);
  });

  it('finishes bot games on other seeds with no cue repeated', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const t = createTutorial();
      const h = harness(t, 'millrace', seed);
      begin(h);
      playOut(h, `bot-${seed}`);
      expect(new Set(h.shown).size).toBe(h.shown.length);
      expect(h.shown[0]).toBe('select');
      // Only a win finishes it (D-030a): a lost teaching battle is played again, still taught.
      expect(t.finished).toBe(h.state.battle?.phase === 'won');
    }
  });

  it('a lost Millrace does not finish the tutorial', () => {
    const saved: TutorialProgress[] = [];
    const t = createTutorial(undefined, { onProgress: (p) => saved.push(p) });
    const h = harness(t);
    begin(h);
    // End every turn untouched until the battle is lost (or, with casual numbers, won).
    for (let i = 0; i < 20 && h.state.battle?.phase === 'player'; i++)
      h.dispatch({ type: 'endTurn' });
    if (h.state.battle?.phase !== 'lost') return;
    expect(t.finished).toBe(false);
    expect(t.active).toBeNull();
    expect(saved.every((p) => !p.finished)).toBe(true);
  });
});

describe('intent tiles come from the rules', () => {
  /** Millrace once the wrights are placed: the Drowned have telegraphed. */
  const battle = () => {
    const start = rules.newBattle(setupForMap(content, 'millrace', { seed: 'tut' }));
    if (start.phase !== 'deploy') return start;
    const s = rules.applyAction(
      { version: 1, run: null, battle: start },
      { type: 'confirmDeploy' },
    );
    return s.state.battle!;
  };

  it('a two-tile boss throws its line from the edge it faces, both ways when it says so', () => {
    const b = battle();
    const boss: Unit = { ...b.units.find((u) => u.side === 'drowned')!, x: 3, y: 3, size: 2 };
    boss.intent = { kind: 'line', dir: 'E', length: 2, damage: 1, dig: false, drag: 1, both: true };
    // East from the right edge (x 4), west from the left edge (x 3), along the top row.
    expect(intentTiles(b, boss)).toEqual([
      { x: 5, y: 3 },
      { x: 6, y: 3 },
      { x: 2, y: 3 },
      { x: 1, y: 3 },
    ]);
  });

  it('matches the tiles the rules attack with, for every Drowned on the board', () => {
    const b = battle();
    const drowned = b.units.filter((u) => u.side === 'drowned' && u.intent);
    expect(drowned.length).toBeGreaterThan(0);
    for (const u of drowned) {
      const ctx = { c: content, s: b, ev: [] };
      expect(intentTiles(b, u)).toEqual(rulesIntentTiles(ctx, u.intent!, u, u));
    }
  });

  it('keeps off-board tiles out', () => {
    const b = battle();
    const u: Unit = { ...b.units.find((x) => x.side === 'drowned')!, x: 0, y: 0 };
    u.intent = { kind: 'melee', dx: -1, dy: 0, damage: 1 };
    expect(intentTiles(b, u)).toEqual([]);
  });
});

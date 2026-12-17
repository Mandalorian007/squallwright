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

/**
 * Turn 1 of Millrace (seed 'tut'), as a first player might: read the notes, then Hesper steps
 * aside, Osric wades to the race and blows the beetle in it back onto the one at the mill, Wren
 * stands on the spawn mark and bolts the race, which chains through both, and the turn ends with
 * the mill unhit (D-030a: turn 1 threatens that one house only).
 */
function playTurnOne(h: H, opts: { readNotes: boolean }) {
  const ids: (string | undefined)[] = [];
  ids.push(h.start()?.id);
  ids.push(h.dispatch({ type: 'confirmDeploy' })?.id);
  if (opts.readNotes) for (let i = 0; i < 4; i++) ids.push(h.tap()?.id);
  ids.push(h.select('hesper')?.id);
  ids.push(h.dispatch({ type: 'move', unit: 'hesper', x: 4, y: 6 })?.id);
  ids.push(h.select('osric')?.id);
  ids.push(h.dispatch({ type: 'move', unit: 'osric', x: 2, y: 4 })?.id);
  ids.push(h.choose('gust')?.id);
  ids.push(h.aim(2, 3)?.id);
  ids.push(h.dispatch({ type: 'ability', unit: 'osric', ability: 'gust', x: 2, y: 3 })?.id);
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

describe('tutorial on Millrace', () => {
  it('teaches turn one in order, one line at a time', () => {
    const t = createTutorial();
    const h = harness(t);
    const ids = playTurnOne(h, { readNotes: true });
    expect(h.shown).toEqual([
      'deploy',
      'intents',
      'glass',
      'almanac',
      'spawns',
      'select',
      'move',
      'ability',
      'preview',
      'push',
      'chain',
      'endTurn',
      'blocked',
    ]);
    // Each step's answer: the deploy note, the four notes tapped through, then the instructions.
    expect(ids).toEqual([
      'deploy',
      'intents',
      'glass',
      'almanac',
      'spawns',
      'select',
      'move', // Hesper chosen
      'ability', // Hesper moved
      undefined, // Osric chosen instead: Hesper's prompt goes, and Osric has not moved
      undefined, // Osric wades into the race
      undefined,
      'preview', // Gust aimed: the real preview is on the board
      'push', // the gust happened: arrows and the chasm
      'push', // still up while Wren is chosen (a note goes on tap or the next action)
      undefined,
      undefined,
      'chain', // the bolt is aimed into the race
      'endTurn', // everyone has acted or moved
      'endTurn',
      'blocked', // the turn played out: Wren held the mark
    ]);
    expect(h.state.battle?.turn).toBe(2);
    // Beetles have 3 HP (squad8): the chain sinks one, the other is left wounded.
    expect(h.state.battle?.stats.kills).toBe(1);
  });

  it('points at the right things', () => {
    const t = createTutorial();
    const h = harness(t);
    const deploy = h.start();
    expect(deploy?.highlight?.tiles).toHaveLength(6);
    const intents = h.dispatch({ type: 'confirmDeploy' });
    // The beetle wading at the mill, and every tile the Drowned will hit: the mill is the one
    // house in reach on turn 1 (D-030a); the farm's beetle starts in the far corner.
    expect(intents?.highlight).toEqual({
      unit: 'd1',
      tiles: [
        { x: 3, y: 2 },
        { x: 5, y: 1 },
        { x: 2, y: 4 },
      ],
    });
    expect(h.tap()?.highlight?.hudPart).toBe('glass');
    const almanac = h.tap();
    expect(almanac?.highlight?.hudPart).toBe('almanac');
    expect(almanac?.highlight?.tiles?.every((c) => c.x === 5)).toBe(true); // rain on column 5
    expect(h.tap()?.highlight?.tiles).toEqual([
      { x: 6, y: 2 },
      { x: 1, y: 4 },
    ]);
    expect(h.tap()).toMatchObject({
      id: 'select',
      dismiss: 'onAction',
      highlight: { unit: 'wren' },
    });
  });

  it('never repeats a cue, holds at most one, and goes quiet once Millrace is finished', () => {
    const saved: TutorialProgress[] = [];
    const t = createTutorial(undefined, { onProgress: (p) => saved.push(p) });
    const h = harness(t);
    playTurnOne(h, { readNotes: true });
    h.tap();
    playOut(h);
    expect(h.state.battle?.phase).toBe('won');
    expect(new Set(h.shown).size).toBe(h.shown.length);
    expect(h.shown).toContain('forecast');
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

  it('lets a player who never taps the notes play on', () => {
    const h = harness(createTutorial());
    playTurnOne(h, { readNotes: false });
    // Notes give way to the next dispatched action; selecting before the prompt counts as learned.
    expect(h.shown.slice(0, 3)).toEqual(['deploy', 'intents', 'glass']);
    expect(new Set(h.shown).size).toBe(h.shown.length);
    expect(h.shown).not.toContain('select');
  });

  it("asks for a target when the scene picks a moved wright's lone ability itself", () => {
    const h = harness(createTutorial());
    h.start();
    h.dispatch({ type: 'confirmDeploy' });
    for (let i = 0; i < 4; i++) h.tap();
    expect(h.select('wren')?.id).toBe('move');
    h.dispatch({ type: 'move', unit: 'wren', x: 1, y: 4 });
    // The battle scene's settle() selects Bolt for a moved Wren: no ability tap needed.
    expect(h.choose('bolt')).toMatchObject({ id: 'ability', highlight: { unit: 'wren' } });
    expect(h.aim(1, 2)?.id).toBe('preview');
  });

  it('warns when a preview would hurt a wright', () => {
    const t = createTutorial();
    const h = harness(t);
    h.start();
    // Hesper deploys by the race (the default puts her a row back): she swaps with Osric.
    h.dispatch({ type: 'deploy', unit: 'hesper', x: 4, y: 5 });
    h.dispatch({ type: 'confirmDeploy' });
    for (let i = 0; i < 4; i++) h.tap();
    h.select('hesper');
    h.dispatch({ type: 'move', unit: 'hesper', x: 4, y: 3 }); // wading into the race
    h.select('wren');
    h.choose('bolt');
    const cue = h.aim(2, 2);
    expect(cue?.id).toBe('preview');
    expect(h.dispatch({ type: 'ability', unit: 'wren', ability: 'bolt', x: 2, y: 2 })?.id).toBe(
      'chain',
    );
    expect(h.tap()).toMatchObject({ id: 'friendlyFire', highlight: { unit: 'hesper' } });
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
    h.start();
    h.dispatch({ type: 'confirmDeploy' });
    h.tap(); // intents read, glass up
    store.flush();

    // The page reloads: the glass note was on screen, so it counts as seen.
    const reopened = open();
    expect(loadProgress(reopened).seen).toEqual(['deploy', 'intents', 'glass']);
    const t2 = createTutorial(undefined, { progress: loadProgress(reopened) });
    expect(t2.step(h.state, [])?.id).toBe('almanac');

    resetProgress(reopened);
    expect(loadProgress(open())).toEqual({ version: 1, seen: [], finished: false });
  });

  it('reset plays the cues again', () => {
    const t = createTutorial(undefined, { progress: { version: 1, seen: [], finished: true } });
    const h = harness(t);
    expect(h.start()).toBeNull();
    t.reset();
    expect(t.finished).toBe(false);
    expect(h.start()?.id).toBe('deploy');
  });

  it('stays silent on every other map, and on unreadable saves starts fresh', () => {
    const h = harness(createTutorial(), 'reedbeds', 'x');
    expect(h.start()).toBeNull();
    expect(h.dispatch({ type: 'confirmDeploy' })).toBeNull();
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
      h.start();
      playOut(h, `bot-${seed}`);
      expect(new Set(h.shown).size).toBe(h.shown.length);
      expect(h.shown[0]).toBe('deploy');
      // Only a win finishes it (D-030a): a lost teaching battle is played again, still taught.
      expect(t.finished).toBe(h.state.battle?.phase === 'won');
    }
  });

  it('a lost Millrace does not finish the tutorial: the retried battle is taught again', () => {
    const saved: TutorialProgress[] = [];
    const t = createTutorial(undefined, { onProgress: (p) => saved.push(p) });
    const h = harness(t);
    h.start();
    h.dispatch({ type: 'confirmDeploy' });
    // End every turn untouched until the glass runs out.
    for (let i = 0; i < 20 && h.state.battle?.phase === 'player'; i++)
      h.dispatch({ type: 'endTurn' });
    expect(h.state.battle?.phase).toBe('lost');
    expect(t.finished).toBe(false);
    expect(t.active).toBeNull();
    expect(saved.every((p) => !p.finished)).toBe(true);
    // The retry: a fresh Millrace with that progress still opens on the deploy note.
    const progress = t.progress();
    expect(progress.finished).toBe(false);
    const again = harness(createTutorial(undefined, { progress }), 'millrace', 'tut');
    expect(again.start()?.id ?? null).toBe(progress.seen.includes('deploy') ? null : 'deploy');
  });
});

describe('intent tiles come from the rules', () => {
  /** Millrace once the wrights are placed: the Drowned have telegraphed. */
  const battle = () => {
    const start = rules.newBattle(setupForMap(content, 'millrace', { seed: 'tut' }));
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

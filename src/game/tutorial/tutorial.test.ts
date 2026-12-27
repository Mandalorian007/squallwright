// The tutorial on real Millrace: the real rules and content, a stand-in for the battle scene
// that mirrors selection and preview into `step`, and a plausible first player's line.

import { createSaveStore, MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../../content';
import { type CopyKey, t as copy } from '../../content/copy';
import { escapeRe } from '../../content/testing';
import { autoDeployActions } from '../../rules/battle';
import { intentTiles as rulesIntentTiles } from '../../rules/drowned';
import { createRules } from '../../rules/index';
import { createRng } from '../../rules/rng';
import type {
  AbilityId,
  Action,
  GameEvent,
  GameState,
  Unit,
  UnitId,
  WrightId,
} from '../../rules/types';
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
function harness(
  tutorial: Tutorial,
  map = 'millrace',
  seed = 'tut',
  // roster16: Millrace is the tutorial run's first battle, which Wren fights alone.
  roster: readonly WrightId[] | undefined = map === 'millrace' ? ['wren'] : undefined,
) {
  let state: GameState = {
    version: 1,
    run: null,
    battle: rules.newBattle({
      ...setupForMap(content, map, { seed }),
      ...(roster ? { roster } : {}),
    }),
  };
  let ui: TutorialUi = { selection: { unit: null, ability: null }, preview: null };
  /** Every distinct cue that came up, in order (a cue staying up is listed once). */
  const shown: string[] = [];
  let current: TutorialCue | null = null;
  const feed = (events: readonly GameEvent[]) => {
    const cue = tutorial.step(state, events, ui);
    // `step` hands back one cue or none: never two. A new object means a new cue, or (tidy18)
    // the same practice line moved on a step once its hero is picked.
    const restep = !!cue && !!current && cue.id === current.id && cue.step !== current.step;
    if (cue && cue !== current && !restep) shown.push(cue.id);
    if (cue && current && cue !== current && !restep) expect(cue.id).not.toBe(current.id);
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
    /** The scene's auto-deploy (D-032): the wrights placed as a real battle places them. */
    deploy(): TutorialCue | null {
      let cue: TutorialCue | null = null;
      for (const a of state.battle ? autoDeployActions(state.battle) : []) cue = this.dispatch(a);
      return cue;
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
  let cue = h.start();
  if (h.state.battle?.phase === 'deploy') cue = h.dispatch({ type: 'confirmDeploy' });
  // calm16 (R-10.1b): the calm opening turn teaches nothing but a practice target's line
  // (pace17, R-10.1c); the Drowned rise as it ends.
  if (h.state.battle?.calm) {
    expect(cue === null || cue.id.endsWith('Practice') || cue.id === 'boardNote').toBe(true);
    cue = h.dispatch({ type: 'endTurn' });
  }
  return cue;
}

/**
 * Turn 1 of Millrace (seed 'tut'), as a first player might (roster16: Wren alone). A beetle wades
 * into the race toward the mill; Wren steps up and bolts the race, which zaps it through the
 * water, and the turn ends.
 */
function playTurnOne(h: H, opts: { readNotes: boolean }) {
  const ids: (string | undefined)[] = [];
  ids.push(begin(h)?.id);
  if (opts.readNotes) ids.push(h.tap()?.id);
  ids.push(h.select('wren')?.id);
  ids.push(h.dispatch({ type: 'move', unit: 'wren', x: 2, y: 4 })?.id);
  ids.push(h.choose('bolt')?.id);
  ids.push(h.aim(2, 2)?.id);
  ids.push(h.dispatch({ type: 'ability', unit: 'wren', ability: 'bolt', x: 2, y: 2 })?.id);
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

describe('tutorial on Millrace (D-032: five cues; onboard13: red badges first)', () => {
  it('teaches the cues in order, one line at a time', () => {
    const h = harness(createTutorial());
    playTurnOne(h, { readNotes: true });
    // onboard13 (audit #15): the red badges are read before the first action. roster16: Wren is
    // alone, so tapping the note brings up "Tap Wren", then her move, Bolt and End turn.
    expect(h.shown).toEqual(['intents', 'select', 'move', 'ability', 'endTurn']);
    // calm16: turn 1 is the calm opening (R-10.1b), so the lesson's turn is turn 2.
    expect(h.state.battle?.turn).toBe(3);
  });

  it('says each line in a few warm words, naming Hint and Undo once', () => {
    const lines = Object.values(CUE_TEXT);
    // Battle 1's five, then Osric's throw (battle 2) and Hesper's lance (battle 3), two each,
    // and pace17's calm-turn three: each hero's practice and battle 2's ice-and-rock note.
    expect(lines).toHaveLength(12);
    for (const l of lines) {
      // flow15: ten words at most, present tense, naming only what is on screen.
      expect(l.split(/\s+/).length).toBeLessThanOrEqual(10);
      expect(l.length).toBeLessThanOrEqual(75);
      expect(l).not.toMatch(/glass|almanac|telegraph|deploy|begin/i);
    }
    // The buttons by their own labels.
    const word = (key: CopyKey) => new RegExp(`\\b${escapeRe(copy(key))}\\b`);
    expect(lines.filter((l) => word('words.hint.label').test(l))).toHaveLength(1);
    expect(lines.filter((l) => word('words.undo.label').test(l))).toHaveLength(1);
  });

  it('points at the right things', () => {
    const h = harness(createTutorial());
    // The red-badge line comes first and points at one real threat, its tiles only.
    const first = begin(h);
    expect(first).toMatchObject({ id: 'intents', dismiss: 'onTap' });
    expect(first?.highlight?.tiles?.length).toBeGreaterThan(0);
    expect(h.tap()).toMatchObject({
      id: 'select',
      dismiss: 'onAction',
      highlight: { unit: 'wren' },
    });
    expect(h.tap()?.id).toBe('select');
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
    expect(intents?.id).not.toBe('intents');
  });

  it('a selection closes the red-badge note: a tap on a hero is never swallowed (onboard13)', () => {
    const h = harness(createTutorial());
    expect(begin(h)?.id).toBe('intents');
    expect(h.select('wren')?.id).toBe('move');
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

    // The next battle with that progress (roster16: Sluice, where Osric joins): none of battle
    // 1's lines, only Osric's throw (onboard13).
    const again = harness(createTutorial(undefined, { progress: last }), 'sluice', 'second', [
      'wren',
      'osric',
    ]);
    begin(again);
    again.select('osric');
    expect(again.shown.length).toBeGreaterThan(0);
    // pace17: plus the calm turn's practice throw (R-10.1c).
    expect(
      again.shown.every((id) =>
        ['boardNote', 'throwPractice', 'throwPick', 'throwAim'].includes(id),
      ),
    ).toBe(true);
  });

  it('says it has taught once the last cue is gone, before the battle ends (refine3 #7)', () => {
    const t = createTutorial();
    const h = harness(t);
    expect(t.taught).toBe(false);
    begin(h);
    expect(t.taught).toBe(false);
    playTurnOne(h, { readNotes: true });
    // Turn 3 (after the calm opening and the lesson's turn): every cue has had its line and none
    // is up, so the battle's own cards may show.
    expect(h.state.battle?.turn).toBe(3);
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
    expect(loadProgress(reopened).seen).toEqual(['intents', 'select', 'move']);
    const t2 = createTutorial(undefined, { progress: loadProgress(reopened) });
    expect(t2.step(h.state, [])).toBeNull();

    resetProgress(reopened);
    expect(loadProgress(open())).toEqual({ version: 1, seen: [], finished: false });
  });

  it('reset plays the cues again', () => {
    const t = createTutorial(undefined, { progress: { version: 1, seen: [], finished: true } });
    const h = harness(t, 'millrace', 'tut', ['wren', 'osric']);
    // Battle 1 is done: a battle with Osric in it teaches his throw, not battle 1's lines.
    expect(begin(h)?.id).toBe('throwPick');
    t.reset();
    expect(t.finished).toBe(false);
    expect(h.select(null)?.id).toBe('intents');
  });

  it('teaches one new hero a battle: throw in battle 2, lance in battle 3, then quiet (onboard13)', () => {
    const done = ['intents', 'select', 'move', 'ability', 'endTurn'];
    // Battle 2 (any map): Osric.
    const t2 = createTutorial(undefined, { progress: { version: 1, seen: done, finished: true } });
    const h2 = harness(t2, 'reedbeds', 'b2');
    expect(begin(h2)).toMatchObject({ id: 'throwPick', highlight: { unit: 'osric' } });
    expect(t2.lesson).toBe(2);
    expect(h2.select('osric')).toMatchObject({ id: 'throwAim', highlight: { unit: 'osric' } });
    expect(t2.active?.text).toBe(copy('tutorial.throwAim'));
    // Battle 3: Hesper.
    const seen3 = [...done, 'throwPick', 'throwAim'];
    const t3 = createTutorial(undefined, { progress: { version: 1, seen: seen3, finished: true } });
    const h3 = harness(t3, 'reedbeds', 'b3');
    expect(begin(h3)).toMatchObject({ id: 'lancePick', highlight: { unit: 'hesper' } });
    expect(h3.select('hesper')?.id).toBe('lanceAim');
    expect(t3.active?.text).toBe(copy('tutorial.lanceAim'));
    // Battle 4: unguided.
    const seen4 = [...seen3, 'lancePick', 'lanceAim'];
    const t4 = createTutorial(undefined, { progress: { version: 1, seen: seen4, finished: true } });
    const h4 = harness(t4, 'reedbeds', 'b4');
    expect(begin(h4)).toBeNull();
    expect(t4.lesson).toBe(0);
  });

  it('gives each new hero a calm practice turn on a target that stands still (pace17)', () => {
    const done = ['intents', 'select', 'move', 'ability', 'endTurn'];
    /** A move then a cast by `hero` that sinks a practice beetle and touches no house or wright. */
    const practiceLine = (h: H, hero: UnitId, ability: AbilityId) => {
      const s0 = h.state;
      const moves = rules
        .legalActions(s0)
        .filter((a) => a.type === 'move' && a.unit === hero) as Extract<Action, { type: 'move' }>[];
      for (const mv of [null, ...moves]) {
        const s1 = mv ? rules.applyAction(s0, mv).state : s0;
        for (const a of rules.legalActions(s1)) {
          if (a.type !== 'ability' || a.unit !== hero || a.ability !== ability) continue;
          const ev = rules.applyAction(s1, a).events;
          // kit17: Rime no longer kills a beetle outright: it hits for 2 and freezes it (skips).
          const sank = ev.some(
            (e) =>
              e.type === 'death' ||
              e.type === 'fall' ||
              (ability === 'rime' && e.type === 'freeze'),
          );
          const bad = ev.some(
            (e) =>
              e.type === 'houseHit' ||
              (e.type === 'damage' &&
                s1.battle?.units.find((u) => u.id === e.unit)?.side === 'wright'),
          );
          if (sank && !bad) return { mv, a };
        }
      }
      return null;
    };

    // Battle 2 (Sluice): Osric's throw, on a beetle standing on the ice.
    const t2 = createTutorial(undefined, { progress: { version: 1, seen: done, finished: true } });
    const h2 = harness(t2, 'sluice', 'p2', ['wren', 'osric']);
    let cue = h2.start();
    if (h2.state.battle?.phase === 'deploy') cue = h2.deploy();
    expect(h2.state.battle?.calm).toBe(true);
    const target = h2.state.battle?.units.filter((u) => u.practice) ?? [];
    expect(target.map((u) => [u.def, u.x, u.y])).toEqual([['beetle', 4, 4]]);
    // Only the practice beetle stands; the rest are marks that rise after the calm turn.
    expect(h2.state.battle?.units.filter((u) => u.side === 'drowned')).toHaveLength(1);
    // First the board's ice and rocks, one of each pointed at (casual #9).
    expect(cue?.id).toBe('boardNote');
    expect(cue?.text).toBe(copy('cues.boardNote'));
    expect(cue?.highlight?.tiles).toHaveLength(2);
    // A tap: the practice throw, Osric and the beetle outlined.
    cue = h2.tap();
    expect(cue).toMatchObject({
      id: 'throwPractice',
      highlight: { unit: 'osric', tiles: [{ x: 4, y: 4 }] },
    });
    expect(cue?.text).toBe(copy('cues.throwPractice'));
    // tidy18: picked, the line moves on to the aim step (no `helpsHere` here: in reach) ...
    expect(h2.select('osric')).toMatchObject({
      id: 'throwPractice',
      step: 'aim',
      text: copy('cues.throwAimPractice'),
      highlight: { unit: 'osric', tiles: [{ x: 4, y: 4 }] },
    });
    // ... and back to the practice line when the pick is dropped.
    expect(h2.select(null)).toMatchObject({ id: 'throwPractice', text: cue?.text });
    expect(h2.select(null)?.step).toBeUndefined();
    expect(h2.select('osric')?.id).toBe('throwPractice');
    const line2 = practiceLine(h2, 'osric', 'gust');
    expect(line2).not.toBeNull();
    if (line2?.mv) h2.dispatch(line2.mv);
    const a2 = line2?.a as Extract<Action, { type: 'ability' }>;
    h2.cast(a2.unit, a2.ability, a2.x, a2.y);
    // Thrown: the practice line goes, and nothing else is said on the calm turn.
    expect(h2.state.battle?.units.some((u) => u.practice && u.hp > 0)).toBe(false);
    expect(t2.active).toBeNull();
    expect(h2.select(null)).toBeNull();
    // Turn 2: the throw's own lesson, as before.
    expect(h2.dispatch({ type: 'endTurn' })?.id).toBe('throwPick');

    // Battle 3 (Reedbeds): Hesper's lance, on two beetles in a line.
    const seen3 = [...done, 'throwPick', 'throwAim'];
    const t3 = createTutorial(undefined, { progress: { version: 1, seen: seen3, finished: true } });
    const h3 = harness(t3, 'reedbeds', 'p3');
    cue = h3.start();
    if (h3.state.battle?.phase === 'deploy') cue = h3.deploy();
    expect(cue).toMatchObject({ id: 'lancePractice', highlight: { unit: 'hesper' } });
    expect(cue?.highlight?.tiles).toHaveLength(2);
    const line3 = practiceLine(h3, 'hesper', 'rime');
    expect(line3).not.toBeNull();
    if (line3?.mv) h3.dispatch(line3.mv);
    const a3 = line3?.a as Extract<Action, { type: 'ability' }>;
    h3.cast(a3.unit, a3.ability, a3.x, a3.y);
    expect(t3.active).toBeNull();
    expect(h3.shown).not.toContain('boardNote');
    h3.select(null);
    expect(h3.dispatch({ type: 'endTurn' })?.id).toBe('lancePick');
  });

  it('drops the practice line unseen-through once the calm turn ends (pace17)', () => {
    const done = ['intents', 'select', 'move', 'ability', 'endTurn'];
    const t = createTutorial(undefined, { progress: { version: 1, seen: done, finished: true } });
    const h = harness(t, 'sluice', 'p4', ['wren', 'osric']);
    let cue = h.start();
    if (h.state.battle?.phase === 'deploy') cue = h.deploy();
    expect(cue?.id).toBe('boardNote');
    expect(h.select('osric')?.id).toBe('throwPractice');
    h.select(null);
    // Ready without practising: the turn-2 lesson takes over and the practice line never returns.
    expect(h.dispatch({ type: 'endTurn' })?.id).toBe('throwPick');
    expect(h.state.battle?.units.some((u) => u.practice && u.hp > 0 && !u.frozen)).toBe(true);
    h.select('osric');
    expect(h.shown.filter((id) => id === 'throwPractice')).toHaveLength(1);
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
      expect(h.shown[0]).toBe('intents');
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
  /** Millrace on turn 2: the Drowned have risen and telegraphed. */
  const battle = () => {
    const start = rules.newBattle(setupForMap(content, 'millrace', { seed: 'tut' }));
    if (start.phase !== 'deploy') return start;
    const s = rules.applyAction(
      { version: 1, run: null, battle: start },
      { type: 'confirmDeploy' },
    );
    // calm16: past the calm opening turn (R-10.1b); the risen Drowned telegraph on turn 2.
    return rules.applyAction(s.state, { type: 'endTurn' }).state.battle!;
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

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../rules/types';
import raw from './data/story.json';
import { loadContent } from './index';
import {
  kickerFor,
  loadStory,
  MAX_BARK_WORDS,
  playsAfterBattle,
  SCENE_IDS,
  STORY_FOLLOWS,
  sceneAfterBattle,
  sceneBeforeBattle,
  scenesAfterBattle,
  scenesBeforeBattle,
  validateStory,
} from './story';

const run = (over: Record<string, unknown>, battle: Record<string, unknown> | null) =>
  ({
    version: 1,
    run: {
      mode: 'standard',
      stage: 'battle',
      regionsDone: [],
      region: 'reedwater',
      battleIndex: 0,
      ...over,
    },
    battle: battle ? { kind: 'battle', phase: 'player', turn: 1, ...battle } : null,
  }) as unknown as GameState;

describe('story content', () => {
  it('is valid', () => {
    expect(validateStory(raw)).toEqual([]);
    expect(() => loadStory()).not.toThrow();
  });

  it('has a boss scene for every free region and nothing for regions that do not exist', () => {
    const regions = Object.values(loadContent().regions);
    for (const r of regions.filter((r) => r.order === 'free'))
      expect(loadStory().scenes[`boss:${r.id}`], r.id).toBeDefined();
    for (const id of Object.keys(loadStory().scenes).filter((k) => k.startsWith('boss:')))
      expect(regions.map((r) => `boss:${r.id}`)).toContain(id);
  });

  it('keeps every bark at 10 words or fewer, with 2+ variants', () => {
    for (const per of Object.values(loadStory().barks))
      for (const lines of Object.values(per)) {
        expect(lines!.length).toBeGreaterThanOrEqual(2);
        for (const l of lines!) expect(l.split(/\s+/).length).toBeLessThanOrEqual(MAX_BARK_WORDS);
      }
  });

  it('catches a broken story', () => {
    // biome-ignore lint/suspicious/noExplicitAny: a deliberately broken copy
    const bad = structuredClone(raw) as Record<string, any>;
    bad.scenes.prologue.lines.push(...bad.scenes.prologue.lines);
    bad.barks.won.wren = ['one two three four five six seven eight nine ten eleven', 'ok'];
    delete bad.scenes.ending.end;
    bad.scenes.eye.lines[0].who = 'bob';
    bad.scenes.eye.lines[1].mood = 'grumpy';
    bad.scenes.eye.lines[2].who = 'choir';
    bad.scenes.ending.lines[0].text =
      'one two three four five six seven eight nine ten eleven 12 13 14 15';
    bad.barks.won.osric = ['Well done, {name}.', 'Tea.'];
    bad.barks.allyHurt.wren = ['Ouch!', 'Hey!'];
    const errs = validateStory(bad).join('\n');
    expect(errs).toMatch(/prologue: needs 2–4 lines/);
    expect(errs).toMatch(/over 10 words/);
    expect(errs).toMatch(/The End/);
    expect(errs).toMatch(/unknown speaker "bob"/);
    expect(errs).toMatch(/unknown mood "grumpy"/);
    expect(errs).toMatch(/ending\[0\]: 15 words/);
    expect(errs).toMatch(/barks.won.osric: "Well done, \{name\}." may not use/);
    expect(errs).toMatch(/barks.allyHurt.wren: "Ouch!" needs/);
    // portraits16: a boss may speak.
    expect(errs).not.toMatch(/unknown speaker "choir"/);
  });

  it('matches the e2e fixture list (tests/e2e/fixtures.ts STORY_SCENES)', () => {
    const src = readFileSync(`${process.cwd()}/tests/e2e/fixtures.ts`, 'utf8');
    const block = src.slice(
      src.indexOf('STORY_SCENES = ['),
      src.indexOf('];', src.indexOf('STORY_SCENES')),
    );
    for (const id of SCENE_IDS) expect(block).toContain(`'${id}'`);
    expect(block.match(/'[^']+'/g)?.length).toBe(SCENE_IDS.length);
  });
});

describe('which scene is due', () => {
  it("the prologue before a run's first battle only, at its start", () => {
    expect(sceneBeforeBattle(run({}, {}))).toBe('prologue');
    expect(sceneBeforeBattle(run({}, { phase: 'deploy', turn: 0 }))).toBe('prologue');
    expect(sceneBeforeBattle(run({}, { turn: 3 }))).toBeNull();
    expect(sceneBeforeBattle(run({ battleIndex: 1 }, {}))).toBeNull();
    expect(sceneBeforeBattle(run({ mode: 'daily' }, {}))).toBeNull();
    expect(sceneBeforeBattle(null)).toBeNull();
  });

  it("story17: a region boss's meeting before its fight, once it opens", () => {
    const boss = (region: string) =>
      run({ regionsDone: ['reedwater'], region, battleIndex: 3 }, { kind: 'boss' });
    expect(sceneBeforeBattle(boss('gale-cliffs'))).toBe('meet:gale-cliffs');
    expect(sceneBeforeBattle(boss('rime-fens'))).toBe('meet:rime-fens');
    expect(
      sceneBeforeBattle(run({ region: 'gale-cliffs', battleIndex: 3 }, { kind: 'boss', turn: 2 })),
    ).toBeNull();
    // Every boss's meeting names that boss as a speaker, so the boss gets a beat of its own.
    const BOSS: Record<string, string> = {
      reedwater: 'dredger',
      'gale-cliffs': 'anchor',
      'rime-fens': 'choir',
    };
    for (const [region, who] of Object.entries(BOSS))
      expect(loadStory().scenes[`meet:${region}`]!.lines.map((l) => l.who)).toContain(who);
    expect(loadStory().scenes.eye!.lines.map((l) => l.who)).toContain('engine');
  });

  it('"The Eye" before the final battle', () => {
    const g = run(
      { regionsDone: ['reedwater', 'gale-cliffs', 'rime-fens'], region: 'drowned-bay' },
      {
        kind: 'final',
      },
    );
    expect(sceneBeforeBattle(g)).toBe('eye');
  });

  it('a boss scene after a region boss, the ending after the final', () => {
    const boss = run(
      { stage: 'reward', regionsDone: ['gale-cliffs'], region: 'gale-cliffs', battleIndex: 1 },
      { kind: 'boss', phase: 'won' },
    );
    expect(sceneAfterBattle(boss)).toBe('boss:gale-cliffs');
    expect(kickerFor(loadStory(), 'boss:gale-cliffs', boss)).toBe('Act I ends');
    const second = run(
      { stage: 'reward', regionsDone: ['reedwater', 'gale-cliffs'], region: 'gale-cliffs' },
      { kind: 'boss', phase: 'won' },
    );
    expect(kickerFor(loadStory(), 'boss:gale-cliffs', second)).toBe('The Gale Cliffs are safe');
    expect(sceneAfterBattle(run({ stage: 'reward' }, { kind: 'battle', phase: 'won' }))).toBeNull();
    expect(sceneAfterBattle(run({ stage: 'won' }, { kind: 'final', phase: 'won' }))).toBe('ending');
    // story21: a lost run gets its region's loss beat.
    expect(sceneAfterBattle(run({ stage: 'lost' }, { kind: 'boss', phase: 'lost' }))).toBe(
      'lost:reedwater',
    );
  });
});

describe('story21: loss lines, arrivals and the closing beat', () => {
  it('a lost run plays the loss beat of the region it was lost in, any battle', () => {
    for (const region of ['reedwater', 'gale-cliffs', 'rime-fens', 'drowned-bay']) {
      const lost = run({ stage: 'lost', region, battleIndex: 1 }, { phase: 'lost' });
      expect(sceneAfterBattle(lost)).toBe(`lost:${region}`);
      expect(loadStory().scenes[`lost:${region}`], region).toBeDefined();
    }
    expect(sceneAfterBattle(run({ stage: 'lost', region: null }, { phase: 'lost' }))).toBeNull();
    expect(sceneAfterBattle(run({ stage: 'lost', mode: 'daily' }, { phase: 'lost' }))).toBeNull();
    // A lost battle mid-run that did not end the run (none today) plays nothing.
    expect(sceneAfterBattle(run({ stage: 'battle' }, { phase: 'lost' }))).toBeNull();
  });

  it('every story region has a loss line, and the validator says so when one goes', () => {
    for (const r of Object.values(loadContent().regions))
      expect(loadStory().scenes[`lost:${r.id}`], r.id).toBeDefined();
    // biome-ignore lint/suspicious/noExplicitAny: a deliberately broken copy
    const bad = structuredClone(raw) as Record<string, any>;
    delete bad.scenes['lost:rime-fens'];
    delete bad.scenes['next-storm'];
    const errs = validateStory(bad).join('\n');
    expect(errs).toMatch(/lost:rime-fens/);
    expect(errs).toMatch(/next-storm/);
  });

  it("a region's arrival beat before its first battle, never the tutorial's short party", () => {
    const at = (region: string, over: Record<string, unknown> = {}, b = {}) =>
      run({ regionsDone: ['reedwater'], region, ...over }, b);
    expect(sceneBeforeBattle(at('gale-cliffs'))).toBe('arrive:gale-cliffs');
    expect(sceneBeforeBattle(at('rime-fens'))).toBe('arrive:rime-fens');
    expect(sceneBeforeBattle(at('rime-fens', { battleIndex: 1 }))).toBeNull();
    expect(sceneBeforeBattle(at('rime-fens', {}, { turn: 2 }))).toBeNull();
    // A run that opens in the cliffs: the prologue first, the arrival as the next candidate.
    expect(scenesBeforeBattle(at('gale-cliffs', { regionsDone: [] }))).toEqual([
      'prologue',
      'arrive:gale-cliffs',
    ]);
    // The tutorial run (a party still growing) never gets one.
    expect(scenesBeforeBattle(at('reedwater', { regionsDone: [], party: ['wren'] }))).toEqual([
      'prologue:wren',
    ]);
    // The boss's own meeting comes before any arrival at a boss fight.
    expect(scenesBeforeBattle(at('gale-cliffs', { battleIndex: 1 }, { kind: 'boss' }))).toEqual([
      'meet:gale-cliffs',
    ]);
  });

  it('the ending is followed by "Same time next storm?"', () => {
    const won = run({ stage: 'won', region: 'drowned-bay' }, { kind: 'final', phase: 'won' });
    expect(scenesAfterBattle(won)).toEqual(['ending', 'next-storm']);
    expect(STORY_FOLLOWS.ending).toBe('next-storm');
    const last = loadStory().scenes['next-storm']!.lines.at(-1)!;
    expect(last.text).toMatch(/Same time next storm\?$/);
  });

  it('Osric and Hesper each have 2+ new exchanges after the first region', () => {
    const later = Object.entries(loadStory().scenes).filter(([id]) =>
      /^(arrive|lost):(gale-cliffs|rime-fens|drowned-bay)$|^next-storm$/.test(id),
    );
    for (const hero of ['osric', 'hesper']) {
      const n = later.filter(([, sc]) => sc.lines.some((l) => l.who === hero)).length;
      expect(n, hero).toBeGreaterThanOrEqual(2);
    }
  });

  it('keeps the new beats short: 3 lines at most (casual pacing)', () => {
    for (const [id, sc] of Object.entries(loadStory().scenes))
      if (/^(arrive|lost):|^next-storm$/.test(id))
        expect(sc.lines.length, id).toBeLessThanOrEqual(3);
  });

  it('polish22: only a scene before a battle leads to play; loss, boss and closing beats do not', () => {
    for (const id of ['lost:reedwater', 'boss:gale-cliffs', 'ending', STORY_FOLLOWS.ending!])
      expect(playsAfterBattle(id), id).toBe(true);
    for (const id of [
      'prologue',
      'prologue:wren',
      'join:osric',
      'meet:rime-fens',
      'arrive:gale-cliffs',
      'eye',
    ])
      expect(playsAfterBattle(id), id).toBe(false);
    // Every scene the game plays after a battle is one of them.
    const after = scenesAfterBattle(run({ stage: 'won' }, null));
    for (const id of after) expect(playsAfterBattle(id), id).toBe(true);
  });
});

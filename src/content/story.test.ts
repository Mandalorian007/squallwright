import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../rules/types';
import raw from './data/story.json';
import { loadContent } from './index';
import {
  kickerFor,
  loadStory,
  MAX_BARK_WORDS,
  SCENE_IDS,
  sceneAfterBattle,
  sceneBeforeBattle,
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
    expect(sceneAfterBattle(run({ stage: 'lost' }, { kind: 'boss', phase: 'lost' }))).toBeNull();
  });
});

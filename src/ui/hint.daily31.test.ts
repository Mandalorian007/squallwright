// daily31 (panel23g-b #1): the words for a Hint that plans toward the bonus goal. A step that
// only makes sense for the star says "Sets up ★."; a turn ended with the Drowned left standing
// says why; and where no safe way to the goal is seen, the first tap says so in one short line.
import { describe, expect, it } from 'vitest';
import { t } from '../content/copy';
import textEs from '../content/data/text.es.json';
import text from '../content/data/text.json';
import { HEROES } from '../content/registry';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { BonusDef, GameState } from '../rules/types';
import { bonusHero, describeHint, type HintPlan, wordCount } from './hint';
import { battleOf } from './testing';

const KINDS = [
  'multiKill',
  'weatherKill',
  'fallKill',
  'bumpKill',
  'crushKill',
  'shatterKill',
  'chainKill',
  'feedKill',
] as const;

const base = battleOf(SITUATIONS[4] as (typeof SITUATIONS)[number]);
const withGoal = (bonus: BonusDef | undefined): GameState => ({
  version: 1,
  run: null,
  battle: { ...base, ...(bonus ? { bonus: { ...bonus, count: 0 } } : {}) },
});
const w = base.units.find((u) => u.side === 'wright')!;
const who = HEROES[w.def as keyof typeof HEROES].name;
const foe = base.units.find((u) => u.side === 'drowned')!;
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
const step = (over: Partial<HintPlan>, move = false): HintPlan => ({
  kind: 'step',
  risk: 0,
  after: 0,
  kills: 0,
  action: move
    ? { type: 'move', unit: w.id, x: w.x, y: w.y }
    : { type: 'ability', unit: w.id, ability: 'bolt', x: foe.x, y: foe.y },
  follow: move ? { type: 'ability', unit: w.id, ability: 'bolt', x: foe.x, y: foe.y } : null,
  gain,
  ...over,
});

describe('daily31: the Hint says when it sees no safe way to the bonus goal', () => {
  it('the first tap names what the ★ needs, in ten words or fewer, for every kill goal', () => {
    for (const kind of KINDS) {
      const state = withGoal({ kind, n: 2 });
      const f = describeHint(state, step({ bonusOut: true }), false, 1)!;
      // words36: the note names the one hero who can earn the ★, or no hero.
      const hero = bonusHero(state, kind);
      const need = t(`hint.need.${kind}`);
      expect(f.note).toBe(hero ? t('hint.tryOutBy', { need, hero }) : t('hint.tryOut', { need }));
      expect(f.note).toContain('★');
      expect(wordCount(f.note ?? ''), f.note).toBeLessThanOrEqual(10);
      // hint37 (panel23l-a #3): the same tap shows the move too: its line after the note, its
      // tile pinned, its hero selected.
      const where = describeHint(state, step({}), false, 2)!;
      expect(f.text).toBe(`${f.note} ${where.text}`);
      expect(f.tiles).toEqual(where.tiles);
      expect(f.tiles.length).toBeGreaterThan(0);
      expect(f.select?.unit).toBe(w.id);
    }
  });

  it('Spanish too: every need fits the line with the longest hero name', () => {
    const longest = Object.values(HEROES)
      .map((h) => h.name)
      .sort((a, b) => b.length - a.length)[0] as string;
    for (const table of [text, textEs]) {
      for (const kind of KINDS) {
        const need = table.hint.need[kind];
        expect(need, kind).toBeTruthy();
        for (const key of ['tryOut', 'tryOutBy'] as const) {
          const line = table.hint[key].replace('{hero}', longest).replace('{need}', need);
          expect(wordCount(line), line).toBeLessThanOrEqual(10);
        }
      }
    }
  });

  it('without the flag, or on a goal no kill counts toward, the first tap is the plain one', () => {
    const plain = t('hint.try', { who });
    expect(describeHint(withGoal({ kind: 'bumpKill', n: 2 }), step({}), false, 1)!.text).toBe(
      plain,
    );
    expect(
      describeHint(withGoal({ kind: 'noHurt' }), step({ bonusOut: true }), false, 1)!.text,
    ).toBe(plain);
    expect(describeHint(withGoal(undefined), step({ bonusOut: true }), false, 1)!.text).toBe(plain);
  });

  it('the second tap is the step itself: the note is the first tap’s', () => {
    const state = withGoal({ kind: 'bumpKill', n: 2 });
    const a = describeHint(state, step({ bonusOut: true }), false, 2)!;
    const b = describeHint(state, step({}), false, 2)!;
    expect(a.text).toBe(b.text);
  });
});

describe('daily31: a step taken for the ★ says so', () => {
  const state = withGoal({ kind: 'crushKill', n: 1 });

  it('"Sets up ★." on a set-up step, a move included, in ten words or fewer', () => {
    for (const route of ['setup', 'keeps'] as const)
      for (const move of [false, true]) {
        const f = describeHint(state, step({ route }, move), false, 2)!;
        expect(f.text, f.text).toContain(t('hint.bonusSetup'));
        expect(wordCount(f.text), f.text).toBeLessThanOrEqual(10);
      }
  });

  it('a step that earns the ★ outright says "Earns ★.", not the set-up', () => {
    const f = describeHint(
      state,
      step({ route: 'setup', gain: { ...gain, bonus: 'earns' } }),
      false,
      2,
    )!;
    expect(f.text).toContain(t('hint.earns'));
    expect(f.text).not.toContain(t('hint.bonusSetup'));
  });

  it('a plain step says nothing of the ★', () => {
    const f = describeHint(state, step({ gain: { ...gain, kills: 1 } }), false, 2)!;
    expect(f.text).not.toContain('★');
  });

  it('ending the turn with the Drowned left standing says why, and points at End turn', () => {
    const hold: HintPlan = {
      kind: 'safe',
      risk: 0,
      after: 0,
      kills: 0,
      action: null,
      follow: null,
      idle: [],
      doomed: [],
      route: 'hold',
    };
    const f = describeHint(state, hold)!;
    expect(f.text).toBe(t('hint.hold'));
    expect(f.unit).toBeNull();
    for (const line of [text.hint.hold, textEs.hint.hold])
      expect(wordCount(line), line).toBeLessThanOrEqual(10);
  });
});

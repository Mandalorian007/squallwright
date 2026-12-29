// @vitest-environment happy-dom
// words36 (panel23k-a): one name per ability everywhere a player reads it, a ★ note that names
// the hero who can earn the ★ (or no hero), idle lines that say what to tap, and a few nits.
import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import abilities from '../content/data/abilities.json';
import contentEs from '../content/data/content.es.json';
import regions from '../content/data/regions.json';
import story from '../content/data/story.json';
import textEs from '../content/data/text.es.json';
import text from '../content/data/text.json';
import units from '../content/data/units.json';
import unlocks from '../content/data/unlocks.json';
import upgrades from '../content/data/upgrades.json';
import { HEROES } from '../content/registry';
import { createRules } from '../rules';
import { risenOpening } from '../rules/testing';
import type { Action, BonusDef, GameEvent, GameState } from '../rules/types';
import { createHeroPanel } from './hero-panel';
import { describeHint, gains, type HintPlan } from './hint';
import { outcomeWords } from './outcome';
import { theUnit, unitShort } from './words';

const content = loadContent();
const rules = createRules(content);

function opening(bonus?: BonusDef): GameState {
  const battle = rules.newBattle(setupForMap(content, 'the-eye', { seed: 'words3' }));
  const s = risenOpening(
    content,
    rules.applyAction({ version: 1, run: null, battle }, { type: 'confirmDeploy' }).state,
  );
  if (bonus) s.battle = { ...s.battle!, bonus: { ...bonus, count: 0 } };
  return s;
}

function strings(o: unknown, path = ''): [string, string][] {
  if (typeof o === 'string') return [[path, o]];
  if (Array.isArray(o)) return o.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (o && typeof o === 'object')
    return Object.entries(o).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
  return [];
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

function stepFor(s: GameState, unit: string, over: Partial<HintPlan> = {}): HintPlan {
  const u = s.battle!.units.find((x) => x.id === unit)!;
  const action: Action = { type: 'move', unit, x: u.x, y: u.y };
  return { kind: 'step', risk: 0, after: 0, kills: 0, action, follow: null, gain, ...over };
}

describe('words36: the ★ note names the hero who can earn the ★', () => {
  it('"needs a water Bolt kill" names Wren, never Osric, when Hint plays Osric', () => {
    const s = opening({ kind: 'chainKill', n: 2 });
    const f = describeHint(s, stepFor(s, 'osric', { bonusOut: true }), false, 1)!;
    // hint37: the note leads the same tap's move line (`note`), which names the move's hero.
    expect(f.note).toBe(
      t('hint.tryOutBy', { need: t('hint.need.chainKill'), hero: HEROES.wren.name }),
    );
    expect(f.note).not.toContain(HEROES.osric.name);
  });

  it('"needs a chasm push" names Osric, never Wren, when Hint plays Wren', () => {
    const s = opening({ kind: 'fallKill', n: 1 });
    const f = describeHint(s, stepFor(s, 'wren', { bonusOut: true }), false, 1)!;
    expect(f.note).toBe(
      t('hint.tryOutBy', { need: t('hint.need.fallKill'), hero: HEROES.osric.name }),
    );
    expect(f.note).not.toContain(HEROES.wren.name);
  });

  it('a goal any hero can make names no hero', () => {
    const s = opening({ kind: 'multiKill', n: 2 });
    const f = describeHint(s, stepFor(s, 'osric', { bonusOut: true }), false, 1)!;
    expect(f.note).toBe(t('hint.tryOut', { need: t('hint.need.multiKill') }));
    for (const h of Object.values(HEROES)) expect(f.note).not.toContain(h.name);
  });

  it('with the earner gone, the note names nobody', () => {
    const s = opening({ kind: 'chainKill', n: 2 });
    s.battle = {
      ...s.battle!,
      units: s.battle!.units.map((u) => (u.id === 'wren' ? { ...u, hp: 0 } : u)),
    };
    const f = describeHint(s, stepFor(s, 'osric', { bonusOut: true }), false, 1)!;
    expect(f.note).toBe(t('hint.tryOut', { need: t('hint.need.chainKill') }));
  });
});

describe('words36: one name per ability', () => {
  const OLD_EN = /\bzap|\bthrow/i;
  const OLD_LABELS_EN = new Set(['Zap', 'Throw', 'Freeze']);
  // es: the noun is the card's name (Rayo, Ráfaga, Escarcha); verbs live inside sentences
  // (fix24a: "da un rayo"), never as a label of their own.
  const OLD_LABELS_ES = new Set(['Dar un rayo', 'Lanzar', 'Congelar', 'Atraer']);

  it('no English line says zap or throw, and no value is an old label', () => {
    const tables = { text, abilities, story, units, regions, upgrades, unlocks };
    const bad = Object.entries(tables)
      .flatMap(([name, table]) => strings(table, name))
      .filter(([, s]) => OLD_EN.test(s) || OLD_LABELS_EN.has(s.trim()))
      .map(([p, s]) => `${p}: ${s}`);
    expect(bad).toEqual([]);
  });

  it('no Spanish value is an old label', () => {
    const bad = [...strings(textEs, 'es'), ...strings(contentEs, 'content.es')]
      .filter(([, s]) => OLD_LABELS_ES.has(s.trim()))
      .map(([p, s]) => `${p}: ${s}`);
    expect(bad).toEqual([]);
  });

  it('the bonus pill, goal and ★ need say Bolt for the water kill', () => {
    const bolt = content.abilities.bolt.name;
    expect(text.battle.bonus.chip.chainKill).toContain(bolt);
    expect(text.battle.bonus.goal.chainKill).toContain(bolt);
    expect(text.hint.need.chainKill).toContain(bolt);
  });

  it('the hero picker names each ability as the card and Hint do', () => {
    const s = opening();
    const p = createHeroPanel(document, () => {}, 64);
    document.body.append(p.el);
    p.place({ x: 0, y: 100, width: 390, height: 600 }, 92);
    p.update({
      on: true,
      battle: s.battle!,
      hero: null,
      unit: null,
      aiming: null,
      waiting: null,
      events: null,
      danger: null,
      canAct: true,
      canMove: true,
      ready: ['wren', 'osric', 'hesper'],
    });
    const labels = [...p.el.querySelectorAll('.sw-hero-panel__pick > span')].map(
      (e) => e.textContent,
    );
    expect(labels).toEqual([
      content.abilities.bolt.name,
      content.abilities.gust.name,
      content.abilities.rime.name,
    ]);
    expect(labels).toEqual([
      t('hint.ability.bolt'),
      t('hint.ability.gust'),
      t('hint.ability.rime'),
    ]);
    p.el.remove();
  });
});

describe('words36: idle lines say what to tap', () => {
  it('"nothing useful left" lines end with Tap End turn, in both languages', () => {
    for (const table of [text, textEs]) {
      const tail = table.hint.endTurn.replace('{head}', '').trim();
      const ends = (line: string) => line.toLowerCase().endsWith(tail.toLowerCase());
      expect(ends(table.hint.idleShort), table.hint.idleShort).toBe(true);
      expect(ends(table.hint.idleAll), table.hint.idleAll).toBe(true);
    }
  });
});

describe('words36: nits', () => {
  it('a lone kill of a unit not aimed at names it', () => {
    const plan: HintPlan = {
      kind: 'step',
      risk: 0,
      after: 0,
      kills: 1,
      action: null,
      follow: null,
      gain: { ...gain, kills: 1, killedOther: 'beetle' },
    };
    const words = gains(plan).trim();
    expect(words).not.toBe(t('hint.kills', { n: 1 }));
    expect(words).toMatch(/beetle/i);
    expect(gains({ ...plan, gain: { ...gain, kills: 1 } }).trim()).toBe(t('hint.kills', { n: 1 }));
  });

  it('a held region gives a plain reason', () => {
    expect(t('flow.region.held', { name: 'The Reedwater' })).toBe('The Reedwater: already won');
  });
});

describe('words36: panel23k-b', () => {
  it('a Drowned the action brings up and kills is named, never "it"', () => {
    const s = opening();
    const at = { x: 0, y: 0 };
    const ev: GameEvent[] = [
      { type: 'surface', unit: 'd99', def: 'beetle', at },
      { type: 'death', unit: 'd99', at, side: 'drowned', def: 'beetle' },
    ];
    const words = outcomeWords(s.battle!, ev);
    expect(words).toBe(cap(t('outcome.kills', { who: theUnit(unitShort('beetle')) })));
    expect(words).not.toMatch(/\bit\b/);
    // Nothing names it at all: a word in the locale, not English "it".
    const bare = outcomeWords(s.battle!, [
      { type: 'death', unit: 'd98', at, side: 'drowned' } as GameEvent,
    ]);
    expect(bare).toContain(t('outcome.someone'));
  });

  it('one wording for a win without the ★, in both languages', () => {
    expect(text.hint.winNoBonus).toBe(text.hint.winNoBonusShort);
    expect(textEs.hint.winNoBonus).toBe(textEs.hint.winNoBonusShort);
  });

  it('Spanish names the water-kill goal as its pill does, with no "baja"', () => {
    expect(textEs.hint.need.chainKill.toLowerCase()).toBe(
      textEs.battle.bonus.chip.chainKill.toLowerCase(),
    );
    expect(textEs.hint.need.chainKill).not.toMatch(/\bbaja\b/);
  });
});

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

// guide17 (casual panel 16, problem #1: "the guide text sometimes tells you to do the wrong
// thing"): the contract. Across seeded battles on the tutorial maps and a boss map, every
// tutorial cue that lights a hero, and every command line that names one, points at a hero with
// at least one legal action whose preview is good: no house hit by our own action, and a Drowned
// hurt (or pushed, frozen, killed, a rise blocked) or a house saved from the coming turn.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { escapeRe } from '../content/testing';
import { chooseBotAction } from '../game/controller/bot';
import { createTutorial } from '../game/tutorial';
import { CUES, type Moment, type TutorialUi } from '../game/tutorial/cues';
import { createRules, GLASS_MAX } from '../rules';
import { SPAWN_BLOCK_DAMAGE } from '../rules/drowned';
import { createRng } from '../rules/rng';
import type { GameState, UnitId } from '../rules/types';
import { wordCount } from '../ui/hint';
import { WRIGHT_NAME } from '../ui/words';
import { flowHint, type Selection, touchesFoe } from './battle-model';
import { canHelp, goodLines, helpsFromHere, ownHouseHits, reachesFoeAtACost } from './guide-truth';

const content = loadContent();
const rules = createRules(content);
const NAME = WRIGHT_NAME as Record<string, string>;
const nameOf = (id: UnitId) => NAME[id] ?? id;
const TAP = t('model.tap');
const RISE = t('model.calm.rise');
// "Undo", the word that opens every way back after "has no target there."
const UNDO = escapeRe(t('model.undoPick', { lead: '' }).trim().split(',')[0]!);
const NO_SEL: Selection = { unit: null, ability: null, armed: null };
/** A move onto a spawn mark the player can see (a block, fix24a N5). */
const onSpawn = (s: GameState, m: { x: number; y: number }) =>
  s.battle!.spawns.some((sp) => !sp.hidden && sp.x === m.x && sp.y === m.y);

const battle = (map: string, seed: string): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, map, { seed, glassMax: GLASS_MAX })),
  });

/** Player-turn states from a bot game: the moments a cue or a line could show. */
function* moments(map: string, seed: string, turns = 4): Generator<GameState> {
  let s = battle(map, seed);
  const rng = createRng(`${map}/${seed}`);
  for (let n = 0; n < 60 && s.battle && s.battle.turn <= turns; n++) {
    if (s.battle.phase !== 'player') break;
    yield s;
    const a = chooseBotAction(rules, s, rng);
    if (!a) break;
    s = rules.applyAction(s, a).state;
  }
}

const wrights = (s: GameState) =>
  (s.battle?.units ?? []).filter((u) => u.side === 'wright' && u.hp > 0);

const MAPS = ['millrace', 'sluice', 'reedbeds', 'mill-dam'] as const;
const SEEDS = ['g1', 'g2', 'g3'] as const;

describe('guide truth: the good-action test itself', () => {
  it('a good line hits no house and touches a Drowned or saves a house', () => {
    let lines = 0;
    for (const map of MAPS)
      for (const s of moments(map, 'gt', 3)) {
        for (const w of wrights(s)) {
          for (const g of goodLines(rules, s, w.id, 3)) {
            const from = g.move ? rules.previewAction(s, g.move).state : s;
            const p = rules.previewAction(from, g.act);
            expect(ownHouseHits(p.events), map).toBe(0);
            const before = rules.forecastTurn(from).summary.housesHit;
            const after = rules.forecastTurn(p.state).summary.housesHit;
            expect(touchesFoe(from, p.events) || after < before, map).toBe(true);
            lines++;
          }
        }
      }
    expect(lines).toBeGreaterThan(20);
  });
});

describe('guide truth: tutorial cues point at a hero who can help', () => {
  it('pick and aim cues fire only for a hero with a good move (casual 032, 063/064)', () => {
    let fired = 0;
    let held = 0;
    for (const map of MAPS)
      for (const seed of SEEDS)
        for (const s of moments(map, seed)) {
          const b = s.battle!;
          const helps = (u: UnitId) => canHelp(rules, s, u);
          const helpsHere = (u: UnitId) => helpsFromHere(rules, s, u);
          const sels: (UnitId | null)[] = [null, ...wrights(s).map((u) => u.id)];
          for (const unit of sels) {
            const ui: TutorialUi = {
              selection: { unit, ability: null },
              preview: null,
              helps,
              helpsHere,
            };
            for (const lesson of [1, 2, 3] as const) {
              const m: Moment = { state: s, battle: b, events: [], ui, lesson };
              const bare: Moment = { ...m, ui: { selection: ui.selection, preview: null } };
              for (const cue of CUES) {
                if (cue.lesson !== lesson || cue.kind !== 'state') continue;
                if (!['select', 'throwPick', 'throwAim', 'lancePick', 'lanceAim'].includes(cue.id))
                  continue;
                const on = cue.when(m);
                // Without the test the same cue would have fired: the gate is what held it.
                if (!on && cue.when(bare)) held++;
                if (!on) continue;
                const hero = cue.highlight?.(m)?.unit ?? unit;
                expect(hero, `${map}/${seed} ${cue.id}`).not.toBeNull();
                if (cue.id === 'throwAim' || cue.id === 'lanceAim') {
                  expect(helpsHere(hero!), `${map}/${seed} t${b.turn} ${cue.id}`).toBe(true);
                } else {
                  expect(helps(hero!), `${map}/${seed} t${b.turn} ${cue.id}`).toBe(true);
                }
                fired++;
              }
            }
          }
        }
    expect(fired).toBeGreaterThan(0);
    // The gate does real work: some moments would have pointed at a hero with nothing good.
    expect(held).toBeGreaterThan(0);
  });
});

describe('guide truth: the command line names only heroes who can help', () => {
  it('every named hero has a good move; every line is 10 words or fewer', () => {
    let named = 0;
    for (const map of MAPS)
      for (const seed of SEEDS)
        for (const s of moments(map, seed)) {
          const L = rules.legalActions(s);
          const truth = {
            helps: (u: UnitId) => canHelp(rules, s, u),
            helpsHere: (u: UnitId) => helpsFromHere(rules, s, u),
          };
          const foes = s.battle!.units.some((u) => u.side === 'drowned' && u.hp > 0);
          const sels: Selection[] = [
            NO_SEL,
            ...wrights(s).map((u) => ({ unit: u.id, ability: null, armed: null })),
          ];
          for (const sel of sels) {
            const line = flowHint(s, L, sel, 'touch', (a) => a, nameOf, undefined, truth) ?? '';
            expect(wordCount(line), line).toBeLessThanOrEqual(10);
            if (!foes) continue;
            // "Tap Osric: still free to act." / "Tap Wren next." / "…, or tap Hesper."
            for (const w of wrights(s)) {
              if (sel.unit === w.id) continue;
              const name = nameOf(w.id);
              const tap = `(${escapeRe(TAP)}|${escapeRe(TAP.toLowerCase())})`;
              if (new RegExp(`\\b${tap} (\\w+, )?(\\w+ \\w+ )?${name}\\b`).test(line)) {
                expect(truth.helps(w.id), `${map}/${seed} t${s.battle!.turn}: ${line}`).toBe(true);
                named++;
              }
            }
          }
        }
    expect(named).toBeGreaterThan(0);
  });

  it('a boss on the calm turn: the line says it waits, never "They rise next turn" (casual 084)', () => {
    let s = battle('mill-dam', 'calm-boss');
    expect(s.battle!.calm).toBe(true);
    const line = flowHint(s, rules.legalActions(s), NO_SEL, 'touch', (a) => a, nameOf) ?? '';
    expect(line).not.toContain(RISE);
    expect([t('model.calm.bossHit'), t('model.calm.bossWait')]).toContain(line);
    expect(wordCount(line)).toBeLessThanOrEqual(10);
    // Every hero set and the boss untouched: still never "They rise".
    for (const w of wrights(s)) {
      const mv = rules.legalActions(s).find((a) => a.type === 'move' && a.unit === w.id);
      if (mv) s = rules.applyAction(s, mv).state;
    }
    const later = flowHint(s, rules.legalActions(s), NO_SEL, 'touch', (a) => a, nameOf) ?? '';
    expect(later).not.toContain(RISE);
  });

  it('"All set" gives way to the price when the turn would hurt a hero', () => {
    let s = battle('sluice', 'calm-hurt');
    for (const w of wrights(s)) {
      const mv = rules.legalActions(s).find((a) => a.type === 'move' && a.unit === w.id);
      if (mv) s = rules.applyAction(s, mv).state;
    }
    const L = rules.legalActions(s);
    const hurt = [{ unit: wrights(s)[0]!.id, damage: 1 }];
    const line = flowHint(s, L, NO_SEL, 'touch', (a) => a, nameOf, undefined, { hurt }) ?? '';
    expect(line).toBe(
      t('model.hurt', { who: nameOf(hurt[0]!.unit), n: 1, button: t('model.ready') }),
    );
    expect(flowHint(s, L, NO_SEL, 'touch', (a) => a, nameOf)).toBe(
      t('model.calm.allSet', { tap: TAP }),
    );
  });

  it('moved to a tile with nothing to hit: the line says so (casual 090)', () => {
    let found = 0;
    for (const map of MAPS)
      for (const s of moments(map, 'mv', 3)) {
        if (s.battle!.calm) continue;
        if (!s.battle!.units.some((u) => u.side === 'drowned' && u.hp > 0)) continue;
        for (const m of rules.legalActions(s)) {
          if (m.type !== 'move' || found > 6) continue;
          if (onSpawn(s, m)) continue; // fix24a: a block, below
          const after = rules.previewAction(s, m).state;
          if (helpsFromHere(rules, after, m.unit)) continue;
          const truth = {
            helps: (u: UnitId) => canHelp(rules, after, u),
            helpsHere: (u: UnitId) => helpsFromHere(rules, after, u),
          };
          // After a move the scene auto-picks the ability: the line must still say "no target".
          const own = rules
            .legalActions(after)
            .find((a) => a.type === 'ability' && a.unit === m.unit);
          const picks: Selection[] = [{ unit: m.unit, ability: null, armed: null }];
          if (own?.type === 'ability')
            picks.push({ unit: m.unit, ability: own.ability, armed: null });
          for (const sel of picks) {
            const line =
              flowHint(
                after,
                rules.legalActions(after),
                sel,
                'touch',
                (a) => a,
                nameOf,
                undefined,
                truth,
              ) ?? '';
            // hint32 (panel23h-a #1): no scold and no "Undo" after a plain move; the hero "is
            // set", and the line says what comes next.
            const set = escapeRe(t('model.setLast', { who: nameOf(m.unit) }).split('.')[0]!);
            expect(line, map).toMatch(new RegExp(`^${set}\\. \\S`));
            expect(line, map).not.toMatch(new RegExp(UNDO));
            expect(wordCount(line)).toBeLessThanOrEqual(10);
          }
          found++;
        }
      }
    expect(found).toBeGreaterThan(0);
  });
});

describe('fix23a: the banner agrees with a "Kills, hits house" tag (panel23 bug 1)', () => {
  it('moved where the only hit also hits a house: never "has no target there"', () => {
    let found = 0;
    for (const map of MAPS)
      for (const seed of SEEDS)
        for (const s of moments(map, seed, 3)) {
          if (s.battle!.calm || found > 8) continue;
          for (const m of rules.legalActions(s)) {
            if (m.type !== 'move' || found > 8) continue;
            if (onSpawn(s, m)) continue; // fix24a: a block, below
            const after = rules.previewAction(s, m).state;
            if (helpsFromHere(rules, after, m.unit)) continue;
            if (!reachesFoeAtACost(rules, after, m.unit)) continue;
            // The board tags such a tile with a kill or a hit and the house it costs.
            const tagged = rules.legalActions(after).some((a) => {
              if (a.type !== 'ability' || a.unit !== m.unit) return false;
              const p = rules.previewAction(after, a);
              return touchesFoe(after, p.events) && ownHouseHits(p.events) > 0;
            });
            expect(tagged).toBe(true);
            const line =
              flowHint(
                after,
                rules.legalActions(after),
                { unit: m.unit, ability: null, armed: null },
                'touch',
                (a) => a,
                nameOf,
                undefined,
                {
                  helps: (u: UnitId) => canHelp(rules, after, u),
                  helpsHere: (u: UnitId) => helpsFromHere(rules, after, u),
                  costlyHere: (u: UnitId) => reachesFoeAtACost(rules, after, u),
                },
              ) ?? '';
            expect(line, map).toContain(t('model.costlyHere', { who: nameOf(m.unit) }));
            expect(wordCount(line)).toBeLessThanOrEqual(14);
            found++;
          }
        }
    expect(found).toBeGreaterThan(0);
  });
});

describe('fix24a: a hero moved onto a spawn mark blocks it (panel23b N5)', () => {
  it('the line says it blocks the spawn, never "Undo to move back"', () => {
    let found = 0;
    for (const map of MAPS)
      for (const seed of SEEDS)
        for (const s of moments(map, seed, 3)) {
          if (s.battle!.calm || found > 8) continue;
          for (const m of rules.legalActions(s)) {
            if (m.type !== 'move' || found > 8 || !onSpawn(s, m)) continue;
            const after = rules.previewAction(s, m).state;
            if (helpsFromHere(rules, after, m.unit)) continue;
            const line =
              flowHint(
                after,
                rules.legalActions(after),
                { unit: m.unit, ability: null, armed: null },
                'touch',
                (a) => a,
                nameOf,
                undefined,
                {
                  helps: (u: UnitId) => canHelp(rules, after, u),
                  helpsHere: (u: UnitId) => helpsFromHere(rules, after, u),
                  costlyHere: (u: UnitId) => reachesFoeAtACost(rules, after, u),
                },
              ) ?? '';
            expect(line, map).toBe(
              t('model.blocksSpawn', { who: nameOf(m.unit), damage: SPAWN_BLOCK_DAMAGE }),
            );
            expect(line).not.toMatch(new RegExp(UNDO));
            found++;
          }
        }
    expect(found).toBeGreaterThan(0);
  });
});

describe('guide truth: a pick cue goes when its hero has nothing good left', () => {
  it('"Tap Osric" drops (unseen) when Osric can no longer help, and comes back when he can', () => {
    const done = ['intents', 'select', 'move', 'ability', 'endTurn'];
    const t = createTutorial(undefined, { progress: { version: 1, seen: done, finished: true } });
    let s = battle('reedbeds', 'gt-hold');
    s = rules.applyAction(s, { type: 'endTurn' }).state;
    const sel = { unit: null, ability: null };
    let can = true;
    const ui = (): TutorialUi => ({ selection: sel, preview: null, helps: () => can });
    expect(t.step(s, [], ui())?.id).toBe('throwPick');
    can = false;
    expect(t.step(s, [], ui())).toBeNull();
    expect(t.progress().seen).not.toContain('throwPick');
    can = true;
    expect(t.step(s, [], ui())?.id).toBe('throwPick');
  });
});

describe('truth18: the Hint agrees with the tutorial line (casual panel 17, 20/21)', () => {
  it('a line that names a hero gets a Hint for that hero, aimed at its practice beetle', async () => {
    const { hintPlan } = await import('../game/controller/assist');
    let checked = 0;
    for (const [map, hero] of [
      ['sluice', 'osric'],
      ['reedbeds', 'hesper'],
    ] as const) {
      for (const seed of SEEDS) {
        const s = battle(map, seed);
        const b = s.battle!;
        if (b.phase !== 'player' || !b.calm) continue;
        const practice = b.units.filter((u) => u.practice && u.hp > 0);
        if (practice.length === 0) continue;
        const m: Moment = {
          state: s,
          battle: b,
          events: [],
          ui: { selection: { unit: null, ability: null }, preview: null },
          lesson: map === 'sluice' ? 2 : 3,
        };
        const cue = CUES.find(
          (c) => c.id === (map === 'sluice' ? 'throwPractice' : 'lancePractice'),
        )!;
        expect(cue.when(m), `${map}/${seed}`).toBe(true);
        const named = cue.highlight?.(m)?.unit;
        expect(named).toBe(hero);
        const plan = hintPlan(rules, s, null, named);
        const step = plan?.action;
        expect(step && 'unit' in step ? step.unit : null, `${map}/${seed}`).toBe(hero);
        // The step (or the move's follow-up) is the trick on a practice beetle.
        const act = step?.type === 'ability' ? step : plan?.follow;
        expect(act?.type).toBe('ability');
        if (act?.type === 'ability') {
          const from = step?.type === 'move' ? rules.previewAction(s, step).state : s;
          const ev = rules.previewAction(from, act).events;
          expect(ev.some((e) => 'unit' in e && practice.some((p) => p.id === e.unit))).toBe(true);
        }
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

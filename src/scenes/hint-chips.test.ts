// refine4 #5 (hint4): the Hint's words come from the same preview as the ability card's chips and
// the board's "Saves house" badges, so they never claim what the board doesn't show.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { escapeRe } from '../content/testing';
import { hintPlan } from '../game/controller/assist';
import { steadyClock } from '../game/controller/test/steady-clock';
import { HitDiff } from '../render/hit-diff';
import { createRules, GLASS_MAX } from '../rules';
import type { Action, GameState } from '../rules/types';
import { describeHint } from '../ui/hint';
import { outcomeChips } from '../ui/outcome';

// The Hint's time box would close early on a loaded machine: the full search, every time.
steadyClock();

const content = loadContent();
const rules = createRules(content);

const battle = (map: string, seed: string): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, map, { seed, glassMax: GLASS_MAX })),
  });

const chip = (chips: { kind: string; text: string }[], kind: string) =>
  Number(chips.find((c) => c.kind === kind)?.text.replace('−', '') ?? 0);

describe('hint words match the chips', () => {
  it('counts kills, hits, houses and saves as the card and the board do', () => {
    let checked = 0;
    for (const map of ['millrace', 'sluice', 'the-light', 'mill-dam', 'still-pool', 'the-eye'])
      for (const seed of ['a', 'b']) {
        let s = battle(map, seed);
        for (let n = 0; n < 40 && s.battle?.phase === 'player' && s.battle.turn <= 3; n++) {
          const plan = hintPlan(rules, s)!;
          const a = plan.action;
          if (plan.kind !== 'step' || !a) {
            const end = rules.legalActions(s).find((x: Action) => x.type === 'endTurn')!;
            s = rules.applyAction(s, end).state;
            continue;
          }
          if (a.type === 'ability' && plan.gain) {
            const p = rules.previewAction(s, a);
            const chips = outcomeChips(s.battle, p.events, 99);
            expect(plan.gain.kills, map).toBe(chip(chips, 'kills'));
            expect(plan.gain.hits, map).toBe(chip(chips, 'hits'));
            expect(plan.gain.housesHit, map).toBe(chip(chips, 'house'));
            const diff = new HitDiff();
            diff.setState(s);
            diff.setPreview(p);
            const b = s.battle;
            const hit = new Set(
              p.events.flatMap((e) => (e.type === 'houseHit' ? [e.at.y * b.width + e.at.x] : [])),
            );
            let saved = 0;
            if (!plan.gain.win)
              for (let i = 0; i < b.tiles.length; i++)
                if (b.tiles[i]?.kind === 'house' && !hit.has(i))
                  if (diff.cleared(i % b.width, Math.floor(i / b.width))) saved++;
            expect(plan.gain.saved, map).toBe(saved);
            const text = describeHint(s, plan)!.text;
            // The first word of "Saves a house." / "Kills one.".
            if (saved === 0) expect(text).not.toContain(t('hint.saves', { n: 1 }).split(' ')[0]!);
            if (plan.gain.kills === 0)
              expect(text).not.toContain(t('hint.kills', { n: 1 }).split(' ')[0]!);
            checked++;
          }
          s = rules.applyAction(s, a).state;
        }
      }
    expect(checked).toBeGreaterThan(10);
  });

  it('names the boss rule in the words of its intro tip', () => {
    const s = battle('still-pool', 'a');
    const plan = hintPlan(rules, s)!;
    const text = describeHint(s, plan)!.text;
    const choir = [1, 2, 3].map((n) => escapeRe(t('hint.rule.choir', { n }))).join('|');
    if (plan.gain?.rule === 'choir') expect(text).toMatch(new RegExp(choir));
    // flow15: the words start with the step itself ("Bolt the singer."), ten at most.
    expect(text.split(/\s+/).length).toBeLessThanOrEqual(10);
  });
});

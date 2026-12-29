/**
 * flow15 (casual panel: "Tap Rime / Bolt to act here" named buttons a phone in portrait does
 * not have): every prompt a player reads while playing is at most 10 words, and none names a
 * control portrait hides (the ability buttons). The portrait flow is tap hero, tap target,
 * Confirm.
 */
import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { hintPlan } from '../game/controller/assist';
import { chooseBotAction } from '../game/controller/bot';
import { steadyClock } from '../game/controller/test/steady-clock';
import { CUE_TEXT } from '../game/tutorial/cues';
import { createRules, GLASS_MAX } from '../rules';
import { createRng } from '../rules/rng';
import type { AbilityId, GameState, UnitId } from '../rules/types';
import { describeHint, HINT_KEPT_WORDS, wordCount } from '../ui/hint';
import { flowHint, type Selection } from './battle-model';

// The Hint's time box would close early on a loaded machine: the full search, every time.
steadyClock();

const content = loadContent();
const rules = createRules(content);
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Names a portrait-hidden control: an ability button ("Tap Bolt", "to act here"). */
const HIDDEN = /to act here|\b(Tap|Click|Press) (Bolt|Gust|Rime|Draft|Lash|Haul|Spark)\b/;

const check = (line: string | null | undefined, where: string) => {
  if (!line) return;
  expect(wordCount(line), `${where}: "${line}"`).toBeLessThanOrEqual(10);
  expect(line, where).not.toMatch(HIDDEN);
};

/**
 * hint37: a Hint line keeps its gain and its price, so it may run past ten words to
 * `HINT_KEPT_WORDS`; one with nothing to keep is still ten at most.
 */
const hintCheck = (line: string | null | undefined, where: string) => {
  if (!line) return;
  expect(wordCount(line), `${where}: "${line}"`).toBeLessThanOrEqual(HINT_KEPT_WORDS);
  expect(line, where).not.toMatch(HIDDEN);
};

describe('portrait prompts (flow15)', () => {
  it('tutorial cues and lines are short and name only what is on screen', () => {
    for (const [id, line] of Object.entries(CUE_TEXT)) check(line, `cue ${id}`);
    for (const [id, line] of Object.entries(content.text.tutorial)) {
      if (typeof line === 'string') check(line.replace(/\{hero\}/g, 'Wren'), `text ${id}`);
    }
  });

  it('every help line and Hint line over real battles stays short', () => {
    for (const map of ['millrace', 'sluice', 'reedbeds', 'mill-dam']) {
      let s: GameState = rules.autoDeploy({
        version: 1,
        run: null,
        battle: rules.newBattle(setupForMap(content, map, { seed: 'p15', glassMax: GLASS_MAX })),
      });
      const rng = createRng('p15-bot');
      for (let step = 0; step < 40 && s.battle?.phase === 'player'; step++) {
        const legal = rules.legalActions(s);
        const units = [...new Set(legal.flatMap((a) => ('unit' in a ? [a.unit as UnitId] : [])))];
        const sels: Selection[] = [{ unit: null, ability: null, armed: null }];
        for (const u of units) {
          sels.push({ unit: u, ability: null, armed: null });
          const abs = new Set(
            legal.flatMap((a) =>
              a.type === 'ability' && a.unit === u ? [a.ability as AbilityId] : [],
            ),
          );
          for (const ab of abs) {
            sels.push({ unit: u, ability: ab, armed: null });
            const one = legal.find((a) => a.type === 'ability' && a.unit === u && a.ability === ab);
            if (one) sels.push({ unit: u, ability: ab, armed: one });
          }
        }
        for (const sel of sels) {
          check(
            flowHint(s, legal, sel, 'touch', title, title),
            `${map} help ${JSON.stringify(sel)}`,
          );
        }
        const plan = hintPlan(rules, s);
        // hint37: a first tap with the ★ note leads the move's own line with it: each part is
        // short on its own, and the move line follows the stage 2 rule.
        const one = describeHint(s, plan, true, 1);
        check(one?.note, `${map} hint stage 1 note`);
        hintCheck(one?.note ? one.text.slice(one.note.length) : one?.text, `${map} hint stage 1`);
        hintCheck(describeHint(s, plan, true, 2)?.text, `${map} hint stage 2`);
        const a = chooseBotAction(rules, s, rng);
        if (!a) break;
        s = rules.applyAction(s, a).state;
      }
    }
  });
});

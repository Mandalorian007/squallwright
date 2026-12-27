/**
 * The end-turn forecast's glass is the glass the end turn leaves (polish7, critic6 P2-1): the bot
 * plays real battles across seeds, and before every end turn the forecast's glass, the win's
 * mending included, must equal the glass after the end turn resolves.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { copyPattern } from '../content/testing';
import { chooseBotAction } from '../game/controller/bot';
import { createRules } from '../rules';
import { createRng } from '../rules/rng';
import { GLASS_MAX, MEND_CLEAN, MEND_WIN } from '../rules/run';
import type { GameState } from '../rules/types';
import { forecastGlass, readPreview } from '../ui/readout';
import { firstRunBattle } from './flow';

describe('forecastGlass (polish7, critic6 P2-1)', () => {
  const rules = createRules(loadContent());
  const glassOf = (s: GameState): number => {
    const b = s.battle!;
    return s.run && (b.phase === 'won' || b.phase === 'lost') ? s.run.glass : b.glass;
  };

  it('equals the glass after the end turn resolves, mending included, across seeds', () => {
    let hits = 0;
    for (let i = 1; i <= 24; i++) {
      // The bot plays each turn out, so the sweep sees turns that crack the glass and wins.
      const rng = createRng(`glass/${i}`);
      let s = firstRunBattle(rules, `glass-${i}`);
      // D-032: a run starts on 10 hearts and a win heals 2-3, so start short of full or no win
      // has anything to mend.
      if (s.run) s.run.glass = 4;
      if (s.battle) s.battle.glass = 4;
      for (let step = 0; step < 400 && s.run?.stage === 'battle'; step++) {
        const a = chooseBotAction(rules, s, rng, { rewindChance: 0, undoChance: 0 });
        if (!a) break;
        if (a.type !== 'endTurn') {
          s = rules.applyAction(s, a).state;
          continue;
        }
        const fc = rules.forecastTurn(s);
        const g = forecastGlass(fc);
        const r = rules.applyAction(s, a);
        const after = glassOf(r.state);
        expect(g?.after, `seed glass-${i}, turn ${s.battle?.turn}`).toBe(after);
        const line = readPreview(fc, true);
        if (g && g.mended > 0) {
          // The forecast says the mend, and its numbers add up on their face.
          expect(line.text).toMatch(copyPattern('readout.townMended', { n: g.mended, after }));
          expect(g.before + g.mended).toBe(after);
        }
        hits += fc.summary.housesHit;
        s = r.state;
      }
    }
    // The sweep reaches turns that crack the glass. D-032: the casual wrights mostly win inside
    // their own turn (the last Drowned sinks to an ability), so a win that mends at an end turn
    // is rare; any that happen are checked above, and the next test pins the heal itself.
    expect(hits).toBeGreaterThan(0);
  });

  it('a win heals +2 hearts, a clean win +3, never above 10 (D-032)', () => {
    expect([MEND_WIN, MEND_CLEAN, GLASS_MAX]).toEqual([2, 3, 10]);
    let wins = 0;
    let healed = 0;
    let capped = 0;
    for (let i = 1; i <= 24; i++) {
      const rng = createRng(`heal/${i}`);
      let s = firstRunBattle(rules, `heal-${i}`);
      // Half the seeds start one heart short of full, so the cap is reached.
      const start = i % 2 === 0 ? 9 : 4;
      if (s.run) s.run.glass = start;
      if (s.battle) s.battle.glass = start;
      for (let step = 0; step < 400 && s.run?.stage === 'battle'; step++) {
        const a = chooseBotAction(rules, s, rng, { rewindChance: 0, undoChance: 0 });
        if (!a) break;
        const r = rules.applyAction(s, a);
        const b = r.state.battle!;
        if (b.phase === 'won' && r.state.run) {
          wins++;
          const heal = b.stats.housesHit === 0 ? MEND_CLEAN : MEND_WIN;
          const want = Math.min(GLASS_MAX, b.glass + heal);
          expect(r.state.run.glassMax).toBe(GLASS_MAX);
          expect(r.state.run.glass, `seed heal-${i}`).toBe(want);
          if (want > b.glass) healed++;
          if (b.glass + heal > GLASS_MAX) capped++;
        }
        s = r.state;
      }
    }
    expect(wins).toBeGreaterThan(0);
    expect(healed).toBeGreaterThan(0);
    expect(capped).toBeGreaterThan(0);
  });
});

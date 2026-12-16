import { describe, expect, it } from 'vitest';
import { loadContent } from '../../content';
import { createRules } from '../../rules/index';
import { createRng, type RngState } from '../../rules/rng';
import type {
  Action,
  BattleState,
  GameState,
  MapDef,
  Preview,
  RegionDef,
  RulesApi,
  RunState,
  UpgradeId,
} from '../../rules/types';
import {
  chooseBotAction,
  chooseRunAction,
  MEND_MISSING,
  REGION_ORDER,
  scoreAction,
  scorePreview,
  threatOf,
  UPGRADE_PRIORITY,
} from './bot';
import { createController } from './controller';
import { createFakeRules, fakeBattleState } from './fake-rules';
import { soak } from './testing';

const rules = createFakeRules();

describe('chooseBotAction', () => {
  it('is seeded: the same seed plays the same battle, another seed another', () => {
    const play = (seed: string) =>
      soak(rules, fakeBattleState(rules, 'bot-map'), createRng(seed), { sample: 0 }).actions;
    expect(play('a')).toEqual(play('a'));
    expect(play('a')).not.toEqual(play('b'));
  });

  it('returns null when nothing is legal', () => {
    const done: GameState = { version: 1, run: null, battle: null };
    expect(chooseBotAction(rules, done, createRng(1))).toBeNull();
  });

  it('confirms the deploy, and ends the turn when nothing is worth doing', () => {
    const ctl = createController(rules, { initial: fakeBattleState(rules, 'b1') });
    expect(chooseBotAction(rules, ctl.state, createRng(1))).toEqual({ type: 'confirmDeploy' });
    ctl.dispatch({ type: 'confirmDeploy' });
    let guard = 0;
    let a: Action | null;
    const rng = createRng('t');
    do {
      a = chooseBotAction(rules, ctl.state, rng, { undoChance: 0, rewindChance: 0 });
      if (a) ctl.dispatch(a);
    } while (a && a.type !== 'endTurn' && ++guard < 50);
    expect(a?.type).toBe('endTurn');
  });

  it('prefers kills and never takes an ability that leaves the wrights worse off', () => {
    let killsOffered = 0;
    let killsTaken = 0;
    let abilities = 0;
    let costlyButWorth = 0;
    for (let i = 0; i < 25; i++) {
      const ctl = createController(rules, { initial: fakeBattleState(rules, `pref/${i}`) });
      const rng = createRng(`pref-bot/${i}`);
      for (let step = 0; step < 400; step++) {
        const s = ctl.state;
        const b = s.battle;
        if (!b || b.phase === 'won' || b.phase === 'lost') break;
        const a = chooseBotAction(rules, s, rng, { undoChance: 0, rewindChance: 0 });
        if (!a) break;
        if (b.phase === 'player') {
          const scored = ctl
            .legal()
            .filter((x) => x.type === 'ability')
            .map((x) => ({ x, ...scoreAction(rules, s, x) }));
          const kills = scored.filter((k) => k.preview.summary.kills > 0 && k.score > 0);
          if (kills.length) {
            killsOffered++;
            // A worthwhile kill is on the table: the bot casts, and nothing worse than it.
            expect(a.type).toBe('ability');
            const chosen = scoreAction(rules, s, a).score;
            expect(chosen).toBeGreaterThanOrEqual(Math.max(...kills.map((k) => k.score)) - 0.02);
            if (ctl.preview(a).summary.kills > 0) killsTaken++;
          }
          if (a.type === 'ability') {
            abilities++;
            const { score, preview } = scoreAction(rules, s, a);
            expect(score).toBeGreaterThan(0);
            if (preview.summary.housesHit > 0 || preview.summary.wrightDamage > 0) costlyButWorth++;
          }
        }
        ctl.dispatch(a);
      }
    }
    expect(abilities).toBeGreaterThan(50);
    expect(killsOffered).toBeGreaterThan(5);
    expect(killsTaken / killsOffered).toBeGreaterThan(0.5);
    expect(costlyButWorth).toBeLessThan(abilities / 4);
  });

  it('scores a house hit and a wright hurt below nothing', () => {
    const ctl = createController(rules, { initial: fakeBattleState(rules, 'score') });
    ctl.dispatch({ type: 'confirmDeploy' });
    const s = ctl.state;
    const b = s.battle as BattleState;
    const p = ctl.preview({ type: 'endTurn' });
    const fake = (summary: Preview['summary']): Preview => ({ ...p, summary, events: [] });
    const zero = { housesHit: 0, kills: 0, wrightDamage: 0, wrightsDown: 0 };
    expect(scorePreview(b, fake({ ...zero, housesHit: 1 }))).toBeLessThan(0);
    expect(scorePreview(b, fake({ ...zero, wrightDamage: 1 }))).toBeLessThan(0);
    expect(scorePreview(b, fake({ ...zero, kills: 1 }))).toBeGreaterThan(0);
    expect(threatOf(rules, s)).toBeGreaterThanOrEqual(0);
  });
});

// --- Run stages ---------------------------------------------------------------------------------

const real = createRules(loadContent());
const key = (a: Action) => JSON.stringify(a);

/**
 * Play a whole run with the bot. Every action it picks must be in the rules' legal list, and it
 * returns null only when nothing is legal. Stops at won or lost, or after `cap` actions.
 */
function playRun(r: RulesApi, start: GameState, rng: RngState, cap = 2000) {
  let state = start;
  const actions: Action[] = [];
  const stages = new Set<string>();
  while (actions.length < cap) {
    const stage = state.run?.stage;
    if (stage === 'won' || stage === 'lost') break;
    if (state.battle?.phase !== 'player' && state.battle?.phase !== 'deploy')
      stages.add(stage ?? 'none');
    const legal = r.legalActions(state);
    const a = chooseBotAction(r, state, rng);
    if (!a) {
      expect(legal).toEqual([]);
      break;
    }
    expect(legal.map(key), `stage ${stage}`).toContain(key(a));
    actions.push(a);
    state = r.applyAction(state, a).state;
  }
  return { state, actions, stages };
}

const upgradeStage = (glass: number, owned: UpgradeId[] = [], cores = 1): GameState => {
  const s = real.newRun({ seed: 'core', mode: 'standard', date: null });
  const run = s.run as RunState;
  return {
    ...s,
    run: { ...run, stage: 'upgrade', glass, cores, upgrades: owned, regionsDone: ['reedwater'] },
  };
};

describe('chooseRunAction', () => {
  const region = (r: string): Action => ({ type: 'chooseRegion', region: r });
  const s = upgradeStage(7);

  it('takes regions in REGION_ORDER, then the order offered', () => {
    expect(REGION_ORDER[0]).toBe('reedwater');
    const offered = [region('zz'), region('rime-fens'), region('reedwater'), region('gale-cliffs')];
    expect(chooseRunAction(s, offered)).toEqual(region('reedwater'));
    expect(chooseRunAction(s, offered.slice(0, 2))).toEqual(region('rime-fens'));
    expect(chooseRunAction(s, [region('zz'), region('yy')])).toEqual(region('zz'));
  });

  it('continues from a reward and returns null with nothing legal', () => {
    expect(chooseRunAction(s, [{ type: 'continue' }])).toEqual({ type: 'continue' });
    expect(chooseRunAction(s, [])).toBeNull();
  });

  it('mends the glass when two or more marks are missing, else buys the best upgrade', () => {
    expect(MEND_MISSING).toBe(2);
    for (let glass = 1; glass <= 7; glass++) {
      const state = upgradeStage(glass);
      const a = chooseRunAction(state, real.legalActions(state));
      if (glass <= 5) expect(a, `glass ${glass}`).toEqual({ type: 'mendGlass' });
      else
        expect(a, `glass ${glass}`).toEqual({ type: 'pickUpgrade', upgrade: UPGRADE_PRIORITY[0] });
    }
    // The threshold is an option (balance sweeps use it).
    const low = upgradeStage(4);
    expect(chooseRunAction(low, real.legalActions(low), { mendAt: 3 })).toEqual({
      type: 'pickUpgrade',
      upgrade: UPGRADE_PRIORITY[0],
    });
  });

  it('follows UPGRADE_PRIORITY past owned upgrades, and an upgrade order given as an option', () => {
    expect([...UPGRADE_PRIORITY].sort()).toEqual(
      ['arc', 'crosswind', 'glacier', 'grounded', 'headwind', 'shatter'].sort(),
    );
    const owned = UPGRADE_PRIORITY.slice(0, 2);
    const state = upgradeStage(7, owned);
    expect(chooseRunAction(state, real.legalActions(state))).toEqual({
      type: 'pickUpgrade',
      upgrade: UPGRADE_PRIORITY[2],
    });
    expect(
      chooseRunAction(state, real.legalActions(state), { upgradePriority: ['headwind'] }),
    ).toEqual({ type: 'pickUpgrade', upgrade: 'headwind' });
  });

  it('spends a core on the glass rather than waste it, and skips only when nothing else is left', () => {
    const all = [...UPGRADE_PRIORITY];
    const room = upgradeStage(6, all);
    expect(chooseRunAction(room, real.legalActions(room))).toEqual({ type: 'mendGlass' });
    expect(chooseRunAction(room, [{ type: 'skipUpgrade' }])).toEqual({ type: 'skipUpgrade' });
  });

  it('draws no randomness between battles', () => {
    const rng = createRng('quiet');
    const before = JSON.stringify(rng);
    const state = upgradeStage(3);
    chooseBotAction(real, state, rng);
    chooseBotAction(real, real.newRun({ seed: 'q', mode: 'standard', date: null }), rng);
    expect(JSON.stringify(rng)).toBe(before);
  });
});

describe('bot full runs', () => {
  it('gives a legal action at every stage of a real run, the core screen included', () => {
    const { state, stages } = playRun(
      real,
      real.newRun({ seed: 'stages', mode: 'standard', date: null }),
      createRng('stages-bot'),
    );
    expect(['won', 'lost']).toContain(state.run?.stage);
    expect(stages.has('chooseRegion')).toBe(true);
    expect(stages.has('reward')).toBe(true);
    // The real prototype run ends at the final, so the core screen is checked from a set-up state,
    // at every glass and with every upgrade owned or not.
    for (let glass = 1; glass <= 7; glass++) {
      for (const owned of [[], UPGRADE_PRIORITY.slice(0, 3), [...UPGRADE_PRIORITY]]) {
        const s = upgradeStage(glass, owned);
        const legal = real.legalActions(s);
        const a = chooseBotAction(real, s, createRng('core'));
        if (legal.length === 0) expect(a).toBeNull();
        else expect(legal.map(key)).toContain(key(a as Action));
      }
    }
  });

  it('plays the same real run for the same seed, and another run for another seed', () => {
    const run = (seed: string) =>
      playRun(real, real.newRun({ seed, mode: 'standard', date: null }), createRng(`bot/${seed}`))
        .actions;
    const a = run('det');
    expect(run('det')).toEqual(a);
    expect(run('det-2')).not.toEqual(a);
  });

  it('ends every real run in won or lost within a sane number of actions', () => {
    const outcomes = { won: 0, lost: 0 };
    let most = 0;
    for (let i = 0; i < 40; i++) {
      const start = real.newRun({ seed: `full/${i}`, mode: 'standard', date: null });
      const { state, actions } = playRun(real, start, createRng(`full-bot/${i}`), 600);
      const stage = state.run?.stage as 'won' | 'lost';
      expect(['won', 'lost'], `run ${i}`).toContain(stage);
      outcomes[stage]++;
      most = Math.max(most, actions.length);
    }
    // Three battles take about 90 actions (pnpm balance: at most about 110).
    expect(most).toBeLessThan(250);
    expect(outcomes.won).toBeGreaterThan(0);
  }, 60_000);

  it('plays a real three-region route through every core screen to the end', () => {
    // The route shape of R-14.1 from today's content, as `pnpm balance` builds it: three regions
    // that copy Reedwater, each ending in the-eye played as a region boss (a core), then the Bay.
    const content = loadContent();
    const reed = content.regions.reedwater as RegionDef;
    const eye = content.maps[reed.bossMap] as MapDef;
    const boss: MapDef = { ...eye, id: 'the-eye-boss', kind: 'boss' };
    const regions: Record<string, RegionDef> = {
      bay: { ...reed, id: 'bay', order: 'last', battles: 0, mapPool: [] },
    };
    for (const id of ['region-a', 'region-b', 'region-c'])
      regions[id] = { ...reed, id, order: 'free', bossMap: boss.id };
    const route = createRules({ ...content, maps: { ...content.maps, [boss.id]: boss }, regions });
    const spent = new Set<string>();
    let won = 0;
    for (let i = 0; i < 30; i++) {
      const start = route.newRun({ seed: `route/${i}`, mode: 'standard', date: null });
      const { state, actions, stages } = playRun(route, start, createRng(`route-bot/${i}`), 1500);
      expect(['won', 'lost'], `route ${i}`).toContain(state.run?.stage);
      if (state.run?.stage === 'won') {
        won++;
        expect(stages.has('upgrade')).toBe(true);
        expect(state.run.regionsDone).toEqual(['region-a', 'region-b', 'region-c', 'bay']);
      }
      for (const a of actions)
        if (a.type === 'pickUpgrade' || a.type === 'mendGlass') spent.add(a.type);
      expect(actions.length).toBeLessThan(800);
    }
    expect(won).toBeGreaterThan(0);
    expect(spent.has('pickUpgrade')).toBe(true);
  }, 60_000);

  it('plays fake runs through the core screen to the end, deterministically', () => {
    const r = createFakeRules();
    let cores = 0;
    for (let i = 0; i < 6; i++) {
      const start = r.newRun({ seed: `fake-run/${i}`, mode: 'standard', date: null });
      const one = playRun(r, start, createRng(`fake-run-bot/${i}`), 800);
      expect(['won', 'lost']).toContain(one.state.run?.stage);
      expect(playRun(r, start, createRng(`fake-run-bot/${i}`), 800).actions).toEqual(one.actions);
      if (one.stages.has('upgrade')) cores++;
    }
    expect(cores).toBeGreaterThan(0);
  }, 60_000);
});

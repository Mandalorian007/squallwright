import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../../content';
import { createRules } from '../../rules/index';
import { createRng, type RngState } from '../../rules/rng';
import { depth } from '../../rules/test/depth';
import type {
  Action,
  BattleState,
  GameState,
  Preview,
  RulesApi,
  RunState,
  UpgradeId,
} from '../../rules/types';
import {
  BOSS_DAMAGE,
  bossInPlay,
  chooseBotAction,
  chooseRunAction,
  isBossUnit,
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
    const battles = depth(10, 25);
    for (let i = 0; i < battles; i++) {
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
    // Over 2 abilities and 0.2 kills offered a battle (50 and 5 of 25).
    expect(abilities).toBeGreaterThan(battles * 2);
    expect(killsOffered).toBeGreaterThan(battles / 5);
    expect(killsTaken / killsOffered).toBeGreaterThan(0.5);
    expect(costlyButWorth).toBeLessThan(abilities / 4);
    // battles13: a clear shore waits for the last wave, so these battles run long (25 take ~20 s
    // alone, past 30 s on a loaded machine): 10 by default, 25 under DEEP=1, and a budget.
  }, 300_000);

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

describe('the novice (balance2: the human proxy)', () => {
  const novice = { skill: 'novice' } as const;
  const pack = loadContent();
  const real = createRules(pack);
  const battle = (map: string): GameState => ({
    version: 1,
    run: null,
    battle: real.newBattle(setupForMap(pack, map, { seed: 'novice' })),
  });

  it('plays legal actions to the end of a real battle, the same way for the same seed', () => {
    const play = (seed: string) =>
      soak(real, battle('millrace'), createRng(seed), { sample: 0, bot: novice });
    const a = play('n1');
    expect(['won', 'lost']).toContain(a.outcome);
    expect(play('n1').actions).toEqual(a.actions);
    expect(play('n2').actions).not.toEqual(a.actions);
  });

  it('never undoes or rewinds, and leaves the strong bot as it was', () => {
    const start = () => battle('mill-dam');
    const weak = soak(real, start(), createRng('n3'), { sample: 0, bot: novice }).actions;
    expect(weak.some((a) => a.type === 'undoMove' || a.type === 'rewind')).toBe(false);
    const strong = (bot?: { skill: 'strong' }) =>
      soak(real, start(), createRng('n3'), { sample: 0, bot }).actions;
    expect(strong({ skill: 'strong' })).toEqual(strong());
    expect(strong()).not.toEqual(weak);
  });
});

describe('boss fights', () => {
  const pack = loadContent();
  const battleOf = (map: string) =>
    real.newBattle(setupForMap(pack, map, { seed: `boss/${map}` })) as BattleState;

  it('knows a boss by its size, or by never being spawned in a boss battle', () => {
    const b = battleOf('blowhole');
    const mouth = b.units.find((u) => u.side === 'drowned') as BattleState['units'][number];
    expect(mouth.size).toBe(2);
    expect(isBossUnit(b, mouth)).toBe(true);
    expect(bossInPlay(b)).toBe(true);
    // A size-1 boss (the bosses lane's Dredger or Choir): not in the battle's enemy pool.
    const small = { ...mouth, id: 'd9', def: 'dredger', size: 1 as const };
    expect(isBossUnit({ ...b, units: [small] }, small)).toBe(true);
    // A Drowned the battle can spawn is no boss, nor is anything in a regular battle but size 2.
    const pooled = { ...small, def: b.enemyPool[0]?.def ?? 'beetle' };
    expect(isBossUnit({ ...b, enemyPool: [{ def: pooled.def, weight: 1 }] }, pooled)).toBe(false);
    expect(isBossUnit({ ...b, kind: 'battle' }, small)).toBe(false);
    const wren = b.units.find((u) => u.side === 'wright');
    if (wren) expect(isBossUnit(b, wren)).toBe(false);
    expect(bossInPlay(battleOf('weir'))).toBe(false);
  });

  it('values boss damage above a wright hurt, and a won battle above all', () => {
    const b = battleOf('blowhole');
    const mouth = b.units.find((u) => isBossUnit(b, u)) as BattleState['units'][number];
    const s: GameState = { version: 1, run: null, battle: b };
    const p = real.previewAction(s, { type: 'confirmDeploy' });
    const zero = { housesHit: 0, kills: 0, wrightDamage: 0, wrightsDown: 0 };
    const hit = {
      type: 'damage' as const,
      unit: mouth.id,
      at: { x: mouth.x, y: mouth.y },
      source: 'bump' as const,
      base: 1,
      amount: 1,
      hpBefore: 8,
      hpAfter: 7,
      mods: [],
    };
    // A wright bumped into the boss for 1, the boss hurt for 1: worth it.
    const bump: Preview = { ...p, summary: { ...zero, wrightDamage: 1 }, events: [hit] };
    expect(BOSS_DAMAGE).toBeGreaterThan(6);
    expect(scorePreview(b, bump)).toBeGreaterThan(0);
    const won: Preview = {
      ...p,
      summary: { ...zero, wrightDamage: 2 },
      events: [],
      state: { ...p.state, battle: { ...(p.state.battle as BattleState), phase: 'won' } },
    };
    expect(scorePreview(b, won)).toBeGreaterThan(400);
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

/** The highest-priority upgrade the rules actually offer (the offer is spread across heroes). */
const bestOffered = (state: GameState): UpgradeId => {
  const offered = real
    .legalActions(state)
    .flatMap((x) => (x.type === 'pickUpgrade' ? [x.upgrade] : []));
  const found = UPGRADE_PRIORITY.find((u) => offered.includes(u));
  if (!found) throw new Error('no upgrade offered');
  return found;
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
    for (let glass = 1; glass <= 10; glass++) {
      const state = upgradeStage(glass);
      const a = chooseRunAction(state, real.legalActions(state));
      if (glass <= 8) expect(a, `glass ${glass}`).toEqual({ type: 'mendGlass' });
      else
        expect(a, `glass ${glass}`).toEqual({ type: 'pickUpgrade', upgrade: bestOffered(state) });
    }
    // The threshold is an option (balance sweeps use it).
    const low = upgradeStage(4);
    expect(chooseRunAction(low, real.legalActions(low), { mendAt: 3 })).toEqual({
      type: 'pickUpgrade',
      upgrade: bestOffered(low),
    });
  });

  it('follows UPGRADE_PRIORITY past owned upgrades, and an upgrade order given as an option', () => {
    expect([...UPGRADE_PRIORITY].sort()).toEqual(
      [
        'arc',
        'crosswind',
        'gale',
        'glacier',
        'grounded',
        'headwind',
        'hoarfrost',
        'insulate',
        'splinter',
      ].sort(),
    );
    const owned = UPGRADE_PRIORITY.slice(0, 2);
    const state = upgradeStage(10, owned);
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
    for (let glass = 1; glass <= 10; glass++) {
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
    for (let i = 0; i < depth(12, 40); i++) {
      const start = real.newRun({ seed: `full/${i}`, mode: 'standard', date: null });
      const { state, actions } = playRun(real, start, createRng(`full-bot/${i}`), 3000);
      const stage = state.run?.stage as 'won' | 'lost';
      expect(['won', 'lost'], `run ${i}`).toContain(stage);
      outcomes[stage]++;
      most = Math.max(most, actions.length);
    }
    // The real route is 10 battles, about 360 actions (pnpm balance). A boss the bot cannot finish
    // can run far longer (D-025: a bot gap, not a rule), so this cap only rules out endless runs.
    expect(most).toBeLessThan(3000);
    expect(outcomes.won).toBeGreaterThan(0);
  }, 300_000);

  it('plays the real route (R-14.1, D-024) through every core screen to the end', () => {
    const spent = new Set<string>();
    let won = 0;
    for (let i = 0; i < depth(12, 30); i++) {
      const start = real.newRun({ seed: `route/${i}`, mode: 'standard', date: null });
      const { state, actions, stages } = playRun(real, start, createRng(`route-bot/${i}`), 3000);
      expect(['won', 'lost'], `route ${i}`).toContain(state.run?.stage);
      if (state.run?.stage === 'won') {
        won++;
        expect(stages.has('upgrade')).toBe(true);
        expect(state.run.regionsDone).toHaveLength(4);
        expect(state.run.regionsDone.at(-1)).toBe('drowned-bay');
      }
      for (const a of actions)
        if (a.type === 'pickUpgrade' || a.type === 'mendGlass') spent.add(a.type);
    }
    expect(won).toBeGreaterThan(0);
    expect(spent.has('pickUpgrade')).toBe(true);
  }, 300_000);

  it('finishes every boss fight in under 150 actions (bot2: the stalls are gone)', () => {
    // Every boss and final map, from a full glass, as `pnpm balance` plays it. The bot used to
    // lose Wren to a careless step and then stall for hundreds of turns with nothing able to hurt
    // the boss (the worst was 3236 actions). 300 seeds of every boss map now end within 115.
    const pack = loadContent();
    const bossMaps = Object.values(pack.maps).filter((m) => !m.dev && m.kind !== 'battle');
    expect(bossMaps.length).toBeGreaterThanOrEqual(4);
    for (const map of bossMaps) {
      let won = 0;
      for (let i = 0; i < 12; i++) {
        const setup = setupForMap(pack, map.id, { seed: `balance/${map.id}/${i}` });
        let state: GameState = { version: 1, run: null, battle: real.newBattle(setup) };
        const rng = createRng(`balance-bot/${map.id}/${i}`);
        let actions = 0;
        while (actions < 400) {
          const b = state.battle as BattleState;
          if (b.phase === 'won' || b.phase === 'lost') break;
          const a = chooseBotAction(real, state, rng);
          if (!a) break;
          if (b.phase === 'player') actions++;
          state = real.applyAction(state, a).state;
        }
        const phase = state.battle?.phase;
        expect(['won', 'lost'], `${map.id} seed ${i}`).toContain(phase);
        expect(actions, `${map.id} seed ${i}`).toBeLessThan(150);
        if (phase === 'won') won++;
      }
      expect(won, map.id).toBeGreaterThan(6);
    }
  }, 300_000);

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
  }, 300_000);
});

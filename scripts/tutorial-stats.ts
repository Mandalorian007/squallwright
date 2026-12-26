// roster16: the tutorial run's first three battles with the joining party, played by the bots.
// Usage: node scripts/tutorial-stats.ts [seeds]
import { runnerImport } from 'vite';

// biome-ignore lint/suspicious/noExplicitAny: a dev script over modules loaded at run time.
type Any = any;

async function load(id: string): Promise<Any> {
  const { module } = await runnerImport<Record<string, unknown>>(id, { logLevel: 'silent' });
  return module;
}
const seeds = Number(process.argv[2] ?? 100);
const content = await load('./src/content/index.ts');
const { createRules } = await load('./src/rules/index.ts');
const { createRng } = await load('./src/rules/rng.ts');
const { chooseBotAction } = await load('./src/game/controller/bot.ts');
const { hintPlan } = await load('./src/game/controller/assist.ts');
const { tutorialRunBattle } = await load('./src/scenes/flow.ts');
const rules = createRules(content.loadContent());
const BOTS: Record<string, Any> = {
  hint: { skill: 'strong', hint: true },
  novice: { skill: 'novice' },
  casual: { skill: 'novice', blindChance: 0.65, noise: 8 },
};
for (const [name, bot] of Object.entries(BOTS)) {
  const acc = [0, 1, 2].map(() => ({ n: 0, won: 0, turns: 0, hits: 0, t1: 0, heroes: 0, map: '' }));
  for (let i = 1; i <= seeds; i++) {
    let state: Any = tutorialRunBattle(rules, `tut-${i}`);
    const rng = createRng(`tut-bot/${name}/${i}`);
    for (let bi = 0; bi < 3; bi++) {
      state = rules.autoDeploy(state);
      const a = acc[bi]!;
      a.map = state.battle.mapId;
      a.heroes = state.battle.units.filter((u: Any) => u.side === 'wright').length;
      let planned: Any = null;
      for (let n = 0; n < 400 && state.battle.phase === 'player'; n++) {
        const b = state.battle;
        let act: Any;
        if (bot.hint) {
          const prev = planned && planned.seq === b.seq ? planned.plan : null;
          planned = null;
          const plan: Any = hintPlan(rules, state, prev);
          if (plan?.kind === 'step' && plan.action) {
            act = plan.action;
            if (act.type === 'move' && plan.follow)
              planned = { plan, seq: rules.previewAction(state, act).state.battle?.seq ?? -1 };
          } else act = { type: 'endTurn' };
        } else act = chooseBotAction(rules, state, rng, { ...bot, undoChance: 0, rewindChance: 0 });
        if (!act) break;
        state = rules.applyAction(state, act).state;
      }
      const b = state.battle;
      a.n++;
      a.turns += b.turn;
      a.hits += b.stats.housesHit;
      if (b.phase === 'won') a.won++;
      if (b.phase === 'won' && b.result?.reason === 'shoreCleared' && b.turn <= 1) a.t1++;
      if (b.phase !== 'won') break;
      state = rules.applyAction(state, { type: 'continue' }).state;
    }
  }
  for (const [bi, a] of acc.entries())
    console.log(
      `${name.padEnd(7)} B${bi + 1} ${a.map.padEnd(9)} heroes ${a.heroes} won ${a.won}/${a.n} turns ${(a.turns / a.n).toFixed(2)} houseHits ${(a.hits / a.n).toFixed(2)} t1 ${a.t1}`,
    );
}

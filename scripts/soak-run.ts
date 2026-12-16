// Full-run soak: the controller bot plays whole runs (newRun, regions, battles, rewards and
// upgrades, to won or lost) with the real rules and content, for N seeds, and checks as it goes.
//
//   pnpm soak:run              100 seeds
//   pnpm soak:run -- 100       100 seeds
//   pnpm soak:run -- 50 0.5    50 seeds, check half of the battle actions against their preview
//
// Each seed is played twice:
//   pass A  one controller from newRun to the end, saving after every dispatch;
//   pass B  the same seed, but at every stage change and every new turn the controller is thrown
//           away and a fresh one is resumed from the save (what a reload does).
// It asserts:
//   - nothing throws, every bot action is legal, and every run ends (won or lost);
//   - the save round-trips at every stage: `resume(save)` equals the live state (both passes);
//   - no preview mismatch: sampled battle actions' `previewAction` equals what the dispatch did;
//   - determinism: A and B end in the same state with the same actions (if not, A is run again
//     to tell a non-deterministic rules call from a save that changes the game);
//   - the run replays from (initial, actions) to the same final state.
// It prints the win rate, how far runs get, and the time per run. Exit code 1 on any failure.
//
// The modules load through Vite's module runner, as in scripts/balance.ts.

import { runnerImport } from 'vite';

type Mod = Record<string, unknown>;
// biome-ignore lint/suspicious/noExplicitAny: the modules are typed in the app, not here.
type Any = any;

async function load(id: string): Promise<Any> {
  const { module } = await runnerImport<Mod>(id, { logLevel: 'silent' });
  return module;
}

const args = process.argv.slice(2).filter((a) => a !== '--');
const seeds = Number(args[0] ?? 100);
const sample = Number(args[1] ?? 0.25);
const MAX_STEPS = 20_000;

const content = await load('./src/content/index.ts');
const { createRules } = await load('./src/rules/index.ts');
const { createRng, nextFloat } = await load('./src/rules/rng.ts');
const ctlMod = await load('./src/game/controller/index.ts');
const { MemoryStorage } = await load('@thunderclap-engine/engine/save');
const { chooseBotAction, createController, createRunSave, resume, replay } = ctlMod;

const rules = createRules(content.loadContent());
const json = (v: unknown) => JSON.stringify(v);

interface RunResult {
  seed: string;
  outcome: 'won' | 'lost';
  steps: number;
  battles: number;
  battlesWon: number;
  regions: number;
  stages: number;
  saves: number;
  previews: number;
  final: string;
  actions: string;
  ms: number;
}

/** The point at which a reload is exercised: a stage change, or a new turn in a battle. */
const marker = (s: Any): string =>
  `${s.run?.stage}|${s.run?.region}|${s.run?.battleIndex}|${s.battle?.turn ?? '-'}|${s.battle?.phase ?? '-'}`;

function playRun(seed: string, reload: boolean): RunResult {
  const t0 = performance.now();
  const save = createRunSave({ storage: new MemoryStorage(), debounceMs: 0, autoFlush: false });
  const initial = rules.newRun({ seed, mode: 'standard', date: null });
  let ctl = createController(rules, { initial, save, warn: (m: string) => fail(seed, m) });
  // The bot's own stream, untouched by the checks (their draws come from `check`).
  const bot = createRng(`soak-run-bot/${seed}`);
  const check = createRng(`soak-run-check/${seed}`);
  const actions: Any[] = [];
  let steps = 0;
  let stages = 0;
  let saves = 0;
  let previews = 0;
  let battles = 0;
  let last = marker(ctl.state);
  let lastStage = ctl.state.run?.stage;
  for (;;) {
    const stage = ctl.state.run?.stage;
    if (stage === 'won' || stage === 'lost') break;
    if (steps >= MAX_STEPS) fail(seed, `no end after ${MAX_STEPS} dispatches (stage ${stage})`);
    const action = chooseBotAction(rules, ctl.state, bot);
    if (!action) fail(seed, `the bot found nothing to do at stage ${stage}`);
    if (!ctl.isLegal(action)) fail(seed, `the bot chose an illegal ${json(action)}`);
    // The board tells the truth: what the preview showed is what happens (P0).
    let expected: Any = null;
    if (stage === 'battle' && ctl.state.battle?.phase === 'player' && nextFloat(check) < sample) {
      expected = rules.previewAction(ctl.state, action);
    }
    const events = ctl.dispatch(action);
    actions.push(action);
    steps++;
    if (expected) {
      if (json(events) !== json(expected.events) || json(ctl.state) !== json(expected.state)) {
        fail(seed, `preview mismatch (P0) for ${json(action)} at step ${steps}`);
      }
      previews++;
    }
    const now = marker(ctl.state);
    if (now !== last) {
      last = now;
      if (ctl.state.run?.stage !== lastStage) {
        lastStage = ctl.state.run?.stage;
        stages++;
        if (lastStage === 'battle') battles++;
      }
      // Save round-trip: what a reload would read is the live state.
      save.flush();
      const back = resume(save, { warn: (m: string) => fail(seed, m) });
      if (json(back) !== json(ctl.state)) fail(seed, `save round-trip differs at ${now}`);
      saves++;
      if (reload) ctl = createController(rules, { save, warn: (m: string) => fail(seed, m) });
    }
  }
  const run = ctl.state.run;
  if (!reload) {
    const again = replay(rules, initial, actions);
    if (json(again.state) !== json(ctl.state)) fail(seed, 'the run does not replay');
  }
  return {
    seed,
    outcome: run.stage,
    steps,
    battles,
    battlesWon: run.totals?.battlesWon ?? 0,
    regions: run.regionsDone.length,
    stages,
    saves,
    previews,
    final: json(ctl.state),
    actions: json(actions),
    ms: performance.now() - t0,
  };
}

class SoakFailure extends Error {}
function fail(seed: string, msg: string): never {
  throw new SoakFailure(`${seed}: ${msg}`);
}

const failures: string[] = [];
const results: RunResult[] = [];
const t0 = performance.now();
for (let i = 0; i < seeds; i++) {
  const seed = `soak-run/${i}`;
  try {
    const a = playRun(seed, false);
    const b = playRun(seed, true);
    if (a.final !== b.final || a.actions !== b.actions) {
      const a2 = playRun(seed, false);
      const why =
        a2.final !== a.final || a2.actions !== a.actions
          ? 'not deterministic: the same seed played twice differs'
          : 'resuming from the save changes the run';
      fail(seed, why);
    }
    results.push(a, b);
    const r = a;
    console.log(
      `${seed.padEnd(14)} ${r.outcome.padEnd(4)} regions ${r.regions} battles ${r.battlesWon}/${r.battles}` +
        `  ${r.steps} steps  ${r.saves} saves  ${r.previews} previews  ${(r.ms / 1000).toFixed(2)} s`,
    );
  } catch (e) {
    const msg = e instanceof SoakFailure ? e.message : `${seed}: threw ${String(e)}`;
    failures.push(msg);
    console.log(`FAIL ${msg}`);
    if (!(e instanceof SoakFailure) && e instanceof Error && e.stack) console.log(e.stack);
  }
}

const passA = results.filter((_, i) => i % 2 === 0);
const n = passA.length;
const sum = (f: (r: RunResult) => number) => passA.reduce((s, r) => s + f(r), 0);
const won = passA.filter((r) => r.outcome === 'won').length;
const times = passA.map((r) => r.ms).sort((x, y) => x - y);
const pct = (q: number) => times[Math.min(times.length - 1, Math.floor(q * times.length))] ?? 0;
const regionsHist: Record<number, number> = {};
for (const r of passA) regionsHist[r.regions] = (regionsHist[r.regions] ?? 0) + 1;

console.log('\nFull-run soak (real rules, controller bot)');
console.log(`  seeds        ${seeds} (${n} completed, ${failures.length} failed)`);
if (n > 0) {
  console.log(`  win rate     ${((100 * won) / n).toFixed(1)}% (${won}/${n})`);
  console.log(
    `  regions done ${Object.entries(regionsHist)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ')}`,
  );
  console.log(
    `  per run      ${(sum((r) => r.battles) / n).toFixed(1)} battles, ${(sum((r) => r.steps) / n).toFixed(0)} dispatches, ${(sum((r) => r.saves) / n).toFixed(0)} save round-trips, ${(sum((r) => r.previews) / n).toFixed(0)} preview checks`,
  );
  console.log(
    `  time per run mean ${(sum((r) => r.ms) / n / 1000).toFixed(2)} s, p50 ${(pct(0.5) / 1000).toFixed(2)} s, max ${(pct(1) / 1000).toFixed(2)} s (pass A; pass B replays from saves)`,
  );
}
console.log(`  total        ${((performance.now() - t0) / 1000).toFixed(1)} s`);
if (failures.length > 0) {
  console.log(`\n${failures.length} failure(s):\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log('  ok: no throws, deterministic, saves round-trip, previews tell the truth');

// Corrupt / old-version localStorage per slot: boot, read title, tap the primary button, record scene + errors.
import { btns, context, launch, ready, scene, shot, URL, watch } from './lib.mjs';

const P = 'thunderclap:squallwright:';
const SLOTS = [
  'run',
  'retry',
  'tutorial',
  'intros',
  'audio',
  'hud',
  'daily',
  'boot',
  'sw-name',
  'sw-claim',
];
const BAD = {
  junk: '{not json',
  nul: 'null',
  str: '"hello"',
  num: '42',
  emptyEnv: '{"v":1,"t":0,"d":null}',
  futureEnv: '{"v":99,"t":0,"d":{}}',
  oldPayload: '{"v":1,"t":0,"d":{"version":0,"state":{"battle":{}}}}',
  wrongShape:
    '{"v":1,"t":0,"d":{"version":1,"state":{"version":1,"run":{"stage":"bogus"},"battle":{"units":"x"}},"seen":"x","finished":"y","master":5,"days":7,"used":3}}',
};
// A real save to mutate: start a run and grab its run slot.
const b = await launch();
const seedCtx = await context(b, { introsSeen: true });
const sp = await seedCtx.newPage();
watch(sp);
await sp.goto(URL);
await ready(sp);
await sp.getByRole('button', { name: /start/i }).tap();
await sp.waitForFunction(() => window.__sw?.battle);
await sp.waitForTimeout(800);
const real = JSON.parse(await sp.evaluate((k) => localStorage.getItem(k), P + 'run'));
await seedCtx.close();
const mut = (f) => {
  const r = structuredClone(real);
  f(r.d.state);
  return JSON.stringify(r);
};
const RUN_EXTRA = {
  runMissingBattle: mut((s) => {
    s.battle = null;
  }),
  unitsGone: mut((s) => {
    s.battle.units = [];
  }),
  unknownMap: mut((s) => {
    s.battle.mapId = 'nowhere';
  }),
  hpNaN: mut((s) => {
    for (const u of s.battle.units) u.hp = 'x';
  }),
  glassZero: mut((s) => {
    s.run.glass = 0;
  }),
  stageReward: mut((s) => {
    s.run.stage = 'reward';
  }),
  badRegion: mut((s) => {
    s.run.region = 'atlantis';
  }),
};
const cases = [];
for (const slot of SLOTS) for (const [n, v] of Object.entries(BAD)) cases.push([slot, n, v]);
for (const [n, v] of Object.entries(RUN_EXTRA)) cases.push(['run', n, v]);
const rows = [];
for (const [slot, name, val] of cases) {
  const c = await context(b);
  await c.addInitScript(
    ([k, v]) => {
      if (!sessionStorage.done) {
        sessionStorage.done = 1;
        localStorage.setItem(k, v);
      }
    },
    [P + slot, val],
  );
  const p = await c.newPage();
  const log = watch(p);
  let res = '';
  try {
    await p.goto(URL);
    await ready(p);
    await p.waitForTimeout(300);
    const s1 = await scene(p);
    const bt = await btns(p);
    const primary = p
      .locator('button', { hasText: /^(start|continue)/i })
      .filter({ visible: true })
      .first();
    if (await primary.count()) {
      await primary.tap({ timeout: 3000 });
      await p.waitForTimeout(1500);
    }
    const s2 = await scene(p);
    res = `${s1}[${bt[0] ?? ''}] -> ${s2}`;
    if ((s2 !== 'battle' && s2 !== 'run') || log.some((l) => !l.includes('vertex count')))
      await shot(p, `50-corrupt-${slot}-${name}`);
  } catch (e) {
    res = 'ERR ' + e.message.split('\n')[0];
    await shot(p, `50-corrupt-${slot}-${name}`).catch(() => {});
  }
  const errs = log.filter((l) => !l.includes('vertex count'));
  rows.push(
    `${slot}/${name}: ${res}${errs.length ? '\n    ' + errs.join('\n    ').slice(0, 600) : ''}`,
  );
  await c.close();
}
console.log(rows.join('\n'));
await b.close();

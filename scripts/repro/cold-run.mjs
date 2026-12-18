// A cold first-time player (fresh storage, intro cards unseen) plays a whole run by following Hint ->
// Confirm, else End turn. Logs every screen, intro card (with turn and phase), and reloads on the
// reward/upgrade screen and on the run-end screen to check resume. 390x844 touch.
import { btns, context, launch, ready, scene, shot, URL, watch } from './lib.mjs';

const b = await launch();
const c = await context(b);
const p = await c.newPage();
const log = watch(p);
await p.goto(URL);
await ready(p);
await p.getByRole('button', { name: 'Start' }).tap();
const T0 = Date.now();
const t = () => ((Date.now() - T0) / 1000).toFixed(1);
const vis = (sel) =>
  p.evaluate((s) => {
    const e = document.querySelector(s);
    return !!e && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden';
  }, sel);
const tapIf = async (re) => {
  const l = p.locator('button', { hasText: re }).filter({ visible: true });
  if (await l.count()) {
    const e = l.first();
    if (await e.isEnabled()) {
      await e.tap({ timeout: 2000 }).catch(() => {});
      return true;
    }
  }
  return false;
};
let lastKey = '';
let n = 0;
let reloadedReward = false;
let reloadedEnd = false;
const intros = [];
const deadline = Date.now() + 9 * 60_000;
while (Date.now() < deadline) {
  await p.waitForTimeout(250);
  const sc = await scene(p);
  const runScreen = await p.evaluate(
    () => document.querySelector('[data-testid="run"]')?.dataset.screen ?? null,
  );
  const st = await p
    .evaluate(() => {
      const b = window.__sw?.battle;
      if (!b) return null;
      const s = b.state();
      return {
        turn: s.battle?.turn,
        phase: s.battle?.phase,
        map: s.battle?.mapId,
        busy: b.busy(),
        stage: s.run?.stage,
        glass: s.run?.glass,
        outcome: s.battle?.outcome,
      };
    })
    .catch(() => null);
  const key = `${sc}/${runScreen}/${st?.map}/${st?.stage}`;
  if (key !== lastKey) {
    console.log(t(), 'SCREEN', key, JSON.stringify(st), (await btns(p)).slice(0, 6).join(' | '));
    await shot(
      p,
      `80-cold-${String(++n).padStart(2, '0')}-${(sc + '-' + (runScreen ?? st?.map ?? '')).replace(/[^a-z0-9-]/gi, '')}`,
    );
    lastKey = key;
  }
  if (await vis('.sw-intro')) {
    const txt = await p.evaluate(() =>
      document.querySelector('.sw-intro')?.innerText.replace(/\s+/g, ' ').slice(0, 80),
    );
    intros.push(`${t()}s turn ${st?.turn} ${st?.phase} busy=${st?.busy}: ${txt}`);
    console.log(t(), 'INTRO', intros.at(-1));
    await shot(p, `81-intro-${intros.length}`);
    await p
      .locator('.sw-intro')
      .tap({ position: { x: 20, y: 20 } })
      .catch(() => {});
    await p.waitForTimeout(400);
    continue;
  }
  if (sc === 'battle' && st && !st.busy && st.phase === 'player') {
    // Tutorial "Next" pill, then Hint -> Confirm, else End turn (+Confirm).
    if (await tapIf(/^Next/)) continue;
    if (await tapIf(/^Hint$/)) {
      await p.waitForTimeout(500);
      if (await tapIf(/^Confirm/)) {
        await p.waitForTimeout(300);
        continue;
      }
    }
    if (await tapIf(/end turn/i)) {
      await p.waitForTimeout(250);
      if (!(await p.evaluate(() => window.__sw.battle.busy()))) await tapIf(/confirm|end turn/i);
    }
    continue;
  }
  if (sc === 'battle' && st?.busy) continue;
  // Result panels and run screens.
  if ((runScreen === 'reward' || runScreen === 'upgrade') && !reloadedReward) {
    reloadedReward = true;
    const before = await btns(p);
    await p.reload();
    await ready(p);
    await p.waitForTimeout(800);
    console.log(
      t(),
      'RELOAD on',
      runScreen,
      'before',
      before.slice(0, 4).join('|'),
      '-> title buttons',
      (await btns(p)).slice(0, 3).join('|'),
    );
    await shot(p, '82-reload-on-reward-title');
    await tapIf(/^Continue/);
    await p.waitForTimeout(1200);
    console.log(
      t(),
      'after Continue: scene',
      await scene(p),
      await p.evaluate(() => document.querySelector('[data-testid="run"]')?.dataset.screen),
      (await btns(p)).slice(0, 4).join('|'),
    );
    await shot(p, '83-reload-on-reward-resumed');
    continue;
  }
  if ((runScreen === 'won' || runScreen === 'lost') && !reloadedEnd) {
    reloadedEnd = true;
    await p.waitForTimeout(2500);
    await shot(p, `84-run-end-${runScreen}`);
    const bt = await btns(p);
    await p.reload();
    await ready(p);
    await p.waitForTimeout(800);
    console.log(
      t(),
      'RELOAD on run end',
      bt.join('|'),
      '-> scene',
      await scene(p),
      (await btns(p)).join('|'),
    );
    await shot(p, '85-after-reload-on-run-end');
    break;
  }
  if (await tapIf(/^(Continue|Set out|Next|Fight|Start|Onward|Go)/i)) continue;
  // An upgrade choice: first card-like button.
  const pick = p
    .locator('[data-testid^="run-upgrade-"], [data-testid^="run-pick"], .sw-upgrade button')
    .filter({ visible: true });
  if (await pick.count()) {
    await pick
      .first()
      .tap()
      .catch(() => {});
    await p.waitForTimeout(300);
    await tapIf(/^(Take|Pick|Choose|Confirm)/i);
    continue;
  }
  const region = p.locator('[data-testid^="run-region-"]').filter({ visible: true });
  if (await region.count()) {
    await region
      .first()
      .tap()
      .catch(() => {});
  }
}
console.log('\nINTROS\n' + intros.join('\n'));
console.log('\nLOG\n' + log.filter((l) => !l.includes('vertex')).join('\n'));
console.log('elapsed', t());
await b.close();

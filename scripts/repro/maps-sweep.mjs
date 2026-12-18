// Every map (bot-played via ?scene=maps) at 390x844 with intro cards unseen: console errors/warnings, result reached.

import { readdirSync } from 'node:fs';
import { context, launch, ready, shot, URL, watch } from './lib.mjs';

const root = new globalThis.URL('../../src/content/data/maps/', import.meta.url).pathname;
const ids = readdirSync(root).flatMap((r) =>
  readdirSync(root + r).map((f) => f.replace('.json', '')),
);
const b = await launch();
const out = [];
for (const id of ids) {
  const c = await context(b, { introsSeen: true });
  const p = await c.newPage();
  const log = watch(p, id);
  const t0 = Date.now();
  let res = 'timeout';
  try {
    await p.goto(`${URL}?scene=maps&map=${id}`);
    await ready(p);
    await p.waitForFunction(
      () => {
        const b = window.__sw?.battle;
        if (b?.busy()) b.skip();
        const r = document.querySelector('.sw-result');
        return r && r.offsetParent;
      },
      null,
      { timeout: 90000, polling: 100 },
    );
    res = await p.evaluate(() => {
      const s = window.__sw.battle.state();
      return `${s.battle.outcome ?? s.battle.phase} turn ${s.battle.turn} mism=${window.__sw.battle.mismatches().length}`;
    });
    await shot(p, `maps-${id}`);
  } catch (e) {
    res = 'ERR ' + e.message.split('\n')[0];
    await shot(p, `maps-${id}-err`).catch(() => {});
  }
  out.push(`${id}: ${res} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  out.push(...log.filter((l) => !l.includes('vertex count of 0')));
  console.log(out.slice(-1 - log.length).join('\n'));
  await c.close();
}
console.log('\n==== SUMMARY\n' + out.join('\n'));
await b.close();

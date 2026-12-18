// Boss maps (and a couple more) played by the bot at full playback speed, intro cards unseen: console errors.

import { readdirSync } from 'node:fs';
import { context, launch, ready, shot, URL, watch } from './lib.mjs';

const root = new globalThis.URL('../../src/content/data/maps/', import.meta.url).pathname;
const ids = (process.env.MAPS ?? 'the-eye,mill-dam,still-pool,blowhole,black-ice,needles').split(
  ',',
);
const b = await launch();
const out = [];
for (const id of ids) {
  const c = await context(b, { introsSeen: false });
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
        const r = document.querySelector('.sw-result');
        return r && r.offsetParent;
      },
      null,
      { timeout: 150000, polling: 100 },
    );
    res = await p.evaluate(() => {
      const s = window.__sw.battle.state();
      return `${s.battle.outcome ?? s.battle.phase} turn ${s.battle.turn} mism=${window.__sw.battle.mismatches().length}`;
    });
    await shot(p, `mapsfull-${id}`);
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

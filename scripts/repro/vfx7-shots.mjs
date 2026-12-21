// vfx7: 25 fps frame sheets of each hero ability (feel7 §2b). Dev server on SW_URL (default :5567).
// Based on impact7-shots.mjs; cases may add a query (`q`, e.g. a dev `&upgrades=` override).
// Usage: node scripts/repro/vfx7-shots.mjs [only-name]
// For each case: open a rules situation, find (in page, with the pure rules) a legal action, or a
// short line of them, whose events match, play it, record video, and cut a frame sheet.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { launch } from './lib.mjs';

const URL = process.env.SW_URL ?? 'http://localhost:5567/';
const OUT = new globalThis.URL('../../docs/research/shots-vibe7/vfx7/', import.meta.url).pathname;
const TMP = process.env.TMPDIR_SHOTS ?? '/tmp/vfx7-vid';
mkdirSync(OUT, { recursive: true });

// match(events) runs in page. `end`: end the turn (enemy blows) after the action.
const CAST = (ab) => `ev[0]&&ev[0].type==='cast'&&ev[0].ability==='${ab}'`;
// Dev `?frozen=`: every Drowned id the situations use starts frozen, so one blow shatters.
const FROZEN = '&frozen=B,B1,B2,B3,P,Q,H,K';
const ALL = [9, 6, 5, 4, 3, 7, 8, 1, 2];
const CASES = [
  {
    name: '01-bolt-hit',
    sits: [6, 5, 3, 1, 2, 4, 9],
    match: `${CAST('bolt')} && ev.some(e=>e.type==='damage'&&e.amount>0&&e.hpAfter>0) && !ev.some(e=>e.type==='death') && !ev.some(e=>e.type==='chain')`,
  },
  {
    name: '02-bolt-kill',
    sits: [1, 4, 6, 2, 9],
    match: `${CAST('bolt')} && ev.some(e=>e.type==='death' && e.side==='drowned')`,
  },
  {
    name: '03-bolt-chain',
    sits: ALL,
    match: `${CAST('bolt')} && ev.some(e=>e.type==='chain')`,
  },
  {
    name: '04-bolt-arc-jump',
    sits: ALL,
    q: '&upgrades=arc',
    match: `${CAST('bolt')} && ev.some(e=>e.type==='chain'&&e.jump)`,
    twoStep: true,
  },
  {
    name: '05-gust-push',
    sits: ALL,
    match: `${CAST('gust')} && ev.some(e=>e.type==='push') && !ev.some(e=>e.type==='bump') && !ev.some(e=>e.type==='drown'||e.type==='death')`,
  },
  {
    name: '06-gust-bump',
    sits: ALL,
    match: `${CAST('gust')} && ev.some(e=>e.type==='bump')`,
  },
  {
    name: '07-gust-water',
    sits: ALL,
    match: `${CAST('gust')} && ev.some(e=>e.type==='death' || e.type==='drown')`,
    twoStep: true,
  },
  {
    name: '08-gust-headwind-crosswind',
    sits: ALL,
    q: '&upgrades=headwind,crosswind',
    match: `${CAST('gust')} && ev.some(e=>e.type==='push'&&e.cause==='crosswind')`,
    twoStep: true,
  },
  {
    name: '09-rime-freeze',
    sits: ALL,
    match: `${CAST('rime')} && ev.some(e=>e.type==='freeze')`,
  },
  {
    name: '10-rime-glacier',
    sits: ALL,
    q: '&upgrades=glacier',
    match: `${CAST('rime')} && ev.filter(e=>e.type==='freeze'||e.type==='tile').length>=2`,
    twoStep: true,
  },
  {
    name: '11-shatter',
    sits: ALL,
    q: FROZEN,
    match: `ev.some(e=>e.type==='thaw'&&e.cause==='shatter')`,
    twoStep: true,
  },
  {
    name: '12-shatter-splinter',
    sits: ALL,
    q: `${FROZEN}&upgrades=splinter`,
    match: `ev.some(e=>e.type==='damage'&&e.source==='shards')`,
    twoStep: true,
  },
  {
    name: '13-bolt-kill-looka',
    sits: [1, 4, 6, 2, 9],
    q: '&look=a',
    match: `${CAST('bolt')} && ev.some(e=>e.type==='death' && e.side==='drowned')`,
  },
];

const only = process.argv[2];
const browser = await launch();
const results = [];
for (const c of CASES) {
  if (only && !c.name.includes(only)) continue;
  let done = false;
  for (const sit of c.sits) {
    if (done) break;
    rmSync(TMP, { recursive: true, force: true });
    mkdirSync(TMP, { recursive: true });
    const vctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
      hasTouch: true,
      // RM=1: film with prefers-reduced-motion (no stars, no dims; the paths and contacts stay).
      reducedMotion: process.env.RM ? 'reduce' : 'no-preference',
      isMobile: true,
      recordVideo: { dir: TMP, size: { width: 390, height: 844 } },
    });
    await vctx.route(
      (u) => u.origin === 'https://opulent-cat-636.convex.site',
      (r) =>
        r.request().method() === 'OPTIONS'
          ? r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })
          : r.fulfill({
              status: 200,
              headers: { 'access-control-allow-origin': '*' },
              contentType: 'application/json',
              body: '{"results":[],"grants":[]}',
            }),
    );
    await vctx.addInitScript(() =>
      localStorage.setItem(
        'thunderclap:squallwright:intros',
        JSON.stringify({
          v: 1,
          t: 0,
          d: {
            version: 1,
            seen: [
              'beetle',
              'spitter',
              'shellback',
              'siphon',
              'tidecaller',
              'dredger',
              'anchor',
              'singer',
              'maelstrom',
              'engine',
              'weather:rain',
              'weather:gust',
              'weather:frost',
              'weather:squall',
              'weather:fog',
              'weather:calm',
            ],
          },
        }),
      ),
    );
    const t0 = Date.now();
    const page = await vctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    try {
      await page.goto(`${URL}?scene=battle&situation=${sit}${c.q ?? ''}`);
      await page.waitForFunction(() => window.__sw?.battle != null, null, { timeout: 30000 });
      await page.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 30000 });
      await page.waitForTimeout(1500);
      // Find a line (one or two actions, plus end turn) whose last events match.
      const line = await page.evaluate(
        async ([m, end, two]) => {
          const { contentAndRules } = await import('/src/scenes/battle-deps.ts');
          const { rules } = contentAndRules();
          const p = window.__sw.battle;
          const test = new Function('ev', 'st', `return (${m})`);
          const s0 = p.state();
          const acts = (s) =>
            rules.legalActions(s).filter((a) => a.type !== 'endTurn' && a.type !== 'undo');
          const tryLine = (s, pre) => {
            for (const a of acts(s)) {
              let r;
              try {
                r = rules.applyAction(s, a);
              } catch {
                continue;
              }
              if (end) {
                const et = rules.legalActions(r.state).find((x) => x.type === 'endTurn');
                if (!et) continue;
                const r2 = rules.applyAction(r.state, et);
                if (test(r2.events, r.state)) return [...pre, a, et];
              } else if (test(r.events, s)) return [...pre, a];
            }
            return null;
          };
          let l = tryLine(s0, []);
          if (!l && (two || end)) {
            for (const a of acts(s0)) {
              let r;
              try {
                r = rules.applyAction(s0, a);
              } catch {
                continue;
              }
              l = tryLine(r.state, [a]);
              if (l) break;
            }
          }
          if (!l && end) {
            const et = rules.legalActions(s0).find((x) => x.type === 'endTurn');
            if (et) {
              const r2 = rules.applyAction(s0, et);
              if (test(r2.events, s0)) l = [et];
            }
          }
          return l;
        },
        [c.match, !!c.end, !!c.twoStep],
      );
      if (!line) {
        await vctx.close();
        continue;
      }
      // Play the line; the last action is the one filmed.
      for (let i = 0; i < line.length - 1; i++) {
        await page.evaluate((a) => window.__sw.battle.dispatch(a), line[i]);
        await page.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 30000 });
        await page.waitForTimeout(400);
      }
      const tAct = Date.now() - t0;
      const evs = await page.evaluate(
        (a) => window.__sw.battle.dispatch(a).map((e) => e.type),
        line.at(-1),
      );
      await page.waitForTimeout(c.end ? 5000 : 2400);
      const hist = await page.evaluate(() => window.__sw.battle.history().map((h) => h.seconds));
      await vctx.close();
      const vid = readdirSync(TMP).find((f) => f.endsWith('.webm'));
      const start = Math.max(0, tAct / 1000 - 0.25);
      const span = c.end ? 4.8 : 1.6;
      const tag = process.env.RM ? '-rm' : '';
      const sheet = `${OUT}${c.name}${tag}-25fps.jpg`;
      const cols = 8;
      const zs = Number(process.env.ZOOM_START ?? (c.end ? 0.6 : 0.2));
      const zt = c.end ? 3.6 : 1.2;
      execFileSync('ffmpeg', [
        '-y',
        '-loglevel',
        'error',
        '-ss',
        String(start + zs),
        '-t',
        String(zt),
        '-i',
        `${TMP}/${vid}`,
        '-vf',
        `fps=25,crop=390:400:0:190,scale=234:-1,tile=6x${Math.ceil((zt * 25) / 6)}:padding=2`,
        '-frames:v',
        '1',
        '-q:v',
        '3',
        `${OUT}${c.name}${tag}-zoom.jpg`,
      ]);
      const n = Math.round(span * 25);
      execFileSync('ffmpeg', [
        '-y',
        '-loglevel',
        'error',
        '-ss',
        String(start),
        '-t',
        String(span),
        '-i',
        `${TMP}/${vid}`,
        '-vf',
        `fps=25,crop=390:520:0:170,scale=195:-1,tile=${cols}x${Math.ceil(n / cols)}:padding=2`,
        '-frames:v',
        '1',
        '-q:v',
        '3',
        sheet,
      ]);
      // Full-size detail: from the tap (wind-up) through the landing, 25 fps, 5 x 6.
      execFileSync('ffmpeg', [
        '-y',
        '-loglevel',
        'error',
        '-ss',
        String(Math.max(0, tAct / 1000 - 0.4)),
        '-t',
        '1.2',
        '-i',
        `${TMP}/${vid}`,
        '-vf',
        'fps=25,crop=390:330:0:130,scale=292:-1,tile=5x6:padding=2',
        '-frames:v',
        '1',
        '-q:v',
        '3',
        `${OUT}${c.name}${tag}-detail.jpg`,
      ]);
      execFileSync('cp', [`${TMP}/${vid}`, `${TMP}/../vfx7-${c.name}.webm`]);
      results.push({ case: c.name, sit, events: evs.join(','), hist, errs });
      console.log(
        c.name,
        'sit',
        sit,
        'tAct',
        tAct,
        'hist',
        hist.map((x) => x.toFixed(2)).join(' '),
        errs.join(' | '),
      );
      done = true;
    } catch (e) {
      console.log(c.name, sit, 'error', e.message.slice(0, 200));
      await vctx.close().catch(() => {});
    }
  }
  if (!done) console.log(c.name, 'NOT FOUND');
}
await browser.close();

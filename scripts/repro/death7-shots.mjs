// death7: 25 fps frame sheets of deaths, enemy wind-ups and boss blows (feel7 §2c). Dev server on
// SW_URL (default :5568). Usage: node scripts/repro/death7-shots.mjs [only-name]
// Same harness as impact7-shots.mjs; a case may open a map (`url`) and `prep` the state in page
// (a boss's hp lowered so one blow kills it: the dev probe's state is the live one).
// For each case: open a rules situation, find (in page, with the pure rules) a legal action, or a
// short line of them, whose events match, play it, record video, and cut a frame sheet.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { launch } from './lib.mjs';

const URL = process.env.SW_URL ?? 'http://localhost:5568/';
const OUT = new globalThis.URL('../../docs/research/shots-vibe7/death7/', import.meta.url).pathname;
const TMP = process.env.TMPDIR_SHOTS ?? '/tmp/death7-vid';
mkdirSync(OUT, { recursive: true });

// match(events) runs in page. `end`: end the turn (enemy blows) after the action.
const CASES = [
  {
    name: '01-sunk',
    sits: [1, 4, 6, 2, 3],
    match: `ev.some(e=>e.type==='death' && e.side==='drowned') && !ev.some(e=>e.type==='fall') && !ev.some(e=>e.type==='thaw'&&e.cause==='shatter') && !ev.some(e=>e.type==='damage'&&e.mods.includes('shatter'))`,
  },
  {
    name: '02-shattered',
    sits: [5, 3, 7, 6, 8, 9, 1, 2, 4],
    // Rime may not reach a kill in two moves: start the Drowned frozen and low, as Rime leaves them.
    prep: `for (const u of st.battle.units) if (u.side==='drowned' && u.size===1) { u.frozen = true; u.hp = 1 }`,
    match: `ev.some(e=>e.type==='death') && (ev.some(e=>e.type==='damage' && e.mods.includes('shatter')) || ev.some(e=>e.type==='thaw'&&e.cause==='shatter'))`,
    twoStep: true,
  },
  {
    name: '03-blown-off',
    sits: [6, 4, 7, 5, 8, 9, 1, 2, 3],
    match: `ev.some(e=>e.type==='fall')`,
    twoStep: true,
  },
  {
    name: '04-enemy-hits-hero',
    sits: [2, 1, 3, 4, 5, 6, 7, 8, 9],
    match: `ev.some(e=>e.type==='damage' && e.source==='attack' && st.battle.units.every(u=>u.id!==e.unit || u.side==='wright') )`,
    end: true,
  },
  {
    name: '05-enemy-hits-house',
    sits: [1, 7, 8, 9, 2, 3, 4, 5, 6],
    match: `ev.some(e=>e.type==='houseHit') && ev.some(e=>e.type==='attack'&&e.intent.kind==='melee')`,
    end: true,
  },
  {
    name: '06-boss-hit-dredger',
    url: '?scene=maps&map=mill-dam&hand=1',
    sits: [0],
    twoStep: true,
    match: `ev.some(e=>e.type==='damage' && e.amount>0 && e.hpAfter>0 && st.battle.units.some(u=>u.id===e.unit && ['dredger','anchor','singer','maelstrom','engine'].includes(u.def)))`,
  },
  {
    name: '07-boss-death-dredger',
    url: '?scene=maps&map=mill-dam&hand=1',
    prep: `for (const u of st.battle.units) if (u.def==='dredger'||u.size===2) u.hp = 1`,
    sits: [0],
    match: `ev.some(e=>e.type==='death' && st.battle.units.some(u=>u.id===e.unit && ['dredger','anchor','singer','maelstrom','engine'].includes(u.def)))`,
    twoStep: true,
  },
  {
    name: '08-boss-death-eye',
    url: '?scene=maps&map=the-eye&hand=1',
    prep: `for (const u of st.battle.units) if (u.def==='dredger'||u.size===2) u.hp = 1`,
    sits: [0],
    match: `ev.some(e=>e.type==='death' && st.battle.units.some(u=>u.id===e.unit && ['dredger','anchor','singer','maelstrom','engine'].includes(u.def)))`,
    twoStep: true,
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
      await page.goto(c.url ? `${URL}${c.url}` : `${URL}?scene=battle&situation=${sit}`);
      await page.waitForFunction(() => window.__sw?.battle != null, null, { timeout: 30000 });
      await page.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 30000 });
      await page.waitForTimeout(1500);
      // Find a line (one or two actions, plus end turn) whose last events match.
      const line = await page.evaluate(
        async ([m, end, two, prep]) => {
          const { contentAndRules } = await import('/src/scenes/battle-deps.ts');
          const { rules } = contentAndRules();
          const p = window.__sw.battle;
          const test = new Function('ev', 'st', `return (${m})`);
          const s0 = p.state();
          if (prep) new Function('st', prep)(s0);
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
        [c.match, !!c.end, !!c.twoStep, c.prep ?? ''],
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
        (a) =>
          window.__sw.battle
            .dispatch(a)
            .map((e) => (['fall', 'death', 'push'].includes(e.type) ? JSON.stringify(e) : e.type)),
        line.at(-1),
      );
      // Recorded video drops frames while the GPU is busy (the board's 1-2 s can shrink to a
      // few frames): SNAP=1 takes timed screenshots of the board instead, stamped with their ms.
      if (process.env.SNAP) {
        const snaps = [];
        const s0 = Date.now();
        while (Date.now() - s0 < (c.end ? 4200 : 2000)) {
          const t = Date.now() - s0;
          const f = `${TMP}/snap-${String(snaps.length).padStart(3, '0')}.png`;
          await page.screenshot({ path: f, clip: { x: 0, y: 190, width: 390, height: 400 } });
          snaps.push(t);
        }
        execFileSync('ffmpeg', [
          '-y',
          '-loglevel',
          'error',
          '-framerate',
          '1',
          '-i',
          `${TMP}/snap-%03d.png`,
          '-vf',
          `scale=234:-1,tile=6x${Math.ceil(snaps.length / 6)}:padding=2`,
          '-frames:v',
          '1',
          '-q:v',
          '3',
          `${OUT}${c.name}-snaps.jpg`,
        ]);
        console.log(c.name, 'snap ms', snaps.join(' '));
      }
      await page.waitForTimeout(c.end ? 5000 : 2400);
      const hist = await page.evaluate(() => window.__sw.battle.history().map((h) => h.seconds));
      await vctx.close();
      const vid = readdirSync(TMP).find((f) => f.endsWith('.webm'));
      const start = Math.max(0, tAct / 1000 - 0.25);
      const span = c.end ? 4.8 : 1.6;
      const sheet = `${OUT}${c.name}-25fps.jpg`;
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
        `${OUT}${c.name}-zoom.jpg`,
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
      execFileSync('cp', [`${TMP}/${vid}`, `${TMP}/../death7-${c.name}.webm`]);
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
        process.env.EV ? evs.join(' ') : '',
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

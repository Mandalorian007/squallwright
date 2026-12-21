// fx8: deterministic frame sequences of Gust, shatter, edge falls and callouts (390x844, dpr 2).
// Dev server on SW_URL (default :5573). Usage: node scripts/repro/fx8-shots.mjs [only-name]
// RM=1 films with prefers-reduced-motion.
//
// The page runs on a fake clock (an init script owns performance.now and requestAnimationFrame,
// and steps the page's Web Animations by hand), so each frame is exactly `STEP_MS` after the last
// whatever the screenshot costs. Video drops frames; this does not.
// For each case: open a situation or map, find (in page, with the pure rules) a line of one or two
// actions (plus End turn with `end`) whose last events match, play it, and shoot a frame every
// STEP_MS from the last action. Writes docs/research/shots-fx8/<case>-seq.jpg (a contact sheet of
// the board crop) and <case>-NN.jpg (full-size frames at a few key times).
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { context, launch } from './lib.mjs';

const URL = process.env.SW_URL ?? 'http://localhost:5573/';
const OUT = new globalThis.URL('../../docs/research/shots-fx8/', import.meta.url).pathname;
const TMP = process.env.TMPDIR_SHOTS ?? '/tmp/fx8-frames';
const STEP_MS = Number(process.env.STEP_MS ?? 60);
mkdirSync(OUT, { recursive: true });

const CAST = (ab) => `ev[0]&&ev[0].type==='cast'&&ev[0].ability==='${ab}'`;
const BOSS = `['dredger','anchor','singer','maelstrom','engine']`;
const CASES = [
  {
    name: 'gust-push',
    sits: [9, 6, 5, 4, 3, 7, 8, 1, 2],
    match: `${CAST('gust')} && ev.some(e=>e.type==='push' && st.battle.units.some(u=>u.id===e.unit && u.side==='drowned')) && !ev.some(e=>e.type==='bump') && !ev.some(e=>e.type==='fall')`,
    twoStep: 1,
    frames: 22,
  },
  {
    name: 'gust-bump',
    sits: [9, 6, 5, 4, 3, 7, 8, 1, 2],
    match: `${CAST('gust')} && ev.some(e=>e.type==='bump')`,
    frames: 22,
  },
  {
    name: 'edge-fall',
    sits: [6, 4, 7, 5, 8, 9, 1, 2, 3],
    match: `ev.some(e=>e.type==='fall')`,
    twoStep: true,
    frames: 30,
  },
  {
    name: 'shatter-boss',
    url: '?scene=maps&map=mill-dam&hand=1',
    sits: [0],
    // The Dredger starts frozen (prep, on the live state: the first action's settle syncs the
    // board, so its ice block shows); Wren steps in range and Bolts it (filmed).
    prep: `for (const u of st.battle.units) if (u.def==='dredger') u.frozen = true`,
    match: `${CAST('bolt')} && ev.some(e=>e.type==='damage' && e.mods.includes('shatter') && e.hpAfter>0 && st.battle.units.some(u=>u.id===e.unit && ${BOSS}.includes(u.def)))`,
    twoStep: 1,
    frames: 24,
  },
  {
    name: 'shatter-small',
    sits: [5, 3, 7, 6, 8, 9, 1, 2, 4],
    prep: `for (const u of st.battle.units) if (u.side==='drowned' && u.size===1) u.frozen = true`,
    match: `ev.some(e=>e.type==='damage' && e.mods.includes('shatter'))`,
    twoStep: 1,
    frames: 22,
  },
  {
    name: 'enemy-turn',
    sits: [1, 7, 8, 9, 2, 3, 4, 5, 6],
    // A Drowned turn with a kill or a saved house in it: the callouts.
    match: `ev.filter(e=>e.type==='death' && e.side==='drowned').length>=1 && ev.some(e=>e.type==='attack')`,
    twoStep: 1,
    end: true,
    frames: 50,
    step: 100,
  },
];

// The fake clock. Off until __fakeOn(); then rAF callbacks queue and __step(ms) runs them.
function fakeClock() {
  const realNow = performance.now.bind(performance);
  const realRaf = window.requestAnimationFrame.bind(window);
  const st = { on: false, t: 0, q: [] };
  performance.now = () => (st.on ? st.t : realNow());
  window.requestAnimationFrame = (cb) => {
    if (st.on) {
      st.q.push(cb);
      return st.q.length;
    }
    return realRaf(cb);
  };
  window.__fakeOn = () => {
    st.t = realNow();
    st.on = true;
  };
  // Advance `ms` in frames of at most 1000/60: run the queued frames, step the page's animations.
  window.__step = (ms) => {
    let left = ms;
    while (left > 1e-6) {
      const d = Math.min(left, 1000 / 60);
      left -= d;
      st.t += d;
      const q = st.q;
      st.q = [];
      for (const cb of q) cb(st.t);
      for (const a of document.getAnimations()) {
        if (a.playState === 'finished') continue;
        if (a.playState === 'running') a.pause();
        a.currentTime = (a.currentTime ?? 0) + d;
      }
    }
  };
}

const only = process.argv[2];
const PERF = !!process.env.PERF;
const pct = (a, q) =>
  a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];
const browser = await launch(PERF ? { headless: false } : {});
for (const c of CASES) {
  if (only && !c.name.includes(only)) continue;
  let done = false;
  for (const sit of c.sits) {
    if (done) break;
    const ctx = await context(browser, { introsSeen: true });
    if (process.env.RM) await ctx.close();
    const vctx = process.env.RM
      ? await (async () => {
          const x = await browser.newContext({
            viewport: { width: 390, height: 844 },
            deviceScaleFactor: 2,
            hasTouch: true,
            isMobile: true,
            reducedMotion: 'reduce',
          });
          await x.route(
            (u) => u.origin === 'https://opulent-cat-636.convex.site',
            (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
          );
          return x;
        })()
      : ctx;
    await vctx.addInitScript(fakeClock);
    const page = await vctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    try {
      await page.goto(
        c.url ? `${URL}${c.url}` : `${URL}?scene=battle&situation=${sit}${c.q ?? ''}`,
      );
      await page.waitForFunction(() => window.__sw?.battle != null, null, { timeout: 30000 });
      await page.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 30000 });
      await page.waitForTimeout(1500);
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
          if (end) {
            const et = rules.legalActions(s0).find((x) => x.type === 'endTurn');
            if (et && test(rules.applyAction(s0, et).events, s0)) return [et];
          }
          let l = tryLine(s0, []);
          // Deeper: up to `two` set-up actions (true: 1) before the filmed one.
          const depth = two === true ? 1 : Number(two) || (end ? 1 : 0);
          const deep = (s, pre, d) => {
            if (d === 0) return null;
            for (const a of acts(s)) {
              let r;
              try {
                r = rules.applyAction(s, a);
              } catch {
                continue;
              }
              if (r.state.battle?.phase !== 'player') continue;
              const got = tryLine(r.state, [...pre, a]) ?? deep(r.state, [...pre, a], d - 1);
              if (got) return got;
            }
            return null;
          };
          if (!l) l = deep(s0, [], depth);
          return l;
        },
        [c.match, !!c.end, c.twoStep ?? false, c.prep ?? ''],
      );
      if (!line) {
        await vctx.close();
        continue;
      }
      for (let i = 0; i < line.length - 1; i++) {
        await page.evaluate((a) => window.__sw.battle.dispatch(a), line[i]);
        await page.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 30000 });
        await page.waitForTimeout(500);
      }
      if (PERF) {
        // Headed, real clock: rAF intervals from the filmed action's dispatch for 2 s, x3 runs.
        const all = [];
        for (let run = 0; run < 3; run++) {
          if (run > 0) {
            await page.reload();
            await page.waitForFunction(() => window.__sw?.battle != null, null, { timeout: 30000 });
            await page.waitForFunction(() => !window.__sw.battle.busy(), null, { timeout: 30000 });
            await page.waitForTimeout(1500);
            if (c.prep)
              await page.evaluate(
                (prep) => new Function('st', prep)(window.__sw.battle.state()),
                c.prep,
              );
            for (let i = 0; i < line.length - 1; i++) {
              await page.evaluate((a) => window.__sw.battle.dispatch(a), line[i]);
              await page.waitForFunction(() => !window.__sw.battle.busy(), null, {
                timeout: 30000,
              });
              await page.waitForTimeout(500);
            }
          }
          const iv = await page.evaluate(
            (a) =>
              new Promise((res) => {
                const out = [];
                let last = 0;
                let t0 = 0;
                const f = (t) => {
                  if (last) out.push(t - last);
                  else t0 = t;
                  last = t;
                  if (t - t0 < 2000) requestAnimationFrame(f);
                  else res(out);
                };
                requestAnimationFrame((t) => {
                  window.__sw.battle.dispatch(a);
                  f(t);
                });
              }),
            line.at(-1),
          );
          all.push(...iv);
        }
        console.log(
          `${c.name} perf: p50=${pct(all, 0.5).toFixed(2)} p95=${pct(all, 0.95).toFixed(2)} max=${Math.max(...all).toFixed(1)} n=${all.length}`,
        );
        await vctx.close();
        done = true;
        continue;
      }
      rmSync(TMP, { recursive: true, force: true });
      mkdirSync(TMP, { recursive: true });
      await page.evaluate(() => window.__fakeOn());
      await page.evaluate(() => window.__step(50));
      const evs = await page.evaluate(
        (a) => window.__sw.battle.dispatch(a).map((e) => e.type),
        line.at(-1),
      );
      const step = c.step ?? STEP_MS;
      const tag = process.env.RM ? '-rm' : '';
      for (let i = 0; i < c.frames; i++) {
        await page.evaluate((ms) => window.__step(ms), i === 0 ? 0 : step);
        const n = String(i).padStart(2, '0');
        await page.screenshot({ path: `${TMP}/f${n}.jpg`, type: 'jpeg', quality: 85 });
      }
      // Contact sheet: the board crop (y 150..620 CSS px), half size, 6 across.
      execFileSync('ffmpeg', [
        '-y',
        '-loglevel',
        'error',
        '-framerate',
        '10',
        '-i',
        `${TMP}/f%02d.jpg`,
        '-vf',
        `crop=780:960:0:290,scale=260:-1,tile=6x${Math.ceil(c.frames / 6)}:padding=3`,
        '-frames:v',
        '1',
        '-q:v',
        '3',
        `${OUT}${c.name}${tag}-seq.jpg`,
      ]);
      for (const k of c.keep ?? [2, 4, 6, 9, 13]) {
        const n = String(k).padStart(2, '0');
        execFileSync('cp', [`${TMP}/f${n}.jpg`, `${OUT}${c.name}${tag}-${n}.jpg`]);
      }
      console.log(c.name, 'sit', sit, 'step', step, 'ms', evs.join(','), errs.join(' | '));
      done = true;
    } catch (e) {
      console.log(c.name, sit, 'error', e.message.slice(0, 300));
    }
    await vctx.close().catch(() => {});
  }
  if (!done) console.log(c.name, 'NOT FOUND');
}
await browser.close();

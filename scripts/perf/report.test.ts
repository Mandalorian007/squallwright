import { describe, expect, it } from 'vitest';
import { BOSS_MAPS, type PerfConfig, perfConfig, SCENES } from './config';
import { markdown, type Row, summary, verdict, type Window } from './report';

const stats = (mean: number, p95 = mean, max = p95) => ({ n: 300, mean, p50: mean, p95, max });

const win = (p95: number, over: Partial<Window> = {}): Window => ({
  frames: 300,
  frame: stats(16.7, p95, p95 + 1),
  long33: 0,
  long50: 0,
  updateMs: stats(0.5),
  renderMs: stats(1),
  gpuMs: stats(2),
  gpuSource: 'timestamp',
  allocUpdate: { ...stats(0), framesAllocating: 0 },
  allocRender: { ...stats(0), framesAllocating: 0 },
  gcSkipped: 0,
  precise: true,
  ...over,
});

const row = (over: Partial<Row> = {}): Row => ({
  scene: 'fx-heaviest',
  viewport: '844x390',
  dpr: 3,
  phone: true,
  throttle: 4,
  cold: win(18),
  warm: win(18),
  heapStartKB: 4000,
  heapEndKB: 4010,
  loadMs: 900,
  errors: [],
  ...over,
});

const cfg: PerfConfig = {
  ...perfConfig(),
  flags: { allocBytesPerFrame: 256, heapGrowthKB: 512, hitchMs: 33.4 },
};
cfg.gate = { p95Ms: 20, long33Share: 0.01, throttles: [4], phoneOnly: true, failOnAlloc: false };

describe('perf verdict', () => {
  it('passes a phone row under the limit', () => {
    expect(verdict(row(), cfg)).toEqual({ fail: [], flags: [] });
  });

  it('fails a phone row over the p95 limit at 4x', () => {
    expect(verdict(row({ warm: win(24) }), cfg).fail[0]).toMatch(/p95 24\.0 ms > 20 ms/);
  });

  it('does not gate 1x rows or desktop rows', () => {
    expect(verdict(row({ warm: win(24), throttle: 1 }), cfg).fail).toEqual([]);
    expect(verdict(row({ warm: win(24), phone: false }), cfg).fail).toEqual([]);
    expect(
      verdict(row({ warm: win(24), phone: false }), {
        ...cfg,
        gate: { ...cfg.gate, phoneOnly: false },
      }).fail,
    ).toHaveLength(1);
  });

  it('fails a phone row with more than 1% of frames over 33 ms at 4x, flags fewer (D-025)', () => {
    expect(verdict(row({ warm: win(18, { long33: 4 }) }), cfg).fail[0]).toMatch(
      /1\.3% of frames over 33 ms > 1\.0%/,
    );
    const few = verdict(row({ warm: win(18, { long33: 3 }) }), cfg);
    expect(few.fail).toEqual([]);
    expect(few.flags).toEqual(['3 warm frame(s) over 33 ms']);
    expect(verdict(row({ warm: win(18, { long33: 9 }), throttle: 1 }), cfg).fail).toEqual([]);
  });

  it('fails a row with no frames', () => {
    expect(verdict(row({ warm: null }), cfg).fail).toEqual(['no frames measured']);
  });

  it('flags allocation, heap growth, cold hitches and errors; fails allocation when asked', () => {
    const r = row({
      warm: win(18, { allocRender: { ...stats(900, 1200), framesAllocating: 300 } }),
      cold: win(60, { long33: 2 }),
      heapEndKB: 5000,
      errors: ['boom'],
    });
    const v = verdict(r, cfg);
    expect(v.fail).toEqual([]);
    expect(v.flags.join('\n')).toMatch(/render allocates 900 B\/frame/);
    expect(v.flags.join('\n')).toMatch(/heap grew 1000 KB/);
    expect(v.flags.join('\n')).toMatch(/cold hitch 61\.0 ms \(2 over 33 ms\)/);
    expect(v.flags.join('\n')).toMatch(/1 console error/);
    expect(verdict(r, { ...cfg, gate: { ...cfg.gate, failOnAlloc: true } }).fail).toHaveLength(1);
  });

  it('does not count allocations when the heap sizes are not precise', () => {
    const r = row({
      warm: win(18, { precise: false, allocUpdate: { ...stats(5000), framesAllocating: 9 } }),
    });
    expect(verdict(r, cfg).flags).toEqual(['heap sizes not precise: allocations not counted']);
  });
});

describe('perf gate: player rows gate, bot and dev rows flag (D-025, perf2 decision)', () => {
  it('fails a player row over the line', () => {
    const v = verdict(row({ kind: 'player', warm: win(24, { long33: 9 }) }), cfg);
    expect(v.fail).toHaveLength(2);
  });

  it('flags, never fails, a bot or dev row over the line', () => {
    for (const kind of ['bot', 'dev'] as const) {
      const v = verdict(row({ kind, warm: win(24, { long33: 9 }) }), cfg);
      expect(v.fail).toEqual([]);
      expect(v.flags).toContain(`p95 24.0 ms > 20 ms at 4x (${kind} row, not gated)`);
      expect(v.flags.join('\n')).toMatch(
        /3\.0% of frames over 33 ms > 1\.0% at 4x \(.* row, not gated\)/,
      );
    }
  });

  it('does not flag a bot row as over the line at 1x or on desktop', () => {
    expect(verdict(row({ kind: 'bot', warm: win(24), throttle: 1 }), cfg).flags).toEqual([]);
    expect(verdict(row({ kind: 'bot', warm: win(24), phone: false }), cfg).flags).toEqual([]);
  });

  it('gates exactly the player scenes: title, run, battle-idle and each boss map with no bot', () => {
    const player = SCENES.filter((s) => s.kind === 'player').map((s) => s.id);
    expect(player.sort()).toEqual(
      ['title', 'run', 'battle-idle', ...BOSS_MAPS.map((m) => `${m}-idle`)].sort(),
    );
    expect(
      SCENES.filter((s) => s.kind === 'bot')
        .map((s) => s.id)
        .sort(),
    ).toEqual(['battle', ...BOSS_MAPS].sort());
  });

  it('runs each boss map twice: with the bot (a flag) and with it off (gated)', () => {
    for (const map of BOSS_MAPS) {
      const bot = SCENES.find((s) => s.id === map);
      const idle = SCENES.find((s) => s.id === `${map}-idle`);
      expect(bot?.query).toBe(`scene=maps&map=${map}&seed=1`);
      expect(idle?.query).toBe(`scene=maps&map=${map}&seed=1&hand=1`);
      expect(idle?.drive).toBeUndefined();
    }
    // No gated row turns the bot on: not `?bot=1`, and a maps row has it off.
    for (const s of SCENES.filter((x) => x.kind === 'player')) {
      expect(s.query).not.toMatch(/bot=1/);
      if (s.query.startsWith('scene=maps')) expect(s.query).toMatch(/&hand=1$/);
    }
  });

  it('shows the kind in the table and the notes', () => {
    const md = markdown([row({ kind: 'bot', warm: win(30) })], cfg, {});
    expect(md).toMatch(/^\| fx-heaviest \| bot \| 844x390@3/m);
    expect(md).not.toContain('**FAIL**');
    expect(md).toContain('(bot row, not gated)');
  });
});

describe('perf report', () => {
  it('writes one table line per row and notes for the failures', () => {
    const md = markdown([row(), row({ warm: win(30) })], cfg, { commit: 'abc' });
    expect(md).toContain('- commit: abc');
    expect(md.split('\n').filter((l) => l.startsWith('| fx-heaviest'))).toHaveLength(2);
    expect(md).toContain('**FAIL**');
    expect(md).toMatch(/## Notes\n\n- fx-heaviest 844x390 4x: FAIL p95 30\.0 ms/);
  });

  it('shows load, p50, p95, share over 33 ms, KB per frame and first frame', () => {
    const r = row({
      loadAvg: 6.25,
      firstFrameMs: 812.4,
      warm: win(19, {
        long33: 3,
        allocUpdate: { ...stats(1024), framesAllocating: 300 },
        allocRender: { ...stats(2048), framesAllocating: 300 },
      }),
    });
    const line = markdown([r], cfg, {})
      .split('\n')
      .find((l) => l.startsWith('| fx-heaviest'));
    expect(line).toMatch(
      /^\| fx-heaviest \| player \| 844x390@3 \| 4x \| 6\.3 \| 16\.7 \| 19\.0 \| 1\.0% \| 3\.0 \| 812 \|/,
    );
    expect(summary([r], cfg)).toMatch(/first 812 ms {2}load 6\.3/);
  });

  it('summarises pass and fail', () => {
    expect(summary([row()], cfg)).toMatch(/all 1 rows pass/);
    expect(summary([row(), row({ warm: win(30) })], cfg)).toMatch(/1 of 2 rows FAIL/);
  });
});

describe('perf allocation sites', () => {
  const node = (fn: string, url: string, line: number, self: number, children: unknown[] = []) => ({
    callFrame: { functionName: fn, url, lineNumber: line },
    selfSize: self,
    children,
  });

  it('sums self sizes by function, per frame, largest first', async () => {
    const { allocSites } = await import('./measure');
    const head = node('(root)', '', 0, 0, [
      node('tick', 'http://127.0.0.1:5601/src/fx/storm.ts?t=1', 9, 4000, [
        node('push', 'http://127.0.0.1:5601/src/fx/storm.ts?t=1', 20, 1000),
      ]),
      node('tick', 'http://127.0.0.1:5601/src/fx/storm.ts?t=1', 9, 2000),
      node('(V8 API)', '', 0, 1000),
    ]);
    const r = allocSites({ head } as never, 10);
    expect(r.total).toBe(800);
    expect(r.top[0]).toEqual({ fn: 'tick', where: 'src/fx/storm.ts:10', bytesPerFrame: 600 });
    expect(r.top.map((s) => s.where)).toEqual([
      'src/fx/storm.ts:10',
      'src/fx/storm.ts:21',
      '(native)',
    ]);
  });

  it('names a native allocation by its caller', async () => {
    const { allocSites } = await import('./measure');
    const head = node('(root)', '', 0, 0, [
      node('step', 'http://127.0.0.1:5601/src/render/units/index.ts', 549, 0, [
        node('hypot', '', 0, 500),
      ]),
    ]);
    expect(allocSites({ head } as never, 1).top[0]).toEqual({
      fn: 'hypot',
      where: '(native) from step src/render/units/index.ts:550',
      bytesPerFrame: 500,
    });
  });

  it('lists the sites in the report', () => {
    const md = markdown(
      [
        row({
          allocSites: [{ fn: 'tick', where: 'src/fx/storm.ts:10', bytesPerFrame: 600 }],
          allocTotalPerFrame: 800,
        }),
      ],
      cfg,
      {},
    );
    expect(md).toContain('**fx-heaviest 844x390**: 800 B/frame in all');
    expect(md).toContain('| 600 | tick | src/fx/storm.ts:10 |');
  });
});

describe('per-row warm-up', () => {
  it('measures units from about 10 s after load, once V8 has optimised its animators (units3)', () => {
    const units = SCENES.find((s) => s.id === 'units');
    expect(units?.warmupMs).toBeGreaterThanOrEqual(7500);
  });
});


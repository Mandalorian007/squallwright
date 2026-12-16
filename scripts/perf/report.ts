/**
 * `pnpm perf` rows: what one (scene, viewport, throttle) measured, the gate's verdict on it, and
 * the markdown report. Pure, so the verdicts are unit-tested (report.test.ts).
 */
import type { PerfConfig } from './config';

export interface Stats {
  n: number;
  mean: number;
  p50: number;
  p95: number;
  max: number;
}

/** One measured window, as the page's probe (src/game/perf-probe.ts) summarised it. */
export interface Window {
  frames: number;
  frame: Stats;
  long33: number;
  long50: number;
  updateMs: Stats;
  renderMs: Stats;
  gpuMs: Stats | null;
  gpuSource: string | null;
  allocUpdate: Stats & { framesAllocating: number };
  allocRender: Stats & { framesAllocating: number };
  gcSkipped: number;
  precise: boolean;
}

/** A function the sampled allocation profile caught allocating. */
export interface AllocSite {
  fn: string;
  /** `path:line` (dev server paths; engine lines are in Vite's prebundled deps). */
  where: string;
  /** Bytes per rendered frame over the profile window. */
  bytesPerFrame: number;
}

/**
 * Who the row stands for (the D-025 decision): `player` rows are what a player runs (title, run,
 * a battle waiting on the player, each boss map with no bot) and are the only ones gated; `bot`
 * rows add the dev bot's thinking (a worst case) and `dev` rows are staged dev scenes: both only
 * flag a breach.
 */
export type RowKind = 'player' | 'bot' | 'dev';

export interface Row {
  scene: string;
  /** Default `player` (rows written before the kinds existed). */
  kind?: RowKind;
  viewport: string;
  dpr: number;
  phone: boolean;
  throttle: number;
  /** The first-use window right after load. */
  cold: Window | null;
  /** The warm window the gate reads. */
  warm: Window | null;
  /** JS heap after a forced GC, KB: before the cold window and after the warm one. */
  heapStartKB: number;
  heapEndKB: number;
  /** Load to `ready`, ms (wall clock, from the runner). */
  loadMs: number;
  /**
   * Navigation to the scene's first frame, ms in the page's clock (`ready` first holding, polled
   * per animation frame), for scenes marked `firstFrame`; else null.
   */
  firstFrameMs?: number | null;
  /** The machine's 1-minute load average when the row started (other lanes' runs skew it). */
  loadAvg?: number;
  errors: string[];
  /** The sampled allocation profile, when this row ran one. */
  allocSites?: AllocSite[];
  /** All sampled allocation per frame in the profile window (every source, drivers included). */
  allocTotalPerFrame?: number;
}

export interface Verdict {
  /** Fails the run. */
  fail: string[];
  /** Worth a look; does not fail. */
  flags: string[];
}

const f1 = (n: number) => n.toFixed(1);
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

/** The share of a window's frames that took over 33 ms. */
export const long33Share = (w: Pick<Window, 'frames' | 'long33'>): number =>
  w.frames > 0 ? w.long33 / w.frames : 0;

/** Bytes allocated per frame in all (update plus render, means), KB. */
export const kbPerFrame = (w: Window): number | null =>
  w.precise ? (w.allocUpdate.mean + w.allocRender.mean) / 1024 : null;

export function verdict(row: Row, cfg: Pick<PerfConfig, 'gate' | 'flags'>): Verdict {
  const fail: string[] = [];
  const flags: string[] = [];
  const w = row.warm;
  if (!w || w.frames === 0) {
    fail.push('no frames measured');
    return { fail, flags };
  }
  const kind = row.kind ?? 'player';
  const held = cfg.gate.throttles.includes(row.throttle) && (row.phone || !cfg.gate.phoneOnly);
  const breach: string[] = [];
  if (held && w.frame.p95 > cfg.gate.p95Ms) {
    breach.push(`p95 ${f1(w.frame.p95)} ms > ${cfg.gate.p95Ms} ms at ${row.throttle}x`);
  }
  const share = long33Share(w);
  if (held && share > cfg.gate.long33Share) {
    breach.push(
      `${pct(share)} of frames over 33 ms > ${pct(cfg.gate.long33Share)} at ${row.throttle}x`,
    );
  }
  // Only player rows gate; a bot or dev row over the line is worth a look, not a failure.
  if (kind === 'player') fail.push(...breach);
  else for (const b of breach) flags.push(`${b} (${kind} row, not gated)`);
  if (w.long33 > 0) flags.push(`${w.long33} warm frame(s) over 33 ms`);
  const budget = cfg.flags.allocBytesPerFrame;
  if (w.precise) {
    for (const [phase, a] of [
      ['update', w.allocUpdate],
      ['render', w.allocRender],
    ] as const) {
      if (a.mean > budget) {
        const msg = `${phase} allocates ${a.mean.toFixed(0)} B/frame (budget ${budget})`;
        (cfg.gate.failOnAlloc ? fail : flags).push(msg);
      }
    }
  } else {
    flags.push('heap sizes not precise: allocations not counted');
  }
  const growth = row.heapEndKB - row.heapStartKB;
  if (growth > cfg.flags.heapGrowthKB) flags.push(`heap grew ${growth.toFixed(0)} KB after GC`);
  const c = row.cold;
  if (c && c.frame.max > cfg.flags.hitchMs) {
    flags.push(`cold hitch ${f1(c.frame.max)} ms (${c.long33} over 33 ms)`);
  }
  if (row.errors.length > 0) flags.push(`${row.errors.length} console error(s)`);
  return { fail, flags };
}

const cell = (s: Stats | null | undefined, digits = 1) =>
  s && s.n > 0
    ? `${s.mean.toFixed(digits)} / ${s.p95.toFixed(digits)} / ${s.max.toFixed(digits)}`
    : '–';
const bytes = (a: { mean: number; p95: number } | undefined, precise: boolean | undefined) =>
  a && precise ? `${a.mean.toFixed(0)} / ${a.p95.toFixed(0)}` : '–';

/** The markdown report: a header, the table, then each row's verdict. */
export function markdown(rows: Row[], cfg: PerfConfig, meta: Record<string, string>): string {
  const out: string[] = [];
  out.push('# Perf report', '');
  for (const [k, v] of Object.entries(meta)) out.push(`- ${k}: ${v}`);
  out.push(
    `- windows: cold ${cfg.coldMs} ms (from load, driver on), warm-up ${cfg.warmupMs} ms, measured ${cfg.measureMs} ms`,
    `- gate (player rows only; bot and dev rows flag): warm p95 ≤ ${cfg.gate.p95Ms} ms and at most ${pct(cfg.gate.long33Share)} of frames over 33 ms, at ${cfg.gate.throttles.join('/')}x CPU throttle${cfg.gate.phoneOnly ? ' on phone viewports' : ''}${cfg.gate.failOnAlloc ? '; allocation over budget fails' : ''}`,
    `- flags: allocation over ${cfg.flags.allocBytesPerFrame} B/frame, heap growth over ${cfg.flags.heapGrowthKB} KB, cold frames over ${cfg.flags.hitchMs} ms`,
    '',
    'Load is the 1-minute load average when the row started. p50/p95/>33 ms read the warm window; KB/frame is update plus render allocation (means). First frame is navigation to the scene first drawn, in the page clock. Frame, CPU and GPU columns are mean / p95 / max ms over the warm window. Alloc is mean / p95 bytes per frame in the update and render phases (GC-free frames). GPU is from the warm-up (timestamp queries; `(q)` marks queue timing), since its readbacks allocate. Heap is the JS heap after a forced GC on each side of the warm window: growth there is retained, not JIT warm-up.',
    '',
    '| scene | kind | viewport | cpu | load | p50 ms | p95 ms | >33 ms | KB/frame | first frame ms | frame ms | >33 | update ms | render ms | GPU ms | alloc upd B | alloc ren B | heap KB | cold max ms (>33) | verdict |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  );
  for (const r of rows) {
    const w = r.warm;
    const v = verdict(r, cfg);
    const status = v.fail.length > 0 ? '**FAIL**' : v.flags.length > 0 ? 'flag' : 'ok';
    const gpu = w?.gpuMs ? `${cell(w.gpuMs, 2)}${w.gpuSource === 'queue' ? ' (q)' : ''}` : '–';
    out.push(
      `| ${r.scene} | ${r.kind ?? 'player'} | ${r.viewport}@${r.dpr} | ${r.throttle}x | ${r.loadAvg?.toFixed(1) ?? '–'} | ${w ? f1(w.frame.p50) : '–'} | ${w ? f1(w.frame.p95) : '–'} | ${w ? pct(long33Share(w)) : '–'} | ${w ? (kbPerFrame(w)?.toFixed(1) ?? '–') : '–'} | ${r.firstFrameMs != null ? r.firstFrameMs.toFixed(0) : '–'} | ${cell(w?.frame)} | ${w?.long33 ?? '–'} | ${cell(w?.updateMs, 2)} | ${cell(w?.renderMs, 2)} | ${gpu} | ${bytes(w?.allocUpdate, w?.precise)} | ${bytes(w?.allocRender, w?.precise)} | ${r.heapStartKB.toFixed(0)} → ${r.heapEndKB.toFixed(0)} | ${r.cold ? `${f1(r.cold.frame.max)} (${r.cold.long33})` : '–'} | ${status} |`,
    );
  }
  const notes = rows
    .map((r) => ({ r, v: verdict(r, cfg) }))
    .filter(({ v }) => v.fail.length + v.flags.length > 0);
  if (notes.length > 0) {
    out.push('', '## Notes', '');
    for (const { r, v } of notes) {
      const all = [...v.fail.map((s) => `FAIL ${s}`), ...v.flags];
      out.push(`- ${r.scene} ${r.viewport} ${r.throttle}x: ${all.join('; ')}`);
    }
  }
  const profiled = rows.filter((r) => r.allocSites && r.allocSites.length > 0);
  if (profiled.length > 0) {
    out.push(
      '',
      `## Who allocates (sampled, ${cfg.profile?.throttle ?? 1}x)`,
      '',
      'CDP sampling heap profile over the profile window, collected objects included: bytes per frame by function (self size), all sources (engine, game, the perf driver).',
    );
    for (const r of profiled) {
      out.push(
        '',
        `**${r.scene} ${r.viewport}**: ${(r.allocTotalPerFrame ?? 0).toFixed(0)} B/frame in all`,
        '',
        '| B/frame | function | where |',
        '|---|---|---|',
      );
      for (const s of r.allocSites ?? []) {
        out.push(`| ${s.bytesPerFrame.toFixed(0)} | ${s.fn || '(anonymous)'} | ${s.where} |`);
      }
    }
  }
  const errors = rows.filter((r) => r.errors.length > 0);
  if (errors.length > 0) {
    out.push('', '## Console errors', '');
    for (const r of errors) for (const e of r.errors) out.push(`- ${r.scene} ${r.viewport}: ${e}`);
  }
  return `${out.join('\n')}\n`;
}

/** A few lines for the terminal. */
export function summary(rows: Row[], cfg: PerfConfig): string {
  const lines: string[] = [];
  let failed = 0;
  for (const r of rows) {
    const v = verdict(r, cfg);
    if (v.fail.length > 0) failed++;
    const w = r.warm;
    const tag = v.fail.length > 0 ? 'FAIL' : v.flags.length > 0 ? 'flag' : 'ok  ';
    lines.push(
      `${tag} ${r.scene.padEnd(12)} ${`${r.viewport}@${r.dpr}`.padEnd(11)} ${`${r.throttle}x`.padEnd(3)} ` +
        `p50 ${w ? f1(w.frame.p50).padStart(5) : '    –'}  p95 ${w ? f1(w.frame.p95).padStart(5) : '    –'} ms  >33 ${w ? pct(long33Share(w)).padStart(5) : '    –'}  max ${w ? f1(w.frame.max).padStart(5) : '    –'}  ` +
        `gpu ${w?.gpuMs ? w.gpuMs.mean.toFixed(2) : '–'}  alloc ${w?.precise ? `${w.allocUpdate.mean.toFixed(0)}+${w.allocRender.mean.toFixed(0)} B` : '–'}  ` +
        `cold max ${r.cold ? f1(r.cold.frame.max) : '–'}` +
        (r.firstFrameMs != null ? `  first ${r.firstFrameMs.toFixed(0)} ms` : '') +
        `  load ${r.loadAvg?.toFixed(1) ?? '–'}` +
        (v.fail.length + v.flags.length > 0 ? `  (${[...v.fail, ...v.flags].join('; ')})` : ''),
    );
  }
  lines.push(
    failed > 0
      ? `perf: ${failed} of ${rows.length} rows FAIL the gate (p95 ≤ ${cfg.gate.p95Ms} ms, ≤ ${pct(cfg.gate.long33Share)} over 33 ms)`
      : `perf: all ${rows.length} rows pass the gate (p95 ≤ ${cfg.gate.p95Ms} ms, ≤ ${pct(cfg.gate.long33Share)} over 33 ms)`,
  );
  return lines.join('\n');
}

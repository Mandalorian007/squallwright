/** After `pnpm perf`: the markdown report from every row written, and a summary. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { perfConfig } from '../../scripts/perf/config';
import { readRows } from '../../scripts/perf/measure';
import { markdown, summary } from '../../scripts/perf/report';

const git = (...args: string[]): string => {
  try {
    return execFileSync('git', args, { encoding: 'utf8' }).trim();
  } catch {
    return '?';
  }
};

export default function teardown(): void {
  const cfg = perfConfig();
  const rows = readRows(cfg);
  if (rows.length === 0) return;
  const meta = {
    date: new Date().toISOString().slice(0, 16).replace('T', ' '),
    commit: `${git('rev-parse', '--short', 'HEAD')} (${git('rev-parse', '--abbrev-ref', 'HEAD')})`,
    browser: `Chromium ${cfg.headless ? 'headless' : 'headed'}, WebGPU, ${process.platform}`,
  };
  const dir = join(process.cwd(), cfg.outDir);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'report.md');
  writeFileSync(file, markdown(rows, cfg, meta));
  console.log(`\n${summary(rows, cfg)}\nreport: ${join(cfg.outDir, 'report.md')}`);
}

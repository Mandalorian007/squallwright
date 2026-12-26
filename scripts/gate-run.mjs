// Shared by `pnpm gate` and `pnpm gate:quick`: run a step as a shell command in its own process
// group, and stop every step still running on Ctrl-C or SIGTERM.
import { spawn } from 'node:child_process';

const live = new Set();
for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () => {
    for (const kill of live) kill();
    process.exit(130);
  });

/**
 * Run a shell command. `quiet` holds its output back and returns it (printed by the caller);
 * `nice` lowers its CPU priority. Resolves with { code, out }; `kill()` stops it.
 * @param {string} cmdline
 * @param {{ quiet?: boolean, nice?: boolean, env?: Record<string, string> }} [opts]
 */
export function run(cmdline, { quiet = false, nice = false, env = {} } = {}) {
  const useNice = nice && process.platform !== 'win32';
  const child = spawn(
    useNice ? 'nice' : 'sh',
    useNice ? ['-n', '10', 'sh', '-c', cmdline] : ['-c', cmdline],
    {
      stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit',
      detached: process.platform !== 'win32',
      env: { ...process.env, ...env },
    },
  );
  let out = '';
  if (quiet) {
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
  }
  const done = new Promise((res) => child.on('close', (code) => res({ code: code ?? 1, out })));
  const kill = () => {
    try {
      process.kill(-child.pid, 'SIGTERM'); // the whole group: pnpm, vitest and its workers
    } catch {
      child.kill('SIGTERM');
    }
  };
  live.add(kill);
  done.then(() => live.delete(kill));
  return { done, kill };
}

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type OfflineEnv,
  onUpdateReady,
  registerOffline,
  resetOfflineForTests,
  updateReady,
} from './register';

type Fn = (...a: unknown[]) => void;

class Target {
  on = new Map<string, Fn[]>();
  addEventListener(type: string, fn: Fn) {
    this.on.set(type, [...(this.on.get(type) ?? []), fn]);
  }
  emit(type: string) {
    for (const fn of this.on.get(type) ?? []) fn();
  }
}

function fakes(opts: { controlled?: boolean; waiting?: boolean; readyState?: string } = {}) {
  const worker = Object.assign(new Target(), { state: 'installing', postMessage: vi.fn() });
  const reg = Object.assign(new Target(), {
    waiting: opts.waiting ? worker : null,
    installing: null as unknown,
    update: vi.fn(async () => undefined),
  });
  const container = Object.assign(new Target(), {
    controller: opts.controlled === false ? null : {},
    register: vi.fn(async () => reg),
  });
  const doc = Object.assign(new Target(), {
    readyState: opts.readyState ?? 'complete',
    visibilityState: 'visible',
  });
  const win = new Target();
  let clock = 0;
  const env = {
    container,
    doc,
    win,
    reload: vi.fn(),
    now: () => clock,
  } as unknown as OfflineEnv;
  return { worker, reg, container, doc, win, env, tick: (ms: number) => (clock += ms) };
}

afterEach(() => resetOfflineForTests());

describe('registerOffline', () => {
  it('does nothing when not enabled (dev builds)', async () => {
    const f = fakes();
    await registerOffline({ enabled: false, env: f.env });
    expect(f.container.register).not.toHaveBeenCalled();
  });

  it('registers ./sw.js relative to the page, after load', async () => {
    const f = fakes({ readyState: 'loading' });
    const done = registerOffline({ enabled: true, env: f.env });
    expect(f.container.register).not.toHaveBeenCalled();
    f.win.emit('load');
    await done;
    expect(f.container.register).toHaveBeenCalledWith('./sw.js', {
      scope: './',
      updateViaCache: 'none',
    });
  });

  it('tells the title when a new build has installed, and restart hands over', async () => {
    const f = fakes();
    const heard = vi.fn();
    onUpdateReady(heard);
    await registerOffline({ enabled: true, env: f.env });
    expect(heard).not.toHaveBeenCalled();
    f.reg.installing = f.worker;
    f.reg.emit('updatefound');
    f.worker.state = 'installed';
    f.worker.emit('statechange');
    expect(heard).toHaveBeenCalledOnce();
    expect(updateReady()).toBe(true);
    const restart = heard.mock.calls[0]?.[0] as () => void;
    restart();
    expect(f.worker.postMessage).toHaveBeenCalledWith({ type: 'skip-waiting' });
    expect(f.env.reload).not.toHaveBeenCalled();
    f.container.emit('controllerchange');
    f.container.emit('controllerchange');
    expect(f.env.reload).toHaveBeenCalledOnce();
  });

  it('a build already waiting is reported, even to a late listener', async () => {
    const f = fakes({ waiting: true });
    await registerOffline({ enabled: true, env: f.env });
    const heard = vi.fn();
    const off = onUpdateReady(heard);
    expect(heard).toHaveBeenCalledOnce();
    off();
  });

  it('the first install is not an update', async () => {
    const f = fakes({ controlled: false, waiting: true });
    const heard = vi.fn();
    onUpdateReady(heard);
    await registerOffline({ enabled: true, env: f.env });
    expect(heard).not.toHaveBeenCalled();
    expect(updateReady()).toBe(false);
  });

  it('looks for a new build on returning to the foreground, at most hourly', async () => {
    const f = fakes();
    await registerOffline({ enabled: true, env: f.env });
    f.doc.emit('visibilitychange');
    expect(f.reg.update).not.toHaveBeenCalled();
    f.tick(60 * 60 * 1000);
    f.doc.emit('visibilitychange');
    f.doc.emit('visibilitychange');
    expect(f.reg.update).toHaveBeenCalledOnce();
  });

  it('a failed registration is a warning, never a crash', async () => {
    const f = fakes();
    f.container.register.mockRejectedValueOnce(new Error('denied'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(registerOffline({ enabled: true, env: f.env })).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

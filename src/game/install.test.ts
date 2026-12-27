// @vitest-environment happy-dom
import { createSaveStore, MemoryStorage } from '@thunderclap-engine/engine/save';
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '../content/copy';
import {
  type InstallEnv,
  type InstallRecord,
  installHint,
  installStoreOptions,
  mountInstallChip,
  noteBattleWon,
  resetInstallForTests,
  watchInstall,
} from './install';

const rec = (over: Partial<InstallRecord> = {}): InstallRecord => ({
  version: 1,
  won: true,
  dismissed: false,
  ...over,
});
const phone = (over: Partial<InstallEnv> = {}): InstallEnv => ({
  standalone: false,
  coarse: true,
  ios: false,
  prompt: true,
  ...over,
});
const store = (storage = new MemoryStorage()) =>
  createSaveStore<InstallRecord>(installStoreOptions({ storage, debounceMs: 0 }));

afterEach(() => resetInstallForTests());

describe('when the install hint is due (pwa20)', () => {
  it('only after a won battle, on a phone, not installed, not dismissed', () => {
    expect(installHint(rec(), phone())).toBe('prompt');
    expect(installHint(rec({ won: false }), phone())).toBeNull();
    expect(installHint(rec({ dismissed: true }), phone())).toBeNull();
    expect(installHint(rec(), phone({ standalone: true }))).toBeNull();
    expect(installHint(rec(), phone({ coarse: false }))).toBeNull();
  });

  it('iOS has no prompt: the Share-menu steps instead; elsewhere no prompt, no hint', () => {
    expect(installHint(rec(), phone({ prompt: false, ios: true }))).toBe('ios');
    expect(installHint(rec(), phone({ prompt: false, ios: false }))).toBeNull();
  });
});

describe('the chip', () => {
  it('shows once, and a dismiss is kept for good', () => {
    const storage = new MemoryStorage();
    const s = store(storage);
    const host = document.createElement('div');
    let off = mountInstallChip(host, { store: s, env: () => phone() });
    expect(host.querySelector('[data-testid="install-hint"]')).toBeNull();
    noteBattleWon(s);
    off();
    off = mountInstallChip(host, { store: s, env: () => phone() });
    const chip = host.querySelector<HTMLElement>('[data-testid="install-hint"]');
    expect(chip?.dataset.hint).toBe('prompt');
    expect(chip?.textContent).toContain(t('install.add'));
    host.querySelector<HTMLButtonElement>('[data-testid="install-dismiss"]')?.click();
    expect(host.querySelector('[data-testid="install-hint"]')).toBeNull();
    off();
    // A fresh store over the same storage (a reload): still gone.
    const again = store(storage);
    mountInstallChip(host, { store: again, env: () => phone() });
    expect(host.querySelector('[data-testid="install-hint"]')).toBeNull();
    expect(again.get().dismissed).toBe(true);
  });

  it('on iOS it reads the two steps', () => {
    const s = store();
    noteBattleWon(s);
    const host = document.createElement('div');
    mountInstallChip(host, { store: s, env: () => phone({ prompt: false, ios: true }) });
    const chip = host.querySelector<HTMLElement>('[data-testid="install-hint"]');
    expect(chip?.dataset.hint).toBe('ios');
    for (const part of [t('install.ios.share'), t('install.ios.then'), t('install.ios.add')])
      expect(chip?.textContent).toContain(part);
  });

  it('appears when the browser offers its prompt later, and Add answers it for good', async () => {
    const s = store();
    noteBattleWon(s);
    const target = new EventTarget();
    watchInstall(target as unknown as Window);
    const host = document.createElement('div');
    let offered = false;
    const env = () => phone({ prompt: offered });
    mountInstallChip(host, { store: s, env });
    expect(host.querySelector('[data-testid="install-hint"]')).toBeNull();
    let prompted = 0;
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => {
        prompted++;
      },
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });
    offered = true;
    target.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    host.querySelector<HTMLButtonElement>('[data-testid="install-add"]')?.click();
    await Promise.resolve();
    expect(prompted).toBe(1);
    expect(host.querySelector('[data-testid="install-hint"]')).toBeNull();
    expect(s.get().dismissed).toBe(true);
  });
});

// Tripwire (D-028, D-029): the committed hub switch. Stormwatch is switched on, to the staging
// hub. Turning it off (or pointing it elsewhere) is a deliberate change: whoever edits the URL
// edits the pin below in the same commit. The kill-switch path (the URL set back to null) stays
// tested here with the config mocked, so turning it off is known to leave the game inert.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { STORMWATCH_GAME_ID, STORMWATCH_HUB_URL } from './config';

afterEach(() => {
  vi.doUnmock('./config');
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('stormwatch config', () => {
  test('is committed switched on, to the staging Stormwatch hub (D-029)', () => {
    expect(STORMWATCH_HUB_URL).toBe('https://opulent-cat-636.convex.site');
  });
  test('the game id is permanent', () => {
    expect(STORMWATCH_GAME_ID).toBe('squallwright');
  });
});

describe('the kill switch: the URL set back to null', () => {
  test('installs the no-op client, makes no request and builds no reporter', async () => {
    vi.resetModules();
    vi.doMock('./config', () => ({ STORMWATCH_HUB_URL: null, STORMWATCH_GAME_ID: 'squallwright' }));
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    // No `?sw=fake`: the pick must reach the null check, not fail on a missing location.
    vi.stubGlobal('location', { search: '', href: 'https://example.test/' });
    const warn = vi.spyOn(console, 'warn');
    const { installStormwatch, getStormwatch, createGameReporter } = await import('./index');
    const { noopClient } = await import('./noop');
    const client = installStormwatch();
    expect(client).toBe(noopClient);
    expect(getStormwatch()).toBe(noopClient);
    expect(client.enabled).toBe(false);
    expect(createGameReporter({ maps: [], units: [] } as never)).toBeNull();
    await Promise.resolve();
    expect(fetch).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});

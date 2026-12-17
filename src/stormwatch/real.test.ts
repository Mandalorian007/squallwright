import { loadPlayerIdentity } from '@thunderclap-engine/engine/events';
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import type { Grant as HubGrant, StormwatchPage } from '@thunderclap-engine/engine/stormwatch';
import { describe, expect, it } from 'vitest';
import { CLAIM_KEY, createRealClient, NAME_KEY, toGrant } from './real';

const HUB = 'https://hub.example';
const SESSION_KEY = 'thunderclap:stormwatch:session';

const grant = (over: Partial<HubGrant> = {}): HubGrant => ({
  grant_id: 'g1',
  game_id: 'squallwright',
  rule_id: 'reedwater',
  kind: 'achievement',
  title: 'Reedwater Held',
  at: 1,
  claimed: false,
  ...over,
});
const oilskin = grant({
  grant_id: 'g2',
  rule_id: 'oilskin',
  kind: 'item',
  item_id: 'back.squallwright.oilskin',
  title: "Wright's Oilskin",
});

function tokenFor(playerId: string): string {
  const claims = { acc: 'a1', pid: playerId, gid: 'squallwright', exp: 4e9 };
  return `${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sig`;
}

type Route = (method: string, path: string) => { status: number; body: unknown } | undefined;

function setup(opts: { hash?: string; route?: Route; session?: boolean } = {}) {
  const storage = new MemoryStorage();
  const id = loadPlayerIdentity({ storage });
  if (opts.session) storage.setItem(SESSION_KEY, tokenFor(id.playerId));
  const calls: string[] = [];
  const fetcher = async (input: string, init?: RequestInit) => {
    const path = new URL(input).pathname;
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${path}`);
    const r = opts.route?.(method, path) ?? { status: 404, body: { error: 'not_found' } };
    return new Response(JSON.stringify(r.body), {
      status: r.status,
      headers: { 'content-type': 'application/json' },
    });
  };
  let href = `https://game.example/${opts.hash ?? ''}`;
  const assigned: string[] = [];
  const page: StormwatchPage = {
    location: {
      get href() {
        return href;
      },
      get hash() {
        return href.includes('#') ? href.slice(href.indexOf('#')) : '';
      },
      assign: (u: string | URL) => assigned.push(String(u)),
    },
    history: {
      state: null,
      replaceState: (_s: unknown, _t: string, url?: string | URL | null) => {
        href = String(url);
      },
    },
  };
  const client = createRealClient({
    hubUrl: HUB,
    fetcher,
    storage,
    page,
    win: null,
    timers: { setTimeout: () => 0, clearTimeout: () => {} },
  });
  return { client, storage, calls, id, href: () => href, assigned };
}

const meBody = (wardrobe: HubGrant[] = []) => ({
  account: { id: 'a1', name: 'Gale' },
  member: true,
  wardrobe,
});

describe('real client', () => {
  it('maps a hub grant: the item id for items, else the rule id', () => {
    expect(toGrant(oilskin)).toEqual({
      kind: 'item',
      id: 'back.squallwright.oilskin',
      title: "Wright's Oilskin",
    });
    expect(toGrant(grant())).toEqual({
      kind: 'achievement',
      id: 'reedwater',
      title: 'Reedwater Held',
    });
  });

  it('boots to none with no session, and asks nothing of the hub', async () => {
    const h = setup();
    expect(h.client.enabled).toBe(true);
    expect(await h.client.boot()).toEqual({ kind: 'none' });
    expect(h.client.name()).toBeNull();
    expect(h.calls).toEqual([]);
  });

  it('completes a sign-in: strips the hash, names the player, reports what linking claimed', async () => {
    const h = setup();
    const token = tokenFor(h.id.playerId);
    h.storage.setItem(CLAIM_KEY, JSON.stringify(['g2']));
    const linked = createRealClient({
      hubUrl: HUB,
      storage: h.storage,
      fetcher: async () => new Response(JSON.stringify(meBody([oilskin])), { status: 200 }),
      page: {
        location: {
          href: `https://game.example/#sw_session=${token}`,
          hash: `#sw_session=${token}`,
          assign: () => {},
        },
        history: { state: null, replaceState: () => {} },
      },
      win: null,
      timers: { setTimeout: () => 0, clearTimeout: () => {} },
    });
    const r = await linked.boot();
    expect(r).toEqual({ kind: 'linked', name: 'Gale', claimed: [toGrant(oilskin)] });
    expect(linked.name()).toBe('Gale');
    expect(h.storage.getItem(NAME_KEY)).toBe('Gale');
    expect(h.storage.getItem(CLAIM_KEY)).toBeNull();
    expect(await linked.boot()).toBe(r);
  });

  it('reports a sign-in error code', async () => {
    const h = setup({ hash: '#sw_error=denied' });
    expect(await h.client.boot()).toEqual({ kind: 'error', code: 'denied' });
    expect(h.href()).not.toContain('sw_error');
  });

  it('reports a link that ended (401 on me) once and forgets the name', async () => {
    const h = setup({
      session: true,
      route: (_m, p) =>
        p === '/v1/me' ? { status: 401, body: { error: 'unauthorized' } } : undefined,
    });
    h.storage.setItem(NAME_KEY, 'Gale');
    expect(await h.client.boot()).toEqual({ kind: 'ended' });
    expect(h.client.name()).toBeNull();
    expect(h.storage.getItem(NAME_KEY)).toBeNull();
  });

  it('keeps a live link from an earlier visit', async () => {
    const h = setup({
      session: true,
      route: (_m, p) => (p === '/v1/me' ? { status: 200, body: meBody() } : undefined),
    });
    expect(await h.client.boot()).toEqual({ kind: 'none' });
    expect(h.client.name()).toBe('Gale');
  });

  it('keeps the link when unlink fails, and drops it when it succeeds', async () => {
    let ok = false;
    const h = setup({
      session: true,
      route: (_m, p) =>
        p === '/v1/unlink'
          ? ok
            ? { status: 200, body: { ok: true } }
            : { status: 500, body: {} }
          : undefined,
    });
    expect(await h.client.unlink()).toBe(false);
    expect(h.client.name()).not.toBeNull();
    ok = true;
    expect(await h.client.unlink()).toBe(true);
    expect(h.client.name()).toBeNull();
  });

  it('lists pending grants signed out, and nothing on failure or when linked', async () => {
    let fail = false;
    const h = setup({
      route: (_m, p) =>
        p.endsWith('/pending')
          ? fail
            ? { status: 503, body: {} }
            : { status: 200, body: { grants: [oilskin] } }
          : undefined,
    });
    expect(await h.client.pending()).toEqual([toGrant(oilskin)]);
    fail = true;
    expect(await h.client.pending()).toEqual([]);
    const linked = setup({
      session: true,
      route: () => ({ status: 200, body: { grants: [oilskin] } }),
    });
    expect(await linked.client.pending()).toEqual([]);
  });

  it('never throws from emit, and tells listeners the mapped grants a batch earned', async () => {
    const h = setup({
      route: (_m, p) =>
        p === '/v1/events'
          ? { status: 200, body: { results: [{ status: 'accepted' }], grants: [oilskin] } }
          : undefined,
    });
    const seen: unknown[] = [];
    const off = h.client.onGrants((g) => seen.push(g));
    h.client.onGrants(() => {
      throw new Error('listener bug');
    });
    expect(() => h.client.emit('squallwright.run_begun', {})).not.toThrow();
    await h.client.events.flush();
    expect(h.calls).toContain('POST /v1/events');
    expect(seen).toEqual([[toGrant(oilskin)]]);
    off();
  });
});

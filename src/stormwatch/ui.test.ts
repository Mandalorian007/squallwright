// @vitest-environment happy-dom
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { createOverlay } from '@thunderclap-engine/engine/ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../content/copy';
import type { Grant } from './client';
import { rewardsLine, SW_COPY } from './copy';
import {
  createDiscordUi,
  type DiscordUi,
  discordUi,
  grantLines,
  installDiscordUi,
  NOTE_AGAIN_MS,
  NOTE_KEY,
  noteDue,
  parseNoteSeen,
  provideDiscordUi,
  watchDiscordUi,
} from './ui';
import { type FakeClient, fakeClient } from './ui.testing';

const item = (id: string, title = id): Grant => ({ kind: 'item', id, title });
const ach = (id: string, title = id): Grant => ({ kind: 'achievement', id, title });
const xp = (id: string): Grant => ({ kind: 'xp', id, title: '25 XP' });
/** "Oilskin and 2 achievements added to Stormwatch.", from the table. */
const addedLine = (piece: string, achievements: number) =>
  t('stormwatch.rewards.added', {
    what: t('stormwatch.rewards.both', {
      a: piece,
      b: t('stormwatch.rewards.achievements', { n: achievements }),
    }),
  });

let root: HTMLElement;
let overlay: ReturnType<typeof createOverlay>;
let storage: MemoryStorage;
let client: FakeClient;
let ui: DiscordUi;
let flush: ReturnType<typeof vi.fn<() => void>>;
let clock: number;

const make = (c: FakeClient = client) => {
  ui?.dispose();
  client = c;
  ui = createDiscordUi(client, { ui: overlay, flush, storage, now: () => clock, settleMs: 0 });
  return ui;
};

const toasts = () => [...root.querySelectorAll('.sw-disc-toast')].map((t) => t.textContent ?? '');
const q = (sel: string) => root.querySelector(sel) as HTMLElement | null;
const tick = () => new Promise((r) => setTimeout(r, 0));
/** Mounts a view where the game would, so it counts as on screen. */
const mount = (el: HTMLElement | null) => {
  if (el) root.append(el);
  return el;
};

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  overlay = createOverlay({ parent: root });
  storage = new MemoryStorage();
  flush = vi.fn<() => void>();
  clock = 1_000_000;
  make(fakeClient());
});

afterEach(() => {
  ui.dispose();
  provideDiscordUi(null);
  overlay.destroy();
  root.remove();
  document.getElementById('sw-disc-style')?.remove();
});

describe('switched off', () => {
  it('draws nothing, says nothing and calls nothing', async () => {
    const off = fakeClient({ enabled: false });
    document.getElementById('sw-disc-style')?.remove();
    make(off);
    expect(ui.enabled).toBe(false);
    expect(ui.titleEntry()).toBeNull();
    expect(ui.endCard('1')).toBeNull();
    await ui.boot();
    ui.link();
    off.grant([item('a')]);
    ui.setCalm({});
    await tick();
    expect(off.calls).toEqual([]);
    expect(toasts()).toEqual([]);
    expect(document.getElementById('sw-disc-style')).toBeNull();
  });

  it('installs as nothing without a client or with a disabled one', () => {
    expect(installDiscordUi(null, { ui: overlay })).toBeNull();
    expect(installDiscordUi(fakeClient({ enabled: false }), { ui: overlay })).toBeNull();
    expect(discordUi()).toBeNull();
  });
});

describe('title entry', () => {
  it('signed out: Link Discord and one line on why', () => {
    const el = mount(ui.titleEntry());
    const b = el?.querySelector('button');
    expect(b?.dataset.testid).toBe('link-discord');
    expect(b?.textContent).toContain(SW_COPY.link);
    expect(b?.textContent).toContain(SW_COPY.titleWhy);
  });

  it('linked: a ✓ status that opens the Discord panel', () => {
    client.setName('Ada');
    const el = mount(ui.titleEntry());
    const b = el?.querySelector('button') as HTMLButtonElement;
    expect(b.dataset.testid).toBe('discord-linked');
    expect(b.textContent).toContain('✓');
    expect(b.textContent).toContain(SW_COPY.titleLinked('Ada'));
    b.click();
    expect(q('[data-testid="discord-panel"]')?.textContent).toContain(SW_COPY.linkedAs('Ada'));
  });
});

describe('link', () => {
  it('confirms first, flushes the save, then signs in', async () => {
    mount(ui.titleEntry())?.querySelector('button')?.click();
    const box = q('[data-testid="discord-confirm"]');
    expect(box?.textContent).toContain(SW_COPY.confirmBody);
    expect(client.calls).toEqual([]);
    const order: string[] = [];
    flush.mockImplementation(() => order.push('flush'));
    const signIn = client.signIn.bind(client);
    client.signIn = () => {
      order.push('signIn');
      return signIn();
    };
    const go = q('[data-testid="discord-go"]') as HTMLButtonElement;
    go.click();
    expect(order).toEqual(['flush', 'signIn']);
    expect(go.disabled).toBe(true);
    expect(go.textContent).toBe(SW_COPY.confirmGoing);
    go.click();
    expect(order).toEqual(['flush', 'signIn']);
  });

  it('Not now and Escape leave without signing in', () => {
    ui.link();
    (q('[data-testid="discord-not-now"]') as HTMLButtonElement).click();
    expect(q('[data-testid="discord-confirm"]')).toBeNull();
    ui.link();
    expect(q('[data-testid="discord-confirm"]')).not.toBeNull();
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(q('[data-testid="discord-confirm"]')).toBeNull();
    expect(client.calls).toEqual([]);
    expect(flush).not.toHaveBeenCalled();
  });

  it('one confirm at a time', () => {
    ui.link();
    ui.link();
    expect(root.querySelectorAll('[data-testid="discord-confirm"]').length).toBe(1);
  });

  it('a sign-in that cannot start closes the confirm and says so', async () => {
    client.signInFails = true;
    ui.setCalm({});
    ui.link();
    (q('[data-testid="discord-go"]') as HTMLButtonElement).click();
    await tick();
    await tick();
    expect(q('[data-testid="discord-confirm"]')).toBeNull();
    expect(toasts()).toEqual([SW_COPY.error('unreachable')]);
  });
});

describe('Discord panel and unlink', () => {
  beforeEach(() => {
    client.setName('Ada');
    ui.setCalm({});
  });

  it('explains Unlink before it happens, and Keep it linked goes back', () => {
    ui.openPanel();
    expect(q('[data-testid="discord-panel"]')?.textContent).toContain(SW_COPY.panelWhy);
    (q('[data-testid="discord-unlink"]') as HTMLButtonElement).click();
    expect(q('[data-testid="discord-panel"]')?.textContent).toContain(SW_COPY.unlinkBody);
    (q('[data-testid="discord-keep"]') as HTMLButtonElement).click();
    expect(q('[data-testid="discord-unlink"]')).not.toBeNull();
    expect(client.calls).toEqual([]);
  });

  it('unlinks, says so, and the title goes back to Link Discord', async () => {
    const entry = mount(ui.titleEntry());
    ui.openPanel();
    (q('[data-testid="discord-unlink"]') as HTMLButtonElement).click();
    (q('[data-testid="discord-unlink-confirm"]') as HTMLButtonElement).click();
    await tick();
    expect(client.calls).toEqual(['unlink']);
    expect(q('[data-testid="discord-panel"]')).toBeNull();
    expect(toasts()).toEqual([SW_COPY.unlinkedToast]);
    expect(entry?.querySelector('button')?.dataset.testid).toBe('link-discord');
  });

  it('an unreachable hub keeps the link and says so', async () => {
    client.unlinkOk = false;
    const entry = mount(ui.titleEntry());
    ui.openPanel();
    (q('[data-testid="discord-unlink"]') as HTMLButtonElement).click();
    (q('[data-testid="discord-unlink-confirm"]') as HTMLButtonElement).click();
    await tick();
    expect(toasts()).toEqual([SW_COPY.unlinkError]);
    expect(entry?.querySelector('button')?.dataset.testid).toBe('discord-linked');
  });
});

describe('grant toasts', () => {
  beforeEach(() => client.setName('Ada'));

  it('one or two grants: a line each; XP is silent', () => {
    ui.setCalm({});
    client.grant([item('coat', 'Oilskin'), xp('x1'), ach('first', 'First Light')]);
    expect(toasts()).toEqual([SW_COPY.added('Oilskin'), SW_COPY.achievement('First Light')]);
  });

  it('more than two: one line', () => {
    ui.setCalm({});
    client.grant([item('a', 'Oilskin'), ach('b'), ach('c'), xp('x')]);
    expect(toasts()).toEqual([addedLine('Oilskin', 2)]);
  });

  it('each grant is said once', () => {
    ui.setCalm({});
    client.grant([item('a', 'Oilskin')]);
    client.grant([item('a', 'Oilskin')]);
    expect(toasts()).toEqual([SW_COPY.added('Oilskin')]);
  });

  it('waits for a calm screen: nothing during a battle, all of it after', () => {
    ui.setCalm(false);
    client.grant([item('a', 'Oilskin')]);
    client.grant([ach('b'), ach('c')]);
    expect(toasts()).toEqual([]);
    ui.setCalm({});
    return tick().then(() => {
      expect(toasts()).toEqual([addedLine('Oilskin', 2)]);
    });
  });

  it('leaving a calm screen takes its toasts with it', () => {
    ui.setCalm({});
    client.grant([item('a', 'Oilskin')]);
    expect(toasts().length).toBe(1);
    ui.setCalm(false);
    return new Promise((r) => setTimeout(r, 400)).then(() => expect(toasts()).toEqual([]));
  });
});

describe('run-end card', () => {
  it('signed out: where rewards go, and Link Discord', () => {
    ui.setCalm(false);
    const el = mount(ui.endCard('7'));
    expect(el?.textContent).toContain(SW_COPY.endPitch);
    (el?.querySelector('[data-testid="discord-end-link"]') as HTMLButtonElement | null)?.click();
    expect(q('[data-testid="discord-confirm"]')).not.toBeNull();
  });

  it('signed out with a reward waiting: says it is waiting', async () => {
    client.waiting = [item('a', 'Oilskin')];
    await ui.boot();
    const el = mount(ui.endCard('7'));
    expect(el?.textContent).toContain(SW_COPY.waiting('Oilskin'));
  });

  it('linked: the run’s rewards are said on the card, not as toasts after it', async () => {
    client.setName('Ada');
    ui.setCalm(false);
    client.grant([item('a', 'Oilskin')]); // the last battle's grants, before the card is up
    const el = mount(ui.endCard('7'));
    expect(el?.textContent).toBe(SW_COPY.added('Oilskin'));
    client.grant([ach('b', 'Calm Waters')]); // arriving while the card is up
    expect(el?.textContent).toBe(addedLine('Oilskin', 1));
    ui.setCalm({}); // back at the title
    await tick();
    expect(toasts()).toEqual([]);
  });

  it('linked with nothing new: Linked as X', () => {
    client.setName('Ada');
    expect(mount(ui.endCard('7'))?.textContent).toBe(SW_COPY.linkedAs('Ada'));
  });
});

describe('boot', () => {
  it('a sign-in that came back: one toast with the name and what was claimed', async () => {
    client.bootResult = { kind: 'linked', name: 'Ada', claimed: [item('a', 'Oilskin'), xp('x')] };
    ui.setCalm({});
    await ui.boot();
    expect(toasts()).toEqual([`${SW_COPY.linkedToast('Ada')} ${SW_COPY.added('Oilskin')}`]);
    expect(client.calls).toEqual(['boot']);
  });

  it('a link that ended: says so and how to link again', async () => {
    client.bootResult = { kind: 'ended' };
    ui.setCalm({});
    await ui.boot();
    expect(toasts()).toEqual([SW_COPY.endedToast]);
  });

  it('a cancelled sign-in: plain words, and no waiting note this session', async () => {
    client.bootResult = { kind: 'error', code: 'access_denied' };
    client.waiting = [item('a')];
    ui.setCalm({});
    await ui.boot();
    expect(toasts()).toEqual([SW_COPY.error('access_denied')]);
    const b = mount(ui.titleEntry())?.querySelector('button');
    expect(b?.dataset.waiting).toBeUndefined();
    expect(b?.textContent).toContain(SW_COPY.titleWhy);
  });

  it('a boot that throws is never the player’s problem', async () => {
    client.boot = () => Promise.reject(new Error('boom'));
    await expect(ui.boot()).resolves.toBeUndefined();
  });
});

describe('waiting note', () => {
  it('shows on the title once per new set or every 3 days', async () => {
    client.waiting = [item('a')];
    await ui.boot();
    const first = mount(ui.titleEntry())?.querySelector('button');
    expect(first?.dataset.waiting).toBe('');
    expect(first?.textContent).toContain(SW_COPY.waitingNote);
    expect(parseNoteSeen(storage.getItem(NOTE_KEY))?.ids).toEqual(['a']);

    // Next visit, same reward: quiet.
    make(fakeClient());
    client.waiting = [item('a')];
    await ui.boot();
    expect(mount(ui.titleEntry())?.querySelector('button')?.dataset.waiting).toBeUndefined();

    // Three days on: again.
    clock += NOTE_AGAIN_MS;
    make(fakeClient());
    client.waiting = [item('a')];
    await ui.boot();
    expect(mount(ui.titleEntry())?.querySelector('button')?.dataset.waiting).toBe('');
  });

  it('a new reward while signed out turns it on', async () => {
    await ui.boot();
    const entry = mount(ui.titleEntry());
    expect(entry?.querySelector('button')?.dataset.waiting).toBeUndefined();
    client.grant([ach('b', 'Calm Waters')]);
    expect(entry?.querySelector('button')?.dataset.waiting).toBe('');
    expect(toasts()).toEqual([]);
  });

  it('noteDue and parseNoteSeen', () => {
    expect(noteDue(null, [], 0)).toBe(false);
    expect(noteDue(null, ['a'], 0)).toBe(true);
    expect(noteDue({ ids: ['a'], at: 0 }, ['a'], NOTE_AGAIN_MS - 1)).toBe(false);
    expect(noteDue({ ids: ['a'], at: 0 }, ['a'], NOTE_AGAIN_MS)).toBe(true);
    expect(noteDue({ ids: ['a'], at: 0 }, ['a', 'b'], 1)).toBe(true);
    expect(parseNoteSeen('nope')).toBeNull();
    expect(parseNoteSeen('{"ids":"a","at":1}')).toBeNull();
    expect(parseNoteSeen('{"ids":["a",3],"at":1}')).toEqual({ ids: ['a'], at: 1 });
  });
});

describe('lines', () => {
  it('grantLines and rewardsLine', () => {
    expect(grantLines([xp('x')])).toEqual([]);
    expect(grantLines([item('a', 'A'), item('b', 'B'), item('c', 'C')])).toEqual([
      t('stormwatch.rewards.added', { what: t('stormwatch.rewards.pieces', { n: 3 }) }),
    ]);
    expect(rewardsLine({ items: [], achievements: ['Calm'] }, true)).toBe(
      SW_COPY.waiting(t('stormwatch.rewards.theAchievement', { title: 'Calm' })),
    );
    expect(rewardsLine({ items: ['A', 'B'], achievements: ['C'] }, true)).toBe(
      t('stormwatch.rewards.waiting', {
        what: t('stormwatch.rewards.both', {
          a: t('stormwatch.rewards.pieces', { n: 2 }),
          b: t('stormwatch.rewards.achievements', { n: 1 }),
        }),
      }),
    );
  });
});

describe('the game’s Discord UI', () => {
  it('install boots it and tells the screens; a later install replaces it', async () => {
    const seen: (DiscordUi | null)[] = [];
    const off = watchDiscordUi((u) => seen.push(u));
    const c = fakeClient();
    const a = installDiscordUi(c, { ui: overlay, storage });
    expect(a?.enabled).toBe(true);
    expect(discordUi()).toBe(a);
    await tick();
    expect(c.calls[0]).toBe('boot');
    provideDiscordUi(null);
    expect(seen).toEqual([a, null]);
    off();
  });
});

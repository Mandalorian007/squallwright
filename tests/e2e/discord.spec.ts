/**
 * Discord linking and Stormwatch rewards as the player sees them (hub.md "Game-side UX", D-028),
 * on the dev server with the in-memory fake client (src/stormwatch/ui.testing.ts) installed from
 * the page. The first test checks the shipped state: the hub is on (D-029), so the real client
 * draws Link Discord on the title (its origin stubbed by the fixture).
 *
 * At the reference viewports (and 360x780): the title's Link Discord entry (and its waiting note), the
 * confirm before the redirect (save flushed first), the linked status and its Discord panel,
 * Unlink behind its confirm, the merged "linked" toast, toasts held through a battle and shown
 * between battles below the strip, and the run-end line. Every tap target is at least 44 px and
 * nothing overlaps the title's words or the run's strip.
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/hubui1/.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { boot, copy, DEV_URL, frames, screen, shot } from './helpers';

const VIEWPORTS = [
  { name: '390x844', width: 390, height: 844, phone: true },
  { name: '360x780', width: 360, height: 780, phone: true },
  { name: '844x390', width: 844, height: 390, phone: true },
  { name: '667x375', width: 667, height: 375, phone: true },
  { name: '1280x720', width: 1280, height: 720, phone: false },
] as const;

type G = { kind: 'item' | 'achievement' | 'xp'; id: string; title: string };
interface Setup {
  name?: string | null;
  waiting?: G[];
  boot?: { kind: 'linked'; name: string; claimed: G[] } | { kind: 'error'; code: string };
}

const tid = (page: Page, id: string) => page.locator(`[data-testid="${id}"]`);
/** What this spec reads and sets on the page (dev server only). */
interface Win {
  __swFake: { calls: string[]; grant(g: G[]): void } & Record<string, unknown>;
  __swFlushed: number;
  __swRun: { jump(j: string): void; state(): unknown };
  __swOverflows(): unknown[];
  __sw: { ctx: { ui: unknown }; keep(s: unknown): void; toTitle(): Promise<void> };
  __swRunState?: unknown;
}

/** Install the fake hub client behind the game's Discord UI, as main.ts would with a real one. */
async function install(page: Page, s: Setup = {}): Promise<void> {
  await page.evaluate(async (s) => {
    const w = window as unknown as Win;
    const ui = (await import('/src/stormwatch/ui.ts' as string)) as {
      installDiscordUi(c: unknown, deps: unknown): unknown;
    };
    const { fakeClient } = (await import('/src/stormwatch/ui.testing.ts' as string)) as {
      fakeClient(o: { name: string | null }): Win['__swFake'] & {
        waiting: G[];
        bootResult: unknown;
      };
    };
    const c = fakeClient({ name: s.name ?? null });
    if (s.waiting) c.waiting = s.waiting;
    if (s.boot) c.bootResult = s.boot;
    w.__swFake = c;
    w.__swFlushed = 0;
    ui.installDiscordUi(c, {
      ui: w.__sw.ctx.ui,
      flush: () => {
        w.__swFlushed += 1;
      },
    });
  }, s);
  await frames(page);
}

const calls = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__swFake.calls as string[]);

/** Every visible button is at least 44 by 44 CSS px. */
async function tapTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const small: string[] = [];
    for (const b of document.querySelectorAll<HTMLElement>('button')) {
      const r = b.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (getComputedStyle(b).visibility === 'hidden') continue;
      if (r.width < 44 - 0.5 || r.height < 44 - 0.5)
        small.push(
          `${b.dataset.testid ?? b.textContent} ${r.width.toFixed(0)}x${r.height.toFixed(0)}`,
        );
    }
    return small;
  });
}

/** Toasts finish dropping in before they are measured. */
const settled = (page: Page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll('.tc-toast')].every((t) => t.getAnimations().length === 0),
  );

/** Pairs of the given selectors whose boxes overlap (first match of each). */
async function overlaps(page: Page, a: string, others: string[]): Promise<string[]> {
  return page.evaluate(
    ([a, others]) => {
      const box = (s: string) => {
        const el = document.querySelector(s);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return r.width && r.height ? r : null;
      };
      const ra = box(a);
      if (!ra) return [`${a} missing`];
      const hit: string[] = [];
      for (const o of others) {
        // fix23a: the corner row now spans to the version, so its links are checked one by one.
        for (const el of document.querySelectorAll(o)) {
          const rb = el.getBoundingClientRect();
          if (!rb.width || !rb.height) continue;
          if (
            ra.left < rb.right - 1 &&
            rb.left < ra.right - 1 &&
            ra.top < rb.bottom - 1 &&
            rb.top < ra.bottom - 1
          )
            hit.push(`${o} ${[ra.top, ra.bottom, rb.top, rb.bottom].map(Math.round).join(',')}`);
        }
      }
      return hit;
    },
    [a, others] as const,
  );
}

/** The bottom of the visible part of the page (no scrolling: the title is one screen). */
async function inView(page: Page, sel: string): Promise<boolean> {
  return page.evaluate((sel) => {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    return (
      !!r &&
      r.top >= 0 &&
      r.bottom <= innerHeight + 0.5 &&
      r.left >= 0 &&
      r.right <= innerWidth + 0.5
    );
  }, sel);
}

const TITLE_WORDS = [
  '.sw-title__name',
  '.sw-title__tag',
  '.sw-title__corner > *',
  '.sw-title__version',
];

test('the shipped state: the hub is on, so the title offers Link Discord (D-029)', async ({
  page,
  hub,
}) => {
  await boot(page, `${DEV_URL}?sw=real`);
  await expect(screen(page, 'title')).toBeAttached();
  await frames(page);
  // The real client (no fake installed); the fixture stubs the hub's origin, so nothing
  // reaches the live hub.
  const entry = tid(page, 'link-discord');
  await expect(entry).toBeVisible();
  await expect(entry).toContainText(copy('stormwatch.link'));
  expect(await overlaps(page, '[data-testid="link-discord"]', TITLE_WORDS)).toEqual([]);
  expect(await inView(page, '[data-testid="link-discord"]')).toBe(true);
  for (const req of hub) expect(req).not.toMatch(/^POST .*\/v1\/link\//);
});

for (const vp of VIEWPORTS) {
  test.describe(`Discord at ${vp.name}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      ...(vp.phone ? { deviceScaleFactor: 3, isMobile: true, hasTouch: true } : {}),
    });
    const dir = `hubui1/${vp.name}`;

    test('title: link, confirm, flush, then sign in', async ({ page }) => {
      await boot(page, `${DEV_URL}?sw=real`);
      await expect(screen(page, 'title')).toBeAttached();
      await install(page);
      const entry = tid(page, 'link-discord');
      await expect(entry).toBeVisible();
      await expect(entry).toContainText(copy('stormwatch.link'));
      await expect(entry).toContainText(copy('stormwatch.titleWhy'));
      expect(await overlaps(page, '[data-testid="link-discord"]', TITLE_WORDS)).toEqual([]);
      expect(await inView(page, '[data-testid="link-discord"]')).toBe(true);
      expect(await tapTargets(page)).toEqual([]);
      await shot(page, `${dir}/title-link`);

      await entry.click();
      await expect(tid(page, 'discord-confirm')).toBeVisible();
      expect(await tapTargets(page)).toEqual([]);
      expect(await inView(page, '[data-testid="discord-confirm"]')).toBe(true);
      await shot(page, `${dir}/confirm`);
      await tid(page, 'discord-not-now').click();
      await expect(tid(page, 'discord-confirm')).toHaveCount(0);
      expect(await calls(page)).toEqual(['boot', 'pending']);
      await expect(screen(page, 'title')).toBeAttached();

      await entry.click();
      await tid(page, 'discord-go').click();
      await expect(tid(page, 'discord-go')).toHaveText(copy('stormwatch.confirm.going'));
      expect(await page.evaluate(() => (window as unknown as Win).__swFlushed)).toBe(1);
      expect(await calls(page)).toEqual(['boot', 'pending', 'signIn']);
      // The title did not start a run under the confirm.
      await expect(screen(page, 'title')).toBeAttached();
    });

    test('title with a run saved: Continue, New run, Daily and Link Discord all fit', async ({
      page,
    }) => {
      await boot(page, `${DEV_URL}?sw=real&scene=run&seed=1`);
      await expect(tid(page, 'run')).toBeVisible();
      await page.evaluate(async () => {
        const w = window as unknown as Win;
        w.__swRun.jump('reward');
        w.__sw.keep(w.__swRun.state());
        await w.__sw.toTitle();
      });
      await expect(tid(page, 'continue')).toBeVisible();
      await install(page, {
        waiting: [{ kind: 'achievement', id: 'first', title: 'First Light' }],
      });
      await expect(tid(page, 'link-discord')).toContainText(copy('stormwatch.waitingNote'));
      expect(await overlaps(page, '[data-testid="link-discord"]', TITLE_WORDS)).toEqual([]);
      expect(await inView(page, '[data-testid="link-discord"]')).toBe(true);
      expect(await tapTargets(page)).toEqual([]);
      expect(await page.evaluate(() => (window as unknown as Win).__swOverflows())).toEqual([]);
      await shot(page, `${dir}/title-saved-run`);
      await page.evaluate(() => localStorage.clear());
    });

    test('title: a reward waiting, said once on the Link entry', async ({ page }) => {
      await boot(page, `${DEV_URL}?sw=real`);
      await install(page, {
        waiting: [{ kind: 'item', id: 'oilskin', title: 'Wright’s Oilskin' }],
      });
      const entry = tid(page, 'link-discord');
      await expect(entry).toContainText(copy('stormwatch.waitingNote'));
      expect(await overlaps(page, '[data-testid="link-discord"]', TITLE_WORDS)).toEqual([]);
      await shot(page, `${dir}/title-waiting`);
      // Next visit, same reward: the plain line again.
      await page.reload();
      await expect(page.locator('#app[data-ready="true"]')).toBeAttached();
      await install(page, {
        waiting: [{ kind: 'item', id: 'oilskin', title: 'Wright’s Oilskin' }],
      });
      await expect(tid(page, 'link-discord')).toContainText(copy('stormwatch.titleWhy'));
    });

    test('title: back from Discord, linked; the panel; unlink', async ({ page }) => {
      await boot(page, `${DEV_URL}?sw=real`);
      await expect(screen(page, 'title')).toBeAttached();
      await install(page, {
        boot: {
          kind: 'linked',
          name: 'stormkeeper',
          claimed: [
            { kind: 'item', id: 'oilskin', title: 'Wright’s Oilskin' },
            { kind: 'achievement', id: 'first', title: 'First Light' },
            { kind: 'achievement', id: 'calm', title: 'Calm Waters' },
            { kind: 'xp', id: 'xp1', title: '40 XP' },
          ],
        },
      });
      const toast = page.locator('.sw-disc-toast');
      // The fixture's name and rewards, in the game's words.
      const got = copy('stormwatch.rewards.added', {
        what: copy('stormwatch.rewards.both', {
          a: 'Wright’s Oilskin',
          b: copy('stormwatch.rewards.achievements', { n: 2 }),
        }),
      });
      await expect(toast).toHaveText(
        `${copy('stormwatch.linkedToast', { name: 'stormkeeper' })} ${got}`,
      );
      await expect(toast).toHaveCount(1);
      await settled(page);
      expect(await overlaps(page, '.tc-toast', ['.sw-title__name', '.sw-title__actions'])).toEqual(
        [],
      );
      const linked = tid(page, 'discord-linked');
      await expect(linked).toContainText(copy('stormwatch.titleLinked', { name: 'stormkeeper' }));
      expect(await overlaps(page, '[data-testid="discord-linked"]', TITLE_WORDS)).toEqual([]);
      expect(await tapTargets(page)).toEqual([]);
      await shot(page, `${dir}/title-linked-toast`);

      await linked.click();
      await expect(tid(page, 'discord-panel')).toContainText(
        copy('stormwatch.panel.linkedAs', { name: 'stormkeeper' }),
      );
      expect(await tapTargets(page)).toEqual([]);
      await shot(page, `${dir}/panel`);
      await tid(page, 'discord-unlink').click();
      await expect(tid(page, 'discord-panel')).toContainText(copy('stormwatch.unlink.body'));
      await shot(page, `${dir}/unlink-confirm`);
      await tid(page, 'discord-unlink-confirm').click();
      await expect(tid(page, 'discord-panel')).toHaveCount(0);
      await expect(page.locator('.sw-disc-toast').last()).toHaveText(
        copy('stormwatch.unlink.done'),
      );
      await expect(tid(page, 'link-discord')).toBeVisible();
      expect(await calls(page)).toContain('unlink');
    });

    test('run: toasts wait out a battle, the run end says its own rewards', async ({ page }) => {
      await boot(page, `${DEV_URL}?sw=real&scene=run&seed=1`);
      await expect(tid(page, 'run')).toBeVisible();
      await install(page, { name: 'stormkeeper' });
      const jump = (j: string) =>
        page
          .evaluate((j) => (window as unknown as Win).__swRun.jump(j), j)
          .then(() => frames(page));
      const grant = (g: G[]) =>
        page.evaluate((g) => (window as unknown as Win).__swFake.grant(g), g);

      await jump('battle');
      await grant([{ kind: 'achievement', id: 'first', title: 'First Light' }]);
      await page.waitForTimeout(600); // sleep-ok: no toast may show mid-battle; nothing to wait on
      await expect(page.locator('.sw-disc-toast')).toHaveCount(0);
      await jump('reward');
      const toast = page.locator('.sw-disc-toast');
      await expect(toast).toHaveText(copy('stormwatch.achievement', { title: 'First Light' }));
      await settled(page);
      expect(await overlaps(page, '.tc-toast', ['.sw-run__strip'])).toEqual([]);
      await shot(page, `${dir}/run-reward-toast`);

      await jump('battle');
      await expect(toast).toHaveCount(0);
      await grant([{ kind: 'item', id: 'oilskin', title: 'Wright’s Oilskin' }]);
      await jump('lost');
      const end = tid(page, 'discord-end');
      await expect(end).toHaveText(copy('stormwatch.added', { title: 'Wright’s Oilskin' }));
      await page.waitForTimeout(600); // sleep-ok: the toast must not follow; nothing to wait on
      await expect(toast).toHaveCount(0);
      expect(await tapTargets(page)).toEqual([]);
      expect(await inView(page, '[data-testid="discord-end"]')).toBe(true);
      // polish4: the end line sits under the stats (inside run-lost), clear of them and the foot.
      expect(
        await overlaps(page, '[data-testid="discord-end"]', [
          '[data-testid="run-totals"]',
          '[data-testid="run-stars"]',
          '.sw-run__foot',
        ]),
      ).toEqual([]);
      await shot(page, `${dir}/run-lost-linked`);
      // Said on the card: not again as a toast on the next calm screen.
      await jump('chooseRegion');
      await page.waitForTimeout(700); // sleep-ok: the toast must not follow; nothing to wait on
      await expect(toast).toHaveCount(0);
    });

    test('run end, signed out: where rewards go, and Link Discord', async ({ page }) => {
      await boot(page, `${DEV_URL}?sw=real&scene=run&seed=1`);
      await expect(tid(page, 'run')).toBeVisible();
      await install(page);
      await page.evaluate(() => (window as unknown as Win).__swRun.jump('won'));
      await frames(page);
      const end = tid(page, 'discord-end');
      await expect(end).toContainText(copy('stormwatch.endPitch'));
      expect(await tapTargets(page)).toEqual([]);
      expect(await inView(page, '[data-testid="discord-end-link"]')).toBe(true);
      const overflows = await page.evaluate(() => (window as unknown as Win).__swOverflows());
      expect(overflows).toEqual([]);
      await shot(page, `${dir}/run-won-signed-out`);
      await tid(page, 'discord-end-link').click();
      await expect(tid(page, 'discord-confirm')).toBeVisible();
      await shot(page, `${dir}/run-won-confirm`);
    });
  });
}

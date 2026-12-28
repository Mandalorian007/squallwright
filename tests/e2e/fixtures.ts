/**
 * The e2e `test`: Playwright's, plus automatic guards. A test fails when any page in its context:
 *   - logs a console error or throws an uncaught error (unless the spec allowed it);
 *   - logs a `[layout]` warning, or ends with a layout overflow (`window.__swOverflows`, present
 *     in every build; skipped when SW_SCRAMBLED=1, as word widths are not real then);
 *   - asks for anything off the test server's own origin (CLAUDE.md: no runtime network calls
 *     but the Stormwatch hub, D-006, D-029). Such a request is aborted, so it never reaches
 *     the network either.
 * And one report: a page that lost its GPU device (src/game/boot/device-lost.ts logs
 * `[device-lost] …`, then reloads once) is named in the run's output and the test's annotations,
 * so a reload mid-test ("Execution context was destroyed") says whether the game or the dev
 * server caused it. Not a failure by itself: a lost device is the machine's doing.
 * And one stub: the Stormwatch hub's origin is answered by a local fake for every spec (`hub`
 * lists what reached it). It is not a foreign request, so a build with the hub on never touches
 * the real hub from e2e (the hub is on since D-029; stormwatch.spec.ts checks the shipped build).
 * Specs import `test` and `expect` from this file.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test as base, type Page, type Route } from '@playwright/test';
import { STORMWATCH_HUB_URL } from '../../src/stormwatch/config';

/** src/game/boot/device-lost.ts DEVICE_LOST_MARKER (a literal: that module imports the engine). */
export const DEVICE_LOST_MARKER = '[device-lost]';

export * from '@playwright/test';

/** Console errors a spec expects (substring match); set with `allowErrors`. */
const allowed = new WeakMap<Page, string[]>();

/** Let this page log errors containing any of `substrings` without failing the test. */
/**
 * SW_SCRAMBLED=1: the copy table is scrambled (scripts/scramble-copy.mjs), so word widths are not
 * the real ones. The layout guards (`[layout]` warnings, `__swOverflows`) are skipped: a scramble
 * run judges only whether specs read their words from the copy keys.
 */
const SCRAMBLED = process.env.SW_SCRAMBLED === '1';

export function allowErrors(page: Page, ...substrings: string[]): void {
  allowed.set(page, [...(allowed.get(page) ?? []), ...substrings]);
}

/** Every story scene (src/content/story.ts SCENE_IDS; story.test.ts keeps the two lists equal). */
export const STORY_SCENES = [
  'prologue',
  'prologue:wren',
  'join:osric',
  'join:hesper',
  'meet:reedwater',
  'meet:gale-cliffs',
  'meet:rime-fens',
  'boss:reedwater',
  'boss:gale-cliffs',
  'boss:rime-fens',
  'arrive:gale-cliffs',
  'arrive:rime-fens',
  'lost:reedwater',
  'lost:gale-cliffs',
  'lost:rime-fens',
  'lost:drowned-bay',
  'eye',
  'ending',
  'next-storm',
];

/** text.json, read rather than imported: Playwright's loader wants an import attribute on JSON. */
const TEXT = JSON.parse(
  readFileSync(join(process.cwd(), 'src', 'content', 'data', 'text.json'), 'utf8'),
) as {
  intro: {
    unit: Record<string, unknown>;
    weather: Record<string, unknown>;
    mode: Record<string, unknown>;
  };
};

/**
 * Every kind with an intro card, weather included: read from text.json `intro`, as
 * src/ui/intro-card.ts reads it (intro-card.test.ts checks every `intro.unit` key is a Drowned).
 */
export const INTRO_KINDS: readonly string[] = [
  ...Object.keys(TEXT.intro.unit),
  ...Object.keys(TEXT.intro.weather).map((w) => `weather:${w}`),
  ...Object.keys(TEXT.intro.mode).map((m) => `mode:${m}`),
];

/** Schemes that never leave the page. */
const LOCAL_SCHEMES = new Set(['data:', 'blob:', 'about:']);
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** The hub e2e stubs: the configured one, else the staging hub it will be (hub.md). */
export const HUB_ORIGIN = new URL(STORMWATCH_HUB_URL ?? 'https://opulent-cat-636.convex.site')
  .origin;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, x-player-key',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

/** The fake hub: accepts events, knows no session, has nothing pending. */
async function answerHub(route: Route): Promise<void> {
  const req = route.request();
  const path = new URL(req.url()).pathname;
  const json = (status: number, body: unknown) =>
    route.fulfill({
      status,
      headers: CORS,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  if (path === '/v1/events') {
    // The real hub's shape (engine EventResult): one { event_id, status } per event. The client
    // matches results by id; an unmatched event stays queued and the batch is re-sent.
    const body = req.postDataJSON() as { events?: { event_id?: string }[] } | null;
    const results = (body?.events ?? []).map((e) => ({ event_id: e.event_id, status: 'accepted' }));
    return json(200, { results, grants: [] });
  }
  if (path === '/v1/me') return json(401, { error: 'unauthorized' });
  if (path === '/v1/unlink') return json(200, { ok: true });
  if (/^\/v1\/players\/[^/]+\/pending$/.test(path)) return json(200, { grants: [] });
  return json(404, { error: 'not_found' });
}

export const test = base.extend<{
  guards: undefined;
  foreign: string[];
  hub: string[];
  introsSeen: boolean;
  intros: undefined;
  storySeen: boolean;
  story: undefined;
}>({
  // refine2 (words5): every enemy and boss intro card counts as seen, so no card covers the
  // board a spec taps. A spec about the cards sets `test.use({ introsSeen: false })`.
  introsSeen: [true, { option: true }],
  intros: [
    async ({ context, introsSeen }, use) => {
      if (introsSeen) {
        await context.addInitScript((kinds: readonly string[]) => {
          try {
            const env = { v: 1, t: 0, d: { version: 1, seen: kinds } };
            localStorage.setItem('thunderclap:squallwright:intros', JSON.stringify(env));
          } catch {
            // No storage: the cards still show.
          }
        }, INTRO_KINDS);
      }
      await use(undefined);
    },
    { auto: true },
  ],
  // story13: every story scene counts as seen, so Start and Continue still open on the board
  // (whatever `introsSeen` says). A spec about the story sets `test.use({ storySeen: false })`.
  storySeen: [true, { option: true }],
  story: [
    async ({ context, storySeen }, use) => {
      if (storySeen) {
        await context.addInitScript((seen: string[]) => {
          try {
            const env = { v: 1, t: 0, d: { version: 1, seen } };
            localStorage.setItem('thunderclap:squallwright:story', JSON.stringify(env));
          } catch {
            // No storage: the scenes still show.
          }
        }, STORY_SCENES);
      }
      await use(undefined);
    },
    { auto: true },
  ],
  foreign: [
    async ({ context }, use) => {
      const heard: string[] = [];
      await context.route(
        (url) => !LOCAL_SCHEMES.has(url.protocol) && !LOCAL_HOSTS.has(url.hostname),
        (route) => {
          heard.push(route.request().url());
          return route.abort('blockedbyclient');
        },
      );
      await use(heard);
      if (heard.length > 0) throw new Error(`Foreign requests:\n  ${heard.join('\n  ')}`);
    },
    { auto: true },
  ],
  // Registered after `foreign`, so it answers the hub's origin first (Playwright tries the
  // newest route first).
  hub: [
    async ({ context, foreign }, use) => {
      void foreign;
      const heard: string[] = [];
      await context.route(
        (url) => url.origin === HUB_ORIGIN,
        (route) => {
          heard.push(`${route.request().method()} ${route.request().url()}`);
          return answerHub(route);
        },
      );
      await use(heard);
    },
    { auto: true },
  ],
  guards: [
    async ({ context }, use, testInfo) => {
      const problems: string[] = [];
      const lost: string[] = [];
      const watch = (page: Page) => {
        const ok = (text: string) => (allowed.get(page) ?? []).some((s) => text.includes(s));
        page.on('console', (msg) => {
          const text = msg.text();
          if (text.startsWith(DEVICE_LOST_MARKER)) lost.push(text);
          if (msg.type() === 'error' && !ok(text)) problems.push(`console error: ${text}`);
          if (!SCRAMBLED && msg.type() === 'warning' && text.startsWith('[layout]'))
            problems.push(text);
        });
        page.on('pageerror', (err) => {
          if (!ok(err.message)) problems.push(`page error: ${err.message}`);
        });
      };
      for (const page of context.pages()) watch(page);
      context.on('page', watch);

      await use(undefined);

      for (const line of lost) {
        testInfo.annotations.push({ type: 'device-lost', description: line });
        console.log(`[e2e] ${testInfo.titlePath.slice(1).join(' › ')}: ${line}`);
      }
      for (const page of SCRAMBLED ? [] : context.pages()) {
        if (page.isClosed()) continue;
        const overflows = await page
          .evaluate(() => {
            const fn = (window as unknown as { __swOverflows?: () => unknown }).__swOverflows;
            return fn ? fn() : [];
          })
          .catch(() => []);
        if (Array.isArray(overflows) && overflows.length > 0) {
          problems.push(`layout overflow: ${JSON.stringify(overflows)}`);
        }
      }
      if (problems.length > 0) throw new Error(`Page problems:\n  ${problems.join('\n  ')}`);
    },
    { auto: true },
  ],
});

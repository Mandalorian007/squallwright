/**
 * The e2e `test`: Playwright's, plus automatic guards. A test fails when any page in its context:
 *   - logs a console error or throws an uncaught error (unless the spec allowed it);
 *   - logs a `[layout]` warning, or ends with a layout overflow (`window.__swOverflows`, present
 *     in every build);
 *   - asks for anything off the test server's own origin (CLAUDE.md: no runtime network calls;
 *     the Stormwatch hub ships null, D-006). Such a request is aborted, so it never reaches
 *     the network either.
 * Specs import `test` and `expect` from this file.
 */
import { test as base, type Page } from '@playwright/test';

export * from '@playwright/test';

/** Console errors a spec expects (substring match); set with `allowErrors`. */
const allowed = new WeakMap<Page, string[]>();

/** Let this page log errors containing any of `substrings` without failing the test. */
export function allowErrors(page: Page, ...substrings: string[]): void {
  allowed.set(page, [...(allowed.get(page) ?? []), ...substrings]);
}

/** Schemes that never leave the page. */
const LOCAL_SCHEMES = new Set(['data:', 'blob:', 'about:']);
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export const test = base.extend<{ guards: undefined; foreign: string[] }>({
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
  guards: [
    async ({ context }, use) => {
      const problems: string[] = [];
      const watch = (page: Page) => {
        const ok = (text: string) => (allowed.get(page) ?? []).some((s) => text.includes(s));
        page.on('console', (msg) => {
          const text = msg.text();
          if (msg.type() === 'error' && !ok(text)) problems.push(`console error: ${text}`);
          if (msg.type() === 'warning' && text.startsWith('[layout]')) problems.push(text);
        });
        page.on('pageerror', (err) => {
          if (!ok(err.message)) problems.push(`page error: ${err.message}`);
        });
      };
      for (const page of context.pages()) watch(page);
      context.on('page', watch);

      await use(undefined);

      for (const page of context.pages()) {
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

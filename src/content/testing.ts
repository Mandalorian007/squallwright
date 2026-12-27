// Copy helpers for unit tests (testkeys, wave 19): assert through the copy table, never literal
// English, so a copy rewrite breaks no test. The e2e twins live in tests/e2e/helpers.ts.
//
//   expect(el.textContent).toMatch(copyPattern('hud.idle.one'))        // any {who}
//   expect(el.textContent).toMatch(copyPattern('hud.idle.one', { who: 'Osric' }, { anchor: true }))
//   expect(line).toMatch(copyStart('readout.afterLead'))               // ^"After this "
import { type CopyKey, type CopyVars, tx } from './copy';

/** `s` with every RegExp metacharacter escaped. */
export const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A RegExp that matches the words at `key` with any value in each hole the caller did not fill.
 * Pass `vars` to pin some holes; `anchor` adds ^…$, `start` only the ^.
 */
export function copyPattern(
  key: CopyKey | string,
  vars: CopyVars = {},
  opts: { anchor?: boolean; start?: boolean; flags?: string } = {},
): RegExp {
  const MARK = '\u0001';
  const marked = tx(key, vars).replace(/\{[^{}]*\}/g, MARK);
  const body = escapeRe(marked).replaceAll(MARK, '[\\s\\S]*?');
  const src = opts.anchor ? `^${body}$` : opts.start ? `^${body}` : body;
  return new RegExp(src, opts.flags);
}

/** A RegExp for the start of the words at `key`, up to its first unfilled hole. */
export const copyStart = (key: CopyKey | string, vars?: CopyVars): RegExp =>
  new RegExp(`^${escapeRe(tx(key, vars).split('{')[0] ?? '')}`);

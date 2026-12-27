// Copy templates (copykeys, wave 19). Pure string work, shared by the validator (which fills rule
// numbers at load) and `t()` (which fills the caller's values at run time).
//
// A template is plain text with holes:
//   {name}                     a value the caller passes: t('hint.hits', { n: 3 })
//   {bolt.damage}              a rule number from the data, filled when content loads: an ability
//                              or unit id, a dot, one of its fields (see `ruleVars`)
//   {damage}                   inside abilities.json / units.json prose only: that entry's field
//   {n, plural, one {# turn} other {# turns}}
//                              a plural (ICU style): `=0`/`=1`/... exact cases, then `one`, then
//                              `other`; `#` is the number. Branches may hold other holes.
//
// A hole with no value is left as written, so a missing value shows in the game and in tests
// rather than as an empty gap.

export type CopyVars = Readonly<Record<string, string | number>>;

/** The numbers a rule template may name, from one ability or unit entry. */
export function ruleVars(
  entry: Readonly<Record<string, unknown>>,
): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(entry)) if (typeof v === 'number') out[k] = v;
  const min = entry.minRange;
  const max = entry.maxRange;
  if (typeof min === 'number' && typeof max === 'number')
    out.range = min === max ? `${max}` : `${min} to ${max}`;
  const attack = entry.attack as Record<string, unknown> | undefined;
  if (attack && typeof attack.damage === 'number') out.attack = attack.damage;
  // A unit's other attack numbers (a line's `length`, a chain's `drag`, a flood's `reach`), by
  // their own names, unless the unit already has a field of that name (`size`).
  if (attack)
    for (const [k, v] of Object.entries(attack))
      if (typeof v === 'number' && k !== 'damage' && !(k in out)) out[k] = v;
  return out;
}

/** Index of the `}` closing the `{` at `open`, or -1. */
function closing(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

/** Plural branches `one {…} other {…}` → a map. */
function branches(body: string): Map<string, string> | null {
  const out = new Map<string, string>();
  let i = 0;
  while (i < body.length) {
    while (body[i] === ' ') i++;
    if (i >= body.length) break;
    const open = body.indexOf('{', i);
    if (open < 0) return null;
    const key = body.slice(i, open).trim();
    const close = closing(body, open);
    if (!key || close < 0) return null;
    out.set(key, body.slice(open + 1, close));
    i = close + 1;
  }
  return out.has('other') ? out : null;
}

function plural(n: number, cases: Map<string, string>): string {
  return cases.get(`=${n}`) ?? (n === 1 ? cases.get('one') : undefined) ?? cases.get('other') ?? '';
}

/**
 * Fill a template's holes from `vars`. `keep` (the default) leaves a hole with no value as
 * written; the validator passes a callback to collect the names it could not fill.
 */
export function fill(
  template: string,
  vars: CopyVars = {},
  missing?: (name: string) => void,
): string {
  let out = '';
  let i = 0;
  while (i < template.length) {
    const open = template.indexOf('{', i);
    if (open < 0) {
      out += template.slice(i);
      break;
    }
    out += template.slice(i, open);
    const close = closing(template, open);
    if (close < 0) {
      out += template.slice(open);
      break;
    }
    const inner = template.slice(open + 1, close);
    const m = /^\s*([\w.]+)\s*,\s*plural\s*,(.*)$/s.exec(inner);
    if (m) {
      const v = vars[m[1]!];
      const cases = branches(m[2]!);
      if (
        typeof v === 'number' ||
        (typeof v === 'string' && v !== '' && !Number.isNaN(Number(v)))
      ) {
        if (cases) {
          const n = Number(v);
          out += fill(plural(n, cases).replaceAll('#', String(n)), vars, missing);
        } else out += template.slice(open, close + 1);
      } else {
        missing?.(m[1]!);
        out += template.slice(open, close + 1);
      }
    } else if (/^[\w.]+$/.test(inner)) {
      const v = vars[inner];
      if (v === undefined) {
        missing?.(inner);
        out += template.slice(open, close + 1);
      } else out += String(v);
    } else out += template.slice(open, close + 1);
    i = close + 1;
  }
  return out;
}

/** The hole names a template uses (plural counts included), for checks. */
export function holes(template: string): string[] {
  const names: string[] = [];
  fill(template, {}, (n) => names.push(n));
  return names;
}

/**
 * Fill only the rule-number holes (`{bolt.damage}`, and `{damage}` with `own`) in every string
 * under `v`, leaving run-time holes alone. Used at load, so the pack's copy already carries the
 * numbers. `bad` gets each dotted hole that names no rule number.
 */
export function fillRuleNumbers(
  v: unknown,
  refs: Readonly<Record<string, string | number>>,
  own: CopyVars | null,
  bad: (name: string) => void,
): unknown {
  if (typeof v === 'string') {
    const vars = own ? { ...refs, ...own } : refs;
    return fill(v, vars, (name) => {
      if (name.includes('.')) bad(name);
    });
  }
  if (Array.isArray(v)) return v.map((x) => fillRuleNumbers(x, refs, own, bad));
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = fillRuleNumbers(x, refs, own, bad);
    return out;
  }
  return v;
}

/** `{ 'bolt.damage': 3, 'wren.hp': 3, ... }` from the raw ability and unit tables. */
export function ruleRefs(...tables: unknown[]): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const t of tables) {
    if (!t || typeof t !== 'object') continue;
    for (const [id, e] of Object.entries(t as Record<string, unknown>)) {
      if (!e || typeof e !== 'object') continue;
      for (const [k, n] of Object.entries(ruleVars(e as Record<string, unknown>)))
        out[`${id}.${k}`] = n;
    }
  }
  return out;
}

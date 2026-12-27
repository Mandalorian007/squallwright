#!/usr/bin/env node
// Copy scramble (testkeys, wave 19): proves the tests do not depend on the words. Rewrites every
// string in src/content/data/text.json in place with each letter rotated 13 places (ROT13), so
// every line reads differently but keeps its length, its holes and its plural shape:
//
//   "End turn"                         → "Raq ghea"
//   "Hits for {n}."                    → "Uvgf sbe {n}."
//   "{n, plural, one {# turn} other {# turns}}" → "{n, plural, one {# ghea} other {# gheaf}}"
//
// Then run the suites: a test that still passes asserts through t() / the copy helpers or a
// data-testid; one that fails pins literal English. Put the words back with
// `git checkout src/content/data/text.json` (or `node scripts/scramble-copy.mjs` again: ROT13 is
// its own inverse).
//
// `--check` prints how many strings would change and exits without writing.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = join(root, 'src', 'content', 'data', 'text.json');

const rot = (s) =>
  s.replace(/[A-Za-z]/g, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });

/** Index of the `}` closing the `{` at `open`, or -1. */
function closing(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

/** A hole's inside: a plural keeps its name and selectors and scrambles its branches. */
function hole(inner) {
  const m = /^(\s*\w+\s*,\s*plural\s*,)([\s\S]*)$/.exec(inner);
  if (!m) return inner; // {name} or {bolt.damage}: a value, left as written
  let out = m[1];
  const rest = m[2];
  let i = 0;
  while (i < rest.length) {
    const open = rest.indexOf('{', i);
    if (open < 0) {
      out += rest.slice(i);
      break;
    }
    const close = closing(rest, open);
    if (close < 0) {
      out += rest.slice(i);
      break;
    }
    out += `${rest.slice(i, open)}{${scramble(rest.slice(open + 1, close))}}`;
    i = close + 1;
  }
  return out;
}

export function scramble(s) {
  let out = '';
  let i = 0;
  while (i < s.length) {
    const open = s.indexOf('{', i);
    if (open < 0) {
      out += rot(s.slice(i));
      break;
    }
    const close = closing(s, open);
    if (close < 0) {
      out += rot(s.slice(i));
      break;
    }
    out += `${rot(s.slice(i, open))}{${hole(s.slice(open + 1, close))}}`;
    i = close + 1;
  }
  return out;
}

function walk(v, count) {
  if (typeof v === 'string') {
    const s = scramble(v);
    if (s !== v) count.n++;
    return s;
  }
  if (Array.isArray(v)) return v.map((x) => walk(x, count));
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, count)]));
  return v;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const count = { n: 0 };
  const next = walk(JSON.parse(readFileSync(FILE, 'utf8')), count);
  if (process.argv.includes('--check')) {
    console.log(`scramble-copy: ${count.n} strings would change`);
  } else {
    writeFileSync(FILE, `${JSON.stringify(next, null, 2)}\n`);
    console.log(`scramble-copy: rotated ${count.n} strings in text.json (run again to restore)`);
  }
}

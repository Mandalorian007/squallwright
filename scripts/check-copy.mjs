#!/usr/bin/env node
// Copy check (copykeys, wave 19). Run by `pnpm check`. Player-facing words live in keyed data
// (src/content/data/text.json, read through `t()` in src/content/copy.ts), so "reword X" is one
// edit in one place. This script fails on a sentence literal in game code outside that table.
//
// What counts as a sentence literal: a string or template literal in src/ui, src/scenes,
// src/game or src/stormwatch (outside tests) whose text, with `${…}` holes taken out, has two or
// more words and starts with a capital letter ("End turn", "Your heroes rest."), or has three or
// more words. Skipped as not player copy:
//   - import/export specifiers, property names, `case` labels and type positions;
//   - arguments to `console.*`, `new Error(…)`/`throw`, `querySelector*`, `matchMedia`, `log`,
//     `warn`, `fail`, `assert*`;
//   - strings that look like CSS, selectors, URLs, paths, fonts or ids (`:`/`;`/`#`/`(`/`px`,
//     no spaces between letters, and so on: see `looksLikeCode`).
//   - a line carrying (or following a line carrying) a `copy-ok` comment: the reason is the rest
//     of the comment. Use it for words that are not copy (a font family, a dev log).
//
// ALLOW lists whole files that may keep literals: dev screens and files a later lane covers.
//
// Exit 1 and print every hit as `file:line  "text"`. `--count` prints counts per file instead.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSync } from 'vite';

/** Stands for a `${…}` hole in a template literal's text. */
const HOLE = '\u0000';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const DIRS = ['src/ui', 'src/scenes', 'src/game', 'src/stormwatch'];

/**
 * Files (or folders, ending in `/`) that may keep literals. Each needs a reason. Keep it short:
 * a new screen puts its words in text.json, not here.
 */
export const ALLOW = {
  'src/scenes/dev/': 'dev screens: never shown to players',
  'src/game/dev.ts': 'dev probe',
  'src/game/perf-probe.ts': 'dev probe',
  'src/game/controller/': 'no player copy: rules driver, logs and bot',
  'src/stormwatch/fake.ts':
    'dev and e2e stand-in for the hub (check-dist keeps it out of the build)',
  'src/stormwatch/rewards.ts':
    "the hub manifest's grant and achievement names, which must match the hub exactly",
  'src/scenes/event-shadow.ts':
    'dev-only drift diagnostics (events vs state), never shown to players',
  // TODO(copykeys pass 2): the hudsplit lane is splitting the HUD; move its words after it lands.
  'src/ui/hud.ts': 'TODO copykeys pass 2 (hudsplit lane owns it now)',
  'src/ui/hud/': 'TODO copykeys pass 2 (hudsplit lane owns it now)',
  'src/scenes/battle.ts': 'TODO copykeys pass 2 (hudsplit lane owns it now)',
};

const SKIP_CALLS =
  /^(console\.\w+|.*\.?(querySelector|querySelectorAll|closest|matches|matchMedia|setProperty|getPropertyValue|log|warn|debug|fail|assert\w*|setAttribute\('data-|toHaveText|getByText|describe|it|test))$/;

function isTest(p) {
  return /\.test\.ts$|[./]testing\.ts$|\/test\/|\.spec\.ts$|fixtures?\.ts$/.test(p);
}

function allowed(rel) {
  for (const k of Object.keys(ALLOW))
    if (k.endsWith('/') ? rel.startsWith(k) : rel === k) return true;
  return false;
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.ts$/.test(name) && !/\.d\.ts$/.test(name)) yield p;
  }
}

/** True for text that is code, not words: CSS, selectors, URLs, ids, fonts, keys. */
export function looksLikeCode(s) {
  if (
    /[{};<>=|\\]|\bpx\b|\d(px|rem|em|ms|s|vh|vw|deg|%)\b|#[0-9a-f]{3}|rgba?\(|var\(--|calc\(/i.test(
      s,
    )
  )
    return true;
  if (/^[\w.-]+(\s+[\w.-]+)*$/.test(s) && /[-_.]\w/.test(s) && !/\s[a-z]+\s/.test(s)) return true;
  if (/^(https?:|\/|\.\/|data:)/.test(s)) return true;
  if (/^[:.#[]/.test(s)) return true; // a selector
  if (/^[a-z][\w-]*(\s[a-z][\w-]*)*$/.test(s) && s.split(/\s+/).length < 3) return true;
  if (/\b(sans-serif|serif|monospace|system-ui|Instrument Sans|Big Shoulders)\b/.test(s))
    return true;
  if (/^[A-Z_]+(\s[A-Z_]+)*$/.test(s)) return true; // CONSTANTS or key names
  return false;
}

/** True if `s` reads as player words. */
export function isSentence(s) {
  const text = s.replaceAll(HOLE, ' ').trim();
  if (!text || looksLikeCode(text)) return false;
  const words = text.split(/\s+/).filter((w) => /[A-Za-z]{2,}/.test(w));
  if (words.length >= 3) return true;
  return words.length >= 2 && /^[A-Z][a-z’']/.test(text);
}

function literalText(node) {
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral')
    return node.quasis.map((q) => q.value.cooked ?? q.value.raw).join(HOLE);
  return null;
}

/** The source text of a callee, without spaces: `console.log`, `el.querySelector`. */
function calleeName(src, call) {
  const e = call.callee;
  return src.slice(e.start, e.end).replace(/\s+/g, '');
}

const TYPE_PARENT = /^TS/;

/** True if the literal at the end of `chain` (ancestors, nearest last) is not player copy. */
function skipped(src, chain) {
  for (let i = chain.length - 2; i >= 0; i--) {
    const p = chain[i];
    const child = chain[i + 1];
    const t = p.type;
    if (t === 'ImportDeclaration' || (t === 'ExportNamedDeclaration' && p.source === child))
      return true;
    if (t === 'ExportAllDeclaration' || t === 'ImportExpression') return true;
    if (
      TYPE_PARENT.test(t) &&
      t !== 'TSAsExpression' &&
      t !== 'TSSatisfiesExpression' &&
      t !== 'TSNonNullExpression'
    )
      return true;
    if (
      (t === 'Property' || t === 'PropertyDefinition' || t === 'MethodDefinition') &&
      p.key === child
    )
      return true;
    if (t === 'MemberExpression' && p.property === child) return true;
    if (t === 'SwitchCase' && p.test === child) return true;
    if (t === 'NewExpression' && /Error$/.test(src.slice(p.callee.start, p.callee.end)))
      return true;
    if (t === 'ThrowStatement') return true;
    if (t === 'CallExpression' && SKIP_CALLS.test(calleeName(src, p))) return true;
    if (t === 'BinaryExpression' && /^(===|!==|==|!=|in)$/.test(p.operator)) return true;
    if (/Statement$|Declaration$/.test(t) && t !== 'ExpressionStatement' && t !== 'ReturnStatement')
      if (t !== 'VariableDeclaration') break;
  }
  return false;
}

/** Every sentence literal in one file: `{ line, text }`. */
export function scanSource(src, file = 'x.ts') {
  const { program } = parseSync(file, src, { lang: 'ts' });
  const lineStarts = [0];
  for (let i = 0; i < src.length; i++) if (src[i] === '\n') lineStarts.push(i + 1);
  const lineOf = (pos) => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const lines = src.split('\n');
  const hits = [];
  const chain = [];
  const visit = (node) => {
    if (!node || typeof node.type !== 'string') return;
    chain.push(node);
    const text = literalText(node);
    if (text !== null && isSentence(text) && !skipped(src, chain)) {
      const line = lineOf(node.start);
      const near = `${lines[line] ?? ''}\n${lines[line - 1] ?? ''}`;
      if (!/copy-ok/.test(near)) hits.push({ line: line + 1, text: text.replaceAll(HOLE, '{…}') });
    }
    if (node.type !== 'Literal')
      for (const k of Object.keys(node)) {
        if (k === 'parent') continue;
        const v = node[k];
        if (Array.isArray(v)) for (const x of v) visit(x);
        else if (v && typeof v === 'object' && typeof v.type === 'string') visit(v);
      }
    chain.pop();
  };
  visit(program);
  return hits;
}

export function scan(dirs = DIRS) {
  const out = [];
  for (const d of dirs) {
    for (const p of walk(join(root, d))) {
      const rel = relative(root, p).split(sep).join('/');
      if (isTest(rel) || allowed(rel)) continue;
      for (const h of scanSource(readFileSync(p, 'utf8'), rel)) out.push({ file: rel, ...h });
    }
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const hits = scan();
  if (process.argv.includes('--count')) {
    const per = {};
    for (const h of hits) per[h.file] = (per[h.file] ?? 0) + 1;
    for (const [f, n] of Object.entries(per).sort((a, b) => b[1] - a[1])) console.log(`${n}\t${f}`);
    console.log(`${hits.length} total`);
    process.exit(0);
  }
  if (hits.length) {
    for (const h of hits) console.log(`${h.file}:${h.line}  ${JSON.stringify(h.text)}`);
    console.log(
      `\ncheck-copy: ${hits.length} sentence literal(s) outside the copy table. Put the words in ` +
        `src/content/data/text.json and read them with t('section.key') (src/content/copy.ts), ` +
        `or mark a non-copy string with a "copy-ok: <reason>" comment.`,
    );
    process.exit(1);
  }
  console.log(`check-copy: ok (${Object.keys(ALLOW).length} allowlisted paths)`);
}

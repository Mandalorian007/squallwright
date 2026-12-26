#!/usr/bin/env node
// Writes src/content/licences.json: the open-source licences of every package the game bundles
// (package.json `dependencies`; dev tools are not shipped), read from node_modules. The About
// screen (src/ui/settings.ts) lists them and shows each full text. Run after changing or bumping
// a dependency: `node scripts/licences.mjs`. src/content/licences.test.ts fails while the file is
// out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The licences of the bundled packages, sorted by name. */
export function collectLicences(dir = root) {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  return Object.keys(pkg.dependencies ?? {})
    .sort()
    .map((name) => {
      const base = join(dir, 'node_modules', name);
      const meta = JSON.parse(readFileSync(join(base, 'package.json'), 'utf8'));
      let text = '';
      for (const f of ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE']) {
        try {
          text = readFileSync(join(base, f), 'utf8').replaceAll('\r\n', '\n').trim();
          break;
        } catch {
          // try the next name
        }
      }
      // The holder: a "Copyright (c) 2026 …" / "Copyright 2022 …" line, else the text's first line
      // (some font licences open with the holder's name alone).
      const lines = text.split('\n');
      const copyright = (
        lines.find((l) => /^\s*copyright\s+(\(c\)|©|\d{4})/i.test(l)) ??
        lines[0] ??
        ''
      ).trim();
      return { name, version: meta.version, license: meta.license ?? 'UNKNOWN', copyright, text };
    });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = join(root, 'src', 'content', 'licences.json');
  writeFileSync(out, `${JSON.stringify(collectLicences(), null, 2)}\n`);
  console.log(`licences: wrote ${out.slice(root.length + 1)}`);
}

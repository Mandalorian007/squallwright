import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkFiles, ENGINE, FETCH, importsOf, NETWORK_EXEMPT } from './check-boundaries.mjs';

// Bad examples are built from pieces so this file passes the check itself.
const eng = ENGINE;
const entry = new Set([eng, `${eng}/core`, `${eng}/audio`]);
const run = (files: Record<string, string>, entries = entry) =>
  checkFiles(
    Object.entries(files).map(([rel, text]) => ({ rel, text })),
    entries,
  );
const rnd = ['Math', 'random'].join('.');
const ls = ['local', 'Storage'].join('');

describe('importsOf', () => {
  it('finds every form and marks type-only ones', () => {
    const text = [
      `import type { A } from './a';`,
      `import { b } from './b';`,
      `export type { C } from './c';`,
      `export { d } from './d';`,
      `import './e';`,
      `const f = await import('./f');`,
      'import {',
      '  g,',
      '  h,',
      `} from './gh';`,
    ].join('\n');
    expect(importsOf(text)).toEqual([
      { spec: './a', line: 1, typeOnly: true },
      { spec: './b', line: 2, typeOnly: false },
      { spec: './c', line: 3, typeOnly: true },
      { spec: './d', line: 4, typeOnly: false },
      { spec: './e', line: 5, typeOnly: false },
      { spec: './f', line: 6, typeOnly: false },
      { spec: './gh', line: 7, typeOnly: false },
    ]);
  });
});

describe('check-boundaries', () => {
  it('passes a clean tree', () => {
    expect(
      run({
        'src/rules/apply.ts': `import { createRng } from './rng';\nimport type { MapDef } from '../content/maps';\nexport const x = 1;`,
        'src/rules/rng.ts': 'export function createRng() {}',
        'src/rules/types.ts': `import type { UnitDef } from '@game/content/units';\nexport type Id = string;`,
        'src/rules/rng.test.ts': `import { describe } from 'vitest';\nimport { createRng } from './rng';`,
        'src/rules/situations/s1.test.ts': `import { reedwater } from '../../content/maps';`,
        'src/content/maps.ts': `import type { Id } from '../rules/types';\nexport const reedwater = 1;`,
        'src/content/units.ts': `import { reedwater } from './maps';\nexport type UnitDef = { id: string };`,
        'src/scenes/battle.ts': `import { SceneStack } from '${eng}/core';\nimport '../rules/apply';`,
        'src/main.ts': `import { createGame } from '${eng}';\nimport { x } from '@game/rules/apply';`,
      }),
    ).toEqual([]);
  });

  it('passes an empty rules folder', () => {
    expect(run({ 'src/main.ts': `import { createGame } from '${eng}';` })).toEqual([]);
  });

  it('flags a deep or unknown engine import anywhere', () => {
    const p = run({ 'src/scenes/a.ts': `import x from '${eng}/dist/core/scene.js';` });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('not a public entry point');
  });

  it('flags rules importing the engine directly and transitively', () => {
    const p = run({
      'src/rules/a.ts': `import { b } from './b';`,
      'src/rules/b.ts': `import { c } from '../content/c';\nexport const b = 1;`,
      'src/content/c.ts': `import { AudioEngine } from '${eng}/audio';`,
    });
    expect(
      p.some((s) => s.startsWith('src/rules/a.ts:1') && s.includes('reaches the engine')),
    ).toBe(true);
    expect(p.some((s) => s.includes('content/ must not import the engine'))).toBe(true);
    expect(p.some((s) => s.includes('only with `import type`'))).toBe(true);
    expect(run({ 'src/rules/a.ts': `import { x } from '${eng}/core';` })[0]).toContain(
      'rules/ must not import the engine',
    );
  });

  it('lets rules take content only as types', () => {
    const p = run({
      'src/rules/a.ts': `import { reedwater } from '../content/maps';`,
      'src/content/maps.ts': 'export const reedwater = 1;',
    });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('only with `import type`');
    expect(
      run({
        'src/rules/a.ts': `import type { MapDef } from '../content/maps';`,
        'src/content/maps.ts': 'export type MapDef = { id: string };',
      }),
    ).toEqual([]);
  });

  it('flags rules importing any other folder of the game, or any package', () => {
    for (const area of ['scenes', 'render', 'fx', 'ui', 'game', 'audio', 'stormwatch']) {
      const p = run({
        'src/rules/a.ts': `import type { X } from '../${area}/x';`,
        [`src/${area}/x.ts`]: 'export type X = 1;',
      });
      expect(p, area).toHaveLength(1);
      expect(p[0]).toContain(`rules/ must not import ${area}/`);
    }
    expect(run({ 'src/rules/a.ts': `import { x } from '../main';` })[0]).toContain(
      'rules/ must not import src/',
    );
    const pkg = run({ 'src/rules/a.ts': `import { z } from 'zod';` });
    expect(pkg).toHaveLength(1);
    expect(pkg[0]).toContain('rules/ imports only rules/');
    // Rules tests may use vitest and node builtins, but nothing of the presentation.
    expect(
      run({ 'src/rules/a.test.ts': `import { it } from 'vitest';\nimport { x } from 'node:fs';` }),
    ).toEqual([]);
    expect(
      run({
        'src/rules/a.test.ts': `import { y } from '../scenes/y';`,
        'src/scenes/y.ts': 'export const y = 1;',
      }),
    ).toHaveLength(1);
  });

  it('flags the wall clock, unseeded randomness and browser globals in rules', () => {
    const p = run({
      'src/rules/a.ts': [
        `const r = ${rnd}();`,
        'const t = Date.now();',
        'const w = window.innerWidth;',
        `// ${rnd}() in a comment is fine`,
        'const u = crypto.randomUUID();',
        'setTimeout(() => {}, 1);',
      ].join('\n'),
    });
    expect(p.map((s) => s.split('  ')[0])).toEqual([
      'src/rules/a.ts:1',
      'src/rules/a.ts:2',
      'src/rules/a.ts:3',
      'src/rules/a.ts:5',
      'src/rules/a.ts:6',
    ]);
    // Tests may read the clock and roll dice (to prove the rng never does).
    expect(run({ 'src/rules/a.test.ts': `Date.now();\n${rnd}();` })).toEqual([]);
  });

  it('holds content to data: only content/ and rules/types', () => {
    const p = run({
      'src/content/a.ts': `import { x } from '../scenes/x';\nimport { y } from '../rules/apply';`,
      'src/scenes/x.ts': 'export const x = 1;',
      'src/rules/apply.ts': 'export const y = 1;',
    });
    expect(p).toHaveLength(2);
    expect(p.every((s) => s.includes('content/ imports only'))).toBe(true);
  });

  it('keeps raw storage out of game code', () => {
    const p = run({ 'src/ui/a.ts': `${ls}.setItem('k', 'v');` });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('save store');
    expect(run({ 'src/ui/a.test.ts': `${ls}.clear();` })).toEqual([]);
  });

  it('keeps the network to the stormwatch folder and the engine client', () => {
    const net = new Set([...entry, `${eng}/stormwatch`, `${eng}/events`]);
    expect(
      run(
        {
          'src/stormwatch/real.ts': `import { a } from '${eng}/stormwatch';\nimport { b } from '${eng}/events';`,
        },
        net,
      ),
    ).toEqual([]);
    const p = run(
      {
        'src/scenes/a.ts': `import { a } from '${eng}/stormwatch';`,
        'src/game/b.ts': `import { b } from '${eng}/events';`,
      },
      net,
    );
    expect(p).toHaveLength(2);
    expect(p.every((s) => s.includes('stormwatch/ only'))).toBe(true);
    const call = ['fe', 'tch'].join('');
    const socket = ['Web', 'Socket'].join('');
    const beacon = ['send', 'Beacon'].join('');
    const q = run(
      {
        'src/ui/a.ts': `void ${call}('/x');`,
        'src/stormwatch/c.ts': `new ${socket}('wss://x');`,
        'src/game/d.ts': `navigator.${beacon}('/x');`,
        'src/ui/a.test.ts': `void ${call}('/x');`,
      },
      net,
    );
    expect(q).toHaveLength(3);
    expect(q.every((s) => s.includes('no runtime network calls'))).toBe(true);
  });

  it('catches fetch in every form, not only a call', () => {
    const f = ['fe', 'tch'].join('');
    const bad = [
      `void ${f}('/x');`,
      `const { ${f} } = self;`,
      `const { ${f}: net } = scope;`,
      `const { caches, ${f}: net } = scope;`,
      `const g = ${f};`,
      `run(${f});`,
      `self.${f}('/x');`,
      `const g = globalThis.${f};`,
      `const g = self['${f}'];`,
      `${f}.call(self, req);`,
    ];
    for (const line of bad) {
      expect(line).toMatch(FETCH);
      const p = run({ 'src/game/a.ts': line });
      expect(p, line).toHaveLength(1);
      expect(p[0]).toContain('no runtime network calls');
    }
    const fine = [
      `self.addEventListener('${f}', on);`,
      `  ${f}: (request: Request) => Promise<Response>;`,
      `const prefetched = 1;`,
      `// ${f}('/x') in a comment`,
    ];
    for (const line of fine) expect(run({ 'src/game/a.ts': line }), line).toEqual([]);
  });

  it('exempts only the named offline worker, only for fetch (D-025)', () => {
    expect([...NETWORK_EXEMPT.keys()]).toEqual(['src/game/offline/sw.ts']);
    const real = readFileSync(new URL('../src/game/offline/sw.ts', import.meta.url), 'utf8');
    // The real worker passes under its own name and is caught anywhere else.
    expect(run({ 'src/game/offline/sw.ts': real })).toEqual([]);
    const moved = run({ 'src/game/offline/other.ts': real });
    expect(moved.length).toBeGreaterThan(0);
    expect(moved.every((s) => s.includes('no runtime network calls'))).toBe(true);
    // The exemption covers fetch only: any other connection in the worker is still caught.
    const socket = ['Web', 'Socket'].join('');
    const p = run({ 'src/game/offline/sw.ts': `${real}\nnew ${socket}('wss://x');` });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain(socket);
  });

  it('ignores files outside src for the layering rules', () => {
    expect(run({ 'scripts/x.mjs': `${rnd}();\nimport { y } from '../src/scenes/y';` })).toEqual([]);
  });
});

describe('the controller (C9)', () => {
  const save = `${eng}/save`;
  const withSave = new Set([...entry, save]);

  it('passes a controller on rules, content and the save entry', () => {
    expect(
      run(
        {
          'src/game/controller/controller.ts': [
            `import { createSaveStore } from '${save}';`,
            `import type { RulesApi } from '../../rules/types';`,
            `import { createRng } from '@game/rules/rng';`,
            `import { content } from '../../content/index';`,
            `import { replay } from './replay';`,
            'export const DEV = import.meta.env.DEV;',
          ].join('\n'),
          'src/game/controller/replay.ts': 'export const replay = 1;',
          'src/game/controller/controller.test.ts': `import { it } from 'vitest';\nimport { x } from 'node:fs';`,
          'src/rules/types.ts': 'export type RulesApi = 1;',
          'src/rules/rng.ts': 'export const createRng = 1;',
          'src/content/index.ts': 'export const content = 1;',
          'src/scenes/battle.ts': `import { createController } from '../game/controller';`,
          'src/main.ts': `import { replay } from '@game/game/controller/replay';`,
        },
        withSave,
      ),
    ).toEqual([]);
  });

  it('flags another engine entry, a package or another folder of the game', () => {
    const p = run(
      {
        'src/game/controller/a.ts': [
          `import { SceneStack } from '${eng}/core';`,
          `import { z } from 'zod';`,
          `import { PALETTE } from '../palette';`,
          `import { draw } from '../../render/board';`,
        ].join('\n'),
        'src/game/palette.ts': 'export const PALETTE = 1;',
        'src/render/board.ts': 'export const draw = 1;',
      },
      withSave,
    );
    expect(p.map((s) => s.split('  ')[0])).toEqual([
      'src/game/controller/a.ts:1',
      'src/game/controller/a.ts:2',
      'src/game/controller/a.ts:3',
      'src/game/controller/a.ts:4',
    ]);
    expect(p[0]).toContain('controller/ may use only');
    expect(p[1]).toContain('imports no package');
    expect(p[2]).toContain('controller/ imports only');
    expect(p[3]).toContain('controller/ imports only');
    // Tests may use vitest and node builtins, nothing else.
    expect(run({ 'src/game/controller/a.test.ts': `import { z } from 'zod';` })).toHaveLength(1);
  });

  it('flags the DOM in controller code, not in its tests', () => {
    const p = run({
      'src/game/controller/a.ts': [
        'const w = window.innerWidth;',
        `// document in a comment is fine`,
        `const el = document.createElement('div');`,
        'requestAnimationFrame(() => {});',
      ].join('\n'),
    });
    expect(p.map((s) => s.split('  ')[0])).toEqual([
      'src/game/controller/a.ts:1',
      'src/game/controller/a.ts:3',
      'src/game/controller/a.ts:4',
    ]);
    expect(p.every((s) => s.includes('the DOM'))).toBe(true);
    expect(run({ 'src/game/controller/a.test.ts': 'document.body;' })).toEqual([]);
  });

  it('keeps the presentation, rules and content from importing the controller', () => {
    const files: Record<string, string> = {
      'src/game/controller/index.ts': 'export const createController = 1;',
    };
    for (const area of ['render', 'fx', 'ui', 'audio', 'stormwatch']) {
      files[`src/${area}/a.ts`] = `import { createController } from '../game/controller';`;
    }
    files['src/rules/a.ts'] = `import type { C } from '@game/game/controller/index';`;
    const p = run(files);
    for (const area of ['render', 'fx', 'ui', 'audio', 'stormwatch']) {
      expect(p.some((s) => s.startsWith(`src/${area}/a.ts:1`) && s.includes('only scenes'))).toBe(
        true,
      );
    }
    expect(p.some((s) => s.startsWith('src/rules/a.ts:1') && s.includes('only scenes'))).toBe(true);
  });
});

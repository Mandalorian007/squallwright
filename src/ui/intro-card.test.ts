// @vitest-environment happy-dom

import { readFileSync } from 'node:fs';
import { createSaveStore, MemoryStorage } from '@thunderclap-engine/engine/save';
import { afterEach, describe, expect, it } from 'vitest';
import type { GameState } from '../rules/types';
import {
  createIntros,
  INTRO_KINDS,
  type IntroRecord,
  introCopy,
  introStoreOptions,
  introsDue,
  showIntroCard,
} from './intro-card';

const board = (...defs: string[]): GameState =>
  ({
    battle: {
      units: defs.map((def, i) => ({
        id: `u${i}`,
        def,
        side: ['wren', 'osric', 'hesper'].includes(def) ? 'wright' : 'drowned',
        hp: 3,
      })),
    },
  }) as unknown as GameState;

const store = () =>
  createSaveStore<IntroRecord>(
    introStoreOptions({ storage: new MemoryStorage(), debounceMs: 0, autoFlush: false }),
  );

afterEach(() => {
  document.body.innerHTML = '';
});

describe('intro cards (refine2 #5, #6)', () => {
  it('has short, friendly words for every Drowned and boss, and a boss says there is no clock', () => {
    for (const k of INTRO_KINDS) {
      const c = introCopy(k)!;
      expect(c.line.length).toBeLessThanOrEqual(90);
      expect(c.line).not.toMatch(/telegraph|glass|almanac/i);
    }
    expect(introCopy('dredger')?.kicker).toBe('Boss');
    expect(introCopy('dredger')?.foot).toMatch(/No turn limit/);
    expect(introCopy('beetle')?.kicker).toBe('New Drowned');
    expect(introCopy('wren')).toBeNull();
  });

  it('keeps the e2e list of kinds in step', () => {
    const src = readFileSync(`${process.cwd()}/tests/e2e/fixtures.ts`, 'utf8');
    const list = /export const INTRO_KINDS = \[([^\]]*)\]/.exec(src)?.[1] ?? '';
    const e2e = [...list.matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
    expect(e2e.sort()).toEqual([...INTRO_KINDS].sort());
  });

  it('lists the unseen kinds on the board once each, bosses first', () => {
    const s = board('wren', 'beetle', 'beetle', 'dredger', 'spitter');
    expect(introsDue(s, new Set())).toEqual(['dredger', 'beetle', 'spitter']);
    expect(introsDue(s, new Set(['beetle']))).toEqual(['dredger', 'spitter']);
  });

  it('closes with one tap anywhere, and the tap stops there', () => {
    let done = 0;
    let board = 0;
    document.body.addEventListener('click', () => board++);
    const h = showIntroCard('shellback', { onDone: () => done++ })!;
    expect(h.el.textContent).toContain('Shellback');
    h.el.querySelector<HTMLElement>('.sw-intro__line')!.click();
    expect(done).toBe(1);
    expect(board).toBe(0);
    expect(document.querySelector('[data-testid="intro-card"]')).toBeNull();
  });

  it('shows each kind once per profile, one card at a time', () => {
    const st = store();
    const a = createIntros({ doc: document, store: st });
    a.check(board('beetle', 'spitter'));
    const card = () => document.querySelector<HTMLElement>('[data-testid="intro-card"]');
    expect(card()?.dataset.kind).toBe('beetle');
    card()!.click();
    expect(card()?.dataset.kind).toBe('spitter');
    card()!.click();
    expect(card()).toBeNull();
    a.check(board('beetle', 'spitter'));
    expect(card()).toBeNull();
    expect(st.get().seen).toEqual(['beetle', 'spitter']);
    // A new page with the same profile remembers.
    const b = createIntros({ doc: document, store: st });
    b.check(board('beetle', 'shellback'));
    expect(card()?.dataset.kind).toBe('shellback');
    b.dispose();
    expect(card()).toBeNull();
  });
});

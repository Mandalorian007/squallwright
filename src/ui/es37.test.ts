// @vitest-environment happy-dom
// es37 (panel23l-b): Spanish at Larger text on small phones. Rows that wrap, names cut only
// between words (and a check that sees a word cut in two), Spanish words where English was
// hard-coded, weather and status words that fit, a streak badge clear of the words, and a region
// map that counts its battles as the run does. Numbered as in the lane brief, not the report.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createCopy, t } from '../content/copy';
import textEs from '../content/data/text.es.json';
import text from '../content/data/text.json';
import { battleList, emptyBattles, listTotal, withWin } from '../game/battles';
import { stampStars } from '../render/floaters';
import { type BoardBadge, BoardBadges } from '../render/overlays-dom';
import { createRules } from '../rules';
import { firstRunBattle, runLabel } from '../scenes/flow';
import { buildBattleList } from './battle-list';
import { linesOf, midWordBreaks, wordsOf } from './breaks';
import { downWord } from './outcome';

const src = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const es = createCopy(textEs, 'es');
const en = createCopy(text, 'en');
const content = loadContent();
const rules = createRules(content);

afterEach(() => {
  document.body.replaceChildren();
});

describe('es37 #1: Settings choices wrap inside their row', () => {
  it('a segmented row may wrap and shrink; its buttons stay 44 px targets', () => {
    const css = src('./settings.ts');
    const seg = /\.sw-set__seg\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(seg).toMatch(/flex-wrap:\s*wrap/);
    expect(seg).toMatch(/min-width:\s*0/);
    expect(seg).toMatch(/max-width:\s*100%/);
    expect(seg).not.toMatch(/flex:\s*none/);
    const opt = /\.sw-set__opt, \.sw-set__btn\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(opt).toMatch(/min-height:\s*44px/);
    expect(opt).toMatch(/min-width:\s*44px/);
  });
});

describe('es37 #2: Battles list names break only between words', () => {
  it('a name keeps at least its longest word and breaks at word edges', () => {
    const list = battleList(content, withWin(emptyBattles(), 'millrace', 2));
    document.body.append(
      buildBattleList(document, { list, total: listTotal(list), onPick() {}, onDone() {} }),
    );
    const css = [...document.head.querySelectorAll('style')].map((s) => s.textContent).join('\n');
    const rules = [...css.matchAll(/\.sw-levels__name\s*\{([^}]*)\}/g)].map((m) => m[1]).join(';');
    expect(rules).toMatch(/min-width:\s*min-content/);
    expect(rules).toMatch(/overflow-wrap:\s*break-word/);
    expect(rules).not.toMatch(/overflow-wrap:\s*anywhere/);
    // A won battle's stars and arrow ride together, so the row may wrap them under the name.
    const row = document.querySelector('[data-testid="battle-millrace"]')!;
    const tail = row.querySelector('.sw-levels__tail');
    expect(tail).not.toBeNull();
    expect(tail?.querySelectorAll('.sw-levels__star')).toHaveLength(3);
  });

  it('the overflow report names a word cut across lines', () => {
    // A word's boxes on two lines (a break inside it) count twice; a bold run a px off, once.
    expect(linesOf([{ top: 100, width: 40 }], 19)).toBe(1);
    expect(
      linesOf(
        [
          { top: 100, width: 40 },
          { top: 101.5, width: 10 },
        ],
        19,
      ),
    ).toBe(1);
    expect(
      linesOf(
        [
          { top: 100, width: 40 },
          { top: 121, width: 10 },
        ],
        19,
      ),
    ).toBe(2);
    expect(
      linesOf(
        [
          { top: 100, width: 40 },
          { top: 121, width: 0 },
        ],
        19,
      ),
    ).toBe(1);
    // Words end at spaces, hyphens, dashes, slashes and middle dots, not inside letters.
    expect(wordsOf('Los Juncales').map((w) => w.word)).toEqual(['Los', 'Juncales']);
    expect(wordsOf('La Compuerta · jefe').map((w) => w.word)).toEqual(['La', 'Compuerta', 'jefe']);
    expect(wordsOf('Sur-Este 1/2').map((w) => w.word)).toEqual(['Sur', 'Este']);
    expect(wordsOf('¡CAÍDO!')[0]).toEqual({ word: '¡CAÍDO!', at: 0 });
    // Nothing shown, nothing to report.
    expect(midWordBreaks([document.body])).toEqual([]);
  });

  it('the dev overflow report runs the word check over the HUD, layout and panels', () => {
    expect(src('../game/dev.ts')).toMatch(
      /midWordBreaks\(\[ctx\.ui\.layers\.hud, ctx\.ui\.layers\.layout, ctx\.ui\.layers\.panels\]\)/,
    );
  });
});

describe('es37 #3: no English on the Spanish board', () => {
  it('a hero down, a freeze and a skipped attack are tagged in Spanish', () => {
    expect(es.t('juice.tag.down')).toBe('¡CAÍDO!');
    expect(es.t('juice.tag.freezes')).toBe('se congela');
    expect(es.t('juice.tag.skips')).toBe('no ataca');
    expect(en.t('juice.tag.down')).toBe('DOWN!');
    // English keeps its words.
    expect(downWord({ falls: false })).toBe('DOWN!');
    expect(downWord({ falls: true })).toBe(t('juice.falls'));
  });

  it('the star count reads in the page language', () => {
    expect(es.t('words.stars.ariaOf', { n: 3, of: 72 })).toBe('3 de 72 estrellas');
    expect(en.t('words.stars.ariaOf', { n: 2, of: 3 })).toBe('2 of 3 stars');
    const el = document.createElement('div');
    stampStars(el, 2, 3, true);
    expect(el.getAttribute('aria-label')).toBe(t('words.stars.ariaOf', { n: 2, of: 3 }));
    // The title's Battles button names its stars through the copy, not an English "of".
    expect(src('../main.ts')).not.toMatch(/`[^`]*\$\{[^}]*\}\s+of\s+\$\{/);
  });

  it('every board badge name comes from the copy, in both languages', () => {
    for (const key of [
      'freezes',
      'stoppedFrozen',
      'stoppedGone',
      'houseHit',
      'attack',
      'done',
      'spawn',
    ] as const) {
      expect(es.has(`juice.aria.${key}`), key).toBe(true);
      expect(es.t(`juice.aria.${key}`)).not.toBe(en.t(`juice.aria.${key}`));
    }
    expect(es.t('juice.aria.houseHits', { n: 2 })).toBe('Casa golpeada 2 veces');
    expect(es.t('juice.aria.attackN', { n: 3 })).toBe('Ataque: 3 de daño');
  });

  it("a chilled hero's badge is named as a freeze, whatever its words", () => {
    const host = document.createElement('div');
    document.body.append(host);
    const b = new BoardBadges(host);
    const chill: BoardBadge = {
      kind: 'threat',
      x: 1,
      y: 1,
      stopped: 'frozen',
      chill: true,
      text: 'se congela',
    };
    b.frame([chill], () => ({ px: 100, py: 100 }), true);
    const el = host.querySelector<HTMLElement>('.sw-bdg')!;
    expect(el.textContent).toContain('se congela');
    expect(el.getAttribute('aria-label')).toBe(t('juice.aria.freezes'));
    const skip: BoardBadge = { kind: 'threat', x: 2, y: 2, stopped: 'frozen', text: 'skips' };
    b.frame([skip], () => ({ px: 100, py: 100 }), true);
    expect(host.querySelector('.sw-bdg')?.getAttribute('aria-label')).toBe(
      t('juice.aria.stoppedFrozen'),
    );
  });
});

describe('es37 #4: the hero card status and the weather name fit at Larger, landscape', () => {
  it('status words are 12 px on a phone on its side', () => {
    const css = src('./styles.ts');
    const sizes = [...css.matchAll(/\$\{PL\} \.sw-wcard__state \{[^}]*font-size:\s*(\d+)px/g)].map(
      (m) => Number(m[1]),
    );
    expect(sizes.length).toBeGreaterThan(0);
    for (const px of sizes) expect(px).toBeGreaterThanOrEqual(12);
  });

  it('a long weather name shrinks, then takes the glyph’s room, never under 12 px', () => {
    const fit = src('./hud/render.ts');
    expect(fit).toMatch(/const NAME_MIN = 12;/);
    expect(fit).toMatch(/fitRail\(\): void \{\n\s+fitName\(\);/);
    expect(src('./styles.ts')).toMatch(
      /\$\{PL\} \.sw-alm\[data-tight\] \.sw-glyph \{ display: none; \}/,
    );
  });
});

describe('es37 #5: the streak badge keeps off a lone Daily button', () => {
  it('on a short screen the lone Daily button starts its words below the badge', () => {
    const css = src('../scenes/title.ts');
    expect(css).toMatch(
      /@media \(max-height: 460px\) \{\n\s+\.sw-title__actions > \.sw-btn\.sw-title__daily--streak \{ padding-top: 20px;/,
    );
  });
});

describe('es37 #6: the region map and the run count battles alike', () => {
  it('the map says the last battle is the boss, in both languages', () => {
    expect(en.t('flow.region.boss', { boss: 'The Hag' })).toBe('the last is the boss, The Hag');
    expect(es.t('flow.region.boss', { boss: 'La Bruja' })).toBe('la última es el jefe, La Bruja');
    expect(es.t('flow.region.final', { boss: 'X' })).toBe('la última es el jefe final, X');
  });

  it("the run's label names the last battle as the boss", () => {
    const s = firstRunBattle(rules, 'x');
    const region = content.regions[s.run!.region!]!;
    const last = structuredClone(s);
    last.run!.battleIndex = region.battles;
    const label = runLabel(content, last)!;
    expect(label.startsWith(t('flow.label.boss', { region: region.name, battle: '' }))).toBe(true);
    expect(runLabel(content, s)).toBe(
      t('flow.label.battle', {
        region: region.name,
        battle: t('runView.battleLabel', { n: 1, of: region.battles + 1 }),
      }),
    );
  });
});

describe('es37 #7: an icon-only Undo or Restart still names itself', () => {
  it('the controls fit gives each its accessible name as a title', () => {
    expect(src('./hud/render.ts')).toMatch(/if \(name && b\.title !== name\) b\.title = name;/);
  });
});

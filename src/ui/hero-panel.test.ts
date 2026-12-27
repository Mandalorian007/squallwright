// @vitest-environment happy-dom
// boardspace: the hero panel under the portrait board says who is picked, their health, what they
// can still do, and, once a target waits, what the action will do in the rules' own preview.
import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { HEROES } from '../content/registry';
import { copyPattern } from '../content/testing';
import { createRules } from '../rules';
import { risenOpening } from '../rules/testing';
import type { GameState, WrightId } from '../rules/types';
import { createHeroPanel, type HeroPanelView, heroPanelWords } from './hero-panel';

const content = loadContent();
const rules = createRules(content);

function opening(): GameState {
  const battle = rules.newBattle(setupForMap(content, 'the-eye', { seed: 'words3' }));
  return risenOpening(
    content,
    rules.applyAction({ version: 1, run: null, battle }, { type: 'confirmDeploy' }).state,
  );
}

function view(s: GameState, over: Partial<HeroPanelView> = {}): HeroPanelView {
  const b = s.battle!;
  const unit = b.units.find((u) => u.id === 'wren') ?? null;
  return {
    on: true,
    battle: b,
    hero: 'wren',
    unit,
    aiming: null,
    waiting: null,
    events: null,
    danger: null,
    canAct: true,
    canMove: true,
    ready: ['wren', 'osric', 'hesper'],
    ...over,
  };
}

describe('heroPanelWords', () => {
  it('is off outside play and idle with no pick', () => {
    const s = opening();
    expect(heroPanelWords(view(s, { on: false })).mode).toBe('off');
    expect(heroPanelWords(view(s, { hero: null, unit: null }))).toMatchObject({
      mode: 'idle',
      title: t('heroPanel.pick'),
    });
    // Nobody left to act: nothing to pick, so no panel (End turn speaks for itself).
    expect(heroPanelWords(view(s, { hero: null, unit: null, ready: [] })).mode).toBe('off');
  });

  it('says what a picked hero can still do, in plain words', () => {
    const s = opening();
    const ready = heroPanelWords(view(s));
    const verb = t('kit.bolt.verb');
    expect(ready).toMatchObject({ mode: 'hero', title: HEROES.wren.name, chip: '' });
    expect(ready.line).toBe(t('heroPanel.canMoveThen', { verb }));
    expect(heroPanelWords(view(s, { canMove: false })).line).toBe(
      t('heroPanel.movedThen', { verb }),
    );
    expect(heroPanelWords(view(s, { canAct: false }))).toMatchObject({
      chip: t('heroPanel.chip.done'),
    });
    expect(heroPanelWords(view(s, { aiming: 'bolt' })).line).toBe(t('heroPanel.aim'));
  });

  it("reads a waiting target's outcome from the rules' preview", () => {
    const s = opening();
    const a = rules.legalActions(s).find((x) => x.type === 'ability' && x.unit === 'wren');
    expect(a).toBeDefined();
    if (a?.type !== 'ability') return;
    const p = rules.previewAction(s, a);
    const w = heroPanelWords(view(s, { aiming: a.ability, waiting: a.ability, events: p.events }));
    expect(w.chip).toBe(t('heroPanel.chip.aiming'));
    expect(
      w.line === t('heroPanel.nothing') ||
        copyPattern('heroPanel.willDo', {}, { anchor: true }).test(w.line),
    ).toBe(true);
    const danger = heroPanelWords(
      view(s, { aiming: a.ability, waiting: a.ability, events: p.events, danger: 'Osric falls!' }),
    );
    expect(danger).toMatchObject({
      tone: 'danger',
      line: t('heroPanel.careful', { danger: 'Osric falls!' }),
    });
  });
});

describe('createHeroPanel', () => {
  it('shows hearts for health, hides when the camera kept too little room, and picks from idle', () => {
    const s = opening();
    const picked: WrightId[] = [];
    const p = createHeroPanel(document, (id) => picked.push(id), 64);
    document.body.append(p.el);
    const rect = { x: 0, y: 100, width: 390, height: 600 };
    p.place(rect, 92);
    const wren = s.battle!.units.find((u) => u.id === 'wren')!;
    p.update(view(s, { unit: { ...wren, hp: 2, maxHp: 3 } }));
    expect(p.el.hidden).toBe(false);
    expect(p.el.querySelectorAll('.sw-hero-panel__hearts > span')).toHaveLength(3);
    expect(p.el.querySelectorAll('.sw-hero-panel__lost')).toHaveLength(1);
    expect(p.el.getAttribute('aria-label')).toContain(t('heroPanel.health', { hp: 2, max: 3 }));
    // A short phone: no room under the board, no panel over it.
    p.place(rect, 30);
    expect(p.el.hidden).toBe(true);
    p.place(rect, 92);
    p.update(view(s, { hero: null, unit: null, ready: ['osric', 'hesper'] }));
    const chips = [...p.el.querySelectorAll<HTMLButtonElement>('.sw-hero-panel__pick')];
    expect(chips.map((c) => c.dataset.wright)).toEqual(['osric', 'hesper']);
    chips[1]!.click();
    expect(picked).toEqual(['hesper']);
    p.el.remove();
  });
});

import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '../content';
import { t, tx } from '../content/copy';
import { copyPattern, copyStart } from '../content/testing';
import { chooseBotAction, createController } from '../game/controller';
import { createRules } from '../rules';
import { createRng } from '../rules/rng';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import type { Action, GameEvent, GameState } from '../rules/types';
import { unitShort } from '../ui/words';
import {
  abilitiesOf,
  canStillAct,
  flowHint,
  helpLine,
  highlightOf,
  NO_SELECTION,
  nextWright,
  reachOf,
  reachWhy,
  resolveTap,
  type Selection,
  settle,
  stepBack,
  targetsOf,
  unitOn,
} from './battle-model';
import { EventQueue, groupEvents, type Player } from './event-queue';
import { eventMismatches } from './event-shadow';
import { firstRunBattle, newRunState, runLabel, runOver, sceneFor, tutorialMap } from './flow';
import { type GestureHandlers, Gestures, HOLD_MS, SLOP } from './gestures';
import { helpCache } from './guide-truth';

const content = loadContent();
const rules = createRules(content);
const sit1 = SITUATIONS.find((s) => s.id === 1)!;
const best = sit1.lines.find((l) => l.rating === 'best')!;
const sit1State = (): GameState => ({
  version: 1,
  run: null,
  battle: rules.newBattle(setupOf(sit1, best)),
});
const key = (a: Action) => JSON.stringify(a);
const why = (k: string, vars?: Record<string, string | number>) => tx(`model.why.${k}`, vars);
const TAP = t('model.tap');

describe('battle-model: taps', () => {
  const s = sit1State();
  const legal = rules.legalActions(s);
  const wren = (): Selection => ({ unit: 'wren', ability: null, armed: null });

  it('a tap on a wright selects it; on a Drowned inspects it; on the sea cancels', () => {
    expect(
      resolveTap(s, legal, NO_SELECTION, { kind: 'unit', unit: 'wren', x: 2, y: 0 }, 'touch'),
    ).toMatchObject({
      kind: 'select',
      sel: { unit: 'wren' },
    });
    expect(
      resolveTap(s, legal, NO_SELECTION, { kind: 'unit', unit: 'B', x: 2, y: 3 }, 'touch').kind,
    ).toBe('inspect');
    expect(resolveTap(s, legal, wren(), null, 'touch')).toMatchObject({
      kind: 'select',
      sel: NO_SELECTION,
    });
  });

  it('a move commits on one tap, touch and mouse alike (taps2)', () => {
    const tile = { kind: 'tile' as const, x: 4, y: 1 };
    const osric: Selection = { unit: 'osric', ability: null, armed: null };
    for (const device of ['touch', 'mouse'] as const) {
      const r = resolveTap(s, legal, osric, tile, device);
      expect(r.kind).toBe('dispatch');
      if (r.kind !== 'dispatch') return;
      expect(key(r.action)).toBe(key({ type: 'move', unit: 'osric', x: 4, y: 1 }));
    }
  });

  it('a second ability tap elsewhere re-arms instead of acting', () => {
    const wrenAim: Selection = { unit: 'wren', ability: 'bolt', armed: null };
    const at = { kind: 'unit' as const, unit: 'B', x: 2, y: 3 };
    const first = resolveTap(s, legal, wrenAim, at, 'touch');
    if (first.kind !== 'arm') throw new Error('expected arm');
    expect(resolveTap(s, legal, first.sel, at, 'touch').kind).toBe('dispatch');
    const other = legal.find(
      (a) => a.type === 'ability' && a.unit === 'wren' && key(a) !== key(first.action),
    );
    expect(other).toBeDefined();
    if (other?.type !== 'ability') return;
    const r = resolveTap(s, legal, first.sel, { kind: 'tile', x: other.x, y: other.y }, 'touch');
    expect(r.kind).toBe('arm');
  });

  it('with an ability chosen, targets arm and act; a non-target keeps the aim and says so', () => {
    const sel: Selection = { unit: 'wren', ability: 'bolt', armed: null };
    const r = resolveTap(s, legal, sel, { kind: 'unit', unit: 'B', x: 2, y: 3 }, 'touch');
    expect(r.kind).toBe('arm');
    if (r.kind === 'arm') expect(key(r.action)).toContain('"ability":"bolt"');
    const off = resolveTap(s, legal, sel, { kind: 'tile', x: 5, y: 5 }, 'touch');
    expect(off).toEqual({ kind: 'miss', ability: 'bolt', why: 'unlit' });
    // The aiming wright itself is the one board tap that steps back.
    const self = resolveTap(s, legal, sel, { kind: 'unit', unit: 'wren', x: 0, y: 0 }, 'touch');
    expect(self).toMatchObject({ kind: 'select', sel: { unit: 'wren', ability: null } });
  });

  it('aiming, a tap on another wright switches to her, the aim dropped (input12)', () => {
    const sel: Selection = { unit: 'wren', ability: 'bolt', armed: null };
    const osric = s.battle!.units.find((u) => u.id === 'osric')!;
    const at = { kind: 'unit' as const, unit: 'osric', x: osric.x, y: osric.y };
    expect(resolveTap(s, legal, sel, at, 'touch')).toEqual({
      kind: 'select',
      sel: { unit: 'osric', ability: null, armed: null },
      cue: 'select',
    });
    // With a target waiting, too: the waiting target goes with the aim.
    const first = resolveTap(s, legal, sel, { kind: 'unit', unit: 'B', x: 2, y: 3 }, 'touch');
    if (first.kind !== 'arm') throw new Error('expected arm');
    expect(resolveTap(s, legal, first.sel, at, 'touch')).toMatchObject({
      kind: 'select',
      sel: { unit: 'osric', ability: null, armed: null },
    });
  });

  it('aiming, an unlit tile or the sea keeps the aim and a waiting target (input12)', () => {
    const sel: Selection = { unit: 'wren', ability: 'bolt', armed: null };
    const first = resolveTap(s, legal, sel, { kind: 'unit', unit: 'B', x: 2, y: 3 }, 'touch');
    if (first.kind !== 'arm') throw new Error('expected arm');
    const lit = new Set(targetsOf(legal, 'wren', 'bolt').map((t) => `${t.x},${t.y}`));
    let unlit: { x: number; y: number } | null = null;
    for (let y = 0; y < 8 && !unlit; y++)
      for (let x = 0; x < 8 && !unlit; x++)
        if (!lit.has(`${x},${y}`) && !unitOn(s, x, y)) unlit = { x, y };
    const tile = { kind: 'tile' as const, ...unlit! };
    for (const at of [first.sel, sel]) {
      expect(resolveTap(s, legal, at, tile, 'touch')).toEqual({
        kind: 'miss',
        ability: 'bolt',
        why: 'unlit',
      });
      expect(resolveTap(s, legal, at, null, 'touch')).toEqual({
        kind: 'miss',
        ability: 'bolt',
        why: 'unlit',
      });
    }
    // Only the aiming wright herself (or Cancel, or the chip) lets go of it.
    const wren = s.battle!.units.find((u) => u.id === 'wren')!;
    const self = { kind: 'unit' as const, unit: 'wren', x: wren.x, y: wren.y };
    expect(resolveTap(s, legal, first.sel, self, 'touch')).toMatchObject({
      kind: 'select',
      sel: { unit: 'wren', ability: null, armed: null },
      cue: 'cancel',
    });
  });

  it('reachWhy says why a target is out of reach (hud5)', () => {
    const wren = s.battle!.units.find((u) => u.id === 'wren')!;
    const r = { min: 1, max: 4 };
    const at = (dx: number, dy: number) => [{ x: wren.x + dx, y: wren.y + dy }];
    expect(reachWhy(s, 'wren', 'bolt', at(1, 1), r)).toBe(why('notInLine'));
    expect(reachWhy(s, 'wren', 'bolt', at(6, 0), r)).toBe(why('outOfRange', { max: 4 }));
    expect(reachWhy(s, 'wren', 'draft', at(1, 0), { min: 2, max: 3 })).toBe(
      why('tooClose', { range: t('model.range', { min: 2, max: 3 }) }),
    );
    expect(reachWhy(s, 'wren', 'bolt', at(2, 0), r)).toBe('blocked'); // literal: reachWhy's internal fallback, not player copy
    expect(reachWhy(s, 'wren', 'rime', at(1, 0), { min: 1, max: 1 })).toBe(why('nothingToFreeze'));
    expect(reachWhy(s, 'wren', 'gust', at(1, 0), { min: 1, max: 1 })).toBe(why('nothingToHurl'));
  });

  it('reachWhy names what blocks a first-in-line ability (polish11, critic10)', () => {
    const g = structuredClone(sit1State());
    const b = g.battle!;
    const w = b.units.find((u) => u.id === 'wren')!;
    const foe = b.units.find((u) => u.side === 'drowned' && u.size === 1)!;
    // Clear a column for the test: the wright at its foot, water next, the Drowned past it.
    const x = b.width - 1;
    const y0 = b.height - 1;
    for (const u of b.units) if (u.x === x) u.x = 0;
    w.x = x;
    w.y = y0;
    foe.x = x;
    foe.y = y0 - 2;
    for (let y = 0; y < b.height; y++) b.tiles[y * b.width + x]!.kind = 'ground';
    b.tiles[(y0 - 1) * b.width + x]!.kind = 'water';
    const r = { min: 1, max: 4 };
    const at = [{ x, y: y0 - 2 }];
    // Water doesn't stop Rime ...
    expect(reachWhy(g, 'wren', 'rime', at, r)).not.toMatch(copyPattern('model.why.inTheWayGust'));
    expect(reachWhy(g, 'wren', 'rime', at, r)).not.toMatch(copyPattern('model.why.inTheWayPull'));
    b.tiles[(y0 - 1) * b.width + x]!.kind = 'ground';
    const osric = b.units.find((u) => u.id === 'osric')!;
    osric.x = x;
    osric.y = y0 - 1;
    // ... but a hero does (kit17, rime17: Rime, the hurl and the pull take the first unit).
    const osricName = unitShort('osric');
    expect(reachWhy(g, 'wren', 'rime', at, r)).toBe(why('firstInLine', { who: osricName }));
    expect(reachWhy(g, 'wren', 'draft', at, { min: 2, max: 4 })).toBe(
      why('inTheWayPull', { who: osricName }),
    );
    expect(reachWhy(g, 'wren', 'gust', at, { min: 1, max: 3 })).toBe(
      why('inTheWayGust', { who: osricName }),
    );
    // A nearer Drowned is frozen first.
    const other = b.units.find((u) => u.side === 'drowned' && u.size === 1 && u !== foe)!;
    osric.x = -9;
    other.x = x;
    other.y = y0 - 1;
    expect(reachWhy(g, 'wren', 'rime', at, r)).toMatch(
      copyPattern('model.why.firstInLine', {}, { anchor: true }),
    );
  });

  it('reachWhy says why Rime refuses the unit first in line (truth18: boss, frozen, under water)', () => {
    const g = structuredClone(sit1State());
    const b = g.battle!;
    const w = b.units.find((u) => u.id === 'wren')!;
    const foe = b.units.find((u) => u.side === 'drowned' && u.size === 1)!;
    const x = b.width - 1;
    const y0 = b.height - 1;
    for (const u of b.units) if (u.x === x) u.x = 0;
    w.x = x;
    w.y = y0;
    foe.x = x;
    foe.y = y0 - 2;
    const r = { min: 1, max: 4 };
    const at = [{ x, y: y0 - 2 }];
    const short = unitShort(foe.def);
    const name = short.startsWith('the ') ? short : t('model.the', { name: short });
    expect(reachWhy(g, 'wren', 'rime', at, r)).toBe(why('nothingToFreeze'));
    foe.frozen = true;
    expect(reachWhy(g, 'wren', 'rime', at, r)).toBe(why('frozen', { who: name }));
    foe.frozen = false;
    foe.submerged = true;
    expect(reachWhy(g, 'wren', 'rime', at, r)).toBe(why('underWater', { who: name }));
    delete foe.submerged;
    b.kind = 'boss';
    b.enemyPool = [];
    expect(reachWhy(g, 'wren', 'rime', at, r)).toBe(why('boss'));
  });

  it('every action a tap yields is in legal()', () => {
    const b = s.battle!;
    const legalKeys = new Set(legal.map(key));
    for (const unit of ['wren', 'osric', 'hesper']) {
      for (const ability of [null, ...abilitiesOf(legal, unit)]) {
        for (let y = 0; y < b.height; y++)
          for (let x = 0; x < b.width; x++)
            for (const device of ['touch', 'mouse'] as const) {
              const sel = { unit, ability, armed: null } as Selection;
              const r = resolveTap(s, legal, sel, { kind: 'tile', x, y }, device);
              if (r.kind === 'arm' || r.kind === 'dispatch')
                expect(legalKeys.has(key(r.action))).toBe(true);
            }
      }
    }
  });

  it('after the bolt and the move, a tap on Hesper selects her', () => {
    let st = s;
    for (const a of best.actions.slice(0, 2)) st = rules.applyAction(st, a).state;
    const L = rules.legalActions(st);
    const moved = best.actions[1] as { unit: string };
    const sel = settle(L, { unit: moved.unit, ability: null, armed: null });
    const hesper = st.battle!.units.find((u) => u.id === 'hesper')!;
    const r = resolveTap(
      st,
      L,
      sel,
      { kind: 'unit', unit: 'hesper', x: hesper.x, y: hesper.y },
      'touch',
    );
    expect(r).toMatchObject({ kind: 'select', sel: { unit: 'hesper' } });
  });

  it('settle picks the only ability once a wright cannot move', () => {
    const after = rules.applyAction(s, { type: 'move', unit: 'osric', x: 4, y: 1 }).state;
    const L = rules.legalActions(after);
    expect(reachOf(L, 'osric')).toEqual([]);
    const w = rules.applyAction(after, { type: 'move', unit: 'wren', x: 1, y: 0 }).state;
    const L2 = rules.legalActions(w);
    expect(settle(L2, wren())).toMatchObject({ unit: 'wren', ability: 'bolt' });
    expect(
      highlightOf(L2, { unit: 'wren', ability: 'bolt', armed: null })?.targets.length,
    ).toBeGreaterThan(0);
  });
});

describe('battle-model: the command flow (input2)', () => {
  const s = sit1State();
  const legal = rules.legalActions(s);
  const name = (a: string) => a[0]!.toUpperCase() + a.slice(1);

  it('an ability the game picked lets go when the wright can move again (undo)', () => {
    const auto: Selection = { unit: 'wren', ability: 'bolt', armed: null, auto: true };
    expect(settle(legal, auto)).toEqual({ unit: 'wren', ability: null, armed: null });
    // One the player chose stays.
    const mine: Selection = { unit: 'wren', ability: 'bolt', armed: null };
    expect(settle(legal, mine)).toBe(mine);
  });

  it("a miss while the Hint's move is set up keeps the move and says so (input12)", () => {
    const osric: Selection = { unit: 'osric', ability: null, armed: null };
    const armed = legal.find((a) => a.type === 'move' && a.unit === 'osric')!;
    const miss = resolveTap(s, legal, { ...osric, armed }, { kind: 'tile', x: 7, y: 7 }, 'touch');
    expect(miss).toEqual({ kind: 'miss', ability: null });
    expect(resolveTap(s, legal, { ...osric, armed }, null, 'touch')).toEqual({
      kind: 'miss',
      ability: null,
    });
    // Unarmed, the same miss keeps the wright and says why (input3): it still has things to do.
    expect(resolveTap(s, legal, osric, { kind: 'tile', x: 7, y: 7 }, 'touch')).toEqual({
      kind: 'miss',
      ability: null,
    });
    // A wright with nothing left lets go, as before.
    const spent = legal.filter((a) => !('unit' in a) || a.unit !== 'osric');
    expect(resolveTap(s, spent, osric, { kind: 'tile', x: 7, y: 7 }, 'touch')).toMatchObject({
      kind: 'select',
      sel: NO_SELECTION,
    });
  });

  it('a miss while a target waits keeps the target and the aim (input12)', () => {
    const sel: Selection = { unit: 'wren', ability: 'bolt', armed: null };
    const first = resolveTap(s, legal, sel, { kind: 'unit', unit: 'B', x: 2, y: 3 }, 'touch');
    if (first.kind !== 'arm') throw new Error('expected arm');
    const miss = resolveTap(s, legal, first.sel, { kind: 'tile', x: 7, y: 7 }, 'touch');
    expect(miss).toEqual({ kind: 'miss', ability: 'bolt', why: 'unlit' });
  });

  it('stepBack goes one level at a time: the waiting tap, the ability, the wright', () => {
    const armed: Selection = {
      unit: 'wren',
      ability: 'bolt',
      armed: legal.find((a) => a.type === 'ability' && a.unit === 'wren')!,
    };
    const aiming = stepBack(legal, armed);
    expect(aiming).toMatchObject({ unit: 'wren', ability: 'bolt', armed: null });
    const bare = stepBack(legal, aiming);
    expect(bare).toMatchObject({ unit: 'wren', ability: null });
    expect(stepBack(legal, bare)).toBe(NO_SELECTION);
  });

  it('stepBack lets a moved wright go when its only ability would be picked again', () => {
    const moved = rules.applyAction(s, reachMove('wren')).state;
    const L = rules.legalActions(moved);
    const sel = settle(L, { unit: 'wren', ability: null, armed: null });
    expect(sel.ability).toBe('bolt');
    expect(stepBack(L, sel)).toBe(NO_SELECTION);
  });

  it('the command line says a wright can act without moving', () => {
    const wren: Selection = { unit: 'wren', ability: null, armed: null };
    // flow15: the portrait flow is tap hero, tap target, Confirm: no line names an ability
    // button ("Bolt to act here" pointed at nothing on a phone).
    expect(flowHint(s, legal, wren, 'touch', name)).toBe(
      t('model.moveTo', { tap: TAP, who: name('wren') }),
    );
    const osric: Selection = { unit: 'osric', ability: null, armed: null };
    expect(flowHint(s, legal, osric, 'mouse', name)).toBe(
      t('model.moveTo', { tap: t('model.click'), who: name('osric') }),
    );
    expect(flowHint(s, legal, { ...wren, ability: 'bolt' }, 'touch', name)).toBe(
      t('model.aim', {
        who: name('wren'),
        name: content.abilities.bolt!.name,
        reach: t('model.reach.line'),
        tap: TAP,
        target: t('model.aimTile'),
      }),
    );
    const armed = legal.find((a) => a.type === 'move' && a.unit === 'wren')!;
    expect(flowHint(s, legal, { ...wren, armed }, 'touch', name)).toBe(
      t('model.glowing', { tap: TAP }),
    );
    expect(flowHint(s, legal, NO_SELECTION, 'touch', name)).toBe(t('model.pickHero', { tap: TAP }));
  });

  it('an empty shore with only a Fog-hidden mark says so, not who can still act', () => {
    const fog = structuredClone(s);
    const b = fog.battle!;
    b.units = b.units.filter((u) => u.side === 'wright');
    b.spawns = [{ x: 7, y: 7, def: b.spawns[0]?.def ?? 'beetle', hidden: true }];
    const L = rules.legalActions(fog);
    expect(flowHint(fog, L, NO_SELECTION, 'touch', name)).toBe(t('model.hidden'));
    // A shown mark is somewhere to stand: the usual line comes back.
    b.spawns[0]!.hidden = false;
    expect(flowHint(fog, L, NO_SELECTION, 'touch', name)).toBe(t('model.pickHero', { tap: TAP }));
  });

  it('with nothing left to do, the command line points at End turn', () => {
    expect(canStillAct(legal).sort()).toEqual(['hesper', 'osric', 'wren']);
    const none = legal.filter((a) => a.type !== 'move' && a.type !== 'ability');
    expect(canStillAct(none)).toEqual([]);
    expect(flowHint(s, none, NO_SELECTION, 'touch', name)).toBe(t('model.noneCanAct'));
  });

  it('once a wright is spent, the command line names who is left', () => {
    const left = legal.filter((a) => !('unit' in a) || a.unit !== 'wren');
    const both = t('model.or', { list: name('osric'), last: name('hesper') });
    expect(flowHint(s, left, NO_SELECTION, 'touch', name)).toBe(
      t('model.bothCan', { tap: TAP, names: both }),
    );
    const wren: Selection = { unit: 'wren', ability: null, armed: null };
    expect(flowHint(s, left, wren, 'touch', name)).toBe(t('model.next', { tap: TAP, names: both }));
    expect(nextWright(left, wren)).toBe('osric');
    expect(nextWright(left, NO_SELECTION)).toBe('osric');
    expect(nextWright(left, { unit: 'osric', ability: null, armed: null })).toBeNull();
    const last = left.filter((a) => !('unit' in a) || a.unit !== 'osric');
    expect(flowHint(s, last, NO_SELECTION, 'mouse', name, (u) => `the ${u}`)).toBe(
      t('model.stillFree', { tap: t('model.click'), names: 'the hesper' }),
    );
  });

  it('fix25b: a free hero with nothing to do is not called spent (panel23c bug 8)', () => {
    // All three free; Hesper has nothing that helps. The line names who can help without
    // "both can still act", which read as if Hesper were done.
    const two = t('model.or', { list: name('wren'), last: name('osric') });
    const notHesper = { helps: (u: string) => u !== 'hesper' };
    const line = (truth: { helps: (u: string) => boolean }, L = legal) =>
      flowHint(s, L, NO_SELECTION, 'touch', name, undefined, undefined, truth);
    expect(line(notHesper)).toBe(t('model.theyHelp', { tap: TAP, names: two }));
    expect(line({ helps: (u) => u === 'wren' })).toBe(
      t('model.onlyHelps', { tap: TAP, names: name('wren') }),
    );
    // Every free hero helps: the old lines, unchanged.
    expect(line({ helps: () => true })).toBe(t('model.pickHero', { tap: TAP }));
    const left = legal.filter((a) => !('unit' in a) || a.unit !== 'hesper');
    expect(line({ helps: () => true }, left)).toBe(t('model.bothCan', { tap: TAP, names: two }));
    // Hesper spent and Osric idle: Wren is the only one left who helps; Osric is still free.
    expect(line({ helps: (u) => u === 'wren' }, left)).toBe(
      t('model.onlyHelps', { tap: TAP, names: name('wren') }),
    );
    // Against the real truth on this battle: every named hero can help; every free one is named
    // or truly has nothing to do.
    const helps = helpCache(rules);
    const real = line({ helps: (u) => helps(s, u as never) }) ?? '';
    const free = canStillAct(legal, s);
    const useful = free.filter((u) => helps(s, u));
    for (const u of free)
      expect(real.includes(name(u))).toBe(useful.length < free.length && useful.includes(u));
  });

  it('the help line always carries an instruction, cue or no cue', () => {
    const wren: Selection = { unit: 'wren', ability: null, armed: null };
    const base = {
      rewind: false,
      note: null,
      hint: 'Tap a lit tile to move.',
      cue: null,
      fresh: false,
      sel: wren,
      live: true,
      deploy: null,
      device: 'touch' as const,
    };
    const note = { id: 'intents', text: 'Orange shows the strikes.', dismiss: 'onTap' as const };
    const task = {
      id: 'move',
      text: 'Tap a lit tile to move there.',
      dismiss: 'onAction' as const,
    };
    expect(helpLine(base)).toEqual({ text: base.hint, more: false });
    // A note has the line when it arrives, and while no wright is in hand.
    expect(helpLine({ ...base, cue: note, fresh: true })).toEqual({ text: note.text, more: true });
    expect(helpLine({ ...base, cue: note, sel: NO_SELECTION })).toEqual({
      text: note.text,
      more: true,
    });
    // hud5: a wright picked keeps the note (an action would send it away unread) ...
    expect(helpLine({ ...base, cue: note })).toEqual({ text: note.text, more: true });
    // ... and only a tap waiting for Confirm takes the line back.
    const waits = { ...wren, armed: reachMove('wren') };
    expect(helpLine({ ...base, cue: note, sel: waits })).toEqual({ text: base.hint, more: false });
    // Nothing else to say (the Drowned's go): the note stays.
    expect(helpLine({ ...base, cue: note, hint: null }).text).toBe(note.text);
    // An instruction keeps the line, except while a tap waits for Confirm.
    expect(helpLine({ ...base, cue: task }).text).toBe(task.text);
    const armed = { ...wren, armed: reachMove('wren') };
    expect(helpLine({ ...base, cue: task, sel: armed }).text).toBe(base.hint);
    expect(helpLine({ ...base, cue: task, sel: armed, device: 'mouse' }).text).toBe(task.text);
    // integrate12: with a Drowned marked for the picked hero, the move cue yields to the line
    // that names both the move and the marked target.
    const both = 'Wren: tap a lit tile to move, or the marked Drowned to Bolt it.';
    expect(helpLine({ ...base, hint: both, cue: task, marked: true }).text).toBe(both);
    expect(helpLine({ ...base, hint: both, cue: note, marked: true }).text).toBe(note.text);
    // rime17: Bolt picked (before a target is tapped), the move cue yields to the aim line.
    const aim = 'Wren’s Bolt: tap a lit target in a straight line.';
    const bolt: Selection = { unit: 'wren', ability: 'bolt', armed: null };
    expect(helpLine({ ...base, hint: aim, cue: task, sel: bolt }).text).toBe(aim);
    expect(helpLine({ ...base, hint: aim, cue: task, sel: bolt }).text).not.toMatch(/to move/);
    // tidy18: a practice line, its hero picked. Nothing in reach yet: the command line (where to
    // move). In reach: its aim step holds the line even with the ability picked; a tap waiting
    // for Confirm still takes it.
    const practice = {
      id: 'throwPractice',
      text: 'Calm turn: practice. Tap Osric, then throw the beetle.',
      dismiss: 'onAction' as const,
    };
    const osric: Selection = { unit: 'osric', ability: null, armed: null };
    const move = 'Tap a lit tile to move Osric.';
    expect(
      helpLine({ ...base, hint: move, sel: osric, cue: { ...practice, step: 'yield' } }).text,
    ).toBe(move);
    const aimStep = {
      ...practice,
      text: "Osric's Gust: tap the beetle, then Confirm.",
      step: 'aim' as const,
    };
    const gust: Selection = { unit: 'osric', ability: 'gust', armed: null };
    expect(helpLine({ ...base, hint: aim, sel: gust, cue: aimStep }).text).toBe(aimStep.text);
    expect(helpLine({ ...base, hint: aim, sel: gust, cue: practice }).text).toBe(aim);
    const gustArmed = { ...gust, armed: reachMove('wren') };
    expect(helpLine({ ...base, sel: gustArmed, cue: aimStep }).text).toBe(base.hint);
    // "End the turn" yields while a wright with something left is in hand.
    const end = { id: 'endTurn', text: 'End the turn.', dismiss: 'onAction' as const };
    expect(helpLine({ ...base, cue: end }).text).toBe(base.hint);
    expect(helpLine({ ...base, cue: end, live: false }).text).toBe(end.text);
    // A miss and a waiting rewind come first.
    expect(helpLine({ ...base, cue: note, fresh: true, note: 'No.' }).text).toBe('No.');
    expect(helpLine({ ...base, rewind: true }).text).toMatch(copyStart('model.rewind'));
    expect(helpLine({ ...base, cue: note, hint: null, deploy: 'Swap.' }).text).toBe('Swap.');
  });

  function reachMove(unit: string): Action {
    return legal.find((a) => a.type === 'move' && a.unit === unit)!;
  }
});

describe('event queue', () => {
  const ev = (e: Partial<GameEvent> & { type: GameEvent['type'] }) => e as GameEvent;

  it('plays in fx beats: one per chain depth, with results where the arc reached them', () => {
    const at = (x: number, y: number) => ({ x, y });
    const g = groupEvents([
      ev({ type: 'strike', at: at(1, 1) } as never),
      ev({ type: 'chain', depth: 1, from: at(1, 1), to: at(2, 1) } as never),
      ev({ type: 'chain', depth: 1, from: at(1, 1), to: at(1, 2) } as never),
      ev({ type: 'chain', depth: 2, from: at(2, 1), to: at(3, 1) } as never),
      ev({ type: 'damage', source: 'bolt', at: at(1, 1) } as never),
      ev({ type: 'damage', source: 'bolt', at: at(3, 1) } as never),
    ]);
    expect(g.map((x) => x.map((e) => e.type))).toEqual([
      ['strike', 'damage'],
      ['chain', 'chain'],
      ['chain', 'damage'],
    ]);
  });

  function rig(durations: number[]) {
    const plays: number[] = [];
    const syncs: number[] = [];
    let i = 0;
    const mk = (n: number): Player => ({
      play: () => {
        plays.push(n);
        return n === 0 ? (durations[i++] ?? 0) : 0;
      },
      sync: () => syncs.push(n),
    });
    const settled = vi.fn();
    const busy = vi.fn();
    const q = new EventQueue({ players: [mk(0), mk(1)], onSettled: settled, onBusy: busy });
    return { q, plays, syncs, settled, busy };
  }

  it('waits for the longest layer, then syncs every layer once', () => {
    const { q, syncs, settled, busy } = rig([0.5, 0.25]);
    const s = sit1State();
    q.push([ev({ type: 'step' }), ev({ type: 'cast' })], s);
    expect(q.busy).toBe(true);
    expect(busy).toHaveBeenCalledWith(true);
    q.update(0.4);
    expect(q.pending).toBe(1);
    q.update(0.2);
    expect(q.pending).toBe(0);
    expect(q.busy).toBe(true);
    q.update(0.2);
    expect(q.busy).toBe(false);
    expect(syncs).toEqual([0, 1]);
    expect(settled).toHaveBeenCalledWith(s, false);
  });

  it('zero-length groups run in the same tick; an empty push settles at once', () => {
    const { q, settled } = rig([0, 0, 0]);
    q.push([ev({ type: 'step' }), ev({ type: 'step' }), ev({ type: 'step' })], sit1State());
    expect(q.busy).toBe(false);
    expect(settled).toHaveBeenCalledTimes(1);
    q.push([], sit1State());
    expect(settled).toHaveBeenCalledTimes(2);
  });

  it('skip drops the rest and settles', () => {
    const { q, plays, settled } = rig([1, 1, 1]);
    q.push([ev({ type: 'step' }), ev({ type: 'cast' }), ev({ type: 'step' })], sit1State());
    q.skip();
    expect(q.busy).toBe(false);
    expect(plays.length).toBe(2);
    expect(settled.mock.calls[0]?.[1]).toBe(true);
  });

  it('skip still delivers the battle end it dropped, in one beat, before the settle', () => {
    const seen: string[][] = [];
    const order: string[] = [];
    const p: Player = {
      play: (g) => {
        seen.push(g.map((e) => e.type));
        order.push('play');
        return 1;
      },
      sync: () => order.push('sync'),
    };
    const q = new EventQueue({ players: [p], onSettled: () => order.push('settled') });
    q.push(
      [
        ev({ type: 'step' }),
        ev({ type: 'houseHit' }),
        ev({ type: 'step' }),
        ev({ type: 'battleWon', reason: 'survived' } as never),
        ev({ type: 'glassRestored' }),
        ev({ type: 'coreGained' }),
      ],
      sit1State(),
    );
    const before = seen.length;
    q.skip();
    expect(q.busy).toBe(false);
    // The groups not yet played are dropped; only the end comes through, once and together.
    expect(seen.slice(before)).toEqual([['battleWon', 'glassRestored', 'coreGained']]);
    expect(seen.flat().filter((t) => t === 'battleWon')).toHaveLength(1);
    expect(order.slice(-2)).toEqual(['sync', 'settled']);
  });

  it('a skip after the end has played does not play it again', () => {
    const won: number[] = [];
    const p: Player = {
      play: (g) => {
        for (const e of g) if (e.type === 'battleWon') won.push(1);
        return g.some((e) => e.type === 'battleWon') ? 2 : 0;
      },
      sync: () => {},
    };
    const q = new EventQueue({ players: [p] });
    q.push([ev({ type: 'battleWon', reason: 'survived' } as never)], sit1State());
    expect(q.busy).toBe(true);
    q.skip();
    expect(won).toHaveLength(1);
  });

  it('skipping a real Drowned turn that loses the battle still delivers battleLost', () => {
    // Situation 1 with every house but one already hit: ending the turn lets the Drowned finish it.
    let s = sit1State();
    const b = s.battle!;
    b.glass = 1;
    const r = rules.applyAction(s, { type: 'endTurn' });
    s = r.state;
    if (s.battle?.phase !== 'lost') return expect.fail('expected the end turn to lose');
    const heard: string[] = [];
    let groups = 0;
    const p: Player = {
      play: (g) => {
        groups++;
        for (const e of g) heard.push(e.type);
        return 1;
      },
      sync: () => {},
    };
    const q = new EventQueue({ players: [p] });
    q.push(r.events, s);
    q.skip();
    expect(groupEvents(r.events).length).toBeGreaterThan(groups);
    expect(heard).toContain('battleLost');
  });
});

describe('gestures', () => {
  function rig() {
    const calls: string[] = [];
    const h: GestureHandlers = {
      tap: (x, y, k) => calls.push(`tap ${x},${y} ${k}`),
      hover: (p) => calls.push(p ? 'hover' : 'hover-off'),
      holdStart: () => calls.push('hold'),
      holdEnd: () => calls.push('hold-end'),
      pan: () => calls.push('pan'),
      zoom: () => calls.push('zoom'),
    };
    return { g: new Gestures(h), calls };
  }

  it('a short still press is a tap', () => {
    const { g, calls } = rig();
    g.pointerDown(1, 100, 100, 'touch', 0);
    g.pointerMove(1, 100 + SLOP - 2, 100, 'touch', 50);
    g.pointerUp(1, 100 + SLOP - 2, 100, 100);
    expect(calls).toEqual([`tap ${100 + SLOP - 2},100 touch`]);
  });

  it('moving past the slop is a drag, never a tap', () => {
    const { g, calls } = rig();
    g.pointerDown(1, 100, 100, 'touch', 0);
    g.pointerMove(1, 100 + SLOP + 1, 100, 'touch', 30);
    g.pointerMove(1, 100, 100, 'touch', 60);
    g.pointerUp(1, 100, 100, 90);
    expect(calls).toEqual(['pan', 'pan']);
  });

  it('a still press past HOLD_MS is a hold, ended on release, never a tap', () => {
    const { g, calls } = rig();
    g.pointerDown(1, 100, 100, 'touch', 0);
    g.tick(HOLD_MS - 1);
    expect(calls).toEqual([]);
    g.tick(HOLD_MS);
    g.pointerUp(1, 100, 100, HOLD_MS + 200);
    expect(calls).toEqual(['hold', 'hold-end']);
  });

  it('two fingers pinch and pan; no tap until every finger is up', () => {
    const { g, calls } = rig();
    g.pointerDown(1, 100, 100, 'touch', 0);
    g.pointerDown(2, 200, 100, 'touch', 10);
    g.pointerMove(2, 220, 100, 'touch', 20);
    g.pointerUp(2, 220, 100, 30);
    g.pointerUp(1, 100, 100, 40);
    expect(calls).toEqual(['zoom', 'pan']);
  });

  it('mouse moves with no button hover', () => {
    const { g, calls } = rig();
    g.pointerMove(1, 10, 10, 'mouse', 0);
    g.leave();
    expect(calls).toEqual(['hover', 'hover-off']);
  });
});

describe('rules, bot and the event shadow', () => {
  it("situation 1's best line gives the fixture's result", () => {
    let s = sit1State();
    for (const a of best.actions) {
      const r = rules.applyAction(s, a);
      expect(eventMismatches(s, r.events, r.state)).toEqual([]);
      s = r.state;
    }
    const b = s.battle!;
    expect(b.stats.kills).toBe(best.expect.kills);
    expect(7 - b.glass).toBe(best.expect.glassLost);
    expect(b.stats.wrightDamage).toBe(best.expect.wrightDamage);
  });

  it('a boss phase resets HP after the damage that emptied it', () => {
    const s = sit1State();
    const after = structuredClone(s);
    after.battle!.units.find((u) => u.id === 'B')!.hp = 6;
    const ev = [
      {
        type: 'damage',
        unit: 'B',
        at: { x: 2, y: 3 },
        source: 'bolt',
        base: 2,
        amount: 2,
        hpBefore: 2,
        hpAfter: 0,
        mods: [],
      },
      { type: 'bossPhase', unit: 'B', phase: 2, def: 'beetle', hp: 6 },
    ] as GameEvent[];
    expect(eventMismatches(s, ev, after)).toEqual([]);
    expect(eventMismatches(s, ev.slice(0, 1), after)).toEqual(['B hp 0 by events, 6 in state']);
  });

  it('the shadow catches events that lie', () => {
    const s = sit1State();
    const r = rules.applyAction(s, { type: 'move', unit: 'osric', x: 4, y: 1 });
    expect(eventMismatches(s, [], r.state)).toEqual([expect.stringContaining('osric at (3,2)')]);
  });

  it("bot battles through a run's Reedwater finish, with events that tell the truth", () => {
    for (const seed of ['seed-13', 'seed-5', 'a']) {
      const c = createController(rules, { initial: firstRunBattle(rules, seed) });
      let battles = 0;
      let n = 0;
      // Play the region's battles; between them take the first offer (continue, skip, a region).
      while (c.state.run && c.state.run.regionsDone.length === 0 && !runOver(c.state)) {
        if (++n > 1500) throw new Error('bot run did not end');
        if (sceneFor(c.state) === 'run') {
          c.dispatch(c.legal()[0]!);
          continue;
        }
        const run = c.state.run;
        const b = c.state.battle!;
        if (b.phase !== 'deploy' && b.phase !== 'player') throw new Error(`stuck in ${b.phase}`);
        if (b.turn === 1 && b.phase === 'deploy') battles++;
        const before = c.state;
        const a = chooseBotAction(rules, c.state, createRng(`bot:${run.seed}/${n}`));
        if (!a) throw new Error('the bot found nothing to do');
        expect(c.legal().map(key)).toContain(key(a));
        const events = c.dispatch(a);
        expect(eventMismatches(before, events, c.state)).toEqual([]);
      }
      expect(battles).toBeGreaterThan(0);
    }
  });
});

describe('flow', () => {
  it('a new run opens on the region map; its first battle is a Reedwater battle 1 of 2', () => {
    const fresh = newRunState(rules, 'x');
    expect(fresh.run!.stage).toBe('chooseRegion');
    expect(sceneFor(fresh)).toBe('run');
    expect(runLabel(content, fresh)).toBe(t('flow.regionsHeld', { done: 0, total: 4 }));
    const s = firstRunBattle(rules, 'x');
    expect(s.run!.region).toBe('reedwater');
    expect(sceneFor(s)).toBe('battle');
    expect(content.regions.reedwater!.mapPool).toContain(s.battle!.mapId);
    expect(runLabel(content, s)).toBe(
      t('flow.label.battle', {
        region: content.regions.reedwater!.name,
        battle: t('runView.battleLabel', { n: 1, of: 4 }),
      }),
    );
  });

  it("the tutorial teaches the run's first battle, whatever map it drew", () => {
    const s = firstRunBattle(rules, 'seed-7');
    expect(tutorialMap(s, 'millrace')).toBe(s.battle!.mapId);
    const later = structuredClone(s);
    later.run!.battleIndex = 1;
    expect(tutorialMap(later, 'millrace')).toBe('millrace');
    const daily = { ...s, run: null };
    expect(tutorialMap(daily, 'millrace')).toBe('millrace');
  });

  it('a settled battle belongs to the run scene; a battle with no run to the battle scene', () => {
    const s = firstRunBattle(rules, 'x');
    const reward = structuredClone(s);
    reward.run!.stage = 'reward';
    expect(sceneFor(reward)).toBe('run');
    // The title's Continue names the battle just won, not "battle 1 of 4" still to play.
    expect(runLabel(content, reward)).toBe(
      t('flow.label.reward', { region: content.regions.reedwater!.name, n: 1 }),
    );
    expect(sceneFor(sit1State())).toBe('battle');
    const lost = structuredClone(s);
    lost.run!.stage = 'lost';
    expect(runOver(lost)).toBe(true);
    expect(runLabel(content, lost)).toBe(t('flow.label.end'));
  });
});

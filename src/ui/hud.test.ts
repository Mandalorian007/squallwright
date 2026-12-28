// @vitest-environment happy-dom
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { createOverlay } from '@thunderclap-engine/engine/ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { HEROES } from '../content/registry';
import { copyPattern, escapeRe } from '../content/testing';
import type { SwCtx } from '../game/engine';
import { PALETTE } from '../game/palette';
import type { HudPart as CueHudPart } from '../game/tutorial/cues';
import type { UiIntent } from '../game/view';
import { createRules } from '../rules';
import { SITUATIONS } from '../rules/situations/fixtures';
import { risenOpening } from '../rules/testing';
import type { GameEvent, GameState } from '../rules/types';
import { firstRunBattle } from '../scenes/flow';
import { helpsFromHere } from '../scenes/guide-truth';
import {
  abilityStat,
  aimedShort,
  bannerSeconds,
  clickWord,
  createHud,
  HUD_PARTS,
  type HudAudio,
  type HudExtra,
  type HudLayer,
  type HudPart,
  liveAbilityWords,
  liveRange,
  noActAfter,
  whyNothing,
} from './hud';
import { battleOf } from './testing';

// The Anchor's health is content (balance2 tunes it): read it, and the health it is wounded at.
const anchorHp = loadContent().units.anchor?.hp as number;
const anchorWounded = Math.floor(anchorHp / 2);

let root: HTMLElement;
let overlay: ReturnType<typeof createOverlay>;
let hud: HudLayer;
let intents: UiIntent[];
let extras: HudExtra[];
let state: GameState;
let storage: MemoryStorage;

function make(audio?: HudAudio): void {
  hud?.dispose();
  hud = createHud({ ui: overlay } as unknown as SwCtx, { audio, storage });
  intents = [];
  extras = [];
  hud.onIntent((i) => intents.push(i));
  hud.onExtra((e) => extras.push(e));
  hud.sync(state);
}

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  overlay = createOverlay({ parent: root });
  storage = new MemoryStorage();
  state = { version: 1, run: null, battle: battleOf(SITUATIONS[4] as (typeof SITUATIONS)[number]) };
  make();
});

afterEach(() => {
  hud.dispose();
  overlay.destroy();
  root.remove();
});

const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector(sel) as T | null;
/** "Turn 3 · Boss": the turn word, a number, then `kind`. */
const turnRe = (kind: string) =>
  new RegExp(`^${escapeRe(t('hud.turn.word'))}\\s*\\d+ · ${escapeRe(kind)}$`);
// clarity12: the kit strip (a button that names the ability too) is not one of the commands.
const byText = (text: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('button:not(.sw-kit)')].find((b) =>
    b.textContent?.includes(text),
  ) ?? null;

describe('fix23a: a new HUD after a dispose leaves one hero panel (panel23 bug 3)', () => {
  it('dispose takes the hero panel with it, so a replay shows no ghost chips', () => {
    expect(root.querySelectorAll('.sw-hero-panel')).toHaveLength(1);
    make();
    make();
    expect(root.querySelectorAll('.sw-hero-panel')).toHaveLength(1);
    hud.dispose();
    expect(root.querySelectorAll('.sw-hero-panel')).toHaveLength(0);
  });
});

describe('HUD', () => {
  it('shows the Almanac card and the glass from state', () => {
    expect(q('.sw-alm')?.textContent).toContain(t('weather.frost.name'));
    expect(q('.sw-glass')?.textContent).toContain(String(state.battle?.glass));
  });

  it('end turn takes two taps on touch', () => {
    const end =
      q<HTMLButtonElement>('.sw-end button, button.sw-end__btn') ?? byText(t('hud.end.word'));
    expect(end).toBeTruthy();
    end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    end?.click();
    expect(intents.map((i) => i.kind)).toEqual(['hoverEndTurn']);
    end?.click();
    expect(intents.map((i) => i.kind)).toContain('endTurn');
  });

  it('a double tap on Confirm never skips the Drowned turn (harden-polish5 P1)', () => {
    let now = 1000;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => now);
    try {
      const end = q<HTMLButtonElement>('button.sw-end__btn');
      const tap = () => {
        end?.dispatchEvent(
          new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }),
        );
        end?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      };
      // End turn, then Confirm: the turn is committed and playback starts.
      tap();
      now += 120;
      tap();
      expect(intents.map((i) => i.kind)).toContain('endTurn');
      hud.setBusy(true);
      // A third tap 150 ms on lands on SKIP: ignored.
      now += 150;
      tap();
      // A pointer that went down before SKIP showed, released later: ignored too.
      now += 100;
      hud.setBusy(false);
      hud.setBusy(true);
      end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
      now += 800;
      hud.setBusy(false);
      hud.setBusy(true);
      now += 700;
      end?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      expect(intents.map((i) => i.kind)).not.toContain('skip');
      // A fresh, deliberate tap once the turn is well under way: skips.
      tap();
      expect(intents.map((i) => i.kind)).toContain('skip');
    } finally {
      spy.mockRestore();
    }
  });

  it('a portrait tapped during the player’s own playback picks once it settles (camera17)', async () => {
    const card = q<HTMLButtonElement>('.sw-wcard[data-wright="osric"]');
    expect(card).toBeTruthy();
    hud.setBusy(true, true);
    expect(card?.disabled).toBe(false);
    card?.click();
    expect(intents.map((i) => i.kind)).not.toContain('selectUnit');
    hud.setBusy(false);
    await Promise.resolve();
    expect(intents).toContainEqual({ kind: 'selectUnit', unit: 'osric' });
  });

  it('a press is never held through a playback that is not the player’s own (camera17)', async () => {
    const card = q<HTMLButtonElement>('.sw-wcard[data-wright="osric"]');
    const end = q<HTMLButtonElement>('button.sw-end__btn');
    hud.setBusy(true);
    expect(card?.disabled).toBe(true);
    card?.click();
    end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    end?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    hud.setBusy(false);
    await Promise.resolve();
    expect(intents.map((i) => i.kind)).not.toContain('selectUnit');
    expect(intents.map((i) => i.kind)).not.toContain('endTurn');
    expect(intents.map((i) => i.kind)).not.toContain('hoverEndTurn');
  });

  it('End held through the player’s own playback, unless it is a double tap on Confirm (camera17)', async () => {
    let now = 1000;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => now);
    try {
      const end = q<HTMLButtonElement>('button.sw-end__btn');
      const confirm = q<HTMLButtonElement>('button.sw-abil__confirm');
      const tapEnd = () => {
        end?.dispatchEvent(
          new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }),
        );
        end?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      };
      // A press on Confirm starts the cast; End, 120 ms on in the same slot, is its second half.
      confirm?.dispatchEvent(
        new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }),
      );
      hud.setBusy(true, true);
      now += 120;
      tapEnd();
      hud.setBusy(false);
      await Promise.resolve();
      expect(intents.map((i) => i.kind)).toEqual([]);
      // A deliberate End press during the next own playback lands once it settles.
      now += 1000;
      hud.setBusy(true, true);
      now += 100;
      tapEnd();
      expect(intents.map((i) => i.kind)).toEqual([]);
      hud.setBusy(false);
      await Promise.resolve();
      expect(intents.length).toBeGreaterThan(0);
      expect(intents.map((i) => i.kind)).not.toContain('skip');
    } finally {
      spy.mockRestore();
    }
  });

  it('a Hint-pointed End turn still asks, and a quick tap after it never skips (teach5 + P1, truth18)', () => {
    let now = 1000;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => now);
    try {
      const end = q<HTMLButtonElement>('button.sw-end__btn');
      const tap = () => {
        end?.dispatchEvent(
          new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }),
        );
        end?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      };
      hud.highlight('endTurn');
      // truth18: a hero can still act, so even a Hint-pointed End turn asks first ...
      tap();
      expect(intents.map((i) => i.kind)).not.toContain('endTurn');
      expect(end?.textContent).toContain(t('hud.end.ask'));
      // ... the second tap commits and playback starts.
      now += 400;
      tap();
      expect(intents.map((i) => i.kind)).toContain('endTurn');
      hud.setBusy(true);
      now += 200;
      tap();
      expect(intents.map((i) => i.kind)).not.toContain('skip');
    } finally {
      spy.mockRestore();
    }
  });

  it('End turn is named for what it does when it reads Confirm or Skip', () => {
    const end = q<HTMLButtonElement>('button.sw-end__btn');
    expect(end?.getAttribute('aria-label')).toBeNull();
    end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    end?.click();
    expect(end?.textContent).toContain(t('hud.end.ask'));
    expect(end?.getAttribute('aria-label')).toBe(t('ui.endTurn.confirm'));
    hud.setBusy(true);
    expect(end?.getAttribute('aria-label')).toBe(t('ui.endTurn.skip'));
    hud.setBusy(false);
    hud.sync(state);
    expect(end?.getAttribute('aria-label')).toBeNull();
  });

  it('inspecting a boss shows its health pips, tags and next attack (no wounded line, D-032)', () => {
    const b = battleOf({
      ...SITUATIONS[4]!,
      units: [
        { id: 'w', def: 'wren', x: 0, y: 7 },
        {
          id: 'a',
          def: 'anchor',
          x: 4,
          y: 4,
          hp: anchorWounded,
          intent: { kind: 'line', dir: 'N', length: 4, damage: 1, dig: false, drag: 3, both: true },
        },
      ],
    } as (typeof SITUATIONS)[number]);
    const s: GameState = { ...state, battle: b };
    hud.sync(s);
    hud.inspect({ kind: 'unit', unit: 'a', x: 4, y: 4 }, s);
    expect(q('.sw-insp__meta')?.textContent).toContain(
      `${t('hud.insp.boss')} · ${t('words.health', { hp: anchorWounded, max: anchorHp })}`,
    );
    expect(q('.sw-insp__meta')?.textContent).not.toContain('wounded'); // literal: a word that must not come back
    const hp = q('.sw-insp__hp');
    expect(hp?.hidden).toBe(false);
    expect(hp?.getAttribute('aria-valuenow')).toBe(String(anchorWounded));
    expect(hp?.hasAttribute('data-wounded')).toBe(false);
    expect(hp?.querySelectorAll('.sw-insp__pip')).toHaveLength(anchorHp);
    const tags = [...document.querySelectorAll('.sw-insp__tag')].map((el) => el.textContent);
    expect(tags).toEqual([t('ui.tags.chain.label'), t('ui.tags.still.label')]);
    expect(q('.sw-insp__tag')?.getAttribute('title')).toBe(t('ui.tags.chain.tip'));
    const chain = (dir: 'N' | 'S') =>
      escapeRe(t('words.chain.lead', { dir: t(dir === 'N' ? 'words.dir.N' : 'words.dir.S') }));
    expect(q('.sw-insp__line[data-intent]')?.textContent).toMatch(
      new RegExp(`^${chain('N')}: .* ${chain('S')}: `),
    );
    expect(document.body.textContent).toContain(t('units.anchor.tip').split('.')[0] as string);
    // hud17 (casual 101): three short lines (does, weak spot, beat it); the rest behind "More".
    const shown = document.querySelectorAll('.sw-insp__lines:not(.sw-insp__more) .sw-insp__line');
    expect(shown.length).toBeLessThanOrEqual(3);
    expect(shown[1]?.textContent).toBe(t('hud.boss.weakAnchor'));
    expect(shown[2]?.textContent).toMatch(copyPattern('hud.insp.beatIt', {}, { start: true }));
    const more = q<HTMLButtonElement>('.sw-insp__morebtn');
    expect(more?.hidden).toBe(false);
    expect(q('.sw-insp__more')?.hidden).toBe(true);
    expect(q('.sw-insp__tags')?.hidden).toBe(true);
    more?.click();
    expect(q('.sw-insp__more')?.hidden).toBe(false);
    expect(more?.textContent).toBe(t('hud.insp.less'));
    hud.inspect({ kind: 'unit', unit: 'w', x: 0, y: 7 }, s);
    expect(q('.sw-insp__hp')?.hidden).toBe(true);
    expect(q('.sw-insp__tags')?.hidden).toBe(true);
  });

  it('in deploy, End turn reads Begin and confirms in one tap', () => {
    const b = state.battle;
    if (!b) throw new Error('no battle');
    hud.sync({ ...state, battle: { ...b, phase: 'deploy' } });
    const end = q<HTMLButtonElement>('button.sw-end__btn');
    expect(end?.textContent).toContain(t('hud.end.begin'));
    expect(end?.disabled).toBe(false);
    end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    end?.click();
    expect(intents.map((i) => i.kind)).toEqual(['endTurn']);
    hud.setBusy(true);
    expect(end?.textContent).toContain(t('hud.end.skip'));
    hud.setBusy(false);
    hud.sync(state);
    expect(end?.textContent).toContain(t('hud.end.word'));
  });

  it('End turn is loud only once every wright has acted, and its confirm says who has not', () => {
    const end = q<HTMLButtonElement>('button.sw-end__btn');
    expect(end?.className).not.toContain('sw-hb--primary');
    end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    end?.click();
    expect(end?.textContent).toContain(t('hud.end.ask'));
    expect(end?.textContent).toContain(t('hud.idle.all', { n: 3 }));
    const b = state.battle;
    if (!b) throw new Error('no battle');
    const done = b.units.map((u) => (u.side === 'wright' ? { ...u, acted: true } : u));
    hud.sync({ ...state, battle: { ...b, units: done } });
    expect(end?.className).toContain('sw-hb--primary');
    expect(end?.textContent).not.toMatch(copyPattern('hud.idle.all'));
    expect(q('.sw-wcard[data-state="done"]')).toBeTruthy();
  });

  it('one "can still act" for the cards and End turn: the scene’s legal list (polish7)', () => {
    const end = q<HTMLButtonElement>('button.sw-end__btn');
    // Only Osric has a legal move or target left: Wren and Hesper read Done, as the headline does.
    hud.setActive?.(['osric']);
    const card = (name: string) =>
      [...document.querySelectorAll('.sw-wcard')].find((c) =>
        c.getAttribute('aria-label')?.startsWith(`${name},`),
      );
    const states = [...document.querySelectorAll('.sw-wcard')].map((c) =>
      c.getAttribute('data-state'),
    );
    expect(states.filter((x) => x === 'done')).toHaveLength(2);
    expect(card(HEROES.osric.name)?.getAttribute('data-state')).toBe('ready');
    expect(card(HEROES.wren.name)?.getAttribute('aria-label')).toMatch(
      new RegExp(`${escapeRe(t('hud.dock.done'))}$`, 'i'),
    );
    end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    end?.click();
    expect(end?.textContent).toContain(t('hud.idle.one', { who: HEROES.osric.name }));
    // intro10: two read by name, short enough for the button at 360.
    hud.setActive?.(['osric', 'hesper']);
    expect(end?.textContent).toContain(
      t('hud.idle.two', { a: HEROES.osric.name, b: HEROES.hesper.name }),
    );
    // Nobody left: End turn goes loud and the confirm drops the count.
    hud.setActive?.([]);
    expect(end?.className).toContain('sw-hb--primary');
    expect(end?.textContent).not.toMatch(copyPattern('hud.idle.one'));
    hud.setActive?.(null);
  });

  it('a cue that points at the ability leaves Move unlit (hud13, onboard13)', () => {
    hud.setSelection({ unit: 'osric', ability: null });
    hud.setCommand({ canMove: true, usable: ['gust'], confirm: null });
    const move = q<HTMLButtonElement>('button.sw-abil__move');
    expect(move?.getAttribute('aria-pressed')).toBe('true');
    hud.highlight('abilities');
    expect(move?.getAttribute('aria-pressed')).toBe('false');
    expect(move?.hasAttribute('data-aiming')).toBe(false);
    expect(document.querySelector('[data-hl]')).not.toBeNull();
    hud.highlight(null);
    expect(move?.getAttribute('aria-pressed')).toBe('true');
  });

  it('the chosen ability reads Aiming, and Confirm shows while a tap waits (input2)', () => {
    hud.setSelection({ unit: 'wren', ability: null });
    hud.setCommand({ canMove: true, usable: ['bolt'], confirm: null });
    const bolt = byText('Bolt') as HTMLButtonElement;
    const confirm = q<HTMLButtonElement>('button.sw-abil__confirm');
    expect(q('.sw-abil__who')?.textContent).toBe(`${HEROES.wren.name}: move or act`);
    expect(bolt.hasAttribute('data-aiming')).toBe(false);
    expect(confirm?.hidden).toBe(true);
    // Move is a labelled choice beside the abilities, chosen by default; Cancel is always there.
    const move = q<HTMLButtonElement>('button.sw-abil__move');
    expect(move?.getAttribute('aria-pressed')).toBe('true');
    expect(q<HTMLButtonElement>('button.sw-abil__cancel')?.hidden).toBe(false);

    hud.setSelection({ unit: 'wren', ability: 'bolt' });
    expect(bolt.hasAttribute('data-aiming')).toBe(true);
    // Armed, the button is the ability's panel (input3): numbers, effect, what to tap.
    expect(q('.sw-abil__who')?.textContent).toBe(`${HEROES.wren.name}: aiming Bolt`);
    expect(bolt.textContent).toMatch(`Hits ${loadContent().abilities.bolt.damage} · range 1–4`);
    expect(bolt.textContent).toMatch(/Strike in a straight line/);
    expect(bolt.textContent).toMatch(copyPattern('hud.abil.markedTile'));
    expect(move?.getAttribute('aria-pressed')).toBe('false');
    move?.click();
    expect(extras.map((e) => e.kind)).toEqual(['move']);
    extras.length = 0;
    // Tapping it again asks for the same ability: the scene keeps it (the HUD never toggles).
    bolt.click();
    expect(intents.at(-1)).toEqual({ kind: 'chooseAbility', unit: 'wren', ability: 'bolt' });

    hud.setCommand({ canMove: true, usable: ['bolt'], confirm: 'bolt' });
    expect(confirm?.hidden).toBe(false);
    // taps2 (critic-casual #7): Confirm never takes Move's slot; Move stays.
    expect(move?.hidden).toBe(false);
    expect(confirm?.closest('.sw-abil__act')).toBeNull();
    expect(confirm?.getAttribute('aria-label')).toBe(
      t('hud.abil.confirmLabel', { name: loadContent().abilities.bolt.name, warn: '' }),
    );
    confirm?.click();
    expect(extras.map((e) => e.kind)).toEqual(['confirm']);

    hud.setCommand({ canMove: false, usable: [], confirm: null });
    hud.setSelection({ unit: 'wren', ability: null });
    expect(bolt.disabled).toBe(true);
    expect(bolt.textContent).toContain(t('words.needs.bolt'));
    expect(move?.disabled).toBe(true);
    // Off, not silent: the rail hears the tap and asks the scene, which says why (input3).
    extras.length = 0;
    q('.sw-abil')?.dispatchEvent(
      new MouseEvent('click', { clientX: 0, clientY: 0, bubbles: true }),
    );
    expect(extras.map((e) => e.kind)).toEqual(['move']);
    expect(q('.sw-abil__who')?.textContent).toBe(`${HEROES.wren.name}: can act`);
  });

  it('a waiting target turns the armed ability into the outcome, in words (input3)', () => {
    const rules = createRules(loadContent());
    const act = rules
      .legalActions(state)
      .find((a) => a.type === 'ability' && rules.previewAction(state, a).summary.kills > 0);
    if (act?.type !== 'ability') throw new Error('no killing ability in situation 4');
    hud.setSelection({ unit: act.unit, ability: act.ability });
    hud.setCommand({ canMove: true, usable: [act.ability], confirm: act.ability });
    hud.showPreview(rules.previewAction(state, act));
    const btn = q<HTMLButtonElement>('.sw-abtn[data-pending]');
    expect(btn).toBeTruthy();
    expect(btn?.getAttribute('aria-pressed')).toBe('true');
    expect(btn?.textContent).toMatch(copyPattern('outcome.kills', {}, { flags: 'i' }));
    expect(btn?.textContent).toContain(t('hud.abil.tapOrConfirm'));
    expect(q<HTMLButtonElement>('button.sw-abil__confirm')?.hidden).toBe(false);
    // Stepping back to aiming brings the effect line back.
    hud.setCommand({ canMove: true, usable: [act.ability], confirm: null });
    hud.showPreview(null);
    expect(q('.sw-abtn[data-pending]')).toBeNull();
    expect(q('.sw-abtn[data-aiming]')?.textContent).toMatch(copyPattern('hud.abil.markedTile'));
  });

  it('the help line can be nudged when a tap changes nothing else (input3)', () => {
    hud.setHelp("Bolt can't reach there.");
    hud.nudgeHelp();
    expect(q('.sw-read')?.hasAttribute('data-nudge')).toBe(true);
  });

  it('the card of the next wright that can act is pointed at (input3)', () => {
    // The card's text after its portrait (whose HP badge leads it since the skin, D-032).
    const next = () => {
      const card = q('.sw-wcard[data-next]');
      if (!card) return null;
      return (card.textContent ?? '').slice(
        q('.sw-wcard[data-next] .sw-wcard__face')?.textContent?.length ?? 0,
      );
    };
    // Nobody picked: the first wright.
    expect(next()).toMatch(new RegExp(`^${escapeRe(HEROES.wren.name)}`));
    // A wright with something left in hand: no pointer.
    hud.setSelection({ unit: 'wren', ability: null });
    expect(next()).toBeNull();
    // Wren has acted and is still picked: the pointer moves on.
    const b = state.battle;
    if (!b) throw new Error('no battle');
    const acted = b.units.map((u) => (u.id === 'wren' ? { ...u, acted: true } : u));
    hud.sync({ ...state, battle: { ...b, units: acted } });
    expect(next()).toMatch(new RegExp(`^${escapeRe(HEROES.osric.name)}`));
    // Everyone spent: nothing to point at.
    const done = b.units.map((u) => (u.side === 'wright' ? { ...u, acted: true } : u));
    hud.sync({ ...state, battle: { ...b, units: done } });
    expect(next()).toBeNull();
  });

  it('openPause opens the pause panel as the Pause button does', () => {
    hud.openPause();
    expect(intents.map((i) => i.kind)).toEqual(['pause']);
    expect(byText(t('hud.pause.resume'))).toBeTruthy();
    byText(t('hud.pause.resume'))?.click();
    expect(extras.map((e) => e.kind)).toContain('resume');
  });

  it('plays a step banner and a house hit with durations', () => {
    const dur = hud.play([{ type: 'step', step: 'telegraph', turn: 1 } as GameEvent], state);
    expect(dur).toBeGreaterThan(0);
    expect(root.textContent).toContain(t('words.banner.telegraph.title'));
    const h = hud.play(
      [
        {
          type: 'houseHit',
          at: { x: 0, y: 0 },
          cause: 'attack',
          glassBefore: 4,
          glassAfter: 3,
        } as GameEvent,
      ],
      state,
    );
    expect(h).toBeGreaterThan(0);
  });

  it('a mute toggle is always there when audio is handed in', () => {
    let muted = false;
    const vols: Record<string, number> = { master: 1, music: 0.6, sfx: 0.8 };
    make({
      get muted() {
        return muted;
      },
      setMuted: (m) => {
        muted = m;
      },
      volume: (b) => vols[b] ?? 0,
      setVolume: (b, v) => {
        vols[b] = v;
      },
    });
    const mute = root.querySelector<HTMLButtonElement>(`button[aria-label="${t('hud.mute.on')}"]`);
    expect(mute).toBeTruthy();
    mute?.click();
    expect(muted).toBe(true);
    expect(mute?.getAttribute('aria-label')).toBe(t('hud.mute.off'));
  });

  it('hides the mute toggle with no audio', () => {
    expect(root.querySelector(`button[aria-label="${t('hud.mute.on')}"]`)).toBeNull();
    expect(root.querySelector(`button[aria-label="${t('hud.mute.off')}"]`)).toBeNull();
  });

  it('keeps the Drowned-act speed in its own save slot', () => {
    expect(hud.speed).toBe(1);
    root.querySelector<HTMLButtonElement>(`button[aria-label="${t('hud.pause.label')}"]`)?.click();
    byText('2×')?.click();
    expect(extras).toContainEqual({ kind: 'speed', speed: 2 });
    expect(hud.speed).toBe(2);
    expect(storage.getItem('thunderclap:squallwright:hud')).toContain('2');
    make();
    expect(hud.speed).toBe(2);
    hud.setSpeed(1);
    make();
    expect(hud.speed).toBe(1);
  });

  it('pause has resume, speed and quit', () => {
    const pause = `button[aria-label="${t('hud.pause.label')}"]`;
    root.querySelector<HTMLButtonElement>(pause)?.click();
    expect(intents.map((i) => i.kind)).toContain('pause');
    expect(byText('1×')).toBeTruthy();
    byText(t('hud.pause.resume'))?.click();
    root.querySelector<HTMLButtonElement>(pause)?.click();
    byText(t('hud.backToTitle'))?.click();
    expect(extras.map((e) => e.kind)).toContain('quit');
  });

  it('hides the help line while a turn banner shows (one message at a time)', () => {
    hud.setHelp('Tap Wren.');
    const read = () => q('.sw-read')?.textContent ?? '';
    expect(read()).toContain('Tap Wren.');
    hud.play([{ type: 'step', step: 'telegraph', turn: 1 } as GameEvent], state);
    expect(read()).not.toContain('Tap Wren.');
    hud.update(5);
    expect(read()).toContain('Tap Wren.');
  });

  it('"Your turn" and "The Drowned move" are the ribbon\'s, never the banner\'s (D-032)', () => {
    const read = () => q('.sw-read')?.textContent ?? '';
    const on = () => q('.sw-banner')?.hasAttribute('data-on') ?? false;
    hud.setHelp('Tap Wren.');
    hud.play([{ type: 'step', step: 'player', turn: 2 } as GameEvent], state);
    expect(on()).toBe(false);
    expect(read()).toContain('Tap Wren.');
    hud.setHelp(null);
    hud.play([{ type: 'step', step: 'player', turn: 3 } as GameEvent], state);
    expect(on()).toBe(false);
    hud.play([{ type: 'step', step: 'drowned', turn: 3 } as GameEvent], state);
    expect(on()).toBe(false);
  });

  it('banners are short, halve at 2x, and Your move goes on the first wright tap', () => {
    expect(bannerSeconds('player', 1)).toBeLessThan(1);
    expect(bannerSeconds('telegraph', 1)).toBeLessThan(bannerSeconds('player', 1));
    expect(bannerSeconds('player', 2)).toBeLessThan(bannerSeconds('player', 1));
    expect(bannerSeconds('telegraph', 2)).toBeGreaterThanOrEqual(0.45);
    const on = () => q('.sw-banner')?.hasAttribute('data-on') ?? false;
    hud.play([{ type: 'step', step: 'telegraph', turn: 1 } as GameEvent], state);
    expect(on()).toBe(true);
    hud.update(bannerSeconds('telegraph', 1) + 0.01);
    expect(on()).toBe(false);
  });

  it('an armed action reads the board after it; the ability panel says what it does', () => {
    const rules = createRules(loadContent());
    const fc = rules.forecastTurn(state);
    hud.setForecast(fc);
    const act = rules
      .legalActions(state)
      .find((a) => a.type === 'ability' && rules.previewAction(state, a).summary.kills > 0);
    if (act?.type !== 'ability') throw new Error('no killing ability in this situation');
    hud.setSelection({ unit: act.unit, ability: act.ability });
    const p = rules.previewAction(state, act);
    hud.showPreview(p);
    // Numbers hold to their words with non-breaking spaces (polish11): read them as spaces.
    const line = (q('.sw-read')?.textContent ?? '').replace(/\u00a0/g, ' ');
    expect(line).toMatch(copyPattern('readout.afterLead', {}, { start: true }));
    const before = fc.summary.housesHit;
    const after = rules.forecastTurn(p.state).summary.housesHit;
    if (before !== after) expect(line).toContain(`${before} → ${after}`);
    if (after > 0) expect(line).not.toContain(t('readout.housesSafe'));
    // Said once: the kill is on the ability's panel, not on the readout line.
    const kills = copyPattern('outcome.kills', {}, { flags: 'i' });
    expect(line).not.toMatch(kills);
    expect(q('.sw-abtn[data-pending]')?.textContent ?? '').toMatch(kills);
  });

  it('an action preview while End turn is armed reads as the action, not the forecast (truth15)', () => {
    const rules = createRules(loadContent());
    const fc = rules.forecastTurn(state);
    hud.setForecast(fc);
    const end = q<HTMLButtonElement>('button.sw-end__btn');
    end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    end?.click(); // armed: one more tap would end the turn
    hud.showPreview(fc);
    const act = rules.legalActions(state).find((a) => a.type === 'ability');
    if (act?.type !== 'ability') throw new Error('no ability in this situation');
    // The Hint (or a tap on the board) arms an action while End turn is still armed.
    hud.setSelection({ unit: act.unit, ability: act.ability });
    const p = rules.previewAction(state, act);
    hud.showPreview(p);
    const line = (q('.sw-read')?.textContent ?? '').replace(/\u00a0/g, ' ');
    // Before truth15 this read "If you end turn now: houses safe" from the action's own events.
    expect(line.startsWith(t('readout.forecastLead'))).toBe(false);
    expect(line).toMatch(copyPattern('readout.afterLead', {}, { start: true }));
    const after = rules.forecastTurn(p.state).summary.housesHit;
    if (after > 0) expect(line).not.toContain(t('readout.housesSafe'));
    // End turn let go: the next tap on it arms again instead of ending the turn.
    intents.length = 0;
    end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    end?.click();
    expect(intents.map((i) => i.kind)).not.toContain('endTurn');
  });

  it('a move that leaves the hero no target says so before it is made (truth15)', () => {
    const rules = createRules(loadContent());
    const cantRe = (anchor: boolean) => {
      const a = copyPattern('hud.forecast.cantAct', {}, { anchor }).source;
      const h = copyPattern('hud.forecast.cantHit', {}, { anchor }).source;
      return new RegExp(`(${a})|(${h})`);
    };
    let stuck = 0;
    let free = 0;
    for (const sit of SITUATIONS) {
      const g: GameState = { version: 1, run: null, battle: battleOf(sit) };
      if (g.battle?.phase !== 'player') continue;
      for (const m of rules.legalActions(g)) {
        if (m.type !== 'move') continue;
        const p = rules.previewAction(g, m);
        const acts = rules
          .legalActions(p.state)
          .some((a) => a.type === 'ability' && a.unit === m.unit);
        // guide17: "can act" means can do some good from there (hits a Drowned, saves a house).
        const good = acts && helpsFromHere(rules, p.state, m.unit);
        const line = noActAfter(p, m.unit);
        if (good) {
          expect(line).toBeNull();
          free++;
        } else {
          expect(line).toMatch(cantRe(true));
          stuck++;
          if (stuck === 1) {
            // And the readout carries it, on the move's own line.
            state = g;
            make();
            hud.setForecast(rules.forecastTurn(g));
            hud.setSelection({ unit: m.unit, ability: null });
            hud.showPreview(p);
            expect(q('.sw-read')?.textContent ?? '').toMatch(cantRe(false));
          }
        }
      }
    }
    expect(free).toBeGreaterThan(0);
    expect(stuck).toBeGreaterThan(0);
  });

  it('while a preview is armed, the stale line under End turn steps aside (qa 15)', () => {
    const rules = createRules(loadContent());
    const fc = rules.forecastTurn(state);
    hud.setForecast(fc);
    const fcEl = () => q('.sw-end__fc') as HTMLElement | null;
    const fcLine = () => (fcEl()?.hidden ? '' : (fcEl()?.textContent ?? ''));
    expect(fcLine().startsWith(t('readout.forecastLead'))).toBe(true);
    const act = rules
      .legalActions(state)
      .find((a) => a.type === 'ability' && rules.previewAction(state, a).summary.kills > 0);
    if (act?.type !== 'ability') throw new Error('no killing ability in this situation');
    hud.setSelection({ unit: act.unit, ability: act.ability });
    const p = rules.previewAction(state, act);
    hud.showPreview(p);
    // Never the forecast from before the action; the one the rules give after it.
    expect(fcLine()).toBe('');
    const after = rules.forecastTurn(p.state).summary.housesHit;
    // Numbers hold to their words with non-breaking spaces (polish11): read them as spaces.
    const line = (q('.sw-read')?.textContent ?? '').replace(/\u00a0/g, ' ');
    expect(line).toMatch(copyPattern('readout.afterLead', {}, { start: true }));
    if (after === 0 && fc.summary.housesHit === 0) expect(line).toContain(t('readout.housesSafe'));
    // Let go of the preview and the standing forecast is back.
    hud.showPreview(null);
    expect(fcLine().startsWith(t('readout.forecastLead'))).toBe(true);
  });

  it('a switched-off Undo or Restart turn answers a tap with the reason', () => {
    const ctl = q('.sw-ctl') as HTMLElement;
    const undo = byText(t('words.undo.label')) as HTMLButtonElement;
    const rewind = byText(t('words.undo.restart')) as HTMLButtonElement;
    expect(undo.disabled).toBe(true);
    expect(rewind.disabled).toBe(true);
    // happy-dom lays nothing out: give the two buttons their own boxes.
    const box = (l: number) =>
      ({ left: l, right: l + 50, top: 0, bottom: 44, width: 50, height: 44 }) as DOMRect;
    undo.getBoundingClientRect = () => box(0);
    rewind.getBoundingClientRect = () => box(60);
    const tap = (x: number) =>
      ctl.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: 10, bubbles: true }));
    const line = () => q('.sw-read')?.textContent ?? '';
    tap(10);
    expect(line()).toBe(`${t('words.undo.none')} ${t('words.undo.tip')}`);
    expect(q('.sw-read')?.hasAttribute('data-nudge')).toBe(true);
    tap(70);
    expect(line()).toBe(t('hud.undo.noRestart'));
    // The next thing the player does clears it.
    hud.setSelection({ unit: 'wren', ability: null });
    expect(line()).not.toContain(t('hud.undo.noRestart'));
    // D-032: Restart turn is unlimited, so there is no "used up" line any more.
    const b = state.battle;
    if (!b) throw new Error('no battle');
    // After an ability, a move can no longer be taken back.
    const wren = b.units.find((u) => u.id === 'wren');
    if (!wren) throw new Error('fixture');
    wren.moved = true;
    wren.acted = true;
    wren.moveFrom = { x: wren.x, y: wren.y };
    hud.sync(state);
    tap(10);
    // Until core's step undo lands, an ability still cannot be taken back by Undo.
    expect(line().startsWith(t('hud.undo.move'))).toBe(true);
    expect(intents.some((i) => i.kind === 'undoMove' || i.kind === 'rewind')).toBe(false);
  });

  it('marks the moment the Engine wakes with a banner (qa 4)', () => {
    const dur = hud.play(
      [{ type: 'bossPhase', unit: 'd1', phase: 2, def: 'engine', hp: 6 } as GameEvent],
      state,
    );
    expect(dur).toBeGreaterThan(0);
    const banner = q('.sw-banner');
    expect(banner?.hasAttribute('data-on')).toBe(true);
    expect(banner?.textContent).toContain(
      t('words.phase.title', { name: loadContent().units.engine?.name ?? '?' }),
    );
    expect(banner?.textContent).toMatch(
      copyPattern('words.phase.note', { prev: loadContent().units.maelstrom?.name ?? '?' }),
    );
    hud.update(10);
    expect(banner?.hasAttribute('data-on')).toBe(false);
  });

  it('a battle with no run does not claim to be saved (qa 16)', () => {
    hud.play([{ type: 'battleWon', reason: 'survived' } as GameEvent], state);
    // fix29a: a win with no run screen next holds its panel for the scene's win beat.
    expect(q('.sw-result')).toBeNull();
    expect(q('.sw-banner')?.hasAttribute('data-on')).toBe(true);
    expect(hud.openHeldResult?.()).toBe(true);
    expect(q('.sw-banner')?.hasAttribute('data-on')).toBe(false);
    expect(hud.openHeldResult?.()).toBe(false);
    const text = document.body.textContent ?? '';
    expect(text).toContain(t('words.stats.townHits'));
    expect(text).not.toContain(t('words.foot.saved'));
  });

  it('shows a result panel with glass lost, mending and Continue', () => {
    const b = state.battle;
    if (!b) throw new Error('no battle');
    b.stats.housesHit = 0;
    hud.play(
      [
        { type: 'battleWon', reason: 'survived' },
        { type: 'glassRestored', glassBefore: 5, glassAfter: 6 },
      ] as GameEvent[],
      state,
    );
    hud.openHeldResult?.();
    const text = document.body.textContent ?? '';
    expect(text).toContain(t('words.stats.townHits'));
    expect(text).toContain(`${t('words.town')} +1`);
    byText(t('words.go.continue'))?.click();
    expect(extras.map((e) => e.kind)).toContain('continue');
  });

  it('holds the glass through the win banner; the reward screen shows the mend (ux10)', () => {
    const rules = createRules(loadContent());
    state = structuredClone(
      rules.applyAction(firstRunBattle(rules, 'seed-12'), { type: 'confirmDeploy' }).state,
    );
    make();
    const b = state.battle!;
    const run = state.run!;
    b.glass = b.glassMax - 1;
    b.phase = 'won';
    run.stage = 'reward';
    run.glass = b.glassMax;
    hud.play(
      [
        { type: 'battleWon', reason: 'cleared' },
        { type: 'glassRestored', glassBefore: b.glass, glassAfter: b.glassMax },
      ] as GameEvent[],
      state,
    );
    hud.sync(state);
    expect(q('.sw-glass__num')?.textContent).toBe(`${b.glassMax - 1}/${b.glassMax}`);
  });

  it('an action that cracks the glass now hollows those marks and says so first (truth6)', () => {
    const rules = createRules(loadContent());
    // D-032: The Cut's opening, where Gust throws a Drowned into a house (stars18: Sea-wall's houses moved off the spawn edge) (one heart).
    const battle = rules.newBattle(setupForMap(loadContent(), 'the-cut', { seed: 'p' }));
    state = risenOpening(loadContent(), rules.autoDeploy({ run: null, battle } as GameState));
    const a = { type: 'ability', unit: 'osric', ability: 'gust', x: 3, y: 1 } as const;
    make();
    hud.setForecast(rules.forecastTurn(state));
    const glass = state.battle!.glass;
    hud.setSelection({ unit: a.unit, ability: a.ability });
    const p = rules.previewAction(state, a);
    hud.showPreview(p);
    const after = rules.applyAction(state, a).state.battle!.glass;
    expect(glass - after).toBe(1);
    const read = (q('.sw-read')?.textContent ?? '').replace(/\u00a0/g, ' ').toLowerCase();
    expect(read.startsWith(`${t('readout.costsNow', { n: 1 }).toLowerCase()} · `)).toBe(true);
    const pending = root.querySelectorAll('.sw-glass__mark[data-pending]');
    expect(pending).toHaveLength(1);
    expect(root.querySelectorAll('.sw-glass__mark[data-on]:not([data-pending])')).toHaveLength(
      after,
    );
    expect(q('.sw-glass__num')?.textContent).toBe(`${after}/${state.battle!.glassMax}`);
    // The preview goes: the marks are whole again.
    hud.showPreview(null);
    expect(root.querySelectorAll('.sw-glass__mark[data-pending]')).toHaveLength(0);
    expect(q('.sw-glass__num')?.textContent).toBe(`${glass}/${state.battle!.glassMax}`);
  });

  it('no help line or rail hint under a result panel (truth6)', () => {
    hud.setHelp('Tap a wright to act');
    hud.play([{ type: 'battleLost', reason: 'glassEmpty' } as GameEvent], state);
    expect(q('.sw-read')?.textContent ?? '').not.toContain('Tap a wright');
    expect(q('.sw-abil__hint')?.hidden).toBe(true);
  });

  it('shows the loss panel the same way', () => {
    hud.play([{ type: 'battleLost', reason: 'glassEmpty' } as GameEvent], state);
    // refine3 #10: turn 4 of 5 with the Drowned standing is no near miss.
    expect(document.body.textContent).toContain(t('words.result.lost'));
    expect(document.body.textContent).not.toContain(t('words.result.near'));
    expect(byText(t('words.go.continue'))).toBeTruthy();
  });

  it('a loss with the retry offered: Try again, Give up the run, Quit (D-030a)', () => {
    state.battle!.turn = 2;
    hud.offerRetry?.('always');
    const lost = [
      { type: 'houseHit', x: 0, y: 0, glassAfter: 1 },
      { type: 'houseHit', x: 1, y: 0, glassAfter: 0 },
      { type: 'battleLost', reason: 'glassEmpty' },
    ] as unknown as GameEvent[];
    hud.heard?.(lost);
    hud.play(lost, state);
    expect(document.body.textContent).toContain(t('words.loss.hits', { n: 2, turn: 2 }));
    expect(q('[data-testid="result-continue"]')).toBeNull();
    expect(q('[data-testid="result-quit"]')).toBeTruthy();
    expect(q('[data-testid="result-end-run"]')).toBeTruthy();
    // battles13: Try again on Easy, the same battle with every wave halved.
    expect(q('[data-testid="result-easy"]')?.textContent).toBe(t('hud.easyRetry'));
    q<HTMLButtonElement>('[data-testid="result-retry"]')?.click();
    expect(extras.map((e) => e.kind)).toEqual(['retry']);
    make();
    hud.offerRetry?.('always');
    hud.play([{ type: 'battleLost', reason: 'glassEmpty' } as GameEvent], state);
    q<HTMLButtonElement>('[data-testid="result-easy"]')?.click();
    expect(extras.at(-1)).toEqual({ kind: 'retry', easy: true });
    // Or end the run instead: that is the panel's continue.
    make();
    hud.offerRetry?.('always');
    hud.play([{ type: 'battleLost', reason: 'glassEmpty' } as GameEvent], state);
    q<HTMLButtonElement>('[data-testid="result-end-run"]')?.click();
    expect(extras.map((e) => e.kind)).toEqual(['continue']);
  });

  it("counts the losing turn's hits across the scene's event groups (D-030b)", () => {
    state.battle!.turn = 3;
    hud.offerRetry?.(null);
    const hit = (glassAfter: number) => ({ type: 'houseHit', x: 0, y: 0, glassAfter });
    // The scene hands the HUD each dispatch's events whole; a skip then plays only the end.
    hud.heard?.([{ type: 'step', step: 'drowned', turn: 2 }, hit(4)] as unknown as GameEvent[]);
    hud.heard?.([
      { type: 'step', step: 'weather', turn: 3 },
      hit(3),
      { type: 'step', step: 'drowned', turn: 3 },
      hit(2),
      hit(1),
      { type: 'battleLost', reason: 'glassEmpty' },
    ] as unknown as GameEvent[]);
    hud.play([{ type: 'battleLost', reason: 'glassEmpty' }] as GameEvent[], state);
    expect(document.body.textContent).toContain(t('words.loss.hits', { n: 3, turn: 3 }));
  });

  it('the tutorial loss has no way to end the run (D-030a)', () => {
    hud.offerRetry?.('tutorial');
    hud.play([{ type: 'battleLost', reason: 'glassEmpty' } as GameEvent], state);
    expect(q('[data-testid="result-retry"]')?.textContent).toContain(t('words.retry'));
    expect(q('[data-testid="result-end-run"]')).toBeNull();
    expect(q('[data-testid="result-easy"]')).toBeNull();
    expect(document.body.textContent).not.toContain(t('words.foot.runLost'));
  });

  it('highlights one named part at a time, and clears with null', () => {
    const lit = () => [...root.querySelectorAll('[data-hl]')];
    hud.highlight('almanac');
    expect(lit()).toEqual([q('.sw-alm')]);
    hud.highlight('glass');
    expect(lit()).toEqual([q('.sw-glass')]);
    hud.highlight('abilities');
    expect(lit()).toEqual([q('.sw-abil')]);
    hud.highlight('endTurn');
    expect(lit()).toEqual([q('button.sw-end__btn')]);
    hud.highlight('forecast');
    expect(lit()).toHaveLength(1);
    hud.highlight(null);
    expect(lit()).toEqual([]);
  });

  it('marks the forecast where it shows', () => {
    hud.setForecast({
      events: [],
      summary: { kills: 0, housesHit: 1, wrightDamage: 0, glassAfter: 6 },
    } as unknown as Parameters<HudLayer['setForecast']>[0]);
    hud.highlight('forecast');
    const lit = root.querySelector('[data-hl]');
    expect(
      lit === q('.sw-end__fc') || lit === q('.sw-read') || lit === q('button.sw-end__btn'),
    ).toBe(true);
    expect(lit?.hasAttribute('hidden')).toBe(false);
  });

  it('names the same parts as the tutorial cues', () => {
    const cueParts: readonly CueHudPart[] = HUD_PARTS;
    const ours: readonly HudPart[] = [
      'almanac',
      'glass',
      'endTurn',
      'abilities',
      'forecast',
    ] satisfies CueHudPart[];
    expect(new Set(cueParts)).toEqual(new Set(ours));
  });

  it('raises helpTap when the help line is tapped, and only then', () => {
    const read = q('.sw-read') as HTMLElement;
    read.click();
    expect(extras.map((e) => e.kind)).not.toContain('helpTap');
    hud.setHelp('Orange shows where each Drowned will strike.');
    expect(read.getAttribute('role')).toBe('button');
    read.click();
    expect(extras.map((e) => e.kind)).toEqual(['helpTap']);
    read.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(extras.filter((e) => e.kind === 'helpTap')).toHaveLength(2);
    hud.setHelp(null);
    expect(read.hasAttribute('role')).toBe(false);
    read.click();
    expect(extras.filter((e) => e.kind === 'helpTap')).toHaveLength(2);
  });

  it('nudges an idle player once: one plain line and the charge outline, gone on any tap', () => {
    const line = () => (q('.sw-read[data-help]') ? (q('.sw-read')?.textContent ?? '') : '');
    hud.update(10);
    expect(line()).toBe('');
    hud.update(15);
    expect(line()).toBe(t('ui.idle.act'));
    expect(q('.sw-units')?.hasAttribute('data-hl')).toBe(true);
    // Any tap sends it away, and it never comes back this battle.
    document.dispatchEvent(new Event('pointerdown'));
    expect(line()).toBe('');
    expect(root.querySelector('[data-hl]')).toBeNull();
    hud.update(120);
    expect(line()).toBe('');
  });

  it('never nudges over a tutorial note or highlight, a selection or playback', () => {
    const line = () => q('.sw-read')?.textContent ?? '';
    hud.setHelp('Rain makes ground wet.', true);
    hud.update(60);
    expect(line()).toMatch(/^Rain makes ground wet\./);
    expect(root.querySelector('[data-hl]')).toBeNull();
    hud.setHelp(null);
    hud.highlight('almanac');
    hud.update(60);
    expect(q('.sw-units')?.hasAttribute('data-hl')).toBe(false);
    hud.highlight(null);
    hud.setSelection({ unit: 'wren', ability: null });
    hud.update(60);
    expect(q('.sw-read[data-help]')).toBeNull();
    hud.setSelection({ unit: null, ability: null });
    hud.setBusy(true);
    hud.update(60);
    expect(q('.sw-read[data-help]')).toBeNull();
    hud.setBusy(false);
    hud.update(25);
    expect(line()).toBe(t('ui.idle.act'));
  });

  it('a prompt line keeps its words when the nudge comes: only the outline is added', () => {
    hud.setHelp('Tap a wright to pick them.');
    hud.update(10);
    expect(root.querySelector('[data-hl]')).toBeNull();
    hud.update(15);
    expect(q('.sw-read')?.textContent).toBe('Tap a wright to pick them.');
    expect(q('.sw-units')?.hasAttribute('data-hl')).toBe(true);
    document.dispatchEvent(new Event('pointerdown'));
    expect(root.querySelector('[data-hl]')).toBeNull();
    expect(q('.sw-read')?.textContent).toBe('Tap a wright to pick them.');
  });

  it('a nudge with every wright done points at End turn', () => {
    for (const u of state.battle?.units ?? []) if (u.side === 'wright') u.acted = true;
    hud.sync(state);
    hud.update(25);
    expect(q('.sw-read')?.textContent).toBe(t('ui.idle.end'));
    expect(byText(t('hud.end.word'))?.hasAttribute('data-hl')).toBe(true);
  });

  it('a boss battle reads "Turn N · Boss" on one line (refine3 #10)', () => {
    expect(q('.sw-turn__sub')).toBeNull();
    const b = state.battle;
    if (!b) throw new Error('no battle');
    b.turnLimit = 0;
    b.kind = 'boss';
    hud.sync(state);
    expect(q('.sw-turn')?.textContent).toMatch(turnRe(t('words.bossTurn')));
  });

  it('the final reads "Turn N · Final", like a boss fight (critic5 #13)', () => {
    const b = state.battle;
    if (!b) throw new Error('no battle');
    b.turnLimit = 0;
    b.kind = 'final';
    hud.sync(state);
    expect(q('.sw-turn')?.textContent).toMatch(turnRe(t('hud.turn.final')));
  });

  it('the restart button says Restart turn, never an old name (D-032)', () => {
    expect(root.innerHTML).not.toMatch(/Stillwater/); // literal: an old name that must not come back
    expect(root.querySelector(`[aria-label^="${t('words.undo.restart')}"]`)).not.toBeNull();
  });

  it('reports non-negative safe insets', () => {
    const s = hud.safeInsets();
    for (const k of ['top', 'right', 'bottom', 'left'] as const) {
      expect(s[k]).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(s[k])).toBe(true);
    }
  });

  it('uses content words and the palette wright colours', () => {
    const c = loadContent();
    const b = state.battle;
    if (!b) throw new Error('no battle');
    const wren = b.units.find((u) => u.id === 'wren');
    if (!wren) throw new Error('no wren');
    const card = [...root.querySelectorAll<HTMLElement>('.sw-wcard')][0];
    expect(card?.style.getPropertyValue('--sw-wright')).toBe(PALETTE.wren);
    hud.setSelection({ unit: 'wren', ability: null });
    const btn = q('.sw-abtn');
    expect(btn?.textContent).toContain('Bolt');
    expect(
      btn?.textContent?.includes(c.abilities.bolt?.action ?? '?') ||
        btn?.textContent?.includes(c.abilities.bolt?.effect ?? '?'),
    ).toBe(true);
    const withUp = { ...state, battle: { ...b, upgrades: ['arc' as const] } };
    hud.inspect({ kind: 'unit', unit: 'wren', x: wren.x, y: wren.y }, withUp);
    const insp = q('.sw-insp');
    expect(insp?.getAttribute('data-wright')).toBe('wren');
    expect(insp?.textContent).toContain(c.abilities.bolt?.effect ?? '?');
    expect(insp?.textContent).toContain(c.upgrades.arc?.effect ?? '?');
  });
});

describe('an armed ability says its numbers once (ux10, critic9)', () => {
  it('drops the hit the stat line already gives', () => {
    expect(aimedShort('draft')).toBe(t('hud.firstInLine.draft'));
    expect(aimedShort('gust')).toBe(t('hud.firstInLine.gust'));
    expect(aimedShort('rime')).toBe(t('hud.firstInLine.rime'));
    expect(aimedShort('bolt')).toBe(loadContent().abilities.bolt.action);
  });
});

describe('nothing to do says why (rime1)', () => {
  it('whyNothing: after a move, or use it here, when the wright can still move (critic3 #8)', () => {
    expect(whyNothing(true, false, true)).toBe(t('hud.why.empty'));
    expect(whyNothing(true, false, false)).toBeNull();
    expect(whyNothing(false, true, true)).toBe(t('hud.why.noFoeMove'));
    expect(whyNothing(false, true, false)).toBe(t('hud.why.noFoe'));
    expect(whyNothing(false, false, true)).toBeNull();
  });

  it('an ability with no target, or only friends, says so on its button', () => {
    hud.setSelection({ unit: 'wren', ability: null });
    hud.setCommand({ canMove: true, usable: [], confirm: null });
    const bolt = byText('Bolt') as HTMLButtonElement;
    expect(bolt.textContent).toContain(t('hud.why.empty'));
    expect(bolt.getAttribute('aria-label')).toContain(t('hud.abil.aria.afterMove'));
    hud.setCommand({ canMove: true, usable: ['bolt'], confirm: null, foes: [] });
    expect(bolt.disabled).toBe(false);
    expect(bolt.textContent).toContain(t('hud.why.noFoeMove'));
    hud.setSelection({ unit: 'wren', ability: 'bolt' });
    expect(bolt.textContent).toContain(t('hud.why.noFoeMove'));
    // With a Drowned in reach, the plain words come back.
    hud.setCommand({ canMove: true, usable: ['bolt'], confirm: null, foes: ['bolt'] });
    expect(bolt.textContent).not.toContain(t('hud.why.noFoe'));
    // Unknown (no `foes`): say nothing.
    hud.setCommand({ canMove: true, usable: ['bolt'], confirm: null });
    expect(bolt.textContent).not.toContain(t('hud.why.noFoe'));
  });

  it('End turn skips the Confirm when no wright can act, and keeps it when one can', () => {
    const end = q<HTMLButtonElement>('button.sw-end__btn');
    hud.setActive?.([]);
    end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    end?.click();
    expect(intents.map((i) => i.kind)).toContain('endTurn');
    expect(end?.textContent).not.toContain(t('hud.end.ask'));
    intents.length = 0;
    hud.setActive?.(['osric']);
    end?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    end?.click();
    expect(intents.map((i) => i.kind)).not.toContain('endTurn');
    expect(end?.textContent).toContain(t('hud.end.ask'));
  });

  it('clickWord: the last press decides, and a device with no mouse always reads Tap', () => {
    expect(clickWord('', false)).toBe('Tap');
    expect(clickWord('touch', false)).toBe('Tap');
    expect(clickWord('pen', false)).toBe('Tap');
    expect(clickWord('mouse', false)).toBe('Click');
    expect(clickWord('mouse', true)).toBe('Tap');
  });

  it('a touch anywhere after a mouse press turns the copy back to Tap', () => {
    hud.setSelection({ unit: 'wren', ability: 'bolt' });
    hud.setCommand({ canMove: true, usable: ['bolt'], confirm: null, foes: ['bolt'] });
    const bolt = byText('Bolt') as HTMLButtonElement;
    bolt.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
    hud.sync(state);
    expect(bolt.textContent).toContain(t('hud.abil.markedTile', { tap: 'Click' }));
    // A finger on the board (not a HUD button) is the most recent press.
    document.body.dispatchEvent(
      new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }),
    );
    hud.sync(state);
    expect(bolt.textContent).toContain(t('hud.abil.markedTile', { tap: 'Tap' }));
    expect(bolt.textContent).not.toMatch(/Click/); // literal: clickWord's word, written in hud/copy.ts
  });
});

describe('live ability numbers (refine3 #8: Long reach)', () => {
  it('adds Long reach to Bolt, and only to Bolt', () => {
    const none = { upgrades: [] as string[] } as never;
    const long = { upgrades: ['grounded'] } as never;
    expect(liveRange('bolt', none)).toEqual({ min: 1, max: 4 });
    expect(liveRange('bolt', long)).toEqual({ min: 1, max: 6 });
    expect(liveRange('rime', long)).toEqual(liveRange('rime', none));
    const hit = loadContent().abilities.bolt.damage; // change27: from the data
    expect(abilityStat('bolt', long)).toBe(`Hits ${hit} · range 1–6`);
    expect(abilityStat('bolt')).toBe(`Hits ${hit} · range 1–4`);
    expect(liveAbilityWords('bolt', 'Zaps a tile 1 to 4 away', long)).toBe(
      'Zaps a tile 1 to 6 away',
    );
    expect(liveAbilityWords('bolt', 'Needs a Drowned within 4', none)).toBe(
      'Needs a Drowned within 4',
    );
  });
});

// depth24 (D-087): the bonus goal's chip, its calm-turn line, and Tempest's missing Hint.
describe('depth24: bonus chip, intro line, Tempest Hint', () => {
  const withBonus = (bonus: NonNullable<GameState['battle']>['bonus'], calm = false) => {
    const b = structuredClone(state.battle!);
    b.bonus = bonus;
    if (calm) b.calm = true;
    else delete b.calm;
    b.phase = 'player';
    state = { ...state, battle: b };
    make();
  };
  it('pending, done and failed, each in the chip', () => {
    withBonus({ kind: 'fallKill', n: 2, count: 1 });
    const chip = q('[data-testid="bonus-chip"]');
    expect(chip?.hidden).toBe(false);
    expect(chip?.dataset.state).toBe('pending');
    expect(chip?.textContent).toContain('1/2');
    withBonus({ kind: 'fallKill', n: 2, count: 2, done: true });
    expect(q('[data-testid="bonus-chip"]')?.dataset.state).toBe('done');
    withBonus({ kind: 'noHurt', count: 0, failed: true });
    expect(q('[data-testid="bonus-chip"]')?.dataset.state).toBe('failed');
  });
  it('no chip with no bonus; the tutorial battle keeps its chip but not its calm-turn line', () => {
    withBonus(undefined);
    expect(q('[data-testid="bonus-chip"]')?.hidden).toBe(true);
    // fix25a (panel23c #5): battle 1's bonus counts in its result, so the chip shows it.
    withBonus({ kind: 'quick', turn: 3, count: 0 }, true);
    hud.setBonusOff?.(true);
    hud.setHelp('Tap a wright to act');
    const chip = q('[data-testid="bonus-chip"]');
    expect(chip?.hidden).toBe(false);
    expect(chip?.querySelector('.sw-turn__bonuslabel')?.textContent).toBe(
      t('battle.bonus.chip.quick', { n: 3 }),
    );
    expect(q('[data-testid="bonus-intro"]')?.hidden).toBe(true);
  });
  it('fix25a: the pill says its short goal with the count, from copy', () => {
    withBonus({ kind: 'fallKill', n: 2, count: 0 });
    expect(q('[data-testid="bonus-chip"] .sw-turn__bonuslabel')?.textContent).toBe(
      t('battle.bonus.count', { label: t('battle.bonus.chip.fallKill'), count: 0, n: 2 }),
    );
    withBonus({ kind: 'noHurt', count: 0 });
    expect(q('[data-testid="bonus-chip"] .sw-turn__bonuslabel')?.textContent).toBe(
      t('battle.bonus.chip.noHurt'),
    );
  });
  it('fix25a: once the goal is met or missed the calm-turn line stops naming it', () => {
    withBonus({ kind: 'fallKill', n: 1, count: 1, done: true }, true);
    hud.setHelp('Tap a wright to act');
    expect(q('[data-testid="bonus-intro"]')?.hidden).toBe(true);
    withBonus({ kind: 'noHurt', count: 0, failed: true }, true);
    hud.setHelp('Tap a wright to act');
    expect(q('[data-testid="bonus-intro"]')?.hidden).toBe(true);
  });
  it('fix25a: meeting the goal stamps "Bonus ★ earned" once; a miss stamps nothing', () => {
    withBonus({ kind: 'fallKill', n: 1, count: 0 });
    expect(document.querySelector('[data-testid="bonus-earned"]')).toBeNull();
    const b = structuredClone(state.battle!);
    b.bonus = { kind: 'fallKill', n: 1, count: 1, done: true };
    state = { ...state, battle: b };
    hud.sync(state);
    const stamp = document.querySelector('[data-testid="bonus-earned"]');
    expect(stamp?.textContent).toBe(t('battle.bonus.earned'));
    hud.sync(state);
    expect(document.querySelectorAll('[data-testid="bonus-earned"]').length).toBe(1);
    stamp?.remove();
    withBonus({ kind: 'noHurt', count: 0 });
    const f = structuredClone(state.battle!);
    f.bonus = { kind: 'noHurt', count: 0, failed: true };
    state = { ...state, battle: f };
    hud.sync(state);
    expect(document.querySelector('[data-testid="bonus-earned"]')).toBeNull();
    expect(q('[data-testid="bonus-chip"]')?.dataset.state).toBe('failed');
  });
  it('fix26b (panel23d #6): a missed pill says "Missed" in words, not a struck-through ✕', () => {
    withBonus({ kind: 'noHurt', count: 0 });
    const miss = () => q('[data-testid="bonus-chip"] .sw-turn__bonusmiss');
    expect(miss()?.textContent ?? '').toBe('');
    withBonus({ kind: 'noHurt', count: 0, failed: true });
    expect(q('[data-testid="bonus-chip"]')?.dataset.state).toBe('failed');
    expect(miss()?.textContent).toBe(t('battle.bonus.state.failed'));
    expect(q('[data-testid="bonus-chip"] .sw-turn__bonuslabel')?.textContent).toBe(
      t('battle.bonus.chip.noHurt'),
    );
  });
  it('fix26a (#3): the pill opens a card with the whole goal, its progress and the star', () => {
    withBonus({ kind: 'fallKill', n: 2, count: 1 });
    const pill = q<HTMLButtonElement>('[data-testid="bonus-chip"]')!;
    expect(pill.tagName).toBe('BUTTON');
    expect(pill.getAttribute('aria-expanded')).toBe('false');
    expect(q('[data-testid="bonus-card"]')?.hidden).toBe(true);
    pill.click();
    const card = q('[data-testid="bonus-card"]')!;
    expect(card.hidden).toBe(false);
    expect(pill.getAttribute('aria-expanded')).toBe('true');
    expect(card.textContent).toContain(t('battle.bonus.card.title'));
    expect(q('[data-testid="bonus-card-goal"]')?.textContent).toBe(
      t('battle.bonus.goal.fallKill', { n: 2 }),
    );
    expect(q('[data-testid="bonus-card-progress"]')?.textContent).toBe(
      t('battle.bonus.card.progress', { count: 1, n: 2 }),
    );
    expect(q('[data-testid="bonus-card-where"]')?.textContent).toBe(
      t('battle.bonus.card.where.fallKill'),
    );
    // Keyboard: focus is in the card; Escape closes it and gives focus back to the pill.
    expect(card.contains(document.activeElement)).toBe(true);
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(card.hidden).toBe(true);
    expect(document.activeElement).toBe(pill);
    expect(pill.getAttribute('aria-expanded')).toBe('false');
    // A tap elsewhere closes it too; a goal with no count says its state, no chasm line.
    withBonus({ kind: 'quick', turn: state.battle!.turn, count: 0 });
    q<HTMLButtonElement>('[data-testid="bonus-chip"]')!.click();
    expect(q('[data-testid="bonus-card-progress"]')?.textContent).toBe(
      t('battle.bonus.state.pending'),
    );
    expect(q('[data-testid="bonus-card-where"]')?.hidden).toBe(true);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(q('[data-testid="bonus-card"]')?.hidden).toBe(true);
  });
  it('fix26a (#3): the card speaks Spanish under es', async () => {
    const { setActiveLocale } = await import('../content/locale');
    setActiveLocale('es');
    try {
      withBonus({ kind: 'fallKill', n: 1, count: 0 });
      q<HTMLButtonElement>('[data-testid="bonus-chip"]')!.click();
      const card = q('[data-testid="bonus-card"]')!;
      expect(card.getAttribute('aria-label')).toBe('Estrella bonus');
      expect(q('[data-testid="bonus-card-goal"]')?.textContent).toBe(
        'Empuja a un Ahogado a un abismo',
      );
      expect(q('[data-testid="bonus-card-where"]')?.textContent).toMatch(/^Los abismos/);
    } finally {
      setActiveLocale(null);
    }
  });
  it('fix26a (#4): a goal the win itself meets (Win by T3) stamps as the win lands', () => {
    withBonus({ kind: 'quick', turn: state.battle!.turn, count: 0 });
    expect(q('[data-testid="bonus-chip"]')?.dataset.state).toBe('pending');
    const b = structuredClone(state.battle!);
    b.phase = 'won';
    b.result = { outcome: 'won', reason: 'shoreCleared' };
    hud.play([{ type: 'battleWon', reason: 'shoreCleared' }], {
      ...state,
      battle: b,
    });
    expect(document.querySelector('[data-testid="bonus-earned"]')?.textContent).toBe(
      t('battle.bonus.earned'),
    );
    hud.openHeldResult?.();
    // The result's stars: the bonus's own star (the last lit one) is the one marked to shimmer.
    const on = [...document.querySelectorAll<HTMLElement>('.sw-result__star[data-on]')];
    expect(on.length).toBeGreaterThan(1);
    expect(document.querySelectorAll('.sw-result__star[data-bonus]').length).toBe(1);
    expect(on.at(-1)?.hasAttribute('data-bonus')).toBe(true);
  });
  it('the calm turn names the bonus goal after the help line', () => {
    withBonus({ kind: 'multiKill', n: 2, count: 0 }, true);
    hud.setHelp('Tap a wright to act');
    const intro = q('[data-testid="bonus-intro"]');
    expect(intro?.hidden).toBe(false);
    expect(intro?.textContent).toContain('★');
  });
  it('fix25a: the calm line is marked and names itself in full', () => {
    withBonus({ kind: 'multiKill', n: 2, count: 0 }, true);
    hud.setHelp('Tap a wright to act');
    const read = q('.sw-read');
    expect(read?.hasAttribute('data-calm')).toBe(true);
    expect(read?.getAttribute('aria-label')).toContain('Tap a wright to act');
    expect(read?.getAttribute('aria-label')).toContain('★');
  });
  it('Tempest hides the Hint button', () => {
    const hint = () => q<HTMLButtonElement>('.sw-ctl__hint');
    withBonus(undefined);
    expect(hint()?.hidden).toBe(false);
    state.battle!.difficulty = 'tempest';
    make();
    expect(hint()?.hidden).toBe(true);
  });
  it('fix26b (panel23d #4): a small "Tempest" label in the turn slot while Tempest is on', () => {
    const tag = () => q<HTMLElement>('[data-testid="level-tag"]');
    withBonus(undefined);
    expect(tag()?.hidden).toBe(true);
    state.battle!.difficulty = 'tempest';
    make();
    expect(tag()?.hidden).toBe(false);
    expect(tag()?.textContent).toBe(t('difficulty.levels.tempest.name'));
    state.battle!.difficulty = 'calm';
    make();
    expect(tag()?.hidden).toBe(true);
  });
});

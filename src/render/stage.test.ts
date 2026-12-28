// @vitest-environment happy-dom
/**
 * beat9 (critic8 P1): the big words share one stage. The callouts (SUNK!, SAVED!, WREN DOWN) and
 * the turn ribbon ("The Drowned move", "Your turn") never stand on screen together, they go in
 * the order they were asked, and a death's word says how it died.
 */
import { describe, expect, it } from 'vitest';
import type { GameEvent, GameState } from '../rules/types';
import { Floaters, isCallout, type PopKind, STAGE_MIN_SHOW } from './floaters';
import { BoardModel, newTileView, newUnitView } from './model';
import { deathCallout, deathCause, JUICE_WORDS, Playback } from './playback';

const STATE = { battle: null } as unknown as GameState;

function layer() {
  const parent = document.createElement('div');
  const juice = new Floaters(parent, (x, y, h, out) => {
    out.px = 200 + (x - y) * 40;
    out.py = 400 + (x + y) * 22 - h * 36;
    return true;
  });
  return { parent, juice };
}

/** What big words are on screen this frame: callouts shown, and the ribbon if it is up. */
function bigWords(parent: HTMLElement): string[] {
  const out: string[] = [];
  for (const el of parent.querySelectorAll<HTMLElement>('.sw-pop')) {
    if (!el.hidden && isCallout(el.dataset.k as PopKind)) out.push(el.textContent ?? '');
  }
  const r = parent.querySelector<HTMLElement>('.sw-ribbon');
  if (r && !r.hidden) out.push(`ribbon:${r.textContent}`);
  return out;
}

/** Step the layer (and the board) at 60 fps for `secs`; returns every frame's big words. */
function run(
  juice: Floaters,
  parent: HTMLElement,
  secs: number,
  pb?: Playback,
  at?: (t: number) => void,
): { t: number; words: string[] }[] {
  const frames: { t: number; words: string[] }[] = [];
  for (let t = 0; t < secs; t += 1 / 60) {
    at?.(t);
    pb?.update(1 / 60);
    juice.update(1 / 60);
    juice.frame();
    frames.push({ t, words: bigWords(parent) });
  }
  return frames;
}

/** Each big word in the order it first came on screen. */
function firsts(frames: { words: string[] }[]): string[] {
  const seen: string[] = [];
  let prev: string[] = [];
  for (const f of frames) {
    for (const w of f.words) if (!prev.includes(w)) seen.push(w);
    prev = f.words;
  }
  return seen;
}

describe('beat9 stage: one big word at a time', () => {
  it('an enemy turn pile (WREN DOWN, ribbons, SUNK!, SAVED!) never overlaps, and keeps its order', () => {
    const { parent, juice } = layer();
    // The critic's daily turn: WREN DOWN, then THE DROWNED MOVE, a kill, SAVED! and YOUR TURN,
    // all asked inside about a second.
    const asks: [number, () => void][] = [
      [0, () => juice.pop('down', 'WREN DOWN', 1, 1, 1.4, 0)],
      [0.1, () => juice.ribbon('The Drowned move', 'foe', 800)],
      [0.5, () => juice.pop('sunk', 'SUNK!', 3, 2, 1.2, 0)],
      [0.9, () => juice.pop('saved', 'SAVED!', 4, 4, 1.4, 0)],
      [1.0, () => juice.ribbon('Your turn', 'you', 600)],
    ];
    let next = 0;
    const frames = run(juice, parent, 6, undefined, (t) => {
      while (next < asks.length && asks[next]![0] <= t + 1e-9) asks[next++]![1]();
    });
    for (const f of frames)
      expect(f.words.length, `${f.t.toFixed(2)}s ${f.words}`).toBeLessThanOrEqual(1);
    expect(firsts(frames)).toEqual([
      'WREN DOWN',
      'ribbon:The Drowned move',
      'SUNK!',
      'SAVED!',
      'ribbon:Your turn',
    ]);
    // Cut to their fades when others wait, the five read in about four seconds, not seven.
    let last = frames.length - 1;
    while (last > 0 && frames[last]!.words.length === 0) last--;
    expect(frames[last]!.t).toBeLessThan(4.2);
    // Between two big words the stage is clear for at least a frame.
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1]!.words[0];
      const b = frames[i]!.words[0];
      if (a && b) expect(a, `${frames[i]!.t.toFixed(2)}s`).toBe(b);
    }
  });

  it('a big word holds at least STAGE_MIN_SHOW before the next one cuts it', () => {
    const { parent, juice } = layer();
    juice.pop('sunk', 'SUNK!', 1, 1, 1, 0);
    juice.pop('combo', 'COMBO!', 3, 3, 1, 0.05);
    const frames = run(juice, parent, 3);
    const shown = frames.filter((f) => f.words[0] === 'SUNK!').length / 60;
    expect(shown).toBeGreaterThanOrEqual(STAGE_MIN_SHOW);
    expect(firsts(frames)).toEqual(['SUNK!', 'COMBO!']);
  });

  it('a lone big word plays its full life (nothing waits, nothing cuts it)', () => {
    const { parent, juice } = layer();
    juice.pop('saved', 'SAVED!', 1, 1, 1, 0);
    const frames = run(juice, parent, 3);
    const shown = frames.filter((f) => f.words.length > 0).length / 60;
    expect(shown).toBeGreaterThan(1.2);
  });

  it('a newer turn ribbon replaces an older one still waiting', () => {
    const { parent, juice } = layer();
    juice.pop('sunk', 'SUNK!', 1, 1, 1, 0);
    run(juice, parent, 0.1);
    juice.ribbon('The Drowned move', 'foe', 800);
    juice.ribbon('Your turn', 'you', 600);
    const frames = run(juice, parent, 3);
    expect(firsts(frames)).toEqual(['SUNK!', 'ribbon:Your turn']);
  });

  it('small numbers never wait for the stage', () => {
    const { parent, juice } = layer();
    juice.ribbon('The Drowned move', 'foe', 800);
    juice.pop('house', '-1', 2, 2, 1.25, 0.1);
    run(juice, parent, 0.3);
    const num = [...parent.querySelectorAll<HTMLElement>('.sw-pop')].find(
      (el) => el.textContent === '-1',
    );
    expect(num?.hidden).toBe(false);
  });
});

describe('beat9: a death says how it died', () => {
  it('maps the cause to its word', () => {
    expect(deathCause({ fell: false, shattered: false, source: 'bolt' })).toBe('zapped');
    expect(deathCause({ fell: false, shattered: false, source: 'squall' })).toBe('zapped');
    expect(deathCause({ fell: false, shattered: false, source: 'engine' })).toBe('zapped');
    expect(deathCause({ fell: false, shattered: true, source: 'bolt' })).toBe('shattered');
    expect(deathCause({ fell: true, shattered: false, source: 'gust' })).toBe('fell');
    // label10 (critic9 P0): every cause has its own word; only the water sinks.
    expect(deathCause({ fell: false, shattered: false, source: 'bump' })).toBe('smashed');
    expect(deathCause({ fell: false, shattered: false, source: 'rime' })).toBe('frozen');
    expect(deathCause({ fell: false, shattered: false, source: 'gust' })).toBe('blown');
    expect(deathCause({ fell: false, shattered: false, source: 'draft' })).toBe('blown');
    expect(deathCause({ fell: false, shattered: false, source: 'attack' })).toBe('smashed');
    expect(deathCause({ fell: false, shattered: false, source: 'attack', water: true })).toBe(
      'sunk',
    );
    expect(deathCause({ fell: false, shattered: false, source: 'gust', eaten: true })).toBe(
      'swallowed',
    );
    expect(deathCause({ fell: false, shattered: false, source: undefined })).toBe('smashed');
    expect(deathCallout('frozen').word).toBe('FROZEN!');
    expect(deathCallout('blown').word).toBe('BLOWN AWAY!');
    expect(deathCallout('smashed').word).toBe('SMASHED!');
    expect(deathCallout('zapped').word).toBe('SHOCKED!');
    expect(deathCallout('shattered')).toEqual({ kind: 'shatter', word: 'SHATTERED!' });
    expect(deathCallout('fell').word).toBe('FELL!');
    expect(deathCallout('sunk').word).toBe('SUNK!');
  });

  function board() {
    const m = new BoardModel();
    m.w = 4;
    m.h = 4;
    for (let i = 0; i < 16; i++) m.tiles.push(newTileView());
    m.tiles[3 * 4 + 3]!.kind = 'house';
    const beetle = newUnitView('d1');
    beetle.def = 'beetle';
    beetle.x = 1;
    beetle.y = 1;
    m.units.push(beetle);
    m.byId.set('d1', beetle);
    const { parent, juice } = layer();
    const pb = new Playback(m);
    pb.juice = juice;
    return { m, pb, juice, parent };
  }

  const kill = (source: string, mods: string[] = []): GameEvent[] =>
    [
      {
        type: 'damage',
        unit: 'd1',
        at: { x: 1, y: 1 },
        source,
        base: 2,
        amount: 2,
        hpBefore: 2,
        hpAfter: 0,
        mods,
      },
      { type: 'death', unit: 'd1', at: { x: 1, y: 1 }, side: 'drowned', def: 'beetle' },
    ] as GameEvent[];

  const words = (parent: HTMLElement) =>
    [...parent.querySelectorAll('.sw-pop > span')].map((e) => e.textContent);

  it('a shattering kill says SHATTERED! alone (no SHATTER! +2 heaped on it)', () => {
    const { pb, juice, parent } = board();
    pb.play(kill('rime', ['shatter']), STATE);
    run(juice, parent, 1.5, pb);
    expect(words(parent)).toContain('SHATTERED!');
    expect(words(parent)).not.toContain(JUICE_WORDS.shatter);
    expect(words(parent)).not.toContain('SUNK!');
  });

  it('a gust kill on land is BLOWN AWAY!, never SUNK! (label10)', () => {
    const { pb, juice, parent } = board();
    pb.play(kill('gust'), STATE);
    run(juice, parent, 1.5, pb);
    expect(words(parent)).toContain('BLOWN AWAY!');
    expect(words(parent)).not.toContain('SUNK!');
  });

  it('boss18: a jam says DIG STOPPED! as it lands, and the skipped dig says STUCK! NO DIG', () => {
    const { m, pb, juice, parent } = board();
    const u = m.byId.get('d1')!;
    pb.play([{ type: 'mired', unit: 'd1', at: { x: 1, y: 1 } }] as GameEvent[], STATE);
    expect(u.mired).toBe(true);
    run(juice, parent, 0.5, pb);
    expect(words(parent)).toContain(JUICE_WORDS.digStopped);
    pb.play([{ type: 'attackSkipped', unit: 'd1', reason: 'mired' }] as GameEvent[], STATE);
    run(juice, parent, 0.5, pb);
    expect(words(parent)).toContain(JUICE_WORDS.stuck);
  });

  it('boss18: a frozen Drowned skipping its blow gets no STUCK! word (that is for the jam)', () => {
    const { pb, juice, parent } = board();
    pb.play([{ type: 'attackSkipped', unit: 'd1', reason: 'frozen' }] as GameEvent[], STATE);
    run(juice, parent, 0.5, pb);
    expect(words(parent)).not.toContain(JUICE_WORDS.stuck);
  });

  it('a house hit pops its loss big and red over the house', () => {
    const { pb, juice, parent } = board();
    pb.play(
      [
        { type: 'houseHit', at: { x: 3, y: 3 }, cause: 'attack', glassBefore: 5, glassAfter: 4 },
      ] as GameEvent[],
      STATE,
    );
    run(juice, parent, 0.3, pb);
    const el = [...parent.querySelectorAll<HTMLElement>('.sw-pop')].find(
      (e) => e.textContent === '-1 \u2665',
    );
    expect(el?.dataset.k).toBe('house');
    expect(el?.hidden).toBe(false);
  });
});

import { intensityGains } from '@thunderclap-engine/engine/audio';
import { describe, expect, it } from 'vitest';
import type { GameEvent, GameState } from '../rules/types';
import {
  beatSec,
  bossThemeAhead,
  LEVEL,
  loopSec,
  melodyNotes,
  patternRand,
  planPhrase,
  regionTheme,
  STINGER_NOTES,
  STINGERS,
  stingersFor,
  THEME_IDS,
  THEMES,
  TIER_RANGES,
  TIERS,
  type Tier,
  tensionLevel,
  themeFor,
  tierGains,
  tierOf,
} from './score';

const battle = (o: Record<string, unknown> = {}) => ({
  regionId: 'reedwater',
  kind: 'battle',
  phase: 'player',
  glass: 7,
  units: [] as { def: string }[],
  ...o,
});
const gs = (b: Record<string, unknown> | null, run: Record<string, unknown> | null = null) =>
  ({ version: 1, run, battle: b }) as unknown as GameState;

describe('themes', () => {
  it('are distinct: mode, tempo or meter, and melody voice differ between every region', () => {
    const regions = ['reedwater', 'gale-cliffs', 'rime-fens', 'drowned-bay'] as const;
    const seen = new Set<string>();
    const voices = new Set<string>();
    for (const r of regions) {
      const t = THEMES[r];
      seen.add(`${t.mode.join()}|${t.bpm}|${t.beatsPerBar}`);
      voices.add(t.melodyVoice);
    }
    expect(seen.size).toBe(4);
    expect(voices.size).toBe(4);
  });

  it('every stem note fits inside its loop, at a sane pitch and level', () => {
    for (const id of THEME_IDS) {
      const t = THEMES[id];
      const beats = t.bars * t.beatsPerBar;
      for (const notes of [t.bed, ...Object.values(t.tiers)]) {
        expect(notes!.length, id).toBeGreaterThan(0);
        for (const n of notes!) {
          expect(n.beat, id).toBeGreaterThanOrEqual(0);
          expect(n.beat, id).toBeLessThan(beats);
          // A note may ring over the loop point (the overhang folds onto the head), but no
          // note is longer than the loop.
          expect(n.beats, id).toBeLessThanOrEqual(beats);
          expect(n.beats, id).toBeGreaterThan(0);
          expect(n.gain, id).toBeGreaterThan(0);
          expect(n.gain, id).toBeLessThanOrEqual(1);
          expect(Math.abs(n.pan), id).toBeLessThanOrEqual(1);
          expect(n.midi, id).toBeGreaterThanOrEqual(0);
          expect(n.midi, id).toBeLessThanOrEqual(96);
        }
      }
    }
  });

  it('battle themes have all three tiers; the title has one', () => {
    for (const id of THEME_IDS) {
      const tiers = Object.keys(THEMES[id].tiers);
      expect(tiers, id).toEqual(id === 'title' ? ['calm'] : ['calm', 'act', 'dire']);
    }
  });

  it('loops last a whole number of bars, 8 to 20 seconds', () => {
    for (const id of THEME_IDS) {
      const t = THEMES[id];
      expect(loopSec(t) / (t.beatsPerBar * beatSec(t))).toBe(t.bars);
      expect(loopSec(t), id).toBeGreaterThanOrEqual(8);
      expect(loopSec(t), id).toBeLessThanOrEqual(20);
    }
  });

  it('the Maelstrom and the Engine share a grid, so the boss phase changes on the bar', () => {
    const a = THEMES.maelstrom;
    const b = THEMES.engine;
    expect([a.bpm, a.beatsPerBar]).toEqual([b.bpm, b.beatsPerBar]);
  });

  it('each region boss shares its region grid and key, so the boss theme lands on the bar', () => {
    const pairs = [
      ['dredger', 'reedwater'],
      ['anchor', 'gale-cliffs'],
      ['choir', 'rime-fens'],
    ] as const;
    for (const [boss, region] of pairs) {
      const a = THEMES[boss];
      const b = THEMES[region];
      expect([a.bpm, a.beatsPerBar, a.root, a.mode], boss).toEqual([
        b.bpm,
        b.beatsPerBar,
        b.root,
        b.mode,
      ]);
      // A boss treatment, not a copy: its stems differ.
      expect(JSON.stringify(a.tiers.act), boss).not.toBe(JSON.stringify(b.tiers.act));
    }
  });

  it('the Choir sings: formant voices in its stems and its melody', () => {
    const t = THEMES.choir;
    const voices = new Set(
      [...t.bed, ...(t.tiers.act ?? []), ...(t.tiers.dire ?? [])].map((n) => n.voice),
    );
    expect(voices.has('hum')).toBe(true);
    expect(voices.has('choir')).toBe(true);
    expect(t.melodyVoice).toBe('choir');
  });

  it('patterns are deterministic', () => {
    const a = patternRand(42);
    const b = patternRand(42);
    for (let i = 0; i < 50; i++) expect(a()).toBe(b());
    // Themes are data built once: rebuilding gives the same notes.
    expect(JSON.stringify(THEMES.reedwater.tiers)).toBe(JSON.stringify(THEMES.reedwater.tiers));
  });
});

describe('melody', () => {
  it('every planned note is in the theme note bank, in time order, on the bar', () => {
    for (const id of THEME_IDS) {
      const t = THEMES[id];
      const bank = new Set(melodyNotes(t));
      const r = patternRand(7);
      for (let i = 0; i < 300; i++) {
        const level = (i % 3) / 2;
        const p = planPhrase(t, r, level);
        expect(p.notes.length).toBeGreaterThan(0);
        expect(p.notes[0]!.beat).toBe(0);
        for (let j = 0; j < p.notes.length; j++) {
          const n = p.notes[j]!;
          expect(bank.has(n.midi), `${id} ${n.midi}`).toBe(true);
          if (j) expect(n.beat).toBeGreaterThan(p.notes[j - 1]!.beat);
          expect(n.gain).toBeGreaterThan(0);
          expect(n.gain).toBeLessThanOrEqual(1);
        }
        const last = p.notes.at(-1)!;
        expect(last.beat + last.beats).toBeLessThanOrEqual(p.bars * t.beatsPerBar + 1e-9);
        expect(p.rest).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('is deterministic for a seed', () => {
    const a = planPhrase(THEMES['rime-fens'], patternRand(3), 0.6);
    const b = planPhrase(THEMES['rime-fens'], patternRand(3), 0.6);
    expect(a).toEqual(b);
  });

  it('rests shorten as tension rises', () => {
    for (const id of THEME_IDS) {
      const t = THEMES[id];
      let calm = 0;
      let dire = 0;
      const r1 = patternRand(11);
      const r2 = patternRand(11);
      for (let i = 0; i < 200; i++) {
        calm += planPhrase(t, r1, 0).rest;
        dire += planPhrase(t, r2, 1).rest;
      }
      expect(dire, id).toBeLessThan(calm);
    }
  });

  it('motifs come home to the theme root', () => {
    for (const id of THEME_IDS) {
      for (const m of THEMES[id].motifs) expect(m.at(-1)![0] % 7, id).toBe(0);
    }
  });
});

describe('layer selection', () => {
  it('tier gains match the engine crossfade and sum to 1', () => {
    const out: Record<Tier, number> = { calm: 0, act: 0, dire: 0 };
    const ranges = TIERS.map((t) => TIER_RANGES[t]);
    const eng: number[] = [];
    for (let x = 0; x <= 1.0001; x += 0.025) {
      tierGains(x, out);
      intensityGains(ranges, x, eng);
      expect(out.calm + out.act + out.dire).toBeCloseTo(1, 9);
      expect([out.calm, out.act, out.dire].map((v) => +v.toFixed(9))).toEqual(
        eng.map((v) => +v.toFixed(9)),
      );
    }
  });

  it('each situation level sits fully in its tier', () => {
    const out: Record<Tier, number> = { calm: 0, act: 0, dire: 0 };
    expect(tierGains(LEVEL.calm, out).calm).toBe(1);
    expect(tierGains(LEVEL.act, out).act).toBe(1);
    expect(tierGains(LEVEL.dire, out).dire).toBe(1);
    expect(tierOf(LEVEL.calm)).toBe('calm');
    expect(tierOf(LEVEL.act)).toBe('act');
    expect(tierOf(LEVEL.dire)).toBe('dire');
    expect(tierOf(LEVEL.bossFloor)).toBe('act');
  });

  it('tension: calm planning, the Drowned act, low glass', () => {
    const base = { drownedActing: false, glass: 7, boss: false, manual: 0 };
    expect(tensionLevel(base)).toBe(LEVEL.calm);
    expect(tensionLevel({ ...base, drownedActing: true })).toBe(LEVEL.act);
    expect(tensionLevel({ ...base, glass: 2 })).toBe(LEVEL.dire);
    expect(tensionLevel({ ...base, glass: 2, drownedActing: true })).toBe(LEVEL.dire);
    expect(tensionLevel({ ...base, glass: 3 })).toBe(LEVEL.calm);
    expect(tensionLevel({ ...base, boss: true })).toBe(LEVEL.bossFloor);
    expect(tensionLevel({ ...base, manual: 0.3 })).toBe(0.3);
    expect(tensionLevel({ ...base, manual: 5 })).toBe(1);
  });

  it('themeFor: region, boss by unit, nothing when the battle is over', () => {
    expect(themeFor(gs(null))).toBeNull();
    expect(themeFor(gs(battle()))).toBe('reedwater');
    expect(themeFor(gs(battle({ regionId: 'rime-fens' })))).toBe('rime-fens');
    expect(themeFor(gs(battle({ regionId: 'gale-cliffs' })))).toBe('gale-cliffs');
    expect(themeFor(gs(battle({ regionId: 'drowned-bay' })))).toBe('drowned-bay');
    expect(themeFor(gs(battle({ kind: 'boss', units: [{ def: 'maelstrom' }] })))).toBe('maelstrom');
    expect(themeFor(gs(battle({ kind: 'boss', units: [{ def: 'engine' }] })))).toBe('engine');
    const boss = (def: string, regionId: string) =>
      themeFor(gs(battle({ kind: 'boss', regionId, units: [{ def: 'drowned' }, { def }] })));
    expect(boss('dredger', 'reedwater')).toBe('dredger');
    expect(boss('anchor', 'gale-cliffs')).toBe('anchor');
    expect(boss('singer', 'rime-fens')).toBe('choir');
    expect(themeFor(gs(battle({ phase: 'won' })))).toBeNull();
    expect(themeFor(gs(battle({ phase: 'lost' })))).toBeNull();
    expect(regionTheme(null)).toBe('reedwater');
  });

  it('bossThemeAhead: the boss theme once the battle before the boss is won', () => {
    const run = (region: string, battleIndex: number, maps: number) => ({
      region,
      battleIndex,
      regionMaps: { [region]: Array.from({ length: maps }, (_, i) => `m${i}`) },
    });
    // Reedwater: two battles, then the Dredger at index 2.
    expect(bossThemeAhead(gs(battle({ phase: 'won' }), run('reedwater', 1, 3)))).toBe('dredger');
    // On the reward screen (no battle), the same.
    expect(bossThemeAhead(gs(null, run('reedwater', 1, 3)))).toBe('dredger');
    expect(bossThemeAhead(gs(null, run('gale-cliffs', 1, 3)))).toBe('anchor');
    expect(bossThemeAhead(gs(null, run('rime-fens', 2, 4)))).toBe('choir');
    // Not while the battle is still on, not earlier in the region, not in the boss battle.
    expect(bossThemeAhead(gs(battle(), run('reedwater', 1, 3)))).toBeNull();
    expect(bossThemeAhead(gs(null, run('reedwater', 0, 3)))).toBeNull();
    expect(bossThemeAhead(gs(null, run('reedwater', 2, 3)))).toBeNull();
    // The Drowned Bay opens on its boss: nothing to prepare ahead (the battle asks for it).
    expect(bossThemeAhead(gs(null, run('drowned-bay', 0, 1)))).toBeNull();
    expect(bossThemeAhead(gs(null, null))).toBeNull();
    expect(regionTheme('nowhere' as never)).toBe('reedwater');
  });
});

describe('stingers', () => {
  const won: GameEvent = { type: 'battleWon' } as GameEvent;
  const lost: GameEvent = { type: 'battleLost' } as GameEvent;
  const mend = { type: 'glassRestored', glassBefore: 4, glassAfter: 5 } as unknown as GameEvent;
  const noMend = { type: 'glassRestored', glassBefore: 7, glassAfter: 7 } as unknown as GameEvent;
  const upgrade = { type: 'upgradePicked' } as unknown as GameEvent;
  const names = (e: GameEvent[], s: GameState) => stingersFor(e, s).map((p) => p.name);

  it('maps every result to its stinger', () => {
    const run = { stage: 'battle', region: 'reedwater' };
    expect(names([won], gs(battle()))).toEqual(['battleWon']);
    expect(names([lost], gs(battle()))).toEqual(['battleLost']);
    expect(names([won], gs(battle(), run))).toEqual(['battleWon']);
    expect(names([won], gs(battle({ kind: 'final' }), run))).toEqual(['runWon']);
    expect(names([won], gs(battle(), { ...run, stage: 'won' }))).toEqual(['runWon']);
    expect(names([lost], gs(battle(), { ...run, stage: 'lost' }))).toEqual(['runLost']);
    expect(names([upgrade], gs(null, run))).toEqual(['upgradeChosen']);
    expect(names([mend], gs(null, run))).toEqual(['glassMended']);
    expect(names([noMend], gs(null, run))).toEqual([]);
    expect(names([], gs(battle()))).toEqual([]);
  });

  it('enter after the sfx, and a mended glass waits for the win', () => {
    const s = stingersFor([won, mend], gs(battle(), { stage: 'battle' }));
    expect(s.map((p) => p.name)).toEqual(['battleWon', 'glassMended']);
    expect(s[0]!.delay).toBeGreaterThanOrEqual(0.5);
    expect(s[1]!.delay).toBeGreaterThan(s[0]!.delay + 1.5);
  });

  it('every stinger has notes', () => {
    for (const n of STINGERS) expect(STINGER_NOTES[n].length, n).toBeGreaterThan(2);
  });
});

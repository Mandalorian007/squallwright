// @vitest-environment happy-dom

// Intro cards over the real campaign (teach5, harden5 #2): every Drowned, boss and weather gets
// its card the first time it is on the board or active, one card per player turn, the most
// urgent first, and never a turn with no card while one is due.

import { createSaveStore, MemoryStorage } from '@thunderclap-engine/engine/save';
import { afterEach, describe, expect, it } from 'vitest';
import { FIRST_MAP, loadContent, setupForMap } from '../content';
import { chooseBotAction } from '../game/controller/bot';
import { createRules, GLASS_MAX } from '../rules';
import { createRng } from '../rules/rng';
import type { GameState } from '../rules/types';
import {
  createIntros,
  type IntroRecord,
  introCopy,
  introStoreOptions,
  introsDue,
} from '../ui/intro-card';

const content = loadContent();
const rules = createRules(content);

const store = () =>
  createSaveStore<IntroRecord>(
    introStoreOptions({ storage: new MemoryStorage(), debounceMs: 0, autoFlush: false }),
  );

const weatherOf = (s: GameState) => s.battle?.almanac.current?.kind ?? null;
/** Is `kind` on the board (a live Drowned) or the weather that is on now? */
const present = (kind: string, s: GameState) =>
  kind.startsWith('weather:')
    ? `weather:${weatherOf(s)}` === kind
    : (s.battle?.units ?? []).some((u) => u.def === kind && u.hp > 0);

interface Shown {
  map: string;
  turn: number;
  kind: string;
}

/** Play `maps` in order on one profile, closing each card at once; returns every card shown. */
function campaign(maps: string[], seed: string) {
  const st = store();
  const seen = new Set<string>();
  const shown: Shown[] = [];
  const rng = createRng(`intro-campaign/${seed}`);
  for (const map of maps) {
    const intros = createIntros({ doc: document, store: st });
    let s: GameState = rules.autoDeploy({
      version: 1,
      run: null,
      battle: rules.newBattle(
        setupForMap(content, map, { seed: `${seed}/${map}`, glassMax: GLASS_MAX }),
      ),
    });
    let turn = -1;
    const look = () => {
      intros.check(s);
      const el = document.querySelector<HTMLElement>('[data-testid="intro-card"]');
      if (!el) return;
      const kind = el.dataset.kind!;
      const t = s.battle!.turn;
      expect(present(kind, s), `${map} T${t}: ${kind} is not on the board`).toBe(true);
      expect(
        shown.filter((x) => x.map === map && x.turn === t).map((x) => x.kind),
        `${map} T${t}: a second card (${kind})`,
      ).toEqual([]);
      shown.push({ map, turn: t, kind });
      seen.add(kind);
      el.click();
    };
    for (let step = 0; step < 300 && s.battle?.phase === 'player'; step++) {
      const b = s.battle;
      if (b.turn !== turn) {
        turn = b.turn;
        const due = introsDue(s, seen);
        look();
        const here = shown.filter((x) => x.map === map && x.turn === turn);
        // Something new is on the board: this turn teaches one of them, never none.
        if (due.length)
          expect(here.length, `${map} T${turn}: ${due.join(', ')} due, no card`).toBe(1);
        // A new boss opens the fight with its own card.
        const boss = due.find((k) => introCopy(k)?.boss);
        if (boss) expect(here[0]?.kind, `${map} T${turn}`).toBe(boss);
      }
      const a = chooseBotAction(rules, s, rng, { undoChance: 0, rewindChance: 0 });
      if (!a) break;
      s = rules.applyAction(s, a).state;
      if (s.battle?.phase === 'player') look();
    }
    // Won or lost: nothing shows over the result.
    intros.check(s);
    expect(document.querySelector('[data-testid="intro-card"]')).toBeNull();
    intros.dispose();
  }
  return shown;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('intro cards over the campaign (harden5 #2)', () => {
  const regions = content.regions;
  const pool = (id: string) => regions[id]!.mapPool;
  const boss = (id: string) => regions[id]!.bossMap;

  it('teaches every kind in the battle it first appears, one card a turn, on every route', () => {
    const routes: string[][] = [];
    for (let i = 0; i < 5; i++) {
      const [x, y] = i % 2 ? ['rime-fens', 'gale-cliffs'] : ['gale-cliffs', 'rime-fens'];
      routes.push([
        i === 0 ? FIRST_MAP : pool('reedwater')[i % pool('reedwater').length]!,
        boss('reedwater'),
        pool(x)[i % pool(x).length]!,
        boss(x),
        pool(y)[i % pool(y).length]!,
        boss(y),
        boss('drowned-bay'),
      ]);
    }
    const all = new Set<string>();
    for (const [i, maps] of routes.entries()) {
      const shown = campaign(maps, `r${i}`);
      for (const x of shown) all.add(x.kind);
      // The first fight teaches on turn 1.
      expect(shown[0], maps[0]).toMatchObject({ map: maps[0], turn: 1 });
    }
    // Every boss of the campaign gets its card.
    for (const id of ['reedwater', 'gale-cliffs', 'rime-fens', 'drowned-bay']) {
      const def = content.maps[boss(id)]!.units.find((u) => introCopy(u.def)?.boss)?.def;
      if (def) expect(all, def).toContain(def);
    }
  });

  it('the first battle teaches the beetle there, not a battle later (critic2, harden5 #2)', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const shown = campaign([FIRST_MAP, boss('reedwater')], seed);
      expect(shown.find((x) => x.kind === 'beetle')?.map, seed).toBe(FIRST_MAP);
    }
  });

  it('every map, played first on a fresh profile, follows the same rules', () => {
    for (const map of Object.keys(content.maps)) {
      if (content.maps[map]!.dev) continue;
      campaign([map], `solo/${map}`);
    }
  });
});

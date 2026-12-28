import { describe, expect, test } from 'vitest';
import { ContentError, loadContent, rawContent, validateContent } from './index';
import type { RawContent } from './types';

// biome-ignore lint/suspicious/noExplicitAny: tests poke at raw JSON on purpose
type Any = any;

/** A fresh deep copy of the shipped raw content, with typed-as-any handles for mutation. */
function fresh(): RawContent & { u: Any; a: Any; up: Any; r: Any; t: Any; m: (id: string) => Any } {
  const raw = structuredClone(rawContent());
  return Object.assign(raw, {
    u: raw.units as Any,
    a: raw.abilities as Any,
    up: raw.upgrades as Any,
    r: raw.regions as Any,
    t: raw.text as Any,
    m: (id: string): Any => raw.maps.find((f) => (f.data as Any).id === id)?.data,
  });
}

/** Apply `edit` to a fresh copy and return the validator's issues (empty if it passed). */
function issuesAfter(edit: (c: ReturnType<typeof fresh>) => void): string[] {
  const c = fresh();
  edit(c);
  try {
    validateContent(c);
    return [];
  } catch (e) {
    if (!(e instanceof ContentError)) throw e;
    return [...e.issues];
  }
}

function expectIssue(edit: (c: ReturnType<typeof fresh>) => void, match: RegExp): void {
  const issues = issuesAfter(edit);
  expect(issues.length, 'the edit should make the content invalid').toBeGreaterThan(0);
  expect(
    issues.some((i) => match.test(i)),
    `no issue matched ${match}:\n${issues.join('\n')}`,
  ).toBe(true);
}

describe('the shipped content', () => {
  test('validates', () => {
    expect(() => validateContent(rawContent())).not.toThrow();
  });

  test('loadContent returns one cached pack', () => {
    expect(loadContent()).toBe(loadContent());
  });

  test('the validator does not mutate its input', () => {
    const raw = rawContent();
    const before = JSON.stringify(raw);
    validateContent(raw);
    expect(JSON.stringify(raw)).toBe(before);
  });

  test('one ContentError lists every problem, each with its path', () => {
    const issues = issuesAfter((c) => {
      c.u.beetle.hp = 0;
      c.m('millrace').rows[0] = 'gggggggx';
    });
    expect(issues.length).toBeGreaterThanOrEqual(2);
    expect(issues.some((i) => i.startsWith('units.beetle.hp:'))).toBe(true);
    expect(issues.some((i) => i.startsWith('maps/reedwater/millrace.json.rows[0]:'))).toBe(true);
    try {
      validateContent(Object.assign(fresh(), { units: 3 }));
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ContentError);
      expect((e as Error).message).toMatch(/Content is invalid/);
    }
  });
});

describe('units', () => {
  test('unknown fields are errors (typos fail loudly)', () => {
    expectIssue((c) => {
      c.u.siphon.flyer = true;
    }, /units\.siphon\.flyer: is not a known field/);
  });
  test('missing fields are errors', () => {
    expectIssue((c) => {
      delete c.u.beetle.armor;
    }, /units\.beetle\.armor: is missing/);
  });
  test('looksLike names another Drowned with its own model (change27)', () => {
    // Test-only units, so a real variant in units.json never collides with these cases.
    const probe = (
      c: Parameters<Parameters<typeof issuesAfter>[0]>[0],
      id: string,
      like: string,
    ) => {
      c.u[id] = { ...structuredClone(c.u.beetle), id, looksLike: like };
      c.t.units[id] = structuredClone(c.t.units.beetle);
    };
    expectIssue(
      (c) => probe(c, 'probe', 'no-such-unit'),
      /units\.probe\.looksLike: must name another Drowned/,
    );
    expectIssue(
      (c) => probe(c, 'probe', 'wren'),
      /units\.probe\.looksLike: must name another Drowned/,
    );
    expectIssue((c) => {
      probe(c, 'probe2', 'beetle');
      probe(c, 'probe', 'probe2');
    }, /units\.probe\.looksLike: must name another Drowned/);
    expect(issuesAfter((c) => probe(c, 'probe', 'spitter'))).toEqual([]);
  });
  test('id matches its key', () => {
    expectIssue((c) => {
      c.u.beetle.id = 'bettle';
    }, /units\.beetle\.id: must match/);
  });
  test('hp is positive, move and armor are not negative', () => {
    expectIssue((c) => {
      c.u.beetle.hp = 0;
    }, /units\.beetle\.hp/);
    expectIssue((c) => {
      c.u.beetle.move = -1;
    }, /units\.beetle\.move/);
    expectIssue((c) => {
      c.u.beetle.armor = 0.5;
    }, /units\.beetle\.armor: must be a whole number/);
  });
  test('side and size are legal', () => {
    expectIssue((c) => {
      c.u.beetle.side = 'enemy';
    }, /units\.beetle\.side/);
    expectIssue((c) => {
      c.u.beetle.size = 3;
    }, /units\.beetle\.size/);
  });
  test('flags are booleans', () => {
    expectIssue((c) => {
      c.u.shellback.braced = 'yes';
    }, /units\.shellback\.braced/);
  });
  test('every wright exists and is a wright', () => {
    expectIssue((c) => {
      delete c.u.hesper;
    }, /units\.hesper: is missing/);
    expectIssue((c) => {
      c.u.osric.side = 'drowned';
    }, /units\.osric\.side: must be "wright"/);
  });
  test('no fourth wright', () => {
    expectIssue((c) => {
      c.u.gale = { ...c.u.osric, id: 'gale', abilities: [] };
    }, /units\.gale: is a wright but not one of/);
  });
  test('wrights act through abilities, never attacks', () => {
    expectIssue((c) => {
      c.u.wren.attack = { kind: 'melee', damage: 1 };
    }, /units\.wren\.attack: wrights act/);
    expectIssue((c) => {
      c.u.wren.abilities = [];
    }, /units\.wren\.abilities: a wright needs/);
  });
  test('Drowned attack and have no abilities', () => {
    expectIssue((c) => {
      c.u.beetle.attack = { kind: 'none' };
    }, /units\.beetle\.attack: every Drowned attacks/);
    expectIssue((c) => {
      c.u.beetle.abilities = ['bolt'];
    }, /units\.beetle\.abilities: only wrights/);
  });
  test('attack shapes are checked per kind', () => {
    expectIssue((c) => {
      c.u.beetle.attack = { kind: 'bite', damage: 1 };
    }, /units\.beetle\.attack\.kind/);
    expectIssue((c) => {
      c.u.spitter.attack.minRange = 5;
    }, /units\.spitter\.attack\.minRange: must not be more than maxRange/);
    expectIssue((c) => {
      c.u.beetle.attack.damage = 0;
    }, /units\.beetle\.attack\.damage/);
    expectIssue((c) => {
      c.u.tidecaller.attack.size = 3;
    }, /units\.tidecaller\.attack\.size/);
    expectIssue((c) => {
      c.u.beetle.attack.reach = 2;
    }, /units\.beetle\.attack\.reach: is not a known field/);
  });
  test('only bosses are size 2', () => {
    expectIssue((c) => {
      c.u.shellback.size = 2;
    }, /units\.shellback\.size: only bosses/);
  });
  test('next phases resolve to a boss of the same size', () => {
    expectIssue((c) => {
      c.u.maelstrom.nextPhase = 'kraken';
    }, /units\.maelstrom\.nextPhase: "kraken" is not a unit/);
    expectIssue((c) => {
      c.u.maelstrom.nextPhase = 'beetle';
    }, /units\.maelstrom\.nextPhase: "beetle" must be a boss/);
    expectIssue((c) => {
      c.u.beetle.nextPhase = 'engine';
    }, /units\.beetle\.nextPhase: only bosses/);
    expectIssue((c) => {
      c.u.maelstrom.nextPhase = 'maelstrom';
    }, /cannot be the unit itself/);
  });
  test('a unit ability must exist and belong to that wright', () => {
    expectIssue((c) => {
      c.u.wren.abilities.push('blink');
    }, /units\.wren\.abilities\[1\]: "blink" is not an ability/);
    expectIssue((c) => {
      c.u.wren.abilities.push('rime');
    }, /units\.wren\.abilities\[1\]: "rime" belongs to hesper/);
  });
});

describe('abilities', () => {
  test('all four exist and no others', () => {
    expectIssue((c) => {
      delete c.a.draft;
    }, /abilities\.draft: is missing/);
    expectIssue((c) => {
      c.a.blink = { ...c.a.bolt, id: 'blink' };
    }, /abilities\.blink: must be one of/);
  });
  test('each names a real wright that lists it', () => {
    expectIssue((c) => {
      c.a.rime.wright = 'wren';
    }, /abilities\.rime\.wright: wren does not list "rime"/);
    expectIssue((c) => {
      c.a.rime.wright = 'mira';
    }, /abilities\.rime\.wright: must be one of/);
  });
  test('ranges are sane', () => {
    expectIssue((c) => {
      c.a.draft.minRange = 5;
    }, /abilities\.draft\.minRange: must not be more than maxRange/);
    expectIssue((c) => {
      c.a.bolt.maxRange = 9;
    }, /abilities\.bolt\.maxRange/);
    expectIssue((c) => {
      c.a.gust.size = 0;
    }, /abilities\.gust\.size/);
  });
  test('Bolt deals damage', () => {
    expectIssue((c) => {
      c.a.bolt.damage = 0;
    }, /abilities\.bolt\.damage: Bolt must deal damage/);
  });
  test('copy is sentence case, short and plain', () => {
    expectIssue((c) => {
      c.a.bolt.text = 'strike a tile.';
    }, /abilities\.bolt\.text: must start with a capital/);
    expectIssue((c) => {
      c.a.bolt.text = 'Strike a tile';
    }, /abilities\.bolt\.text: must end with a full stop/);
    expectIssue((c) => {
      c.a.bolt.text = `${'Strike a tile. '.repeat(12)}Done.`;
    }, /abilities\.bolt\.text: is \d+ characters/);
    expectIssue((c) => {
      c.a.bolt.text = 'Strike a tile — hard.';
    }, /abilities\.bolt\.text: uses a dash/);
    expectIssue((c) => {
      c.a.bolt.name = 'bolt';
    }, /abilities\.bolt\.name: must start with a capital/);
  });
});

describe('upgrades', () => {
  test('all six exist and no others', () => {
    expectIssue((c) => {
      delete c.up.glacier;
    }, /upgrades\.glacier: is missing/);
    expectIssue((c) => {
      c.up.thunder = { id: 'thunder', wright: 'wren', name: 'Thunder', text: 'Loud.' };
    }, /upgrades\.thunder: must be one of/);
  });
  test('two per wright', () => {
    expectIssue((c) => {
      c.up.splinter.wright = 'wren';
    }, /wren must have exactly 2 upgrades \(has 3\)/);
  });
  test('copy is checked', () => {
    expectIssue((c) => {
      c.up.arc.text = '';
    }, /upgrades\.arc\.text: must be a non-empty string/);
  });
});

describe('maps', () => {
  const M = 'maps/reedwater/millrace.json';
  test('ids are unique', () => {
    expectIssue((c) => {
      c.m('reedbeds').id = 'millrace';
    }, /\.id: "millrace" is used by another map/);
  });
  test('each file lives at maps/<region>/<id>.json', () => {
    expectIssue((c) => {
      c.maps[0]!.path = 'reedwater/mill.json';
    }, /must live at maps\/reedwater\/millrace\.json/);
  });
  test('8 rows of 8 legal tile codes', () => {
    expectIssue(
      (c) => {
        c.m('millrace').rows.pop();
      },
      new RegExp(`${M}\\.rows: must have 8 rows`),
    );
    expectIssue((c) => {
      c.m('millrace').rows[2] = 'gwwhwgggg';
    }, /rows\[2\]: must be 8 tiles wide/);
    expectIssue((c) => {
      c.m('millrace').rows[0] = 'ggggmggg';
    }, /rows\[0\]: has "m" at x=4/);
  });
  test('2 to 5 houses', () => {
    expectIssue((c) => {
      c.m('millrace').rows[6] = 'gggggggc';
    }, /has 1 houses; a map needs 2–5/);
    expectIssue((c) => {
      c.m('millrace').rows[0] = 'hhhhgggg';
    }, /has 6 houses/);
  });
  test('deploy: 3+ distinct walkable tiles on the board', () => {
    expectIssue((c) => {
      c.m('millrace').deploy = c.m('millrace').deploy.slice(0, 2);
    }, /deploy: must have at least 3 entries/);
    expectIssue((c) => {
      c.m('millrace').deploy[0] = { x: 3, y: 1 };
    }, /deploy\[0\]: \(3,1\) is "r"/);
    expectIssue((c) => {
      c.m('millrace').deploy[1] = { ...c.m('millrace').deploy[0] };
    }, /deploy\[1\]: \(2,5\) is listed twice/);
    expectIssue((c) => {
      c.m('millrace').deploy[0] = { x: 8, y: 0 };
    }, /deploy\[0\]\.x: must be 0–7/);
  });
  test('spawn tiles are ground or wet ground, and not deploy tiles', () => {
    expectIssue((c) => {
      c.m('millrace').spawnZone.push({ x: 2, y: 3 });
    }, /spawnZone\[6\]: \(2,3\) is "w"; the Drowned surface only on gd/);
    expectIssue((c) => {
      c.m('millrace').spawnZone.push({ x: 7, y: 6 });
    }, /\(7,6\) is "c"/);
    expectIssue((c) => {
      c.m('millrace').spawnZone.push({ x: 2, y: 5 });
    }, /\(2,5\) is also a deploy tile/);
  });
  test('the spawn zone is big enough for the busiest turn', () => {
    expectIssue((c) => {
      c.m('millrace').spawnSchedule = [1, 1, 1, 12];
    }, /spawnSchedule\[3\]: must be 0–8/);
    expectIssue((c) => {
      c.m('millrace').spawnZone = [{ x: 0, y: 0 }];
      c.m('millrace').spawnSchedule = [1, 2, 1, 1];
    }, /spawnZone: has 1 tiles but a turn marks 2/);
  });
  test('starting Drowned are real, regular Drowned on legal tiles', () => {
    expectIssue((c) => {
      c.m('millrace').units[0].def = 'no-such-unit';
    }, /units\[0\]\.def: "no-such-unit" is not a unit/);
    expectIssue((c) => {
      c.m('millrace').units[0].def = 'wren';
    }, /units\[0\]\.def: "wren" is a wright/);
    expectIssue((c) => {
      c.m('millrace').units[0] = { def: 'beetle', x: 3, y: 1 };
    }, /units\[0\]: stands on \(3,1\), which is "r"/);
    expectIssue((c) => {
      c.m('millrace').units[0] = { def: 'beetle', x: 7, y: 6 };
    }, /stands on \(7,6\), which is "c"/);
    expectIssue((c) => {
      c.m('millrace').units[1] = { def: 'beetle', x: 0, y: 2 };
    }, /units\[1\]: overlaps units\[0\] at \(0,2\)/);
    expectIssue((c) => {
      c.m('millrace').units[0] = { def: 'beetle', x: 2, y: 5 };
    }, /stands on deploy tile \(2,5\)/);
    // pace17 (R-10.1c): `practice` is true or absent.
    expectIssue((c) => {
      c.m('millrace').units[0].practice = false;
    }, /units\[0\]\.practice: is true or absent/);
  });
  test('fliers may start over a chasm (the sandbox Siphon)', () => {
    const sandbox = loadContent().maps.sandbox!;
    const siphon = sandbox.units.find((u) => u.def === 'siphon')!;
    expect(sandbox.rows[siphon.y]![siphon.x]).toBe('c');
  });
  test('a size-2 footprint must fit on the board and on legal tiles', () => {
    expectIssue((c) => {
      c.m('the-eye').units[0] = { def: 'maelstrom', x: 7, y: 3 };
    }, /footprint \(8,3\) is off the board/);
    expectIssue((c) => {
      c.m('the-eye').units[0] = { def: 'maelstrom', x: 0, y: 2 };
    }, /stands on \(0,3\), which is "c"/);
  });
  test('regular battles: 4 or 5 turns, a spawn entry for all but the last, no bosses', () => {
    expectIssue((c) => {
      c.m('millrace').turnLimit = 6;
    }, /millrace\.json\.turnLimit: must be one of 4, 5/);
    expectIssue((c) => {
      c.m('millrace').spawnSchedule = [1, 1, 1, 1];
    }, /spawnSchedule: needs 3 entries/);
    expectIssue((c) => {
      c.m('millrace').units.push({ def: 'maelstrom', x: 0, y: 5 });
    }, /a regular battle has no bosses/);
  });
  test('boss and final maps: no turn limit, a boss, and the final boss has a second phase', () => {
    expectIssue((c) => {
      c.m('the-eye').turnLimit = 5;
    }, /the-eye\.json\.turnLimit: must be one of 0/);
    expectIssue((c) => {
      c.m('the-eye').units.shift();
    }, /a final map needs a boss/);
    expectIssue((c) => {
      c.u.maelstrom.nextPhase = null;
    }, /the final map needs a boss with a second phase/);
    expectIssue((c) => {
      c.m('the-eye').spawnSchedule = [];
    }, /spawnSchedule: needs at least 1 entry/);
  });
  test('map spawn tables and decks are checked like the region ones', () => {
    expectIssue((c) => {
      c.m('millrace').enemyPool = [{ def: 'maelstrom', weight: 1 }];
    }, /millrace\.json\.enemyPool\[0\]\.def: "maelstrom" can't surface/);
    expectIssue((c) => {
      c.m('millrace').deck.push({ kind: 'hail', count: 1 });
    }, /millrace\.json\.deck\[\d\]\.kind/);
    expectIssue((c) => {
      c.m('millrace').deck[0].count = 0;
    }, /millrace\.json\.deck\[0\]\.count/);
  });
  test('every map names a real region and is used (or marked dev)', () => {
    expectIssue((c) => {
      c.m('sandbox').region = 'atlantis';
      c.maps.find((f) => f.path.endsWith('sandbox.json'))!.path = 'atlantis/sandbox.json';
    }, /"atlantis" is not a region/);
    expectIssue((c) => {
      delete c.m('sandbox').dev;
    }, /sandbox\.json: is in no map pool/);
  });
  test('copy is checked', () => {
    expectIssue((c) => {
      c.m('millrace').blurb = 'the mill';
    }, /millrace\.json\.blurb: must start with a capital/);
  });
});

describe('regions', () => {
  test('map pools resolve to this region’s regular, non-dev battles', () => {
    expectIssue((c) => {
      c.r.reedwater.mapPool.push('atlantis');
    }, /regions\.reedwater\.mapPool\[5\]: "atlantis" is not a map/);
    expectIssue((c) => {
      c.r.reedwater.mapPool.push('the-eye');
    }, /"the-eye" is a final map, not a battle/);
    expectIssue((c) => {
      c.r.reedwater.mapPool.push('sandbox');
    }, /"sandbox" is a dev map/);
    expectIssue((c) => {
      c.r.reedwater.mapPool.push('weir');
    }, /"weir" is listed twice/);
  });
  test('enough maps for the battles', () => {
    expectIssue((c) => {
      c.r.reedwater.battles = 6;
    }, /mapPool: has 5 maps for 6 battles/);
  });
  test('the boss map is a boss or final map', () => {
    expectIssue((c) => {
      c.r.reedwater.bossMap = 'weir';
    }, /bossMap: "weir" is a regular battle map/);
    expectIssue((c) => {
      c.r.reedwater.bossMap = 'abyss';
    }, /bossMap: "abyss" is not a map/);
  });
  test('free regions have battles; only one region is last, with none', () => {
    expectIssue((c) => {
      c.r.reedwater.battles = 0;
    }, /a free region needs battles/);
    expectIssue((c) => {
      c.r.reedwater.order = 'last';
    }, /the last region has no regular battles/);
    expectIssue((c) => {
      c.r.reedwater.order = 'last';
      c.r.bay = { ...structuredClone(c.r.reedwater), id: 'bay' };
    }, /only one region can be played last/);
  });
  test('enemy pools: regular Drowned, positive weights, no repeats', () => {
    expectIssue((c) => {
      c.r.reedwater.enemyPool = [];
    }, /enemyPool: must have at least 1 entry/);
    expectIssue((c) => {
      c.r.reedwater.enemyPool[0].weight = 0;
    }, /enemyPool\[0\]\.weight/);
    expectIssue((c) => {
      c.r.reedwater.enemyPool[0].def = 'osric';
    }, /enemyPool\[0\]\.def: "osric" can't surface/);
    expectIssue((c) => {
      c.r.reedwater.enemyPool[1].def = 'beetle';
    }, /enemyPool\[1\]\.def: "beetle" is listed twice/);
  });
  test('decks: at least one card, legal kinds, no repeats', () => {
    expectIssue((c) => {
      c.r.reedwater.deck = [];
    }, /regions\.reedwater\.deck: must have at least 1 entry/);
    expectIssue((c) => {
      c.r.reedwater.deck[1].kind = 'rain';
    }, /deck\[1\]\.kind: "rain" is listed twice/);
  });
});

describe('text', () => {
  test('every unit and every card has copy', () => {
    expectIssue((c) => {
      delete c.t.units.spitter;
    }, /text\.units\.spitter: is missing/);
    expectIssue((c) => {
      delete c.t.weather.frost;
    }, /text\.weather\.frost: is missing/);
  });
  test('no copy for things that do not exist', () => {
    expectIssue((c) => {
      c.t.units.kraken = { ...c.t.units.beetle };
    }, /text\.units\.kraken: "kraken" is not a unit/);
    expectIssue((c) => {
      c.t.weather.hail = { ...c.t.weather.rain };
    }, /text\.weather\.hail: must be one of/);
  });
  test('copy is checked', () => {
    expectIssue((c) => {
      c.t.units.beetle.tip = 'push it';
    }, /text\.units\.beetle\.tip/);
  });
});

describe('words for the run (words lane)', () => {
  test('ability action lines are 3–6 words, no full stop', () => {
    expectIssue((c) => {
      c.a.bolt.action = 'Bolt';
    }, /^abilities\.bolt\.action: is 1 words/);
    expectIssue((c) => {
      c.a.gust.action = 'Push the next 3 tiles.';
    }, /^abilities\.gust\.action: is a label/);
    expectIssue((c) => {
      delete c.a.rime.effect;
    }, /^abilities\.rime\.effect: is missing/);
  });

  test('ability and upgrade effects are one sentence', () => {
    expectIssue((c) => {
      c.a.draft.effect = 'Pulls one unit. It moves one tile.';
    }, /^abilities\.draft\.effect: must be one sentence/);
    expectIssue((c) => {
      c.up.arc.effect = 'Chains jump. Gaps too.';
    }, /^upgrades\.arc\.effect: must be one sentence/);
    expectIssue((c) => {
      delete c.up.glacier.effect;
    }, /^upgrades\.glacier\.effect: is missing/);
  });

  test('every region of the run has an intro of two sentences at most', () => {
    expectIssue((c) => {
      delete c.t.regions['rime-fens'];
    }, /^text\.regions\.rime-fens: is missing/);
    expectIssue((c) => {
      c.t.regions.reedwater.intro = 'One. Two. Three.';
    }, /^text\.regions\.reedwater\.intro: is more than two sentences/);
    expectIssue((c) => {
      c.t.regions.atlantis = { intro: 'Gone.' };
    }, /^text\.regions\.atlantis: "atlantis" is not a region/);
  });

  test('four record pages of 40–60 words, signed', () => {
    expectIssue((c) => {
      c.t.records.pop();
    }, /^text\.records: needs exactly 4 pages/);
    expectIssue((c) => {
      c.t.records[0].body = ['Too short.'];
    }, /^text\.records\[0\]\.body: is 2 words/);
    expectIssue((c) => {
      c.t.records[3].body.push(c.t.records[3].body[0]);
    }, /^text\.records\[3\]\.body: is \d+ words; a page is 40–60/);
    expectIssue((c) => {
      c.t.records[1].hand = 'Council minutes.';
    }, /^text\.records\[1\]\.hand: is a signature/);
  });

  test('result flavor: 6+ distinct short lines per kind', () => {
    expectIssue((c) => {
      c.t.results.lost = c.t.results.lost.slice(0, 5);
    }, /^text\.results\.lost: must have at least 6/);
    expectIssue((c) => {
      c.t.results.won.push(c.t.results.won[0]);
    }, /^text\.results\.won\[\d+\]: is listed twice/);
    expectIssue((c) => {
      c.t.results.clean[0] = 'Every window in the whole of the Lowmere is still lit tonight.';
    }, /^text\.results\.clean\[0\]: is \d+ characters/);
  });

  test('tutorial cues: every id, one sentence, 12 words and 75 characters at most', () => {
    expectIssue((c) => {
      delete c.t.tutorial.intents;
    }, /^text\.tutorial\.intents: is missing/);
    expectIssue((c) => {
      c.t.tutorial.move = 'Push a Drowned so that its strike lands on nothing at all this turn.';
    }, /^text\.tutorial\.move: is 14 words/);
    expectIssue((c) => {
      c.t.tutorial.endTurn = 'Houses matter. Guard them.';
    }, /^text\.tutorial\.endTurn: must be one sentence/);
    expectIssue((c) => {
      c.t.tutorial.ability =
        'Reposition your wrights among the illuminated deployment tiles beforehand, then tap Go.';
    }, /^text\.tutorial\.ability: is \d+ characters; a cue is 75 at most/);
  });

  test('daily streak lines carry {n} exactly where a count goes', () => {
    expectIssue((c) => {
      c.t.daily.streak.many = 'Many days in a row.';
    }, /^text\.daily\.streak\.many: must carry \{n\}/);
    expectIssue((c) => {
      c.t.daily.streak.one = 'Day {n} logged.';
    }, /^text\.daily\.streak\.one: has no count/);
    expectIssue((c) => {
      delete c.t.daily.outcomes.wrightsDown;
    }, /^text\.daily\.outcomes\.wrightsDown: is missing/);
  });

  test('screens: every heading has a title, and only the core screen a note', () => {
    expectIssue((c) => {
      c.t.screens.mend.note = 'The storm-glass gets 2 marks back.';
    }, /^text\.screens\.mend/);
    expectIssue((c) => {
      c.t.ui.idle.act = 'Tap a wright, any wright at all, to move or to act, then end the turn.';
    }, /^text\.ui\.idle\.act: is a nudge/);
    expectIssue((c) => {
      c.t.screens.upgrade.title = 'A charge core.';
    }, /^text\.screens\.upgrade\.title: is a label/);
    expectIssue((c) => {
      delete c.t.screens.mend;
    }, /^text\.screens\.mend: is missing/);
  });
});

// depth24 (D-087): every battle map names one bonus goal, and its numbers make sense there.
describe('map bonus goals', () => {
  test('a battle with no bonus fails', () => {
    expectIssue((c) => {
      delete c.m('needles').bonus;
    }, /needles\.json\.bonus/);
  });
  test('an unknown kind fails', () => {
    expectIssue((c) => {
      c.m('needles').bonus = { kind: 'juggle', n: 1 };
    }, /bonus\.kind/);
  });
  test('quick needs a turn past the last wave and inside the limit', () => {
    expectIssue((c) => {
      c.m('millrace').bonus = { kind: 'quick', turn: 99 };
    }, /bonus\.turn/);
    expectIssue((c) => {
      c.m('millrace').bonus = { kind: 'quick', turn: 1 };
    }, /bonus\.turn/);
  });
  test('a counted goal needs a sane n', () => {
    expectIssue((c) => {
      c.m('needles').bonus = { kind: 'multiKill', n: 7 };
    }, /bonus\.n/);
    expectIssue((c) => {
      c.m('needles').bonus = { kind: 'bumpKill', n: 0 };
    }, /bonus\.n/);
  });
  test('noHurt takes no numbers', () => {
    expectIssue((c) => {
      c.m('weir').bonus = { kind: 'noHurt', n: 2 };
    }, /bonus/);
  });
  test('a goal the map cannot offer fails (an edge drop with no edge, a feed with no Maelstrom)', () => {
    expectIssue((c) => {
      const m = c.m('needles');
      m.rows = m.rows.map((r: string) => r.replaceAll('c', 'g'));
      m.bonus = { kind: 'fallKill', n: 1 };
    }, /bonus/);
    expectIssue((c) => {
      c.m('needles').bonus = { kind: 'feedKill', n: 1 };
    }, /bonus/);
  });
});

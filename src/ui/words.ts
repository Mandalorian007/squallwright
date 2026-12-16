/**
 * Every player-facing word the HUD says, in one place: names, the Almanac in plain words, what a
 * tile does, what a Drowned is about to do. Pure functions of the state they are handed (no DOM),
 * so they are unit-tested in Node.
 *
 * The HUD reads the state and describes it; it never re-derives a rule. Where a sentence needs a
 * number the state does not carry (Bolt's range, Gust's line), the number is the one fixed in
 * docs/rules.md R-4.4.
 */

import { loadContent, type UiTagId } from '../content';
import { WRIGHT_PALETTE } from '../game/palette';
import { isWounded } from '../rules/bosses';
import { attackUnit } from '../rules/drowned';
import { opposite } from '../rules/geom';
import { BattleOver, cloneBattle } from '../rules/state';
import type {
  AbilityId,
  AlmanacCard,
  BattleState,
  BattleStep,
  Dir,
  GameEvent,
  Intent,
  Tile,
  Unit,
  UpgradeId,
  WeatherKind,
  WrightId,
} from '../rules/types';

export const WRIGHT_IDS: readonly WrightId[] = ['wren', 'osric', 'hesper'];

export function isWright(id: string): id is WrightId {
  return id === 'wren' || id === 'osric' || id === 'hesper';
}

/**
 * The wrights' identity colours (D-023 PD-W2): material, never light. The HUD uses them for the
 * roster's stripe and name and the inspect card's; never for a glow.
 */
export const WRIGHT_COLOR: Readonly<Record<WrightId, string>> = WRIGHT_PALETTE;

/** Names and copy come from the content pack (src/content/data/*.json and text.json). */
const CONTENT = loadContent();

export const WRIGHT_NAME: Readonly<Record<WrightId, string>> = Object.fromEntries(
  WRIGHT_IDS.map((id) => [id, CONTENT.units[id]?.name ?? id]),
) as Record<WrightId, string>;

export const WRIGHT_ROLE: Readonly<Record<WrightId, string>> = Object.fromEntries(
  WRIGHT_IDS.map((id) => [id, CONTENT.text.units[id]?.title ?? '']),
) as Record<WrightId, string>;

/** Each wright's abilities, in the order the bar shows them (from its unit def). */
export const WRIGHT_ABILITIES: Readonly<Record<WrightId, readonly AbilityId[]>> =
  Object.fromEntries(
    WRIGHT_IDS.map((id): [WrightId, readonly AbilityId[]] => [
      id,
      CONTENT.units[id]?.abilities ?? [],
    ]),
  ) as unknown as Record<WrightId, readonly AbilityId[]>;

const ABILITY_IDS = Object.keys(CONTENT.abilities) as AbilityId[];

export const ABILITY_NAME: Readonly<Record<AbilityId, string>> = Object.fromEntries(
  ABILITY_IDS.map((id) => [id, CONTENT.abilities[id]?.name ?? id]),
) as Record<AbilityId, string>;

/** What the ability does, in one sentence (desktop buttons and the inspect card). */
export const ABILITY_TEXT: Readonly<Record<AbilityId, string>> = Object.fromEntries(
  ABILITY_IDS.map((id) => {
    const a = CONTENT.abilities[id];
    return [id, a?.effect || a?.text || ''];
  }),
) as Record<AbilityId, string>;

/** The same in a few words (content's `action`), for the phone ability bar. */
export const ABILITY_SHORT: Readonly<Record<AbilityId, string>> = Object.fromEntries(
  ABILITY_IDS.map((id) => [id, CONTENT.abilities[id]?.action || ABILITY_NAME[id]]),
) as Record<AbilityId, string>;

const UPGRADE_IDS = Object.keys(CONTENT.upgrades) as UpgradeId[];

export const UPGRADE_NAME: Readonly<Record<UpgradeId, string>> = Object.fromEntries(
  UPGRADE_IDS.map((id) => [id, CONTENT.upgrades[id]?.name ?? id]),
) as Record<UpgradeId, string>;

/** What an upgrade does, in one sentence that names its wright (content's `effect`). */
export const UPGRADE_TEXT: Readonly<Record<UpgradeId, string>> = Object.fromEntries(
  UPGRADE_IDS.map((id) => {
    const u = CONTENT.upgrades[id];
    return [id, u?.effect || u?.text || ''];
  }),
) as Record<UpgradeId, string>;

export const UPGRADE_WRIGHT: Readonly<Record<UpgradeId, WrightId>> = Object.fromEntries(
  UPGRADE_IDS.map((id) => [id, CONTENT.upgrades[id]?.wright ?? 'wren']),
) as Record<UpgradeId, WrightId>;

/** A unit's name for the HUD, from its def. */
export function unitName(def: string): string {
  return CONTENT.units[def]?.name ?? def.charAt(0).toUpperCase() + def.slice(1);
}

/** The short name used inside sentences ("Wren takes 1", "beetle"). */
export function unitShort(def: string): string {
  if (isWright(def)) return WRIGHT_NAME[def];
  const n = unitName(def);
  return n
    .replace(/^The /, 'the ')
    .replace(/^Brine /, '')
    .toLowerCase();
}

/** A boss that ice can't hold says so (the Anchor, the Engine); null for the rest. */
export function coldNote(def: string): string | null {
  const d = CONTENT.units[def];
  return d?.boss && d.freezable === false ? 'It can’t be frozen.' : null;
}

/** Is this unit def a boss (the region bosses, the Maelstrom and the Engine)? */
export function isBossDef(def: string): boolean {
  return CONTENT.units[def]?.boss === true;
}

/** How to beat a Drowned (or use a wright), from text.json. */
export function drownedNote(def: string): string | null {
  return CONTENT.text.units[def]?.tip ?? null;
}

// ---------------------------------------------------------------------------------------------
// The Almanac
// ---------------------------------------------------------------------------------------------

export const WEATHER_NAME: Readonly<Record<WeatherKind, string>> = Object.fromEntries(
  (Object.keys(CONTENT.text.weather) as WeatherKind[]).map((k) => [
    k,
    CONTENT.text.weather[k]?.name ?? k,
  ]),
) as Record<WeatherKind, string>;

/**
 * Directions as the player sees them (clarity, critic C11): the board is a diamond on screen, so
 * the rules' north is up and to the right. The camera pans and zooms but never turns.
 */
const DIR_WORD: Readonly<Record<Dir, string>> = {
  N: 'up-right',
  E: 'down-right',
  S: 'down-left',
  W: 'up-left',
};

export function dirWord(d: Dir): string {
  return DIR_WORD[d];
}

/** "The striped line", "3 marked tiles": what the card touches, as the board shows it. */
export function bandLabel(card: AlmanacCard): string {
  if (card.kind === 'squall') return `${card.marks.length} marked tiles`;
  if (card.kind === 'fog')
    return card.hide === 0
      ? 'Nothing to hide'
      : card.hide === 1
        ? '1 spawn mark'
        : `${card.hide} spawn marks`;
  if (card.kind === 'calm' || card.axis === null || card.bands.length === 0) return 'No tiles';
  // No row or column numbers: the board shows none. The band is the striped line on the board.
  return card.bands.length === 1 ? 'The striped line' : 'The striped lines';
}

/** What the card does, in plain words (desktop and the inspect card). */
export function weatherEffect(card: AlmanacCard): string {
  const bands = card.bands.length > 1 ? 'the striped lines' : 'the striped line';
  switch (card.kind) {
    case 'rain':
      return `Ground in ${bands} turns wet for 2 turns. Wet ground carries lightning.`;
    case 'gust':
      return `Every unbraced unit in ${bands} slides one tile ${card.dir ? DIR_WORD[card.dir] : ''}.`.replace(
        ' .',
        '.',
      );
    case 'frost':
      return `Water in ${bands} freezes. Anything standing in it is frozen.`;
    case 'squall':
      return `Lightning hits ${card.marks.length} marked tiles for 2. It chains through water.`;
    case 'fog':
      return card.hide === 0
        ? 'Nothing to hide this turn.'
        : card.hide === 1
          ? 'Hides one spawn mark. A Drowned still rises there.'
          : `Hides ${card.hide} spawn marks. Drowned still rise there.`;
    case 'calm':
      return 'Nothing happens. The next card hits twice as wide.';
  }
}

/** The same in a few words, for a phone's narrow rail. */
export function weatherShort(card: AlmanacCard): string {
  switch (card.kind) {
    case 'rain':
      return 'Ground turns wet. Wet ground conducts.';
    case 'gust':
      return `Units slide 1 ${card.dir ? DIR_WORD[card.dir] : ''}.`.replace(' .', '.');
    case 'frost':
      return 'Water freezes, and who stands in it.';
    case 'squall':
      return 'Lightning on the marks for 2.';
    case 'fog':
      return card.hide === 0 ? 'Nothing to hide this turn.' : 'Hides a spawn mark.';
    case 'calm':
      return 'Nothing. Next card is wide.';
  }
}

/** When the card resolves, which is the whole point of reading it. */
export const WEATHER_WHEN = 'After your move, before the Drowned act.';

/** The line under the current card about the one after it (the draw pile is hidden, R-9). */
export function nextCardLine(card: AlmanacCard | null, wideNext: boolean): string {
  if (card?.kind === 'calm' || wideNext) return 'Next card hits twice as wide.';
  return 'Drawn at the start of next turn.';
}

// ---------------------------------------------------------------------------------------------
// The turn
// ---------------------------------------------------------------------------------------------

/** The turn banner's words for each step (docs/design.md "Turn order"). null = no banner. */
export function stepBanner(step: BattleStep): { title: string; note: string } | null {
  switch (step) {
    case 'telegraph':
      return { title: 'Telegraph', note: 'The Drowned mark their targets' };
    case 'almanac':
      return { title: 'Almanac', note: 'Next weather posts its tiles' };
    case 'player':
      return { title: 'Your move', note: 'Each wright moves and acts once' };
    case 'weather':
      return { title: 'Weather', note: 'The storm hits everyone' };
    case 'drowned':
      return { title: 'The Drowned act', note: 'Bosses first, then the rest' };
    case 'surface':
      return { title: 'Surface', note: 'New Drowned rise where marked' };
    case 'deploy':
      return { title: 'Deploy', note: 'Place your wrights' };
    case 'roundEnd':
      return null;
  }
}

export function turnLabel(b: Pick<BattleState, 'turn' | 'turnLimit'>): string {
  return b.turnLimit > 0 ? `Turn ${b.turn} / ${b.turnLimit}` : `Turn ${b.turn}`;
}

export function ordinal(n: number): string {
  const s = n % 100;
  if (s >= 11 && s <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

// ---------------------------------------------------------------------------------------------
// Tiles and units (the inspect card)
// ---------------------------------------------------------------------------------------------

export function tileAt(b: BattleState, x: number, y: number): Tile | null {
  if (x < 0 || y < 0 || x >= b.width || y >= b.height) return null;
  return b.tiles[y * b.width + x] ?? null;
}

export function unitAt(b: BattleState, x: number, y: number): Unit | null {
  for (const u of b.units) {
    if (x >= u.x && x < u.x + u.size && y >= u.y && y < u.y + u.size) return u;
  }
  return null;
}

/** A tile's name and what it does. */
export function tileWords(t: Tile): { name: string; text: string } {
  switch (t.kind) {
    case 'ground':
      return t.wet > 0
        ? {
            name: 'Wet ground',
            text: `Carries lightning. Dries in ${t.wet} turn${t.wet === 1 ? '' : 's'}.`,
          }
        : { name: 'Moss', text: 'Solid ground. Doesn’t carry lightning.' };
    case 'water':
      return {
        name: 'River',
        text: 'Carries lightning. Drowned pushed in get stuck.',
      };
    case 'ice':
      return { name: 'Ice', text: 'Walkable. Pushed units slide. Doesn’t carry lightning.' };
    case 'chasm':
      return {
        name: 'Chasm',
        text: 'Anything pushed in falls to the sea, except bosses and fliers.',
      };
    case 'rock':
      return { name: 'Rock', text: 'Blocks. A unit pushed into it takes 1.' };
    case 'mountain':
      return { name: 'Crag', text: 'Blocks. A unit pushed into it takes 1.' };
    case 'house':
      return t.hits > 0
        ? {
            name: 'House',
            text: `Hit ${t.hits === 1 ? 'once' : `${t.hits} times`} this battle. Every hit drops the glass 1.`,
          }
        : { name: 'House', text: 'People live here. Each hit drops the glass 1.' };
  }
}

/** What stands on a tile, for an intent sentence: "a house", "Wren", "a beetle", "nothing". */
export function targetWords(b: BattleState, x: number, y: number, self: Unit | null): string {
  const t = tileAt(b, x, y);
  if (!t) return 'nothing (off the board)';
  const u = unitAt(b, x, y);
  if (u && u !== self) {
    if (isWright(u.def)) return WRIGHT_NAME[u.def];
    return `a ${unitShort(u.def)}`.replace('a the ', 'the ');
  }
  if (t.kind === 'house') return 'a house';
  return 'nothing';
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** A Drowned's telegraphed attack in words, naming what it will land on. */
export function intentWords(b: BattleState, u: Unit, intent: Intent | null): string {
  if (u.frozen) return 'Frozen: it skips its attack.';
  if (!intent) return 'No attack this turn.';
  switch (intent.kind) {
    case 'melee': {
      const d: Dir = intent.dy < 0 ? 'N' : intent.dy > 0 ? 'S' : intent.dx > 0 ? 'E' : 'W';
      const what = targetWords(b, u.x + intent.dx, u.y + intent.dy, u);
      return `Hits the tile ${DIR_WORD[d]} of it for ${intent.damage}: ${what}.`;
    }
    case 'lob': {
      const what = targetWords(b, intent.x, intent.y, u);
      return `Lobs at a fixed tile for ${intent.damage}: ${what}. Moving it won’t change its aim.`;
    }
    case 'flood': {
      if (intent.frost) return frostWords(b, attackOutcome(b, u, intent));
      let houses = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          if (tileAt(b, intent.x + dx, intent.y + dy)?.kind === 'house') houses++;
        }
      }
      return houses > 0
        ? `Floods a 2×2 patch: ${plural(houses, 'house')} hit.`
        : 'Floods a 2×2 patch into water.';
    }
    case 'pull':
      return 'Eats every unit in the ring around it.';
    case 'line': {
      if (intent.drag) {
        if (!intent.both) return chainWords(b, u, intent.dir, attackOutcome(b, u, intent));
        // Thrown both ways: one clause per end, each read on the board the first one leaves.
        return chainOutcomes(b, u, intent)
          .map((o) => chainWords(b, u, o.dir, o.ev))
          .join(' ');
      }
      if (intent.dig) {
        const lead = `Digs the ${plural(intent.length, 'tile')} ${DIR_WORD[intent.dir]} of it into water`;
        const hit = hitParts(b, attackOutcome(b, u, intent), u);
        const each = intent.damage > 0 ? `, ${intent.damage} to each` : '';
        return hit.length ? `${lead}${each}: ${hit.join(', ')}.` : `${lead}. Nothing in its way.`;
      }
      return `Hits the ${plural(intent.length, 'tile')} ${DIR_WORD[intent.dir]} of it for ${intent.damage}.`;
    }
    case 'strikes':
      return `Lightning on ${plural(intent.tiles.length, 'tile')} for ${intent.damage}. It chains.`;
  }
}

/**
 * What a Drowned's attack would do if it landed on the board as it stands: the rules' own
 * `attackUnit`, run on a copy (the preview principle), so the words can never disagree with the
 * resolution. Used for the bosses, whose attacks a player can't guess.
 */
export function attackOutcome(b: BattleState, u: Unit, intent: Intent): GameEvent[] {
  const s = cloneBattle(b);
  const me = s.units.find((x) => x.id === u.id);
  if (!me) return [];
  me.intent = { ...intent } as Intent;
  const ctx = { c: CONTENT, s, ev: [] as GameEvent[] };
  try {
    attackUnit(ctx, me);
  } catch (e) {
    if (!(e instanceof BattleOver)) throw e;
  }
  return ctx.ev;
}

/**
 * A chain thrown both ways, one end at a time as the rules resolve it (`dir` first, then the
 * opposite end, on the board the first left), each end's events apart.
 */
function chainOutcomes(
  b: BattleState,
  u: Unit,
  intent: Extract<Intent, { kind: 'line' }>,
): { dir: Dir; ev: GameEvent[] }[] {
  const s = cloneBattle(b);
  const out: { dir: Dir; ev: GameEvent[] }[] = [];
  for (const dir of [intent.dir, opposite(intent.dir)]) {
    const me = s.units.find((x) => x.id === u.id);
    if (!me) break;
    me.intent = { ...intent, dir, both: false };
    const ctx = { c: CONTENT, s, ev: [] as GameEvent[] };
    try {
      attackUnit(ctx, me);
    } catch (e) {
      if (!(e instanceof BattleOver)) throw e;
      out.push({ dir, ev: ctx.ev });
      break;
    }
    out.push({ dir, ev: ctx.ev });
  }
  return out;
}

/** A unit by id in a sentence: "Osric", "the beetle", "the Anchor". */
function whoById(b: BattleState, id: string): string {
  const u = b.units.find((x) => x.id === id);
  return u ? who(u.def) : 'it';
}

function who(def: string): string {
  if (isWright(def)) return WRIGHT_NAME[def];
  if (CONTENT.units[def]?.boss) return unitName(def).replace(/^The /, 'the ');
  return `the ${unitShort(def)}`.replace('the the ', 'the ');
}

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** Houses hit, then each unit's damage or death, in event order: "1 house hit, Wren takes 1". */
function hitParts(b: BattleState, ev: readonly GameEvent[], self: Unit | null): string[] {
  let houses = 0;
  const hurt = new Map<string, number>();
  const dead = new Set<string>();
  for (const e of ev) {
    if (e.type === 'houseHit') houses++;
    else if (e.type === 'damage' && e.amount > 0 && e.unit !== self?.id)
      hurt.set(e.unit, (hurt.get(e.unit) ?? 0) + e.amount);
    else if (e.type === 'death') dead.add(e.unit);
  }
  const out: string[] = [];
  if (houses) out.push(`${plural(houses, 'house')} hit`);
  for (const [id, n] of hurt)
    out.push(dead.has(id) ? `${whoById(b, id)} dies` : `${whoById(b, id)} takes ${n}`);
  for (const id of dead) if (!hurt.has(id)) out.push(`${whoById(b, id)} dies`);
  return out;
}

/** The Anchor's chain: what it catches first, and where that ends up. */
function chainWords(b: BattleState, u: Unit, dir: Dir, ev: readonly GameEvent[]): string {
  const lead = `Chain ${DIR_WORD[dir]}`;
  if (ev.some((e) => e.type === 'houseHit')) return `${lead}: catches a house. 1 house hit.`;
  const caught = ev.find(
    (e): e is Extract<GameEvent, { unit: string }> =>
      (e.type === 'push' ||
        e.type === 'pushResisted' ||
        e.type === 'damage' ||
        e.type === 'bump') &&
      e.unit !== u.id,
  );
  if (!caught) return `${lead}: catches nothing.`;
  const name = whoById(b, caught.unit);
  if (ev.some((e) => e.type === 'pushResisted' && e.unit === caught.unit))
    return `${lead}: catches ${name}, who holds fast.`;
  const steps = ev.filter((e) => e.type === 'push' && e.unit === caught.unit).length;
  const bump = ev.find((e) => e.type === 'bump' && e.unit === caught.unit);
  let what = `${lead}: drags ${name} ${plural(steps, 'tile')}`;
  if (bump?.type === 'bump') {
    const into =
      bump.into.kind === 'unit'
        ? bump.into.unit === u.id
          ? 'into the Anchor'
          : `into ${whoById(b, bump.into.unit)}`
        : `into the ${tileWords({ kind: bump.into.tile, wet: 0, hits: 0 } as Tile).name.toLowerCase()}`;
    what = steps > 0 ? `${what} ${into}` : `${lead}: pulls ${name} ${into}`;
  }
  const fell = ev.some((e) => e.type === 'fall' && e.unit === caught.unit);
  const mired = ev.some((e) => e.type === 'mired' && e.unit === caught.unit);
  const tail = fell ? `. ${cap(name)} falls` : mired ? `. ${cap(name)} is stuck in the water` : '';
  const hit = hitParts(b, ev, null).filter((p) => !(fell && p.startsWith(name)));
  return `${what}${tail}${hit.length ? `. ${cap(hit.join(', '))}` : ''}.`;
}

/** The Choir's frost song: water in the 2×2 turns to ice, and who stands in it freezes. */
function frostWords(b: BattleState, ev: readonly GameEvent[]): string {
  let ice = 0;
  const frozen: string[] = [];
  for (const e of ev) {
    if (e.type === 'tile' && e.cause === 'frost') ice++;
    else if (e.type === 'freeze' && e.cause === 'frost') frozen.push(e.unit);
  }
  if (!ice) return 'Frost on a 2×2 patch. No open water there to freeze.';
  const lead = `Frost on a 2×2 patch: ${plural(ice, 'water tile')} ${ice === 1 ? 'turns' : 'turn'} to ice`;
  if (!frozen.length) return `${lead}.`;
  const and = (names: string[]): string =>
    names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  const names = frozen.map((id) => whoById(b, id));
  const froze = `${lead}. ${cap(and(names))} ${names.length === 1 ? 'freezes' : 'freeze'}`;
  // The song's ice holds a wright through the next player turn (R-11.7f).
  const held = frozen
    .filter((id) => b.units.find((x) => x.id === id)?.side === 'wright')
    .map((id) => whoById(b, id));
  if (!held.length) return `${froze}.`;
  const stays = `${held.length === 1 ? 'stays' : 'stay'} frozen through your next turn`;
  return held.length === names.length
    ? `${froze}, and ${stays}.`
    : `${froze}. ${cap(and(held))} ${stays}.`;
}

// ---------------------------------------------------------------------------------------------
// Boss tags and health
// ---------------------------------------------------------------------------------------------

/** The words for the tag chips: content's `text.ui.tags`, with these if it has none. */
const TAG_WORDS: Readonly<Record<UiTagId, { label: string; tip: string }>> = {
  conducts: {
    label: 'Conducts in water',
    tip: 'In water, your chains run through it. Bolt the water to reach it.',
  },
  chain: {
    label: 'Chain',
    tip: 'Drags the first unit or house in line back toward it.',
  },
  frost: {
    label: 'Frost',
    tip: 'Even turns: water in its 2×2 turns to ice, and anyone in it freezes.',
  },
  still: { label: 'Never moves', tip: 'Can’t be moved. Move everything else.' },
  wounded: { label: 'Wounded', tip: 'At half health or less, its attack grows.' },
  ...CONTENT.text.ui?.tags,
};

export function tagWords(id: UiTagId): { label: string; tip: string } {
  return TAG_WORDS[id];
}

/** End turn's spoken name while it reads Skip or Confirm (content's `text.ui.endTurn`). */
export const END_ARIA: Readonly<{ skip: string; confirm: string }> = CONTENT.text.ui?.endTurn ?? {
  skip: 'Skip the playback',
  confirm: 'Confirm end turn',
};

/** Does being wounded change this unit's attack (R-12.x.0: the Dredger's dig, the Anchor's drag)? */
function woundMatters(def: string): boolean {
  const d = CONTENT.units[def];
  if (!d?.boss || d.nextPhase) return false;
  return d.attack.kind === 'line' && (d.attack.dig || (d.attack.drag ?? 0) > 0);
}

/** The tag chips a unit shows in the inspect panel, in a fixed order. */
export function unitTags(u: Unit): UiTagId[] {
  const d = CONTENT.units[u.def];
  if (!d) return [];
  const out: UiTagId[] = [];
  if (woundMatters(u.def) && isWounded(u)) out.push('wounded');
  if (d.conductive) out.push('conducts');
  if (d.attack.kind === 'line' && (d.attack.drag ?? 0) > 0) out.push('chain');
  if (d.attack.kind === 'flood' && d.attack.frost) out.push('frost');
  if (d.boss && d.move === 0) out.push('still');
  return out;
}

/** What wounded changes for this boss, in a few words (null where it changes nothing). */
export function woundedWords(def: string): string | null {
  if (!woundMatters(def)) return null;
  const a = CONTENT.units[def]!.attack;
  return a.kind === 'line' && (a.drag ?? 0) > 0
    ? 'Wounded, its chain drags 1 tile further.'
    : 'Wounded, its dig line is 1 tile longer.';
}

/**
 * A Drowned's health for the inspect panel. `woundedAt` is the health at which a region boss
 * turns wounded (R-12.x.0, `hp × 2 ≤ maxHp`), or null for units it changes nothing for.
 */
export function healthWords(u: Unit): {
  hp: number;
  maxHp: number;
  wounded: boolean;
  woundedAt: number | null;
  text: string;
} {
  const at = woundMatters(u.def) ? Math.floor(u.maxHp / 2) : null;
  const wounded = at !== null && isWounded(u);
  const base = `${u.hp} / ${u.maxHp} health`;
  const text = wounded ? `${base} · wounded` : at !== null ? `${base} · wounded at ${at}` : base;
  return { hp: u.hp, maxHp: u.maxHp, wounded, woundedAt: at, text };
}

/** The run's end words for the result panel. */
export function resultWords(
  outcome: 'won' | 'lost',
  reason: string,
): { title: string; note: string } {
  if (outcome === 'won') {
    if (reason === 'bossDefeated') return { title: 'The boss is down', note: 'The tide turns.' };
    if (reason === 'engineBroken')
      return { title: 'The Engine is broken', note: 'The storm is over.' };
    return { title: 'The valley holds', note: 'The tide goes out. For now.' };
  }
  if (reason === 'wrightsDown')
    return { title: 'The wrights are down', note: 'No one is left to aim the storm.' };
  return { title: 'The glass is empty', note: 'The sea comes in over the Lowmere.' };
}

/** A one-line tip for an Almanac card, from text.json ("Bolt a soaked crowd."). */
export function weatherTip(kind: WeatherKind): string | null {
  return CONTENT.text.weather[kind]?.tip ?? null;
}

/** The deploy help line: content's `text.tutorial.deploy`. */
export const DEPLOY_HELP: string = CONTENT.text.tutorial.deploy;

/**
 * Every player-facing word the HUD says, in one place: names, the Almanac in plain words, what a
 * tile does, what a Drowned is about to do. Pure functions of the state they are handed (no DOM),
 * so they are unit-tested in Node.
 *
 * The HUD reads the state and describes it; it never re-derives a rule. Where a sentence needs a
 * number the state does not carry (Bolt's range, Gust's line), the number is the one fixed in
 * docs/rules.md R-4.4.
 */

import { loadContent } from '../content';
import { WRIGHT_PALETTE } from '../game/palette';
import type {
  AbilityId,
  AlmanacCard,
  BattleState,
  BattleStep,
  Dir,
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

const DIR_WORD: Readonly<Record<Dir, string>> = {
  N: 'north',
  E: 'east',
  S: 'south',
  W: 'west',
};

export function dirWord(d: Dir): string {
  return DIR_WORD[d];
}

/** "Row 4", "Rows 4–5", "Column 2": what the card touches, 1-based as the board labels it. */
export function bandLabel(card: AlmanacCard): string {
  if (card.kind === 'squall') return `${card.marks.length} marked tiles`;
  if (card.kind === 'fog') return card.hide === 1 ? '1 spawn mark' : `${card.hide} spawn marks`;
  if (card.kind === 'calm' || card.axis === null || card.bands.length === 0) return 'No tiles';
  const word = card.axis === 'row' ? 'Row' : 'Column';
  const nums = [...card.bands].sort((a, b) => a - b).map((b) => b + 1);
  if (nums.length === 1) return `${word} ${nums[0]}`;
  return `${word}s ${nums.join('–')}`;
}

/** What the card does, in plain words (desktop and the inspect card). */
export function weatherEffect(card: AlmanacCard): string {
  const band = card.axis === 'col' ? 'column' : 'row';
  const bands = card.bands.length > 1 ? `those ${band}s` : `that ${band}`;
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
      return card.hide === 1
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
      return 'Hides a spawn mark.';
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
      return `Hits the ${plural(intent.length, 'tile')} ${DIR_WORD[intent.dir]} of it for ${intent.damage}${intent.dig ? ' and digs them to water' : ''}.`;
    }
    case 'strikes':
      return `Lightning on ${plural(intent.tiles.length, 'tile')} for ${intent.damage}. It chains.`;
  }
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

/**
 * The deploy help line. Content's `text.tutorial.deploy` when it has one (it does not yet: the
 * tutorial's own cue text says the same in more words), else the plain line.
 */
export const DEPLOY_HELP: string =
  (CONTENT.text.tutorial as Partial<Record<string, string>>).deploy ??
  'Place your wrights on the lit tiles, then Begin.';

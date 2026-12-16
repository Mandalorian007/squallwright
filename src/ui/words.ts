/**
 * Every player-facing word the HUD says, in one place: names, the Almanac in plain words, what a
 * tile does, what a Drowned is about to do. Pure functions of the state they are handed (no DOM),
 * so they are unit-tested in Node.
 *
 * The HUD reads the state and describes it; it never re-derives a rule. Where a sentence needs a
 * number the state does not carry (Bolt's range, Gust's line), the number is the one fixed in
 * docs/rules.md R-4.4.
 */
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
 * The wrights' own colours from docs/design.md ("The last three wrights"). Not in PALETTE yet:
 * see the Request in docs/workstreams/hud.md. They are used only as a thin identity stripe, never
 * as light.
 */
export const WRIGHT_COLOR: Readonly<Record<WrightId, string>> = {
  wren: '#f2d98c',
  osric: '#cfeee2',
  hesper: '#a8e1ff',
};

export const WRIGHT_NAME: Readonly<Record<WrightId, string>> = {
  wren: 'Wren',
  osric: 'Osric',
  hesper: 'Hesper',
};

export const WRIGHT_ROLE: Readonly<Record<WrightId, string>> = {
  wren: 'Stormcaller',
  osric: 'Galewright',
  hesper: 'Frostwarden',
};

/** Each wright's abilities, in the order the bar shows them (R-4.4). */
export const WRIGHT_ABILITIES: Readonly<Record<WrightId, readonly AbilityId[]>> = {
  wren: ['bolt'],
  osric: ['gust', 'draft'],
  hesper: ['rime'],
};

export const ABILITY_NAME: Readonly<Record<AbilityId, string>> = {
  bolt: 'Bolt',
  gust: 'Gust',
  draft: 'Draft',
  rime: 'Rime',
};

/** One line under the ability's name (desktop). */
export const ABILITY_TEXT: Readonly<Record<AbilityId, string>> = {
  bolt: 'Strike a tile up to 4 away for 2. Chains through water and wet ground.',
  gust: 'Push every unit in the next 3 tiles one tile away.',
  draft: 'Pull one unit 2 or 3 away a tile toward Osric.',
  rime: 'Freeze a unit next to Hesper, or turn water to ice.',
};

/** The same, in a few words (phones). */
export const ABILITY_SHORT: Readonly<Record<AbilityId, string>> = {
  bolt: '2, chains in water',
  gust: 'Push a line of 3',
  draft: 'Pull one closer',
  rime: 'Freeze or ice',
};

export const UPGRADE_NAME: Readonly<Record<UpgradeId, string>> = {
  arc: 'Arc',
  grounded: 'Grounded',
  squall: 'Headwind',
  crosswind: 'Crosswind',
  shatter: 'Shatter',
  glacier: 'Glacier',
};

export const UPGRADE_TEXT: Readonly<Record<UpgradeId, string>> = {
  arc: 'Bolt chains jump one gap.',
  grounded: 'Bolt never hurts a wright.',
  squall: 'Gust pushes two tiles.',
  crosswind: 'Gust also pushes the units beside Osric.',
  shatter: 'Frozen Drowned take 2 more.',
  glacier: 'Rime covers two tiles.',
};

export const UPGRADE_WRIGHT: Readonly<Record<UpgradeId, WrightId>> = {
  arc: 'wren',
  grounded: 'wren',
  squall: 'osric',
  crosswind: 'osric',
  shatter: 'hesper',
  glacier: 'hesper',
};

const DROWNED_NAME: Readonly<Record<string, string>> = {
  beetle: 'Brine beetle',
  spitter: 'Spitter',
  shellback: 'Shellback',
  siphon: 'Siphon',
  tidecaller: 'Tidecaller',
  maelstrom: 'The Maelstrom',
  engine: 'The Engine',
  dredger: 'The Dredger',
  anchor: 'The Anchor',
  choir: 'The Choir',
};

const DROWNED_NOTE: Readonly<Record<string, string>> = {
  beetle: 'Push it so the hit lands on nothing.',
  spitter: 'Moving it won’t change its aim. Kill it.',
  shellback: 'Can’t be pushed. Takes 1 less damage. Freeze it.',
  siphon: 'Lightning feeds it. Gust it out of the water.',
  tidecaller: 'Its floods are your chain paths.',
  maelstrom: 'Let it eat its own.',
  engine: 'Break it to end the storm.',
};

/** A unit's name for the HUD: the wright's name, or the Drowned's kind. */
export function unitName(def: string): string {
  if (isWright(def)) return WRIGHT_NAME[def];
  return DROWNED_NAME[def] ?? def.charAt(0).toUpperCase() + def.slice(1);
}

/** The short name used inside sentences ("Wren takes 1", "beetle"). */
export function unitShort(def: string): string {
  if (isWright(def)) return WRIGHT_NAME[def];
  const n = DROWNED_NAME[def] ?? def;
  return n
    .replace(/^The /, 'the ')
    .replace(/^Brine /, '')
    .toLowerCase();
}

export function drownedNote(def: string): string | null {
  return DROWNED_NOTE[def] ?? null;
}

// ---------------------------------------------------------------------------------------------
// The Almanac
// ---------------------------------------------------------------------------------------------

export const WEATHER_NAME: Readonly<Record<WeatherKind, string>> = {
  rain: 'Rain',
  gust: 'Gust',
  frost: 'Frost',
  squall: 'Headwind',
  fog: 'Fog',
  calm: 'Calm',
};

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

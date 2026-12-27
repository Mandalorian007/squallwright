/**
 * Every player-facing word the HUD says, in one place: names, the weather in plain words, what a
 * tile does, what a Drowned is about to do. D-032: warm, short and casual. "Hearts" (the code's
 * glass), "Weather" (the code's Almanac), "attack" (the code's telegraph). Pure functions of the state they are handed (no DOM),
 * so they are unit-tested in Node.
 *
 * The HUD reads the state and describes it; it never re-derives a rule. Where a sentence needs a
 * number the state does not carry (Bolt's range, Gust's line), the number is the one fixed in
 * docs/rules.md R-4.4.
 */

import { loadContent, type UiTagId } from '../content';
import { FIRST_HERO, WRIGHT_IDS as HERO_IDS, isHero } from '../content/registry';
import { WRIGHT_PALETTE } from '../game/palette';
import type { RetryOffer } from '../game/retry';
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

export const WRIGHT_IDS: readonly WrightId[] = HERO_IDS;

export function isWright(id: string): id is WrightId {
  return isHero(id);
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

/**
 * What an ability needs to have a target, for a button with none (hud4: "No target from here"
 * said nothing of range). Fits two lines of the narrowest ability button.
 */
const ABILITY_NEEDS: Readonly<Record<string, string>> = {
  bolt: 'Needs a target in a line within 4',
  gust: 'Needs a unit within 3 in a line',
  rime: 'Needs a unit within 4 in a line',
};
export function abilityNeed(a: AbilityId): string {
  return ABILITY_NEEDS[a] ?? 'No target from here';
}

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
  UPGRADE_IDS.map((id) => [id, CONTENT.upgrades[id]?.wright ?? FIRST_HERO]),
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
  if (!d?.boss || d.freezable !== false) return null;
  // kit17: Rime targets no boss but the Anchor, and its weak-spot line already says what the ice
  // does to its chain, so the Anchor needs no cold note.
  return d.exploit === 'chainFreeze' ? null : 'Ice can’t hold it.';
}

/**
 * Why an aimed ability can't take a tap, as one line (critic3 #9). `why` is the input model's
 * reason (reachWhy: "not in a line", "out of range (4)", "too close (2 to 3)", "the beetle in the
 * way takes the gust first", "the beetle is first in line", "nothing to freeze there", "nothing to hurl there", "blocked"); `what`
 * names the tapped thing ("the beetle", "the Engine", "Osric"), or null for a bare tile. The rule
 * comes first, in the ability's own words: "Rime only goes straight."
 */
export function refusalLine(
  ability: string,
  what: string | null,
  why: string,
  range: { min: number; max: number },
): string {
  const reach = range.min === range.max ? `${range.max}` : `${range.min}-${range.max}`;
  const tiles = `${reach} ${range.max === 1 ? 'tile' : 'tiles'}`;
  if (why === 'not in a line') return `${ability} only goes straight.`;
  if (why.startsWith('out of range')) return `Too far: ${ability} reaches ${tiles}.`;
  if (why.startsWith('too close')) return `Too close: ${ability} reaches ${tiles}.`;
  if (why === 'nothing to freeze there') return `Nothing to freeze there: ${ability} needs a unit.`;
  if (why === 'nothing to hurl there') return `Nothing to hurl there: ${ability} needs a unit.`;
  if (why === 'blocked') return `${ability} can't reach ${what ?? 'there'}.`;
  // truth18: Rime reached it and refused it (R-4.4k): it says so, not "can't reach".
  if (/is already frozen$|is under water$|can't hold a boss$/.test(why)) {
    return `${ability} can't freeze ${what ?? 'that'}: ${why}.`;
  }
  return `${ability} can't reach ${what ?? 'there'}: ${why}.`;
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

/**
 * marks15: the words painted on a spawn tile's floor (two lines, split at `|`): what the violet
 * ripple means, on the ripple itself, the first time and every time it shows.
 */
export const SPAWN_LABEL = 'Drowned|rise here,|then move';

export function dirWord(d: Dir): string {
  return DIR_WORD[d];
}

/**
 * A line with each number that ends a phrase held to the word before it by a non-breaking
 * space, so a narrow box never leaves "1" alone on a line ("Wren takes / 1", critic10). A
 * number that leads its words ("2 houses hit") already wraps with them; other spaces break.
 */
export function keepNumbers(t: string): string {
  return t.replace(/ (\d+)(?=\s*[.,;:·)→]|\s*$)/g, '\u00a0$1');
}

/**
 * The sign each banded weather draws on its tiles (board8: a soft wash with blue puddles, arrows or
 * snowflakes; the old stripes are gone). intro9 (critic8 P2: "On stripes" with no stripes in
 * sight): the words name the mark the player can see.
 */
export const BAND_SIGN: Readonly<Record<'rain' | 'gust' | 'frost', string>> = {
  rain: 'puddles',
  gust: 'arrows',
  frost: 'snowflakes',
};

const bandSign = (card: AlmanacCard): string =>
  card.kind === 'rain' || card.kind === 'gust' || card.kind === 'frost'
    ? BAND_SIGN[card.kind]
    : 'marks';

/** "On tiles with puddles", "3 marked tiles": what the card touches, as the board shows it. */
export function bandLabel(card: AlmanacCard): string {
  if (card.kind === 'squall') {
    return card.marks.length === 0 ? 'No marks' : plural(card.marks.length, 'marked tile');
  }
  if (card.kind === 'fog')
    return card.hide === 0 ? 'Nothing to hide' : plural(card.hide, 'spawn mark');
  if (card.kind === 'calm') return 'Next card is wide';
  if (card.axis === null || card.bands.length === 0) return 'No tiles';
  // No row or column numbers: the board shows none. The label names the mark the board draws
  // there (ux10, critic9: "The striped line" was cryptic; intro9: the stripes became puddles,
  // arrows and snowflakes). The chip has its own shorter word (hud chipBand).
  return `On tiles with ${bandSign(card)}`;
}

/**
 * The Almanac card's band line, a wide card included (polish11, critic10: a wide Fog with nothing
 * to hide read "Nothing to hide, wide"). Only a banded card says "wide": a Squall's and a Fog's
 * counts already carry it.
 */
export function almanacBand(card: AlmanacCard): string {
  const label = bandLabel(card);
  return card.wide && label.startsWith('On tiles with') ? `${label} (wide)` : label;
}

/** A banded card (Rain, Gust, Frost) with no band on this board. */
const unbanded = (card: AlmanacCard): boolean =>
  (card.kind === 'rain' || card.kind === 'gust' || card.kind === 'frost') &&
  (card.axis === null || card.bands.length === 0);

/**
 * What this turn's weather will do to the units, read from the end-turn forecast's own events
 * (the rules run on a copy, R-13.3): the pushes, bumps and falls between the `weather` event and
 * the next step. A gust's "slide 1" is only the push: on ice a unit keeps going (qa 7), so the
 * card names who moves and how far. Empty when the forecast has no weather in it.
 */
export interface WeatherMove {
  unit: string;
  /** Tiles moved, slides on ice included. */
  steps: number;
  /** A slide carried it past the first tile. */
  slid: boolean;
  fell: boolean;
  bumped: boolean;
}

export function weatherMoves(events: readonly GameEvent[] | null | undefined): WeatherMove[] {
  if (!events) return [];
  const out = new Map<string, WeatherMove>();
  const at = (unit: string): WeatherMove => {
    let m = out.get(unit);
    if (!m) {
      m = { unit, steps: 0, slid: false, fell: false, bumped: false };
      out.set(unit, m);
    }
    return m;
  };
  let inWeather = false;
  for (const e of events) {
    if (e.type === 'weather') inWeather = true;
    else if (e.type === 'step') {
      if (inWeather) break;
    } else if (!inWeather) continue;
    else if (e.type === 'push') {
      const m = at(e.unit);
      m.steps++;
      if (e.cause === 'slide') m.slid = true;
    } else if (e.type === 'fall') at(e.unit).fell = true;
    else if (e.type === 'bump') at(e.unit).bumped = true;
  }
  return [...out.values()];
}

/** "Osric slides 3 on ice", "the beetle falls", "Wren bumps, takes 1": one unit's weather move. */
function moveWords(b: BattleState, m: WeatherMove): string {
  const name = cap(whoById(b, m.unit));
  if (m.fell) return `${name} falls`;
  if (m.steps === 0) return m.bumped ? `${name} bumps, takes 1` : `${name} stays`;
  const slide = `${name} slides ${m.steps}${m.slid ? ' on ice' : ''}`;
  return m.bumped ? `${slide}, bumps, takes 1` : slide;
}

/**
 * The gust's line for this board: who it moves and how far, from the forecast. null when the
 * forecast is missing (not the player's turn) or the gust moves no one.
 */
export function gustNow(
  b: BattleState,
  events: readonly GameEvent[] | null | undefined,
  max = 2,
): string | null {
  const moves = weatherMoves(events).filter((m) => m.steps > 0 || m.bumped || m.fell);
  if (moves.length === 0) return null;
  // The long slides first: they are the surprise.
  moves.sort((x, y) => y.steps - x.steps);
  const shown = moves.slice(0, max).map((m) => moveWords(b, m));
  const more = moves.length - shown.length;
  return `${shown.join(', ')}${more > 0 ? `, ${more} more` : ''}.`;
}

const hasIce = (b: BattleState | null | undefined): boolean =>
  !!b && b.tiles.some((t) => t.kind === 'ice');

/**
 * What the card does, in plain words (desktop and the inspect card). With the board and the
 * end-turn forecast, a gust also says who it moves this turn and how far.
 */
export function weatherEffect(
  card: AlmanacCard,
  b?: BattleState | null,
  forecast?: readonly GameEvent[] | null,
): string {
  if (unbanded(card)) return 'It misses the board this turn.';
  switch (card.kind) {
    case 'rain':
      return 'Rain soaks the puddle tiles. Wet ground carries lightning.';
    case 'gust': {
      const dir = card.dir ? ` ${DIR_WORD[card.dir]}` : '';
      const base = `Everything on the arrows slides 1 tile${dir}${hasIce(b) ? ', further on ice' : ''}. Heavy ones hold.`;
      const now = b ? gustNow(b, forecast, 4) : null;
      return now ? `${base} This turn: ${now}` : base;
    }
    case 'frost':
      return 'Water on the snowflake tiles freezes, and so does anyone standing in it.';
    case 'squall':
      return card.marks.length === 0
        ? 'No lightning this turn.'
        : `Lightning hits ${plural(card.marks.length, 'marked tile')} for 2 and runs through water.`;
    // Fog and Calm are cut from play (D-032); a few quiet words while the rules still name them.
    case 'fog':
      return 'Fog rolls in.';
    case 'calm':
      return 'A quiet turn. The next weather hits twice as wide.';
  }
}

/** The same in a few words, for a phone's narrow rail. */
export function weatherShort(
  card: AlmanacCard,
  b?: BattleState | null,
  forecast?: readonly GameEvent[] | null,
): string {
  if (unbanded(card)) return 'Misses the board.';
  switch (card.kind) {
    case 'rain':
      return 'Tiles get wet. Wet carries lightning.';
    case 'gust': {
      const now = b ? gustNow(b, forecast) : null;
      if (now) return now;
      const dir = card.dir ? ` ${DIR_WORD[card.dir]}` : '';
      return hasIce(b) ? `Wind slides units${dir}, further on ice.` : `Wind pushes units 1${dir}.`;
    }
    case 'frost':
      return 'Water freezes, and anyone in it.';
    case 'squall':
      return card.marks.length === 0 ? 'No lightning.' : 'Lightning on the marks for 2.';
    case 'fog':
      return 'Fog rolls in.';
    case 'calm':
      return 'A quiet turn.';
  }
}

/** When the card resolves, which is the whole point of reading it. */
export const WEATHER_WHEN = 'Hits after your turn, before the Drowned attack.';

/**
 * The line under the current card about the one after it (the draw pile is hidden, R-9). null on
 * the last turn of a timed battle (qa 14): no card follows it.
 */
export function nextCardLine(
  card: AlmanacCard | null,
  wideNext: boolean,
  b?: Pick<BattleState, 'turn' | 'turnLimit'> | null,
): string | null {
  if (b && b.turnLimit > 0 && b.turn >= b.turnLimit) return null;
  if (card?.kind === 'calm' || wideNext) return 'Next weather hits twice as wide.';
  return 'New weather next turn.';
}

// ---------------------------------------------------------------------------------------------
// The turn
// ---------------------------------------------------------------------------------------------

/** The turn banner's words for each step (docs/design.md "Turn order"). null = no banner. */
export function stepBanner(step: BattleStep): { title: string; note: string } | null {
  switch (step) {
    case 'telegraph':
      return { title: 'Heads up', note: 'The Drowned pick their targets' };
    case 'almanac':
      return { title: 'Weather', note: 'The storm picks its tiles' };
    case 'player':
      return { title: 'Your turn', note: 'Each hero can move and act' };
    case 'weather':
      return { title: 'Weather', note: 'The storm hits' };
    case 'drowned':
      return { title: 'The Drowned move', note: 'They strike what they marked' };
    case 'surface':
      return { title: 'More Drowned', note: 'They rise on the marks, then move' };
    case 'deploy':
      return { title: 'Get ready', note: 'Your heroes take their places' };
    case 'roundEnd':
      return null;
  }
}

/** calm16 (R-10.1b): the surface step's banner at the end of the calm opening turn. */
export const FIRST_RISE_BANNER = {
  title: 'The Drowned rise',
  note: 'On the marks, then they move',
} as const;

export function turnLabel(
  b: Pick<BattleState, 'turn' | 'turnLimit'> & Partial<Pick<BattleState, 'kind'>>,
): string {
  if (b.turnLimit > 0) return `Turn ${b.turn} of ${b.turnLimit}`;
  // A boss has no turn limit: the slot names the fight instead (refine3 #10, critic2: "1 / no
  // rush" read as odd copy in a Turn slot). "Turn 3 · Boss".
  return b.kind === 'boss' ? `Turn ${b.turn} · ${BOSS_TURN_WORDS}` : `Turn ${b.turn}`;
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
        text: 'Carries lightning. Zap it to hit everyone standing in it.',
      };
    case 'ice':
      return {
        name: 'Ice',
        text: 'Slippery: anything pushed onto it slides. Doesn’t carry lightning.',
      };
    case 'chasm':
      return {
        name: 'Chasm',
        text: 'Push a Drowned in and it’s gone for good. Bosses are too big to fall.',
      };
    case 'rock':
      return { name: 'Rock', text: 'Blocks the way. Anything pushed into it takes 1.' };
    case 'mountain':
      return { name: 'Crag', text: 'Blocks the way. Anything pushed into it takes 1.' };
    case 'house':
      return t.hits > 0
        ? {
            name: 'House',
            text: `Hit ${t.hits === 1 ? 'once' : `${t.hits} times`} this battle. Each hit costs the town 1.`,
          }
        : { name: 'House', text: 'People live here. Each hit costs the town 1.' };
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

/** A Drowned's next attack in words, naming what it will land on. */
export function intentWords(b: BattleState, u: Unit, intent: Intent | null): string {
  if (u.frozen) return 'Frozen: it skips its attack.';
  if (!intent) return 'No attack this turn.';
  switch (intent.kind) {
    case 'melee': {
      // marks15 (casual panel: "attacks down-right" is meaningless on a diamond board): the board
      // lights this Drowned's line and tile while its card is open, so the words point there.
      const what = targetWords(b, u.x + intent.dx, u.y + intent.dy, u);
      return `Hits the tile it points at for ${intent.damage}: ${what}.`;
    }
    case 'lob': {
      const what = targetWords(b, intent.x, intent.y, u);
      return `Spits at a tile for ${intent.damage}: ${what}. Pushing it won’t move its aim.`;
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
      return 'Swallows everything right next to it.';
    case 'line': {
      if (intent.drag) {
        if (!intent.both) return chainWords(b, u, intent.dir, attackOutcome(b, u, intent));
        // Thrown both ways: one clause per end, each read on the board the first one leaves.
        return chainOutcomes(b, u, intent)
          .map((o) => chainWords(b, u, o.dir, o.ev))
          .join(' ');
      }
      if (intent.dig) {
        const lead = `Digs the ${plural(intent.length, 'tile')} it points at into water`;
        const hit = hitParts(b, attackOutcome(b, u, intent), u);
        const each = intent.damage > 0 ? `, ${intent.damage} to each` : '';
        return hit.length ? `${lead}${each}: ${hit.join(', ')}.` : `${lead}. Nothing in its way.`;
      }
      return `Hits the ${plural(intent.length, 'tile')} it points at for ${intent.damage}.`;
    }
    case 'strikes':
      return `Lightning on ${plural(intent.tiles.length, 'tile')} for ${intent.damage}. It runs through water.`;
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
  const tail = fell ? `. ${cap(name)} falls` : mired ? `. ${cap(name)} jams` : '';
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
    label: 'Carries lightning',
    tip: "In water, Wren's Bolt runs through it. Zap the water to reach it.",
  },
  chain: {
    label: 'Chain',
    tip: 'Yanks the first unit or house in line toward it.',
  },
  frost: {
    label: 'Frost',
    tip: 'Every other turn, its pool freezes, and anyone in it too.',
  },
  still: { label: 'Never moves', tip: 'It can’t be moved. Move everything else.' },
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

/**
 * truth15 (ITB critic: armor was invisible, a 3 read as a kill and left it on 1): the inspect line
 * for a unit with armor, "Armor 2: every hit does 2 less, until it is frozen."; null with none.
 */
export function armorWords(def: string): string | null {
  const n = CONTENT.units[def]?.armor ?? 0;
  // depth18: a shatter ignores armor (R-5), so the line says the ice is the way through.
  return n > 0 ? `Armor ${n}: every hit does ${n} less, until it is frozen.` : null;
}

/** The tag chips a unit shows in the inspect panel, in a fixed order. */
export function unitTags(u: Unit): UiTagId[] {
  const d = CONTENT.units[u.def];
  if (!d) return [];
  const out: UiTagId[] = [];
  if (d.conductive) out.push('conducts');
  if (d.attack.kind === 'line' && (d.attack.drag ?? 0) > 0) out.push('chain');
  if (d.attack.kind === 'flood' && d.attack.frost) out.push('frost');
  if (d.boss && d.move === 0) out.push('still');
  return out;
}

/**
 * A Drowned's health for the inspect panel. D-032: a boss's attack no longer grows when it is
 * wounded, so there is no wounded line (`woundedAt` is always null; the shape stays for the HUD).
 */
export function healthWords(u: Unit): {
  hp: number;
  maxHp: number;
  wounded: boolean;
  woundedAt: number | null;
  text: string;
} {
  return {
    hp: u.hp,
    maxHp: u.maxHp,
    wounded: false,
    woundedAt: null,
    text: `${u.hp} / ${u.maxHp} health`,
  };
}

/** "The Anchor" from the region's boss label ("The Anchor in the blowhole"). */
function bossName(region: string | null | undefined): string | null {
  const label = region
    ? CONTENT.text.regions[region as keyof typeof CONTENT.text.regions]?.boss
    : null;
  return label?.match(/^The \w+/)?.[0] ?? null;
}

/** How each region boss ends (qa 12): the title names it. */
const BOSS_END: Readonly<Record<string, { verb: string; note: string }>> = {
  // hud13 (audit #14): no second place name (the fight is "The Reedwater", not "the mill dam").
  'The Dredger': { verb: 'is down!', note: 'The weirs hold. The tide turns.' },
  'The Anchor': { verb: 'is down!', note: 'Its chain goes slack. The tide turns.' },
  'The Choir': { verb: 'falls silent!', note: 'The song stops. The tide turns.' },
};

/**
 * bossfeel15: the boss set-piece's words. The banner names the fall, then one story beat that
 * leads into the region's boss scene (story.json) without telling it, then one hero's line.
 */
const BOSS_FALL: Readonly<
  Record<string, { title: string; story: string; who: WrightId; line: string }>
> = {
  'The Dredger': {
    title: 'The Dredger sinks!',
    story: 'Its old wheel splinters. The Reedwater runs clear.',
    who: 'wren',
    line: 'Hang on. That wheel...',
  },
  'The Anchor': {
    title: 'The Anchor lets go!',
    story: 'Its chain goes slack. The cliffs can breathe.',
    who: 'osric',
    line: 'Hm. I know that anchor.',
  },
  'The Choir': {
    title: 'The Choir falls silent!',
    story: 'The song stops mid-note. The fens go still.',
    who: 'hesper',
    line: 'Wait. I know that song.',
  },
};
const ENGINE_FALL = {
  title: 'You broke the Engine!',
  story: 'It stops turning. The bay goes still.',
  who: 'osric' as WrightId,
  line: 'About time, you rusty old thing.',
};

/**
 * The set-piece banner for a boss battle won (`bossDefeated` or `engineBroken`), or null for any
 * other win. `alive` are the heroes still standing: a downed hero says nothing, and another
 * standing hero is not handed their line.
 */
export function bossFallWords(
  reason: string,
  region: string | null | undefined,
  alive: readonly WrightId[],
): { title: string; note: string; who: WrightId | null; line: string | null } | null {
  const f =
    reason === 'engineBroken'
      ? ENGINE_FALL
      : reason === 'bossDefeated'
        ? BOSS_FALL[bossName(region) ?? '']
        : undefined;
  if (!f) return null;
  const speaks = alive.includes(f.who);
  return {
    title: f.title,
    note: f.story,
    who: speaks ? f.who : null,
    line: speaks ? f.line : null,
  };
}

/** The battle's end words for the result panel. `region` names the boss that fell. */
export function resultWords(
  outcome: 'won' | 'lost',
  reason: string,
  region?: string | null,
  near = true,
): { title: string; note: string } {
  if (outcome === 'won') {
    if (reason === 'bossDefeated') {
      const name = bossName(region);
      const end = name ? BOSS_END[name] : undefined;
      if (name)
        return {
          title: `${name} ${end?.verb ?? 'is down!'}`,
          note: end?.note ?? 'The tide turns.',
        };
      return { title: 'The boss is down!', note: 'The tide turns.' };
    }
    if (reason === 'engineBroken')
      return { title: 'You broke the Engine!', note: 'The storm is over.' };
    if (reason === 'shoreCleared')
      return { title: 'Shore cleared!', note: 'Every Drowned is beaten. Nice work.' };
    return { title: 'You held on!', note: 'The tide goes out. For now.' };
  }
  // A loss never blames (D-032): "So close!" only for a real near miss (refine3 #10, critic2:
  // it read wrong after nine turns of doing nothing), else plainly that the Drowned held. Then
  // what happened and a way back in. The note is the cause (D-030b, `lossCause`); these are its
  // stand-ins when the battle is not known.
  const title = near ? 'So close!' : LOST_TITLE;
  if (reason === 'wrightsDown') return { title, note: 'All three heroes are down. Try again?' };
  return { title, note: 'The town took too many hits. Try again?' };
}

/** A loss that was not a near miss (refine3 #10). */
export const LOST_TITLE = 'The Drowned held the shore. Try again?';

/**
 * Was this loss a real near miss (refine3 #10)? The foe was nearly beaten: a boss down to its last
 * quarter of health (2 or less counts too), or a battle lost on its last turn, or with a single
 * Drowned of 2 health or less left on the board. Anything else gets the plain title.
 */
export function nearMiss(b: Pick<BattleState, 'kind' | 'turn' | 'turnLimit' | 'units'>): boolean {
  const foes = b.units.filter((u) => u.side === 'drowned' && u.hp > 0);
  if (b.kind === 'boss') {
    const boss = foes.find((u) => isBossDef(u.def));
    if (!boss) return true;
    return boss.hp <= Math.max(2, Math.ceil(boss.maxHp / 4));
  }
  if (b.turnLimit > 0 && b.turn >= b.turnLimit) return true;
  return foes.length === 0 || (foes.length === 1 && (foes[0]?.hp ?? 0) <= 2);
}

/**
 * What happened, warmly, with one tip for next time (D-030b, D-032: never blame).
 * `lastHits` is the houses hit in the turn that ended it (`b.turn`, its `houseHit` events).
 *   "3 house hits on turn 2 were too much for the town. Tip: End turn warns you first."
 */
export function lossCause(reason: string, b: Pick<BattleState, 'turn'>, lastHits: number): string {
  if (reason === 'wrightsDown')
    return `Your last hero went down on turn ${b.turn}. Tip: red marks show who gets hit.`;
  if (lastHits <= 0) return `The town fell on turn ${b.turn}. Tip: End turn warns you first.`;
  // One hit on a house costs the town 1 (D-032, refine2 #4, hearts18): the same count as the top
  // bar and the "Town hits" stat beside it, so the numbers always add up.
  const hits = lastHits === 1 ? '1 house hit' : `${lastHits} house hits`;
  return `${hits} on turn ${b.turn} ${lastHits === 1 ? 'was' : 'were'} too much for the town. Tip: End turn warns you first.`;
}

/**
 * Stars for a won battle (battles13): ★ the win, +★ per goal met (`battleGoals`). With the goals,
 * the words name what to do next time; without them (an old save), the D-032 house words.
 */
export function starWords(
  stars: 1 | 2 | 3,
  housesHit?: number,
  goals?: readonly { text: string; state: string }[],
): string {
  if (goals && goals.length > 0) {
    if (stars === 3) return 'Three stars! Every goal met.';
    const missed = goals.filter((g) => g.state !== 'met').map((g) => g.text.toLowerCase());
    const n = stars === 2 ? 'Two stars' : 'One star';
    return missed.length > 0 ? `${n}. Next time: ${missed.join(' and ')}.` : `${n}.`;
  }
  if (stars === 3) return 'Three stars! Not a house touched.';
  // critic5 #11: a lost star comes with one plain tip for how to keep it next time.
  const tip = 'Tip: before End turn, sink or push any Drowned aiming red at a house.';
  if (stars === 2) return `Two stars! Only one house hit. ${tip}`;
  const hit = housesHit && housesHit > 1 ? `${housesHit} houses were hit` : 'Houses were hit';
  return `One star. ${hit}. ${tip}`;
}

/** The Hint button (D-032): free and unlimited. */
export const HINT_WORDS = {
  label: 'Hint',
  tip: 'Shows a good next move.',
} as const;

/** Undo and Restart turn (D-032): undo anything this turn, step by step. */
export const UNDO_WORDS = {
  label: 'Undo',
  tip: 'Takes back your last move or ability.',
  none: 'Nothing to undo yet.',
  restart: 'Restart turn',
  restartTip: 'Put everything back to the start of this turn.',
} as const;

/** Beside a boss battle's bare turn number (no turn limit): "Turn 3 · Boss" (refine3 #10). */
export const BOSS_TURN_WORDS = 'Boss';

/**
 * hearts18: one health story. The run's health (the code's glass) is the town's: each house hit
 * costs the town 1, shown with the house icon and the word "Town". Hearts are the heroes' alone
 * (the ♥ on a portrait, the coloured pips over a hero).
 */
export const TOWN_WORD = 'Town';

/** The town's health in words: "Town 7 of 10". */
export function townWords(n: number, max: number): string {
  return `${TOWN_WORD} ${n} of ${max}`;
}

/** One hero's health at the end of a battle. */
export interface HeroHealth {
  id: WrightId;
  hp: number;
  max: number;
  /** Fallen, eaten or at 0: out for the rest of the battle. */
  down: boolean;
}

/** The heroes who fought this battle, with their health as it ended (roster order). */
export function heroHealth(
  b: Pick<BattleState, 'units' | 'roster'>,
  maxOf: (id: WrightId) => number = () => 3,
): HeroHealth[] {
  const ids = (b.roster ?? WRIGHT_IDS) as readonly WrightId[];
  return ids.map((id) => {
    const u = b.units.find((x) => x.id === id && x.side === 'wright');
    const max = u?.maxHp ?? maxOf(id);
    const hp = u ? Math.max(0, u.hp) : 0;
    return { id, hp, max, down: !u || hp <= 0 };
  });
}

/**
 * hearts18 (casual panel 17: "Hearts full!" after Osric was hit): the heroes' health, true.
 * "All heroes unhurt" only when it is; else each hurt hero by name: "Osric hurt (2/3)",
 * "Hesper down". Hero health comes back in full next battle, so this is a report, not a cost.
 */
export function heroHealthLine(heroes: readonly HeroHealth[]): { text: string; hurt: boolean } {
  const hurt = heroes.filter((h) => h.down || h.hp < h.max);
  if (hurt.length === 0)
    return {
      text: heroes.length === 1 ? `${WRIGHT_NAME[heroes[0]!.id]} unhurt` : 'All heroes unhurt',
      hurt: false,
    };
  return {
    text: hurt
      .map((h) =>
        h.down ? `${WRIGHT_NAME[h.id]} down` : `${WRIGHT_NAME[h.id]} hurt (${h.hp}/${h.max})`,
      )
      .join(' · '),
    hurt: true,
  };
}

export interface ResultStat {
  label: string;
  value: string;
  tone?: 'bad';
}

export interface ResultPanel {
  title: string;
  note: string;
  stats: ResultStat[];
  /** The town repaired, or a clean win: the one good line. */
  good: string | null;
  /** hearts18: the heroes' health, by name ("All heroes unhurt", "Osric hurt (2/3)"). */
  heroes: { text: string; hurt: boolean };
  /** What happens to the run now. null when there is nothing true to say (a battle with no run). */
  foot: string | null;
  /** The primary button. */
  go: string;
  /** D-030a: the retry button's words when this loss can be played again, else null. */
  retry: string | null;
  /**
   * With a retry: the words of the button that ends the run instead (it raises `continue`), or
   * null when nothing ends the run here (the battle the tutorial teaches).
   */
  end: string | null;
}

/**
 * Everything the result panel says, from the finished battle and the run it settled into.
 *  - Houses (qa 11, hud5): a house is never knocked down, only hit, and each hit is one mark of
 *    glass. So the panel counts hits only ("Houses hit"), beside the glass they cost; a count of
 *    houses ("untouched 1 / 2" beside "hit 7") read as if the numbers disagreed.
 *  - Wrights (qa 10): a wright eaten or felled is counted as down; "Health lost" alone read 0
 *    after all three were eaten.
 *  - The run (qa 9, 16): "Saved" only when a standard run goes on; a finished run offers its end.
 */
export function resultPanel(
  outcome: 'won' | 'lost',
  reason: string,
  b: BattleState,
  run: { glass: number; glassMax: number; stage: string; mode: string } | null,
  mended: number,
  loss: { lastHits?: number; retry?: RetryOffer } = {},
): ResultPanel {
  const base = resultWords(
    outcome,
    reason,
    b.kind === 'boss' ? b.regionId : null,
    outcome === 'lost' ? nearMiss(b) : true,
  );
  // D-030b: a loss says what lost it, in one line.
  const words =
    outcome === 'lost' && loss.lastHits !== undefined
      ? { ...base, note: lossCause(reason, b, loss.lastHits) }
      : base;
  const retry = outcome === 'lost' ? (loss.retry ?? null) : null;
  const lost = b.stats.housesHit;
  // The glass as the battle left it, then the mending on its own line (polish7, critic6 P2-1):
  // "Glass left 3 / 7" beside "Houses hit 4", then "mends 1 → 4 / 7", so the numbers add up.
  const max = run ? run.glassMax : b.glassMax;
  const after = run ? run.glass : b.glass;
  const left = Math.max(0, after - mended);
  const stats: ResultStat[] = [
    // Each hit on a house costs the town 1 (D-032, refine2 #4, hearts18), so the panel counts the
    // town, as the top bar does: "Town hits 4" beside "Town left 6 / 10".
    { label: 'Town hits', value: String(lost), ...(lost > 0 ? { tone: 'bad' as const } : {}) },
    {
      label: 'Town left',
      value: `${left} / ${max}`,
    },
    { label: 'Drowned beaten', value: String(b.stats.kills) },
  ];
  const down = b.stats.wrightsDown;
  if (down > 0) {
    stats.push({
      label: 'Heroes down',
      value: `${down} / ${b.roster?.length ?? WRIGHT_IDS.length}`,
      tone: 'bad',
    });
  }
  // hearts18: harm to the heroes is not the town's. It is its own line, by name and true:
  // "All heroes unhurt", or "Osric hurt (2/3)" (no bare "Hero damage 3" to add up).
  const heroes = heroHealthLine(heroHealth(b));
  const good =
    mended > 0
      ? `${lost === 0 ? 'No house hit! ' : ''}${TOWN_WORD} +${mended}, now ${after} / ${max}.`
      : outcome === 'won' && lost === 0
        ? 'No house hit!'
        : null;
  const over = run?.stage === 'won' || run?.stage === 'lost';
  const standard = run?.mode === 'standard';
  const foot = !run
    ? null
    : over
      ? !standard
        ? null
        : run.stage === 'lost'
          ? 'The run ends here. Thanks for playing!'
          : 'The coast holds. You won the run!'
      : standard && outcome === 'won'
        ? 'Progress saved. A good place for a break.'
        : null;
  // One word on the way out (the e2e suites and the daily card find it by name); the foot line
  // says where it leads. A lost run's way out leads to its summary, and says so (hud4).
  const go = standard && run?.stage === 'lost' ? 'See the run' : 'Continue';
  // D-032: a lost battle can be tried again, as often as you like, from its start.
  if (retry === 'tutorial')
    return {
      ...words,
      stats,
      good,
      heroes,
      foot: 'This one is practice. Try it as often as you like.',
      go,
      retry: RETRY_LABEL,
      end: null,
    };
  if (retry)
    return {
      ...words,
      stats,
      good,
      heroes,
      foot: 'Start this battle over with the town as it was. No limit.',
      go,
      retry: RETRY_LABEL,
      end: GIVE_UP_LABEL,
    };
  return { ...words, stats, good, heroes, foot, go, retry: null, end: null };
}

/** The loss panel's retry button (D-030a, D-032). */
export const RETRY_LABEL = 'Try again';

/** The loss panel's quiet way out: the only way a run ends now (D-032). */
export const GIVE_UP_LABEL = 'Give up the run';

/**
 * The blow that breaks a boss into its next shape (the Maelstrom into the Engine, R-11.8): the
 * readout's two parts and the banner that marks the moment. `next` is the def it becomes.
 */
/** The boss as one name: the Choir's three singers dive and rise together. */
const bossWho = (def: string): string => (def === 'singer' ? 'the Choir' : who(def));

/** "The Dredger dives" (bosses14): the boss sinks at half health and calls Drowned up. */
export function diveWords(def: string): { title: string; note: string } {
  return { title: `${cap(bossWho(def))} dives`, note: 'Sink the Drowned it calls to bring it up.' };
}

/**
 * "The Dredger rises" (bosses14): its called Drowned are gone. polish14: it marks its next blow in
 * the coming Drowned turn and lands it the turn after, so the note says that, not "next turn".
 */
export function riseWords(def: string): { title: string; note: string } {
  return { title: `${cap(bossWho(def))} rises`, note: 'It marks its next blow, then strikes.' };
}

export function phaseWords(next: string): {
  breaks: string;
  wakes: string;
  title: string;
  note: string;
} {
  const prev = Object.values(CONTENT.units).find((u) => u.nextPhase === next);
  const name = who(next);
  const a = CONTENT.units[next]?.attack;
  const note =
    a?.kind === 'strikes'
      ? `Lightning on ${plural(a.count, 'tile')} a turn now, ${a.damage} each`
      : 'It fights on in a new shape';
  return {
    breaks: prev ? `breaks ${who(prev.id)}` : 'breaks it',
    wakes: `wakes ${name}`,
    title: `${cap(name)} wakes`,
    note: prev ? `${cap(who(prev.id))} is broken · ${note}` : note,
  };
}

/** A one-line tip for a weather card, from text.json ("Bolt a soggy crowd."). */
export function weatherTip(kind: WeatherKind): string | null {
  return CONTENT.text.weather[kind]?.tip ?? null;
}

/** The deploy help line. D-032: wrights auto-deploy, so it only says they are ready. */
export const DEPLOY_HELP = 'Your heroes are in place. Tap one to start.';

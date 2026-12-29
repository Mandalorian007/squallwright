/**
 * Marks drawn over the board: hover, selection reach and targets, the Drowned's telegraphs
 * (signal fills, arrows, lob arcs), spawn marks, the Almanac's weather band and a static
 * preview of an action (chains, pushes, bumps, damage pips, house hits, kills).
 *
 * Colour rules (docs/design.md): signal orange only for an enemy hit on a tile; charge for your
 * lightning and focus; rime for cold; weather as hatching, never a fill. Icons, not text.
 */
import type { Mesh } from '@thunderclap-engine/engine/render';
import { t } from '../content/copy';
import { type HeroEntry, heroMap } from '../content/registry';
import { onColourBlind, THREAT_STD, type ThreatHues, threatHues } from '../game/a11y/cb';
import { DX, DY } from '../rules/geom';
import type { AlmanacCard, Coord, GameEvent, Intent, Preview } from '../rules/types';
import { downWord, heroDowns } from '../ui/outcome';
import { HOUSE_CHIP, SPAWN_LABEL } from '../ui/words';

import type { Assets } from './assets';
import type { boardQuery } from './board-query';
import { type BoltPath, boltPath } from './bolt-path';
import { GLOW, HEX, lin, lin3 } from './colors';
import type { Drawer, Rgba } from './draw';
import { HitDiff } from './hit-diff';
import {
  type Attacker,
  CATCH,
  CHAIN,
  DIG,
  DIR_X,
  DIR_Y,
  type DragMark,
  FROST,
  type HitSink,
  intentDrag,
  intentPointer,
  intentTiles,
  MAX_LANES,
  type Pointer,
  SOAK,
} from './intents';
import { type BoardSpace, HOUSE_H, LAND_Y, ROOF_H, standOf, topOf } from './layout';
import type { BoardModel, UnitView } from './model';
import { nudgeX, nudgeZ } from './nudge';
import type { BoardBadge } from './overlays-dom';

/**
 * es37 (panel23l-b #2: "❄ freezes" on the Spanish board): the stopped chips' words, read through
 * copy once (a language change reloads the page) and not per frame.
 */
let chipTags: { freezes: string; skips: string } | null = null;
const chipTag = () =>
  (chipTags ??= { freezes: t('juice.tag.freezes'), skips: t('juice.tag.skips') });

/** calm16: how many spawn marks carry the "Drowned rise here next turn" words at once. */
const SPAWN_NAMED_MAX = 2;

/**
 * Albedo kept by a self-lit mark: almost none, so a lamp beside it can't light it past white (a
 * house lamp is a point light at the tile's corner, and right next to it its light is many times
 * the moon's). The colour comes from self-light instead, divided by this to match (board4b).
 */
/** edges16: an up-screen attack line's extra start offset and its head's stop short (tiles). */
const UP_FROM = 0.12;
const UP_SHORT = 0.04;
/** legible18: an attack line onto a unit ends this short of its centre (the head at the edge). */
const ONTO_SHORT = 0.24;
const SELF_K = 0.025;
/**
 * board13: the move range's hue. One meaning per colour (research "calm diagram"):
 * red/orange = the Drowned's hits only, white = your move, the hero's own colour = your ability's
 * aim, gold = houses/objectives. See src/render/README.md.
 */
// legible18 (visual panel 17 #2: the cyan range vanished on teal water and sat on Osric's own
// mint): the move range is a cool white, an inset frame on its dark keyline, a soft wash and
// a centre dot. It reads on grass, water, ice and mud, and in grey, and it is none of the aim
// hues (gold, mint, blue), none of the threat red and squarer than the aim brackets.
export const MOVE_HEX = '#f4f6ff';
/** Frame9: the done check's offset toward the camera from a wright's feet (world units, x and z). */
const DONE_NEAR = 0.3;
/**
 * The overlay marks' light layer. The house lamps light layer 1 only, so they skip the marks:
 * a lamp sits at its tile's corner, and its falloff there lit pale marks past white (board4b).
 */
export const MARK_LAYER = 2;
/**
 * The light a flat, upward mark on MARK_LAYER takes from the scene: the battle's ambient plus
 * the moon at its 0.7 slope (render/index.ts AMBIENT and MOON; the lamps skip the layer).
 */
const FLAT = ((): number[] => {
  const amb = lin3('#6f8f9e', 0.6);
  const moon = lin3('#a9c2cc', 1.35);
  return [0, 1, 2].map((i) => amb[i]! + moon[i]! * 0.7);
})();
/**
 * A matte mark (glow5): no emissive at all, so nothing of it reaches bloom (the emissive target
 * always blooms, whatever its level). Its albedo is `hex` at output level `k` divided by the
 * flat light, so it shows as that colour at `k` under the moon, and dims and flashes with the
 * board. Selections, hover, deploy and the cue are all matte: quieter than every light.
 */
function matte(hex: string, alpha: number, k: number): [number, number, number, number] {
  const c = lin(hex, alpha, k);
  return [c[0] / FLAT[0]!, c[1] / FLAT[1]!, c[2] / FLAT[2]!, alpha];
}
/**
 * Charge as a hue, not a light: the palette's charge squared in linear space, a pale gold. At a
 * matte level it reads as the lightning's colour, where plain charge at that level is cream and
 * hard to tell from the move range's bone (glow5).
 */
const CHARGE_HUE = ((): string => {
  const c = lin(HEX.charge);
  const h = (v: number) => {
    const sq = v * v;
    const s = sq <= 0.0031308 ? sq * 12.92 : 1.055 * sq ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, s) * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${h(c[0]!)}${h(c[1]!)}${h(c[2]!)}`;
})();
/** Self-light scale for a flat signal mark (C.sigFlat): its emissive times this matches C.signal. */
const SIG = 1 / SELF_K;
/** A house tile's signal frame at full strength: 0.8 of a plain signal frame's light. */
const HOUSE_GLOW = (GLOW.signal * 0.8) / SELF_K;

/**
 * marks17 (visual panel #3: the orange threat beam sat beside Wren's yellow): every threat mark
 * (hit tiles, the attacker's line, house targets) is one crimson family, well off the heroes'
 * gold, teal and blue in hue, and darker than gold in grey. The DOM threat badges match.
 */
export const THREAT_HEX = THREAT_STD.mark;
const C = {
  signal: lin(THREAT_HEX),
  signalFill: lin(THREAT_HEX, 0.46),
  charge: lin(HEX.charge),
  chargeFill: lin(HEX.charge, 0.14),
  /** Deploy tiles: a quiet bone tint and a hairline (glow5: was a bright cream glow). */
  deploy: matte(HEX.bone, 0.6, 0.16),
  deployFill: matte(HEX.bone, 0.16, 0.22),
  bone: lin(HEX.bone, 0.55),
  // The quiet marks below are matte (`matte`, glow5): lit by the moon only (the lamps skip
  // MARK_LAYER, so none blows out to white) and with no emissive, so none of them blooms.
  /** Hover and pending outlines: crisp bone hairlines (no white floods). */
  hover: matte(HEX.bone, 0.8, 0.26),
  /**
   * Move range: a calm neutral; never charge, so it can't be read as an ability. A bone wash
   * and a whole bone frame on a dark slate keyline, inset so each tile reads on its own; all
   * self-lit far under bloom (board4c: the slate fill alone vanished on a phone).
   */
  // board13 (one meaning per colour): cyan is "your move"; bone/tan read as the wind tiles' tan
  // on the Gale Cliffs (audit #6). A thin frame and a faint wash, never a flood.
  reach: matte(MOVE_HEX, 0.9, 0.62),
  reachFill: matte(MOVE_HEX, 0.06, 0.4),
  /** legible18: the move tile's centre dot (a small diamond), the "step here" sign. */
  reachDot: matte(MOVE_HEX, 0.9, 0.62),
  reachKey: lin(HEX.outline, 0.8),
  /** A reach tile not advised (polish1: a deploy tile that stacks two wrights): a faint frame. */
  reachDim: matte(MOVE_HEX, 0.3, 0.2),
  /** Ability range: charge corner brackets, the player's lightning, quiet until aimed. */
  aim: matte(CHARGE_HUE, 0.85, 0.3),
  aimFill: matte(CHARGE_HUE, 0.1, 0.3),
  /** A skill target's chevrons (brackets): charge hue, matte, never bloomed (glow5). */
  aimMark: matte(CHARGE_HUE, 1, 0.42),
  /** An ability's reach where there is nothing to target (rime1): faint charge hairlines. */
  aimLane: matte(CHARGE_HUE, 0.42, 0.22),
  /** The struck tile in a preview: the brightest charge mark, still matte (glow5). */
  strikeMark: matte(CHARGE_HUE, 1, 0.62),
  /** The ring over a unit standing on a skill target, drawn over its model (glow5). */
  aimRing: matte(CHARGE_HUE, 0.95, 0.5),
  /**
   * chain18: the puddle a Bolt preview charges, a calm wash in Wren's gold (the aim's family, so
   * it is the tile's one aim mark with the bolt's path, never a layer of its own).
   */
  aimWet: matte('#ffcf33', 0.11, 0.45),
  /**
   * The selected wright (hud8): a bright bone double ring under its feet, a ripple, and a frame
   * on its tile. Bone, never a hero hue or gold: Wren's own colour is gold, so a gold or hero
   * ring read as "selected" when nothing was (critic8 P1). Hue-free, so it reads on all three.
   */
  selRing: matte(HEX.bone, 1, 0.66),
  selFrame: matte(HEX.bone, 0.7, 0.5),
  /** Polish5: the armed ability's tile, a solid bright bone frame (the brightest matte mark). */
  armed: matte(HEX.bone, 1, 0.6),
  /** A planned move's path and end: bone (moving shows no charge). */
  path: matte(HEX.bone, 0.85, 0.28),
  /**
   * fix26a (panel23d bug 2): while the edge-drop bonus is to play for, the chasms beside the land
   * wear a still hairline in the bonus pill's star gold: "the drop is here" (the rim never drops).
   */
  dropGoal: matte('#f7b538', 0.7, 0.4),
  /** hero29: a move tile that sets up a chasm drop: the same star gold, brighter (it is a choice). */
  setupDrop: matte('#f7b538', 1, 0.7),
  setupDropFill: matte('#f7b538', 0.3, 0.5),
  setupShatterFill: matte('#5ab8ff', 0.3, 0.5),
  /** hero29: a move tile that sets up a shatter: Hesper's ice blue (the lance's). */
  setupShatter: matte('#5ab8ff', 1, 0.7),
  rime: lin(HEX.rime, 0.9),
  /**
   * preview13: the lance's beads (Hesper to the unit it strikes), matte. marks17b: in Hesper's
   * blue, like a chain in its caster's colour; gold is Wren's alone.
   */
  lanceHot: matte('#5ab8ff', 1, 0.75),
  /** preview13: the storm wall a hurl slams into on the board's rim: bright white, matte (glyph9). */
  stormWall: lin(HEX.whitewash, 1, 1.4),
  rimeFill: lin(HEX.rime, 0.22),
  gale: lin(HEX.gale, 0.3),
  push: matte(HEX.bone, 0.95, 0.3),
  /**
   * The HP your action takes from a Drowned ("-N"): matte bone, no emissive (critic5: in charge
   * at a glow it bloomed white over the board and read as a fourth light).
   */
  harm: matte(HEX.bone, 1, 0.55),
  ghost: matte(HEX.bone, 0.6, 0.24),
  kill: lin(HEX.charge, 0.95),
  edge: lin(HEX.outline, 0.9),
  tide: lin(HEX.tide, 0.5, 2),
  /** The water a dig or flood leaves: tide, lifted to read on the night board. Unlit. */
  water: lin(HEX.tide, 0.62, 2.6),
  ripple: lin(HEX.whitewash, 0.35),
  /** A tile a preview floods: tide, matte (glyph9: it glowed at 0.1, and every emissive blooms). */
  tideMark: matte(HEX.tide, 0.55, 0.6),
  /** A Drowned's previewed step: the charge hue, matte (glyph9: was a charge glow). */
  enemyStep: matte(CHARGE_HUE, 0.9, 0.4),
  /** A push that goes nowhere: a bone frame, matte (glyph9: was bone at a 0.2 glow). */
  stuck: matte(HEX.bone, 0.7, 0.3),
  /** A hit this preview averts: the ring's ghost, unlit. */
  averted: lin(THREAT_HEX, 0.28),
  /**
   * A house tile's marks sit beside its lamp (a point light at the tile's front corner), which
   * lit the old full-colour frame past white (the L-shaped glows, playtest). These keep almost
   * no albedo and carry their colour as self-light instead, so the lamp can't blow them out.
   */
  houseSignal: lin(THREAT_HEX, 1, SELF_K),
  /**
   * Signal marks lying on the ground (arrows, frames, rings): self-lit like houseSignal. A house
   * lamp lights the ground for about two tiles round, and lit at full colour these went white
   * (the L-shaped glows by the houses were a Drowned's arrow into the house tile, board4b).
   */
  sigFlat: lin(THREAT_HEX, 1, SELF_K),
  /** Charge brackets lying on the ground (hover, strike, squall marks): self-lit, the same way. */
  chgFlat: lin(HEX.charge, 1, SELF_K),
  houseAverted: lin(THREAT_HEX, 0.28, SELF_K),
  /** The chain over a tile it only passes: links, no fill, no frame. */
  link: lin(THREAT_HEX, 0.7, 0.75),
  /**
   * marks15 (casual panel: the pulsing orange spawn squares were the loudest thing on screen):
   * a spawn is a calm violet ripple with a few still bubbles, the Drowned's own family colour
   * (units14), matte and unlit, so it reads as "something comes up here", never as danger now.
   */
  spawnRing: matte('#a98be0', 0.6, 0.34),
  spawnBubble: matte('#d6c6ff', 0.85, 0.46),
  /**
   * marks15 (ITB telegraph): the line from an attacking Drowned to its target tile, drawn over
   * the models with a dark edge so every attacker's aim reads at a glance. Matte threat red.
   */
  threatLine: matte(THREAT_HEX, 1, 1.05),
  /** legible18: the attack line's pale-red core, a light stripe that reads in grayscale. */
  threatCore: matte('#ffb0b5', 1, 1),
  /**
   * board8 (critic: the wind band's white bars read as picket fences, rain's were near
   * invisible): the weather band is a soft wash plus the weather's own moving sign, all matte at
   * one level, so it reads as "the weather falls here" and never as geometry, a threat or a
   * target. The wash: one alpha for every weather; the hue says which.
   */
  /**
   * intro9 (critic8 P2: rain's marks were hard to find on the Gale Cliffs, among the sky's own
   * splash rings): a deeper puddle blue and a rim, so the wet tiles read as a set at a glance.
   */
  // calm15: rain is one flat, darker, cooler tint: wet ground, not a lit puddle.
  rainWash: matte('#2a5f8f', 0.42, 0.36),
  galeWash: matte(HEX.gale, 0.08, 0.4),
  /**
   * intro9 (critic8 P2: frost "looks like a flat white road"): rime at 0.13 over grass went a
   * dull grey-tan. A deeper, more saturated ice cyan reads as frozen on grass and on water.
   */
  // calm15: a cool, mid-value wash (no pane rim): it must sit under every unit in grey.
  frostWash: matte('#5a98b8', 0.3, 0.46),
  /** The signs over the wash: ripples, wind streaks and arrows, flakes. One alpha, matte. */
  rainSign: matte('#bfe9f7', 0.6, 0.5),
  // board13: a wind stripe is weather, not an action: quieter than every target or threat.
  galeSign: matte(HEX.gale, 0.55, 0.5),
  frostSign: matte(HEX.rime, 0.45, 0.55),
};
/**
 * a11y23: the threat family's colours, from one set of hues. Written into C's own arrays, so a
 * flip of the colour-blind setting repaints every threat mark on the next frame with no rebuild.
 */
function paintThreat(h: ThreatHues): void {
  const put = (dst: number[], src: readonly number[]) => {
    for (let i = 0; i < 4; i++) dst[i] = src[i]!;
  };
  put(C.signal, lin(h.mark));
  put(C.signalFill, lin(h.mark, 0.46));
  put(C.averted, lin(h.mark, 0.28));
  put(C.houseSignal, lin(h.mark, 1, SELF_K));
  put(C.sigFlat, lin(h.mark, 1, SELF_K));
  put(C.houseAverted, lin(h.mark, 0.28, SELF_K));
  put(C.link, lin(h.mark, 0.7, 0.75));
  put(C.threatLine, matte(h.mark, 1, 1.05));
  put(C.threatCore, matte(h.core, 1, 1));
}
paintThreat(threatHues());
onColourBlind(() => paintThreat(threatHues()));
/** a11y23: the threat mark's linear colour in force (tests read the palette swap through it). */
export const threatSignal = (): Readonly<Rgba> => C.signal;

/** board8: the band's marks on a tile a unit stands on: kept, but well under the unit. */
const BAND_OCCUPIED = 0.3;
/** marks15: the spawn ripple's ring colour (tests tell its rings from a selection's). */
export const SPAWN_RING: Readonly<Rgba> = C.spawnRing;

/**
 * D-032 ready glow: a soft ring in each wright's hero colour (vision "Loud hero colours"),
 * matte so it never blooms; it breathes while the wright still has a move or an ability.
 */
const READY: Record<string, Rgba> = heroMap((h: HeroEntry) => matte(h.color.base, 1, h.ready ?? 1));
/**
 * Refine2 (critic-casual #2): an ability's valid target tiles are a solid wash in the hero's
 * colour with a whole frame, not faint corner brackets; its empty lines keep dim brackets in the
 * same hue. Fill, frame, lane per wright. Frame4 (refine4 #9, critic3: "the lit targets were
 * faint chevrons"): the wash is near solid, as strong as a move tile's, with a whole frame in
 * the hero's colour, and a unit on a target gets its ring in that colour too.
 */
const AIM_HERO: Record<string, readonly [Rgba, Rgba, Rgba]> = heroMap(({ color: { base } }) => [
  matte(base, 0.78, 0.95),
  matte(base, 1, 1.1),
  matte(base, 0.55, 0.6),
]);
/**
 * hero10 (critic9 P1: a beetle on a lit target or threat tile nearly vanished): a tile fill
 * under a standing unit draws at this share of its alpha. Its frame, brackets and ring keep full
 * strength, so the tile still reads as lit, and the unit on top reads first.
 */
export const UNDER_UNIT = 0.3;
/** marks17: a hit tile's dashed frame under a standing unit (its plate and the line carry it). */
const UNDER_FRAME = 0.25;
const READY_DEFAULT: Rgba = matte(HEX.bone, 1, 0.9);

/** Screen-right in world xz under the camera's yaw (the camera looks along (-1, -, -1)). */
const RIGHT_X = Math.SQRT1_2;
const RIGHT_Z = -Math.SQRT1_2;

/** The camera's yaw: an upright mark turned by it faces the camera. */
const YAW = Math.PI / 4;

/** Lift above a tile's top so marks never z-fight it. */
const ABOVE = 0.012;

/**
 * hurl12: where a unit's outcome chip (DOWN!, the push's skull, "❄ skips") hangs from, tiles
 * toward the tile's near corner: it sits on the unit's own tile, just under its feet (0.46 put
 * the chip's top on the corner, so the whole chip read as the next tile's).
 */
const CHIP_AT = 0.2;
/**
 * boss18: the tiles (dx, dy pairs) a hero's hanging DOWN! chip covers: below on screen (+x, +y,
 * both) and either side on the same screen row.
 */
const DOWN_COVERS = [1, 0, 0, 1, 1, 1, 1, -1, -1, 1] as const;
/** board13: the most outcome chips a preview shows at once (urgent first). */
const MAX_CHIPS = 3;
/** marks17b: the most peek chips shown at once (ui/peek-chips.ts MAX_CHIPS). */
const PEEK_CHIPS = 2;
/**
 * marks15 (ITB panel #2: houses hid under their badges): a house's threat badge rides clear of
 * the roof's peak (HOUSE_H + ROOF_H = 0.84), so the house itself stays in view under it.
 */
const HOUSE_BADGE = 1.3;
/** marks15: how dim the other Drowned's telegraphs draw while one is inspected. */
const FOCUS_DIM = 0.3;
/** marks15: a spawn's still bubbles, world offsets from the tile centre and size (x, z, r). */
const SPAWN_BUBBLES = [0.14, -0.08, 0.09, -0.1, 0.12, 0.07, 0.02, 0.2, 0.05];

/** fall9: a unit a preview pushes: from (ax, ay) to (bx, by); `dies` there. */
export interface PushLanding {
  unit: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  dies: boolean;
  /** It went over into a chasm (or off the board). */
  fell: boolean;
  /**
   * preview13: Gust hurled it (a Drowned flies until it slams): the path is a dotted flight
   * trail with the arrow's head at the stop, not a solid shove arrow.
   */
  hurl?: boolean;
}

/** fall9: the push preview's arrow, Osric's teal (the hero who pushes), matte. */
export const PUSH_ARROW: Rgba = matte('#38d39f', 1, 1.1);

/** One static preview mark, built once per showPreview. */
interface Mark {
  mesh:
    | 'frame'
    | 'brackets'
    | 'arrow'
    | 'cross'
    | 'burst'
    | 'quad'
    | 'cube'
    | 'ball'
    | 'hatch'
    | 'ring'
    | 'dashFrame'
    | 'hitRing'
    | 'flake'
    | 'thinFrame'
    | 'zigzag';
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rot: number;
  c: Rgba;
  emissive: number;
  /** 0: steady; 1: blink (lost pips, house hits). */
  blink: number;
  /** A mesh not in the named set (damage numbers); overrides `mesh`. */
  direct?: Mesh;
  /**
   * A standing glyph ("-N", the kill skull) with its centre at (ax, ay, az): kept on screen
   * and clear of the HUD each frame (glyph9). The glyph and its edge share one centre.
   */
  glyph?: boolean;
  /** Drawn over every model (no depth test): a preview's target ring (readable1). */
  top?: boolean;
  /**
   * marks17b: the board tile (x, y) the mark gives way on when a Drowned will hit it this frame
   * (Rime's beads): the threat and its line are the marks that stay there.
   */
  yield?: Coord;
  /** A glyph's clearance over its unit's health plate, CSS px (0: none). */
  over?: number;
  ax?: number;
  ay?: number;
  az?: number;
}

/** What a board tap did: refused, or accepted as a move or an ability target. */
export type TapKind = 'refused' | 'move' | 'ability';

/** How long a tap flash lasts, seconds. */
const FLASH_S = 0.35;

export interface Selection {
  unit: string;
  reach: readonly Coord[];
  targets: readonly Coord[];
  /** An aimed ability's other in-reach tiles (empty lines too), drawn dim (rime1). */
  lane?: readonly Coord[];
  /** Reach tiles that would stack this wright with another on screen, drawn dim (polish1). */
  crowded?: readonly Coord[];
  /**
   * Polish5 (critic4 #18): the tile the armed ability waits on (first tap made, Confirm next).
   * It is marked strongly and the other targets draw dim, so the choice reads at a glance.
   */
  armed?: Coord | null;
  /**
   * clarity12: with no ability chosen, the Drowned the picked hero's ability can hit from here,
   * marked in the hero's colour beside the move tiles, so "what can she do" shows on select.
   */
  peek?: readonly Coord[];
  /**
   * hero29: with no ability chosen, the move tiles that set a signature move up (scenes/setups.ts)
   * and, for a drop, the Drowned it throws and the chasm it lands in. Still marks, no pulse.
   */
  setups?: {
    readonly tiles: readonly { x: number; y: number; kind: 'drop' | 'shatter' }[];
    readonly throws: readonly { from: Coord; into: Coord }[];
  };
}

/**
 * Refine3 #3 (critic2: "the glow" was hard to find): the Hint's step as the board draws it. The
 * wright, the tile a move ends on (a see-through copy of the wright stands there, index.ts) and
 * the ability's target, if any. While it shows, every other lit tile goes dim.
 */
export interface HintMarks {
  unit: string;
  /** Where the hinted move ends; null for an ability from where the wright stands. */
  move: Coord | null;
  /** The ability's target tile (the step's, or the follow-up after the move); null: none. */
  target: Coord | null;
}

/** How dim the lit tiles a hint does not point at draw. */
const HINT_DIM = 0.3;
/** board13: an aimed ability's empty lines (rime1), a whisper. */
const LANE_DIM = 0.6;
/** How dim the other targets draw while one is armed (polish5). */
const ARMED_DIM = 0.4;
/** marks17: the other targets once a preview shows (a hairline under the faint line). */
const ARMED_FAINT = 0.22;
/** marks17: threats the aimed action leaves alone, and the spawn marks, while aiming. */
const AIM_QUIET = 0.5;
const AIM_HIDE = 0.22;

/** marks17 census: a mark under this alpha is faint (a dimmed, stepped-back telegraph). */
const FAINT = 0.3;

/**
 * marks17 census: the family a colour name belongs to (one mark per family per tile), or null
 * for what is not a mark (dark keylines, the weather's wash and signs, which are ground).
 */
export function censusFamily(name: string, mesh: string): string | null {
  if (name === 'reachKey' || name === 'edge') return null;
  if (/Wash$|Sign$/.test(name)) return null;
  if (name === 'threatLine' || name === 'threatCore') return 'threat-line';
  if (/^(signal|signalFill|sigFlat|houseSignal|link)$/.test(name))
    return mesh === 'arrow' || mesh === 'ball' ? 'threat-line' : 'threat';
  if (/^(averted|houseAverted)$/.test(name)) return 'threat-cancelled';
  if (/^reach/.test(name)) return 'move';
  if (/^aim_/.test(name) || /^aim/.test(name)) return 'aim';
  if (/^(strikeMark|armed)$/.test(name)) return 'aim';
  if (name === 'charge' || name === 'chain') return 'chain';
  if (name === 'chargeFill' || name === 'kill') return 'chain';
  if (/^sel/.test(name)) return 'selected';
  if (/^ready/.test(name)) return 'ready';
  if (/^spawn/.test(name)) return 'spawn';
  if (name === 'harm') return 'hurt-ring';
  // A tile turning to water (a dig, a flood): its pool and ripples are one mark.
  if (/^(water|ripple|tide|tideMark)$/.test(name)) return 'flood';
  return name.replace(/^\?/, 'other-');
}

export class Overlays {
  hoverTile: Coord | null = null;
  /** Refine3 #3: the Hint's step (ghost, thick arrow, other lit tiles dim); null when none. */
  hint: HintMarks | null = null;
  private readonly hintC: [number, number, number, number] = [0, 0, 0, 1];
  /** The last board tap's flash (input3: no silent taps). `flashAt` < 0: start on next draw. */
  private flashX = 0;
  private flashY = 0;
  private flashKind: TapKind | null = null;
  private flashAt = -1;
  private readonly flashC: [number, number, number, number] = [0, 0, 0, 0];
  private readonly flashFill: [number, number, number, number] = [0, 0, 0, 0];
  /** The hovered skill target's brackets, breathing (matte, glow5). */
  private readonly hoverC: [number, number, number, number] = [0, 0, 0, 1];
  /** The tutorial cue's colours, pulsing (matte, glow5). */
  private readonly cueC: [number, number, number, number] = [0, 0, 0, 1];
  private readonly cueFillC: [number, number, number, number] = [0, 0, 0, 0];
  sel: Selection | null = null;
  /** marks15: the Drowned the inspect card is open on; every other intent draws dim. */
  focus: string | null = null;
  /** The first spawn set this battle showed (0: none yet); only it is named in words. */
  private spawnNamed = 0;
  /** D-032: wrights with a move or an ability left (a breathing ring); null: none shown. */
  ready: readonly string[] | null = null;
  private readonly readyC: [number, number, number, number] = [0, 0, 0, 1];
  private readonly selC: [number, number, number, number] = [0, 0, 0, 1];
  /** D-032: damage the Drowned will deal per tile this frame (the threat diamonds). */
  private threat = new Uint16Array(0);
  /** 1 when the tile's threat is a hit with no number (a flood on a house). */
  private threatBare = new Uint8Array(0);
  /** The intent that last counted a house's diamond (one heart per hit, once per intent). */
  private threatStamp = new Uint16Array(0);
  private sinkDmg = 0;
  /** The intent being counted belongs to a Drowned the preview kills: no diamond for it. */
  private sinkGone = false;
  /** While drawing an intent the end-turn forecast stops (critic5 #2): 1 frozen, 2 gone. */
  private sinkStop = 0;
  /** preview13: the stop comes from the previewed action (crossed out on any tile, not houses only). */
  private sinkPv = false;
  /** On a house only a stopped intent aims at (1 frozen, 2 gone): a muted diamond, not red. */
  private threatStop = new Uint8Array(0);
  /**
   * A house a dim (preview-killed) intent aims at: it may get a target glyph, drawn after every
   * intent and only where no diamond stands over the roof (critic P2: the diamond hid the
   * target's middle, and its ends read as a stray orange shape).
   */
  private targetAt = new Uint8Array(0);
  /** The preview's outcome badges (Kills, Saves house, Hits house!, Hurts ...). */
  private outcomes: BoardBadge[] = [];
  /** Units a Drowned will hit this frame (refine3 #5). */
  readonly threatUnits = new Set<string>();
  /** marks15: damage the Drowned will deal each unit this frame (0: a hit with no number). */
  readonly threatDmg = new Map<string, number>();
  /** Every DOM badge for this frame: threat diamonds, then the preview's outcomes. */
  readonly badgesOut: BoardBadge[] = [];
  /** Names for the "Hurts <wright>" badge; the render layer may set real ones. */
  wrightName: (id: string) => string = (id) => id.charAt(0).toUpperCase() + id.slice(1);
  private marks: Mark[] = [];
  /** House tiles a preview hits (their windows dim in the preview). */
  previewHouses: Coord[] = [];
  /** Tutorial cue (D-023): tiles and a unit outlined in charge; null when off. */
  cueTiles: readonly Coord[] | null = null;
  cueUnit: string | null = null;
  /** fix26a: the fallKill bonus is live; the chasm tiles a push can reach are marked. */
  dropGoal = false;
  /** 0 under reduced motion: marks hold still (spawn chevrons, rain). */
  motion = 1;
  /** Which hits the previewed action averts or adds (C13). Its state is set by the layer. */
  readonly diff = new HitDiff();
  /**
   * Where the Anchor's chain leaves its model toward world (dx, dz), into `out` (units lane's
   * `chainPointToward`); null or false: the chain starts at the footprint's edge.
   */
  chainFrom: ((id: string, dx: number, dz: number, out: number[]) => boolean) | null = null;
  /** input12: a unit's ghost alpha now (units' `fadeOf`); its hero plate fades with it. */
  fadeOf: ((id: string) => number) | null = null;
  /** Drowned hits per tile this frame (a unit's hits count on its footprint's top-left). */
  private hits = new Uint8Array(0);
  /** The intent that last counted a tile: one intent counts a unit once (C7). */
  private stamp = new Uint16Array(0);
  private intentNo = 0;
  private lastPreview: Preview | null = null;
  /** Units the preview kills, and where: one skull each (fall then death counts once). */
  private readonly dead = new Map<string, Coord>();
  /**
   * fall9 (critic8 P2: the Gust preview hid where the target lands): each unit the preview
   * pushes, from where it stands to where it ends up, and whether it dies there (falls, drowns,
   * a bump that kills). A thick arrow in Osric's teal joins the two; the board puts a ghost of
   * the unit on a survivor's landing tile and a skull chip on a death's. From the preview's own
   * events, so the preview equals the result.
   */
  readonly landings: PushLanding[] = [];
  /**
   * hurl12 (critic11 P1: a hurl into a wall right behind the unit drew no arrow): each unit the
   * hurl slams where it stands (the storm wall, a unit, a rock or a house on the next tile): a
   * short arrow from it into what it hits, so the throw's direction always reads. x, y, dx, dy.
   */
  readonly slamStubs: number[] = [];
  /** fx11: the preview's cast (Gust's hurl, Rime's lance draw their own marks), or null. */
  private pvCast: Extract<GameEvent, { type: 'cast' }> | null = null;
  /** fx11: where the caster stands as it casts. */
  private pvFrom: Coord = { x: 0, y: 0 };
  /** fx11: Drowned the previewed action freezes and leaves alive: their attacks skip. */
  readonly pvFrozen = new Set<string>();
  /** preview13: Drowned the lance leaves frozen (a "❄" at their feet; "❄ skips" if in pvFrozen). */
  readonly pvWake = new Set<string>();
  /** The preview wins the battle: every spawn mark it cancels draws dim (polish11). */
  private previewWins = false;
  /** How dim a mark the preview shows will vanish draws (the dying's intent, cancelled marks). */
  static readonly VANISH_DIM = 0.28;

  constructor(
    private readonly a: Assets,
    private readonly model: BoardModel,
    private readonly space: BoardSpace,
    private readonly board: ReturnType<typeof boardQuery>,
  ) {
    // marks17: the mark-count probe (scripts/mark-count.mjs) reads the live overlays. Dev only.
    if (import.meta.env?.DEV) (globalThis as { __swMarks?: Overlays }).__swMarks = this;
  }

  private topAt(x: number, y: number): number {
    const t = this.model.tile(x, y);
    return t ? topOf(t.kind) : 0;
  }

  /**
   * Where a flat tile mark lies: the tile's top, but never under the land rim (marks6). Water
   * sits 0.3 under its neighbours, so at its surface the near land columns hid most of a mark
   * and the bobbing water covered the rest: Rime's and Bolt's water targets showed no brackets
   * (critic5). Over water a mark spans the hole at the rim, where every corner is in view.
   */
  private markTop(x: number, y: number): number {
    return Math.max(this.topAt(x, y), LAND_Y);
  }

  /** A flat mark on tile (x, y). */
  private flat(
    d: Drawer,
    mesh: Mark['mesh'],
    x: number,
    y: number,
    c: Rgba,
    emissive: number,
    s = 1,
    lift = 0,
    rot = 0,
  ): void {
    const a = this.a;
    d.mesh(
      a[mesh],
      a.mark,
      this.space.wx(x),
      this.markTop(x, y) + ABOVE + lift,
      this.space.wz(y),
      s,
      1,
      s,
      rot,
      c,
      1,
      emissive,
      false,
    );
  }

  /** Arrow from tile a to tile b (flat, at the higher of the two tops). */
  private arrow(
    d: Drawer,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    c: Rgba,
    e: number,
    len = 0.7,
  ): void {
    const x0 = this.space.wx(ax);
    const z0 = this.space.wz(ay);
    const x1 = this.space.wx(bx);
    const z1 = this.space.wz(by);
    const y = Math.max(this.topAt(ax, ay), this.topAt(bx, by)) + ABOVE + 0.03;
    // Local +x maps to world (cos r, -sin r) in xz.
    const rot = Math.atan2(-(z1 - z0), x1 - x0);
    d.mesh(
      this.a.arrow,
      this.a.mark,
      (x0 + x1) / 2,
      y,
      (z0 + z1) / 2,
      len,
      1,
      0.8,
      rot,
      c,
      1,
      e,
      false,
    );
  }

  private isTarget(x: number, y: number): boolean {
    const t = this.sel?.targets;
    if (!t) return false;
    for (let i = 0; i < t.length; i++) if (t[i]!.x === x && t[i]!.y === y) return true;
    return false;
  }

  /** hero10: a unit stands on (x, y), in view (not sinking or gone). */
  private standing(x: number, y: number): boolean {
    const u = this.model.unitAt(x, y);
    return u !== null && u.lift >= -0.1 && u.alpha >= 0.05;
  }

  /**
   * integrate17: the dig-water check counts a stuck or sunk unit (lifted below the floor) as
   * standing, so its tile gets the unit's marks, not a pool as well (mill-dam).
   */
  private occupied(x: number, y: number): boolean {
    const u = this.model.unitAt(x, y);
    return u !== null && u.alpha >= 0.05;
  }

  private spawnOn(x: number, y: number): boolean {
    const s = this.model.spawns;
    for (let i = 0; i < s.length; i++)
      if (!s[i]!.hidden && s[i]!.x === x && s[i]!.y === y) return true;
    return false;
  }

  private isCrowded(x: number, y: number): boolean {
    const t = this.sel?.crowded;
    if (!t) return false;
    for (let i = 0; i < t.length; i++) if (t[i]!.x === x && t[i]!.y === y) return true;
    return false;
  }

  private isReach(x: number, y: number): boolean {
    const t = this.sel?.reach;
    if (!t) return false;
    for (let i = 0; i < t.length; i++) if (t[i]!.x === x && t[i]!.y === y) return true;
    return false;
  }

  /** marks17b: the guide's cue marks (x, y): a cued tile, or the cued unit standing there. */
  private cued(x: number, y: number): boolean {
    if (this.cueUnit !== null && this.sel?.unit !== this.cueUnit) {
      const u = this.model.unitById(this.cueUnit);
      if (u && !u.gone && Math.round(u.x) === x && Math.round(u.y) === y) return true;
    }
    const t = this.cueTiles;
    if (!t) return false;
    for (let i = 0; i < t.length; i++) if (t[i]!.x === x && t[i]!.y === y) return true;
    return false;
  }

  /** marks17b: a live (not cancelled) Drowned hit lands on (x, y) this frame (intents ran). */
  private threatened(x: number, y: number): boolean {
    const i = y * this.model.w + x;
    return (this.threat[i] ?? 0) > 0 || (this.threatBare[i] ?? 0) > 0;
  }

  private aimHit = false;
  private readonly aimSink: HitSink = (x, y) => {
    if (this.aimHit) return;
    const s = this.sel;
    if (!s) return;
    const a = s.armed;
    if (a && this.lastPreview) {
      // Armed with a preview up: the armed tile and the tiles a push moves units to or from.
      if (a.x === x && a.y === y) this.aimHit = true;
      for (let i = 0; i < this.landings.length && !this.aimHit; i++) {
        const l = this.landings[i]!;
        if ((l.ax === x && l.ay === y) || (l.bx === x && l.by === y)) this.aimHit = true;
      }
      return;
    }
    if (this.isTarget(x, y)) this.aimHit = true;
  };

  /** marks17b: Drowned `u`'s intent hits a tile the current aim is about (aimSink). */
  private onAim(u: UnitView): boolean {
    if (!u.intent) return false;
    const at = this.attacker;
    at.x = Math.round(u.x);
    at.y = Math.round(u.y);
    at.size = u.size;
    at.fx = u.x;
    at.fy = u.y;
    this.aimHit = false;
    intentTiles(at, u.intent, this.aimSink, this.board);
    return this.aimHit;
  }

  /** marks17: an ability is being aimed (its targets show): the board quiets round it. */
  private aiming(): boolean {
    return (this.sel?.targets.length ?? 0) > 0;
  }

  draw(d: Drawer, time: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    // Matte marks take their colour from the moon: a unit's shadow would blot them.
    d.receiveShadow = false;
    this.deploy(d, time);
    this.band(d, time);
    // A preview that wins the battle cancels every mark (tune10): they draw dim, going.
    d.dim = this.previewWins ? Overlays.VANISH_DIM : this.aiming() ? AIM_HIDE : 1;
    this.spawns(d, time);
    d.dim = 1;
    this.intents(d, time, pulse);
    this.readyRings(d, time);
    this.selection(d, time);
    // units14: no dark plates under the units any more; each unit carries its own soft ground
    // shadow and an ink line (render/units), so the board shows no dark discs.
    this.preview(d, time);
    this.hintMarks(d, time);
    const h = this.hoverTile;
    if (h && this.model.tile(h.x, h.y)) {
      if (this.isTarget(h.x, h.y)) {
        // An ability tile under the pointer: charge brackets and a hairline, no flood.
        this.flat(d, 'thinFrame', h.x, h.y, C.aim, 0, 0.94, 0.004);
        const hc = this.hoverC;
        const k = 1.1 + 0.25 * pulse;
        for (let i = 0; i < 3; i++) hc[i] = C.aimMark[i]! * k;
        hc[3] = 1;
        this.flat(d, 'brackets', h.x, h.y, hc, 0, 0.94, 0.005);
      } else this.flat(d, 'thinFrame', h.x, h.y, C.hover, 0, 0.96, 0.004);
    }
    this.flash(d, time);
    this.drops(d);
    this.cue(d, time);
    d.receiveShadow = true;
  }

  /** Flash the tile a tap landed on: refused taps soft bone, accepted ones the mode's colour. */
  tapFlash(x: number, y: number, kind: TapKind): void {
    this.flashX = x;
    this.flashY = y;
    this.flashKind = kind;
    this.flashAt = -1;
  }

  private flash(d: Drawer, time: number): void {
    const k = this.flashKind;
    if (!k || !this.model.tile(this.flashX, this.flashY)) return;
    if (this.flashAt < 0) this.flashAt = time;
    const t = (time - this.flashAt) / FLASH_S;
    if (t >= 1) {
      this.flashKind = null;
      return;
    }
    const fade = (1 - t) * (1 - t);
    const src = k === 'ability' ? C.aim : k === 'move' ? C.path : C.hover;
    const c = this.flashC;
    const f = this.flashFill;
    for (let i = 0; i < 3; i++) {
      c[i] = src[i]!;
      f[i] = src[i]!;
    }
    c[3] = src[3]! * fade;
    // A refused tap is the softest: a faint fill under the outline, never a flood.
    f[3] = (k === 'refused' ? 0.1 : 0.16) * fade;
    // The outline grows a touch as it fades, so the eye catches the spot.
    const s = 0.9 + 0.1 * t;
    if (k === 'refused' && this.motion > 0) {
      // input12 (critic11 P1): a refused tap shakes its tile's marks side to side, a "no".
      const u = Math.sin(t * Math.PI * 6) * (1 - t) * 0.07;
      const x = this.flashX;
      const y = this.flashY;
      const wx = this.space.wx(x) + u * RIGHT_X;
      const wz = this.space.wz(y) + u * RIGHT_Z;
      const top = this.markTop(x, y) + ABOVE;
      const a = this.a;
      d.mesh(a.quad, a.mark, wx, top, wz, 0.94, 1, 0.94, 0, f, 1, 0, false);
      d.mesh(a.thinFrame, a.mark, wx, top + 0.007, wz, s, 1, s, 0, c, 1, 0, false);
      return;
    }
    this.flat(d, 'quad', this.flashX, this.flashY, f, 0, 0.94);
    this.flat(d, 'thinFrame', this.flashX, this.flashY, c, 0, s, 0.007);
  }

  // ── Deploy tiles: "the lit tiles". A quiet bone tint and a hairline that breathes a little,
  //    matte (glow5: no emissive, no bloom), so the three lights stay three.
  private deploy(d: Drawer, time: number): void {
    const tiles = this.model.deploy;
    if (tiles.length === 0) return;
    const breathe = 0.5 + 0.5 * Math.sin(time * 2.2);
    for (let i = 0; i < tiles.length; i++) {
      const p = tiles[i]!;
      if (!this.model.tile(p.x, p.y)) continue;
      const held = this.model.unitAt(p.x, p.y) !== null;
      const k = held ? 0.55 : 1;
      this.flat(d, 'quad', p.x, p.y, C.deployFill, 0, 0.9);
      this.flat(d, 'thinFrame', p.x, p.y, C.deploy, 0, 0.8 + 0.03 * breathe * k, 0.003);
    }
  }

  // ── Tutorial cue (D-023): charge brackets on the cued tiles, a charge frame round the cued
  //    unit's whole footprint, both pulsing so the eye goes there first.
  /**
   * fix26a (panel23d bug 2): the edge-drop bonus's drops. Every chasm tile with standable land
   * beside it (where a push can come from) gets a still gold hairline, no pulse, so it holds
   * under reduced motion too and never competes with a threat or the aim.
   */
  private drops(d: Drawer): void {
    if (!this.dropGoal) return;
    const m = this.model;
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        if (m.tile(x, y)?.kind !== 'chasm') continue;
        let rim = false;
        for (const k of ['N', 'E', 'S', 'W'] as const) {
          const n = m.tile(x + DX[k], y + DY[k])?.kind;
          rim ||= n === 'ground' || n === 'water' || n === 'ice';
        }
        if (rim) this.flat(d, 'thinFrame', x, y, C.dropGoal, 0, 0.9, 0.006);
      }
  }

  private cue(d: Drawer, time: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    // Charge hue (focus is the player's), matte (glow5): no emissive, so it never blooms, and
    // off the lamps' layer, so it never blows out to white (playtest, board4b). The pulse is in
    // its colour: a little brighter than a skill target, so the eye goes there first.
    const cc = this.cueC;
    const cf = this.cueFillC;
    const k = 1.05 + 0.35 * pulse;
    for (let i = 0; i < 3; i++) {
      cc[i] = C.aimMark[i]! * k;
      cf[i] = C.aimMark[i]!;
    }
    cf[3] = 0.1 + 0.06 * pulse;
    // Gold brackets mean "your ability can hit this" and nothing else (critic5): a cued tile
    // gets them only while it is a target of the armed ability. Any other cued tile (a spawn
    // mark, the water a bolt would run through) gets a pulsing charge hairline instead, and
    // none at all while a wright is picked and no cued tile is her target or move: the cue
    // then belongs to another step, and it stayed through the next wright's selection (critic5).
    const tiles = this.cueTiles;
    let show = tiles !== null;
    if (tiles && this.sel) {
      show = false;
      for (let i = 0; i < tiles.length && !show; i++) {
        const p = tiles[i]!;
        show = this.isTarget(p.x, p.y) || this.isReach(p.x, p.y);
      }
    }
    if (tiles && show) {
      for (let i = 0; i < tiles.length; i++) {
        const p = tiles[i]!;
        if (!this.model.tile(p.x, p.y)) continue;
        // board13 (audit #3/#4): the cue no longer floods and brackets every tile of an aimed
        // line (a second bright cross over the aim). A target with a unit on it gets the pulsing
        // brackets; an empty target is left to the aim's own hairline; other cued tiles keep
        // their pulsing hairline, with no fill.
        if (this.isTarget(p.x, p.y)) {
          if (!this.standing(p.x, p.y)) continue;
          this.flat(d, 'brackets', p.x, p.y, cc, 0, 1.06 + 0.05 * pulse, 0.008);
        } else if (!this.threatened(p.x, p.y)) {
          // marks17b (two marks a tile): a cued tile the Drowned will hit already wears the
          // threat and its line, the brightest marks there: the cue's hairline gives way.
          this.flat(d, 'thinFrame', p.x, p.y, cc, 0, 0.9 + 0.04 * pulse, 0.008);
        }
      }
    }
    if (this.cueUnit === null) return;
    // marks17b (two marks a tile): the picked wright already wears the selection ring; the cue's
    // brackets round her would be a third mark beside her plate.
    if (this.sel && this.sel.unit === this.cueUnit) return;
    const u = this.model.unitById(this.cueUnit);
    if (!u || u.gone) return;
    const ux = Math.round(u.x);
    const uy = Math.round(u.y);
    const n = u.size;
    const cx = this.space.wx(ux) + (n - 1) / 2;
    const cz = this.space.wz(uy) + (n - 1) / 2;
    let top = 0;
    for (let yy = uy; yy < uy + n; yy++)
      for (let xx = ux; xx < ux + n; xx++) top = Math.max(top, this.topAt(xx, yy));
    const y = top + ABOVE + 0.009;
    // Brackets that breathe out past the footprint, clear of the unit's feet.
    const s = n * (1.18 + 0.08 * pulse);
    d.mesh(this.a.brackets, this.a.mark, cx, y, cz, s, 1, s, 0, cc, 1, 0, false);
  }

  // ── The Almanac's weather band ("the stripes"): each kind a soft wash in its own hue and its
  //    own moving sign over it (critic2 C12; board8: the old hatch bars read as fences and
  //    walls, and rain's were near invisible). calm15: rain is the flat wash alone; gust one
  //    still arrow along the push; frost a dim rime flake. All matte at one level,
  //    under the threats (signal) and the targets (hero gold). A squall marks its tiles with a
  //    charge bolt, the lightning it will be.
  private band(d: Drawer, time: number): void {
    const card: AlmanacCard | null = this.model.card;
    if (!card) return;
    const m = this.model;
    const a = this.a;
    if (card.kind === 'squall') {
      for (let i = 0; i < card.marks.length; i++) {
        const p = card.marks[i]!;
        // A faint charge hatch, the band's own sign; never brackets, which mean "your ability
        // can hit this" (critic3: squall marks and skill targets were the same white).
        this.flat(d, 'hatch', p.x, p.y, C.chgFlat, SIG * 0.12, 1, 0.002);
        const wx = this.space.wx(p.x);
        const wz = this.space.wz(p.y);
        const wy = this.topAt(p.x, p.y) + 0.42;
        d.mesh(a.bolt, a.mark, wx - 0.02, wy, wz - 0.02, 1.3, 1.3, 1.3, YAW, C.edge, 1, 0, false);
        // Self-lit and dim (0.35 of charge): lamp-lit at full colour it flared white (critic3).
        d.mesh(a.bolt, a.mark, wx, wy, wz, 1.1, 1.1, 1.1, YAW, C.chgFlat, 1, SIG * 0.35, false);
      }
      return;
    }
    if (card.kind !== 'rain' && card.kind !== 'gust' && card.kind !== 'frost') return;
    const kind = card.kind;
    const wash = kind === 'frost' ? C.frostWash : kind === 'rain' ? C.rainWash : C.galeWash;
    const sign = kind === 'frost' ? C.frostSign : kind === 'rain' ? C.rainSign : C.galeSign;
    // board13 (research "one thing pulses at a time"): the band's sign holds still; the arrow
    // already says which way, and weather must stay in the quiet ground band.
    void time;
    // Gust: the push in world xz, its turn for a flat mark, and the across axis.
    const dir = kind === 'gust' ? card.dir : undefined;
    const dx = dir ? DIR_X[dir] : 0;
    const dy = dir ? DIR_Y[dir] : 0;
    const rot = Math.atan2(-dy, dx);
    for (let b = 0; b < card.bands.length; b++) {
      const idx = card.bands[b]!;
      const n = card.axis === 'row' ? m.w : m.h;
      for (let i = 0; i < n; i++) {
        const x = card.axis === 'row' ? i : idx;
        const y = card.axis === 'row' ? idx : i;
        // Polish5 (critic5 #6): a chasm is a hole (the terrain draws a void there), so the band
        // skips it rather than hang its marks over nothing.
        const t = m.tile(x, y);
        if (!t || t.kind === 'chasm') continue;
        // Critic5 #12: a unit stands clear of its band. Its tile's marks go faint (white bars hid
        // a beetle), and the sign keeps off it.
        const on = m.unitAt(x, y);
        const occupied = !!on && !on.gone;
        const keep = d.dim;
        if (occupied) d.dim = keep * BAND_OCCUPIED;
        // calm15: the wash fills the tile (an inset square read as one more outline).
        this.flat(d, 'quad', x, y, wash, 0, 0.97, 0.001);
        const wx = this.space.wx(x);
        const wz = this.space.wz(y);
        const top = this.markTop(x, y) + ABOVE;
        // calm15 (panel: "puddle outlines, ring decals and wet dashes sit at the same weight as
        // gameplay"): weather is a flat tint and, at most, one quiet sign. Rain is the wash
        // alone (no rim, ripples or drops); frost a pale wash and a dim flake; a gust one arrow
        // down the tile (the side streaks read as dashes).
        if (kind === 'frost') {
          if (!occupied) this.flat(d, 'flake', x, y, sign, 0, 0.5, 0.008, YAW);
        } else if (dir && !occupied) {
          d.mesh(a.arrow, a.mark, wx, top + 0.006, wz, 0.34, 1, 0.38, rot, sign, 1, 0, false);
        }
        d.dim = keep;
      }
    }
  }

  // ── Spawn marks: where a Drowned will surface (hidden ones never shown).
  //    marks15 (casual panel #1: "the glowing orange squares are the loudest thing on screen and
  //    nothing explains them"): a calm violet ripple on the ground, two still rings and three
  //    still bubbles, in the Drowned's own colour family (units14). No signal red (red is "you get
  //    hit now"), no glow, no pulse. The floor label (collectBadges) names it.
  private spawns(d: Drawer, time: number): void {
    void time;
    const s = this.model.spawns;
    const a = this.a;
    for (let i = 0; i < s.length; i++) {
      const m = s[i]!;
      if (m.hidden) continue;
      this.flat(d, 'ring', m.x, m.y, C.spawnRing, 0, 1.15, 0.004);
      this.flat(d, 'ring', m.x, m.y, C.spawnRing, 0, 0.62, 0.006);
      const wx = this.space.wx(m.x);
      const wz = this.space.wz(m.y);
      const top = this.markTop(m.x, m.y) + ABOVE;
      for (let k = 0; k < SPAWN_BUBBLES.length; k += 3) {
        const r = SPAWN_BUBBLES[k + 2]!;
        d.mesh(
          a.ball,
          a.mark,
          wx + SPAWN_BUBBLES[k]!,
          top + r * 0.5,
          wz + SPAWN_BUBBLES[k + 1]!,
          r,
          r * 0.7,
          r,
          0,
          C.spawnBubble,
          1,
          0,
          false,
        );
      }
    }
  }

  // ── Intents: signal fills on each target tile, an arrow or arc from the attacker ──────────
  private intents(d: Drawer, time: number, _pulse: number): void {
    // board13: threats hold still (one pulse at a time: the selection owns it).
    const pulse = 1;
    const units = this.model.units;
    const n = this.model.w * this.model.h;
    if (this.hits.length !== n) {
      this.hits = new Uint8Array(n);
      this.stamp = new Uint16Array(n);
    }
    this.hits.fill(0);
    if (this.threat.length !== n) {
      this.threat = new Uint16Array(n);
      this.threatBare = new Uint8Array(n);
      this.threatStamp = new Uint16Array(n);
      this.threatStop = new Uint8Array(n);
      this.targetAt = new Uint8Array(n);
    }
    this.targetAt.fill(0);
    this.threatStamp.fill(0);
    this.threat.fill(0);
    this.threatBare.fill(0);
    this.threatStop.fill(0);
    const stopped = this.diff.stopped();
    for (let i = 0; i < units.length; i++) {
      const u = units[i]!;
      // A conductive boss standing in water: the water's ripple runs on under it, so the
      // chain's path reads through its tile (bosses.md, the Dredger and the Choir).
      if (this.board.conducting(u)) {
        const x = Math.round(u.x);
        const y = Math.round(u.y);
        // On the water itself, not the rim: the ripple runs under the boss.
        const sink = this.topAt(x, y) - this.markTop(x, y) + 0.008;
        this.flat(d, 'ring', x, y, C.tide, 0, 0.92, sink);
        this.flat(d, 'ring', x, y, C.tide, 0, 0.66, sink);
      }
      // boss18: a jammed boss (mired: Bolt reached it in the mud) skips its dig, so its telegraph
      // goes the moment the jam lands, not at the enemy phase (it read as a stale threat).
      if (u.gone || !u.intent || u.side !== 'drowned' || u.frozen || u.mired) continue;
      // A Drowned already dying (hit to 0, the death pose, sinking or eaten) threatens no one:
      // its square goes with it, not after its death plays out (ux10, critic9).
      if (u.hp <= 0 || u.pose === 'die' || u.lift < -0.1) continue;
      // One the preview kills draws its intent dim: the board shows it will not happen. So does
      // one the end-turn forecast stops (critic5 #2: the weather freezes it first): End turn says
      // "Houses safe", so its house wears a muted frost diamond, never the red one.
      // preview13 (threat cancel): an attack the previewed action stops (it kills or freezes the
      // Drowned) is crossed out where it would land, on any tile, so the player watches the
      // danger go before committing. A win's preview only dims them (the shore is cleared).
      const pvStop =
        this.lastPreview && !this.previewWins
          ? this.pvFrozen.has(u.id)
            ? 'frozen'
            : this.dead.has(u.id)
              ? 'gone'
              : undefined
          : undefined;
      const weather = stopped.get(u.id);
      const stop =
        weather ?? (this.lastPreview && this.pvFrozen.has(u.id) ? 'frozen' : undefined) ?? pvStop;
      d.dim = (this.lastPreview && this.dead.has(u.id)) || stop ? Overlays.VANISH_DIM : 1;
      // marks15 (casual panel #2: "attacks down-right" means nothing on a diamond board): while
      // one Drowned is inspected, only its telegraph keeps full strength, so the card's "the tile
      // it points at" is the one lit tile. Counting (plates, badges) is unchanged.
      this.sinkGone = d.dim < 1;
      const f = this.focus;
      if (f !== null && f !== u.id && this.model.byId.get(f)?.side === 'drowned')
        d.dim *= FOCUS_DIM;
      // marks17: while aiming, a threat the aimed action leaves alone steps back, so the line
      // the action changes is the one that reads; it comes back when the aim is dropped.
      else if (d.dim === 1 && this.aiming() && !this.hurt.has(u.id)) d.dim = AIM_QUIET;
      // marks17b (two marks a tile): while aiming, a threat that lands on a tile the aim is
      // about (a target, the armed tile, where a push lands) steps back to a whisper there: the
      // aim and the tile's plate or badge already fill its two marks.
      if (d.dim > AIM_HIDE && this.aiming() && this.onAim(u)) d.dim = AIM_HIDE;
      this.sinkStop = stop === 'frozen' ? 1 : stop ? 2 : 0;
      this.sinkPv = !weather && pvStop !== undefined;
      const it = u.intent as { damage?: number };
      this.sinkDmg = typeof it.damage === 'number' ? it.damage : 0;
      this.intent(d, u, u.intent, time, pulse);
      this.sinkGone = false;
      this.sinkStop = 0;
      this.sinkPv = false;
      d.dim = 1;
    }
    this.houseTargets(d, pulse);
    // board13 (audit #12: one number per tile): the 3D "×N" badge repeated what the DOM threat
    // badge already sums, so it is no longer drawn.
    this.collectBadges();
  }

  /** D-032: the DOM badges for this frame: a diamond per threatened tile, then the outcomes. */
  private collectBadges(): void {
    const out = this.badgesOut;
    out.length = 0;
    this.threatUnits.clear();
    this.threatDmg.clear();
    const m = this.model;
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        const i = y * m.w + x;
        const n = this.threat[i]!;
        if (n === 0 && this.threatBare[i] === 0) {
          const st = this.threatStop[i];
          if (st) {
            const stopped = st === 1 ? 'frozen' : 'gone';
            // marks17 (one chip a target): a house the preview saves wears its "Saves house"
            // chip alone, not the muted diamond as well.
            if (m.tile(x, y)?.kind === 'house' && !this.outcomeAt(x, y)) {
              out.push({ kind: 'threat', x, y, n: 0, lift: HOUSE_BADGE, house: true, stopped });
            }
            // marks15: a cancelled hit on a unit needs no badge either: its tile's dim ghost
            // ring and the unit's plain plate (no threatened pips) say it won't land.
            // board13: an empty tile's cancelled hit needs no badge; its hatch goes with it.
          }
          continue;
        }
        if (m.tile(x, y)?.kind === 'house') {
          // marks17 (one chip a target): a "Hits house!" chip already says it.
          if (this.outcomeAt(x, y)) continue;
          // board13 (audit #12): a house hit wears a house badge, its number the hearts it
          // costs, never a damage diamond that reads like a unit's.
          out.push({ kind: 'threat', x, y, n, lift: HOUSE_BADGE, house: true });
          continue;
        }
        // marks15 (casual panel #2: the red numbered diamonds on heroes read as nothing, or as
        // turn order): a threatened unit wears no badge. Its own HP plate shows the pips the hit
        // will take, hollow and red-rimmed, or a skull when it is lethal (health.ts). One mark.
        const v = m.unitAt(x, y);
        if (v && !v.gone) {
          this.threatUnits.add(v.id);
          this.threatDmg.set(v.id, (this.threatDmg.get(v.id) ?? 0) + n);
        }
        // board13 (audit #2/#12, Into the Breach): an empty tile's hit is read from its hatch
        // and the attacker's arrow alone; numbers go only where something takes the damage (a
        // beetle beside four empty tiles drew a cluster of five diamonds).
      }
    }
    // fix26d (preview honesty: a Rime-shielded hero's plate still showed the blow it won't
    // take): a hero's pips at risk are the rules' forecast of the turn as shown (`heroRisk`),
    // never the telegraph sum, so the plate says what End turn does to her.
    const risk = this.diff.heroRisk();
    if (risk) {
      for (const u of m.units) {
        if (u.side !== 'wright' || u.gone) continue;
        const n = risk.get(u.id) ?? 0;
        if (n > 0) {
          this.threatUnits.add(u.id);
          this.threatDmg.set(u.id, n);
        } else this.threatDmg.delete(u.id);
      }
    }
    // Polish5 (critic4 #16): a wright done for the turn wears a small check (her model stays,
    // dimmed), placed before the chips so they keep off it. Frame9 (critic8 P2): at her own
    // feet, on the near side of her tile (the camera sits off +x +z), riding her live position:
    // the tile's left corner it had sat under the next wright's model, and read as hers.
    const rd = this.ready;
    if (rd) {
      for (let ui = 0; ui < m.units.length; ui++) {
        const u = m.units[ui]!;
        if (u.gone || u.side !== 'wright' || rd.includes(u.id)) continue;
        // marks17b (two marks a tile): a done wright picked to look at wears the selection
        // ring and her plate; the check comes back when she is let go.
        if (this.sel?.unit === u.id) continue;
        out.push({
          kind: 'done',
          x: u.x,
          y: u.y,
          lift: 0.05,
          // daily31 (panel23g-a: "Wren's ✓ pill touches Osric's head" on a diagonal): the
          // check steps aside with her, so it stays under her own feet.
          ox: DONE_NEAR + nudgeX(u.nudge),
          oz: DONE_NEAR + nudgeZ(u.nudge),
          self: ui,
        });
      }
    }
    // Spawn marks say what they are (critic-casual #1): "Next turn" painted on the marked tile's
    // floor (refine3 #5), and only while it is empty: a unit standing there keeps the mark, but
    // no words over it (critic2: a NEXT TURN pill sat on a hero).
    // marks15: named once per battle ("Drowned rise next turn" on the first set of spawn
    // marks); after that the violet ripple alone says it, one mark per thing.
    // marks17: while aiming, the spawn labels hide (the ripples dim) and come back after.
    if (!this.previewWins && !this.aiming()) {
      const sp = m.spawns;
      let key = 0;
      for (let k = 0; k < sp.length; k++) {
        const mk = sp[k]!;
        if (!mk.hidden) key += (mk.x * 97 + mk.y + 1) * (k + 1);
      }
      if (key !== 0 && this.spawnNamed === 0) this.spawnNamed = key;
      // calm16: the battle now opens on its whole set of marks (R-10.1b), up to six. Two named
      // marks say it; more stacked their words into one another, so a mark next to a named one
      // keeps only its ripple.
      let named = 0;
      let ax = -9;
      let ay = -9;
      for (let k = 0; key === this.spawnNamed && named < SPAWN_NAMED_MAX && k < sp.length; k++) {
        const mk = sp[k]!;
        if (mk.hidden) continue;
        const on = m.unitAt(mk.x, mk.y);
        if (on && !on.gone) continue;
        // marks17 (B3: "Drowned rise" ran under a roof): the words lie on the floor, so a house,
        // rock or peak on a nearer tile (+x, +y: the camera looks from there) covers them. Such a
        // mark keeps its ripple and no words; better no label than one under a roof.
        if (this.screened(mk.x, mk.y)) continue;
        if (Math.max(Math.abs(mk.x - ax), Math.abs(mk.y - ay)) <= 1) continue;
        named++;
        ax = mk.x;
        ay = mk.y;
        out.push({
          kind: 'spawn',
          x: mk.x,
          y: mk.y,
          text: SPAWN_LABEL,
          lift: 0.02,
        });
      }
    }
    for (const b of this.outcomes) out.push(b);
    // hint9 (critic8 P0): with nothing previewed, a hero the end-turn forecast takes (wind into
    // a chasm, a Drowned's blow) wears the same red skull chip at their feet, so the board
    // warns before End turn, never only after it.
    // Only while the player can act (`ready` set): not over the Drowned's turn as it plays.
    // Not twice: an armed End turn's forecast preview already chips the fall (ally8).
    // (A plain loop: this runs every frame, no closures.)
    let chipped = false;
    for (const b of this.outcomes) if (b.kind === 'down') chipped = true;
    if (!this.lastPreview && !chipped && this.ready !== null) {
      for (const d of this.diff.doomed()) {
        // marks15 (ITB panel #3: "DOWN!" sat beside Wren but meant Hesper): pinned at the
        // doomed hero's own feet like the preview's chip, never stepped aside onto a neighbour.
        out.push(this.downChip(d.x, d.y, downWord(d)));
      }
      // truth15 (ITB critic: "Frost froze Wren without warning"): a hero the weather will freeze
      // wears the snowflake chip the Drowned wear, "❄ freezes", like any blow the turn brings.
      for (const c of this.diff.chilled()) {
        out.push({
          kind: 'threat',
          stopped: 'frozen',
          chill: true,
          text: chipTag().freezes,
          n: 0,
          x: c.x,
          y: c.y,
          lift: 0,
          ox: 0.46,
          oz: 0.46,
          below: true,
        });
      }
    }
  }

  /** marks17: an outcome chip (a house saved or hit) sits on (x, y). */
  private outcomeAt(x: number, y: number): boolean {
    for (const b of this.outcomes) {
      if ((b.kind === 'save' || b.kind === 'hit') && b.x === x && b.y === y) return true;
    }
    return false;
  }

  /**
   * marks17: something tall stands just nearer the camera than (x, y), over where its floor
   * words lie: a rock or peak on a side neighbour (+x or +y), or a house there or on the tile
   * diagonally in front (its roof reaches up into the words).
   */
  private screened(x: number, y: number): boolean {
    const m = this.model;
    for (let k = 0; k < 3; k++) {
      const t = m.tile(x + (k === 1 ? 0 : 1), y + (k === 0 ? 0 : 1));
      if (!t) continue;
      if (t.kind === 'house' || (k < 2 && (t.kind === 'rock' || t.kind === 'mountain')))
        return true;
    }
    return false;
  }

  /**
   * D-032 ready glow, made loud (critic-casual: "a ready glow I could clearly notice" was not
   * seen): a ring that ripples out from each wright that can act every second and a half. Still
   * holds when motion is reduced. hero10 (critic9 P1: Wren vanished on her own gold wash): the
   * glow lies on the tile's edge, a dark keyline and a breathing frame in her colour, with no
   * fill; her dark plate (`plates`) sits inside it.
   */
  private readyRings(d: Drawer, time: number): void {
    const r = this.ready;
    if (!r || r.length === 0) return;
    // board13 (research: only the single most urgent thing pulses): the ready frames hold
    // still; the picked hero's ripple or the aimed target is the one thing that moves.
    void time;
    const breathe = 0.7;
    for (const id of r) {
      // hud8: the picked wright wears the bone selection ring alone; her hero ring under it made
      // the two read as one mark.
      if (this.sel?.unit === id) continue;
      // marks17: while aiming, the other wrights' ready frames fall to a hairline.
      d.dim = this.aiming() ? AIM_HIDE : 1;
      const u = this.model.unitById(id);
      if (!u || u.gone) continue;
      const x = Math.round(u.x);
      const y = Math.round(u.y);
      const t = this.model.tile(x, y);
      if (!t) continue;
      // fall9 (critic8: a flat yellow smear as Wren fell): a wright going over into a chasm, or
      // sinking, leaves her ring behind; it lit the void's mouth until she was gone.
      if (t.kind === 'chasm' || u.lift < -0.1) continue;
      const base = READY[id] ?? READY_DEFAULT;
      const c = this.readyC;
      const k = 0.85 + 0.25 * breathe;
      for (let j = 0; j < 3; j++) c[j] = base[j]! * k;
      c[3] = 0.95;
      this.flat(d, 'frame', x, y, C.reachKey, 0, 1.02, 0.005);
      this.flat(d, 'frame', x, y, c, 0, 0.97, 0.006);
      this.flat(d, 'frame', x, y, c, 0, 0.93, 0.0065);
    }
    d.dim = 1;
  }

  /** Count one intent's hit on (x, y): a unit's on its footprint's top-left, once per intent. */
  private count(x: number, y: number): void {
    const m = this.model;
    const v = m.unitAt(x, y);
    const cx = v ? Math.round(v.x) : x;
    const cy = v ? Math.round(v.y) : y;
    if (cx < 0 || cy < 0 || cx >= m.w || cy >= m.h) return;
    const i = cy * m.w + cx;
    if (this.stamp[i] === this.intentNo && this.hits[i]! > 0) return;
    this.stamp[i] = this.intentNo;
    this.hits[i] = Math.min(255, this.hits[i]! + 1);
  }

  /** A frost tile (the Choir): rime, not signal. Cold, dashed like every Drowned telegraph. */
  private frostTile(d: Drawer, x: number, y: number, pulse: number): void {
    const t = this.model.tile(x, y);
    if (!t) return;
    // Houses are untouched by the song: frame only.
    if (t.kind !== 'house') this.flat(d, 'quad', x, y, C.rimeFill, 0, 0.92);
    this.flat(d, 'dashFrame', x, y, C.rime, GLOW.rime * (0.6 + 0.4 * pulse), 0.92, 0.003);
    // A flake: frozen, not struck (the ring is for hits).
    this.flat(d, 'flake', x, y, C.rime, GLOW.rime * (0.7 + 0.3 * pulse), 1, 0.01, YAW);
  }

  /**
   * The water a dig or flood leaves (C9): a tide pool with two ripples where ground turns to
   * water. Unlit: what the tile becomes, not a light.
   */
  private waterTile(d: Drawer, x: number, y: number, time: number): void {
    if (this.model.tile(x, y)?.kind !== 'ground') return;
    this.flat(d, 'quad', x, y, C.water, 0, 0.9, 0.004);
    const ph = this.motion > 0 ? (time * 0.5) % 1 : 0.5;
    for (let k = 0; k < 2; k++) {
      const r = ((ph + k * 0.5) % 1) * 0.7 + 0.35;
      this.flat(d, 'ring', x, y, C.ripple, 0, r, 0.008, 0);
    }
  }

  /**
   * A tile the Anchor's chain runs over without catching: links along the lane, nothing else.
   * No fill, no frame, no ring, barely lit: it reads as a chain lying there, not a hit.
   */
  private chainTile(d: Drawer, x: number, y: number, rot: number): void {
    const lx = Math.cos(rot) * 0.32;
    const lz = -Math.sin(rot) * 0.32;
    const wx = this.space.wx(x);
    const wz = this.space.wz(y);
    const wy = this.topAt(x, y) + ABOVE + 0.01;
    for (let k = -1; k <= 1; k++) {
      d.mesh(
        this.a.link,
        this.a.mark,
        wx + lx * k,
        wy,
        wz + lz * k,
        1,
        1,
        1,
        rot,
        C.link,
        1,
        GLOW.signalFill * 0.5,
        false,
      );
    }
  }

  /** Links from world point (x0, y0, z0) down to tile (tx, ty)'s top: the chain as thrown. */
  private chainSpan(d: Drawer, x0: number, y0: number, z0: number, tx: number, ty: number): void {
    const x1 = this.space.wx(tx);
    const z1 = this.space.wz(ty);
    const y1 = this.topAt(tx, ty) + ABOVE + 0.02;
    const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const n = Math.max(1, Math.round(len / 0.3));
    const rot = Math.atan2(-(z1 - z0), x1 - x0);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      d.mesh(
        this.a.link,
        this.a.mark,
        x0 + (x1 - x0) * t,
        y0 + (y1 - y0) * t,
        z0 + (z1 - z0) * t,
        1,
        1,
        1,
        rot,
        C.link,
        1,
        GLOW.signalFill * 0.5,
        false,
      );
    }
  }

  /** Where the chain drags what it caught: one arrow per tile, and how it ends. */
  private dragMarks(d: Drawer, m: DragMark): void {
    if (m.resisted) return;
    let x = m.x;
    let y = m.y;
    for (let k = 0; k < m.steps; k++) {
      this.arrow(d, x, y, x + m.dx, y + m.dy, C.sigFlat, SIG * GLOW.signal, 0.62);
      x += m.dx;
      y += m.dy;
    }
    if (m.fall && m.bx === m.x && m.by === m.y) {
      // Lost in a chasm at the end of the drag.
      this.flat(d, 'cross', x, y, C.kill, 0, 0.6, 0.02, YAW);
    } else if (m.fall) {
      // Dragged into the eye: eaten.
      this.arrow(d, x, y, m.bx, m.by, C.sigFlat, SIG * GLOW.signal, 0.62);
      this.flat(d, 'cross', x, y, C.kill, 0, 0.6, 0.02, YAW);
    } else if (m.bump) {
      // Stopped by a blocker: a bump (1 each; a house is hit).
      const bx = (x + m.bx) / 2;
      const by = (y + m.by) / 2;
      this.flat(d, 'burst', bx, by, C.sigFlat, SIG * GLOW.signal, 0.5, 0.06);
    }
    // Where it ends up: the same ghost frame a push preview leaves (C9: "pulled to here").
    if (m.steps > 0 && !(m.fall && m.bx === m.x && m.by === m.y)) {
      this.flat(d, 'frame', x, y, C.ghost, 0, 0.82, 0.004);
    }
  }

  /**
   * A tile the Drowned will hit: a signal fill and a dashed signal frame (the dashes set it
   * apart from charge brackets and reach frames by shape, a11y R1). A house gets no fill, so
   * its lamp glow and the threat don't merge, and a target over its roof instead.
   */
  private hitTile(d: Drawer, x: number, y: number, pulse: number, flags: number): void {
    const t = this.model.tile(x, y);
    if (!t) return;
    const house = t.kind === 'house';
    // The previewed action stops every hit here (C13): the ring's ghost, unlit, no target.
    if (this.diff.cleared(x, y)) {
      if (house)
        this.flat(d, 'dashFrame', x, y, C.houseAverted, (0.28 * 0.5) / SELF_K, 0.92, 0.003);
      else this.flat(d, 'dashFrame', x, y, C.averted, 0, 0.92, 0.003);
      if (!house) this.flat(d, 'hitRing', x, y, C.averted, 0, 1, 0.006, YAW);
      return;
    }
    // marks17b (two marks a tile): an empty tile a dig floods shows its water and the
    // attacker's line; no one stands there to hurt, so the hit marks under them say nothing more.
    if (flags & DIG && !house && !this.occupied(x, y)) return;
    // A flood only soaks: ground turns to water (drawn by waterTile), a unit takes nothing.
    const soak = (flags & SOAK) !== 0 && !house;
    // hero10: under a standing unit the wash and hatch step back; the dashed frame and the ring
    // (drawn round the unit's plate) still say "hit here", and the unit reads on top.
    const dim = d.dim;
    if (!house && this.occupied(x, y)) d.dim = dim * UNDER_UNIT;
    if (!house && !(flags & DIG)) {
      this.flat(d, 'quad', x, y, C.signalFill, GLOW.signalFill * (0.7 + 0.3 * pulse), 0.92);
    }
    // D-032: hatching, so an attack tile reads by pattern as well as by colour (colour-blind safe).
    // legible18 (visual panel 17, gray/95-bt2: the red tile went to a faint grey smudge): the
    // hatch is dark ink over the red wash, hazard tape, so the tile reads by value in grey too.
    if (!house && !soak) {
      if (d.dim < dim) d.dim = dim * UNDER_FRAME;
      this.flat(d, 'hatch', x, y, C.edge, 0, 0.9, 0.005);
    }
    d.dim = dim;
    if (house) {
      // marks17 (two marks a tile): a live hit on a house is the attacker's line and the red
      // house badge over the roof; the dashed frame was a third mark saying the same. Only a
      // hit going away (dimmed) keeps its frame, the ghost of the threat.
      const glow = (GLOW.signal * 0.6 * (0.6 + 0.4 * pulse)) / SELF_K;
      if (this.sinkGone) this.flat(d, 'dashFrame', x, y, C.houseSignal, glow, 0.92, 0.003);
      // A live hit puts the red number diamond over the roof, and a stopped one a muted diamond:
      // either says it all. Only a preview-killed intent's house may keep a (dim) target.
      if (this.sinkGone && !this.sinkStop) this.targetAt[y * this.model.w + x] = 1;
      return;
    }
    // marks17 (two marks a tile): a unit under the hit already wears the attacker's line and its
    // plate's red-rimmed pips; its tile's frame steps back to a hairline and loses its ring.
    const under = this.occupied(x, y);
    if (under) d.dim = dim * UNDER_FRAME;
    // legible18: a dark keyline under the dashes, so the frame keeps an edge in grey.
    this.flat(d, 'frame', x, y, C.reachKey, 0, 0.96, 0.002);
    this.flat(
      d,
      'dashFrame',
      x,
      y,
      C.sigFlat,
      SIG * GLOW.signal * (0.6 + 0.4 * pulse),
      0.92,
      0.003,
    );
    d.dim = dim;
    if (!soak && !under) {
      this.flat(
        d,
        'hitRing',
        x,
        y,
        C.sigFlat,
        SIG * GLOW.signal * (0.75 + 0.25 * pulse),
        1,
        0.008,
        YAW,
      );
    }
  }

  /** Dim targets on houses only a preview-killed intent aims at (no diamond over the roof). */
  private houseTargets(d: Drawer, pulse: number): void {
    const m = this.model;
    const t = this.targetAt;
    for (let i = 0; i < t.length; i++) {
      if (!t[i] || this.threat[i] || this.threatBare[i] || this.threatStop[i]) continue;
      d.dim = Overlays.VANISH_DIM;
      this.target(d, i % m.w, Math.floor(i / m.w), pulse);
      d.dim = 1;
    }
  }

  /** The house-threat target, standing over the roof and turned to face the camera. */
  private target(d: Drawer, x: number, y: number, pulse: number): void {
    const a = this.a;
    const wx = this.space.wx(x);
    const wz = this.space.wz(y);
    const wy = LAND_Y + HOUSE_H + ROOF_H + 0.24;
    // The camera looks along (-1, -, -1): its edge sits a hair further away than the glyph.
    const back = 0.02;
    d.mesh(a.targetEdge, a.mark, wx - back, wy, wz - back, 1, 1, 1, YAW, C.edge, 1, 0, false);
    const glow = GLOW.signal * (0.7 + 0.3 * pulse);
    d.mesh(a.target, a.mark, wx, wy, wz, 1, 1, 1, YAW, C.signal, 1, glow, false);
  }

  /**
   * One intent, from the table in intents.ts: every tile it hits gets a hit mark, a tile it digs
   * gets a tide hatch as well (it will turn to water), and its pointer draws as an arrow or a
   * lob arc. No allocation: the sink and the scratch attacker and pointer live on the class.
   */
  private intent(d: Drawer, u: UnitView, it: Intent, time: number, pulse: number): void {
    const at = this.attacker;
    at.x = Math.round(u.x);
    at.y = Math.round(u.y);
    at.size = u.size;
    at.fx = u.x;
    at.fy = u.y;
    this.sinkD = d;
    this.sinkPulse = pulse;
    this.sinkTime = time;
    this.intentNo = (this.intentNo + 1) & 0xffff || 1;
    this.sinkRot = it.kind === 'line' ? (it.dir === 'N' || it.dir === 'S' ? Math.PI / 2 : 0) : 0;
    intentTiles(at, it, this.sink, this.board);
    this.sinkD = null;
    const p = this.pointer;
    // A two-way chain (the Anchor) has a pointer and a drag per lane.
    for (let lane = 0; lane < MAX_LANES; lane++) {
      if (intentDrag(at, it, this.board, this.drag, lane)) this.dragMarks(d, this.drag);
      if (!intentPointer(at, it, p, lane)) continue;
      if (p.kind === 'arc') this.lobArc(d, p.ax, p.ay, p.bx, p.by, time);
      else if (it.kind === 'line' && it.drag && this.chainStart(u, p)) {
        // The chain leaves the anchor on the model's side facing the lane (units2 ask 2).
        const c = this.chainAt;
        this.chainSpan(d, c[0]!, c[1]!, c[2]!, p.bx, p.by);
      } else this.attackLine(d, u, it, p);
    }
  }

  /**
   * marks15 (ITB telegraph; visual panel #5 "you can't tell which Drowned is about to hit what"):
   * one line per attacker, from its feet to the tile it hits, drawn over the models with a dark
   * edge so a crab standing in front of its own arrow no longer hides it. A straight line runs
   * the length of the lane. Same red as the target tile it points at.
   */
  private attackLine(d: Drawer, u: UnitView, it: Intent, p: Pointer): void {
    let bx = p.bx;
    let by = p.by;
    if (it.kind === 'line') {
      // To the lane's last tile on the board: the line covers every tile it hits.
      const dx = p.bx - p.ax;
      const dy = p.by - p.ay;
      for (let k = 1; k < it.length; k++) {
        if (!this.model.tile(bx + dx, by + dy)) break;
        bx += dx;
        by += dy;
      }
    }
    // From the attacker's tile edge (a boss's footprint edge) so the mark never sits on its face:
    // next door this is one bold chevron across the shared edge, ITB style; further, a shaft too.
    // edges16: a target up the screen (towards the far corner) puts the chevron where the
    // attacker's own body stands in the picture (it rises up-screen from its feet), so there
    // the line starts further out and its head sits nearer the target's centre.
    const up = bx - p.ax + (by - p.ay) < 0;
    const from = (u.size >= 2 ? 0.55 : 0.48) + (up ? UP_FROM : 0);
    // legible18 (visual panel 17, gray/95-bt2: the red beam went to a faint grey smudge): the
    // line is brighter, breathes with the threat pulse, and wears a dark edge twice as bold, so
    // its shape reads by value whatever its hue.
    const c = this.threatC;
    const k = 0.82 + 0.18 * this.sinkPulse;
    const base = C.threatLine;
    c[0] = base[0]! * k;
    c[1] = base[1]! * k;
    c[2] = base[2]! * k;
    c[3] = base[3]!;
    // legible18 (stacking): onto a unit, the head stops at the tile's edge, pointing in. The
    // unit's own red-rimmed plate is its target mark, and the head no longer hides under it.
    // boss18 (casual, ITB panels: the Dredger's red line ran over the player's own hero): a dig
    // hits every tile of its lane, so its line spans the lane but runs on the ground, under
    // whoever stands in it; the red hit tiles say who is struck.
    const under = it.kind === 'line' && !!it.dig;
    const onto = !under && this.occupied(bx, by);
    const short = onto ? ONTO_SHORT : up ? UP_SHORT : 0.2;
    this.thickArrow(d, p.ax, p.ay, bx, by, c, 0.9, from, short, false, 0.2, C.threatCore, under);
  }

  /** The Anchor's chain point toward lane pointer `p`, into `chainAt`. */
  private chainStart(u: UnitView, p: Pointer): boolean {
    const f = this.chainFrom;
    if (!f) return false;
    const dx = this.space.wx(p.bx) - this.space.wx(p.ax);
    const dz = this.space.wz(p.by) - this.space.wz(p.ay);
    return f(u.id, dx, dz, this.chainAt);
  }

  private readonly chainAt = [0, 0, 0];
  /** legible18: the attack line's colour this frame (it breathes with the threat pulse). */
  private readonly threatC: [number, number, number, number] = [0, 0, 0, 1];

  private readonly attacker: Attacker = { x: 0, y: 0, size: 1, fx: 0, fy: 0 };
  private readonly pointer: Pointer = { kind: 'arrow', ax: 0, ay: 0, bx: 0, by: 0 };
  private sinkD: Drawer | null = null;
  private sinkPulse = 0;
  private sinkTime = 0;
  private sinkRot = 0;
  private readonly drag: DragMark = {
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    want: 0,
    steps: 0,
    resisted: 0,
    bump: 0,
    bx: 0,
    by: 0,
    fall: 0,
  };
  private readonly sink: HitSink = (x, y, flags) => {
    const d = this.sinkD;
    if (!d) return;
    if (flags & FROST) {
      this.frostTile(d, x, y, this.sinkPulse);
      return;
    }
    if (flags & CHAIN && !(flags & CATCH)) {
      this.chainTile(d, x, y, this.sinkRot);
      return;
    }
    // marks17b (two marks a tile): a dig's water under a standing unit gives way; the unit's
    // plate and the threat say what happens to it, the pool is drawn on open ground.
    const pool = !this.occupied(x, y);
    if (flags & DIG && pool && !this.diff.cleared(x, y)) this.waterTile(d, x, y, this.sinkTime);
    this.hitTile(d, x, y, this.sinkPulse, flags);
    // D-032: threat by shape and number. Hatched (in hitTile) and a diamond with the damage.
    const m = this.model;
    const soakOnly = (flags & SOAK) !== 0 && m.tile(x, y)?.kind !== 'house';
    const onHouse = m.tile(x, y)?.kind === 'house' && !m.unitAt(x, y);
    if (this.sinkStop && !soakOnly && (onHouse || this.sinkPv)) {
      this.threatStop[y * m.w + x] = this.sinkStop;
    }
    if (!this.sinkGone && !soakOnly && !this.diff.cleared(x, y)) {
      const v = m.unitAt(x, y);
      const cx = v ? Math.round(v.x) : x;
      const cy = v ? Math.round(v.y) : y;
      if (cx >= 0 && cy >= 0 && cx < m.w && cy < m.h) {
        const i = cy * m.w + cx;
        if (m.tile(cx, cy)?.kind === 'house') {
          // Refine2 (PM): every hit on a house costs one heart, whatever its damage, so a
          // house's diamond counts hits (the hearts it will cost), once per intent.
          if (this.threatStamp[i] !== this.intentNo) {
            this.threatStamp[i] = this.intentNo;
            this.threat[i] = Math.min(99, this.threat[i]! + 1);
          }
        } else if (this.sinkDmg > 0) this.threat[i] = Math.min(99, this.threat[i]! + this.sinkDmg);
        else this.threatBare[i] = 1;
      }
    }
    // A flood hits only a house; everything else hits what stands there.
    if (!(flags & SOAK) || this.model.tile(x, y)?.kind === 'house') this.count(x, y);
  };

  /**
   * A dashed signal parabola from the spitter's nozzle to tile (bx, by), ending on the hit
   * tile's frame (critic P1-8). Dashes are runs of close dots (the mark meshes turn only about
   * y, so a tilted stroke can't follow the curve); the pattern creeps toward the target.
   */
  private lobArc(d: Drawer, ax: number, ay: number, bx: number, by: number, time: number): void {
    const N = 36;
    const DASH = 3;
    const PERIOD = 5;
    const x0 = this.space.wx(ax);
    const z0 = this.space.wz(ay);
    const x1 = this.space.wx(bx);
    const z1 = this.space.wz(by);
    const ta = this.model.tile(Math.round(ax), Math.round(ay));
    const y0 = (ta ? standOf(ta.kind) : 0) + 0.45;
    const y1 = this.topAt(bx, by) + ABOVE;
    const dist = Math.hypot(x1 - x0, z1 - z0);
    // Low enough that the fall onto the target stays readable past a house's roof.
    const hgt = 0.6 + dist * 0.15;
    // board13: the dashes hold still (one pulse at a time).
    void time;
    const shift = 0;
    for (let i = 0; i <= N; i++) {
      if ((i + PERIOD - shift) % PERIOD >= DASH) continue;
      const t = i / N;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const y = y0 + (y1 - y0) * t + 4 * hgt * t * (1 - t);
      d.mesh(
        this.a.ball,
        this.a.mark,
        x,
        y,
        z,
        0.06,
        0.06,
        0.06,
        0,
        C.signal,
        1,
        GLOW.signal,
        false,
      );
    }
  }

  // ── Selection: two layers that never mix (playtest: "is that move or skill?").
  //    Move range: an unlit bone wash and a whole bone frame on a dark keyline. Ability range: charge
  //    hairlines over a faint charge fill. Only one shows at a time; the selected wright's tile
  //    is always marked, with a bone ring under its feet.
  /** Refine3 #3: a lit tile the hint does not point at draws dim while the hint shows. */
  private hintDim(d: Drawer, x: number, y: number): void {
    const h = this.hint;
    if (!h || this.sel?.unit !== h.unit) return;
    const on =
      (h.move && h.move.x === x && h.move.y === y) ||
      (h.target && h.target.x === x && h.target.y === y);
    d.dim = on ? 1 : HINT_DIM;
  }

  /**
   * hero29: the picked hero's set-up tiles (scenes/setups.ts). A drop tile wears the bonus's star
   * gold (the chasm frames' colour, `drops`): a whole frame and a gold centre, and the Drowned it
   * would throw wears one gold arrow toward the chasm it lands in, framed gold too. A shatter tile
   * wears Hesper's ice blue and a small flake. All still (no pulse), so reduced motion sees the
   * same marks; a tile the Hint does not point at dims with the rest.
   */
  private setupMarks(d: Drawer, s: Selection): void {
    const su = s.setups;
    if (!su) return;
    for (let i = 0; i < su.tiles.length; i++) {
      const p = su.tiles[i]!;
      d.dim = 1;
      this.hintDim(d, p.x, p.y);
      const c = p.kind === 'drop' ? C.setupDrop : C.setupShatter;
      this.flat(
        d,
        'quad',
        p.x,
        p.y,
        p.kind === 'drop' ? C.setupDropFill : C.setupShatterFill,
        0,
        0.86,
        0.004,
      );
      this.flat(d, 'frame', p.x, p.y, C.reachKey, 0, 0.94, 0.005);
      this.flat(d, 'frame', p.x, p.y, c, 0, 0.9, 0.006);
      if (this.occupied(p.x, p.y)) continue;
      if (p.kind === 'drop') {
        this.flat(d, 'quad', p.x, p.y, C.reachKey, 0, 0.27, 0.006, YAW);
        this.flat(d, 'quad', p.x, p.y, c, 0, 0.2, 0.007, YAW);
      } else {
        this.flat(d, 'flake', p.x, p.y, c, 0, 0.42, 0.007, YAW);
      }
    }
    d.dim = 1;
    if (this.hint && this.hint.unit === s.unit) d.dim = HINT_DIM;
    for (let i = 0; i < su.throws.length; i++) {
      const w = su.throws[i]!;
      const sx = Math.sign(w.into.x - w.from.x);
      const sy = Math.sign(w.into.y - w.from.y);
      // The arrow sits on the tile past the Drowned (its body hides its own tile), pointing on;
      // with the chasm right beside it there is no such tile, and the arrow starts under it.
      const far = Math.abs(w.into.x - w.from.x) + Math.abs(w.into.y - w.from.y) > 2 ? 1 : 0;
      const ax = w.from.x + sx * far;
      const ay = w.from.y + sy * far;
      this.arrow(d, ax, ay, ax + sx, ay + sy, C.setupDrop, 0, 0.7);
      this.flat(d, 'frame', w.into.x, w.into.y, C.setupDrop, 0, 0.9, 0.007);
    }
    d.dim = 1;
  }

  private selection(d: Drawer, time: number): void {
    const s = this.sel;
    if (!s) return;
    const aiming = s.targets.length > 0;
    if (!aiming) {
      for (let i = 0; i < s.reach.length; i++) {
        const p = s.reach[i]!;
        d.dim = 1;
        this.hintDim(d, p.x, p.y);
        // marks17b (two marks a tile): a tile the Drowned will hit already wears the threat (and
        // often its line); the move wash there steps back to a whisper, still tappable, so the
        // red reads as "you can go here, but it gets hit".
        if (this.threatened(p.x, p.y)) d.dim = Math.min(d.dim, AIM_HIDE);
        // integrate17 (two marks a tile): a spawn tile wears its ripple and its words; the move
        // wash there is a whisper too (sluice 7,6).
        else if (this.spawnOn(p.x, p.y)) d.dim = Math.min(d.dim, AIM_HIDE);
        // A tile that would hide one wright behind another (polish1): a hairline, no wash, so it
        // reads as "possible, not advised" beside the lit tiles.
        if (this.isCrowded(p.x, p.y)) {
          this.flat(d, 'frame', p.x, p.y, C.reachDim, 0, 0.84, 0.002);
          continue;
        }
        this.flat(d, 'quad', p.x, p.y, C.reachFill, 0, 0.86);
        this.flat(d, 'frame', p.x, p.y, C.reachKey, 0, 0.84, 0.002);
        this.flat(d, 'frame', p.x, p.y, C.reach, 0, 0.8, 0.003);
        if (!this.occupied(p.x, p.y)) {
          this.flat(d, 'quad', p.x, p.y, C.reachKey, 0, 0.17, 0.003, YAW);
          this.flat(d, 'quad', p.x, p.y, C.reachDot, 0, 0.12, 0.004, YAW);
        }
      }
      d.dim = 1;
      this.setupMarks(d, s);
    }
    // clarity12: the ability's live targets on select, in the hero's colour (corners, a ring).
    const peekHero = AIM_HERO[s.unit];
    // marks17b (two marks a tile): each peek target also wears its DOM chip (ui/peek-chips.ts,
    // at most PEEK_CHIPS of them) in the hero's colour, beside its plate. With every target
    // chipped, the chip is the mark and the frame and ring would repeat it; with more targets
    // than chips the frames and rings stay, so no target goes unmarked.
    if (!aiming && s.peek && s.peek.length > PEEK_CHIPS && peekHero) {
      for (let i = 0; i < s.peek.length; i++) {
        const p = s.peek[i]!;
        this.hintDim(d, p.x, p.y);
        // board13: no wash or corner brackets (they read as chevron confetti), a thin frame;
        // the ring at the unit's feet says "she can hit this one".
        this.flat(d, 'thinFrame', p.x, p.y, peekHero[1], 0, 0.9, 0.004);
      }
      d.dim = 1;
      this.targetRings(d, s.peek, peekHero[1]);
    }
    // The rest of the ability's lines, dim (rime1): a line with nothing in it still shows its
    // reach, so a new player sees the ability works and the line is simply empty.
    const hero = AIM_HERO[s.unit];
    const lane = s.lane;
    if (lane) {
      if (this.hint && this.hint.unit === s.unit) d.dim = HINT_DIM;
      // board13 (audit #3/#4): no brackets on every lane tile; a faint hairline is enough.
      // marks17: once a preview shows, the empty lane steps back with the other targets.
      d.dim *= s.armed && this.lastPreview ? ARMED_FAINT : LANE_DIM;
      for (let i = 0; i < lane.length; i++) {
        const p = lane[i]!;
        // marks17b (two marks a tile): an empty lane tile the Drowned will hit keeps its threat;
        // the lane's hairline is the mark that gives way.
        if (this.threatened(p.x, p.y)) continue;
        this.flat(d, 'thinFrame', p.x, p.y, hero ? hero[2] : C.aimLane, 0, 0.86, 0.002);
      }
      d.dim = 1;
    }
    const armed = s.armed ?? null;
    // marks17: with a preview up, only what it does reads at full strength; the other targets
    // fall to a faint hairline (still tappable), and one the preview already marks (a Drowned it
    // hurts, a tile its chain runs through) draws nothing more.
    const shown = armed !== null && this.lastPreview !== null;
    // marks17b (two marks a tile): a push that moves the unit on the armed tile starts its arrow
    // there; the arrow and the unit's plate say "this one, going there", so no frame as well.
    const u0 = this.model.unitById(s.unit);
    let pushedFrom = false;
    for (let i = 0; armed && shown && i < this.landings.length; i++) {
      const l = this.landings[i]!;
      if (l.ax === armed.x && l.ay === armed.y) pushedFrom = true;
    }
    for (let i = 0; i < s.targets.length; i++) {
      const p = s.targets[i]!;
      this.hintDim(d, p.x, p.y);
      const other = armed !== null && (armed.x !== p.x || armed.y !== p.y);
      if (other && shown && this.previewTouches(p.x, p.y)) continue;
      if (!other && pushedFrom) continue;
      // marks17b: her own tile, when she can aim at it, already wears the selection ring.
      if (u0 && Math.round(u0.x) === p.x && Math.round(u0.y) === p.y) continue;
      // marks17b (two marks a tile): a cued target with a unit on it wears the cue's pulsing
      // brackets (cue()), which say "your ability can hit this"; no frame under them as well.
      if (this.cued(p.x, p.y) && this.standing(p.x, p.y)) continue;
      // The armed tile stands out; the other targets step back (still tappable).
      if (other) d.dim = Math.min(d.dim, shown ? ARMED_FAINT : ARMED_DIM);
      // hero10: a unit on the tile keeps the frame, brackets and ring, and only a faint wash.
      const under = this.standing(p.x, p.y);
      const dim = d.dim;
      if (hero) {
        // board13 (audit #3, research "only the marked targets bright"): a valid tile with
        // nothing on it is a quiet hairline in the hero's colour; a tile with a
        // unit on it (what the ability is for) gets the full frame, and its unit a ring.
        if (!under) {
          // No wash: a matte hero fill reads bright even at a tenth of its alpha (its colour
          // is pre-divided by the flat light), and a line of them was the "bright cross".
          this.flat(d, 'thinFrame', p.x, p.y, hero[1], 0, 0.88, 0.003);
          continue;
        }
        this.flat(d, 'frame', p.x, p.y, C.reachKey, 0, 0.92, 0.002);
        this.flat(d, 'frame', p.x, p.y, hero[1], 0, 0.84, 0.003);
        continue;
      }
      if (under) d.dim = dim * UNDER_UNIT;
      this.flat(d, 'quad', p.x, p.y, C.aimFill, 0, 0.94);
      d.dim = dim;
      // Charge-hue brackets, matte (glow5): the move range's bone frame is a whole square, these
      // are corners, so the two differ by hue and by shape. Nothing here blooms.
      this.flat(d, 'brackets', p.x, p.y, C.aimMark, 0, 0.86, 0.003);
    }
    d.dim = 1;
    if (!shown) this.targetRings(d, s.targets, hero ? hero[1] : C.aimRing);
    // chain18 (two marks a tile): a Bolt aimed straight at a hero in the water lights her tile
    // with the gold path running in, her plate's lost pip and her amber "−1"; no frame as well.
    const shockedAt = shown && armed !== null && this.boltStruckAlly(armed.x, armed.y);
    if (armed && !pushedFrom && !shockedAt && this.model.tile(armed.x, armed.y)) {
      // The chosen tile: a bone keyline frame, the hero's thick frame and a ring over it all.
      const ring = hero ? hero[1] : C.aimRing;
      if (this.standing(armed.x, armed.y)) d.dim = UNDER_UNIT;
      this.flat(d, 'quad', armed.x, armed.y, hero ? hero[0] : C.aimFill, 0, 0.96, 0.006);
      d.dim = 1;
      this.flat(d, 'frame', armed.x, armed.y, C.reachKey, 0, 1.04, 0.008);
      this.flat(d, 'frame', armed.x, armed.y, C.armed, 0, 0.98, 0.009);
      this.flat(d, 'frame', armed.x, armed.y, ring, 0, 0.88, 0.01);
      this.flat(d, 'ring', armed.x, armed.y, C.armed, 0, 1.12, 0.012);
    }
    const u = this.model.byId.get(s.unit);
    if (u && !u.gone) {
      const ux = Math.round(u.x);
      const uy = Math.round(u.y);
      const sz = u.size;
      const a = this.a;
      const wx = this.space.wx(ux) + (sz - 1) / 2;
      const wz = this.space.wz(uy) + (sz - 1) / 2;
      const y = this.topAt(ux, uy) + ABOVE;
      d.mesh(
        a.thinFrame,
        a.mark,
        wx,
        y + 0.004,
        wz,
        sz * 0.96,
        1,
        sz * 0.96,
        0,
        C.selFrame,
        1,
        0,
        false,
      );
      d.mesh(a.ring, a.mark, wx, y + 0.01, wz, sz * 1.15, 1, sz * 1.15, 0, C.selRing, 1, 0, false);
      d.mesh(a.ring, a.mark, wx, y + 0.011, wz, sz * 1.03, 1, sz * 1.03, 0, C.selRing, 1, 0, false);
      // hud8: a bone ripple every second, so "this one is picked" moves where nothing else does
      // in bone (held still under reduced motion: the double ring alone says it).
      // board13 (one pulse at a time): only while choosing where to go; once an ability is
      // aimed the hovered/armed target is the thing that moves.
      if (this.motion > 0 && !aiming) {
        const ph = (time / 1.1) % 1;
        const c = this.selC;
        for (let j = 0; j < 3; j++) c[j] = C.selRing[j]!;
        c[3] = 0.85 * (1 - ph);
        const r = sz * (1.15 + ph * 0.45);
        d.mesh(a.ring, a.mark, wx, y + 0.012, wz, r, 1, r, 0, c, 1, 0, false);
      }
    }
  }

  /**
   * Refine3 #3: the Hint's step at a glance. A thick arrow in the wright's colour runs from her
   * tile to where the move ends (none for an ability from where she stands: the ring does), drawn
   * over everything with a dark edge, and a breathing ring marks the end tile. The see-through
   * copy of the wright on that tile is a unit model (index.ts `showHint`).
   */
  private hintMarks(d: Drawer, time: number): void {
    const h = this.hint;
    if (!h) return;
    const u = this.model.unitById(h.unit);
    if (!u || u.gone) return;
    const ux = Math.round(u.x);
    const uy = Math.round(u.y);
    const end = h.move ?? h.target;
    if (!end || !this.model.tile(end.x, end.y)) return;
    const base = READY[h.unit] ?? READY_DEFAULT;
    const c = this.hintC;
    const breathe = this.motion > 0 ? 0.5 + 0.5 * Math.sin(time * 4) : 0.7;
    // An ability from where she stands draws no arrow: it lay along the ability's own beam and
    // read weakly (integrate refine3). The target's wash and ring carry it.
    if (h.move && (end.x !== ux || end.y !== uy)) {
      this.thickArrow(d, ux, uy, end.x, end.y, base);
    }
    // The end tile: a bright wash and a ring that breathes, so the eye lands there.
    for (let j = 0; j < 3; j++) c[j] = base[j]! * (1 + 0.3 * breathe);
    c[3] = 0.35 + 0.2 * breathe;
    this.flat(d, 'quad', end.x, end.y, c, 0, 0.94, 0.009);
    c[3] = 1;
    this.flat(d, 'ring', end.x, end.y, c, 0, 1.0 + 0.12 * breathe, 0.014);
    // fix29b (panel23e-a F2): no second arrow on to the ability's target after a move. For a
    // one-tile move the walk's arrow hid under the wright and her copy, and the long second
    // arrow was the one "Move Wren to the arrow" sent the player to: a tile she can't walk to.
    // Step 2 of the hint marks the target once she stands on the end tile.
  }

  /**
   * A thick flat arrow from tile a to tile b in colour `c`, with a dark edge, drawn over units
   * (no depth test). A shaft (a stretched quad) and a fixed-size head, so a long arrow keeps
   * its head the size of a short one. `k` scales its width.
   */
  private thickArrow(
    d: Drawer,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    c: Rgba,
    k = 1,
    from = 0.32,
    short = 0.12,
    headOnly = false,
    pad = 0.08,
    core: Rgba | null = null,
    under = false,
  ): void {
    const a = this.a;
    // boss18: `under` draws depth-tested, beneath the models, where every other arrow is on top.
    const mat = under ? a.mark : a.markTop;
    const x0 = this.space.wx(ax);
    const z0 = this.space.wz(ay);
    const x1 = this.space.wx(bx);
    const z1 = this.space.wz(by);
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return;
    const ux = dx / len;
    const uz = dz / len;
    const rot = Math.atan2(-dz, dx);
    const y = Math.max(this.topAt(ax, ay), this.topAt(bx, by), LAND_Y) + ABOVE + 0.05;
    // From the edge of the start tile's ring to just short of the end tile's centre.
    const s0 = from;
    const head = 0.62 * k;
    const s1 = len - short;
    const shaft = s1 - head * 0.55 - s0;
    const edge = C.edge;
    const w = 0.24 * k;
    if (shaft > 0.02 && !headOnly) {
      const m = s0 + shaft / 2;
      const cx = x0 + ux * m;
      const cz = z0 + uz * m;
      d.mesh(a.quad, mat, cx, y, cz, shaft + pad, 1, w + pad, rot, edge, 1, 0, false);
      d.mesh(a.quad, mat, cx, y + 0.002, cz, shaft, 1, w, rot, c, 1, 0, false);
      if (core) d.mesh(a.quad, mat, cx, y + 0.003, cz, shaft, 1, w * 0.3, rot, core, 1, 0, false);
    }
    const hm = s1 - head / 2;
    const hx = x0 + ux * hm;
    const hz = z0 + uz * hm;
    const hp = pad * 1.5;
    d.mesh(a.arrow, mat, hx, y, hz, head + hp, 1, k * 1.5 + hp * 1.8, rot, edge, 1, 0, false);
    d.mesh(a.arrow, mat, hx, y + 0.002, hz, head, 1, k * 1.5, rot, c, 1, 0, false);
    if (core) {
      // A small pale chevron inside the head, set back from the tip.
      const cm = hm - head * 0.12;
      d.mesh(
        a.arrow,
        mat,
        x0 + ux * cm,
        y + 0.003,
        z0 + uz * cm,
        head * 0.45,
        1,
        k * 0.6,
        rot,
        core,
        1,
        0,
        false,
      );
    }
  }

  /**
   * A unit standing on a skill target hides the brackets under it (critic4). Each such unit
   * gets a charge ring at its feet, drawn over its model (no depth test), so the target reads.
   */
  private targetRings(d: Drawer, targets: readonly Coord[], ring: Rgba): void {
    const units = this.model.units;
    for (let j = 0; j < units.length; j++) {
      const u = units[j]!;
      if (u.gone) continue;
      const ux = Math.round(u.x);
      const uy = Math.round(u.y);
      const n = u.size;
      let hit = false;
      for (let i = 0; i < targets.length && !hit; i++) {
        const p = targets[i]!;
        hit = p.x >= ux && p.x < ux + n && p.y >= uy && p.y < uy + n;
      }
      if (!hit) continue;
      // marks17b: a cued target's unit wears the cue's brackets instead (cue()).
      if (this.isTarget(ux, uy) && this.cued(ux, uy)) continue;
      const wx = this.space.wx(ux) + (n - 1) / 2;
      const wz = this.space.wz(uy) + (n - 1) / 2;
      const y = this.topAt(ux, uy) + ABOVE + 0.02;
      const r = n * 1.45;
      d.mesh(this.a.ring, this.a.markTop, wx, y, wz, r, 1, r, 0, ring, 1, 0, false);
    }
  }

  // ── Preview: built once from the preview's events, drawn statically ──────────────────────
  setPreview(p: Preview | null): void {
    if (p === this.lastPreview && p !== null) return;
    this.lastPreview = p;
    this.marks = [];
    this.previewHouses = [];
    this.diff.setPreview(p);
    this.dead.clear();
    this.landings.length = 0;
    this.slamStubs.length = 0;
    this.pvCast = null;
    this.pvFrozen.clear();
    this.pvWake.clear();
    this.pvChainTiles.clear();
    this.pvBolt = null;
    this.previewWins = false;
    this.outcomes = [];
    if (!p) return;
    for (const e of p.events) if (e.type === 'battleWon') this.previewWins = true;
    this.newHits();
    const pos = new Map<string, Coord>();
    for (const u of this.model.units) pos.set(u.id, { x: Math.round(u.x), y: Math.round(u.y) });
    const hp = new Map<string, { hp: number; max: number; before: number }>();
    for (const u of this.model.units) hp.set(u.id, { hp: u.hp, max: u.maxHp, before: u.hp });
    const from = new Map<string, Coord>();
    for (const [id, c] of pos) from.set(id, c);
    const fell = new Set<string>();
    const pushed: string[] = [];
    for (const e of p.events) {
      if (e.type === 'push' && !pushed.includes(e.unit)) pushed.push(e.unit);
      else if (e.type === 'fall') fell.add(e.unit);
    }
    this.pvChain.length = 0;
    for (const e of p.events) this.previewEvent(e, pos, hp);
    // chain18: a Bolt draws its whole path (strike, charged puddle, chain to every unit it
    // touches, heroes too); other lightning keeps the marks17 line to the Drowned.
    this.pvBolt = boltPath(
      p.events,
      this.model.units
        .filter((u) => !u.gone)
        .map((u) => ({
          id: u.id,
          x: Math.round(u.x),
          y: Math.round(u.y),
          size: u.size,
          side: u.side,
        })),
    );
    if (this.pvBolt) {
      const st = this.pvBolt.strike;
      // A hero on the struck tile: her chip and plate mark it, not the brackets as well.
      if (this.boltStruckAlly(st.x, st.y)) {
        const x = this.space.wx(st.x);
        const z = this.space.wz(st.y);
        this.marks = this.marks.filter(
          (m) => !(m.c === C.strikeMark && Math.abs(m.x - x) < 0.5 && Math.abs(m.z - z) < 0.5),
        );
      }
      this.boltMarks(this.pvBolt);
    } else this.chainPath(pos);
    // (previewEvent set pvCast: TS still holds the null from the reset above.)
    const cast = this.pvCast as Extract<GameEvent, { type: 'cast' }> | null;
    if (cast?.ability === 'gust') {
      for (const e of p.events) {
        if ((e.type !== 'pushEdge' && e.type !== 'bump') || pushed.includes(e.unit)) continue;
        this.slamStubs.push(e.at.x, e.at.y, DX[e.dir], DY[e.dir]);
      }
    }
    // skip12 (critic11 P0): "skips" only on a Drowned the forecast after the action has skip its
    // attack (hit-diff `actionSkips`), never on every `freeze` event: the lance's target, a boss
    // too, is frozen and shattered at once and thaws, so it still attacks.
    // (previewEvent sets pvCast; TS still narrows it to the null assigned above.)
    const lance = (this.pvCast as Overlays['pvCast'])?.ability === 'rime';
    for (const id of this.diff.skips) {
      const c = pos.get(id);
      if (!c || this.dead.has(id)) continue;
      this.pvFrozen.add(id);
    }
    // preview13: every Drowned the lance leaves frozen (it shatters for +2 on the next hit) is
    // listed, whether or not it had an attack to skip, for its "❄" chip (buildOutcomes); "skips"
    // stays with the forecast's own skips (skip12). marks17b (kit17: no wake; a Glacier freeze
    // behind the target): the chip and the plate are its two marks, so no flake on the floor.
    if (lance) {
      for (const u of p.state.battle?.units ?? []) {
        if (u.side !== 'drowned' || !u.frozen || u.hp <= 0 || this.dead.has(u.id)) continue;
        if (this.model.byId.get(u.id)?.frozen) continue;
        this.pvWake.add(u.id);
      }
    }
    this.lanceReach();
    for (const id of pushed) {
      const a = from.get(id);
      const b = pos.get(id);
      if (!a || !b || (a.x === b.x && a.y === b.y)) continue;
      const dies = this.dead.has(id);
      const hurl = cast?.ability === 'gust' && this.model.byId.get(id)?.side !== 'wright';
      this.landings.push({
        unit: id,
        ax: a.x,
        ay: a.y,
        bx: b.x,
        by: b.y,
        dies,
        fell: fell.has(id),
        hurl,
      });
      if (hurl) this.flightDots(a, b);
      // Where it ends up, a crisp ghost frame (the board stands a ghost of it there).
      if (!dies) this.mark('thinFrame', b.x, b.y, C.ghost, 0, 0.86, 0.004);
    }
    // What each unit loses ("-N", the kill skull) rides on its own health plate, a DOM tag over
    // the plate its caret points from (health.ts, readable1). A world glyph lifted over a head
    // landed on the unit standing behind it on screen (launch critic: Bolt's "-2" sat over Osric,
    // Draft's kill skull over Hesper), so here each unit the preview hurts or kills gets a ring
    // at its feet instead, over every model: the target reads, and its plate names the loss.
    this.buildOutcomes(p);
    this.hurt.clear();
    for (const [id, h] of hp) if (h.hp < h.before) this.hurt.add(id);
    for (const id of this.dead.keys()) this.hurt.add(id);
    for (const id of this.hurt) {
      const u = this.model.byId.get(id);
      if (!u || u.gone) continue;
      // chain18: a hero the Bolt shocks wears the amber "−1" chip (buildOutcomes) instead of a
      // red ring: red is the Drowned's threat, and this is a warning about your own move.
      if (this.boltAlly(id)) continue;
      this.targetRing(u);
    }
  }

  /** chain18: the Bolt preview strikes (x, y) and a hero it shocks stands there. */
  private boltStruckAlly(x: number, y: number): boolean {
    const b = this.pvBolt;
    if (!b || b.strike.x !== x || b.strike.y !== y) return false;
    return b.hits.some((h) => h.ally && h.amount > 0 && h.at.x === x && h.at.y === y);
  }

  /** chain18: the Bolt preview's friendly-fire hit on hero `id`, if any. */
  private boltAlly(id: string): number {
    const h = this.pvBolt?.hits.find((x) => x.id === id && x.ally);
    return h ? h.amount : 0;
  }

  /**
   * D-032 outcome badges: what this preview does to houses, in an icon and a word. "Hits house!"
   * by each house it hits (or newly exposes to a Drowned), "Saves house" by each house it takes
   * every attack off. Kills and hurt wrights show on the unit's plate (refine3 #5).
   */
  private buildOutcomes(p: Preview): void {
    const out: BoardBadge[] = [];
    const m = this.model;
    const houses = new Set<string>();
    for (const e of p.events) {
      if (e.type === 'houseHit') {
        const k = `${e.at.x},${e.at.y}`;
        if (!houses.has(k)) {
          houses.add(k);
          out.push({ kind: 'hit', x: e.at.x, y: e.at.y, text: HOUSE_CHIP.hit, lift: 1.3 });
        }
      }
    }
    // Refine3 #5 (one overlay per unit): a kill or a hurt wright reads on that unit's own plate
    // (the skull, "−2"), so no chip repeats it; chips are for houses, which wear no plate.
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        if (m.tile(x, y)?.kind !== 'house') continue;
        const k = `${x},${y}`;
        if (this.diff.cleared(x, y) && !houses.has(k)) {
          out.push({ kind: 'save', x, y, text: HOUSE_CHIP.save, lift: 1.3 });
        } else if (this.diff.added(x, y) > 0 && !houses.has(k)) {
          houses.add(k);
          out.push({ kind: 'hit', x, y, text: HOUSE_CHIP.hit, lift: 1.3 });
        }
      }
    }
    // Chips hang under the tile's near corner, below the unit, so they never cover a plate or
    // a name tag over its head (critic-casual #3); the DOM layer stacks any that still meet.
    for (const b of out) {
      b.lift = 0;
      b.ox = 0.46;
      b.oz = 0.46;
      b.below = true;
    }
    // ally8: a hero this action downs wears a red danger chip at its feet, skull and "FALLS!" or
    // "DOWN!", read from the preview's own events (an ally can never die unwarned). First, so
    // the layout places it before any house chip.
    const downs = heroDowns(m.units, p.events);
    // hint9 (critic8 P0): and a hero the end of the turn after this action would lose (a move
    // onto a wind stripe by a chasm), on the tile the action leaves them on: the danger tile.
    for (const d of this.diff.doomedAfter) if (!downs.some((x) => x.id === d.id)) downs.push(d);
    // fall9: a Drowned the push kills where it lands wears the skull there (a hero, the danger
    // chip below): the push arrow ends on it, so "it goes there and dies" reads in one look.
    // hurl12 (critic11 P1: a stray skull sat on an empty tile a tile from the doomed Drowned):
    // the chip hung off the landing tile's near corner and then stepped aside for the units,
    // so it read as its own thing on the next tile. Now it is pinned just under the landing
    // tile's centre, where the push arrow ends, and never moves off it.
    for (const l of this.landings) {
      const u = m.byId.get(l.unit);
      if (!l.dies || !u || u.side === 'wright') continue;
      out.unshift({
        kind: 'fell',
        x: l.bx,
        y: l.by,
        text: l.fell ? t('juice.falls') : '',
        lift: 0,
        ox: CHIP_AT,
        oz: CHIP_AT,
        below: true,
        pin: true,
      });
    }
    // fx11 (kit11 lance): each Drowned the lance freezes in its wake wears "❄ skips" at its feet:
    // its attack (dimmed on the board) won't happen next turn.
    // preview13: and a wake Drowned with no attack to skip wears a bare "❄" (frozen: the next hit
    // shatters it), so every unit the lance touches says what happens to it.
    // marks17b (two marks a tile): not on the armed tile, though: its armed frame and its plate
    // (the loss and the ❄) already say it.
    const armed = this.sel?.armed ?? null;
    for (const id of new Set([...this.pvFrozen, ...this.pvWake])) {
      const u = m.byId.get(id);
      if (!u || u.gone || u.side !== 'drowned') continue;
      if (armed && Math.round(u.x) === armed.x && Math.round(u.y) === armed.y) continue;
      out.unshift({
        kind: 'threat',
        stopped: 'frozen',
        text: this.pvFrozen.has(id) ? chipTag().skips : '',
        n: 0,
        x: Math.round(u.x),
        y: Math.round(u.y),
        lift: 0,
        ox: CHIP_AT,
        oz: CHIP_AT,
        below: true,
        // marks15 (ITB panel #3: "skips" hovered between units): pinned at its own feet.
        pin: true,
      });
    }
    // chain18 (ITB panel 17 #2: "the −3 badge said nothing about friendly fire"): each hero the
    // Bolt's chain shocks wears an amber "−1" at its own feet, pinned there. Amber with a dark
    // keyline, never the Drowned's red; a hero it downs wears DOWN! instead.
    if (this.pvBolt) {
      for (let i = this.pvBolt.hits.length - 1; i >= 0; i--) {
        const h = this.pvBolt.hits[i]!;
        if (!h.ally || h.amount <= 0 || downs.some((d) => d.id === h.id)) continue;
        out.unshift({
          kind: 'hurt',
          x: h.at.x,
          y: h.at.y,
          text: `\u2212${h.amount}`,
          // Centred on her feet, not hung under them: the hero below her (often Wren, who casts
          // from beside the water) keeps her plate in sight.
          lift: 0.12,
          ox: 0,
          oz: 0,
          pin: true,
        });
      }
    }
    // hurl12 (critic11 P1: DOWN!/FALLS! floated off their wrights): pinned at the hero's feet
    // (or where the push lands her), never nudged a tile away.
    for (let i = downs.length - 1; i >= 0; i--) {
      const d = downs[i]!;
      const l = this.landings.find((x) => x.unit === d.id);
      out.unshift(this.downChip(l ? l.bx : d.x, l ? l.by : d.y, downWord(d)));
    }
    // board13 (audit #2, research "cap simultaneous chips"): at most MAX_CHIPS outcome chips;
    // the most urgent come first (a hero down, a skip, a fall), house chips after.
    if (out.length > MAX_CHIPS) out.length = MAX_CHIPS;
    this.outcomes = out;
  }

  /**
   * A hero's DOWN! chip, pinned to their own tile. It hangs under their feet, unless a house
   * stands where it would hang (the tiles below on screen and beside on the same row): then
   * boss18 (ITB panel 78: "DOWN!" covered a house) centres it on the hero's own body instead,
   * which it names, and the house stays in view.
   */
  private downChip(x: number, y: number, text: string): BoardBadge {
    const m = this.model;
    let house = false;
    for (let i = 0; i < DOWN_COVERS.length && !house; i += 2) {
      house = m.tile(x + DOWN_COVERS[i]!, y + DOWN_COVERS[i + 1]!)?.kind === 'house';
    }
    if (house) return { kind: 'down', x, y, text, lift: 0.45, ox: 0, oz: 0, pin: true };
    return { kind: 'down', x, y, text, lift: 0, ox: CHIP_AT, oz: CHIP_AT, below: true, pin: true };
  }

  /** The chain links of the preview being built (chainPath draws them). */
  private readonly pvChain: Extract<GameEvent, { type: 'chain' }>[] = [];
  /** Tiles (y * 1024 + x) the drawn chain line runs through. */
  private readonly pvChainTiles = new Set<number>();

  /**
   * marks17: the chain as one clean line. A chain spreads through every water tile (a two-wide
   * channel drew a lattice of parallel strokes), so only the links on the way from the struck
   * tile to each Drowned it reaches are drawn: one matte zigzag in the caster's colour, no
   * glow; what each Drowned loses rides on its plate.
   */
  private chainPath(pos: Map<string, Coord>): void {
    const links = this.pvChain;
    this.pvChainTiles.clear();
    if (links.length === 0) return;
    const key = (c: Coord) => c.y * 1024 + c.x;
    const parent = new Map<number, Extract<GameEvent, { type: 'chain' }>>();
    for (const e of links) if (!parent.has(key(e.to))) parent.set(key(e.to), e);
    const ends = new Set<number>();
    for (const [id, c] of pos) {
      if (this.model.byId.get(id)?.side !== 'drowned') continue;
      if (parent.has(key(c))) ends.add(key(c));
    }
    const keep = new Set<Extract<GameEvent, { type: 'chain' }>>();
    for (const k of ends) {
      let e = parent.get(k);
      for (let guard = 0; e && !keep.has(e) && guard < 256; guard++) {
        keep.add(e);
        e = parent.get(key(e.from));
      }
    }
    const c = AIM_HERO[this.sel?.unit ?? '']?.[1] ?? C.aimMark;
    for (const e of keep) {
      this.pvChainTiles.add(key(e.from));
      this.pvChainTiles.add(key(e.to));
      // A zigzag between the two tile centres (a11y R1: a lightning stroke, not a plain bar).
      const x0 = this.space.wx(e.from.x);
      const z0 = this.space.wz(e.from.y);
      const x1 = this.space.wx(e.to.x);
      const z1 = this.space.wz(e.to.y);
      const y = Math.max(this.topAt(e.from.x, e.from.y), this.topAt(e.to.x, e.to.y)) + 0.18;
      this.marks.push({
        mesh: 'zigzag',
        x: (x0 + x1) / 2,
        y,
        z: (z0 + z1) / 2,
        sx: Math.hypot(x1 - x0, z1 - z0),
        sy: 1,
        sz: 1,
        rot: Math.atan2(-(z1 - z0), x1 - x0),
        c,
        emissive: 0,
        blink: 0,
      });
    }
  }

  /** chain18: the current preview's Bolt path (null for any other preview). */
  private pvBolt: BoltPath | null = null;

  /** Tests and probes: the Bolt path the preview draws. */
  boltPreview(): BoltPath | null {
    return this.pvBolt;
  }

  /**
   * chain18: a Bolt's whole consequence on the board, in Wren's gold and in the aim's family
   * (two marks a tile at most):
   *
   *  - the charged puddle: every wet tile the chain reaches, a calm gold wash, so it reads why
   *    the chain goes where it goes;
   *  - one zigzag path with a dark keyline: Wren's tile to the struck tile, then on through the
   *    water to every unit the chain touches (Drowned and heroes);
   *  - a unit's own tile: the path stops at its edge; the unit's plate, skull or (a hero it
   *    shocks) amber "−1" chip mark the tile, nothing else.
   */
  private boltMarks(b: BoltPath): void {
    const k = (c: Coord) => c.y * 1024 + c.x;
    // A tile a unit stands on already wears its marks (plate, chip, skull, its own telegraph):
    // the path runs to its edge and stops, so the unit is what the eye lands on (and the tile
    // keeps the two-mark budget). Wren's own tile wears her selection the same way.
    const quiet = new Set<number>();
    for (const u of this.model.units) {
      if (u.gone || u.hp <= 0) continue;
      const n = u.size ?? 1;
      const ux = Math.round(u.x);
      const uy = Math.round(u.y);
      for (let dy = 0; dy < n; dy++)
        for (let dx = 0; dx < n; dx++) quiet.add(k({ x: ux + dx, y: uy + dy }));
    }
    if (b.from) quiet.add(k(b.from));
    const c = AIM_HERO[b.caster]?.[1] ?? C.aimMark;
    this.pvChainTiles.clear();
    for (const t of b.line) this.pvChainTiles.add(k(t));
    for (const t of b.reach) {
      this.pvChainTiles.add(k(t));
      if (quiet.has(k(t)) || (t.x === b.strike.x && t.y === b.strike.y)) continue;
      this.marks.push({
        mesh: 'quad',
        x: this.space.wx(t.x),
        y: this.markTop(t.x, t.y) + ABOVE + 0.003,
        z: this.space.wz(t.y),
        sx: 0.92,
        sy: 1,
        sz: 0.92,
        rot: 0,
        c: C.aimWet,
        emissive: 0,
        blink: 0,
        yield: t,
      });
    }
    const edges: Mark[] = [];
    const golds: Mark[] = [];
    const pairs: [Coord, Coord][] = [];
    for (let i = 1; i < b.line.length; i++) pairs.push([b.line[i - 1]!, b.line[i]!]);
    for (const l of b.links) pairs.push([l.from, l.to]);
    for (const [a, z] of pairs) {
      this.boltStroke(a, z, quiet.has(k(a)), quiet.has(k(z)), c, edges, golds);
    }
    // Every keyline first, then every gold stroke: crossings read as one path.
    for (const m of edges) this.marks.push(m);
    for (const m of golds) this.marks.push(m);
  }

  /**
   * chain18: one link of the Bolt's path, tile centre to tile centre, as a flat zigzag (a11y R1:
   * a lightning stroke, not a bar) drawn over the models with a dark keyline. Each half lies on
   * its own tile, so the mark census counts it there; a `skip` end draws no half on its tile.
   */
  private boltStroke(
    a: Coord,
    b: Coord,
    skipA: boolean,
    skipB: boolean,
    c: Rgba,
    edges: Mark[],
    golds: Mark[],
  ): void {
    const x0 = this.space.wx(a.x);
    const z0 = this.space.wz(a.y);
    const x1 = this.space.wx(b.x);
    const z1 = this.space.wz(b.y);
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return;
    // Perpendicular, for the zig: a quarter along it steps out, three quarters back.
    const nx = -dz / len;
    const nz = dx / len;
    const AMP = 0.11;
    const y = Math.max(this.markTop(a.x, a.y), this.markTop(b.x, b.y), LAND_Y) + ABOVE + 0.045;
    const pt = (t: number, o: number): [number, number] => [
      x0 + dx * t + nx * o,
      z0 + dz * t + nz * o,
    ];
    // Centre A → zig → the shared edge → zag → centre B. The jump of an Arc keeps its two halves
    // on the end tiles (its middle crosses the dry gap).
    const h = 0.5 / len;
    const pts: [number, number][] = [
      pt(0, 0),
      pt(h * 0.5, AMP),
      pt(h, 0),
      pt(1 - h, 0),
      pt(1 - h * 0.5, -AMP),
      pt(1, 0),
    ];
    // Each half gives way on its own tile when a Drowned will hit it (marks17b, like Rime's
    // beads): the threat and its line are the two marks that stay there.
    const seg = (p: [number, number], q: [number, number], tile: Coord) => {
      const sx = q[0] - p[0];
      const sz = q[1] - p[1];
      const l = Math.hypot(sx, sz);
      if (l < 0.005) return;
      const rot = Math.atan2(-sz, sx);
      const mx = (p[0] + q[0]) / 2;
      const mz = (p[1] + q[1]) / 2;
      const base = {
        mesh: 'quad' as const,
        y,
        z: mz,
        sy: 1,
        rot,
        emissive: 0,
        blink: 0,
        top: true,
        yield: tile,
      };
      edges.push({ ...base, x: mx, sx: l + 0.1, sz: 0.2, c: C.edge, y: y - 0.002 });
      golds.push({ ...base, x: mx, sx: l + 0.06, sz: 0.1, c });
    };
    if (!skipA) {
      seg(pts[0]!, pts[1]!, a);
      seg(pts[1]!, pts[2]!, a);
    }
    // A link longer than a tile step (Arc's jump): the gap's own run, straight.
    if (len > 1.01) {
      const gap = { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) };
      seg(pts[2]!, pts[3]!, gap);
    }
    if (!skipB) {
      seg(pts[3]!, pts[4]!, b);
      seg(pts[4]!, pts[5]!, b);
    }
  }

  /** marks17: the preview already marks (x, y): a unit it hurts stands there, or its chain runs. */
  private previewTouches(x: number, y: number): boolean {
    const u = this.model.unitAt(x, y);
    if (u && this.hurt.has(u.id)) return true;
    return this.pvChainTiles.has(y * 1024 + x);
  }

  /** Units the current preview hurts or kills (each has a target ring; tests read it). */
  readonly hurt = new Set<string>();

  /**
   * A ring at unit `u`'s feet where it stands now (the plate's unit), drawn over every model:
   * signal for harm to a wright (a threat), bone for your harm to a Drowned (marks6).
   */
  private targetRing(u: UnitView): void {
    // marks17 (two marks a tile at most): a Drowned's plate already shows what it loses (the
    // skull, "-N"), so only a wright the action hurts gets the red ring, a warning.
    if (u.side !== 'wright') return;
    const ux = Math.round(u.x);
    const uy = Math.round(u.y);
    const n = u.size;
    const r = n * 1.3;
    this.marks.push({
      mesh: 'ring',
      x: this.space.wx(ux) + (n - 1) / 2,
      y: this.topAt(ux, uy) + ABOVE + 0.03,
      z: this.space.wz(uy) + (n - 1) / 2,
      sx: r,
      sy: 1,
      sz: r,
      rot: 0,
      c: u.side === 'wright' ? C.signal : C.harm,
      emissive: 0,
      blink: 0,
      top: true,
    });
  }

  /**
   * Hits the previewed action adds (C13): a tile it pushes a Drowned's aim onto, or a unit it
   * moves into a strike. Outlined, blinking, no fill: "this is new".
   */
  private newHits(): void {
    const m = this.model;
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        if (this.diff.added(x, y) === 0) continue;
        if (m.tile(x, y)?.kind === 'house') {
          this.mark('dashFrame', x, y, C.houseSignal, HOUSE_GLOW, 0.92, 0.004, 0, 1);
        } else {
          this.mark('dashFrame', x, y, C.sigFlat, SIG * GLOW.signal, 0.92, 0.004, 0, 1);
          this.mark('hitRing', x, y, C.sigFlat, SIG * GLOW.signal, 1, 0.008, YAW, 1);
        }
      }
    }
  }

  /** The board changed under the preview (sync or play): the next one recounts. */
  resetPreview(): void {
    this.lastPreview = null;
  }

  private mark(
    mesh: Mark['mesh'],
    x: number,
    y: number,
    c: Rgba,
    emissive: number,
    s = 1,
    lift = 0,
    rot = 0,
    blink = 0,
  ): void {
    this.marks.push({
      mesh,
      x: this.space.wx(x),
      y: this.markTop(x, y) + ABOVE + lift,
      z: this.space.wz(y),
      sx: s,
      sy: 1,
      sz: s,
      rot,
      c,
      emissive,
      blink,
    });
  }

  private previewEvent(
    e: GameEvent,
    pos: Map<string, Coord>,
    hp: Map<string, { hp: number; max: number; before: number }>,
  ): void {
    switch (e.type) {
      case 'strike':
        // The struck tile: the one pending focus. marks17: one mark (the brackets), not three:
        // the armed frame already lights the tile; matte (glow5: it bloomed white), no flood.
        this.mark('brackets', e.at.x, e.at.y, C.strikeMark, 0, 0.95, 0.004);
        break;
      case 'chain':
        // marks17 (visual panel: ~40 chevrons on Wren's chain): no brackets on every tile the
        // chain reaches. The links are gathered here and drawn after (chainPath) as one line.
        this.pvChain.push(e);
        break;
      case 'move':
      case 'enemyMove': {
        const mine = e.type === 'move';
        for (let i = 1; i < e.path.length; i++) {
          const p = e.path[i]!;
          this.mark('ball', p.x, p.y, mine ? C.path : C.enemyStep, 0, 0.1, 0.06);
        }
        const last = e.path[e.path.length - 1];
        if (last) pos.set(e.unit, { x: last.x, y: last.y });
        // The pending destination: a crisp outline where the wright will stand.
        if (mine && last) this.mark('thinFrame', last.x, last.y, C.path, 0, 0.9, 0.006);
        break;
      }
      case 'push':
        // fall9: drawn per unit, start to landing, once the walk is done (`landings`).
        pos.set(e.unit, { x: e.to.x, y: e.to.y });
        break;
      case 'cast': {
        this.pvCast = e;
        const at = pos.get(e.unit);
        if (at) this.pvFrom = at;
        break;
      }
      case 'pushResisted':
      case 'pushEdge':
        // preview13: a hurl into the edge draws the storm wall instead (one mark, not a frame too).
        if (e.type === 'pushResisted' || this.pvCast?.ability !== 'gust')
          this.mark('frame', e.at.x, e.at.y, C.stuck, 0, 0.7, 0.004);
        // fx11 (kit11 hurl): it slams into the storm wall: the impact burst on the board's rim.
        if (e.type === 'pushEdge' && this.pvCast?.ability === 'gust') {
          this.marks.push({
            mesh: 'burst',
            x: this.space.wx(e.at.x + DX[e.dir] * 0.5),
            y: this.topAt(e.at.x, e.at.y) + 0.3,
            z: this.space.wz(e.at.y + DY[e.dir] * 0.5),
            sx: 0.75,
            sy: 1,
            sz: 0.75,
            rot: 0,
            c: C.push,
            emissive: 0,
            blink: 0,
          });
          // preview13: the storm wall it slams into, a bright bar along that tile's rim (kit11's
          // open risk: an edge slam with no wall read as an arbitrary kill).
          const wdx = DX[e.dir];
          const wdy = DY[e.dir];
          this.marks.push({
            mesh: 'quad',
            x: this.space.wx(e.at.x + wdx * 0.42),
            y: this.markTop(e.at.x, e.at.y) + ABOVE + 0.03,
            z: this.space.wz(e.at.y + wdy * 0.42),
            sx: 0.16,
            sy: 1,
            sz: 0.96,
            rot: Math.atan2(-wdy, wdx),
            c: C.stormWall,
            emissive: 0,
            blink: 0,
            top: true,
          });
        }
        break;
      case 'bump': {
        const ix = e.into.at.x;
        const iy = e.into.at.y;
        const bx = (e.at.x + ix) / 2;
        const by = (e.at.y + iy) / 2;
        this.marks.push({
          mesh: 'burst',
          x: this.space.wx(bx),
          y: Math.max(this.topAt(e.at.x, e.at.y), this.topAt(ix, iy)) + 0.3,
          z: this.space.wz(by),
          sx: 0.6,
          sy: 1,
          sz: 0.6,
          rot: 0,
          c: C.push,
          emissive: 0,
          blink: 0,
        });
        break;
      }
      case 'damage': {
        const h = hp.get(e.unit);
        if (h) h.hp = Math.min(h.hp, e.hpAfter);
        pos.set(e.unit, { x: e.at.x, y: e.at.y });
        break;
      }
      case 'death':
      case 'fall':
        if (!this.dead.has(e.unit)) this.dead.set(e.unit, e.at);
        break;
      case 'eaten':
        if (!this.dead.has(e.unit)) this.dead.set(e.unit, e.from);
        break;
      case 'houseHit':
        this.mark('frame', e.at.x, e.at.y, C.houseSignal, HOUSE_GLOW, 1, 0.004, 0, 1);
        this.previewHouses.push(e.at);
        break;
      case 'freeze': {
        // marks17 (two marks a tile): the lance's own target already wears the armed frame and
        // the warm bead; its plate's ❄ says frozen. Frame only the tiles the wake freezes.
        // marks17b (kit17 lance, no wake): a Drowned Glacier freezes behind the target wears its
        // "❄ skips" chip and its plate's loss (two marks); only a hero it freezes (shielded, its
        // turn spent) gets the rime frame beside its plate.
        const t = this.pvCast?.ability === 'rime' ? this.pvCast.target : null;
        const v = this.model.byId.get(e.unit);
        const chipped = this.pvCast?.ability === 'rime' && v?.side === 'drowned';
        if ((!t || t.x !== e.at.x || t.y !== e.at.y) && !chipped)
          this.mark('frame', e.at.x, e.at.y, C.rime, GLOW.rime, 0.9, 0.004);
        // fx11 (kit11 lance): the wake's flakes ("frozen, skips its attack") are drawn after the
        // events, from the diff's `skips` (skip12: the lance's target thaws as it shatters).
        break;
      }
      case 'tile':
        if (e.to === 'ice')
          this.mark('quad', e.at.x, e.at.y, C.rimeFill, GLOW.rime * 0.5, 0.9, 0.06);
        else if (e.to === 'water') this.mark('quad', e.at.x, e.at.y, C.tideMark, 0, 0.9, 0.004);
        break;
      default:
        break;
    }
  }

  /**
   * fx11 (kit11 lance): Rime's line, a row of beads from Hesper down the lane to the unit it
   * strikes, so where the lance goes reads before she casts.
   */
  private lanceReach(): void {
    const c = this.pvCast;
    if (c?.ability !== 'rime') return;
    const dx = DX[c.dir];
    const dy = DY[c.dir];
    // preview13: warm beads up to the unit it strikes (each gives way on a tile a Drowned will
    // still hit, checked as it draws: `yield`). marks17b (kit17, R-4.4k): the lance stops
    // at the first unit, so nothing past it is drawn (the old wake is gone; a Glacier freeze
    // behind wears its own chip or frame), and the target's tile keeps the armed frame and its
    // plate: the beads end on the tile before it.
    const hit = Math.abs(c.target.x - this.pvFrom.x) + Math.abs(c.target.y - this.pvFrom.y);
    for (let k = 1; k < hit; k++) {
      const x = this.pvFrom.x + dx * k;
      const y = this.pvFrom.y + dy * k;
      if (x < 0 || y < 0 || x >= this.model.w || y >= this.model.h) break;
      for (let q = 0; q < 3; q++) {
        const f = (q - 1) / 3;
        this.marks.push({
          mesh: 'ball',
          x: this.space.wx(x + dx * f),
          y: this.markTop(x, y) + ABOVE + 0.05,
          z: this.space.wz(y + dy * f),
          sx: 0.13,
          sy: 0.13,
          sz: 0.13,
          rot: 0,
          c: C.lanceHot,
          emissive: 0,
          blink: 0,
          yield: { x, y },
        });
      }
    }
  }

  /**
   * preview13: Gust's flight, a dotted trail in Osric's teal from the thrown unit to just short
   * of where it stops (the arrow's head is drawn there each frame, `preview`).
   */
  private flightDots(a: Coord, b: Coord): void {
    const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
    const ux = Math.sign(b.x - a.x);
    const uy = Math.sign(b.y - a.y);
    for (let s = 0.45; s <= len - 0.45; s += 0.3) {
      const x = a.x + ux * s;
      const y = a.y + uy * s;
      const tx = Math.round(x);
      const ty = Math.round(y);
      this.marks.push({
        mesh: 'ball',
        x: this.space.wx(x),
        y: Math.max(this.markTop(tx, ty), LAND_Y) + ABOVE + 0.06,
        z: this.space.wz(y),
        sx: 0.13,
        sy: 0.13,
        sz: 0.13,
        rot: 0,
        c: PUSH_ARROW,
        emissive: 0,
        blink: 0,
        top: true,
      });
    }
  }

  private preview(d: Drawer, time: number): void {
    const blink = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 7));
    for (let i = 0; i < this.landings.length; i++) {
      const l = this.landings[i]!;
      // From under the unit (drawn over it) to the landing tile's centre, where its ghost
      // stands: a one-tile shove is a whole arrow, not a head behind the model (fall9 shots).
      this.thickArrow(d, l.ax, l.ay, l.bx, l.by, PUSH_ARROW, 0.7, 0.02, -0.02, l.hurl);
    }
    const st = this.slamStubs;
    for (let i = 0; i + 3 < st.length; i += 4) {
      const x = st[i]!;
      const y = st[i + 1]!;
      this.thickArrow(d, x, y, x + st[i + 2]! * 0.9, y + st[i + 3]! * 0.9, PUSH_ARROW, 0.6, 0.1, 0);
    }
    for (let i = 0; i < this.marks.length; i++) {
      const m = this.marks[i]!;
      if (m.yield && this.threatened(m.yield.x, m.yield.y)) continue;
      const k = m.blink ? blink : 1;
      const x = m.x;
      const y = m.y;
      const z = m.z;
      d.mesh(
        m.direct ?? this.a[m.mesh],
        m.top ? this.a.markTop : this.a.mark,
        x,
        y,
        z,
        m.sx,
        m.sy,
        m.sz,
        m.rot,
        m.c,
        k,
        m.emissive * k,
        false,
      );
    }
  }

  /**
   * marks17 (visual panel 16: ~30 marks on a Bolt preview): a dev census of what the overlays
   * draw this frame. Every mesh is replayed into a recorder, named by the colour it uses (C's
   * keys, the hero tables, the scratch colours) and grouped per tile into families: a threat
   * tile's fill, hatch, frame and ring are one mark; a threat line over it is another. Marks
   * under `FAINT` alpha (a dimmed telegraph) count apart, as faint. Weather washes and dark
   * keylines are not marks. Not a hot path: the probe calls it once per state.
   */
  census(time = 0): { tiles: Record<string, string[]>; faint: Record<string, string[]> } {
    const names = new Map<unknown, string>();
    for (const [k, v] of Object.entries(C)) names.set(v, k);
    for (const [k, v] of Object.entries(AIM_HERO)) for (const c of v) names.set(c, `aim_${k}`);
    for (const [k, v] of Object.entries(READY)) names.set(v, `ready_${k}`);
    names.set(READY_DEFAULT, 'ready');
    names.set(PUSH_ARROW, 'push');
    names.set(this.hoverC, 'hover');
    names.set(this.cueC, 'cue');
    names.set(this.cueFillC, 'cue');
    names.set(this.readyC, 'ready');
    names.set(this.selC, 'sel');
    names.set(this.hintC, 'hint');
    names.set(this.flashC, 'flash');
    names.set(this.flashFill, 'flash');
    names.set(this.threatC, 'threatLine');
    const meshes = new Map<unknown, string>();
    for (const [k, v] of Object.entries(this.a)) meshes.set(v, k);
    const tiles: Record<string, Set<string>> = {};
    const faint: Record<string, Set<string>> = {};
    const space = this.space;
    const rec = {
      dim: 1,
      set receiveShadow(_v: boolean) {},
      set layers(_v: number) {},
      mesh(m: Mesh, _mat: unknown, x: number, _y: number, z: number, ...r: unknown[]) {
        const c = r[4] as Rgba;
        const alpha = ((c[3] ?? 1) as number) * ((r[5] as number) ?? 1) * rec.dim;
        if (alpha < 0.03) return;
        const name = names.get(c) ?? `?${meshes.get(m) ?? 'mesh'}`;
        const fam = censusFamily(name, meshes.get(m) ?? '');
        if (!fam) return;
        const tx = Math.round(x + space.w / 2 - 0.5);
        const ty = Math.round(z + space.h / 2 - 0.5);
        const key = `${tx},${ty}`;
        const bag = alpha >= FAINT ? tiles : faint;
        if (!bag[key]) bag[key] = new Set();
        bag[key]!.add(fam);
      },
    };
    (rec as unknown as { meshTilt: unknown }).meshTilt = (
      m: Mesh,
      mat: unknown,
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      rot: number,
      _tilt: number,
      ...r: unknown[]
    ) => rec.mesh(m, mat, x, y, z, sx, sy, sz, rot, ...r);
    const flash = this.flashKind;
    this.flashKind = null;
    this.draw(rec as unknown as Drawer, time);
    this.flashKind = flash;
    const out = (b: Record<string, Set<string>>) =>
      Object.fromEntries(Object.entries(b).map(([k, v]) => [k, [...v].sort()]));
    // A faint family already counted bright on the tile is not listed twice.
    for (const [k, v] of Object.entries(faint)) for (const f of tiles[k] ?? []) v.delete(f);
    return { tiles: out(tiles), faint: out(faint) };
  }
}

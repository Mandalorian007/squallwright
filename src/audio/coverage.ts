/**
 * Audio coverage (audiopass): every `GameEvent` type, and every presentation moment that is not
 * an event, mapped to the sounds it makes, or to an explicit reason it is silent. `cues.ts`
 * (planCues) is the truth for events; this table names what it plays, so a new event type cannot
 * ship without a decision (`coverage.test.ts` fails on a missing or wrong row), and docs/audio.md
 * is generated from the same words.
 *
 * `sounds` are the bank sounds the event group may play (planCues). `blow` are the ones the
 * board's hit-stop plays on its land frame (blows.ts), `stinger` the music director's (score.ts).
 */
import type { GameEvent } from '../rules/types';

export type EventType = GameEvent['type'];

export type Coverage =
  | { sounds: readonly string[]; blow?: readonly string[]; stinger?: readonly string[] }
  | { silent: string; blow?: readonly string[] };

export const EVENT_CUES: Readonly<Record<EventType, Coverage>> = {
  step: { sounds: ['turn.player', 'turn.drowned'] },
  battleStart: { sounds: ['battle.start'] },
  battleWon: { sounds: ['battle.won'], stinger: ['battleWon', 'runWon'] },
  battleLost: { sounds: ['battle.lost'], stinger: ['battleLost', 'runLost'] },
  rewind: { sounds: ['rewind', 'undo.whoosh'] },
  deploy: { sounds: ['deploy.land'] },
  move: { sounds: ['wright.step'] },
  undoMove: { sounds: ['undo.whoosh'] },
  cast: {
    sounds: [
      'bolt.charge',
      'gust.inhale',
      'gust.blast',
      'draft.pull',
      'rime.cast',
      'frost.crystal',
    ],
  },
  strike: { sounds: ['bolt.crack', 'thunder.near', 'thunder.far.b'] },
  chain: { sounds: ['chain.zap', 'chain.arc'] },
  siphonFed: { sounds: ['siphon.feed'] },
  push: { sounds: ['gust.whoosh', 'chain.drag', 'ice.slide', 'push.slide'], blow: ['bump.thud'] },
  pushResisted: { sounds: ['push.resisted'] },
  pushEdge: { silent: 'Nothing moves at the storm wall, so nothing sounds.' },
  bump: {
    silent: 'Heard on its contact frame from the board (blows.ts), not from the event group.',
    blow: ['bump.thud', 'impact.thump', 'boss.hit'],
  },
  fall: { sounds: ['fall.chasm'] },
  eaten: { sounds: ['eaten.gulp'] },
  mired: { sounds: ['mired.squelch', 'jam.stop'] },
  unmired: { sounds: ['mired.squelch'] },
  damage: {
    sounds: [
      'hit.drowned',
      'hit.armor',
      'hit.wright',
      'ice.shatter',
      'glass.shatter',
      'death.shatter',
    ],
    blow: ['impact.thump', 'boss.hit'],
  },
  death: {
    sounds: [
      'death.drowned',
      'death.shatter',
      'death.blown',
      'death.wright',
      'sting.kill',
      'choir.fall',
      'maelstrom.groan',
    ],
    blow: ['boss.fall'],
  },
  wrightDown: { sounds: ['death.wright'] },
  houseHit: { sounds: ['house.hit', 'glass.clink', 'glass.shatter'], blow: ['impact.thump'] },
  freeze: { sounds: ['frost.crystal', 'ice.crackle'], blow: ['ice.grow'] },
  thaw: { sounds: ['thaw.drip'] },
  tile: { sounds: ['tile.flood', 'tile.dig', 'ice.crackle', 'frost.crystal'] },
  wet: { sounds: ['rain.patter'] },
  dry: { silent: 'Ground drying is a slow visual; a sound every round would be noise.' },
  almanacDraw: { sounds: ['almanac.draw'] },
  weather: {
    sounds: ['weather.rain', 'weather.gust', 'weather.frost', 'weather.fog', 'weather.calm'],
  },
  calm: { silent: 'The calm card already rang its bell on the weather event.' },
  enemyMove: { sounds: ['drowned.step'] },
  intent: { sounds: ['intent.tick'] },
  attack: {
    sounds: [
      'drowned.growl',
      'attack.claw',
      'attack.spit',
      'attack.flood',
      'attack.line',
      'maelstrom.groan',
      'engine.clank',
      'chain.cast',
      'choir.frost',
      'choir.swell',
    ],
  },
  attackSkipped: { sounds: ['frost.crystal', 'mired.squelch', 'jam.stop'] },
  spawnMarked: { sounds: ['spawn.bubbles'] },
  spawnBlocked: { sounds: ['bump.thud'] },
  surface: { sounds: ['drowned.surface'] },
  bossPhase: { sounds: ['maelstrom.groan', 'engine.clank'] },
  bossDive: { sounds: ['maelstrom.groan'] },
  bossRise: { sounds: ['drowned.surface'] },
  glassRestored: { sounds: ['glass.restored'], stinger: ['glassMended'] },
  coreGained: { sounds: ['core.gained'] },
  upgradePicked: { sounds: ['core.gained'], stinger: ['upgradeChosen'] },
};

/** Sounds a group adds on top of its events' own (the COMBO! sting, a killing bump's slam). */
export const GROUP_EXTRAS: readonly string[] = ['sting.combo', 'bump.thud'];

/**
 * Moments that are not game events: taps, panels, screens. `sounds` names the bank sounds (or
 * music themes, prefixed `theme:`), `silent` says why there is none. docs/audio.md lists these.
 */
export const UI_CUES: Readonly<Record<string, Coverage & { where: string }>> = {
  'Pick a hero / ability': { where: 'battle.ts applySelection', sounds: ['ui.select'] },
  'Aim (first tap on a target)': { where: 'battle.ts onTap arm', sounds: ['ui.tap'] },
  'Confirm an action': { where: 'battle.ts dispatch', sounds: ['ui.confirm'] },
  Cancel: { where: 'battle.ts', sounds: ['ui.cancel'] },
  'Refused tap (unlit tile, Rime refusal, "would do nothing")': {
    where: 'battle.ts onTap miss',
    sounds: ['ui.invalid'],
  },
  'Aimed hit would hurt a hero (amber chip / Bolt preview)': {
    where: 'battle.ts applySelection',
    sounds: ['ui.warn'],
  },
  'End turn first tap (asks: a hero can still act)': {
    where: 'hud.ts onEnd arm',
    sounds: ['ui.ask'],
  },
  'End turn confirmed': { where: 'battle.ts endTurn', sounds: ['ui.confirm'] },
  'Restart turn armed / confirmed': { where: 'battle.ts rewind', sounds: ['ui.tap', 'ui.confirm'] },
  'Undo step': { where: 'battle.ts undoMove', sounds: ['ui.confirm', 'undo.whoosh'] },
  'SAVED! callout': { where: 'render/playback.ts', sounds: ['sting.saved'] },
  'DIG STOPPED! / STUCK! NO DIG': {
    where: 'cues.ts mired / attackSkipped',
    sounds: ['jam.stop', 'mired.squelch'],
  },
  'Result stars and win': {
    where: 'render/floaters.ts celebrate',
    sounds: ['sting.win', 'sting.star'],
  },
  'Loss rain-out': { where: 'render/floaters.ts rainOut', sounds: ['sting.rain'] },
  'First fall kill of a battle (hook28)': {
    where: 'render/playback.ts signature',
    sounds: ['sting.gale'],
  },
  'First shatter of a battle (hook28)': {
    where: 'render/playback.ts signature',
    sounds: ['sting.shatter'],
  },
  'New best star on a replay (hook28)': {
    where: 'ui/battle-list.ts decorateReplayResult',
    sounds: ['sting.best'],
  },
  'Town (run health) takes a hit': {
    where: 'cues.ts houseHit',
    sounds: ['house.hit', 'glass.clink'],
  },
  'Story card line': { where: 'scenes/story.ts', sounds: ['ui.page'] },
  'Story stage music': { where: 'scenes/story.ts', sounds: ['theme:region or title'] },
  'Title / region map / reward screens': {
    where: 'title.ts, run/scene.ts',
    sounds: ['theme:title', 'theme:region'],
  },
  'Menu buttons outside the battle': {
    where: 'title, run screens',
    silent: 'Not wired yet; the battle HUD is where taps matter. A follow-up can add ui.tap.',
  },
  'Install chip': {
    where: 'game/install.ts',
    silent: 'Opens the browser install sheet; no sound.',
  },
  'Crash screen / update prompt': {
    where: 'game/crash, game/boot/screens.ts',
    silent: 'Shown when the game cannot run or must reload; the audio layer may be gone.',
  },
  'Mute / volume controls': {
    where: 'hud.ts settings, audio/volume.ts',
    silent: 'The change is the feedback.',
  },
};

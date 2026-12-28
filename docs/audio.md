# Audio

What every game moment sounds like, how the mix holds together on a phone, and the volume API.
Every sound is synthesized (`src/audio/bank.ts`); there are no audio files. The code tour is
[src/audio/README.md](../src/audio/README.md).

The tables below come from `src/audio/coverage.ts`. `src/audio/coverage.test.ts` fails if a
`GameEvent` kind has no row, if a row names a sound the bank does not have, or if `planCues`
plays something its row does not list (or plays anything for a silent row). **A new event type
needs a row: sounds, or `silent` with a reason.**

## Game events

"Sounds" are planned per event group by `planCues` (`cues.ts`). "Blow" sounds play from the
board on the hit-stop frame (`blows.ts`). "Stinger" is the music director's phrase (`score.ts`).
On top of its events, a group may add `sting.combo` (COMBO!) and `bump.thud` (a killing slam).

| Event | Sounds | Blow | Stinger |
|---|---|---|---|
| `step` | `turn.player`, `turn.drowned` |  |  |
| `battleStart` | `battle.start` |  |  |
| `battleWon` | `battle.won` |  | `battleWon`, `runWon` |
| `battleLost` | `battle.lost` |  | `battleLost`, `runLost` |
| `rewind` | `rewind`, `undo.whoosh` |  |  |
| `deploy` | `deploy.land` |  |  |
| `move` | `wright.step` |  |  |
| `undoMove` | `undo.whoosh` |  |  |
| `cast` | `bolt.charge`, `gust.inhale`, `gust.blast`, `draft.pull`, `rime.cast`, `frost.crystal` |  |  |
| `strike` | `bolt.crack`, `thunder.near`, `thunder.far.b` |  |  |
| `chain` | `chain.zap`, `chain.arc` |  |  |
| `siphonFed` | `siphon.feed` |  |  |
| `push` | `gust.whoosh`, `chain.drag`, `ice.slide`, `push.slide` | `bump.thud` |  |
| `pushResisted` | `push.resisted` |  |  |
| `pushEdge` | silent: Nothing moves at the storm wall, so nothing sounds. |  |  |
| `bump` | silent: Heard on its contact frame from the board (blows.ts), not from the event group. | `bump.thud`, `impact.thump`, `boss.hit` |  |
| `fall` | `fall.chasm` |  |  |
| `eaten` | `eaten.gulp` |  |  |
| `mired` | `mired.squelch`, `jam.stop` |  |  |
| `unmired` | `mired.squelch` |  |  |
| `damage` | `hit.drowned`, `hit.armor`, `hit.wright`, `ice.shatter`, `glass.shatter`, `death.shatter` | `impact.thump`, `boss.hit` |  |
| `death` | `death.drowned`, `death.shatter`, `death.blown`, `death.wright`, `sting.kill`, `choir.fall`, `maelstrom.groan` | `boss.fall` |  |
| `wrightDown` | `death.wright` |  |  |
| `houseHit` | `house.hit`, `glass.clink`, `glass.shatter` | `impact.thump` |  |
| `freeze` | `frost.crystal`, `ice.crackle` | `ice.grow` |  |
| `thaw` | `thaw.drip` |  |  |
| `tile` | `tile.flood`, `tile.dig`, `ice.crackle`, `frost.crystal` |  |  |
| `wet` | `rain.patter` |  |  |
| `dry` | silent: Ground drying is a slow visual; a sound every round would be noise. |  |  |
| `almanacDraw` | `almanac.draw` |  |  |
| `weather` | `weather.rain`, `weather.gust`, `weather.frost`, `weather.fog`, `weather.calm` |  |  |
| `calm` | silent: The calm card already rang its bell on the weather event. |  |  |
| `enemyMove` | `drowned.step` |  |  |
| `intent` | `intent.tick` |  |  |
| `attack` | `drowned.growl`, `attack.claw`, `attack.spit`, `attack.flood`, `attack.line`, `maelstrom.groan`, `engine.clank`, `chain.cast`, `choir.frost`, `choir.swell` |  |  |
| `attackSkipped` | `frost.crystal`, `mired.squelch`, `jam.stop` |  |  |
| `spawnMarked` | `spawn.bubbles` |  |  |
| `spawnBlocked` | `bump.thud` |  |  |
| `surface` | `drowned.surface` |  |  |
| `bossPhase` | `maelstrom.groan`, `engine.clank` |  |  |
| `bossDive` | `maelstrom.groan` |  |  |
| `bossRise` | `drowned.surface` |  |  |
| `glassRestored` | `glass.restored` |  | `glassMended` |
| `coreGained` | `core.gained` |  |  |
| `upgradePicked` | `core.gained` |  | `upgradeChosen` |

## Moments that are not events

| Moment | Sounds | Where |
|---|---|---|
| Pick a hero / ability | `ui.select` | `battle/intents.ts selectUnit, chooseAbility` |
| Aim (first tap on a target) | `ui.tap` | `battle/input.ts onTap arm` |
| Confirm an action | `ui.confirm` | `battle/intents.ts confirm`, `battle/input.ts onTap` |
| Cancel | `ui.cancel` | `battle/intents.ts cancel`, `battle/input.ts onBack` |
| Refused tap (unlit tile, Rime refusal, "would do nothing") | `ui.invalid` | `battle/input.ts onTap miss` |
| Aimed hit would hurt a hero (amber chip / Bolt preview) | `ui.warn` | `battle/selection.ts applySelection` |
| End turn confirmed | `ui.confirm` | `battle/intents.ts endTurn` |
| Restart turn armed / confirmed | `ui.tap`, `ui.confirm` | `battle/intents.ts rewind` |
| Undo step | `ui.confirm`, `undo.whoosh` | `battle/intents.ts undoMove` |
| SAVED! callout | `sting.saved` | `render/playback.ts` |
| DIG STOPPED! / STUCK! NO DIG | `jam.stop`, `mired.squelch` | `cues.ts mired / attackSkipped` |
| Result stars and win | `sting.win`, `sting.star` | `render/floaters.ts celebrate` |
| Loss rain-out | `sting.rain` | `render/floaters.ts rainOut` |
| First fall kill of a battle (hook28) | `sting.gale` | `render/playback.ts signature` |
| First shatter of a battle (hook28) | `sting.shatter` | `render/playback.ts signature` |
| New best star on a replay (hook28) | `sting.best` | `ui/battle-list.ts decorateReplayResult` |
| Town (run health) takes a hit | `house.hit`, `glass.clink` | `cues.ts houseHit` |
| Story card line | `ui.page` | `scenes/story.ts` |
| Story stage music | `theme:region or title` | `scenes/story.ts` |
| Title / region map / reward screens | `theme:title`, `theme:region` | `title.ts, run/scene.ts` |
| Menu buttons outside the battle | silent: Not wired yet; the battle HUD is where taps matter. A follow-up can add ui.tap. | `title, run screens` |
| Install chip | silent: Opens the browser install sheet; no sound. | `game/install.ts` |
| Crash screen / update prompt | silent: Shown when the game cannot run or must reload; the audio layer may be gone. | `game/crash, game/boot/screens.ts` |
| Mute / volume controls | silent: The change is the feedback. | `hud.ts settings, audio/volume.ts` |

The Town (the run's health, the storm glass) taking a hit is `houseHit`: `house.hit` plus a
`glass.clink` that drops in pitch as the glass empties, and `glass.shatter` on the last pane.

## Mix

- **Buses.** music, sfx and ui. Default volumes: master 0.8, music 0.7, Effects 0.9. The ui bus
  has no slider: it follows Effects a fixed step under it (`UI_OF_SFX`).
- **Master limiter** (`master.ts`). A soft knee from −12 dB, ratio 12.
- **Per group.** At most 6 sfx per event group (`VOICE_CAP`), by priority: kill, damage, crack,
  thunder, everything else. Equal sounds repeat 3 times at most (hits 5), each a semitone up and
  1.5 dB down.
- **Across groups** (`spreadLoud`, new). In a fast enemy turn the groups land 0.2 s apart. No
  more than 3 loud onsets (kills and hits) start in any 120 ms; the rest move 45 ms later (twice
  at most, so a sound stays on its picture) and drop 2 dB a step.
- **Routine chatter** (new). Spawn bubbles, a Drowned surfacing and a siphon drinking play at
  −6 dB (`ROUTINE`). They used to be louder than the player's own kill.
- **Ducking.** Big events duck the music (`DUCK_DEPTH` 0.7), and a cast's wind-up ducks it
  −6 dB. The story stage plays the region's theme (the title theme before a run) ducked −4 dB
  under the text (`STORY_DUCK`, bus-scale key `sw-story`). The duck is released when the stage
  exits. Before this pass the story stage was silent: no layer held the music, so the theme
  faded out 1.2 s after the battle left.
- **Settings.** Every bus follows the stored mixer (`persistMixer`, save key `squallwright`).
  Mute is one master switch.

## Volume API

For a settings screen. Each function takes the engine (`ctx.audio`), so it needs no audio layer.
Exported from `src/audio/index.ts` (and `src/audio/volume.ts`):

```ts
setMusicVolume(ctx.audio, v)   // 0..1, clamped; NaN is 0
setSfxVolume(ctx.audio, v)     // Effects: sfx bus, and the ui bus follows
setMasterVolume(ctx.audio, v)
setMuted(ctx.audio, muted)
toggleMuted(ctx.audio)         // returns the new state
getVolumes(ctx.audio)          // { master, music, sfx, muted }
```

The battle layer's `setVolume(bus, v)`, `setMuted` and `toggleMute` call the same functions.
Every change persists.

## Critic pass (wave 20)

Each one-shot was rendered offline at the default bus gains (`critic.ts` `measureBank`). The
measurements were short-term loudness, peak, and the share of energy above 5 kHz ("top").
A phone speaker has almost no bass and is loudest from 2 to 6 kHz, so a high top share reads as
harsh there.

| Finding | Before | Fix |
|---|---|---|
| Drowned chatter louder than the player's payoff | `spawn.bubbles` −16.6, `drowned.surface` −17.2, `siphon.feed` −16.8 against `sting.kill` −29.6, `bolt.crack` −27.6 | `ROUTINE` −6 dB on spawn, surface, siphon; rewind −4.4 dB |
| Fallen hero heard twice | `death` (side wright) and `wrightDown` both played `death.wright`, 40 ms apart at two pans | one fall per hero |
| `frost.crystal` hiss | 84 % of its energy above 5 kHz (white noise and crackle through high-pass) | noise and crackle narrowed to band-pass and cut by about 8 dB; the chimes carry it |
| `rain.patter` fizz | 77 % above 5 kHz | crackle centred at 2.4 kHz, hiss cut |
| Busy enemy turn, groups 0.2 s apart | 7–8 loud onsets in 120 ms, 1.26 into the limiter | `spreadLoud`: 0.94 into the limiter |

Still bright but left alone: `ice.grow` (96 % top, but quiet at −34.6 and short), `chain.arc`
and `chain.zap` (electric is meant to crackle), `ice.crackle`. They are the next candidates if
a playtest finds the ice harsh. `maelstrom.groan` (−15.4) and `thunder.near` (−17.4) are the
loudest sounds in the bank, but they are rare boss and storm beats.

New sounds in this pass:

- `ui.ask`: two soft bells for the End-turn first tap.
- `ui.warn`: a low two-note knock for the amber friendly-fire aim, and for End turn when a hero
  will fall.
- `ui.page`: a breath of paper for each story line.
- `jam.stop`: a grinding stop and clunk for DIG STOPPED! (a boss mired by lightning).

/**
 * The story between battles as an engine scene (story13): it clears to deep sea and shows one
 * story card (src/ui/story-card.ts). Enter / Space show the next line, Escape skips. When the
 * scene ends (last tap or Skip), `onDone` opens whatever comes next.
 *
 * `storyDue` says which scene a state is due, if any not yet seen; main.ts plays it before a
 * battle opens or before the run screens after one (the hooks stay there, nowhere else).
 */
import type { Scene } from '@thunderclap-engine/engine/core';
import type { Camera, Frame } from '@thunderclap-engine/engine/render';
import { createAudio, type SwAudio } from '../audio';
import { sting } from '../audio/stings';
import { kickerFor, loadStory, sceneAfterBattle, sceneBeforeBattle } from '../content/story';
import type { SwCtx } from '../game/engine';
import { linearRgb, PALETTE } from '../game/palette';
import {
  SHARE_WORDS,
  type ShareOutcome,
  shareCopyText,
  shareResult,
  shareSheetAvailable,
} from '../game/share';
import { starsOf } from '../game/stars';
import type { GameState } from '../rules/types';
import { backdropFor } from '../ui/backdrops';
import {
  markStorySeen,
  openStoryStore,
  type StoryCard,
  showStoryCard,
  storySeen,
} from '../ui/story-card';

const SEA = linearRgb(PALETTE.deepSea);

/**
 * audiopass: the story stage's music bed. The region's theme (the title's before a run has one)
 * plays under the card, held this far down (about −4 dB) so it reads as an underscore while the
 * player reads; it comes back up as the scene ends. Each line turns a page (`ui.page`).
 */
export const STORY_DUCK = 0.62;
const STORY_DUCK_KEY = 'sw-story';

/** The unseen scene due when `when` happens to `state`, or null. */
export function storyDue(state: GameState | null, when: 'before' | 'after'): string | null {
  const id = when === 'before' ? sceneBeforeBattle(state) : sceneAfterBattle(state);
  if (!id || !loadStory().scenes[id]) return null;
  const store = openStoryStore();
  // roster16: either prologue tells the opening; a player who has seen one never gets the other.
  if (id === 'prologue' && storySeen(store, 'prologue:wren')) return null;
  if (id === 'prologue:wren' && storySeen(store, 'prologue')) return null;
  return storySeen(store, id) ? null : id;
}

/**
 * pwa20: the run's result for "The End"'s share button: no spoilers, the stars earned when any.
 *   Squallwright · The End
 *   I broke the storm and every window on the coast is lit. ★ 22 stars in 9 battles.
 */
export function endShareText(state: GameState | null): string {
  const marks = starsOf(state?.run);
  const stars = marks.reduce((n, m) => n + m.stars, 0);
  const tally =
    stars > 0
      ? ` ★ ${stars} ${stars === 1 ? 'star' : 'stars'} in ${marks.length} ${marks.length === 1 ? 'battle' : 'battles'}.`
      : '';
  return `Squallwright · The End\nI broke the storm and saved the coast.${tally}`;
}

/**
 * The line under the share button after a share. Nothing could copy ('manual'): the text itself,
 * for the player to select.
 */
export function shareNote(how: ShareOutcome, text: string): string | null {
  if (how === 'cancelled') return null;
  if (how === 'shared') return SHARE_WORDS.shared;
  return how === 'manual' ? shareCopyText({ title: '', text }) : SHARE_WORDS.copied;
}

export function createStoryScene(
  ctx: SwCtx,
  opts: { id: string; state: GameState | null; onDone(): void },
): Scene<unknown, Frame, Camera> {
  let card: StoryCard | null = null;
  let audio: SwAudio | null = null;
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    opts.onDone();
  };
  return {
    name: 'story',
    enter() {
      const story = loadStory();
      const scene = story.scenes[opts.id]!;
      // Shown is seen: a skip counts, and a reload mid-scene doesn't show it again.
      markStorySeen(openStoryStore(), opts.id);
      audio = createAudio(ctx);
      const region = opts.state?.run?.region ?? null;
      if (region) audio.setRegion(region);
      else audio.setTheme('title');
      ctx.audio.setBusScale('music', STORY_DUCK, 0.6, STORY_DUCK_KEY);
      card = showStoryCard({
        doc: ctx.ui.layers.panels.ownerDocument,
        host: ctx.ui.layers.panels,
        scene,
        kicker: kickerFor(story, opts.id, opts.state),
        backdrop: backdropFor(opts.id),
        // pwa20: the campaign's end card ("The End") offers to share the run.
        share: scene.end
          ? {
              label: shareSheetAvailable() ? SHARE_WORDS.share : 'Copy result',
              run: () => {
                const text = endShareText(opts.state);
                return shareResult({ title: 'Squallwright', text }).then((how) =>
                  shareNote(how, text),
                );
              },
            }
          : null,
        onLine: () => sting('ui.page'),
        onDone: end,
      });
    },
    exit() {
      card?.dispose();
      card = null;
      ctx.audio.clearBusScale('music', STORY_DUCK_KEY, 0.5);
      audio?.dispose();
      audio = null;
    },
    update(dt: number) {
      audio?.update(dt);
      if (ctx.input.pressed('back')) card?.skip();
      else if (ctx.input.pressed('confirm')) card?.next();
    },
    render(frame) {
      frame.clearColor.r = SEA.r;
      frame.clearColor.g = SEA.g;
      frame.clearColor.b = SEA.b;
    },
  };
}

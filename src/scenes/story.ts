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
import { kickerFor, loadStory, sceneAfterBattle, sceneBeforeBattle } from '../content/story';
import type { SwCtx } from '../game/engine';
import { linearRgb, PALETTE } from '../game/palette';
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

export function createStoryScene(
  ctx: SwCtx,
  opts: { id: string; state: GameState | null; onDone(): void },
): Scene<unknown, Frame, Camera> {
  let card: StoryCard | null = null;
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
      card = showStoryCard({
        doc: ctx.ui.layers.panels.ownerDocument,
        host: ctx.ui.layers.panels,
        scene,
        kicker: kickerFor(story, opts.id, opts.state),
        backdrop: backdropFor(opts.id),
        onDone: end,
      });
    },
    exit() {
      card?.dispose();
      card = null;
    },
    update() {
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

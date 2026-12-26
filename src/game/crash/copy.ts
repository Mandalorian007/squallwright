/** The words on the crash screen and the update prompt (crash20). Plain, short, calm. */
import type { ScreenCopy } from '../boot/copy';

/** A scene broke while the game was running. `saved`: the run's save reached storage. */
export function crashCopy(opts: { saved: boolean; detail?: string }): ScreenCopy {
  return {
    heading: 'Something went wrong',
    body: [
      opts.saved
        ? 'Your run is saved. Reload to pick up where you left off, or go back to the title.'
        : 'Reloading usually fixes it, or go back to the title.',
    ],
    footer: opts.detail ? [`Details: ${opts.detail}`] : [],
  };
}

/** A newer build replaced the one this page was loaded from. */
export const UPDATE_COPY: ScreenCopy = {
  heading: 'New version available',
  body: ['Squallwright was updated while it was open. Tap to reload. Your run is saved.'],
};

export const RELOAD = 'Reload';
export const BACK_TO_TITLE = 'Back to title';
export const TAP_TO_RELOAD = 'Tap to reload';

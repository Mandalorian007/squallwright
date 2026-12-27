/** The words on the crash screen and the update prompt (crash20). Plain, short, calm. */
import { t } from '../../content/copy';
import type { ScreenCopy } from '../boot/copy';

/** A scene broke while the game was running. `saved`: the run's save reached storage. */
export function crashCopy(opts: { saved: boolean; detail?: string }): ScreenCopy {
  return {
    heading: t('crash.heading'),
    body: [opts.saved ? t('crash.saved') : t('crash.unsaved')],
    footer: opts.detail ? [t('crash.details', { detail: opts.detail })] : [],
  };
}

/** A newer build replaced the one this page was loaded from. */
export const UPDATE_COPY: ScreenCopy = {
  get heading() {
    return t('crash.update.heading');
  },
  get body() {
    return [t('crash.update.body')];
  },
};

export const RELOAD = t('crash.reload');
export const BACK_TO_TITLE = t('crash.backToTitle');
export const TAP_TO_RELOAD = t('crash.tapToReload');

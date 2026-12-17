// What the tutorial remembers between sessions: the cues already seen and whether Millrace has
// been finished once. Plain JSON, kept in its own slot of the engine save store (CLAUDE.md 7).
// This file never imports the engine: the scene makes the store with `createSaveStore(
// tutorialStoreOptions())` and passes it to `loadProgress` / `saveProgress`.

/** The save payload version for the tutorial slot. */
export const TUTORIAL_SAVE_VERSION = 1;

export interface TutorialProgress {
  version: 1;
  /** Cue ids already shown (or learned without being shown), oldest first. */
  seen: string[];
  /** The battle that teaches was won once (D-030a: a loss plays it again): no more cues, ever,
   *  until a reset. */
  finished: boolean;
}

/** The part of the engine's `SaveStore<TutorialProgress>` these helpers use. */
export interface ProgressStore {
  get(): unknown;
  set(data: TutorialProgress): boolean;
  flush?(): boolean;
}

export function emptyProgress(): TutorialProgress {
  return { version: 1, seen: [], finished: false };
}

export function isProgress(v: unknown): v is TutorialProgress {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as Partial<TutorialProgress>;
  return (
    p.version === 1 &&
    Array.isArray(p.seen) &&
    p.seen.every((s) => typeof s === 'string') &&
    typeof p.finished === 'boolean'
  );
}

/**
 * Options for the engine's `createSaveStore` (slot `thunderclap:squallwright:tutorial`). Spread
 * extra options (tests: `storage: new MemoryStorage()`, `debounceMs: 0`) over the result.
 */
export function tutorialStoreOptions() {
  return {
    game: 'squallwright',
    slot: 'tutorial',
    version: TUTORIAL_SAVE_VERSION,
    defaults: emptyProgress,
    schema: isProgress,
  };
}

/** Read the progress back; anything unreadable is a fresh start, never a throw. */
export function loadProgress(store: ProgressStore): TutorialProgress {
  try {
    const v = store.get();
    return isProgress(v)
      ? { version: 1, seen: [...v.seen], finished: v.finished }
      : emptyProgress();
  } catch {
    return emptyProgress();
  }
}

/** Write the progress (the store debounces; it flushes on pagehide). False if it failed. */
export function saveProgress(store: ProgressStore, progress: TutorialProgress): boolean {
  try {
    return store.set({ version: 1, seen: [...progress.seen], finished: progress.finished });
  } catch {
    return false;
  }
}

/** Forget every cue and the finished flag, so the next Millrace teaches again. */
export function resetProgress(store: ProgressStore): void {
  try {
    store.set(emptyProgress());
    store.flush?.();
  } catch {
    // Storage can fail in any way; a reset that can't be written only means cues stay off.
  }
}

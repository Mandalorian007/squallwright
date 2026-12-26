// The in-battle tutorial (D-014). Pure: no DOM, GPU or engine. See tutorial.ts for the wiring.

export {
  CUE_TEXT,
  CUES,
  type CueHighlight,
  type CueId,
  cardTiles,
  cueWords,
  type HudPart,
  intentTiles,
  type Lesson,
  type LiveCueId,
  NO_UI,
  type RetiredCueId,
  type TutorialCue,
  type TutorialUi,
} from './cues';
export {
  emptyProgress,
  isProgress,
  loadProgress,
  type ProgressStore,
  resetProgress,
  saveProgress,
  TUTORIAL_SAVE_VERSION,
  type TutorialProgress,
  tutorialStoreOptions,
} from './progress';
export {
  createTutorial,
  DEFAULT_TUTORIAL,
  type Tutorial,
  type TutorialContent,
  type TutorialOptions,
} from './tutorial';

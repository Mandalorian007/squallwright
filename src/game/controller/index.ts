// The controller (C8, C10): the one place that calls the rules API and touches the save store.
// Only scenes (and the app entry) import this folder (C9, scripts/check-boundaries.mjs).

export {
  fallbackSuggest,
  type HintPlan,
  hintPlan,
  housesAtRisk,
  restartTurn,
  suggest,
  turnTouched,
  undoStep,
} from './assist';
export {
  type BotOptions,
  chooseBotAction,
  scoreAction,
  scorePreview,
  suggestAction,
  threatOf,
} from './bot';
export {
  type Controller,
  type ControllerOptions,
  createController,
  EMPTY_STATE,
  type HistoryEntry,
  type Listener,
} from './controller';
export { createFakeRules, FAKE_MAP, fakeBattleState, fakeSetup } from './fake-rules';
export { battleState, type ReplayResult, replay } from './replay';
export {
  createRunSave,
  discard,
  migrate,
  type ResumeMiss,
  type RunSave,
  resume,
  SAVE_MIGRATIONS,
  SAVE_VERSION,
  type SaveData,
  type SaveMigration,
  takeLostSave,
  writeSave,
} from './save';

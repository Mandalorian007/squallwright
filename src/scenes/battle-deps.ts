/**
 * The one place the battle scene gets its collaborators. Phase B swaps each STUB line for the
 * real lane's export as it lands on main, then deletes the stub file (docs/workstreams/battle.md).
 *
 *   loadContent        content lane   src/content/index.ts      real (merged)
 *   createRules        rules-core     src/rules/index.ts        STUB
 *   createController   controller     src/game/controller/      real (merged)
 *   chooseBotAction    controller     src/game/controller/      real (merged)
 *   openSave           controller     src/game/controller/save  real (merged)
 *   createRender       board          src/render/index.ts       STUB
 *   createFx           fx             src/fx/index.ts           STUB
 *   createUi           hud            src/ui/index.ts           STUB
 *   createAudio        audio          src/audio/index.ts        real (merged)
 */

import { createAudio } from '../audio';
import { loadContent } from '../content';
import { chooseBotAction, createController, createRunSave, type RunSave } from '../game/controller';
import type { CreateAudio, CreateFx, CreateRender, CreateUi } from '../game/view';
import type { RngState } from '../rules/rng';
import type { Action, Content, GameState, RulesApi } from '../rules/types';
import type { Controller } from './battle-model';
import { createStubFx } from './stubs/fx';
import { createStubRender } from './stubs/render';
import { createStubRules } from './stubs/rules';
import { createStubUi } from './stubs/ui';

export interface BattleDeps {
  loadContent(): Content;
  createRules(content: Content): RulesApi;
  /** Saves after every dispatch when `save` is given (C8). */
  createController(rules: RulesApi, opts: { initial: GameState; save: RunSave | null }): Controller;
  /** Null when there is nothing to do. */
  chooseBotAction(rules: RulesApi, state: GameState, rng: RngState): Action | null;
  /** The run's save slot (C8), or null where storage is not wanted. */
  openSave(): RunSave | null;
  createRender: CreateRender;
  createFx: CreateFx;
  createUi: CreateUi;
  createAudio: CreateAudio;
}

export const DEPS: BattleDeps = {
  loadContent,
  createRules: createStubRules,
  createController,
  chooseBotAction: (rules, state, rng) => chooseBotAction(rules, state, rng),
  openSave,
  createRender: createStubRender,
  createFx: createStubFx,
  createUi: createStubUi,
  createAudio,
};

let runSave: RunSave | null = null;

/** One store per page; writes are synchronous so a reload right after an action resumes it. */
function openSave(): RunSave | null {
  try {
    runSave ??= createRunSave({ debounceMs: 0 });
  } catch {
    return null;
  }
  return runSave;
}

let content: Content | null = null;
let rules: RulesApi | null = null;

/** Content and rules are built once per page: content is static, the rules are pure. */
export function contentAndRules(): { content: Content; rules: RulesApi } {
  content ??= DEPS.loadContent();
  rules ??= DEPS.createRules(content);
  return { content, rules };
}

export type { RunSave };

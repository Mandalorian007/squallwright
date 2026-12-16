/**
 * The one place the battle scene gets its collaborators. Phase B swaps each STUB line for the
 * real lane's export as it lands on main, then deletes the stub file (docs/workstreams/battle.md).
 *
 *   loadContent        content lane   src/content/index.ts      STUB
 *   createRules        rules-core     src/rules/index.ts        STUB
 *   createController   controller     src/game/controller/      STUB
 *   chooseBotAction    controller     src/game/controller/      STUB
 *   openSave           controller     (C8 store)                STUB
 *   createRender       board          src/render/index.ts       STUB
 *   createFx           fx             src/fx/index.ts           STUB
 *   createUi           hud            src/ui/index.ts           STUB
 *   createAudio        audio          src/audio/index.ts        STUB
 */

import type { CreateAudio, CreateFx, CreateRender, CreateUi } from '../game/view';
import type { RngState } from '../rules/rng';
import type { Action, Content, GameState, RulesApi } from '../rules/types';
import type { Controller } from './battle-model';
import { createStubAudio } from './stubs/audio';
import { chooseStubBotAction } from './stubs/bot';
import { loadStubContent } from './stubs/content';
import { createStubController } from './stubs/controller';
import { createStubFx } from './stubs/fx';
import { createStubRender } from './stubs/render';
import { createStubRules } from './stubs/rules';
import { openStubSave, type RunSave } from './stubs/save';
import { createStubUi } from './stubs/ui';

export interface BattleDeps {
  loadContent(): Content;
  createRules(content: Content): RulesApi;
  createController(rules: RulesApi, opts: { initial: GameState }): Controller;
  chooseBotAction(rules: RulesApi, state: GameState, rng: RngState): Action;
  /** The run's save slot (C8), or null where storage is not wanted. */
  openSave(): RunSave | null;
  createRender: CreateRender;
  createFx: CreateFx;
  createUi: CreateUi;
  createAudio: CreateAudio;
}

export const DEPS: BattleDeps = {
  loadContent: loadStubContent,
  createRules: createStubRules,
  createController: createStubController,
  chooseBotAction: chooseStubBotAction,
  openSave: openStubSave,
  createRender: createStubRender,
  createFx: createStubFx,
  createUi: createStubUi,
  createAudio: createStubAudio,
};

let content: Content | null = null;
let rules: RulesApi | null = null;

/** Content and rules are built once per page: content is static, the rules are pure. */
export function contentAndRules(): { content: Content; rules: RulesApi } {
  content ??= DEPS.loadContent();
  rules ??= DEPS.createRules(content);
  return { content, rules };
}

export type { RunSave };

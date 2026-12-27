/**
 * The page's language, fixed before any copy is read (i18n2). main.ts imports this module first,
 * so the player's saved choice comes through the settings store (CLAUDE.md non-negotiable 7)
 * rather than content/ reading storage itself: content/locale.ts may not import the engine.
 */
import { pickLocale, setActiveLocale } from '../content/locale';
import { readSettings } from './settings';

if (import.meta.env.MODE !== 'test') {
  setActiveLocale(
    pickLocale({
      search: globalThis.location?.search,
      saved: readSettings().lang,
      navigator: globalThis.navigator?.language,
    }),
  );
}

# src/content/

Data for units, abilities, upgrades, regions, maps and copy. It is plain JSON with no engine and no DOM, and it imports only `content/` and `rules/types.ts` (scripts/check-boundaries.mjs). Owner: the **content** lane. **rules-spec** owns `src/rules/situations/fixtures.ts`, which is separate. The rules may import content only with `import type`.

- `data/units.json`, `abilities.json`, `upgrades.json`, `regions.json`, `text.json` (unit and weather copy).
- `data/maps/<region>/<id>.json`: a `MapDef` plus `blurb`, `teaches`, and optional `enemyPool`, `deck` and `dev`.
- `index.ts`: `loadContent()` (validated and cached), `setupForMap()`, `mapStats()`.
- `validate.ts`: `validateContent()` throws one `ContentError` listing every problem with its path.

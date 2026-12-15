# src/content/

Data: units, maps, the storm deck and the situations. It is plain values with no engine and no DOM, and it imports only `content/` and `rules/types.ts` (scripts/check-boundaries.mjs). Its owner is not yet decided: the PM will assign it in wave 1, and docs/PLAN.md names **content-reedwater** as likely. **rules-spec** owns `src/rules/situations/fixtures.ts`, which is separate. The rules may import content only with `import type`.

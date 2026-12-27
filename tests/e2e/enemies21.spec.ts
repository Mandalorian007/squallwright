/**
 * enemies21: the two new Drowned are met on their own maps. Each opens as a lone battle on a
 * profile that has met every other kind (`?scene=maps&map=…`): the battle's intro card names the
 * new kind with its rules numbers filled in as it rises; once closed, the kind's telegraph is
 * on the board as threat marks (the overlay census, as scripts/mark-count.mjs reads it) on the
 * tiles its intent will hit. Dev server (`window.__sw`, `window.__swMarks`).
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/enemies21/.
 */
import type { Coord, GameState, Intent } from '../../src/rules/types';
import { expect, INTRO_KINDS, test } from './fixtures';
import { animationsDone, boot, copyx, DEV_URL, frames, pastCalm, shot } from './helpers';

interface Win {
  __sw: {
    battle: {
      state(): GameState;
      busy(): boolean;
      dispatch(a: { type: 'endTurn' }): unknown;
    } | null;
  };
  __swMarks: {
    census(t: number): { tiles: Record<string, string[]>; faint: Record<string, string[]> };
  };
}

const CASES = [
  { kind: 'harpooner', map: 'sea-wall' },
  { kind: 'raker', map: 'ice-road' },
] as const;

test.use({
  introsSeen: false,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

for (const c of CASES) {
  test(`${c.kind}: its first-sight card, then its threat on the board`, async ({ page }) => {
    test.setTimeout(60_000);
    // Every other kind already met, so this battle's card is the new one's.
    await page.addInitScript(
      (seen: string[]) => {
        const env = { v: 1, t: 0, d: { version: 1, seen } };
        localStorage.setItem('thunderclap:squallwright:intros', JSON.stringify(env));
      },
      INTRO_KINDS.filter((k) => k !== c.kind),
    );
    await boot(page, `${DEV_URL}?scene=maps&map=${c.map}&hand=1`);
    await page.waitForFunction(() => (window as unknown as Win).__sw?.battle != null);
    // calm16: turn 1 is the calm set-up with no Drowned up; they rise as it ends.
    await pastCalm(page);

    const card = page.getByTestId('intro-card');
    await expect(card).toHaveCount(1);
    expect(((await card.getAttribute('data-kinds')) ?? '').split(' ')).toContain(c.kind);
    // The name and the line with its rule numbers filled, read from the copy table (testkeys).
    await expect(card).toContainText(copyx(`units.${c.kind}.fullName`));
    await expect(card).toContainText(copyx(`intro.unit.${c.kind}.line`));
    // Every number hole filled: no braces left for the player.
    expect(await card.innerText()).not.toMatch(/[{}]/);
    await shot(page, `enemies21/${c.kind}-card-390x844`);
    await animationsDone(page);
    await page.getByTestId('intro-go').click();
    await expect(card).toHaveCount(0);
    await frames(page);

    type Read = {
      intent: string;
      debug: string;
      tiles: { x: number; y: number; fams: string[] }[];
    } | null;
    const read = (): Promise<Read> =>
      page.evaluate((kind) => {
        const w = window as unknown as Win;
        const b = w.__sw.battle!.state().battle!;
        const u = b.units.find((v) => v.def === kind && v.hp > 0 && v.intent);
        if (!u) return null;
        const it = u.intent as Intent;
        const tiles: Coord[] = [];
        if (it.kind === 'sweep') {
          for (const k of [0, -1, 1]) {
            const x = u.x + it.dx + k * Math.abs(it.dy);
            const y = u.y + it.dy + k * Math.abs(it.dx);
            if (x >= 0 && y >= 0 && x < b.width && y < b.height) tiles.push({ x, y });
          }
        } else if (it.kind === 'line') {
          const dx = it.dir === 'E' ? 1 : it.dir === 'W' ? -1 : 0;
          const dy = it.dir === 'S' ? 1 : it.dir === 'N' ? -1 : 0;
          // The chain marks the tiles it runs over up to its catch: the first one always.
          tiles.push({ x: u.x + dx, y: u.y + dy });
        }
        const all = w.__swMarks.census(performance.now() / 1000);
        const census = all.tiles;
        const debug = `${kind} at ${u.x},${u.y} ${JSON.stringify(it)} tiles ${JSON.stringify(all.tiles)} faint ${JSON.stringify(all.faint)} units ${JSON.stringify(b.units.map((v) => [v.def, v.x, v.y]))}`;
        return {
          intent: it.kind,
          debug,
          // A threat under a hero is drawn stepped back (faint) beneath its ready mark, as every kind's is.
          tiles: tiles.map((t) => ({
            ...t,
            fams: [...(census[`${t.x},${t.y}`] ?? []), ...(all.faint[`${t.x},${t.y}`] ?? [])],
          })),
        };
      }, c.kind);
    // Wait for the marks to be drawn (they fade in once the card has gone), not a fixed time.
    const threatened = (v: Read) =>
      !!v && v.tiles.length > 0 && v.tiles.every((t) => t.fams.some((f) => f.startsWith('threat')));
    let r: Read = null;
    await expect
      .poll(
        async () => {
          r = await read();
          return threatened(r);
        },
        { timeout: 10_000 },
      )
      .toBe(true)
      .catch(() => undefined); // the asserts below say what is missing
    expect(r, `a living ${c.kind} with an intent`).not.toBeNull();
    expect(r!.intent).toBe(c.kind === 'raker' ? 'sweep' : 'line');
    expect(r!.tiles.length).toBeGreaterThan(0);
    for (const t of r!.tiles)
      expect(
        t.fams.some((f) => f.startsWith('threat')),
        `${t.x},${t.y}: ${t.fams.join(' ')} / ${r!.debug}`,
      ).toBe(true);
    await shot(page, `enemies21/${c.kind}-threat-390x844`);
  });
}

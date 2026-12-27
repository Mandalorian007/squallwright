/**
 * Real runs in the shipped flow (runwire lane): the title starts a run on the region map (the run
 * scene), its battles open the battle scene and come back to the run scene, and Continue opens a
 * save exactly where it is. Dev server (`?bot=1`, `?seed=`, `window.__sw`).
 *
 * Screenshots (git-ignored) go to docs/design/screens/local/runwire/.
 */
import type { Page } from '@playwright/test';
import type { Action, GameState } from '../../src/rules/types';
import { expect, test } from './fixtures';
import { boot, copy, copyPattern, DEV_URL, frames, pastCalm, screen, shot } from './helpers';
import { anyOf, LOSS_CAUSE } from './keys-b';

interface Win {
  __sw: {
    battle: {
      state(): GameState;
      skip(): void;
      busy(): boolean;
      legal(): Action[];
      dispatch(action: Action): unknown;
    } | null;
    run: { state(): GameState } | null;
    keep(state: GameState): void;
    toTitle(): Promise<void>;
  };
}

const VIEWPORTS = [
  { name: '844x390', width: 844, height: 390, phone: true },
  { name: '667x375', width: 667, height: 375, phone: true },
  { name: '390x844', width: 390, height: 844, phone: true },
  { name: '1280x720', width: 1280, height: 720, phone: false },
] as const;

const tid = (page: Page, id: string) => page.locator(`[data-testid="${id}"]`);

const runState = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.run?.state() ?? null);

const battleState = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).__sw.battle?.state() ?? null);

/** Wait for the battle scene, let the bot play it out (skipping playback), then Continue. */
async function botBattle(page: Page): Promise<GameState> {
  await expect(screen(page, 'battle')).toBeAttached();
  await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle;
      if (b?.busy()) b.skip();
      const ph = b?.state().battle?.phase;
      return ph === 'won' || ph === 'lost';
    },
    undefined,
    { timeout: 200_000, polling: 100 },
  );
  const end = (await battleState(page))!;
  // A won battle that goes on to the reward has one win screen: the run's (osric9). A loss, or
  // the run's last battle, still shows the result panel with its Continue.
  if (end.run?.stage === 'reward') {
    await expect(page.locator('.sw-result')).toHaveCount(0);
    await expect(screen(page, 'run')).toBeAttached({ timeout: 20_000 });
    return end;
  }
  const go = page.locator('.sw-panel').getByRole('button', { name: CONTINUE_OR_SEE_RUN });
  await expect(go).toBeVisible({ timeout: 20_000 });
  await go.click();
  await expect(screen(page, 'run')).toBeAttached();
  return end;
}

/** The loss/win panel's way on to the run: Continue, or See the run. */
const CONTINUE_OR_SEE_RUN = anyOf(
  copyPattern('words.go.continue', {}, { anchor: true }),
  copyPattern('words.go.seeRun', {}, { anchor: true }),
);

test.describe('a real run (844×390)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('the bot plays a run from the title: region map, battles, reward, core, next region', async ({
    page,
  }) => {
    test.setTimeout(480_000);
    await boot(page, `${DEV_URL}?bot=1&seed=22`);
    await page.evaluate(() => localStorage.clear());
    // Bot runs never offer the player's save.
    await expect(page.getByTestId('continue')).toHaveCount(0);
    await page.getByRole('button', { name: copy('title.start') }).click();

    // The region map: a fresh run at chooseRegion, the Reedwater chosen already.
    await expect(screen(page, 'run')).toBeAttached();
    await expect(tid(page, 'run-strip')).toContainText(
      copy('flow.regionsHeld', { done: 0, total: 4 }),
    );
    expect((await runState(page))?.run?.stage).toBe('chooseRegion');
    await shot(page, 'runwire/run-844x390-regions');
    await tid(page, 'run-region-reedwater').click();
    await tid(page, 'run-set-out').click();

    // Battle 1: seed 22 draws Millrace first, and the bot wins the Reedwater through its boss.
    await expect(screen(page, 'battle')).toBeAttached();
    await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
    expect((await battleState(page))?.battle?.mapId).toBe('millrace');

    // D-032: a region is one battle and its boss; flow15: the Reedwater teaches over three.
    for (let i = 0; i < 4; i++) {
      const end = await botBattle(page);
      expect(end.battle?.phase).toBe('won');
      expect(end.run?.battleIndex).toBe(i);
      const s = (await runState(page))!;
      expect(s.run?.stage).toBe('reward');
      await expect(tid(page, 'run-reward')).toBeVisible();
      await expect(tid(page, 'run-strip')).toContainText(
        copy('runView.battleLabel', { n: i + 1, of: 4 }),
      );
      if (i < 3) {
        if (i === 0) await shot(page, 'runwire/run-844x390-reward');
        await tid(page, 'run-continue').click();
        await expect(screen(page, 'battle')).toBeAttached();
      }
    }

    // The boss is down: the core next (critic3 #10: no lore page mid-run).
    await expect(tid(page, 'run-reward')).toContainText(copy('runView.why.boss'));
    await shot(page, 'runwire/run-844x390-boss');
    await expect(tid(page, 'run-read-page')).toHaveCount(0);
    await tid(page, 'run-continue').click();
    await expect(tid(page, 'run-upgrade')).toBeVisible();
    expect((await runState(page))?.run?.stage).toBe('upgrade');
    await shot(page, 'runwire/run-844x390-core');
    const card = page.locator('[data-kind="upgrade"][data-testid^="run-pick-"]').first();
    const taken = ((await card.getAttribute('data-testid')) ?? '').slice('run-pick-'.length);
    await card.click();
    await tid(page, 'run-take').click();

    // Back on the map with the Reedwater held; the second region opens its first battle.
    await expect(tid(page, 'run-strip')).toContainText(
      copy('flow.regionsHeld', { done: 1, total: 4 }),
    );
    expect((await runState(page))?.run?.upgrades).toContain(taken);
    await tid(page, 'run-region-gale-cliffs').click();
    await tid(page, 'run-set-out').click();
    await expect(screen(page, 'battle')).toBeAttached();
    await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
    const second = (await battleState(page))!;
    expect(second.run?.region).toBe('gale-cliffs');
    expect(second.run?.battleIndex).toBe(0);
    // The bot may already have set out its wrights; the battle is under way, not over.
    expect(['deploy', 'player', 'enemy']).toContain(second.battle?.phase);
    await frames(page);
    await shot(page, 'runwire/battle-844x390-second-region');
  });
});

/** A run's first battle, staged as won and settled: the reward screen's state. */
async function stageReward(page: Page): Promise<GameState> {
  // A first-timer's Start opens the first battle itself (clarity, critic C4).
  await page.getByRole('button', { name: copy('title.start') }).click();
  await expect(screen(page, 'battle')).toBeAttached();
  await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
  const s = structuredClone((await battleState(page))!);
  s.battle!.phase = 'won';
  s.run!.stage = 'reward';
  s.run!.totals.battlesWon = 1;
  return s;
}

for (const vp of VIEWPORTS) {
  test.describe(`Continue at ${vp.name}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      ...(vp.phone ? { deviceScaleFactor: 3, isMobile: true, hasTouch: true } : {}),
    });

    test('a between-battle save opens the run scene; a run at its end, its end screen', async ({
      page,
    }) => {
      await boot(page, DEV_URL);
      await page.evaluate(() => localStorage.clear());
      await boot(page, DEV_URL);
      await shot(page, `runwire/title-${vp.name}`);
      const reward = await stageReward(page);
      await page.evaluate((s) => (window as unknown as Win).__sw.keep(s), reward);

      // Reload: the title offers the run, and Continue opens the reward, not a battle.
      await boot(page, DEV_URL);
      const cont = page.getByTestId('continue');
      // polish22: it names the battle just won, never "battle 1 of 4" as if still to play.
      await expect(cont).toContainText(copyPattern('flow.label.reward', { n: 1 }));
      await shot(page, `runwire/title-${vp.name}-reward-continue`);
      await cont.click();
      await expect(screen(page, 'run')).toBeAttached();
      await expect(tid(page, 'run-reward')).toBeVisible();
      expect(JSON.stringify(await runState(page))).toBe(JSON.stringify(reward));
      const overflows = await page.evaluate(() =>
        (window as unknown as { __swOverflows(): unknown[] }).__swOverflows(),
      );
      expect(overflows).toEqual([]);
      await shot(page, `runwire/continue-${vp.name}-reward`);

      // The run scene's Continue opens the next battle, and the save follows it.
      await tid(page, 'run-continue').click();
      await expect(screen(page, 'battle')).toBeAttached();
      await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
      expect((await battleState(page))?.run?.battleIndex).toBe(1);
      await boot(page, DEV_URL);
      await expect(page.getByTestId('continue')).toContainText(
        copy('runView.battleLabel', { n: 2, of: 4 }),
      );

      // A run that ended (saved on its last screen): Continue shows the end, then the slot is
      // empty.
      const lost = structuredClone(reward);
      lost.battle!.phase = 'lost';
      lost.run!.stage = 'lost';
      await page.evaluate((s) => (window as unknown as Win).__sw.keep(s), lost);
      await boot(page, DEV_URL);
      await page.getByTestId('continue').click();
      await expect(tid(page, 'run-lost')).toBeVisible();
      await shot(page, `runwire/continue-${vp.name}-lost`);
      await tid(page, 'run-quit').click();
      await expect(screen(page, 'title')).toBeAttached();
      await expect(page.getByTestId('continue')).toHaveCount(0);
    });
  });
}

for (const vp of VIEWPORTS) {
  test.describe(`the run's end at ${vp.name}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      ...(vp.phone ? { deviceScaleFactor: 3, isMobile: true, hasTouch: true } : {}),
    });

    test('a lost run has its flavour line; a won run reads the last page', async ({ page }) => {
      await boot(page, `${DEV_URL}?scene=run&seed=1`);
      const jump = (j: string) =>
        page.evaluate(
          (to) => (window as unknown as { __swRun: { jump(j: string): void } }).__swRun.jump(to),
          j,
        );
      const overflows = () =>
        page.evaluate(() => (window as unknown as { __swOverflows(): unknown[] }).__swOverflows());
      await jump('lost');
      await expect(tid(page, 'run-lost').locator('.sw-run__flavor')).not.toBeEmpty();
      expect(await overflows()).toEqual([]);
      await shot(page, `runwire/end-${vp.name}-lost`);
      await jump('won');
      await expect(tid(page, 'run-won')).toBeVisible();
      await shot(page, `runwire/end-${vp.name}-won`);
      await tid(page, 'run-read-last').click();
      await expect(tid(page, 'run-last-page')).toContainText('page 4 of 4'); // literal: built in run/flow.ts, not in text.json;
      expect(await overflows()).toEqual([]);
      await shot(page, `runwire/end-${vp.name}-last-page`);
      await tid(page, 'run-page-back').click();
      await expect(tid(page, 'run-won')).toBeVisible();
    });
  });
}

/**
 * A run's first battle, under way, staged so that ending the turn loses the run: one glass left,
 * calm weather, and a lone beetle about to hit a house.
 */
async function stageLastStand(page: Page): Promise<GameState> {
  // A first-timer's Start opens the first battle itself (clarity, critic C4).
  await page.getByRole('button', { name: copy('title.start') }).click();
  await expect(screen(page, 'battle')).toBeAttached();
  await page.waitForFunction(() => (window as unknown as Win).__sw.battle != null);
  // D-032: a battle starts deployed; an older deploy phase would still be set out here.
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle!;
      if (b.busy()) return false;
      if (b.state().battle?.phase !== 'deploy') return true;
      const legal = b.legal();
      const a =
        legal.find((x) => x.type === 'confirmDeploy') ?? legal.find((x) => x.type === 'deploy');
      if (a) b.dispatch(a);
      return false;
    },
    undefined,
    { timeout: 30_000, polling: 100 },
  );
  // calm16: turn 1 has no Drowned on the board (R-10.1b); stage the last stand on turn 2.
  await pastCalm(page);
  const s = structuredClone((await battleState(page))!);
  const b = s.battle!;
  expect(b.phase).toBe('player');
  // Not the run's first battle (the tutorial's practice one, onboard1): a later one, whose loss
  // offers Try again beside Give up the run (D-032).
  s.run!.battleIndex = 1;
  const kind = (x: number, y: number) =>
    x < 0 || y < 0 || x >= b.width || y >= b.height ? null : b.tiles[y * b.width + x]!.kind;
  const wrights = b.units.filter((u) => u.side === 'wright');
  const free = (x: number, y: number) =>
    kind(x, y) === 'ground' && !wrights.some((u) => u.x === x && u.y === y);
  let spot: { x: number; y: number; dx: number; dy: number } | null = null;
  for (let y = 0; y < b.height && !spot; y++)
    for (let x = 0; x < b.width && !spot; x++) {
      if (kind(x, y) !== 'house') continue;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const)
        if (!spot && free(x - dx, y - dy)) spot = { x: x - dx, y: y - dy, dx, dy };
    }
  const model = b.units.find((u) => u.side === 'drowned');
  expect(spot && model).toBeTruthy();
  b.units = [
    ...wrights,
    {
      ...model!,
      def: 'beetle',
      size: 1,
      x: spot!.x,
      y: spot!.y,
      frozen: false,
      mired: false,
      intent: { kind: 'melee', dx: spot!.dx, dy: spot!.dy, damage: 1 },
    },
  ];
  b.glass = 1;
  s.run!.glass = 1;
  b.spawns = [];
  b.almanac.current = {
    kind: 'calm',
    wide: false,
    axis: null,
    bands: [],
    dir: null,
    marks: [],
    hide: 0,
  };
  return s;
}

/** Open the kept save from the title and end the turn; the battle is lost in the battle scene. */
async function loseFromSave(page: Page): Promise<void> {
  await boot(page, DEV_URL);
  await page.getByTestId('continue').click();
  await expect(screen(page, 'battle')).toBeAttached();
  await page.waitForFunction(() => {
    const b = (window as unknown as Win).__sw.battle;
    return b != null && !b.busy();
  });
  await page.evaluate(() => {
    (window as unknown as Win).__sw.battle!.dispatch({ type: 'endTurn' });
  });
  await page.waitForFunction(
    () => {
      const b = (window as unknown as Win).__sw.battle!;
      if (b.busy()) b.skip();
      return !b.busy() && b.state().battle?.phase === 'lost';
    },
    undefined,
    { timeout: 30_000, polling: 100 },
  );
  expect((await battleState(page))?.run?.stage).toBe('lost');
}

test.describe('a run that ends in battle (844×390)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('a lost battle keeps the run for Try again; Give up empties the slot before the end screen', async ({
    page,
  }) => {
    await boot(page, DEV_URL);
    await page.evaluate(() => localStorage.clear());
    await boot(page, DEV_URL);
    const stand = await stageLastStand(page);
    await page.evaluate((s) => (window as unknown as Win).__sw.keep(s), stand);

    // Lost: Try again, and the run goes on. This first map is the tutorial's, so its loss is
    // practice (no Give up, onboard1); then as a player who has finished the tutorial.
    await loseFromSave(page);
    await expect(page.getByTestId('result-retry')).toHaveText(copy('words.retry'));
    await expect(page.getByTestId('result-end-run')).toHaveCount(0);
    // Reload first: the battle page may still write the tutorial's progress after the loss (the
    // save store's write is deferred, onboard13's second cue lands then), which would undo the
    // edit below.
    await boot(page, DEV_URL);
    const tut = await page.evaluate(() => {
      const key = 'thunderclap:squallwright:tutorial';
      const raw = localStorage.getItem(key) ?? '';
      localStorage.setItem(key, raw.replace('"finished":false', '"finished":true'));
      return raw;
    });
    expect(tut).toContain('"finished":false');
    // The page is closed on the loss panel: Continue comes back to the battle's start.
    await boot(page, DEV_URL);
    await expect(page.getByTestId('continue')).toHaveCount(1);

    // Lost again: D-032 offers Try again (no limit) or Give up the run; given up, the run's end
    // says the cause, and the slot is empty after it.
    await loseFromSave(page);
    await expect(page.getByTestId('result-retry')).toHaveText(copy('words.retry'));
    const end = page.getByTestId('result-end-run');
    await expect(end).toHaveText(copy('words.giveUp'), { timeout: 20_000 });
    // D-030b: the battle's loss panel names its cause in one line, and the run's end says the same.
    // words5: "N house hits on turn N took your last hearts" replaced "got N houses". The
    // cause is the whole lossCause sentence (words.loss.*), matched through the copy table.
    const cause = LOSS_CAUSE;
    const said = (await page.locator('.sw-panel').innerText()).match(cause)?.[0];
    expect(said).toBeTruthy();
    await end.click();
    await expect(tid(page, 'run-lost')).toBeVisible();
    await expect(tid(page, 'run-lost')).toContainText(said ?? 'no cause');
    await boot(page, DEV_URL);
    await expect(page.getByTestId('continue')).toHaveCount(0);
  });
});

import { existsSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { dragMove, gameMoves, openPgn, startGame, test, waitForOfflineReady } from './helpers';

/** The downloaded ("Full") engine: its download, where it runs, and what the screens say about it. */

test.skip(
  !existsSync('apps/web/dist/engine-pack/engine-packs.json'),
  'needs the full engine files: run `pnpm build` without CHEZZ_ENGINE_PACKS=0',
);

const PGN = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0';
const DOWNLOAD = /^Download \(\d+ MB\)$/;
const FIRST_LINE = { timeout: 120_000 };

const dialog = (page: Page) => page.locator('dialog[open]');
const card = (page: Page) => dialog(page).locator('.strong-card');
const source = (page: Page) => page.locator('.engine-source').first();
const level = (page: Page, name: string) =>
  page.locator('.engine-options').getByRole('radio', { name, exact: true });
const cachedFiles = (page: Page) =>
  page.evaluate(async () => (await (await caches.open('chezz-engine-packs')).keys()).length);

async function firstVisit(page: Page): Promise<void> {
  await page.goto('/');
  await dialog(page).locator('.close-x').click();
}

async function openEngineSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).first().click();
  await dialog(page).getByRole('tab', { name: 'Engine' }).click();
  await expect(card(page)).toBeVisible();
  await card(page).scrollIntoViewIfNeeded();
}

async function closeSettings(page: Page): Promise<void> {
  await dialog(page).getByRole('button', { name: 'Close' }).last().click();
  await expect(dialog(page)).toHaveCount(0);
}

async function installFullEngine(page: Page): Promise<void> {
  await openEngineSettings(page);
  await card(page).getByRole('button', { name: DOWNLOAD }).click();
  await expect(card(page).locator('.strong-status.ok')).toBeVisible({ timeout: 180_000 });
  await closeSettings(page);
}

async function showAnalysis(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Analysis', exact: true }).last().click();
  await expect(page.locator('.analysis .board .piece').first()).toBeVisible();
}

async function closeAnalysis(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Close analysis' }).click();
  await expect(page.locator('.app.analysis')).toHaveCount(0);
}

async function chooseLevel(page: Page, name: string): Promise<void> {
  if (!(await page.locator('.engine-options').isVisible())) {
    await page.getByRole('button', { name: 'Engine options' }).click();
  }
  await level(page, name).click();
}

async function startMaximumGame(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'New game' }).first().click();
  await dialog(page).locator('.chip', { hasText: 'Maximum' }).click();
  await startGame(page);
}

/** Records the address of every worker the page starts: the downloaded engine runs from a `blob:` one. */
async function recordWorkers(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript(() => {
    const started: string[] = [];
    (window as unknown as { workers: string[] }).workers = started;
    const Real = window.Worker;
    window.Worker = class extends Real {
      constructor(url: string | URL, options?: WorkerOptions) {
        started.push(String(url));
        super(url, options);
      }
    };
  });
  return () =>
    page.evaluate(
      () =>
        (window as unknown as { workers: string[] }).workers.filter((u) => u.startsWith('blob:'))
          .length,
    );
}

test.describe('without the service worker', () => {
  test.use({ serviceWorkers: 'block' });

  test('download: cancel and resume, kept when the site cannot be reached, removed', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const requested: string[] = [];
    page.on('request', (request) => {
      const part = /\.wasm\.(\d{3})$/.exec(request.url())?.[1];
      if (part) requested.push(part);
    });
    // The third part is left unanswered, so that Cancel always lands in the middle of the download.
    const held = /\.wasm\.003$/;
    await page.route(held, () => undefined);
    await firstVisit(page);
    await openEngineSettings(page);
    await card(page).getByRole('button', { name: DOWNLOAD }).click();
    await expect.poll(() => requested, { timeout: 60_000 }).toContain('003');
    await expect(card(page).locator('progress')).toBeVisible();
    await card(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(card(page).getByRole('button', { name: DOWNLOAD })).toBeVisible();
    // The manifest and the two finished parts.
    expect(await cachedFiles(page)).toBe(3);

    await page.unroute(held);
    requested.length = 0;
    await card(page).getByRole('button', { name: DOWNLOAD }).click();
    await expect(card(page).locator('.strong-status.ok')).toBeVisible({ timeout: 180_000 });
    expect(requested, 'finished parts are not downloaded again').not.toContain('001');
    expect(requested).not.toContain('002');
    expect(await cachedFiles(page)).toBe(2 + requested.length + 1);

    await page.route('**/engine-pack/engine-packs.json', (route) => route.abort());
    await page.reload();
    await dialog(page).locator('.close-x').click();
    await openEngineSettings(page);
    await expect(card(page)).toContainText('Installed (');
    await card(page).getByRole('button', { name: 'Remove' }).click();
    await expect.poll(() => cachedFiles(page)).toBeLessThanOrEqual(1);
  });

  test('a Maximum game, the analysis and the review run on the downloaded network', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const fullWorkers = await recordWorkers(page);
    await firstVisit(page);
    await installFullEngine(page);

    await startMaximumGame(page);
    await expect(page.locator('.plate-badge.strong')).toHaveText(/full engine/i, {
      timeout: 60_000,
    });
    await dragMove(page, 'e2', 'e4');
    await expect(gameMoves(page)).toHaveCount(2, { timeout: 90_000 });
    await expect(page.locator('html')).toHaveAttribute('data-engine', /^full/);
    expect(await fullWorkers()).toBeGreaterThan(0);

    await openEngineSettings(page);
    await dialog(page).getByRole('radio', { name: 'Full', exact: true }).click();
    await closeSettings(page);
    await showAnalysis(page);
    await expect(source(page)).toContainText('Full neural network', { timeout: 120_000 });
    await expect(page.locator('.engine-line').first()).toBeVisible(FIRST_LINE);

    await openPgn(page, PGN);
    const before = await fullWorkers();
    await page.getByRole('button', { name: 'Review game' }).click();
    await expect(page.locator('[data-testid=verdict]')).toBeVisible({ timeout: 180_000 });
    expect(await fullWorkers(), 'review engines from the download').toBeGreaterThan(before);
  });

  test('the analysis names the engine that is running and switches when the download arrives', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await firstVisit(page);
    await openEngineSettings(page);
    // Nothing in the download card touches.
    const gaps = await card(page).evaluate((element) => {
      const body = element.querySelector('.strong-body');
      const lead = element.querySelector('.strong-lead');
      if (!body || !lead) return [];
      const boxes = [lead, ...body.children].map((child) => child.getBoundingClientRect());
      return boxes.slice(1).map((box, i) => box.top - (boxes[i]?.bottom ?? 0));
    });
    expect(gaps.length).toBeGreaterThan(1);
    for (const gap of gaps) expect(Math.round(gap)).toBeGreaterThanOrEqual(8);
    await closeSettings(page);

    await showAnalysis(page);
    await expect(source(page)).toContainText(/^Standard.*Compact neural network.*thread/s, {
      timeout: 60_000,
    });
    await expect(page.locator('.full-notice')).toHaveCount(0);

    // The three levels are one control: equal buttons side by side.
    await page.getByRole('button', { name: 'Engine options' }).click();
    const radios = page
      .locator('.engine-options')
      .getByRole('radiogroup')
      .first()
      .getByRole('radio');
    await expect(radios).toHaveText(['Light', 'Standard', 'Full']);
    await expect
      .poll(async () => {
        const boxes = await Promise.all((await radios.all()).map((radio) => radio.boundingBox()));
        const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
        return Math.max(
          spread(boxes.map((box) => box?.width ?? 0)),
          spread(boxes.map((box) => box?.height ?? 0)),
        );
      })
      .toBeLessThanOrEqual(1);

    // Full without the download: the row keeps saying what runs, and a button offers the download.
    await chooseLevel(page, 'Full');
    const offer = page.locator('.full-notice .btn.primary');
    await expect(offer).toBeVisible({ timeout: 30_000 });
    await expect(source(page)).toContainText(/^Standard/);
    await offer.click();
    await expect(source(page)).toContainText(/Full neural network.*\d thread/s, {
      timeout: 240_000,
    });
    await expect(page.locator('.full-notice')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.locator('.engine-line').first()).toBeVisible(FIRST_LINE);

    await chooseLevel(page, 'Light');
    await expect(source(page)).toContainText(/^Light.*Compact neural network.*1 thread/s, {
      timeout: 60_000,
    });
    await chooseLevel(page, 'Full');
    await expect(source(page)).toContainText('Full neural network', { timeout: 60_000 });
  });

  test('every level starts again after the analysis is closed, and records its start-up steps', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await firstVisit(page);
    await installFullEngine(page);
    for (const name of ['Standard', 'Full', 'Light']) {
      await showAnalysis(page);
      await chooseLevel(page, name);
      await expect(source(page)).toContainText(new RegExp(`^${name}.*thread`, 's'), FIRST_LINE);
      await expect(page.locator('.engine-line').first()).toBeVisible(FIRST_LINE);
      await closeAnalysis(page);

      const since = await page.evaluate(() => performance.now());
      const started = Date.now();
      await showAnalysis(page);
      await expect(page.locator('.engine-line').first()).toBeVisible(FIRST_LINE);
      const total = Date.now() - started;
      const steps = await page.evaluate(
        (from) =>
          performance
            .getEntriesByType('measure')
            .filter((m) => m.name.startsWith('chezz.engine.') && m.startTime >= from)
            .map((m) => `${m.name.slice(13)} ${Math.round(m.duration)}`),
        since,
      );
      test.info().annotations.push({
        type: `${name}: first line after ${total} ms`,
        description: steps.join(', ') || 'engine already running',
      });
      await closeAnalysis(page);
    }
    const measured = await page.evaluate(
      () =>
        performance.getEntriesByType('measure').filter((m) => m.name.startsWith('chezz.engine.'))
          .length,
    );
    expect(measured).toBeGreaterThan(0);
  });
});

/** A normal visit: the service worker serves the page, and the computer has several cores. */
test.describe('with the service worker and four engine threads', () => {
  test('Full runs, the badge stays put, and a failed start is explained', async ({
    page,
    context,
  }) => {
    test.setTimeout(300_000);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: 5 });
    await page.goto('/');
    await waitForOfflineReady(page);
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);

    // A game has one strength control; the levels belong to analysis and review.
    await expect(dialog(page)).toBeVisible();
    for (const name of ['Light', 'Standard', 'Full']) {
      await expect(dialog(page).getByRole('radio', { name, exact: true })).toHaveCount(0);
    }
    await dialog(page).locator('.close-x').click();
    await installFullEngine(page);

    await openAnalysisOn(page, 'Full');
    await expect(source(page)).toContainText('Full neural network · 4 threads', FIRST_LINE);
    await expect(source(page)).toContainText('Full ·');
    await expect(page.locator('.engine-line').first()).toBeVisible(FIRST_LINE);
    await expect(page.locator('.engine-message.danger')).toHaveCount(0);
    await closeAnalysis(page);

    // The badge is watched on every frame from the start of the game, while the engine loads.
    await page.evaluate(() => {
      const seen = new Set<string>();
      (window as unknown as { badges: Set<string> }).badges = seen;
      const tick = () => {
        const text = [...document.querySelectorAll('.plate .plate-badge')]
          .map((badge) => badge.textContent)
          .join(' | ');
        if (text) seen.add(text);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await startMaximumGame(page);
    await dragMove(page, 'e2', 'e4');
    await expect(gameMoves(page)).toHaveCount(2, { timeout: 120_000 });
    const badges = await page.evaluate(() => [
      ...(window as unknown as { badges: Set<string> }).badges,
    ]);
    expect(badges.length).toBeGreaterThan(0);
    for (const badge of badges) expect(badge).toMatch(/full engine/i);
    await page.getByRole('button', { name: 'Resign' }).first().click();
    await dialog(page).locator('.btn.primary').click();

    // Nothing is silent: the downloaded engine is made to fail, and the screen has to say so.
    await page.addInitScript(() => {
      const Real = window.Worker;
      window.Worker = class extends Real {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(String(url).startsWith('blob:') ? '/missing-engine.js' : url, options);
        }
      };
    });
    await page.reload();
    // The finished game is restored or the New game dialog opens; close whatever is on top.
    await expect(page.locator('.arena')).toBeVisible();
    await page.waitForTimeout(1000);
    if (await dialog(page).count()) await dialog(page).locator('.close-x').click();
    await showAnalysis(page);
    const failure = page.locator('.engine-message.danger');
    await expect(failure).toContainText('could not start', FIRST_LINE);
    await expect(failure).toContainText('Standard');
    await expect(failure.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(source(page)).toContainText(/Standard.*Compact neural network/s);
  });
});

async function openAnalysisOn(page: Page, name: string): Promise<void> {
  await showAnalysis(page);
  await chooseLevel(page, name);
}

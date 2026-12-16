import { expect, type Page } from '@playwright/test';
import { clickMove, gameMoves, test } from './helpers';

test.use({ serviceWorkers: 'block' });

const GROUPS = [
  'Moves',
  'Captures',
  'Castling',
  'Check and checkmate',
  'Promotion',
  'Game start and end',
  'Illegal moves',
];

interface Probe {
  plays: number;
  buzzes: unknown[];
}

/** Counts sounds where Web Audio starts them, and stands in for (or removes) the vibration motor. */
async function probe(page: Page, canVibrate: boolean): Promise<void> {
  await page.addInitScript((vibrates) => {
    const record = { plays: 0, buzzes: [] as unknown[] };
    (window as unknown as { probe: typeof record }).probe = record;
    // eslint-disable-next-line @typescript-eslint/unbound-method -- applied to its own node below
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args) {
      record.plays += 1;
      start.apply(this, args);
    };
    Object.defineProperty(Navigator.prototype, 'vibrate', {
      configurable: true,
      value: vibrates
        ? (pattern: unknown) => {
            record.buzzes.push(pattern);
            return true;
          }
        : undefined,
    });
  }, canVibrate);
}

const heard = (page: Page) => page.evaluate(() => (window as unknown as { probe: Probe }).probe);
const stored = (page: Page) =>
  page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('chezz.settings') ?? '{}') as {
      settings?: { haptics?: boolean; sound?: boolean; soundEvents?: Record<string, boolean> };
    };
    return data.settings;
  });
const toggle = (page: Page, name: string) =>
  page.locator('dialog[open]').getByRole('switch', { name, exact: true });

async function openSoundTab(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).first().click();
  await page.getByRole('tab', { name: 'Sound' }).click();
  await expect(toggle(page, 'Sound effects')).toBeVisible();
}

async function closeDialog(page: Page): Promise<void> {
  await page.locator('dialog[open]').getByRole('button', { name: 'Close' }).last().click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
}

async function firstVisit(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('dialog[open] .close-x').click();
}

test('a browser that cannot vibrate says so', async ({ page }) => {
  await probe(page, false);
  await firstVisit(page);
  await openSoundTab(page);
  await expect(page.locator('dialog[open] [role="tabpanel"] .card-title')).toHaveText(
    ['Sound', 'Play sounds for', 'Vibration'],
    { ignoreCase: true },
  );
  await expect(toggle(page, 'Vibrate on moves')).toBeDisabled();
  await expect(toggle(page, 'Vibrate on moves')).not.toBeChecked();
  await expect(page.locator('dialog[open] .settings-note').last()).toContainText('not available');
});

for (const [screen, width, height, touch] of [
  ['desktop', 1280, 800, false],
  ['phone', 390, 844, true],
] as const) {
  test.describe(screen, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch });

    test(`sound and vibration switches (${screen})`, async ({ page }) => {
      await probe(page, true);
      await firstVisit(page);
      await openSoundTab(page);
      for (const group of GROUPS) await expect(toggle(page, group)).toBeChecked();
      const vibrate = toggle(page, 'Vibrate on moves');
      await expect(vibrate).toBeEnabled();
      await expect(vibrate).not.toBeChecked();

      const sound = toggle(page, 'Sound effects');
      await sound.uncheck({ force: true });
      for (const group of GROUPS) await expect(toggle(page, group)).toBeDisabled();
      await sound.check({ force: true });
      for (const group of GROUPS) await expect(toggle(page, group)).toBeEnabled();

      await vibrate.check({ force: true });
      await expect.poll(async () => (await heard(page)).buzzes.length).toBe(1);
      await expect.poll(async () => (await stored(page))?.haptics).toBe(true);
      await closeDialog(page);

      await page.getByRole('button', { name: 'New game' }).first().click();
      await page.getByRole('radio', { name: 'Two players' }).click();
      await page.getByText('Face to face').click();
      await page.getByRole('button', { name: 'Start game' }).click();
      await expect.poll(async () => (await heard(page)).buzzes).toContain(12);
      const before = await heard(page);
      await clickMove(page, 'e2', 'e4');
      await expect(gameMoves(page)).toHaveCount(1);
      await expect.poll(async () => (await heard(page)).plays).toBeGreaterThan(before.plays);
      expect((await heard(page)).buzzes).toContain(8);

      // Moves off: the sound goes, the vibration stays.
      await openSoundTab(page);
      await toggle(page, 'Moves').uncheck({ force: true });
      await expect
        .poll(async () => (await stored(page))?.soundEvents)
        .toMatchObject({ moves: false, captures: true });
      await closeDialog(page);
      const quiet = await heard(page);
      await clickMove(page, 'e7', 'e5');
      await expect(gameMoves(page)).toHaveCount(2);
      await expect
        .poll(async () => (await heard(page)).buzzes.length)
        .toBeGreaterThan(quiet.buzzes.length);
      expect((await heard(page)).plays).toBe(quiet.plays);

      // Vibration does not depend on sound.
      await openSoundTab(page);
      await sound.uncheck({ force: true });
      await expect(vibrate).toBeEnabled();
      await closeDialog(page);
      const silent = await heard(page);
      await clickMove(page, 'g1', 'f3');
      await expect
        .poll(async () => (await heard(page)).buzzes.length)
        .toBeGreaterThan(silent.buzzes.length);

      await page.reload();
      await expect
        .poll(() => stored(page))
        .toMatchObject({ haptics: true, sound: false, soundEvents: { moves: false } });
    });
  });
}

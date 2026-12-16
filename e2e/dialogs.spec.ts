import { expect, type Page } from '@playwright/test';
import { startGame, test } from './helpers';

test.use({ serviceWorkers: 'block' });

test('the New game dialog opens at its final height', async ({ page }) => {
  // Sampled from before the app starts, so the first frame of the dialog is seen.
  await page.addInitScript(() => {
    const heights: number[] = [];
    (window as unknown as { heights: number[] }).heights = heights;
    let first = 0;
    const tick = (now: number) => {
      const content = document.querySelector<HTMLElement>('dialog.dialog[open] .morph');
      if (content) {
        first ||= now;
        heights.push(content.offsetHeight);
      }
      if (!first || now - first < 800) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.goto('/');
  await expect(page.locator('dialog.dialog')).toBeVisible();
  await page.waitForTimeout(1000);
  const heights = await page.evaluate(() => (window as unknown as { heights: number[] }).heights);
  expect(heights.length).toBeGreaterThan(0);
  expect(Math.max(...heights) - Math.min(...heights), heights.join(' ')).toBeLessThanOrEqual(2);
});

test('New game waits for the board to finish gliding', async ({ page }) => {
  await page.goto('/');
  await startGame(page);
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const seen = { dialog: false, together: false };
    (window as unknown as { seen: typeof seen }).seen = seen;
    const tick = () => {
      const gliding = document.getAnimations().some((animation) => {
        const effect = animation.effect as KeyframeEffect | null;
        return effect?.pseudoElement?.includes('view-transition') ?? false;
      });
      if (document.querySelector('dialog.dialog')) {
        seen.dialog = true;
        if (gliding) seen.together = true;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.locator('.panel .btn.primary').first().click();
  await expect(page.locator('dialog.dialog')).toBeVisible();
  const seen = () =>
    page.evaluate(() => (window as unknown as { seen: Record<string, boolean> }).seen);
  await expect.poll(seen).toEqual({ dialog: true, together: false });
});

for (const [screen, width, height, touch] of [
  ['desktop', 1280, 800, false],
  ['phone', 390, 844, true],
] as const) {
  test.describe(screen, () => {
    test.use({ viewport: { width, height }, hasTouch: touch });

    test(`the game buttons have room for their labels (${screen})`, async ({ page }) => {
      await page.goto('/');
      for (const mode of ['Two players', 'Against the engine']) {
        await page.getByRole('radio', { name: mode }).click();
        await startGame(page);
        const measure = () =>
          page.locator('.btn-row.actions > .btn').evaluateAll((buttons) => {
            const shown = buttons.filter((button) => button.getBoundingClientRect().width > 4);
            const tight = shown
              .filter((button) => {
                const outer = button.getBoundingClientRect();
                const label = button.querySelector('span');
                if (!label) return false;
                const range = document.createRange();
                range.selectNodeContents(label);
                const text = range.getBoundingClientRect();
                return Math.min(text.left - outer.left, outer.right - text.right) < 4.5;
              })
              .map((button) => button.textContent);
            const heights = new Set(shown.map((b) => Math.round(b.getBoundingClientRect().height)));
            return { shown: shown.length > 0, tight, heights: heights.size };
          });
        await expect.poll(measure).toEqual({ shown: true, tight: [], heights: 1 });
        await page.getByRole('button', { name: 'New game' }).first().click();
        await expect(page.locator('dialog.dialog')).toBeVisible();
      }
    });
  });
}

/** Pixels of the dialog's button bar that change when everything scrolling behind it is hidden. */
async function showingThrough(page: Page): Promise<number> {
  const bar = page.locator('dialog[open] .dialog-actions');
  const box = await bar.boundingBox();
  if (!box) throw new Error('no button bar');
  const shot = async () => (await page.screenshot({ clip: box })).toString('base64');
  const whole = await shot();
  const hide = await page.addStyleTag({
    content: 'dialog[open] .dialog-body > :not(.dialog-actions) { visibility: hidden !important }',
  });
  const alone = await shot();
  await hide.evaluate((style) => {
    (style as Element).remove();
  });
  return page.evaluate(
    async (images) => {
      const [first, second] = await Promise.all(
        images.map(async (data) => {
          const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
          const context = canvas.getContext('2d');
          context?.drawImage(bitmap, 0, 0);
          return context?.getImageData(0, 0, bitmap.width, bitmap.height).data;
        }),
      );
      let changed = 0;
      for (let at = 0; first && second && at < first.length; at += 4) {
        const difference = Math.max(
          ...[0, 1, 2].map((c) => Math.abs((first[at + c] ?? 0) - (second[at + c] ?? 0))),
        );
        if (difference > 3) changed += 1;
      }
      return changed;
    },
    [whole, alone],
  );
}

/** The most that shows through at any scroll position. */
async function worstBar(page: Page): Promise<number> {
  const body = page.locator('dialog[open] .dialog-body');
  let worst = 0;
  for (const position of [0, 0.35, 0.7, 1]) {
    await body.evaluate((element, at) => {
      element.scrollTop = (element.scrollHeight - element.clientHeight) * at;
    }, position);
    await page.waitForTimeout(150);
    worst = Math.max(worst, await showingThrough(page));
  }
  return worst;
}

// A few pixels at a button's rounded corner differ between two screenshots (anti-aliasing).
const NOISE = 8;

test('nothing shows through the button bar of a dialog', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 560 });
  await page.goto('/');
  await expect(page.locator('dialog[open] .dialog-actions')).toBeVisible();
  await page.waitForTimeout(700);
  expect(await worstBar(page)).toBeLessThanOrEqual(NOISE);

  // Proof that the measurement works: a see-through bar must be caught.
  const broken = await page.addStyleTag({
    content:
      '.dialog-actions { background: transparent !important } .dialog-actions::before { display: none !important }',
  });
  expect(await worstBar(page)).toBeGreaterThan(NOISE);
  await broken.evaluate((style) => {
    (style as Element).remove();
  });
});

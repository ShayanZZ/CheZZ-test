import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { dragMove, gameMoves, startTwoPlayers, test } from './helpers';

test.use({ serviceWorkers: 'block' });

/**
 * Plays the clip on a blank page and looks at every picture it presents: how many differ from the one before, and how
 * long the clip runs. The browser decodes it, so the test needs no video tools on the computer.
 */
async function measureClip(
  page: Page,
  base64: string,
): Promise<{ moving: number; length: number }> {
  return page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const video = document.createElement('video');
    video.muted = true;
    // Half speed, so that a slow computer still presents every picture. Set before the source: loading resets the speed.
    video.defaultPlaybackRate = 0.5;
    video.src = URL.createObjectURL(new Blob([bytes], { type: 'video/webm' }));
    document.body.append(video);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 160;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('no 2D canvas');
    let previous: Uint8ClampedArray | undefined;
    let moving = 0;
    const look = (): void => {
      context.drawImage(video, 0, 0, 160, 160);
      const pixels = context.getImageData(0, 0, 160, 160).data;
      if (previous) {
        let sum = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          sum += Math.abs((pixels[i] ?? 0) - (previous[i] ?? 0));
        }
        if (sum / (160 * 160) > 0.15) moving += 1;
      }
      previous = pixels;
      video.requestVideoFrameCallback(look);
    };
    video.requestVideoFrameCallback(look);
    const ended = new Promise((resolve, reject) => {
      video.onended = resolve;
      video.onerror = () => {
        reject(new Error(video.error?.message ?? 'the clip cannot be played'));
      };
    });
    await video.play();
    await ended;
    return { moving, length: video.currentTime };
  }, base64);
}

/** Plays the given moves in a two-player game, opens the video tab and downloads the WebM clip. */
async function downloadClip(
  page: Page,
  moves: readonly (readonly [string, string])[],
): Promise<Buffer> {
  await startTwoPlayers(page);
  for (const [from, to] of moves) await dragMove(page, from, to);
  await expect(gameMoves(page)).toHaveCount(moves.length);

  await page.getByRole('button', { name: 'Export', exact: true }).first().click();
  await page.getByRole('tab', { name: 'Video' }).click();
  await expect(page.locator('canvas.export-canvas.video')).toBeVisible();
  const download = page.waitForEvent('download', { timeout: 60_000 });
  // The button stays disabled until the pieces are prepared, so the click waits for them on a slow computer.
  await page.getByRole('button', { name: 'Download clip (WebM)' }).click();
  return readFile(await (await download).path());
}

test('the exported clip shows the pieces gliding and holds the last position', async ({
  page,
  context,
}) => {
  const clip = await downloadClip(page, [
    ['e2', 'e4'],
    ['e7', 'e5'],
    ['g1', 'f3'],
    ['b8', 'c6'],
  ]);

  // The app is closed first: while it draws, the browser leaves out pictures of the clip.
  await page.close();
  const viewer = await context.newPage();
  const { moving, length } = await measureClip(viewer, clip.toString('base64'));
  // Four moves shown as four jumps would change four pictures; a glide changes about a dozen per move.
  expect(moving, 'pictures that differ from the one before').toBeGreaterThanOrEqual(16);
  // The start position, three moves of 0.8 s and 1.2 s on the last one: about 4.4 s.
  expect(length, 'clip length in seconds').toBeGreaterThanOrEqual(4);
});

test('on a slow start the clip waits for the pieces instead of recording a blank board', async ({
  page,
  context,
}) => {
  // The pieces take two seconds to prepare, as on a slow computer the first time the app runs.
  await page.addInitScript(() => {
    const decode = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'decode')
      ?.value as () => Promise<void>;
    HTMLImageElement.prototype.decode = async function (this: HTMLImageElement) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return decode.call(this);
    };
  });
  const clip = await downloadClip(page, [
    ['e2', 'e4'],
    ['e7', 'e5'],
  ]);
  await page.close();
  const viewer = await context.newPage();
  const { moving, length } = await measureClip(viewer, clip.toString('base64'));
  // Recorded before the pieces were ready, the clip was an empty file of about a hundred bytes.
  expect(clip.length, 'clip size in bytes').toBeGreaterThan(10_000);
  expect(moving, 'pictures that differ from the one before').toBeGreaterThanOrEqual(8);
  expect(length, 'clip length in seconds').toBeGreaterThanOrEqual(2.5);
});

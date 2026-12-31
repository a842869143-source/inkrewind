import { test, expect, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';

const canvas = '#recallCanvas';
async function answer(page: Page, known: boolean) {
  await page.locator('#recallReveal').click();
  await page.locator(known ? '#recallGot' : '#recallAgain').click();
}

test('self-test wraps once and can repeat only the forgotten boxes', async ({ page }) => {
  await page.goto('./?lang=en#drill');
  const target = page.locator('#recallTarget');
  const counter = page.locator('#recallCounter');
  const shuffle = page.locator('#recallShuffle');
  await expect(page.locator('#recallReveal')).toBeFocused();
  await expect(counter).toHaveText('1 / 9');
  await expect(target).toHaveText('Page 2 · Box 1');
  await page.keyboard.press('2');
  await expect(counter).toHaveText('1 / 9');
  await page.keyboard.press('Space');
  await expect(page.locator('#recallGot')).toBeVisible();
  await shuffle.click();
  await expect(shuffle).toHaveAttribute('aria-pressed', 'true');
  await expect(target).toHaveText('Page 2 · Box 1');
  await shuffle.click();
  await page.keyboard.press('1');
  await expect(counter).toHaveText('2 / 9');

  for (let i = 1; i < 9; i++) await answer(page, i !== 6);
  await expect(page.locator('#recallResult')).toContainText('7 / 9');
  await expect(page.locator('#recallList dt')).toHaveText(['Page 1', 'Page 2']);
  await page.locator('#recallRetry').click();
  await expect(counter).toHaveText('1 / 2');
  await expect(target).toHaveText('Page 2 · Box 1');
  await answer(page, true);
  await expect(target).toHaveText('Page 1 · Box 1');
  await answer(page, true);
  await expect(page.locator('#recallResult')).toContainText('2 / 2');
  await expect(page.locator('#recallRetry')).toBeHidden();
  await expect(page.locator('#recallExport')).toBeHidden();
  await page.locator('#recallRestart').click();
  await expect(counter).toHaveText('1 / 9');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await expect(page.locator('#reviewTitle')).toHaveText('2 / 3');
});

test('a fast reopen starts a fresh self-test and preserves keyboard focus behavior', async ({
  page,
}) => {
  await page.goto('./?lang=zh#demo');
  await expect(page.locator('#startRecall')).toBeEnabled();
  await page.keyboard.press('d');
  await expect(page.locator(canvas)).toBeVisible();
  await page.locator('#recallZoom').click();
  await page.keyboard.press('Space');
  await expect(page.locator('#recallAgain')).toBeVisible();
  // A close event queued before reopening must not affect the new deck.
  await page.evaluate(() => {
    document.querySelector<HTMLDialogElement>('dialog.recall-dialog')!.close();
    document.querySelector<HTMLButtonElement>('#startRecall')!.click();
  });
  await expect(page.locator('.recall-dialog')).toHaveCount(1);
  await expect(page.locator('#recallTools')).toHaveCount(1);
  await expect(page.locator(canvas)).toBeVisible();
  await expect(page.locator('#recallReveal')).toBeFocused();
  await expect(page.locator('#recallZoom')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#recallCounter')).toHaveText('1 / 9');
  await page.locator('#recallShuffle').focus();
  await page.keyboard.press('Space');
  await expect(page.locator('#recallShuffle')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#recallReveal')).toBeVisible();
});

test('offline self-test exports only missed pages in practice mode', async ({ page, context }) => {
  await context.setOffline(true);
  const requests: string[] = [];
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url());
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(pathToFileURL(resolve('portable/InkRewind.html')).href + '?lang=zh#drill');
  await expect(page.getByRole('dialog', { name: '自测' })).toBeVisible();
  const width = () => page.locator(canvas).evaluate((c: HTMLCanvasElement) => c.width);
  await expect(page.locator(canvas)).toBeVisible();
  const originalWidth = await width();
  await page.locator('#recallZoom').click();
  expect(await width()).toBeLessThan(originalWidth);
  await expect(page.locator('#recallReveal')).toBeInViewport({ ratio: 1 });
  await page.locator('#recallReveal').click();
  await page.setViewportSize({ width: 568, height: 320 });
  for (const id of ['recallGot', 'recallAgain', 'recallShuffle'])
    await expect(page.locator('#' + id)).toBeInViewport({ ratio: 1 });
  await page.locator('#recallAgain').click();
  for (let i = 1; i < 9; i++) await answer(page, i !== 1);
  await expect(page.locator('#recallList dt')).toHaveText(['第 2 页']);
  await expect(page.locator('#recallList dd')).toHaveText(['1、2']);
  await page.locator('#recallExport').click();
  await expect(page.locator('[value="practice"]')).toBeChecked();
  await expect(page.locator('#choices input:checked')).toHaveCount(1);
  await expect(page.locator('#choices input').nth(1)).toBeChecked();
  await expect(page.locator('#download')).toBeEnabled();
  expect(requests).toEqual([]);
});

async function drag(page: Page, x: number, y: number, endX: number, endY: number) {
  const area = (await page.locator('#review').boundingBox())!;
  await page.mouse.move(area.x + x * area.width, area.y + y * area.height);
  await page.mouse.down();
  await page.mouse.move(area.x + endX * area.width, area.y + endY * area.height, { steps: 8 });
  await page.mouse.up();
}

test('self-test withholds teacher ink, covered names and overlapping answers, then restores the desk', async ({
  page,
}) => {
  await page.goto('./?lang=en#demo');
  await expect(page.locator('#flip')).toBeEnabled();
  const picture = new PNG({ width: 800, height: 500 });
  for (let p = 0; p < picture.width * picture.height; p++)
    picture.data.set(p < picture.width * 350 ? [20, 50, 200, 255] : [255, 255, 255, 255], 4 * p);
  await page.locator('#videoFile').setInputFiles({
    name: 'two.png',
    mimeType: 'image/png',
    buffer: PNG.sync.write(picture),
  });
  await expect(page.locator('#review')).toBeVisible();
  await page.locator('#question').click();
  await drag(page, 0.1, 0.2, 0.56, 0.67);
  await drag(page, 0.75, 0.23, 0.4, 0.66);
  await expect(page.locator('#progress')).toHaveText('0 / 2');
  await page.locator('#revealNext').click();
  await page.locator('#draw').click();
  await drag(page, 0.12, 0.84, 0.84, 0.84);
  await page.locator('#redact').click();
  await drag(page, 0.16, 0.36, 0.21, 0.52);
  await expect(page.locator('#unmask')).toBeEnabled();
  await page.locator('#question').click();
  await expect(page.locator('#progress')).toHaveText('1 / 2');
  const source = () => page.locator('#review').evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const before = await source();
  await page.locator('#startRecall').click();
  await expect(page.locator(canvas)).toBeVisible();
  const pixel = (x: number, y: number) =>
    page.locator(canvas).evaluate(
      (c: HTMLCanvasElement, [x, y]) =>
        Array.from(
          c
            .getContext('2d')!
            .getImageData(c.width * x, c.height * y, 1, 1)
            .data.slice(0, 3),
        ),
      [x, y],
    );
  const isCovered = async (x: number, y: number) =>
    expect(Math.min(...(await pixel(x, y)))).toBeGreaterThan(140);
  const isBlue = async (x: number, y: number) => {
    const [red, , blue] = await pixel(x, y);
    expect(blue - red).toBeGreaterThan(135);
  };
  await isCovered(0.27, 0.31);
  await page.locator('#recallReveal').click();
  await isBlue(0.27, 0.31);
  await isCovered(0.5, 0.45);
  await isCovered(0.68, 0.33);
  expect(Math.max(...(await pixel(0.18, 0.43)))).toBeLessThan(45);
  expect(Math.min(...(await pixel(0.35, 0.84)))).toBeGreaterThan(240);
  await page.keyboard.press('2');
  await page.locator('#recallReveal').click();
  await isBlue(0.68, 0.33);
  await isCovered(0.5, 0.45);
  await isCovered(0.27, 0.31);
  await page.keyboard.press('Escape');
  await expect(page.locator('#progress')).toHaveText('1 / 2');
  expect(before === (await source())).toBe(true);
});

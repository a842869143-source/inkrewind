import { expect, test, type Page } from '@playwright/test';

const title = '#reviewTitle';

async function openDemo(page: Page) {
  await page.goto('./?lang=en#demo');
  await expect(page.locator('#flip')).toBeEnabled();
}

function pixel(page: Page, x: number, y: number) {
  return page
    .locator('#review')
    .evaluate(
      (c: HTMLCanvasElement, [x, y]) =>
        Array.from(c.getContext('2d')!.getImageData(c.width * x, c.height * y, 1, 1).data),
      [x, y],
    );
}

function spot(page: Page, x: number, y: number) {
  return page.locator('#review').evaluate(
    (c: HTMLCanvasElement, [x, y]) => {
      const bounds = c.getBoundingClientRect();
      const scale = Math.min(bounds.width / c.width, bounds.height / c.height);
      return [
        bounds.left + bounds.width / 2 + (x - 0.5) * scale * c.width,
        bounds.top + bounds.height / 2 + (y - 0.5) * scale * c.height,
      ] as [number, number];
    },
    [x, y],
  );
}

async function drag(page: Page, x: number, y: number, right: number, bottom: number) {
  await page.mouse.move(...(await spot(page, x, y)));
  await page.mouse.down();
  await page.mouse.move(...(await spot(page, right, bottom)), { steps: 6 });
  await page.mouse.up();
}

// Count distinct guide lines in a vertical slice. Adjacent anti-aliased
// pixels form a single line, regardless of rendering scale.
function guides(page: Page, id: string) {
  return page.locator('#sheet-' + id + ' canvas').evaluate((c: HTMLCanvasElement) => {
    const data = c.getContext('2d')!.getImageData(c.width / 2, 0, 1, c.height).data;
    let count = 0;
    for (let i = 4; i < data.length; i += 4) if (data[i] < 245 && data[i - 4] >= 245) count++;
    return count;
  });
}

test('portrait guides create real sheets and insert after the selected page on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 660 });
  await openDemo(page);
  await page.keyboard.press('n');
  await page.locator('#paperCards').click();
  await expect(page.locator('#cardPairs')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.keyboard.press('n');
  const samples = page.locator('#paperSamples canvas');
  await expect(samples).toHaveCount(8);
  await expect(page.locator('#landscapePaper')).toHaveAttribute('aria-pressed', 'true');
  expect(await guides(page, 'letters')).toBe(20);
  expect(await guides(page, 'staff')).toBe(25);
  await page.locator('#portraitPaper').click();
  await expect(page.locator('#portraitPaper')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#paperSamples canvas[width="300"][height="480"]')).toHaveCount(8);
  expect(
    await samples.evaluateAll(
      (items) => new Set(items.map((c) => (c as HTMLCanvasElement).toDataURL())).size,
    ),
  ).toBe(8);
  expect(await guides(page, 'letters')).toBe(32);
  expect(await guides(page, 'staff')).toBe(40);
  await page.locator('#sheet-axes').click();
  await expect(page.locator(title)).toHaveText('1 / 1');
  await expect(page.locator('#review')).toHaveAttribute('width', '900');
  await expect(page.locator('#review')).toHaveAttribute('height', '1440');
  await expect(page.locator('#pen')).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(async () => {
      const [red, , , alpha] = await pixel(page, 0.5, 0.5);
      return alpha === 255 && red < 100;
    })
    .toBe(true);
  await page.keyboard.press('n');
  await page.locator('#sheet-letters').click();
  await expect(page.locator(title)).toHaveText('2 / 2');
  await expect(page.locator('#review')).toHaveAttribute('width', '1440');
  await page.locator('#prev').click();
  await page.keyboard.press('o');
  await page.locator('#arrangeMore').click();
  await expect(page.locator('#paperCards')).toHaveCount(0);
  await page.locator('#portraitPaper').click();
  await page.locator('#sheet-hanzi').click();
  await expect(page.locator(title)).toHaveText('2 / 3');
  await expect(page.locator('#saved small')).toHaveText(['Axes', 'Hanzi grid', 'Handwriting']);
  await expect(page.locator('#review')).toHaveAttribute('height', '1440');
  await expect
    .poll(async () => {
      const [red, green] = await pixel(page, 54 / 900, 0.5);
      return red - green;
    })
    .toBeGreaterThan(38);
});

test('a duplicate keeps teacher ink and privacy masks but starts with every answer hidden', async ({
  page,
}) => {
  await page.goto('./?lang=en#quiz');
  const progress = page.locator('#progress');
  const reveal = page.locator('#revealNext');
  await expect(progress).toHaveText('0 / 3');
  const cover = () => pixel(page, 0.64, 0.5);
  const mask = () => pixel(page, 0.22, 0.12);
  const stroke = () => pixel(page, 0.3, 0.93);
  const yellow = [255, 232, 149, 255];
  const red = [218, 57, 52, 255];
  const black = [19, 25, 35, 255];
  await expect.poll(cover).toEqual(yellow);
  const background = await stroke();
  const name = await mask();
  await reveal.click();
  await expect(progress).toHaveText('1 / 3');
  await page.locator('#draw').click();
  await page.locator('#weight').click();
  await drag(page, 0.15, 0.93, 0.42, 0.93);
  await expect.poll(stroke).toEqual(red);
  await page.locator('#redact').click();
  await drag(page, 0.05, 0.04, 0.32, 0.2);
  await expect.poll(mask).toEqual(black);
  await page.keyboard.press('o');
  await page.locator('#arrangeCopy').click();
  await expect(page.locator(title)).toHaveText('3 / 4');
  await page.keyboard.press('q');
  await expect(progress).toHaveText('0 / 3');
  await expect(page.locator('#undoNote')).toBeDisabled();
  await expect.poll(cover).toEqual(yellow);
  expect(await mask()).toEqual(black);
  expect(await stroke()).toEqual(red);
  await page.locator('#unmask').click();
  await expect.poll(mask).toEqual(name);
  await page.locator('#draw').click();
  await page.locator('#eraser').click();
  await page.mouse.click(...(await spot(page, 0.3, 0.93)));
  await expect.poll(stroke).toEqual(background);
  await page.locator('#question').click();
  await reveal.click();
  await reveal.click();
  await expect(progress).toHaveText('2 / 3');
  await page.locator('#prev').click();
  await expect(progress).toHaveText('1 / 3');
  await expect(page.locator('#undoNote')).toBeEnabled();
  await expect(page.locator('#unmask')).toBeEnabled();
  await expect.poll(mask).toEqual(black);
  expect(await stroke()).toEqual(red);
  expect(await cover()).not.toEqual(yellow);
  await page.locator('#next').click();
  await expect(progress).toHaveText('2 / 3');
  await expect(page.locator('#unmask')).toBeDisabled();
  await expect.poll(mask).toEqual(name);
  expect(await stroke()).toEqual(background);
});

// Pause a real JPEG encoding callback so cancellation is deterministic.
async function holdPaper(page: Page) {
  await page.evaluate(() => {
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      HTMLCanvasElement.prototype.toBlob = encode;
      encode.call(
        this,
        (blob) => {
          window.addEventListener('finish-paper-test', () => callback(blob), { once: true });
          document.documentElement.dataset.paperPending = 'true';
        },
        type,
        quality,
      );
    };
  });
  await page.locator('#sheet-dots').click();
  await expect(page.locator('html')).toHaveAttribute('data-paper-pending', 'true');
  return () => page.evaluate(() => window.dispatchEvent(new Event('finish-paper-test')));
}

test('closing the organizer discards a pending insert and its draft reordering', async ({
  page,
}) => {
  await page.goto('./?lang=en#quiz');
  await expect(page.locator(title)).toHaveText('2 / 3');
  const order = await page.locator('#saved strong').allTextContents();
  await page.keyboard.press('o');
  await page.locator('#arrangeEarlier').click();
  const more = page.locator('#arrangeMore');
  await more.click();
  await page.keyboard.press('Escape');
  await expect(more).toBeVisible();
  await more.click();
  const finish = await holdPaper(page);
  await expect(page.locator('.arrange-dialog .modal-body')).toHaveAttribute('aria-busy', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await finish();
  await expect(page.locator('#saved strong')).toHaveText(order);
  await expect(page.locator(title)).toHaveText('2 / 3');
  await expect(page.locator('#progress')).toHaveText('0 / 3');
});

test('a pending sheet cannot repopulate a cleared lesson', async ({ page }) => {
  await openDemo(page);
  await page.keyboard.press('n');
  await page.locator('#sheet-blank').click();
  await expect(page.locator(title)).toHaveText('1 / 1');
  await page.keyboard.press('n');
  const finish = await holdPaper(page);
  await page.locator('#clear').click();
  await page.locator('#ok').click();
  await expect(page.locator('#saved li')).toHaveCount(0);
  await finish();
  await expect(page.locator('#addSheet')).toBeEnabled();
  await expect(page.locator('#saved li')).toHaveCount(0);
});

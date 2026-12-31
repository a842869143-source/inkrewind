import { test, expect, type Page } from '@playwright/test';

async function pixel(page: Page, selector: string, x: number, y: number) {
  return page
    .locator(selector)
    .evaluate(
      (c: HTMLCanvasElement, [x, y]) =>
        Array.from(c.getContext('2d')!.getImageData(c.width * x, c.height * y, 1, 1).data).slice(
          0,
          3,
        ),
      [x, y],
    );
}
async function drag(page: Page, selector: string, one: number[], two: number[]) {
  const r = (await page.locator(selector).boundingBox())!;
  const at = ([x, y]: number[]) => [r.x + r.width * x, r.y + r.height * y] as const;
  await page.mouse.move(...at(one));
  await page.mouse.down();
  await page.mouse.move(...at(two), { steps: 10 });
  await page.mouse.up();
}
test('rotate with a closed answer and name mask, undo, and keep a fresh crop', async ({ page }) => {
  await page.goto('./?lang=zh#quiz');
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await page.locator('#revealNext').click();
  await page.locator('#redact').click();
  await drag(page, '#review', [0.04, 0.04], [0.23, 0.19]);
  await expect(page.locator('#unmask')).toBeEnabled();
  await page.keyboard.press('c');
  await expect(page.locator('#trimArea')).toBeFocused();
  await expect(page.locator('#trimApply')).toBeDisabled();
  await page.locator('#trimRight').click();
  await expect(page.locator('#trimSize')).toHaveText('900 × 1440');
  expect(await pixel(page, '#trimImage', 0.9, 0.12)).toEqual([19, 25, 35]);
  expect(await pixel(page, '#trimImage', 0.5, 0.62)).toEqual([255, 232, 149]);
  await page.locator('#trimApply').click();
  await expect(page.locator('#review')).toHaveAttribute('width', '900');
  expect(await pixel(page, '#review', 0.9, 0.12)).toEqual([19, 25, 35]);
  // Empty annotation history must leave the independent crop undo intact.
  await page.keyboard.press('p');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+y');
  await expect(page.locator('#restore')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#restore').click();
  await expect(page.locator('#review')).toHaveAttribute('width', '1440');
  expect(await pixel(page, '#review', 0.12, 0.1)).toEqual([19, 25, 35]);
  await page.locator('#trim').click();
  await expect(page.locator('#trimArea')).toBeFocused();
  await drag(page, '#trimArea', [0.07, 0.08], [0.92, 0.95]);
  await expect(page.locator('#trimReset')).toBeEnabled();
  const dims = (await page.locator('#trimSize').innerText()).split(' × ').map(Number);
  expect(dims[0]).toBeLessThan(1300);
  expect(dims[1]).toBeGreaterThan(720);
  await page.locator('#trimApply').click();
  await expect(page.locator('#review')).toHaveAttribute('width', String(dims[0]));
  await expect(page.locator('#review')).toHaveAttribute('height', String(dims[1]));
  expect(await pixel(page, '#review', 0.05, 0.04)).toEqual([19, 25, 35]);
  await page.locator('#draw').click();
  await drag(page, '#review', [0.1, 0.76], [0.3, 0.76]);
  await expect(page.locator('#undoNote')).toBeEnabled();
  await expect(page.locator('#restore')).toBeHidden();
});

test('phone users can cancel a crop without changing the page, and reset the selection', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./?lang=en#quiz');
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await page.locator('#trim').click();
  const area = page.locator('#trimArea');
  await expect(area).toBeFocused();
  await area.press('ArrowDown');
  await expect(page.locator('#trimSize')).toHaveText('1440 × 891');
  await area.press('Shift+ArrowDown');
  await expect(page.locator('#trimApply')).toBeDisabled();
  await page.locator('#trimLeft').click();
  await expect(page.locator('#trimSize')).toHaveText('900 × 1440');
  await page.locator('#trimReset').click();
  await expect(page.locator('#trimSize')).toHaveText('1440 × 900');
  await page.locator('#trimLeft').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#review')).toHaveAttribute('width', '1440');
  await expect(page.locator('#restore')).toBeHidden();
  await expect(page.locator('#reviewTitle')).toHaveText('2 / 3');
});

test('a blank lesson starts on clean paper without demo pages and accepts another sheet', async ({
  page,
}) => {
  await page.goto('./?lang=en#demo');
  await page.locator('#blankStart').click();
  await expect(page.locator('#saved li')).toHaveCount(1);
  await expect(page.locator('#pen')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#current')).toBeHidden();
  await expect.poll(() => pixel(page, '#review', 0.1, 0.24)).toEqual([255, 255, 255]);
  await drag(page, '#review', [0.1, 0.22], [0.3, 0.4]);
  await page.locator('#arrange').click();
  await page.locator('#arrangeGrid').click();
  await expect(page.locator('#reviewTitle')).toHaveText('2 / 2');
  await expect(page.locator('#pen')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#saveLesson')).toBeEnabled();
});

test('blank paper outranks a passing mention in the organizer on small phones', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 662 });
  await page.goto('./?lang=en#demo');
  await expect(page.locator('#flip')).toBeEnabled();
  await page.locator('#help').click();
  const search = page.locator('#findTool');
  await search.fill('blank');
  await expect(search).toHaveAttribute('aria-activedescendant', 'tool-blankStart');
  await search.press('Enter');
  await expect(page.locator('#pen')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#reviewTitle')).toHaveText('1 / 1');
});

test('a delayed decode cannot accept an invisible name mask or leave an unmasked thumbnail', async ({
  page,
}) => {
  await page.goto('./?lang=en#quiz');
  const review = page.locator('#review');
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await expect(review).toHaveAttribute('aria-busy', 'false');
  await page.evaluate(() => {
    const original = window.createImageBitmap;
    window.createImageBitmap = ((...args: Parameters<typeof createImageBitmap>) => {
      window.createImageBitmap = original;
      return new Promise<ImageBitmap>((resolve, reject) => {
        window.addEventListener('allow-decode', () => original(...args).then(resolve, reject), {
          once: true,
        });
      });
    }) as typeof createImageBitmap;
  });
  await page.locator('#prev').click();
  await expect(review).toHaveAttribute('aria-busy', 'true');
  await page.locator('#redact').click();
  await drag(page, '#review', [0.25, 0.25], [0.45, 0.45]);
  await expect(page.locator('#unmask')).toBeDisabled();
  await page.evaluate(() => window.dispatchEvent(new Event('allow-decode')));
  await expect(review).toHaveAttribute('aria-busy', 'false');
  await drag(page, '#review', [0.25, 0.25], [0.45, 0.45]);
  await expect(page.locator('#unmask')).toBeEnabled();
  await page.locator('#next').click();
  await page.locator('#arrange').click();
  const photo = page.locator('#arrangeList img').first();
  const color = await photo.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return Array.from(ctx.getImageData(c.width * 0.35, c.height * 0.35, 1, 1).data).slice(0, 3);
  });
  expect(color.every((channel) => channel < 45)).toBe(true);
});

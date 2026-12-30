import { test, expect, type Page } from '@playwright/test';

async function worksheet(page: Page, lang = 'en') {
  await page.goto('./?lang=' + lang + '#quiz');
  await expect(page.locator('#saved li')).toHaveCount(3);
  await expect(page.locator('#reviewTitle')).toHaveText('2 / 3');
}

// Compare the thumbnail order without including student images in assertion logs.
const order = (page: Page, area: string) =>
  page
    .locator(area + ' img')
    .evaluateAll((images) => images.map((img) => (img as HTMLImageElement).src));

test('reordering stays local until applied and follows the selected page', async ({ page }) => {
  await worksheet(page);
  const original = await order(page, '#saved');
  const positions = (images: string[]) => images.map((image) => original.indexOf(image));
  const tiles = page.locator('#arrangeList button');
  await page.locator('#arrange').click();
  await expect(tiles.nth(1)).toBeFocused();
  await tiles.first().dragTo(tiles.last());
  expect(positions(await order(page, '#arrangeList'))).toEqual([1, 2, 0]);
  await page.keyboard.press('Escape');
  await expect(page.locator('.arrange-dialog')).toHaveCount(0);
  expect(positions(await order(page, '#saved'))).toEqual([0, 1, 2]);

  await page.locator('#arrange').click();
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+End');
  await expect(tiles.last()).toBeFocused();
  await expect(page.locator('#arrangeLater')).toBeDisabled();
  await page.locator('#arrangeOpen').click();
  await expect(page.locator('#reviewTitle')).toHaveText('3 / 3');
  expect(positions(await order(page, '#saved'))).toEqual([1, 2, 0]);
});

test('pin a nonadjacent page and compare it without exposing the live feed', async ({ page }) => {
  await worksheet(page);
  await page.locator('#arrange').click();
  const tiles = page.locator('#arrangeList button');
  await tiles.first().click();
  await page.locator('#arrangePin').click();
  await expect(tiles.first()).toHaveAccessibleName('Page 1, pinned');
  await tiles.last().click();
  await page.locator('#arrangeOpen').click();
  await expect(page.locator('#stage')).toHaveClass(/split/);
  await expect(page.locator('#surface')).toBeHidden();
  await expect(page.locator('#reference')).toBeVisible();
  await expect(page.locator('#latestCaption')).toHaveText('Page 1');
  await expect(page.locator('#reviewTitle')).toHaveText('3 / 3');
});

test('a phone can move a page and insert graph paper after it without dragging', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await worksheet(page, 'zh');
  await page.locator('#arrange').click();
  const dialog = page.locator('.arrange-dialog');
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
  await page.locator('#arrangeEarlier').click();
  await expect(page.locator('#arrangeEarlier')).toBeDisabled();
  await page.locator('#arrangeLater').click();
  await expect(page.locator('#arrangeGrid')).toBeInViewport();
  await page.locator('#arrangeGrid').click();
  await expect(page.locator('#saved li')).toHaveCount(4);
  await expect(page.locator('#reviewTitle')).toHaveText('3 / 4');
  await expect(page.locator('#inkOptions')).toBeVisible();
  await expect
    .poll(() =>
      page.locator('#review').evaluate((canvas: HTMLCanvasElement) => {
        const ctx = canvas.getContext('2d')!;
        const red = (x: number) => ctx.getImageData(x, 10, 1, 1).data[0];
        return red(10) > 245 && red(18) < 235;
      }),
    )
    .toBe(true);
});

test('a blank page can start a book with no saved pages', async ({ page }) => {
  await worksheet(page);
  await page.locator('#clear').click();
  await page.locator('#ok').click();
  await expect(page.locator('#saved li')).toHaveCount(0);
  await page.locator('#arrange').click();
  await expect(page.locator('#arrangeOpen')).toBeHidden();
  await page.locator('#arrangeBlank').click();
  await expect(page.locator('#saved li')).toHaveCount(1);
  await expect(page.locator('#reviewTitle')).toHaveText('1 / 1');
  await expect(page.locator('#inkOptions')).toBeVisible();
});

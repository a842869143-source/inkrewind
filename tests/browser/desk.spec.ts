import { expect, test } from '@playwright/test';

for (const lang of ['en', 'zh']) {
  test(`all three illustrated pages pass the real turn detector in ${lang}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./?lang=' + lang + '#demo');
    const turn = page.locator('#flip');
    await expect(turn).toBeEnabled();
    const pages = page.locator('#saved > li');
    await expect(pages).toHaveCount(1);
    await expect(page.locator('#surface')).toHaveAccessibleName(/3.*4.*5/);
    for (const [i, number] of [3, 1, 2].entries()) {
      await turn.click();
      await expect(turn).toBeEnabled();
      await expect(page.locator('#folio')).toHaveText(number + ' / 3');
      await expect(pages).toHaveCount(i + 2);
      await expect(page.locator('#current')).toHaveAttribute('aria-current', 'true');
    }
    await pages.first().locator('button').click();
    await expect(page.locator('#current')).toBeEnabled();
    await page.locator('#current').click();
    await expect(page.locator('#surface')).toBeVisible();
    await expect(page.locator('#review')).toBeHidden();
    await page.locator('#capture').click();
    await expect(page.locator('#current')).toBeHidden();
    await expect(pages).toHaveCount(5);
  });
}

test('preview and keyboard scrubbing use the same timestamps', async ({ page }) => {
  await page.goto('./?lang=en#demo');
  await expect(page.locator('#flip')).toBeEnabled();
  const range = page.locator('#seek');
  const preview = page.locator('#loupe');
  await expect(page.locator('#rewind')).toHaveAccessibleName('Rewind');
  expect(
    await page.locator('#rewind').evaluate((b) => getComputedStyle(b, '::after').content),
  ).not.toContain('S');
  await range.hover({ position: { x: 1, y: 10 } });
  await expect(preview).toBeVisible();
  await expect(preview.locator('img')).toHaveAttribute('src', /^data:image/);
  const at = await preview.locator('time').innerText();
  await range.press('Home');
  await expect(preview).toBeHidden();
  await expect(preview.locator('img')).not.toHaveAttribute('src');
  await expect(range).toHaveAttribute('aria-valuetext', at);
  await expect(page.locator('#capture')).toHaveAccessibleName('Save this frame');
  await range.press('ArrowRight');
  await expect(range).not.toHaveAttribute('aria-valuetext', at);
  await range.press('Escape');
  await expect(page.locator('#review')).toBeHidden();
  await expect(page.locator('#capture')).toHaveAccessibleName('Save page');
});

test('the theme persists while lesson imagery stays unchanged', async ({ page }) => {
  await page.goto('./?lang=zh#demo');
  await expect(page.locator('#flip')).toBeEnabled();
  const paper = () => page.locator('#surface').evaluate((el: HTMLCanvasElement) => el.toDataURL());
  const before = await paper();
  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect((await paper()) === before).toBe(true);
  await page.reload();
  await expect(page.locator('#theme')).toHaveAccessibleName('切换至浅色模式');
  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('export only includes saved pages and follows the latest selection', async ({ page }) => {
  await page.goto('./?lang=en');
  await page.locator('#flip').click();
  await page.locator('#export').click();
  const toggles = page.locator('#choices input');
  await expect(toggles).toHaveCount(2);
  await expect(page.locator('#outStatus')).toContainText('2 selected · PDF');
  await page.locator('#selectPages').click();
  await expect(page.locator('#download')).toBeDisabled();
  await expect(page.locator('#outStatus')).toHaveText('Select at least one page.');
  await toggles.first().check();
  await page.locator('input[value=jpg]').check();
  await expect(page.locator('#outStatus')).toContainText('1 selected · JPG');
  await page.locator('#selectPages').click();
  await expect(page.locator('#outStatus')).toContainText('2 selected · JPG');
  await expect(page.locator('#download')).toBeEnabled();
});

test('there is no extra live thumbnail during camera review', async ({ page }) => {
  await page.goto('./?lang=en');
  await expect(page.locator('#current')).toBeVisible();
  await page.locator('#camera').click();
  await expect(page.locator('#liveRow')).toBeVisible();
  await page.locator('#capture').click();
  await page.locator('#saved button').first().click();
  await expect(page.locator('#stillLive')).toBeVisible();
  await expect(page.locator('#current')).toBeHidden();
  await expect(page.locator('#current img')).not.toHaveAttribute('src');
  await page.locator('#returnLive').click();
  await page.locator('#stop').click();
});

test('compact, landscape and tablet layouts keep essential actions accessible', async ({
  page,
}) => {
  for (const lang of ['en', 'zh']) {
    await page.goto('./?lang=' + lang + '#demo');
    await expect(page.locator('#flip')).toBeEnabled();
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [477, 805],
      [568, 320],
      [844, 390],
      [768, 1024],
      [901, 768],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height });
      for (const id of ['capture', 'export', 'seek', 'sideBySide']) {
        await expect(page.locator('#' + id)).toBeInViewport({ ratio: 0.98 });
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (width === 320) {
        await page.locator('#invite').click();
        await expect(page.locator('#copy')).toBeInViewport({ ratio: 1 });
        await page.keyboard.press('Escape');
      }
    }
  }
});

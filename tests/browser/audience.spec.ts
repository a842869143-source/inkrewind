import { test, expect, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';

async function openScreen(page: Page) {
  const [screen] = await Promise.all([page.waitForEvent('popup'), page.keyboard.press('v')]);
  await expect(screen.locator('#studentPage')).toBeHidden();
  await expect(screen.locator('h1')).toHaveText('Ready for class');
  await expect(screen.locator('video, input, button')).toHaveCount(0);
  expect(await screen.evaluate(() => window.opener === null)).toBe(true);
  await page.bringToFront();
  return screen;
}
async function sample(page: Page, selector = '#studentPage') {
  return page.locator(selector).evaluate((original: HTMLCanvasElement) => {
    const canvas = document.createElement('canvas');
    canvas.width = 120;
    canvas.height = 75;
    canvas.getContext('2d')!.drawImage(original, 0, 0, 120, 75);
    return canvas.toDataURL();
  });
}
async function erased(screen: Page) {
  const canvas = screen.locator('#studentPage');
  await expect(canvas).toBeHidden();
  await expect(canvas).toHaveAttribute('width', '1');
  await expect(canvas).toHaveAttribute('height', '1');
}
async function quiz(page: Page) {
  await page.goto('./?lang=en#quiz');
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  const screen = await openScreen(page);
  await page.locator('#castToggle').click();
  await expect(screen.locator('#studentPage')).toBeVisible();
  return screen;
}

test('student view follows a reveal, freezes on a page turn and clears when the teacher edits a name mask', async ({
  page,
}) => {
  const screen = await quiz(page);
  const first = await sample(screen);
  await page.keyboard.press('Control+z');
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await expect(page.locator('#undoNote')).toBeDisabled();
  expect(first === (await sample(page, '#review'))).toBe(true);
  await screen.keyboard.press('PageDown');
  await expect(page.locator('#progress')).toHaveText('1 / 3');
  const answer = await sample(screen);
  expect(answer !== first && answer === (await sample(page, '#review'))).toBe(true);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#screenState strong')).toHaveText('Frozen on p. 2');
  await expect(page.locator('#reviewTitle')).toHaveText('3 / 3');
  expect((await sample(screen)) === answer).toBe(true);
  await page.keyboard.press('h');
  await erased(screen);
  await screen.keyboard.press('h');
  await expect(page.locator('#screenState strong')).toHaveText('Screen hidden');
  await erased(screen);
  await expect(page.locator('#castToggle')).toBeEnabled();
  await screen.keyboard.press('v');
  await expect(page.locator('#screenState strong')).toHaveText('Showing p. 3');
  expect((await sample(screen)) !== answer).toBe(true);
  await page.locator('#redact').click();
  await erased(screen);
  await expect(page.locator('#castToggle')).toBeDisabled();
  await screen.keyboard.press('v');
  await erased(screen);
  await page.keyboard.press('Escape');
  await expect(page.locator('#castToggle')).toBeEnabled();
  await page.keyboard.press('v');
  await expect(screen.locator('#studentPage')).toBeVisible();
  await screen.close();
  await expect(page.locator('#castingBar')).toBeHidden();
});

test('three immediate H keys and a finished timer cannot revive a previous student frame', async ({
  page,
}) => {
  const screen = await quiz(page);
  const before = await sample(screen);
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++)
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'h', bubbles: true, cancelable: true }),
      );
  });
  await expect(page.locator('#curtainPanel')).toHaveCount(1);
  await expect(page.locator('#curtainPanel')).toBeVisible();
  await erased(screen);
  await page.clock.install();
  await page.locator('[data-minutes="1"]').click();
  await expect(screen.locator('time')).toHaveText(/^(01:00|00:59)$/);
  await page.clock.fastForward(61_000);
  await expect(screen.locator('h1')).toHaveText('Time’s up');
  await page.keyboard.press('Escape');
  await screen.keyboard.press('v');
  await erased(screen);
  await page.locator('#resumeScreen').click();
  await expect(screen.locator('#studentPage')).toBeVisible();
  expect((await sample(screen)) === before).toBe(true);
  await page.locator('#export').click();
  await screen.keyboard.press('h');
  await expect(page.locator('dialog[open]')).toBeVisible();
  await erased(screen);
  await page.keyboard.press('Escape');
  await erased(screen);
  await page.locator('#castClose').click();
  await expect.poll(() => screen.isClosed()).toBe(true);
});

test('newly saved pages can be sent after clearing, but video and live controls stay off the projector', async ({
  page,
}) => {
  await page.goto('./?lang=en#demo');
  await expect(page.locator('#tryQuiz')).toBeVisible();
  const screen = await openScreen(page);
  await page.locator('#clear').click();
  await page.locator('#ok').click();
  await expect(page.locator('#castToggle')).toBeDisabled();
  await page.locator('#capture').click();
  await expect(page.locator('#castToggle')).toBeEnabled();
  await page.keyboard.press('v');
  await page.locator('#arrangeOpen').click();
  await erased(screen);
  await page.locator('#castToggle').click();
  await expect(screen.locator('#studentPage')).toBeVisible();
  await page.locator('#returnLive').click();
  await expect(page.locator('#castingBar')).toHaveAttribute('data-mode', 'hold');
  for (const id of ['auto', 'seek']) {
    await page.locator('#' + id).focus();
    await page.keyboard.press('h');
    await expect(page.locator('#curtainPanel')).toBeVisible();
    await erased(screen);
    await page.keyboard.press('h');
  }
  await page.locator('#camera').click();
  await expect(page.locator('#liveName')).toHaveText('Camera');
  await expect(page.locator('#capture')).toBeEnabled();
  await screen.keyboard.press('v');
  await erased(screen);
  await page.locator('#stop').click();
});

test('USB classroom can scale tiny sources and project a laser without a network or saved laser strokes', async ({
  page,
  context,
}) => {
  const refs: string[] = [];
  context.on('request', (r) => {
    if (/^https?:/.test(r.url())) refs.push(r.url());
  });
  await context.setOffline(true);
  await page.goto(pathToFileURL(resolve('portable/InkRewind.html')).href + '?lang=en#demo');
  await expect(page.locator('#tryQuiz')).toBeVisible();
  const img = new PNG({ width: 320, height: 200 });
  img.data.fill(255);
  await page
    .locator('#videoFile')
    .setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: PNG.sync.write(img) });
  await expect(page.locator('#review')).toBeVisible();
  const screen = await openScreen(page);
  await screen.setViewportSize({ width: 1920, height: 1080 });
  await page.locator('#castToggle').click();
  await expect(screen.locator('#studentPage')).toBeVisible();
  const bounds = await screen.locator('#studentPage').boundingBox();
  expect(bounds!.height).toBeCloseTo(1080, 0);
  expect(bounds!.width).toBeCloseTo(1728, 0);
  await page.keyboard.press('l');
  const r = (await page.locator('#review').boundingBox())!;
  await page.mouse.move(r.x + r.width / 2 - 24, r.y + r.height / 2 - 21);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps: 5 });
  const dot = screen.locator('#sheet circle');
  await expect(dot).toBeVisible();
  const at = (await dot.boundingBox())!;
  expect(Math.abs(at.x + at.width / 2 - 960)).toBeLessThan(4);
  expect(Math.abs(at.y + at.height / 2 - 540)).toBeLessThan(4);
  await page.mouse.up();
  await expect(dot).toBeHidden();
  await page.keyboard.press('Escape');
  await page.keyboard.press('=');
  await expect(screen.locator('#sheet')).toHaveCSS('transform', /matrix\(1\.5,/);
  await page.locator('#castBlank').click();
  await erased(screen);
  expect(refs).toEqual([]);
});

test('blocking an extra window leaves the teacher on the current page', async ({ page }) => {
  await page.addInitScript(() => {
    window.open = () => null;
  });
  await page.goto('./?lang=en#quiz');
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await page.keyboard.press('v');
  await expect(page.locator('#toast')).toContainText('Allow a pop-up');
  await expect(page.locator('#castingBar')).toBeHidden();
  await expect(page.locator('#audience')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('PageDown');
  await expect(page.locator('#progress')).toHaveText('1 / 3');
});

test('end lesson closes the projector and returns to the normal demo even from the USB card shortcut', async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  await page.goto(pathToFileURL(resolve('portable/InkRewind.html')).href + '?lang=en#cards');
  await page.locator('#cardCreate').click();
  await expect(page.locator('#progress')).toHaveText('0 / 4');
  const screen = await openScreen(page);
  await page.locator('#castToggle').click();
  await expect(screen.locator('#studentPage')).toBeVisible();
  await page.locator('#returnLive').click();
  await page.locator('#ok').click();
  await expect.poll(() => screen.isClosed()).toBe(true);
  await expect(page.locator('#tryQuiz')).toBeVisible();
  await expect(page).toHaveURL(/#demo$/);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
});

test('private answers and card previews stay off a connected student screen', async ({ page }) => {
  const screen = await quiz(page);
  const covered = await sample(screen);
  await page.keyboard.press('d');
  await page.locator('#recallReveal').click();
  await expect(page.locator('#recallAgain')).toBeVisible();
  await screen.keyboard.press('PageDown');
  await screen.keyboard.press('v');
  expect((await sample(screen)) === covered).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await page.keyboard.press('t');
  const field = page.locator('#cardPairs');
  await field.fill('Five | ');
  await field.pressSequentially('fifth');
  await expect(field).toHaveValue('Five | fifth');
  await page.locator('#cardPeek').check();
  await expect(screen.locator('#studentPage')).toBeVisible();
  expect((await sample(screen)) === covered).toBe(true);
  await page.locator('#cardCreate').click();
  await expect(page.locator('#progress')).toHaveText('0 / 1');
  await erased(screen);
  await page.locator('#castToggle').click();
  await expect(screen.locator('#studentPage')).toBeVisible();
  const exercise = await sample(screen);
  expect(exercise !== covered && exercise === (await sample(page, '#review'))).toBe(true);
  await page.keyboard.press('d');
  await page.locator('#recallReveal').click();
  await page.keyboard.press('h');
  await erased(screen);
  await expect(page.locator('#recallGot')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#progress')).toHaveText('0 / 1');
  await erased(screen);
});

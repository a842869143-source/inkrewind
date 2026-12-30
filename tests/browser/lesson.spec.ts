import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

async function lesson(page: Page, portable = false) {
  if (portable) await page.context().setOffline(true);
  await page.goto(
    (portable ? pathToFileURL(resolve('portable/InkRewind.html')).href : './') + '?lang=en#quiz',
  );
  await expect(page.locator('#progress')).toHaveText('0 / 3');
}
async function getFile(page: Page) {
  await page.keyboard.press('Control+s');
  await expect(page.locator('#className')).toBeFocused();
  await page.locator('#className').fill('Week 3');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#writeClass').click(),
  ]);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const name = download.suggestedFilename();
  expect(name).toMatch(/Week 3\.inkrewind$/);
  return {
    name,
    mimeType: 'application/octet-stream',
    buffer: await readFile(await download.path()),
  };
}
async function drag(page: Page, start: [number, number], end: [number, number]) {
  const r = (await page.locator('#review').boundingBox())!;
  const at = (x: number, y: number) => [r.x + x * r.width, r.y + y * r.height] as const;
  await page.mouse.move(...at(...start));
  await page.mouse.down();
  await page.mouse.move(...at(...end), { steps: 8 });
  await page.mouse.up();
}
async function pixel(page: Page, x: number, y: number) {
  return page
    .locator('canvas#review')
    .evaluate(
      (c: HTMLCanvasElement, [x, y]) =>
        Array.from(c.getContext('2d')!.getImageData(c.width * x, c.height * y, 1, 1).data).slice(
          0,
          3,
        ),
      [x, y],
    );
}

test('a teacher can move an editable book to the offline app without leaking a name or reveal state', async ({
  page,
  context,
}) => {
  await lesson(page);
  await page.locator('#revealNext').click();
  await page.locator('#draw').click();
  await drag(page, [0.62, 0.86], [0.95, 0.86]);
  await expect(page.locator('#undoNote')).toBeEnabled();
  await page.locator('#redact').click();
  await drag(page, [0.025, 0.025], [0.28, 0.215]);
  await expect(page.locator('#unmask')).toBeEnabled();
  const file = await getFile(page);
  const reader = await context.newPage();
  const outgoing: string[] = [];
  reader.on('request', (r) => {
    if (/^https?:/.test(r.url())) outgoing.push(r.url());
  });
  await lesson(reader, true);
  await reader.locator('#videoFile').setInputFiles(file);
  await expect(reader.locator('#readName')).toHaveText('Week 3');
  await reader.locator('#openClass').click();
  await expect(reader.locator('#saved li')).toHaveCount(3);
  await expect(reader.locator('#reviewTitle')).toHaveText('2 / 3');
  await expect(reader.locator('#unmask')).toBeDisabled();
  await expect.poll(async () => Math.max(...(await pixel(reader, 0.1, 0.1)))).toBeLessThan(55);
  await expect.poll(async () => await pixel(reader, 0.64, 0.5)).toEqual([255, 232, 149]);
  await reader.locator('#question').click();
  await expect(reader.locator('#progress')).toHaveText('0 / 3');
  await reader.locator('#revealNext').click();
  await expect(reader.locator('#progress')).toHaveText('1 / 3');
  await reader.locator('#draw').click();
  await expect(reader.locator('#undoNote')).toBeDisabled();
  await reader.locator('#eraser').click();
  await drag(reader, [0.73, 0.86], [0.74, 0.86]);
  await expect(reader.locator('#undoNote')).toBeEnabled();
  await reader.locator('#undoNote').click();
  await expect(reader.locator('#redoNote')).toBeEnabled();
  expect(outgoing).toEqual([]);
});

test('a cancelled or corrupt lesson never displaces the current book and a second import appends', async ({
  page,
}) => {
  await lesson(page);
  const file = await getFile(page);
  await page.locator('#videoFile').setInputFiles(file);
  await page.locator('#openClass').click();
  await page.locator('#next').click();
  const corrupted = Buffer.from(file.buffer);
  corrupted[corrupted.length - 3] ^= 1;
  await page.locator('#videoFile').setInputFiles({ ...file, buffer: corrupted });
  await expect(page.locator('#readStatus')).toContainText(/Could not read|could not be read/);
  await expect(page.locator('#openClass')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('#reviewTitle')).toHaveText('3 / 3');
  await page.locator('#videoFile').setInputFiles(file);
  await expect(page.locator('#openClass')).toContainText('Add to lesson');
  await page.keyboard.press('Escape');
  await expect(page.locator('#saved li')).toHaveCount(3);
  await page.locator('#videoFile').setInputFiles(file);
  await page.locator('#openClass').click();
  await expect(page.locator('#reviewTitle')).toHaveText('5 / 6');
  await expect(page.locator('#saved li')).toHaveCount(6);
});

test('a single deletion can be undone but cannot survive clearing the session', async ({
  page,
}) => {
  await lesson(page);
  await page.locator('#revealNext').click();
  await page.locator('#remove').click();
  await expect(page.locator('#saved li')).toHaveCount(2);
  await page.locator('#restore').click();
  await expect(page.locator('#reviewTitle')).toHaveText('2 / 3');
  await expect(page.locator('#progress')).toHaveText('1 / 3');
  await page.locator('#remove').click();
  await page.locator('#clear').click();
  await page.locator('#ok').click();
  await expect(page.locator('#saved li')).toHaveCount(0);
  await expect(page.locator('#restore')).toBeHidden();
  await expect(page.locator('#saveLesson')).toBeDisabled();
});

test('the clicker reveals in steps, reverses, and cannot advance past the last sheet', async ({
  page,
}) => {
  await lesson(page);
  await page.locator('#project').click();
  const step = async (n: number, reverse = false) => {
    await page.keyboard.press(reverse ? 'PageUp' : 'PageDown');
    await expect(page.locator('#progress')).toHaveText(n + ' / 3');
  };
  await step(1);
  await step(2);
  await step(1, true);
  await step(2);
  await step(3);
  await step(0);
  await expect(page.locator('#reviewTitle')).toHaveText('3 / 3');
  await step(1);
  await step(2);
  await step(3);
  await step(3);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#surface')).toBeHidden();
  await expect(page.locator('#reviewTitle')).toHaveText('3 / 3');
  await page.keyboard.press('h');
  await expect(page.locator('#curtainPanel')).toBeVisible();
  await page.locator('[data-minutes="3"]').click();
  await expect(page.locator('#timeLeft')).toHaveText(/^(03:00|02:59)$/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#curtainPanel')).toBeVisible();
  await page.keyboard.press('h');
  await expect(page.locator('#curtainPanel')).toHaveCount(0);
  await expect(page.locator('#progress')).toHaveText('3 / 3');
});

test('search opens a matching tool in Chinese without sending shortcuts to the canvas', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./?lang=zh#demo');
  await expect(page.locator('#tryQuiz')).toBeVisible();
  await page.locator('#tryQuiz').click();
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await page.keyboard.press('Control+k');
  const search = page.locator('#findTool');
  await expect(search).toBeFocused();
  await search.fill('找不到的词');
  await expect(page.locator('#noTools')).toBeVisible();
  await search.fill('演算纸');
  await expect(page.locator('#tool-arrange')).toHaveAttribute('aria-selected', 'true');
  await search.press('Enter');
  await expect(page.locator('#arrangeList li')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(page.locator('#reviewTitle')).toHaveText('2 / 3');
});

test('the screen stays covered at zero and does not save frames from a connected camera', async ({
  page,
}) => {
  await page.goto('./?lang=en#demo');
  await page.locator('#camera').click();
  await expect(page.locator('#liveName')).toHaveText('Camera');
  await expect(page.locator('#capture')).toBeEnabled();
  await page.locator('#curtain').click();
  await expect(page.locator('#curtainNote')).toContainText('Camera connected');
  const before = await page.locator('#clock').textContent();
  await page.clock.install();
  await page.locator('[data-minutes="1"]').click();
  await page.clock.fastForward(61000);
  await expect(page.locator('#curtainTitle')).toHaveText('Time’s up');
  await expect(page.locator('#clock')).toHaveText(before!);
  await page.locator('#resumeScreen').click();
  await expect(page.locator('#clock')).not.toHaveText(before!);
  await page.locator('#capture').click();
  await page.locator('#saved button').first().click();
  await page.locator('#stopReview').click();
  await expect(page.locator('#review')).toBeVisible();
  await expect(page.locator('#surface')).toBeHidden();
  await expect(page.locator('#stopReview')).toBeHidden();
  await expect
    .poll(() => page.locator('video').evaluate((v: HTMLVideoElement) => v.srcObject === null))
    .toBe(true);
});

test('zoom follows a detail and stays independent of saved pixels and annotations', async ({
  page,
}) => {
  await page.goto('./?lang=zh#demo');
  await expect(page.locator('#flip')).toBeEnabled();
  const r = (await page.locator('#surface').boundingBox())!;
  const point = { x: r.width * 0.78, y: r.height * 0.24 };
  await page.locator('#surface').dblclick({ position: point });
  await expect(page.locator('#zoomValue')).toHaveText('200%');
  const after = (await page.locator('#surface').boundingBox())!;
  // Browser click coordinates round to the device pixel.
  expect(Math.abs(after.x + point.x - r.x)).toBeLessThan(1);
  expect(Math.abs(after.y + point.y - r.y)).toBeLessThan(1);
  await page.locator('#zoomIn').click();
  await expect(page.locator('#zoomValue')).toHaveText('250%');
  await page.keyboard.press('0');
  await expect(page.locator('#zoomHint')).toBeHidden();
  await page.keyboard.press('=');
  await expect(page.locator('#zoomValue')).toHaveText('150%');
  await page.locator('#draw').click();
  await expect(page.locator('#zoomHint')).toBeHidden();
  await expect(page.locator('#undoNote')).toBeDisabled();
});

test('double clicking an answer zooms the worksheet without giving away the answer', async ({
  page,
}) => {
  await lesson(page);
  await page.locator('#endTool').click();
  const r = (await page.locator('#review').boundingBox())!;
  await page.locator('#review').dblclick({ position: { x: r.width * 0.63, y: r.height * 0.51 } });
  await expect(page.locator('#zoomValue')).toHaveText('200%');
  await page.keyboard.press('0');
  await page.locator('#question').click();
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await page.locator('#endTool').click();
  await page.locator('#review').click({ position: { x: r.width * 0.63, y: r.height * 0.51 } });
  await expect.poll(() => pixel(page, 0.63, 0.51)).not.toEqual([255, 232, 149]);
});

const protectsEdits = (page: Page) =>
  page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
test('a reveal is disposable, but edited samples can be saved separately or appended once', async ({
  page,
}) => {
  await lesson(page);
  await page.locator('#revealNext').click();
  expect(await protectsEdits(page)).toBe(false);
  await page.locator('#draw').click();
  await drag(page, [0.61, 0.84], [0.81, 0.84]);
  await expect(page.locator('#undoNote')).toBeEnabled();
  expect(await protectsEdits(page)).toBe(true);
  await page.locator('#redact').click();
  await drag(page, [0.04, 0.04], [0.21, 0.18]);
  await page.locator('#videoFile').setInputFiles('public/icon-192.png');
  await expect(page.locator('#reviewTitle')).toHaveText('1 / 1');
  const first = await page.locator('#saved img').first().getAttribute('src');
  await page.locator('#recoverDemo').click();
  await expect(page.locator('.lesson-strip img')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(page.locator('#saved li')).toHaveCount(1);
  await page.locator('#recoverDemo').click();
  await page.locator('#saveSample').click();
  await expect(page.locator('#fileStatus')).toHaveText('3 pages');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#writeClass').click(),
  ]);
  const data = await readFile(await download.path());
  const index = JSON.parse(data.subarray(12, 12 + data.readUInt32LE(4)).toString());
  expect(index.pages).toHaveLength(3);
  expect(index.current).toBe(1);
  await expect(page.locator('#saved li')).toHaveCount(1);
  await page.locator('#recoverDemo').click();
  await page.locator('#addSample').click();
  await expect(page.locator('#recoverDemo')).toBeHidden();
  await expect(page.locator('#reviewTitle')).toHaveText('3 / 4');
  expect((await page.locator('#saved img').first().getAttribute('src')) === first).toBe(true);
  await expect.poll(async () => Math.max(...(await pixel(page, 0.1, 0.1)))).toBeLessThan(55);
  await page.locator('#question').click();
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await page.keyboard.press('Control+k');
  await expect(page.locator('#tool-recoverDemo')).toHaveCount(0);
});
test('an untouched quiz never gets mixed into the teacher’s lesson', async ({ page }) => {
  await lesson(page);
  await page.locator('#revealNext').click();
  await page.locator('#videoFile').setInputFiles('public/icon-192.png');
  await expect(page.locator('#reviewTitle')).toHaveText('1 / 1');
  await expect(page.locator('#recoverDemo')).toBeHidden();
  await page.keyboard.press('Control+k');
  await expect(page.locator('#tool-recoverDemo')).toHaveCount(0);
});
test('edited samples remain available on a full offline desk and are forgotten at the end', async ({
  page,
}) => {
  await lesson(page, true);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('#arrange').click();
  await page.locator('#arrangeGrid').click();
  await expect(page.locator('#reviewTitle')).toHaveText('3 / 4');
  const image = await readFile('public/icon-192.png');
  await page
    .locator('#videoFile')
    .setInputFiles(
      Array.from({ length: 80 }, (_, i) => ({
        name: i + '.png',
        mimeType: 'image/png',
        buffer: image,
      })),
    );
  await expect(page.locator('#saved li')).toHaveCount(80, { timeout: 12000 });
  await page.keyboard.press('Control+k');
  await page.locator('#findTool').fill('recover');
  await page.keyboard.press('Enter');
  await page.locator('#addSample').click();
  await expect(page.locator('#sampleStatus')).toContainText('No room');
  await expect(page.locator('#saved li')).toHaveCount(80);
  await page.locator('#saveSample').click();
  await expect(page.locator('#fileStatus')).toHaveText('4 pages');
  await page.keyboard.press('Escape');
  await page.locator('#returnLive').click();
  await expect(page.locator('dialog[open]')).toContainText('edited sample');
  await page.locator('#ok').click();
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  expect(await protectsEdits(page)).toBe(false);
  await expect(page.locator('#recoverDemo')).toBeHidden();
});

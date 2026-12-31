import jsQR from 'jsqr';
import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import { PDFDocument, PDFRawStream, PDFName } from 'pdf-lib';

function sheet(name = 'example.png', width = 800, height = 500) {
  const image = new PNG({ width, height });
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const answer = x > width * 0.53 && x < width * 0.87 && y > height * 0.43 && y < height * 0.77;
      const nameBlock = x < width * 0.2 && y < height * 0.2;
      image.data.set(
        answer ? [24, 67, 166, 255] : nameBlock ? [12, 153, 116, 255] : [255, 255, 255, 255],
        offset,
      );
    }
  return { name, mimeType: 'image/png', buffer: PNG.sync.write(image) };
}
async function setup(page: Page, example = false) {
  await page.goto('./?lang=en#demo');
  await expect(page.locator('#flip')).toBeEnabled();
  if (!example) await load(page);
}
async function load(page: Page) {
  await page.locator('#videoFile').setInputFiles(sheet());
  await expect(page.locator('#review')).toBeVisible();
  await expect
    .poll(() => pixel(page, 0.7, 0.6))
    .toEqual([24, 67, 166].map((v) => expect.closeTo(v, -1)));
}
async function spot(page: Page, x: number, y: number) {
  return page.locator('#review').evaluate(
    (c: HTMLCanvasElement, [x, y]) => {
      const rect = c.getBoundingClientRect();
      const scale = Math.min(rect.width / c.width, rect.height / c.height);
      return [
        rect.left + rect.width / 2 + (x - 0.5) * scale * c.width,
        rect.top + rect.height / 2 + (y - 0.5) * scale * c.height,
      ] as [number, number];
    },
    [x, y],
  );
}
async function drag(page: Page, x: number, y: number, x2: number, y2: number) {
  await page.mouse.move(...(await spot(page, x, y)));
  await page.mouse.down();
  await page.mouse.move(...(await spot(page, x2, y2)), { steps: 10 });
  await page.mouse.up();
}
async function pixel(page: Page, x: number, y: number, selector = '#review') {
  return page.locator(selector).evaluate(
    (c: HTMLCanvasElement, [x, y]) =>
      Array.from(
        c
          .getContext('2d')!
          .getImageData(c.width * x, c.height * y, 1, 1)
          .data.slice(0, 3),
      ),
    [x, y],
  );
}
async function clickTool(page: Page, id: string) {
  if (!(await page.locator('#' + id).isVisible())) await page.locator('#toolsToggle').click();
  await page.locator('#' + id).click();
}
async function downloaded(page: Page, id: string) {
  const download = page.waitForEvent('download');
  await page.locator('#' + id).click();
  const file = await download;
  return { data: await readFile(await file.path()), name: file.suggestedFilename() };
}
async function pixels(page: Page, file: Buffer) {
  let data = file;
  if (file.subarray(0, 4).toString() === '%PDF') {
    const pdf = await PDFDocument.load(file);
    expect(pdf.getPageCount()).toBe(1);
    const images = pdf.context
      .enumerateIndirectObjects()
      .flatMap(([, obj]) =>
        obj instanceof PDFRawStream && obj.dict.get(PDFName.of('Subtype'))?.toString() === '/Image'
          ? [obj.getContents()]
          : [],
      );
    expect(images).toHaveLength(1);
    data = Buffer.from(images[0]);
  }
  return page.evaluate(async (content) => {
    const bitmap = await createImageBitmap(
      new Blob([Uint8Array.from(atob(content), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }),
    );
    const c = document.createElement('canvas');
    c.width = bitmap.width;
    c.height = bitmap.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const read = (x: number, y: number) =>
      Array.from(ctx.getImageData(x * c.width, y * c.height, 1, 1).data.slice(0, 3));
    return { name: read(0.1, 0.12), pen: read(0.35, 0.3), answer: read(0.7, 0.6) };
  }, data.toString('base64'));
}
test('revealing answers never changes a practice export. Name masks win in all editions', async ({
  page,
}) => {
  await setup(page);
  await clickTool(page, 'question');
  await expect(page.locator('#progress')).toBeHidden();
  await drag(page, 0.5, 0.4, 0.9, 0.8);
  await expect(page.locator('#progress')).toHaveText('0 / 1');
  const closed = await page.locator('#saved img').getAttribute('src');
  await page.locator('#revealNext').click();
  await expect(page.locator('#progress')).toHaveText('1 / 1');
  expect((await pixel(page, 0.7, 0.6))[2]).toBeGreaterThan(150);
  expect(await page.locator('#saved img').getAttribute('src')).toBe(closed);
  await clickTool(page, 'draw');
  await page.locator('#weight').click();
  await drag(page, 0.18, 0.3, 0.5, 0.3);
  await page.locator('#redact').click();
  await drag(page, 0.01, 0.01, 0.22, 0.22);
  await expect(page.locator('#unmask')).toBeEnabled();
  const single = await downloaded(page, 'single');
  expect(single.name).toContain('practice');
  const exercise = await pixels(page, single.data);
  expect(Math.max(...exercise.name)).toBeLessThan(52);
  expect(Math.min(...exercise.answer)).toBeGreaterThan(227);
  expect(Math.min(...exercise.pen)).toBeGreaterThan(236);
  await page.locator('#export').click();
  await expect(page.locator('[value=practice]')).toBeChecked();
  expect(await pixels(page, (await downloaded(page, 'download')).data)).toEqual(exercise);
  await page.locator('[value=lesson]').check();
  const teacher = await downloaded(page, 'download');
  expect(teacher.name).toContain('lesson');
  const lesson = await pixels(page, teacher.data);
  expect(Math.max(...lesson.name)).toBeLessThan(52);
  expect(lesson.pen[0] - lesson.pen[1]).toBeGreaterThan(92);
  expect(lesson.answer[2] - lesson.answer[0]).toBeGreaterThan(105);
  await page.locator('[value=clean]').check();
  const plain = await pixels(page, (await downloaded(page, 'download')).data);
  expect(Math.max(...plain.name)).toBeLessThan(52);
  expect(Math.min(...plain.pen)).toBeGreaterThan(227);
  expect(plain.answer[2]).toBeGreaterThan(151);
  await page.locator('[value=jpg]').check();
  for (const value of ['practice', 'lesson', 'practice'])
    await page.locator('[value=' + value + ']').check();
  const jpg = await downloaded(page, 'download');
  expect(jpg.name).toMatch(/practice-1-steps\.jpg$/);
  const result = await pixels(page, jpg.data);
  expect(Math.max(...result.name)).toBeLessThan(52);
  expect(Math.min(...result.answer)).toBeGreaterThan(227);
  expect(Math.min(...result.pen)).toBeGreaterThan(226);
});

test('an example becomes a three-step quiz, including on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await setup(page, true);
  await clickTool(page, 'question');
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await expect(page.locator('#saved li')).toHaveCount(2);
  await expect(page.locator('#remove')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await expect.poll(() => pixel(page, 0.63, 0.5)).toEqual([255, 232, 149]);
  await page.mouse.click(...(await spot(page, 0.65, 0.51)));
  await expect(page.locator('#progress')).toHaveText('1 / 3');
  await page.locator('#resetAnswers').click();
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await page.locator('#sideBySide').click();
  await expect(page.locator('#reference')).toBeVisible();
  await expect(page.locator('#latestCaption')).toHaveText('Page 1');
  await expect(page.locator('#surface')).toBeHidden();
  await page.locator('#exitProject').click();
  await page.locator('#undoNote').click();
  await expect(page.locator('#progress')).toBeHidden();
  await page.locator('#redoNote').click();
  await expect(page.locator('#progress')).toHaveText('0 / 3');
});
test('laser trail is temporary on a live desk and never changes the source or the book', async ({
  page,
}) => {
  await setup(page, true);
  const source = () =>
    page.locator('#surface').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const before = await source();
  await page.keyboard.press('l');
  const at = await page.locator('#surface').boundingBox();
  await page.mouse.move(at!.x + 90, at!.y + 40);
  await page.mouse.down();
  await page.mouse.move(at!.x + 190, at!.y + 130, { steps: 15 });
  await expect(page.locator('#beam')).toBeVisible();
  await expect(page.locator('#beam path').first()).toHaveAttribute('d', /M.*L/);
  expect(before === (await source())).toBe(true);
  await page.mouse.up();
  await expect(page.locator('#beam')).toBeHidden();
  await expect(page.locator('#saved li')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('#teachShelf')).toBeHidden();
});

test('pens, arrow, eraser and undo work independently on imported pages', async ({ page }) => {
  await setup(page, true);
  await page
    .locator('#videoFile')
    .setInputFiles([sheet('first.png', 400, 640), sheet('second.png')]);
  await expect(page.locator('#saved li')).toHaveCount(2);
  await expect(page.locator('#reviewTitle')).toHaveText('2 / 2');
  await page.keyboard.press('p');
  await page.locator('#arrow').click();
  await drag(page, 0.2, 0.3, 0.8, 0.3);
  expect((await pixel(page, 0.41, 0.3))[1]).toBeLessThan(120);
  await page.locator('#eraser').click();
  await page.mouse.click(...(await spot(page, 0.41, 0.3)));
  expect((await pixel(page, 0.41, 0.3))[1]).toBeGreaterThan(213);
  await page.keyboard.press('Control+z');
  expect((await pixel(page, 0.41, 0.3))[1]).toBeLessThan(120);
  await page.keyboard.press('Control+Shift+z');
  expect((await pixel(page, 0.41, 0.3))[1]).toBeGreaterThan(213);
  await page.locator('#highlight').click();
  await page.keyboard.down('Shift');
  await drag(page, 0.2, 0.3, 0.85, 0.32);
  await page.keyboard.up('Shift');
  expect((await pixel(page, 0.5, 0.3))[2]).toBeLessThan(180);
  await page.locator('#prev').click();
  await expect(page.locator('#undoNote')).toBeDisabled();
  await expect.poll(async () => (await pixel(page, 0.5, 0.3))[2]).toBeGreaterThan(235);
  await page.locator('#sideBySide').click();
  await expect(page.locator('#latestCaption')).toHaveText('Page 2');
  await expect.poll(async () => (await pixel(page, 0.5, 0.3, '#reference'))[2]).toBeLessThan(180);
  await page.locator('#exitProject').click();
  await page.locator('#next').click();
  await expect.poll(async () => (await pixel(page, 0.5, 0.3))[2]).toBeLessThan(180);
  await page.locator('#returnLive').click();
  await page.locator('#ok').click();
  await expect(page.locator('#flip')).toBeEnabled();
  await expect(page.locator('#saved li')).toHaveCount(1);
});

test('the portable file can turn a pasted screenshot into an exercise without a request', async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  const requests: string[] = [];
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url());
  });
  await page.goto(pathToFileURL(resolve('portable/InkRewind.html')).href);
  await expect(page.locator('#flip')).toBeEnabled();
  await page.evaluate((content) => {
    const paste = new DataTransfer();
    paste.items.add(
      new File([Uint8Array.from(atob(content), (c) => c.charCodeAt(0))], 'private.png', {
        type: 'image/png',
      }),
    );
    document.body.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: paste, bubbles: true, cancelable: true }),
    );
  }, sheet().buffer.toString('base64'));
  await expect(page.locator('#review')).toBeVisible();
  await page.keyboard.press('q');
  await drag(page, 0.51, 0.39, 0.9, 0.85);
  await page.locator('#export').click();
  await expect(page.locator('#choices input')).toHaveCount(1);
  await expect(page.locator('[value=practice]')).toBeChecked();
  expect(
    Math.min(...(await pixels(page, (await downloaded(page, 'download')).data)).answer),
  ).toBeGreaterThan(225);
  expect(requests).toEqual([]);
});

test('unsupported media cannot discard an existing lesson', async ({ page }) => {
  await setup(page);
  await page
    .locator('#videoFile')
    .setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await expect(page.locator('#toast')).toContainText('could not be read');
  await expect(page.locator('#saved li')).toHaveCount(1);
  await expect(page.locator('#review')).toBeVisible();
  await page.locator('#remove').click();
  await expect(page.locator('#emptyDesk')).toBeVisible();
  await expect(page.locator('#export')).toBeDisabled();
  await load(page);
});

test('a shared quiz opens three covered worksheets and never includes the caller’s query', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./?lang=zh&student=private#quiz');
  await expect(page.locator('#saved li')).toHaveCount(3);
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await expect(page.locator('#reviewTitle')).toHaveText('2 / 3');
  await page.locator('#invite').click();
  const clean = 'https://a842869143-source.github.io/inkrewind/?lang=zh';
  for (const kind of ['quiz', 'demo', 'drill', 'cards']) {
    await page.locator('input[value="' + kind + '"]').check();
    await expect(page.locator('#cleanLink')).toHaveValue(clean + '#' + kind);
    const qr = PNG.sync.read(await page.locator('#shareCode canvas').screenshot());
    expect(jsQR(new Uint8ClampedArray(qr.data), qr.width, qr.height)?.data).toBe(
      clean + '#' + kind,
    );
  }
  await page.keyboard.press('Escape');
  await page.locator('#export').click();
  await expect(page.locator('#download')).toBeInViewport({ ratio: 1 });
  const pdf = await PDFDocument.load((await downloaded(page, 'download')).data);
  expect(pdf.getPageCount()).toBe(3);
});

test('pinning a live frame keeps capturing and never paints over the feed', async ({ page }) => {
  await setup(page, true);
  await page.locator('#camera').click();
  await expect(page.locator('#capture')).toBeEnabled();
  await clickTool(page, 'draw');
  await expect(page.locator('#review')).toBeVisible();
  await expect(page.locator('#stillLive')).toBeVisible();
  const time = await page.locator('#clock').textContent();
  await drag(page, 0.22, 0.5, 0.77, 0.5);
  await expect(page.locator('#undoNote')).toBeEnabled();
  const marked = () => page.locator('#review').evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const frozen = await marked();
  await expect(page.locator('#clock')).not.toHaveText(time!);
  expect(frozen === (await marked())).toBe(true);
  await page.locator('#returnLive').click();
  await expect(page.locator('#surface')).toBeVisible();
  await expect(page.locator('#teachShelf')).toBeHidden();
  await page.locator('#stop').click();
});

test('a drag across a covered answer cannot reveal it and a portrait mask stays aligned in presentation', async ({
  page,
}) => {
  await setup(page, true);
  await page.locator('#videoFile').setInputFiles(sheet('vertical.png', 600, 1000));
  await expect(page.locator('#review')).toBeVisible();
  await page.locator('#redact').click();
  await drag(page, 0.01, 0.01, 0.25, 0.23);
  await expect(page.locator('#unmask')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('#redact')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#project').click();
  await page.keyboard.press('q');
  await drag(page, 0.5, 0.4, 0.9, 0.8);
  await expect(page.locator('#progress')).toHaveText('0 / 1');
  await drag(page, 0.62, 0.58, 0.62, 0.1);
  await expect(page.locator('#progress')).toHaveText('0 / 1');
  await page.mouse.click(...(await spot(page, 0.65, 0.59)));
  await expect(page.locator('#progress')).toHaveText('1 / 1');
  await page.locator('#resetAnswers').click();
  await page.locator('#exitProject').click();
  const data = await pixels(page, (await downloaded(page, 'single')).data);
  expect(Math.max(...data.name)).toBeLessThan(52);
  expect(Math.min(...data.answer)).toBeGreaterThan(227);
});

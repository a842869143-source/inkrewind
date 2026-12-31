import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';

const portable = pathToFileURL(resolve('portable/InkRewind.html')).href;

// Blue ink is reserved for answers. Inspect a region rather than matching a
// specific glyph, since handwriting and CJK fallback fonts vary by platform.
function blue(page: Page, selector: string, x = 780, width = 550) {
  return page.locator(selector).evaluate(
    (sheet: HTMLCanvasElement, [x, width]) => {
      const pixels = sheet.getContext('2d')!.getImageData(x, 248, width, 103).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 2] - pixels[i] > 85) count++;
      return count;
    },
    [x, width],
  );
}

test('an offline sample needs no camera or clipboard access and travels as an editable lesson', async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  const requests: string[] = [];
  context.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url());
  });
  await context.addInitScript(() => {
    const deny = async () => {
      document.documentElement.dataset.askedForAccess = 'true';
      throw new Error('Sample should not request permissions');
    };
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = deny;
    if (navigator.clipboard) {
      navigator.clipboard.read = deny;
      navigator.clipboard.readText = deny;
    }
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(portable + '?lang=zh#cards');
  await expect(page.getByRole('dialog', { name: '粘贴制卡' })).toBeVisible();
  await expect(page.locator('#cardCreate')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#cardIndex')).toHaveText('1 / 2');
  const title = await page.locator('#cardTitle').inputValue();
  expect(title).toBeTruthy();
  await expect(page.locator('#cardPeek')).not.toBeChecked();
  expect(await blue(page, '#cardPreview')).toBe(0);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(page.locator('#cardCreate')).toBeInViewport({ ratio: 1 });
  await page.locator('#cardPeek').check();
  expect(await blue(page, '#cardPreview')).toBeGreaterThan(20);
  await page.locator('#cardCreate').click();
  await expect(page.locator('#reviewTitle')).toHaveText('1 / 2', { timeout: 15_000 });
  await expect(page.locator('#progress')).toHaveText('0 / 4');
  await expect(page.locator('#recallCount')).toContainText('8');
  await page.keyboard.press('PageDown');
  await expect(page.locator('#progress')).toHaveText('1 / 4');
  await page.keyboard.press('Control+s');
  await expect(page.locator('#className')).toHaveValue(title);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#writeClass').click(),
  ]);
  const reader = await context.newPage();
  await reader.goto(portable + '?lang=en#demo');
  await expect(reader.locator('#flip')).toBeEnabled();
  await reader.locator('#videoFile').setInputFiles({
    name: file.suggestedFilename(),
    mimeType: 'application/octet-stream',
    buffer: await readFile(await file.path()),
  });
  await expect(reader.locator('#readName')).toHaveText(title);
  await reader.locator('#openClass').click();
  await expect(reader.locator('#reviewTitle')).toHaveText('1 / 2');
  await reader.keyboard.press('q');
  await expect(reader.locator('#progress')).toHaveText('0 / 4');
  await reader.locator('#next').click();
  await expect(reader.locator('#reviewTitle')).toHaveText('2 / 2');
  await expect(reader.locator('#progress')).toHaveText('0 / 4');
  await expect.poll(() => blue(reader, '#review')).toBe(0);
  await reader.keyboard.press('PageDown');
  await expect.poll(() => blue(reader, '#review')).toBeGreaterThan(20);
  for (const tab of [page, reader])
    await expect(tab.locator('html')).not.toHaveAttribute('data-asked-for-access', 'true');
  expect(requests).toEqual([]);
});

test('pasted pairs reverse in the preview, become covered questions and export only a missed page', async ({
  page,
}) => {
  await page.goto('./?lang=en#demo');
  await expect(page.locator('#flip')).toBeEnabled();
  await page.keyboard.press('t');
  const entries = page.locator('#cardPairs'),
    create = page.locator('#cardCreate');
  await expect(entries).toBeFocused();
  await expect(create).toBeDisabled();
  await page.locator('#cardTitle').fill('Across town');
  for (const [input, error] of [
    ['left | west\n\nmissing answer', /line 3/i],
    ['left\twest\textra', /line 1/i],
    ['left | ' + 'a'.repeat(49), /48/],
    ['x\ty\n'.repeat(321), /320/],
  ] as const) {
    await entries.fill(input);
    await expect(page.locator('#cardStatus')).toHaveText(error);
    await expect(entries).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#cardPreview')).toBeHidden();
    await expect(create).toBeDisabled();
  }
  // Insert text directly, without reading or changing a user's clipboard.
  await entries.fill(
    'I\tAcross from the station\n|x|\tAbsolute value\nEast｜West\nNorth | South\nPark\tLibrary',
  );
  await expect(page.locator('#cardStatus')).toContainText('5 prompts');
  await expect(entries).toHaveAttribute('aria-invalid', 'false');
  await expect(page.locator('#cardBack')).toBeDisabled();
  await page.locator('#cardPeek').check();
  expect(await blue(page, '#cardPreview', 850, 460)).toBeGreaterThan(100);
  await page.locator('#cardReverse').check();
  expect(await blue(page, '#cardPreview', 850, 460)).toBe(0);
  expect(await blue(page, '#cardPreview', 780, 70)).toBeGreaterThan(20);
  await page.locator('#cardForward').click();
  await expect(page.locator('#cardIndex')).toHaveText('2 / 2');
  await expect(page.locator('#cardForward')).toBeDisabled();
  await expect(page.locator('#cardBack')).toBeFocused();
  expect(await blue(page, '#cardPreview', 850, 460)).toBeGreaterThan(20);
  await page.locator('#cardBack').click();
  await expect(page.locator('#cardIndex')).toHaveText('1 / 2');
  await expect(page.locator('#cardForward')).toBeFocused();
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('#classTitle')).toHaveText('Across town');
  await expect(page.locator('#reviewTitle')).toHaveText('1 / 2');
  await expect(page.locator('#progress')).toHaveText('0 / 4');
  await expect.poll(() => blue(page, '#review')).toBe(0);
  await page.locator('#revealNext').click();
  await expect.poll(() => blue(page, '#review', 780, 70)).toBeGreaterThan(20);
  expect(await blue(page, '#review', 850, 460)).toBe(0);
  await page.locator('#next').click();
  await expect(page.locator('#progress')).toHaveText('0 / 1');
  await page.keyboard.press('d');
  await expect(page.locator('#recallCounter')).toHaveText('1 / 5');
  await expect(page.locator('#recallTarget')).toHaveText('Page 2 · Box 1');
  for (let i = 0; i < 5; i++) {
    await page.locator('#recallReveal').click();
    await page.locator(i ? '#recallGot' : '#recallAgain').click();
  }
  await page.locator('#recallExport').click();
  await expect(page.locator('#outRange')).toHaveValue('2');
  await expect(page.locator('[name=edition][value=practice]')).toBeChecked();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#download').click(),
  ]);
  const pdf = await PDFDocument.load(await readFile(await download.path()));
  expect(pdf.getPageCount()).toBe(1);
  const images = pdf.context
    .enumerateIndirectObjects()
    .flatMap(([, obj]) =>
      obj instanceof PDFRawStream && obj.dict.get(PDFName.of('Subtype'))?.toString() === '/Image'
        ? [obj.getContents()]
        : [],
    );
  expect(images).toHaveLength(1);
  // A white overlay in front of an unredacted image would fail this check.
  const exposed = await page.evaluate(async (encoded) => {
    const image = await createImageBitmap(
      new Blob([Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }),
    );
    const c = document.createElement('canvas');
    c.width = image.width;
    c.height = image.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    image.close();
    const data = ctx.getImageData(780, 248, 550, 103).data;
    let blue = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 2] - data[i] > 85) blue++;
    return { width: c.width, height: c.height, blue };
  }, Buffer.from(images[0]).toString('base64'));
  expect(exposed).toEqual({ width: 1440, height: 900, blue: 0 });
});

test('a cancelled or failed multi-page card job cannot partially replace a lesson', async ({
  page,
}) => {
  await page.goto('./?lang=en#demo');
  await expect(page.locator('#flip')).toBeEnabled();
  await page.keyboard.press('n');
  await page.locator('#sheet-blank').click();
  await expect(page.locator('#reviewTitle')).toHaveText('1 / 1');
  await page.keyboard.press('t');
  const pairs = page.locator('#cardPairs');
  await pairs.fill('word\tanswer\n'.repeat(320));
  await expect(page.locator('#cardStatus')).toContainText('Not enough room');
  await expect(page.locator('#cardCreate')).toBeDisabled();
  await pairs.fill('word\tanswer\n'.repeat(5));
  // Hold the second page until the dialog has been dismissed or fail it.
  // An explicit barrier avoids depending on JPEG encoding speed.
  for (const fail of [false, true]) {
    await page.evaluate((fail) => {
      const encode = HTMLCanvasElement.prototype.toBlob;
      let count = 0;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        if (++count !== 2) return encode.call(this, callback, type, quality);
        HTMLCanvasElement.prototype.toBlob = encode;
        if (fail) return callback(null);
        encode.call(
          this,
          (blob) => {
            window.addEventListener('finish-card-test', () => callback(blob), { once: true });
            document.documentElement.dataset.secondPending = 'true';
          },
          type,
          quality,
        );
      };
    }, fail);
    await page.locator('#cardCreate').click();
    if (!fail) {
      await expect(page.locator('html')).toHaveAttribute('data-second-pending', 'true');
      await expect(page.locator('#cardCreate')).toBeDisabled();
      await page.keyboard.press('Escape');
      await expect(page.locator('.cards-dialog')).toHaveCount(0);
      await page.keyboard.press('t');
      await expect(pairs).toHaveValue('');
      await pairs.fill('x|y\n'.repeat(5));
      await page.evaluate(() => window.dispatchEvent(new Event('finish-card-test')));
    } else {
      await expect(page.locator('#cardStatus')).toContainText('Could not create pages');
      await expect(page.locator('#cardCreate')).toBeEnabled();
    }
    await expect(page.locator('#saved li')).toHaveCount(1);
    await expect(page.locator('#reviewTitle')).toHaveText('1 / 1');
  }
  await page.locator('#cardCreate').click();
  await expect(page.locator('#reviewTitle')).toHaveText('2 / 3');
  await expect(page.locator('#recallCount')).toContainText('5');
});

test('a dropped UTF-8 CSV can skip its header without altering a lesson before confirmation', async ({
  page,
}) => {
  await page.goto('./?lang=en#quiz');
  await expect(page.locator('#progress')).toHaveText('0 / 3');
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.items.add(
      new File(
        ['\uFEFFTerm,Translation\r\n"first, second","一、二"\n"A\nB",two\nC,three\nD,four'],
        'private_name.csv',
        { type: 'text/csv' },
      ),
    );
    document.body.dispatchEvent(
      new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }),
    );
  });
  await expect(page.locator('#cardStatus')).toContainText('5 prompts on 2 pages');
  await expect(page.locator('#cardTitle')).toHaveValue('');
  await expect(page.locator('#cardPairs')).not.toHaveValue(/private_name/);
  await page.locator('#cardSkip').check();
  await expect(page.locator('#cardStatus')).toContainText('4 prompts on 1 page');
  await expect(page.locator('#saved li')).toHaveCount(3);
  await page.locator('#cardCreate').click();
  await expect(page.locator('#progress')).toHaveText('0 / 4');
  await expect(page.locator('#saved li')).toHaveCount(1);
  await page
    .locator('#videoFile')
    .setInputFiles({
      name: 'bad.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from([0xec, 0xff, 0xfd]),
    });
  await expect(page.locator('#toast')).toContainText('UTF-8');
  await expect(page.locator('#saved li')).toHaveCount(1);
  await page
    .locator('#videoFile')
    .setInputFiles({
      name: 'quiz.tsv',
      mimeType: 'text/tab-separated-values',
      buffer: Buffer.from('\uFEFFquestion\tanswer\nLeft\tWest', 'utf16le'),
    });
  await expect(page.locator('#cardStatus')).toContainText('2 prompts');
  await page.keyboard.press('Escape');
  await expect(page.locator('#progress')).toHaveText('0 / 4');
});
test('direct spreadsheet paste prefers private text preview even if the app also provided a screenshot', async ({
  page,
}) => {
  await page.goto('./?lang=zh#demo');
  await expect(page.locator('#tryQuiz')).toBeVisible();
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.setData('text/plain', '词组\t答案\ncat\t小猫\ndog\t小狗');
    transfer.items.add(new File(['unused'], 'table.png', { type: 'image/png' }));
    document.body.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
    );
  });
  await expect(page.locator('#cardStatus')).toContainText('3 题');
  await page.locator('#cardSkip').check();
  await expect(page.locator('#cardStatus')).toContainText('2 题');
  await expect(page.locator('#cardPeek')).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.locator('#tryQuiz')).toBeVisible();
  await expect(page.locator('#saved li')).toHaveCount(1);
});

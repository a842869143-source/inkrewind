import { test, expect, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { degrees, PDFDocument, PDFName, PDFString, rgb } from 'pdf-lib';

async function sheets() {
  const pdf = await PDFDocument.create();
  for (const [index, color] of [rgb(1, 0, 0), rgb(0, 1, 0), rgb(0, 0, 1)].entries()) {
    const sheet = pdf.addPage([480, 320]);
    sheet.drawRectangle({ width: 480, height: 320, color });
    sheet.drawText('Sheet ' + (index + 1), { x: 40, y: 40, size: 18 });
    if (index === 2) sheet.setRotation(degrees(90));
  }
  return { name: 'lesson.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

// Exercise a local CMap, without embedding any font or shipping a PDF fixture.
async function chineseSheet() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([300, 170]);
  const cid = pdf.context.register(
    pdf.context.obj({
      Type: 'Font',
      Subtype: 'CIDFontType0',
      BaseFont: 'STSong-Light',
      CIDSystemInfo: {
        Registry: PDFString.of('Adobe'),
        Ordering: PDFString.of('GB1'),
        Supplement: 4,
      },
    }),
  );
  const font = pdf.context.register(
    pdf.context.obj({
      Type: 'Font',
      Subtype: 'Type0',
      BaseFont: 'STSong-Light',
      Encoding: 'UniGB-UCS2-H',
      DescendantFonts: [cid],
    }),
  );
  page.node.setFontDictionary(PDFName.of('F1'), font);
  // 数学课堂
  const text = pdf.context.stream('BT /F1 38 Tf 20 60 Td <65705B668BFE5802> Tj ET');
  page.node.addContentStream(pdf.context.register(text));
  return {
    name: '数学课堂.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  };
}

// A blank sheet is valid. An unreadable photo on a later page must prevent
// the whole batch from being added, even when PDF.js can still paint a canvas.
async function damagedScan() {
  const pdf = await PDFDocument.create();
  pdf.addPage([240, 240]);
  const sheet = pdf.addPage([240, 240]);
  const photo = pdf.context.stream(Uint8Array.of(0, 1, 2, 3), {
    Type: 'XObject',
    Subtype: 'Image',
    ColorSpace: 'DeviceRGB',
    BitsPerComponent: 8,
    Height: 256,
    Width: 256,
    Filter: 'DCTDecode',
  });
  sheet.node.setXObject(PDFName.of('Im'), pdf.context.register(photo));
  const content = pdf.context.stream('q 240 0 0 240 0 0 cm /Im Do Q');
  sheet.node.addContentStream(pdf.context.register(content));
  return { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

async function thumbnails(page: Page) {
  return page.locator('#saved .page img').evaluateAll(async (images: HTMLImageElement[]) =>
    Promise.all(
      images.map(async (img) => {
        await img.decode();
        const ctx = document.createElement('canvas').getContext('2d')!;
        ctx.drawImage(img, 0, 0, 1, 1);
        const pixel = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3);
        return [pixel.indexOf(Math.max(...pixel)), img.naturalHeight > img.naturalWidth];
      }),
    ),
  );
}

test('PDF preview, custom order, overlapping ranges and rotation on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./?lang=zh#demo');
  await expect(page.locator('#saved li')).toHaveCount(1);
  await page.locator('#videoFile').setInputFiles(await sheets());
  await expect(page.locator('#pdfImage')).toBeVisible();
  await expect(page.locator('#pdfIndex')).toHaveText('1 / 3');
  await expect(page.locator('#pdfPrev')).toBeDisabled();
  await page.locator('#pdfNext').click();
  await expect(page.locator('#pdfIndex')).toHaveText('2 / 3');
  await page.locator('#pdfThis').click();
  const range = page.locator('#pdfRange');
  await expect(range).toHaveValue('2');
  await page.locator('#pdfAll').click();
  await expect(range).toHaveValue('1-3');
  await range.fill('1, 4');
  await expect(page.locator('#pdfAdd')).toBeDisabled();
  await expect(page.locator('#pdfResult')).toContainText('共 3 页');
  await range.fill('３，１-２、３');
  await expect(page.locator('#pdfAdd')).toContainText('导入 3 页');
  await page.locator('#pdfAdd').click();
  await expect(page.locator('#pdfForm')).toHaveCount(0);
  await expect(page.locator('#saved li')).toHaveCount(3);
  expect(await thumbnails(page)).toEqual([
    [2, true],
    [0, false],
    [1, false],
  ]);
  await expect.poll(() => page.workers().length).toBe(0);
});

test('corrupt input and cancelled rendering leave the current lesson intact', async ({ page }) => {
  await page.goto('./?lang=en');
  await expect(page.locator('#saved li')).toHaveCount(1);
  const picker = page.locator('#videoFile');
  const sample = await sheets();
  await picker.setInputFiles(sample);
  await page.locator('#pdfRange').fill('2');
  await page.locator('#pdfAdd').click();
  await expect(page.locator('#pdfForm')).toHaveCount(0);
  expect(await thumbnails(page)).toEqual([[1, false]]);
  await picker.setInputFiles({ ...sample, buffer: Buffer.from('%PDF-1.6\n%%EOF') });
  await expect(page.locator('#pdfLoad')).toContainText('Cannot read this PDF');
  await page.keyboard.press('Escape');
  await expect(page.locator('#pdfLoad')).toHaveCount(0);
  await picker.setInputFiles(await damagedScan());
  await expect(page.locator('#pdfImage')).toBeVisible();
  await page.locator('#pdfAdd').click();
  await expect(page.locator('#pdfResult')).toContainText('could not be decoded');
  await page.keyboard.press('Escape');
  await expect(page.locator('#pdfForm')).toHaveCount(0);
  expect(await thumbnails(page)).toEqual([[1, false]]);
  await picker.setInputFiles(sample);
  await expect(page.locator('#pdfImage')).toBeVisible();
  // Cancel in the same event loop turn, before even a fast machine can finish a page.
  const cancelled = await page.locator('#pdfAdd').evaluate((submit: HTMLButtonElement) => {
    submit.click();
    const cancel = document.querySelector<HTMLButtonElement>('#pdfCancel');
    if (!cancel || cancel.hidden) return false;
    cancel.click();
    return true;
  });
  expect(cancelled).toBe(true);
  await expect(page.locator('#pdfForm')).toHaveCount(0);
  await expect.poll(() => page.workers().length).toBe(0);
  expect(await thumbnails(page)).toEqual([[1, false]]);
});

test('the USB edition previews and imports Chinese text with no network', async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  const remote: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) remote.push(new URL(request.url()).origin);
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(resolve('portable/InkRewind.html')).href);
  await expect(page.locator('#saved li')).toHaveCount(1);
  await page.locator('#videoFile').setInputFiles(await chineseSheet());
  await expect(page.locator('#pdfName')).toHaveText('数学课堂.pdf');
  await expect(page.locator('#pdfImage')).toBeVisible();
  await page.locator('#pdfAdd').click();
  await expect(page.locator('#pdfForm')).toHaveCount(0);
  const ink = await page
    .locator('#saved .page img')
    .first()
    .evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const ctx = document.createElement('canvas').getContext('2d')!;
      ctx.drawImage(img, 0, 0, 240, 136);
      return ctx.getImageData(0, 0, 240, 136).data.filter((v) => v < 140).length;
    });
  // Whether the exact glyph shapes are available also depends on installed fonts.
  expect(ink).toBeGreaterThan(100);
  expect(remote).toEqual([]);
  expect(errors).toEqual([]);
});

import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFStream, PDFDict } from 'pdf-lib';
import { PNG } from 'pngjs';
import { planSheets } from '../../src/handouts.ts';

async function handout(page: Page) {
  await expect(page.locator('#download')).toBeEnabled({ timeout: 15000 });
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#download').click(),
  ]);
  const pdf = await PDFDocument.load(await readFile(await file.path()));
  const images = pdf.getPages().map((sheet) => {
    const objects = sheet.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
    return objects
      .entries()
      .map(([name]) => Buffer.from(objects.lookup(name, PDFStream).getContents()));
  });
  return { pdf, images, name: file.suggestedFilename() };
}

test('A4 printing shares page order, keeps original outputs, and rejects a partial bad range', async ({
  page,
}) => {
  await page.goto('./?lang=en#quiz');
  await expect(page.locator('#reviewTitle')).toHaveText('2 / 3');
  await page.locator('#export').click();
  const range = page.locator('#outRange');
  const original = await handout(page);
  expect(original.images.map((p) => p.length)).toEqual([1, 1, 1]);
  await range.fill('３，１至２、３');
  await range.press('Enter');
  await expect(range).toHaveValue('3, 1-2');
  await page.locator('[name=layout][value=two]').check();
  await expect(page.locator('#outIndex')).toHaveText('1 / 2');
  await page.locator('#outNext').click();
  await expect(page.locator('#outIndex')).toHaveText('2 / 2');
  const pairs = await handout(page);
  expect(pairs.name).toMatch(/practice-3-a4-two\.pdf$/);
  expect(pairs.images.map((p) => p.length)).toEqual([2, 1]);
  expect(pairs.pdf.getPage(0).getSize()).toEqual({ width: 595.28, height: 841.89 });
  const expected = [2, 0, 1].map((i) => original.images[i][0]);
  expect(pairs.images.flat().every((data, i) => data.equals(expected[i]))).toBe(true);
  await page.locator('[name=layout][value=notes]').check();
  const notes = await handout(page);
  expect(notes.images.map((p) => p.length)).toEqual([3]);
  expect(notes.images[0].every((data, i) => data.equals(expected[i]))).toBe(true);
  await range.fill('1, 2-4');
  await expect(page.locator('#download')).toBeDisabled();
  await expect(page.locator('#handoutPreview')).toBeHidden();
  await expect(range).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#choices input:checked')).toHaveCount(0);
  await page.locator('#outCurrent').click();
  await expect(range).toHaveValue('2');
  const single = await handout(page);
  expect(single.images[0][0].equals(original.images[1][0])).toBe(true);
  await page.locator('[name=format][value=jpg]').check();
  await expect(page.locator('#handoutLayouts')).toBeHidden();
  await expect(page.locator('#outStatus')).toContainText('1 selected · JPG');
});

async function drag(page: Page, start: number[], end: number[]) {
  const [a, b] = await page.locator('#review').evaluate(
    (c: HTMLCanvasElement, points) => {
      const r = c.getBoundingClientRect();
      const s = Math.min(r.width / c.width, r.height / c.height);
      return points.map(([x, y]) => [
        r.x + r.width / 2 + (x - 0.5) * s * c.width,
        r.y + r.height / 2 + (y - 0.5) * s * c.height,
      ]);
    },
    [start, end],
  );
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  await page.mouse.move(b[0], b[1], { steps: 6 });
  await page.mouse.up();
}

test('A4 proofs and embedded JPEGs flatten name masks and never expose revealed practice answers', async ({
  page,
}) => {
  const source = new PNG({ width: 800, height: 600 });
  for (let i = 0; i < source.data.length; i += 4) source.data.set([20, 50, 170, 255], i);
  await page.goto('./?lang=en');
  await expect(page.locator('#flip')).toBeEnabled();
  await page.locator('#videoFile').setInputFiles({
    name: 'worksheet.png',
    mimeType: 'image/png',
    buffer: PNG.sync.write(source),
  });
  await expect(page.locator('#review')).toBeVisible();
  await page.locator('#question').click();
  await drag(page, [0.35, 0.38], [0.75, 0.7]);
  await page.locator('#revealNext').click();
  await expect(page.locator('#progress')).toHaveText('1 / 1');
  await page.locator('#redact').click();
  await drag(page, [0.08, 0.06], [0.25, 0.2]);
  await expect(page.locator('#unmask')).toBeEnabled();
  await page.locator('#export').click();
  await page.locator('[name=layout][value=notes]').check();
  const [plan] = planSheets([source], [0], 'notes');
  for (const value of ['clean', 'practice']) {
    await page.locator('[name=edition][value=' + value + ']').check();
    const out = await handout(page);
    expect(out.images.flat()).toHaveLength(1);
    await expect(page.locator('#handoutPreview')).toBeVisible();
    const samples = await page.locator('#handoutPreview').evaluate(
      async (preview: HTMLCanvasElement, { base64, sheet }) => {
        const bmp = await createImageBitmap(
          new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }),
        );
        const image = document.createElement('canvas');
        image.width = bmp.width;
        image.height = bmp.height;
        image.getContext('2d')!.drawImage(bmp, 0, 0);
        bmp.close();
        const cell = sheet.images[0];
        const read = (x: number, y: number) => [
          image.getContext('2d')!.getImageData(x * image.width, y * image.height, 1, 1).data[0],
          preview
            .getContext('2d')!
            .getImageData(
              ((cell.x + x * cell.width) * preview.width) / sheet.width,
              ((cell.y + y * cell.height) * preview.height) / sheet.height,
              1,
              1,
            ).data[0],
        ];
        return { name: read(0.15, 0.12), answer: read(0.55, 0.54) };
      },
      { base64: out.images[0][0].toString('base64'), sheet: plan },
    );
    expect(Math.max(...samples.name)).toBeLessThan(30);
    if (value === 'practice') expect(Math.min(...samples.answer)).toBeGreaterThan(235);
    else expect(Math.max(...samples.answer)).toBeLessThan(30);
  }
});

test('small dark screens can preview and change an A4 handout without losing the primary action', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem('inkrewind-theme', 'dark'));
  await page.goto('./?lang=zh#quiz');
  await expect(page.locator('#saved li')).toHaveCount(3);
  await page.locator('#export').click();
  await page.locator('[name=layout][value=two]').check();
  await page.locator('#outPreviewToggle').click();
  await expect(page.locator('#handoutPreview')).toBeVisible();
  await page.locator('#outNext').click();
  await expect(page.locator('#outIndex')).toHaveText('2 / 2');
  await expect(page.locator('#download')).toBeInViewport({ ratio: 1 });
  await page.locator('#outPreviewToggle').click();
  await expect(page.locator('#outRange')).toBeVisible();
  await expect(page.locator('[name=layout][value=two]')).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.locator('.export-dialog')).toHaveCount(0);
});

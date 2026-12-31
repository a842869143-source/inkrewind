import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PNG } from 'pngjs';

async function sheet(page: Page, count = 1, lang = 'en') {
  await page.goto('./?lang=' + lang + '#demo');
  await expect(page.locator('#flip')).toBeEnabled();
  const picture = new PNG({ width: 800, height: 500 });
  picture.data.fill(255);
  const buffer = PNG.sync.write(picture);
  await page.locator('#videoFile').setInputFiles(
    Array.from({ length: count }, (_, i) => ({
      name: 'paper' + i + '.png',
      mimeType: 'image/png',
      buffer,
    })),
  );
  await expect(page.locator('#reviewTitle')).toHaveText(count + ' / ' + count);
  await expect.poll(() => pixel(page)).toEqual([255, 255, 255]);
}

async function pixel(page: Page, selector = '#review') {
  return page
    .locator(selector)
    .evaluate((c: HTMLCanvasElement) =>
      Array.from(c.getContext('2d')!.getImageData(288, 100, 1, 1).data.slice(0, 3)),
    );
}

async function spot(page: Page, x: number, y: number) {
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

async function dragStart(page: Page) {
  await page.mouse.move(...(await spot(page, 0.2, 0.2)));
  await page.mouse.down();
  await page.mouse.move(...(await spot(page, 0.52, 0.45)), { steps: 4 });
}

async function save(page: Page) {
  await page.keyboard.press('Control+s');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#writeClass').click(),
  ]);
  const buffer = await readFile(await download.path());
  const index = JSON.parse(buffer.subarray(12, 12 + buffer.readUInt32LE(4)).toString('utf8'));
  expect(index.version).toBe(1);
  return {
    file: { name: 'geometry.inkrewind', mimeType: 'application/octet-stream', buffer },
    marks: index.pages[0].marks,
  };
}

test('a constrained outline saves as a single colored v1 pen stroke and is still erasable', async ({
  page,
  context,
}) => {
  await sheet(page);
  await page.keyboard.press('g');
  await expect(page.locator('#shape-line')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#shape-rectangle')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#shapeToggle')).toBeFocused();
  await page.locator('#color1').click();
  await page.locator('#weight').click();
  await page.keyboard.down('Shift');
  await dragStart(page);
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect.poll(() => pixel(page)).toEqual([21, 91, 190]);
  await page.keyboard.press('Control+z');
  await expect(page.locator('#undoNote')).toBeDisabled();
  expect(await pixel(page)).toEqual([255, 255, 255]);
  await page.keyboard.press('Control+Shift+z');
  const { marks, file } = await save(page);
  expect(marks).toHaveLength(1);
  expect(marks[0]).toMatchObject({
    kind: 'pen',
    color: '#155bbe',
    width: expect.closeTo(((6.5 * 500) / 900) * 1.8),
  });
  const points = marks[0].points;
  expect(points[3].x - points[0].x).toBeCloseTo(points[3].y - points[0].y);
  const reopened = await context.newPage();
  await reopened.goto('./?lang=en#demo');
  await expect(reopened.locator('#flip')).toBeEnabled();
  await reopened.locator('#videoFile').setInputFiles(file);
  await reopened.locator('#openClass').click();
  await expect.poll(() => pixel(reopened)).toEqual([21, 91, 190]);
  await reopened.keyboard.press('p');
  await reopened.locator('#eraser').click();
  await reopened.mouse.click(...(await spot(reopened, 0.36, 0.2)));
  await expect.poll(() => pixel(reopened)).toEqual([255, 255, 255]);
  await reopened.close();
});

test('dismissals, page turns and tool changes never commit an unfinished shape', async ({
  page,
}) => {
  await sheet(page, 2);
  await page.keyboard.press('g');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#shape-triangle')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#shapeMenu')).toBeHidden();
  await expect(page.locator('#pen')).toBeVisible();
  await page.locator('#shapeToggle').click();
  await page.mouse.click(...(await spot(page, 0.8, 0.1)));
  await expect(page.locator('#shapeMenu')).toBeHidden();
  await expect(page.locator('#undoNote')).toBeDisabled();
  await page.keyboard.press('g');
  await page.locator('#shape-triangle').click();
  await page.mouse.click(...(await spot(page, 0.5, 0.2)));
  await expect(page.locator('#undoNote')).toBeDisabled();

  await dragStart(page);
  await page.keyboard.press('ArrowLeft');
  await page.mouse.up();
  await expect(page.locator('#reviewTitle')).toHaveText('1 / 2');
  await expect(page.locator('#undoNote')).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#undoNote')).toBeDisabled();
  await expect.poll(() => pixel(page)).toEqual([255, 255, 255]);
  await dragStart(page);
  await page.keyboard.press('g');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.mouse.up();
  await expect(page.locator('#shape-circle')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#undoNote')).toBeDisabled();
  for (const id of ['pen', 'highlight', 'arrow', 'eraser']) {
    await page.locator('#' + id).click();
    await expect(page.locator('#' + id)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#shapeToggle')).toHaveAttribute('aria-pressed', 'false');
  }
});

test('the geometry command projects ink while the teacher can freeze it for the class', async ({
  page,
}) => {
  await sheet(page);
  await page.keyboard.press('Control+k');
  await page.locator('#findTool').fill('triangle');
  await expect(page.locator('#tool-geometry')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await page.locator('#shape-rectangle').click();
  const [student] = await Promise.all([
    page.waitForEvent('popup'),
    page.locator('#audience').click(),
  ]);
  await page.bringToFront();
  await page.locator('#castToggle').click();
  await expect(student.locator('#studentPage')).toBeVisible();
  await dragStart(page);
  await page.mouse.up();
  await expect.poll(() => pixel(student, '#studentPage')).toEqual([218, 57, 52]);
  await page.locator('#castToggle').click();
  await page.locator('#undoNote').click();
  expect(await pixel(page)).toEqual([255, 255, 255]);
  expect(await pixel(student, '#studentPage')).toEqual([218, 57, 52]);
  await page.locator('#redact').click();
  await expect(student.locator('#studentPage')).toBeHidden();
  await student.close();
});

test.describe('touch shapes', () => {
  test.use({ hasTouch: true });
  test('a phone draws circles without a keyboard, in portrait and landscape', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await sheet(page, 1, 'zh');
    await page.locator('#theme').tap();
    await page.locator('#toolsToggle').tap();
    await page.locator('#draw').tap();
    await expect(page.locator('#inkOptions')).toBeVisible();
    const device = await context.newCDPSession(page);
    for (const viewport of [
      { width: 320, height: 568 },
      { width: 568, height: 320 },
    ]) {
      await page.setViewportSize(viewport);
      await page.locator('#shapeToggle').tap();
      await expect(page.locator('#shapeMenu')).toBeVisible();
      const options = page.locator('#shapeMenu button');
      await expect(options).toHaveCount(6);
      for (const b of await options.all()) await expect(b).toBeInViewport({ ratio: 0.99 });
      await page.getByRole('button', { name: '正圆', exact: true }).tap();
      const [x, y] = await spot(page, 0.2, 0.2);
      const [x2, y2] = await spot(page, 0.52, 0.45);
      await device.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y }],
      });
      // Move continuously and slow down before lifting. A single jump is
      // treated as a fling and Chrome may suppress the following undo tap.
      for (let i = 1; i <= 10; i++) {
        const t = 1 - (1 - i / 10) ** 3;
        await device.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x + (x2 - x) * t, y: y + (y2 - y) * t }],
        });
      }
      await device.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(page.locator('#undoNote')).toBeEnabled();
      await expect.poll(() => pixel(page)).toEqual([218, 57, 52]);
      await page.locator('#undoNote').tap();
      await expect(page.locator('#undoNote')).toBeDisabled();
    }
  });
});

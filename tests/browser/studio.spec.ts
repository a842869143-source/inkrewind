import { test, expect } from '@playwright/test';

test('the no-permission example catches a page before the flip', async ({ page }) => {
  // Serve the exact built HTML so local proxies cannot inject extra app scripts.
  await page.route('**/inkrewind/', (route) =>
    route.fulfill({ path: 'dist/index.html', contentType: 'text/html' }),
  );
  const external: string[] = [];
  page.on('request', (r) => {
    if (!/^(http:\/\/127\.0\.0\.1|blob:|data:)/.test(r.url()))
      external.push(new URL(r.url()).origin);
  });
  await page.goto('./');
  await expect(page.locator('#saved > li')).toHaveCount(1);
  await page.locator('#flip').click();
  await expect(page.locator('#saved > li')).toHaveCount(2);
  await page.locator('#saved button').first().click();
  await expect(page.locator('#returnLive')).toBeVisible();
  await page.locator('#returnLive').click();
  expect(external).toEqual([]);
});

test('small phones keep capture and timeline on-screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('./?lang=zh');
  await expect(page.locator('#saved > li')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await expect(page.locator('#capture')).toBeInViewport();
  await page.locator('#rewind').click();
  await page.locator('#capture').click();
  await expect(page.locator('#saved > li')).toHaveCount(2);
});

test('opening a local camera starts a separate lesson, and stopping keeps saved pages', async ({
  page,
}) => {
  await page.goto('./');
  await expect(page.locator('#saved > li')).toHaveCount(1);
  await page.locator('#camera').click();
  await expect(page.locator('#liveRow')).toBeVisible({ timeout: 3000 });
  await expect(page.locator('#saved > li')).toHaveCount(0);
  await page.locator('#capture').click();
  await expect(page.locator('#saved > li')).toHaveCount(1);
  await page.locator('#stop').click();
  await expect(page.locator('#saved > li')).toHaveCount(1);
  await expect(page.locator('#video')).toHaveJSProperty('srcObject', null);
});

test('a redacted page exports as a flattened JPEG and a multi-page PDF', async ({ page }) => {
  await page.goto('./');
  await page.locator('#flip').click();
  await page.locator('#saved button').first().click();
  await page.locator('#redact').click({ timeout: 2500 });
  const r = (await page.locator('#review').boundingBox())!;
  await page.mouse.move(r.x + r.width * 0.1, r.y + r.height * 0.1);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.45, r.y + r.height * 0.3);
  await page.mouse.up();
  await expect(page.locator('#unmask')).toBeEnabled({ timeout: 1500 });
  const jpg = page.waitForEvent('download');
  await page.locator('#single').click();
  const data = await (await import('node:fs/promises')).readFile(await (await jpg).path());
  const pixel = await page.evaluate(async (b) => {
    const image = await createImageBitmap(
      new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }),
    );
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.drawImage(image, -300, -180);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data);
  }, data.toString('base64'));
  expect(Math.max(...pixel.slice(0, 3))).toBeLessThan(50);
  await page.locator('#export').click();
  const pdf = page.waitForEvent('download');
  await page.locator('#download').click();
  const { PDFDocument, PDFRawStream, PDFName } = await import('pdf-lib');
  const pdfFile = await PDFDocument.load(
    await (await import('node:fs/promises')).readFile(await (await pdf).path()),
  );
  expect(pdfFile.getPageCount()).toBe(2);
  const photos = pdfFile.context
    .enumerateIndirectObjects()
    .flatMap(([, obj]) =>
      obj instanceof PDFRawStream && obj.dict.get(PDFName.of('Subtype'))?.toString() === '/Image'
        ? [obj.getContents()]
        : [],
    );
  expect(photos).toHaveLength(2);
  expect(Buffer.compare(data, photos[0])).toBe(0);
});

test('the demo link contains no private parameters and loads from the offline shell', async ({
  page,
  context,
}) => {
  await page.goto('./?class=private&lang=en#private');
  await page.locator('#invite').click();
  await expect(page.locator('#cleanLink')).toHaveValue(
    'https://a842869143-source.github.io/inkrewind/#demo',
  );
  await page.keyboard.press('Escape');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const urls = await page.evaluate(async () => {
    const c = await caches.open((await caches.keys()).find((k) => k.startsWith('inkrewind:'))!);
    return (await c.keys()).map((x) => new URL(x.url).pathname);
  });
  expect(urls).toContain('/inkrewind/index.html');
  expect(urls).not.toContain('/inkrewind/?class=private');
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#pages li')).toHaveCount(1);
  await page.locator('#export').click();
  await page.locator('input[value=jpg]').check();
  await expect(page.locator('#download')).toBeEnabled();
  await expect(page.locator('#outStatus')).toContainText('JPG');
});

test('presentation stops at the last saved page until the teacher returns', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#pages li')).toHaveCount(1);
  await page.keyboard.press('f');
  await expect(page.locator('#exitProject')).toBeVisible({ timeout: 1600 });
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#reviewTitle')).toContainText('1 / 1');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#reviewTitle')).toContainText('1 / 1');
  await expect(page.locator('#surface')).toBeHidden();
  await page.locator('#returnLive').click();
  await expect(page.locator('#returnLive')).toBeHidden();
  await page.keyboard.press('f');
  await page.locator('#help').click();
  await expect(page.locator('dialog')).toBeVisible();
});

test('turn a sheet in a locally recorded synthetic video, keep the last complete page', async ({
  page,
}) => {
  test.setTimeout(35000);
  await page.goto('./');
  const parts = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 800;
    c.height = 500;
    const pen = c.getContext('2d')!,
      stream = c.captureStream(12);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
    const clips: Blob[] = [];
    recorder.ondataavailable = (e) => clips.push(e.data);
    const stopped = new Promise<void>((r) => (recorder.onstop = () => r()));
    recorder.start();
    for (let i = 0; i < 62; i++) {
      const light = 242 + Math.round(5 * Math.sin(i / 3));
      pen.fillStyle = 'rgb(' + light + ',' + light + ',231)';
      pen.fillRect(0, 0, 800, 500);
      pen.fillStyle = '#172e5c';
      pen.font = 'bold 42px sans-serif';
      if (i < 40) {
        pen.fillText('Lesson 1', 76, 100);
        pen.fillText('6 x 7 = 42', 150, 200);
        if (i > 14) pen.fillText('42 / 6 = 7', 160, 290);
        if (i >= 16 && i < 24) {
          pen.fillStyle = '#c59d7f';
          pen.fillRect(i * 8, 150, 350, 320);
        }
        if (i >= 36) {
          pen.fillStyle = '#b1b6bb';
          pen.fillRect(0, 0, (i - 35) * 190, 500);
        }
      } else {
        pen.fillText('Try the next one', 380, 372);
        pen.fillText('8 x 7 = ?', 424, 442);
      }
      await new Promise((r) => setTimeout(r, 92));
    }
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((s) => s.stop());
    return Array.from(new Uint8Array(await new Blob(clips).arrayBuffer()));
  });
  await page
    .locator('#videoFile')
    .setInputFiles({ name: 'lesson.webm', mimeType: 'video/webm', buffer: Buffer.from(parts) });
  await expect(page.locator('#liveName')).toHaveText('Local video');
  await expect(page.locator('#liveName')).toHaveText('Stopped', { timeout: 11000 });
  await expect(page.locator('#pages li')).toHaveCount(1);
  await page.locator('#saved button').first().click();
  await expect
    .poll(() =>
      page.locator('#review').evaluate((v: HTMLCanvasElement) => {
        const ctx = v.getContext('2d')!;
        return Array.from(ctx.getImageData(140, 245, 320, 56).data).filter(
          (x, i) => i % 4 === 0 && x < 70,
        ).length;
      }),
    )
    .toBeGreaterThan(400);
});

test('projector pins a saved page beside the live scene until the teacher returns', async ({
  page,
}) => {
  await page.goto('./');
  await page.locator('#project').click();
  await page.locator('#compare').click({ timeout: 1800 });
  await expect(page.locator('#review')).toBeVisible();
  await expect(page.locator('#surface')).toBeVisible();
  const [a, b] = await Promise.all([
    page.locator('#review').boundingBox(),
    page.locator('#surface').boundingBox(),
  ]);
  expect(a!.x + a!.width).toBeLessThanOrEqual(b!.x);
  await page.locator('#returnLive').click();
  await expect(page.locator('#review')).toBeHidden();
  await expect(page.locator('#surface')).toBeVisible();
});

test('one click compares the latest saved page on a phone and keeps export reachable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./?lang=zh');
  await expect(page.locator('#pages li')).toHaveCount(1);
  await expect(page.locator('#sideBySide')).toBeInViewport({ timeout: 1800 });
  await expect(page.locator('#export')).toBeInViewport();
  await page.locator('#flip').click();
  await expect(page.locator('#pages li')).toHaveCount(2);
  await page.locator('#sideBySide').click();
  await expect(page.locator('#reviewTitle')).toContainText('2 / 2');
  await expect(page.locator('#compare')).toHaveAttribute('aria-pressed', 'true');
  const paper = (id: string) => page.locator(id).boundingBox();
  const [old, now] = await Promise.all([paper('#review'), paper('#surface')]);
  expect(old!.y + old!.height).toBeLessThanOrEqual(now!.y);
  await page.locator('#exitProject').click();
  await expect(page.locator('#sideBySide')).toBeInViewport();
  await page.locator('#returnLive').click();
  await page.locator('#clear').click();
  await page.locator('#ok').click();
  await expect(page.locator('#sideBySide')).toBeDisabled();
});

test('comparing a chosen page respects the teacher’s selection', async ({ page }) => {
  await page.goto('./?lang=en');
  await page.locator('#flip').click();
  await expect(page.locator('#pages li')).toHaveCount(2);
  await page.locator('#saved button').first().click();
  await page.locator('#sideBySide').click({ timeout: 1800 });
  await expect(page.locator('#reviewTitle')).toContainText('1 / 2');
  await expect(page.locator('#surface')).toBeVisible();
  await expect(page.locator('#review')).toBeVisible();
  await page.locator('#returnLive').click();
  await expect(page.locator('#review')).toBeHidden();
});

test('a shared classroom computer can end the lesson and clear its rewind frames', async ({
  page,
}) => {
  await page.goto('./?lang=zh');
  await page.locator('#camera').click();
  await page.locator('#capture').click();
  await page.locator('#stop').click();
  await page.locator('#finish').click({ timeout: 1600 });
  await page.locator('#ok').click();
  await expect(page.locator('#demoRow')).toBeVisible();
  await page.locator('#camera').click();
  await expect(page.locator('#pages li')).toHaveCount(0);
  await page.locator('#stop').click();
});

test('a longer lesson scrolls the page list without pushing export off the screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('./');
  await expect(page.locator('#pages li')).toHaveCount(1);
  for (let n = 2; n < 5; n++) {
    await page.locator('#flip').click();
    await expect(page.locator('#pages li')).toHaveCount(n);
  }
  expect(await page.locator('#pages').evaluate((n) => n.scrollHeight > n.clientHeight)).toBe(true);
  await expect(page.locator('#export')).toBeInViewport();
});

test('the English turn and comparison actions both fit a short portrait phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 662 });
  await page.goto('./?lang=en#demo');
  const turn = page.locator('#flip');
  await expect(turn).toBeEnabled();
  await expect(turn).toBeInViewport({ ratio: 1 });
  await turn.click();
  await expect(page.locator('#saved li')).toHaveCount(2);
  await expect(turn).toBeEnabled();
  for (const id of ['sideBySide', 'export'])
    await expect(page.locator('#' + id)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('camera permission cannot pin an old sample while the teacher waits', async ({ page }) => {
  await page.goto('./?lang=en#demo');
  await expect(page.locator('#tryQuiz')).toBeVisible();
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () =>
      new Promise((_, reject) => {
        window.addEventListener(
          'reject-media',
          () => reject(new DOMException('Denied', 'NotAllowedError')),
          { once: true },
        );
      });
  });
  await page.locator('#camera').click();
  await expect(page.locator('#camera')).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#capture')).toBeDisabled();
  await expect(page.locator('#draw')).toBeDisabled();
  await page.keyboard.press('s');
  await page.keyboard.press('p');
  await expect(page.locator('#saved li')).toHaveCount(1);
  await expect(page.locator('#review')).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event('reject-media')));
  await expect(page.locator('#camera')).toBeEnabled();
  await expect(page.locator('#capture')).toBeEnabled();
  await expect(page.locator('#draw')).toBeEnabled();
  await expect(page.locator('#demoRow')).toBeVisible();
});

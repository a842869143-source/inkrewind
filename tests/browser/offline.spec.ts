import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('the tools dialog waits for the controlling worker and checks every cached file', async ({
  page,
}) => {
  // Hold the first registration until the teacher has opened the tools dialog.
  await page.addInitScript(() => {
    const worker = navigator.serviceWorker;
    const register = worker.register.bind(worker);
    const start = new Promise<void>((resolve) =>
      window.addEventListener('prepare-offline', () => resolve(), { once: true }),
    );
    worker.register = async (...args) => {
      await start;
      return register(...args);
    };
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./?lang=zh#demo');
  await page.locator('#help').click();
  const label = page.locator('#offlineStatus');
  await expect(label).toHaveAttribute('data-status', 'checking');
  await expect(page.locator('#findTool')).toBeFocused();
  await page.evaluate(() => window.dispatchEvent(new Event('prepare-offline')));
  await expect(label).toHaveText('✓ 已可离线');
  await expect(label).toHaveAttribute('data-status', 'ready');
  await expect(page.locator('#findTool')).toBeFocused();
  await page.locator('#toolGuide summary').click();
  await expect(page.locator('#toolGuide p').first()).toContainText('课件仍需单独保存');
  await page.keyboard.press('Escape');
  await expect(label).toHaveCount(0);
  // Evict one asset from this test's isolated browser context. The worker stays active.
  expect(
    await page.evaluate(async () => {
      const name = (await caches.keys()).find((n) => n.startsWith('inkrewind:'))!;
      return (await caches.open(name)).delete(new URL('./ink-cat.webp', document.baseURI));
    }),
  ).toBe(true);
  await page.locator('#help').click();
  await expect(label).toHaveText('离线未就绪');
  await expect(label).toHaveAttribute('data-status', 'unavailable');
});

test('offline status survives a web reload and is omitted in the standalone file', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./?lang=en#quiz');
  await page.locator('#help').click();
  const label = page.locator('#offlineStatus');
  await expect(label).toHaveText('✓ Offline ready');
  const head = page.locator('.tools-dialog .modal-head');
  expect(await head.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#help').click();
  await expect(label).toHaveText('✓ Offline ready');
  await page.goto(pathToFileURL(resolve('portable/InkRewind.html')).href + '?lang=en#quiz');
  await page.locator('#help').click();
  await expect(page.locator('#findTool')).toBeFocused();
  await expect(label).toHaveCount(0);
});

test('landscape touch users can leave the palette and its guide without invoking a command', async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 568, height: 320 },
  });
  try {
    const page = await context.newPage();
    for (const url of [
      './?lang=zh#quiz',
      pathToFileURL(resolve('portable/InkRewind.html')).href + '?lang=en#quiz',
    ]) {
      await page.goto(url);
      await expect(page.locator('#progress')).toHaveText('0 / 3');
      const close = page.locator('.tools-dialog .dismiss');
      for (const guide of [false, true]) {
        await page.locator('#help').tap();
        await expect(page.locator('#findTool')).not.toBeFocused();
        if (guide) await page.locator('#toolGuide summary').tap();
        await expect(close).toBeInViewport({ ratio: 1 });
        await close.tap();
        await expect(page.locator('.tools-dialog')).toHaveCount(0);
        await expect(page.locator('#progress')).toHaveText('0 / 3');
      }
    }
  } finally {
    await context.close();
  }
});

test('a disabled service worker does not break the online palette', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.name));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'serviceWorker', {
      get() {
        throw new DOMException('Storage unavailable', 'SecurityError');
      },
    });
  });
  await page.goto('./?lang=en#demo');
  await expect(page.locator('#flip')).toBeEnabled();
  await page.keyboard.press('Control+k');
  await expect(page.locator('#offlineStatus')).toHaveText('Not verified');
  await page.locator('#findTool').fill('blank');
  await page.keyboard.press('Enter');
  await expect(page.locator('#pen')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('a phone can browse classroom tasks, then search every shelf from the same field', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./?lang=en#demo');
  await expect(page.locator('#tryQuiz')).toBeVisible();
  await page.locator('#cardShortcut').click();
  await expect(page.locator('#cardPairs')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  const filter = page.locator('#toolShelves');
  const field = page.locator('#findTool');
  await filter.getByRole('button', { name: 'Study' }).click();
  await expect(page.locator('#tool-startRecall')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#tool-audience')).toHaveCount(0);
  await field.fill('projector');
  await expect(filter.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#tool-audience')).toHaveAttribute('aria-selected', 'true');
  await filter.getByRole('button', { name: 'Share' }).click();
  await expect(field).toHaveValue('');
  await page.locator('#tool-invite').click();
  await expect(page.locator('#shareCode canvas')).toBeVisible();
  await expect(page.locator('#cleanLink')).toHaveValue(/#demo$/);
});

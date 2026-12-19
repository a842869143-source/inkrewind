import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('the single-file edition works when the computer has never been online', async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  const refs: string[] = [];
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) refs.push(new URL(req.url()).origin);
  });
  await page.goto(pathToFileURL(resolve('portable/InkRewind.html')).href);
  await expect(page.locator('#pages li')).toHaveCount(1);
  await page.locator('#flip').click();
  await expect(page.locator('#pages li')).toHaveCount(2);
  await page.locator('#export').click();
  await expect(page.locator('#outStatus')).toContainText('2 selected · PDF');
  await page.keyboard.press('Escape');
  await page.locator('#invite').click();
  await expect(page.locator('#cleanLink')).toHaveValue(
    'https://a842869143-source.github.io/inkrewind/#demo',
  );
  await page.keyboard.press('Escape');
  await page.locator('#camera').click();
  await expect(page.locator('#capture')).toBeEnabled();
  await expect(page.locator('#liveName')).toHaveText('Camera');
  await page.locator('#stop').click();
  expect(refs).toEqual([]);
});

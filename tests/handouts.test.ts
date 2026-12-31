import test from 'node:test';
import assert from 'node:assert/strict';
import { planSheets, rangeText } from '../src/handouts.ts';
import { pdfPages } from '../src/page-range.ts';

const slide = { width: 1440, height: 900 };
const scan = { width: 1018, height: 1440 };

test('page selection preserves custom order and uses the same syntax on import and export', () => {
  const order = [2, 0, 1, 4, 7, 8, 9];
  assert.equal(rangeText(order), '3, 1-2, 5, 8-10');
  assert.deepEqual(
    pdfPages(rangeText(order), 10).map((n) => n - 1),
    order,
  );
  assert.equal(rangeText([]), '');
  assert.deepEqual(planSheets([], [], 'two'), []);
  const sheets = planSheets([slide, scan], [1, 0], 'single');
  assert.deepEqual(
    sheets.map((s) => s.images[0].index),
    [1, 0],
  );
  assert.equal(sheets[0].height, 816);
  assert.equal(sheets[1].width, 816);
  assert.ok(sheets.every((s) => s.numbers.length === 0 && s.rules.length === 0));
});

test('A4 pairs adapt to portrait scans and landscape slides without rotating any image', () => {
  const book = [scan, slide, slide, scan, slide];
  const plan = planSheets(book, [1, 2, 0, 3, 4], 'two');
  assert.deepEqual(
    plan.map((s) => [s.width, s.height]),
    [
      [595.28, 841.89],
      [841.89, 595.28],
      [595.28, 841.89],
    ],
  );
  assert.ok(plan[0].images[0].y < plan[0].images[1].y);
  assert.ok(plan[1].images[0].x < plan[1].images[1].x);
  assert.deepEqual(
    plan.map((s) => s.numbers.map((n) => n.text)),
    [
      ['02', '03', '1 / 3'],
      ['01', '04', '2 / 3'],
      ['05', '3 / 3'],
    ],
  );
  assert.deepEqual(
    plan.flatMap((s) => s.images.map((p) => p.index)),
    [1, 2, 0, 3, 4],
  );
});

test('mixed orientations and unusual aspect ratios never clip or enter the writing margin', () => {
  const book = Array.from(
    { length: 80 },
    (_, i) => [slide, scan, { width: 2048, height: 341 }, { width: 341, height: 2048 }][i % 4],
  );
  for (const layout of ['notes', 'two'] as const) {
    const plan = planSheets(
      book,
      book.map((_, i) => i),
      layout,
    );
    assert.equal(plan.length, layout === 'notes' ? 27 : 40);
    for (const sheet of plan) {
      for (const [n, p] of sheet.images.entries()) {
        assert.ok(p.x >= 31 && p.y >= 31);
        assert.ok(p.x + p.width <= sheet.width - 31 && p.y + p.height <= sheet.height - 31);
        assert.ok(Math.abs(p.width / p.height - book[p.index].width / book[p.index].height) < 1e-6);
        for (const next of sheet.images.slice(n + 1)) {
          assert.ok(p.x + p.width < next.x || p.y + p.height < next.y);
        }
        if (layout === 'notes') {
          const lines = sheet.rules.slice(n * 11 + 1, (n + 1) * 11);
          assert.equal(lines.length, 10);
          assert.ok(
            lines.every(
              (l) =>
                l.x >= p.x + p.width + 19 && l.length >= 200 && l.x + l.length <= sheet.width - 31,
            ),
          );
        }
      }
    }
  }
});

test('six-page image strips respect the requested order and mobile canvas limits', () => {
  const pages = Array.from({ length: 6 }, () => ({ width: 341, height: 2048 }));
  const [strip] = planSheets(pages, [3, 2, 1, 4, 5, 0], 'strip');
  assert.deepEqual(
    strip.images.map((p) => p.index),
    [3, 2, 1, 4, 5, 0],
  );
  assert.ok(strip.height < 8000);
  assert.ok(strip.width * strip.height < 9.1e6);
  const last = strip.images.at(-1)!;
  assert.equal(strip.height, last.y + last.height);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { openPdf, pdfError, pdfPages } from '../src/pdf.ts';

test('PDF page ranges preserve lesson order and count overlapping selections once', () => {
  assert.deepEqual(pdfPages('4, 1-3, 2, 4-5', 9, 5), [4, 1, 2, 3, 5]);
  assert.deepEqual(pdfPages('2,2,2', 8, 1), [2]);
  assert.deepEqual(pdfPages('  2 - 2, 001  ', 5, 2), [2, 1]);
  assert.deepEqual(pdfPages('９，２至４、４–６, 7 — 8', 9), [9, 2, 3, 4, 5, 6, 7, 8]);
});

test('bad PDF ranges are rejected as a whole without accepting a valid prefix', () => {
  for (const input of [
    '',
    ' ',
    '1,',
    '1,,2',
    '1,0',
    '-1',
    '1-',
    '1 3',
    '1,2.5',
    '3/4',
    '2-3-4',
    '2e1',
  ]) {
    assert.throws(() => pdfPages(input, 8), input || 'empty range');
  }
  assert.throws(() => pdfPages('2, 4-3', 4), /smaller/);
  assert.throws(() => pdfPages('1, 4-5', 4), /between 1 and 4/);
  assert.throws(() => pdfPages('9'.repeat(400), 20), /between 1 and 20/);
});

test('capacity limits apply before expanding long ranges', () => {
  assert.equal(pdfPages('1-80', 100).length, 80);
  assert.throws(() => pdfPages('1-81', 100, 100), /at most 80/);
  assert.throws(() => pdfPages('1-9007199254740991', Number.MAX_SAFE_INTEGER), /at most 80/);
  assert.throws(() => pdfPages('1-3, 2-4', 100, 3), /at most 3/);
  assert.throws(() => pdfPages('1', 1, 0), /make room/);
  assert.throws(() => pdfPages('1,2'.repeat(900), 30), /comma-separated/);
});

test('PDF preflight rejects invalid content, oversized input and cancellation without a worker', async () => {
  await assert.rejects(openPdf(new File([], 'empty.pdf')), /empty/);
  await assert.rejects(
    openPdf(new File(['not a PDF'], 'page.pdf', { type: 'application/pdf' })),
    /valid PDF/,
  );
  // A fake size lets this test verify that we reject before allocating a large buffer.
  await assert.rejects(openPdf({ size: 32 * 1024 ** 2 + 1 } as File), /32 MB/);
  await assert.rejects(openPdf(new File(['%PDF-1.7'], 'cancelled.pdf'), AbortSignal.abort()), {
    name: 'AbortError',
  });
});

test('PDF messages are bilingual and never echo file contents or library diagnostics', () => {
  const password = Object.assign(new Error('confidential'), { name: 'PasswordException' });
  assert.match(pdfError(password, false), /password/);
  assert.match(pdfError(password, true), /密码/);
  assert.match(pdfError(new DOMException('', 'AbortError'), true), /已取消/);
  assert.doesNotMatch(pdfError(new Error('confidential'), false), /confidential/);
  assert.throws(
    () => pdfPages('2', 1),
    (err: unknown) => {
      assert.match(pdfError(err, true), /共 1 页/);
      assert.match(pdfError(err, false), /only one page/);
      return true;
    },
  );
});

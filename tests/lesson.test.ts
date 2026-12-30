import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import type { Page } from '../src/capture.ts';
import { Notes } from '../src/marks.ts';
import { cleanLessonTitle, LessonError, openLesson, saveLesson } from '../src/lesson.ts';

const bad = (code: LessonError['code']) => (error: unknown) =>
  error instanceof LessonError && error.code === code;
const image = Uint8Array.of(0xff, 0xd8, 0xff, 0xd9);
const item = { width: 2048, height: 341, marks: [], size: image.length, crc: crc32(image) };
const index = { version: 1, current: 0, title: '教学 1', pages: [item] };
const ink = { kind: 'pen', color: '#abefd9', width: 3.5, points: [{ x: 0, y: 1.25 }] };

// Construct a valid envelope independently, even for deliberately bad indexes.
// No browser or image decoder should run for these cases.
function pack(value: unknown, payload = image) {
  const data = typeof value === 'string' ? Buffer.from(value) : Buffer.from(JSON.stringify(value));
  const header = Buffer.alloc(12);
  header.write('INKR');
  header.writeUInt32LE(data.length, 4);
  header.writeUInt32LE(crc32(data), 8);
  return new Blob([header, data, payload]);
}

test('lesson filenames keep Unicode words and cannot supply paths or disguised extensions', () => {
  assert.equal(cleanLessonTitle(' ../A:  几何\\第 2 课?. '), 'A 几何 第 2 课');
  assert.equal(cleanLessonTitle('1\u202eabc\u0000def'), '1 abc def');
  assert.equal(cleanLessonTitle('NUL.txt'), '');
  assert.equal(cleanLessonTitle(' /../ '), '');
  assert.equal(cleanLessonTitle('✏'.repeat(63) + '📝a'), '✏'.repeat(63) + '📝');
});

test('rejects incomplete envelopes, changed index bytes, trailing payloads and unknown versions', async () => {
  const file = pack(index);
  const damaged = new Uint8Array(await file.arrayBuffer());
  damaged[13] ^= 1;
  for (const malformed of [
    new Blob(),
    new Blob(['not a lesson file']),
    pack('{'),
    file.slice(0, file.size - 1),
    new Blob([file, 'extra']),
    new Blob([damaged]),
    pack({ ...index, pages: [] }),
    pack({ ...index, current: 1 }),
    pack({ ...index, pages: [{ ...item, crc: 0 }] }),
  ])
    await assert.rejects(openLesson(malformed), bad('invalid'));
  await assert.rejects(openLesson(pack({ ...index, version: 2 })), bad('version'));
});

test('validates every page and refuses new fields, foreign links and leaked state before decoding page one', async () => {
  for (const change of [
    { width: 8192 },
    { height: 17 },
    { width: 0 },
    { height: 200.5 },
    { size: 1.3 },
    { image: 'https://example.org/picture' },
    { thumb: 'data:image/png;base64,AA==' },
    { revealed: [0] },
    { masks: [] },
    { history: [] },
  ]) {
    const pages = [item, { ...item, ...change }];
    const file = pack({ ...index, pages }, Uint8Array.of(...image, ...image));
    await assert.rejects(openLesson(file), bad('invalid'));
  }
  await assert.rejects(openLesson(pack({ ...index, source: 'external' })), bad('invalid'));
});

test('only bounded editable geometry and solid ink colors are accepted', async () => {
  const cover = { kind: 'question', x: 5, y: 0, w: 40, h: 341 };
  for (const mark of [
    null,
    { ...cover, w: 0 },
    { ...cover, y: 1 },
    { ...cover, x: 1.25 },
    { ...cover, shown: true },
    { ...ink, kind: 'laser' },
    { ...ink, color: 'url(https://example.org)' },
    { ...ink, width: 0 },
    { ...ink, points: [] },
    { ...ink, points: [null] },
    { ...ink, points: [{ x: 0, y: 342 }] },
    { ...ink, points: [{ x: '1', y: 4 }] },
    { ...ink, points: [{ x: 1, y: 3, private: 'name' }] },
  ]) {
    await assert.rejects(
      openLesson(pack({ ...index, pages: [{ ...item, marks: [mark] }] })),
      bad('invalid'),
    );
  }
  // The shape is legal. Only the empty JPEG should fail.
  await assert.rejects(
    openLesson(pack({ ...index, pages: [{ ...item, marks: [cover, ink] }] })),
    bad('image'),
  );
});

test('page count, index length, mark count and stroke length are constrained before rendering', async () => {
  const huge = Buffer.alloc(12);
  huge.write('INKR');
  huge.writeUInt32LE(9 * 1024 ** 2, 4);
  await assert.rejects(openLesson(new Blob([huge])), bad('limit'));
  await assert.rejects(openLesson(pack({ ...index, pages: Array(81).fill(item) })), bad('limit'));
  for (const marks of [
    Array(257).fill(ink),
    [{ ...ink, points: Array(3001).fill(ink.points[0]) }],
  ]) {
    await assert.rejects(openLesson(pack({ ...index, pages: [{ ...item, marks }] })), bad('limit'));
  }
});

test('image signatures and JPEG frame dimensions must match the index before bitmap allocation', async () => {
  // SOF0 header with width and height of 65535, followed by SOS and EOI.
  const oversized = Uint8Array.from(
    Buffer.from('ffd8ffc0000b08ffffffff01011100ffda0008010100003f0000ffd9', 'hex'),
  );
  for (const bytes of [image, oversized, Uint8Array.of(0x89, 0x50, 0x4e, 0x47)]) {
    const pages = [{ ...item, crc: crc32(bytes), size: bytes.length }];
    await assert.rejects(openLesson(pack({ ...index, pages }, bytes)), bad('image'));
  }
});

test('invalid masks, empty selections and cancellation cannot start an export or change the source', async () => {
  const page: Page = {
    image: new Blob(['private'], { type: 'image/jpeg' }),
    width: 640,
    height: 480,
    at: 0,
    bytes: 7,
    thumb: 'preview',
    kind: 'manual',
    notes: new Notes(),
    masks: [{ x: 0, y: 0, w: 641, h: 15 }],
  };
  await assert.rejects(saveLesson([]), bad('invalid'));
  await assert.rejects(saveLesson([page]), bad('invalid'));
  await assert.rejects(saveLesson(Array(81).fill(page)), bad('limit'));
  const abort = AbortSignal.abort();
  await assert.rejects(saveLesson([page], 0, abort), { name: 'AbortError' });
  await assert.rejects(openLesson(pack(index), abort), { name: 'AbortError' });
  assert.equal(page.masks[0].w, 641);
  assert.equal(await page.image.text(), 'private');
});

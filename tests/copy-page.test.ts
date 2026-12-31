import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyPage } from '../src/copy-page.ts';
import { Notes, type Answer, type Ink } from '../src/marks.ts';
import type { Page } from '../src/capture.ts';

test('copies have a new source identity, independent mark geometry and no shared undo or reveal state', async () => {
  const answer: Answer = { kind: 'question', x: 80, y: 72, w: 126, h: 65 };
  const stroke: Ink = {
    kind: 'pen',
    points: [
      { x: 12, y: 13 },
      { x: 170, y: 208 },
    ],
    color: '#114f73',
    width: 3,
  };
  const notes = new Notes();
  notes.add(answer, stroke);
  notes.revealed.add(answer);
  notes.remove(stroke);
  notes.undo();
  const image = new Blob(['immutable bytes'], { type: 'image/jpeg' });
  const page: Page = {
    kind: 'example',
    image,
    notes,
    width: 800,
    height: 500,
    thumb: 'preview',
    at: 500,
    bytes: 100,
    masks: [{ x: 20, y: 16, w: 56, h: 22 }],
  };
  const lookup = new WeakMap([[page.image, 2]]);
  const copy = copyPage(page);
  assert.equal(copy.kind, 'import');
  assert.equal(lookup.has(copy.image), false);
  assert.equal(copy.image.type, image.type);
  assert.deepEqual(await copy.image.arrayBuffer(), await image.arrayBuffer());
  assert.equal(copy.bytes, page.bytes);
  assert.deepEqual(copy.notes.marks, notes.marks);
  assert.equal(copy.notes.canUndo, false);
  assert.equal(copy.notes.canRedo, false);
  assert.equal(copy.notes.revealed.size, 0);
  copy.masks[0].x = 99;
  (copy.notes.marks[0] as Answer).w = 10;
  (copy.notes.marks[1] as Ink).points[0].y = 37;
  copy.notes.remove(copy.notes.marks[1]);
  assert.equal(page.masks[0].x, 20);
  assert.equal(answer.w, 126);
  assert.equal(stroke.points[0].y, 13);
  assert.equal(notes.marks.length, 2);
  assert.ok(notes.revealed.has(answer));
  assert.ok(notes.canUndo && notes.canRedo);
});

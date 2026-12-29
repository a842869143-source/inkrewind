import test from 'node:test';
import assert from 'node:assert/strict';
import { Notes, answers, fitPoint, hit, rectangle, sampleAnswers, type Ink } from '../src/marks.ts';

test('a portrait source in a wide projector ignores empty margins and clamps drags at the page', () => {
  const frame = { left: 20, top: 40, width: 1000, height: 600 };
  assert.equal(fitPoint(frame, 400, 600, 80, 140), undefined);
  assert.deepEqual(fitPoint(frame, 400, 600, 80, 140, true), { x: 0, y: 100 });
  assert.deepEqual(fitPoint(frame, 400, 600, 520, 340), { x: 200, y: 300 });
  assert.deepEqual(fitPoint(frame, 1440, 900, 520, 340), { x: 720, y: 450 });
  assert.equal(fitPoint({ ...frame, width: 0 }, 1440, 900, 520, 340), undefined);
  assert.deepEqual(rectangle({ x: 41.2, y: 59.6 }, { x: 20, y: 10 }), {
    x: 20,
    y: 10,
    w: 22,
    h: 50,
  });
});
const arrow: Ink = {
  kind: 'arrow',
  points: [
    { x: 5, y: 10 },
    { x: 95, y: 10 },
  ],
  color: '#345',
  width: 4,
};
test('eraser finds the middle of a long stroke and handles a single dot', () => {
  assert.ok(hit(arrow, { x: 50, y: 15 }, 3));
  assert.ok(!hit(arrow, { x: 50, y: 20 }, 3));
  assert.ok(!hit(arrow, { x: 110, y: 10 }, 3));
  assert.ok(hit({ ...arrow, points: arrow.points.slice(0, 1) }, { x: 8, y: 10 }, 1));
  assert.ok(hit({ kind: 'question', x: 8, y: 5, w: 30, h: 20 }, { x: 15, y: 19 }, 0));
});
test('per-page undo is atomic, keeps drawing order and closes restored answer boxes', () => {
  const a = new Notes(),
    b = new Notes();
  const steps = sampleAnswers(1);
  a.add(...steps);
  a.revealed.add(steps[1]);
  a.add(arrow);
  a.remove(steps[1]);
  assert.equal(a.revealed.size, 0);
  a.undo();
  assert.deepEqual(a.marks, [...steps, arrow]);
  a.undo();
  a.undo();
  assert.deepEqual(a.marks, []);
  a.redo();
  assert.deepEqual(answers(a.marks), steps);
  assert.ok(a.canRedo);
  a.remove(steps[0]);
  assert.ok(!a.canRedo);
  assert.ok(!b.canUndo);
  assert.deepEqual(b.marks, []);
});
test('a busy lesson bounds the mark history and rejects an overflowing group as a whole', () => {
  const book = new Notes();
  for (let i = 0; i < 255; i++) assert.ok(book.add(arrow));
  assert.ok(!book.add(...sampleAnswers(2)));
  assert.equal(book.marks.length, 255);
  for (let i = 0; i < 100; i++) book.undo();
  assert.equal(book.marks.length, 255 - 64);
  assert.ok(!book.canUndo);
});
test('the example covers lie inside the illustrated originals', () => {
  for (const index of [0, 1, 2]) {
    const steps = sampleAnswers(index);
    assert.equal(steps.length, 3);
    for (const { x, y, w, h } of steps) {
      assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1440 && y + h <= 900);
    }
  }
});

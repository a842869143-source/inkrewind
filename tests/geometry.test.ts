import test from 'node:test';
import assert from 'node:assert/strict';
import { shapePoints, shapes, snappedEnd } from '../src/geometry.ts';
import { hit, Notes, type Ink, type Point } from '../src/marks.ts';

const sheet = { width: 1400, height: 900 };
const start = { x: 500, y: 310 };
const end = { x: 160, y: 595 };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

test('straight lines work without Shift and snap in eight directions before clipping', () => {
  assert.deepEqual(shapePoints('line', start, end, sheet), [start, end]);
  for (const x of [-1, 0, 1]) {
    for (const y of [-1, 0, 1]) {
      if (!x && !y) continue;
      const b = {
        x: start.x + x * 105 + (x === 0 ? 6 : 0),
        y: start.y + y * 105 + (y === 0 ? 4 : 0),
      };
      const q = snappedEnd(start, b, sheet);
      assert.equal(Math.sign(q.x - start.x), x);
      assert.equal(Math.sign(q.y - start.y), y);
      if (x && y) assert.ok(Math.abs(Math.abs(q.x - start.x) - Math.abs(q.y - start.y)) < 1e-9);
    }
  }
  const nearEdge = { x: 900, y: 800 };
  assert.deepEqual(shapePoints('line', nearEdge, { x: 1060, y: 896 }, sheet, true), [
    nearEdge,
    { x: 1000, y: 900 },
  ]);
});

test('a polygon remains one editable stroke with sharp corners and an empty interior', () => {
  const points = shapePoints('rectangle', start, end, sheet);
  assert.deepEqual(points, [
    start,
    { x: end.x, y: start.y },
    { x: end.x, y: start.y },
    end,
    end,
    { x: start.x, y: end.y },
    { x: start.x, y: end.y },
    start,
  ]);
  const pen: Ink = { kind: 'pen', points, width: 7, color: '#155bbe' };
  const notes = new Notes();
  assert.equal(notes.add(pen), true);
  assert.ok(hit(pen, { x: 360, y: 310 }, 1));
  assert.ok(!hit(pen, { x: 360, y: 470 }, 1));
  notes.undo();
  assert.equal(notes.marks.length, 0);
  notes.redo();
  assert.deepEqual(notes.marks, [pen]);
});

test('equal sides are preserved at the page edge and on reverse drags', () => {
  const a = { x: 390, y: 35 },
    b = { x: 60, y: 15 };
  const square = shapePoints('rectangle', a, b, sheet, true);
  assert.deepEqual(square, shapePoints('square', a, b, sheet));
  assert.deepEqual(square[3], { x: 355, y: 0 });
  const circle = shapePoints('ellipse', a, b, sheet, true);
  assert.deepEqual(circle, shapePoints('circle', a, b, sheet));
  const center = { x: 372.5, y: 17.5 };
  for (const p of circle) assert.ok(Math.abs(distance(center, p) - 17.5) < 1e-9);
  const tri = shapePoints('triangle', a, b, sheet, true);
  const base = distance(tri[1], tri[3]);
  assert.ok(base > 0);
  assert.ok(Math.abs(distance(tri[0], tri[1]) - base) < 1e-9);
  assert.ok(Math.abs(distance(tri[0], tri[3]) - base) < 1e-9);
});

test('all shapes fit inside the page, close cleanly and reject accidental taps', () => {
  for (const shape of shapes) {
    assert.equal(shapePoints(shape, start, start, sheet).length, 1);
    for (const b of [
      { x: 0, y: 0 },
      { x: 1400, y: 0 },
      { x: 0, y: 900 },
      { x: 1400, y: 900 },
    ]) {
      for (const shift of [false, true]) {
        const points = shapePoints(shape, start, b, sheet, shift);
        assert.ok(points.length >= 2 && points.length <= 100);
        if (shape !== 'line') assert.deepEqual(points.at(-1), points[0]);
        for (const p of points) {
          assert.ok(p.x >= 0 && p.x <= sheet.width && p.y >= 0 && p.y <= sheet.height);
        }
      }
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Notes } from '../src/marks.ts';
import { canTrim, frameLayers, sizeAfter, turnBox, whole } from '../src/framing.ts';

test('quarter turns preserve edge-aligned covers and odd resolutions', () => {
  const sheet = { width: 703, height: 419 };
  for (const area of [
    whole(sheet),
    { x: 702, y: 0, w: 1, h: 419 },
    { x: 35, y: 88, w: 241, h: 296 },
  ]) {
    for (const rotation of [0, 1, 2, 3]) {
      const turned = turnBox(area, sheet, rotation);
      assert.deepEqual(turnBox(turned, sizeAfter(sheet, rotation), (4 - rotation) % 4), area);
    }
  }
  assert.deepEqual(turnBox({ x: 0, y: 418, w: 703, h: 1 }, sheet, 1), { x: 0, y: 0, w: 1, h: 703 });
});

test('a crop keeps the last covered pixel, resets answers, and leaves the old page editable', () => {
  const notes = new Notes();
  const answer = { kind: 'question' as const, x: 0, y: 11, w: 45, h: 18 };
  notes.add(
    answer,
    {
      kind: 'pen',
      color: '#da3934',
      width: 4,
      points: [
        { x: 48, y: 24 },
        { x: 55, y: 31 },
      ],
    },
    {
      kind: 'arrow',
      color: '#da3934',
      width: 4,
      points: [
        { x: 2, y: 20 },
        { x: 57, y: 31 },
      ],
    },
  );
  notes.revealed.add(answer);
  const sheet = {
    width: 100,
    height: 80,
    masks: [
      { x: 35, y: 5, w: 10, h: 70 },
      { x: 0, y: 0, w: 24, h: 32 },
    ],
    notes,
  };
  const fresh = frameLayers(sheet, 1, { x: 5, y: 44, w: 70, h: 26 });
  assert.deepEqual(fresh.masks, [{ x: 0, y: 0, w: 70, h: 1 }]);
  assert.equal(fresh.removed, 1);
  assert.deepEqual(fresh.notes.marks, [
    { kind: 'question', x: 46, y: 0, w: 18, h: 1 },
    {
      kind: 'pen',
      color: '#da3934',
      width: 4,
      points: [
        { x: 51, y: 4 },
        { x: 44, y: 11 },
      ],
    },
  ]);
  assert.equal(fresh.notes.revealed.size, 0);
  assert.equal(fresh.notes.canUndo, false);
  assert.equal(sheet.notes.revealed.size, 1);
  assert.equal(sheet.notes.marks.length, 3);
  assert.equal(sheet.notes.canUndo, true);
});

test('invalid, fractional and excessively narrow bounds cannot become a lesson page', () => {
  const sheet = { width: 1920, height: 1080 };
  const box = { x: 0, y: 0, w: 800, h: 600 };
  assert.ok(canTrim(box, sheet));
  for (const modifier of [
    { x: 1121 },
    { x: 1.5 },
    { y: -1 },
    { w: 0 },
    { h: 12 },
    { w: 25 },
    { h: 4000 },
    { w: Number.NaN },
  ]) {
    assert.ok(!canTrim({ ...box, ...modifier }, sheet));
  }
});

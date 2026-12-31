import test from 'node:test';
import assert from 'node:assert/strict';
import { focusArea, RecallQueue } from '../src/recall-queue.ts';

function finish(queue: RecallQueue, grades: boolean[]) {
  const seen = [];
  for (const known of grades) {
    const card = queue.card!;
    seen.push([card.page, card.box]);
    assert.equal(queue.reveal(), true);
    assert.equal(queue.reveal(), false);
    assert.equal(queue.grade(known), true);
    assert.equal(queue.grade(!known), false);
  }
  return seen;
}

test('recall wraps around the lesson once, skipping pages without boxes', () => {
  const queue = new RecallQueue([1, 0, 2, 1], 2);
  assert.equal(queue.total, 4);
  assert.equal(queue.grade(true), false);
  assert.deepEqual(finish(queue, [true, false, true, false]), [
    [2, 0],
    [2, 1],
    [3, 0],
    [0, 0],
  ]);
  assert.equal(queue.card, undefined);
  assert.equal(queue.reveal(), false);
  assert.equal(queue.completed, 4);
  assert.equal(queue.missed, 2);
  assert.deepEqual(
    [...queue.byPage()],
    [
      [0, [0]],
      [2, [1]],
    ],
  );
  for (const empty of [[], [0, 0]]) {
    const q = new RecallQueue(empty);
    q.toggleShuffle();
    assert.equal(q.total, 0);
    assert.equal(q.reveal(), false);
  }
});

test('shuffle cannot grade or move a revealed answer and retry only includes misses', () => {
  const queue = new RecallQueue([3, 1, 1]);
  finish(queue, [false]);
  queue.reveal();
  const shown = queue.card;
  queue.toggleShuffle(() => 0);
  assert.equal(queue.shuffled, true);
  assert.equal(queue.card, shown);
  assert.equal(queue.shown, true);
  queue.grade(true);
  assert.deepEqual(finish(queue, [false, true, false]), [
    [1, 0],
    [2, 0],
    [0, 2],
  ]);
  assert.deepEqual(
    [...queue.byPage()],
    [
      [0, [0, 2]],
      [1, [0]],
    ],
  );
  queue.toggleShuffle();
  queue.restart(true);
  assert.equal(queue.total, 3);
  assert.equal(queue.missed, 0);
  assert.equal(queue.completed, 0);
  assert.deepEqual(finish(queue, [true, true, false]), [
    [0, 0],
    [0, 2],
    [1, 0],
  ]);
  queue.restart(true);
  assert.deepEqual(finish(queue, [true]), [[1, 0]]);
  assert.equal(queue.card, undefined);
  queue.restart(false);
  assert.equal(queue.total, 5);
  assert.deepEqual(finish(queue, [true]), [[0, 0]]);
});

test('restoring the original order never repeats previously graded cards', () => {
  const queue = new RecallQueue([1, 1, 1, 1], 1);
  queue.toggleShuffle(() => 0);
  assert.deepEqual(finish(queue, [true]), [[2, 0]]);
  queue.toggleShuffle();
  assert.deepEqual(finish(queue, [true, true, true]), [
    [1, 0],
    [3, 0],
    [0, 0],
  ]);
});

test('focus crops retain the entire active box, even along image edges', () => {
  for (const { width, height } of [
    { width: 700, height: 1400 },
    { width: 1440, height: 900 },
  ]) {
    for (const [w, h] of [
      [1, 1],
      [61, 197],
      [width, height],
      [width, 30],
      [20, height],
    ]) {
      for (const x of [0, width - w])
        for (const y of [0, height - h]) {
          const area = focusArea({ width, height }, { x, y, w, h });
          assert.ok(area.x >= 0 && area.x <= x && area.y >= 0 && area.y <= y);
          assert.ok(area.x + area.w <= width && area.y + area.h <= height);
          assert.ok(area.x + area.w >= x + w && area.y + area.h >= y + h);
        }
    }
  }
});

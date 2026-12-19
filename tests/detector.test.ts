import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PageDetector, type Sample } from '../src/detector.ts';

const w = 128,
  h = 80;
function paper(layout: 'top' | 'bottom' | 'empty', value = 235) {
  const data = new Uint8Array(w * h).fill(value);
  if (layout !== 'empty') {
    for (let y = layout === 'top' ? 8 : 46; y < (layout === 'top' ? 36 : 74); y += 7) {
      for (let x = 12; x < 94; x++) {
        if (x % 11 !== 0) data[y * w + x] = 40;
      }
    }
  }
  return data;
}
function lesson() {
  const detector = new PageDetector();
  const results: number[] = [];
  let t = 0;
  const show = (data: Uint8Array, steps = 7) => {
    for (let i = 0; i < steps; i++) {
      const sample: Sample = { data, width: w, height: h, at: t };
      const event = detector.observe(sample);
      if (event.save !== undefined) results.push(event.save);
      t += 250;
    }
    return t - 250;
  };
  return { show, results };
}

test('after a page turn we recover the previous settled page, not the turning sheet', () => {
  const { show, results } = lesson();
  const before = show(paper('top'));
  show(paper('empty', 120), 2);
  show(paper('bottom'));
  assert.deepEqual(results, [before]);
});

test('writing more lines is one page; erasing them should save the completed version', () => {
  const { show, results } = lesson();
  show(paper('empty'));
  show(paper('top'));
  const filled = paper('top').map((v, i) => Math.min(v, bottom[i]));
  const before = show(filled);
  show(paper('empty'));
  assert.deepEqual(results, [before]);
});
const bottom = paper('bottom');

test('even a sparse formula erased from a board leaves a recoverable page', () => {
  const { show, results } = lesson();
  const before = show(paper('top'));
  show(paper('empty'));
  assert.deepEqual(results, [before]);
});

test('a sleeve resting on the page does not count as an erasure', () => {
  const { show, results } = lesson();
  const page = paper('top');
  show(page);
  const occluded = page.map((v, i) => (i % w < 82 && Math.floor(i / w) < 50 ? 124 : v));
  show(occluded);
  show(page);
  assert.deepEqual(results, []);
});

test('a shake and a switch in exposure do not create extra pages', () => {
  const { show, results } = lesson();
  const original = paper('top');
  show(original);
  show(original.map((v, i) => original[(i + w + 1) % original.length] - 36));
  show(original);
  assert.deepEqual(results, []);
});

test('a short writing pause catches the last line at three samples per second', () => {
  const d = new PageDetector();
  const original = paper('top'),
    done = original.map((v, i) => Math.min(v, bottom[i]));
  const saves: number[] = [];
  let t = 0;
  for (const [data, frames] of [
    [original, 6],
    [paper('empty', 125), 1],
    [done, 3],
    [paper('empty'), 5],
  ] as const) {
    for (let i = 0; i < frames; i++) {
      const out = d.observe({ data, width: w, height: h, at: t });
      if (out.save !== undefined) saves.push(out.save);
      t += 320;
    }
  }
  assert.deepEqual(saves, [2880]);
});

test('bright chalk on a dark board survives a wipe', () => {
  const { show, results } = lesson();
  const before = show(paper('top').map((v) => 255 - v));
  show(paper('empty', 20));
  assert.deepEqual(results, [before]);
});

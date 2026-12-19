import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rewind } from '../src/timeline.ts';

test('scrub the last twenty seconds; drop oldest frames first on memory pressure', () => {
  const reel = new Rewind<{ at: number; bytes: number }>(20_000, 300);
  for (const at of [0, 5000, 15000, 21000]) reel.push({ at, bytes: 90 });
  assert.deepEqual(
    reel.frames.map((f) => f.at),
    [5000, 15000, 21000],
  );
  reel.push({ at: 22000, bytes: 150 });
  assert.deepEqual(
    reel.frames.map((f) => f.at),
    [21000, 22000],
  );
  reel.push({ at: 43000, bytes: 10 });
  assert.deepEqual(
    reel.frames.map((f) => f.at),
    [43000],
  );
});

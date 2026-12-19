/** One grayscale thumbnail. Times are monotonic milliseconds from the same source. */
export interface Sample {
  data: Uint8Array;
  width: number;
  height: number;
  at: number;
}
export interface Decision {
  settled: boolean;
  save?: number;
}

function changed(a: Sample, b: Sample) {
  let n = 0;
  for (let i = 0; i < a.data.length; i++) if (Math.abs(a.data[i] - b.data[i]) > 30) n++;
  return n / a.data.length;
}

// Match high-contrast marks in either polarity, tolerating one pixel of camera jitter.
function marks({ width: w, height: h, data }: Sample) {
  const map = new Uint8Array(w * h);
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x,
        v = data[i];
      if (Math.abs(data[i + 1] - v) > 25 || Math.abs(data[i + w] - v) > 25) map[i] = 1;
    }
  return map;
}

function lostWriting(before: Sample, after: Sample) {
  const old = marks(before),
    next = marks(after);
  const w = before.width;
  let total = 0,
    missing = 0;
  for (let i = 0; i < old.length; i++) {
    if (!old[i]) continue;
    total++;
    let nearby = false;
    for (let row = i - w; row <= i + w; row += w) {
      if (next[row - 1] || next[row] || next[row + 1]) {
        nearby = true;
        break;
      }
    }
    if (!nearby) missing++;
  }
  return missing > old.length * 0.004 && missing > total * 0.43;
}

// A locally dark/bright slab is more likely to be a sleeve, hand or shadow
// than erased writing. Ignore global exposure shifts when comparing tiles.
function obstructed(a: Sample, b: Sample) {
  const deltas: number[] = [];
  const { width: w, height: h } = a;
  for (let y = 0; y <= h - 8; y += 8)
    for (let x = 0; x <= w - 8; x += 8) {
      let sum = 0;
      for (let j = y; j < y + 8; j++)
        for (let i = j * w + x; i < j * w + x + 8; i++) sum += b.data[i] - a.data[i];
      deltas.push(sum / 64);
    }
  deltas.sort((x, y) => x - y);
  const median = deltas[Math.floor(deltas.length / 2)];
  return deltas.filter((v) => Math.abs(v - median) > 50).length > deltas.length * 0.09;
}

export class PageDetector {
  private anchor?: Sample;
  private last?: Sample;
  private stableCount = 0;

  observe(frame: Sample): Decision {
    if (!this.anchor || changed(this.anchor, frame) > 0.012) {
      this.anchor = frame;
      this.stableCount = 0;
    }
    this.stableCount++;
    if (this.stableCount < 3 || frame.at - this.anchor.at < 460) return { settled: false };
    const before = this.last;
    if (before && obstructed(before, frame)) {
      // A permanent new scene must not lock the detector indefinitely.
      if (frame.at - this.anchor.at < 4500) return { settled: false };
      this.last = frame;
      return { settled: true };
    }
    this.last = frame;
    if (before && lostWriting(before, frame)) return { settled: true, save: before.at };
    return { settled: true };
  }
}

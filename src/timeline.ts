/** A rolling, in-memory window of compressed stills, never video or audio. */
export class Rewind<T extends { at: number; bytes: number }> {
  readonly frames: T[] = [];
  private used = 0;
  private readonly windowMs: number;
  private readonly maxBytes: number;
  constructor(windowMs = 20_000, maxBytes = 16 * 1024 ** 2) {
    this.windowMs = windowMs;
    this.maxBytes = maxBytes;
  }
  push(frame: T) {
    this.frames.push(frame);
    this.used += frame.bytes;
    while (
      this.frames.length &&
      (this.frames[0].at < frame.at - this.windowMs || this.used > this.maxBytes)
    ) {
      this.used -= this.frames.shift()!.bytes;
    }
  }
}

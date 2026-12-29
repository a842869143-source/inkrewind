import type { Notes } from './marks.ts';
import { PageDetector, type Sample } from './detector.ts';
import { Rewind } from './timeline.ts';

export interface Frame {
  image: Blob;
  thumb: string;
  width: number;
  height: number;
  at: number;
  bytes: number;
}
export interface Page extends Frame {
  kind: 'auto' | 'manual' | 'rewind' | 'import' | 'example';
  masks: Box[];
  notes: Notes;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
export function jpeg(c: HTMLCanvasElement, quality = 0.88): Promise<Blob> {
  return new Promise((resolve, reject) =>
    c.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('JPEG encoding failed'))),
      'image/jpeg',
      quality,
    ),
  );
}
export function thumb(c: HTMLCanvasElement, width = 248) {
  const preview = canvas(width, Math.round((width * c.height) / c.width));
  const pen = preview.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(c, 0, 0, preview.width, preview.height);
  return preview.toDataURL('image/jpeg', 0.85);
}

export async function still(c: HTMLCanvasElement, at: number, thumbWidth = 248): Promise<Frame> {
  const preview = thumb(c, thumbWidth);
  const { width, height } = c;
  const image = await jpeg(c);
  return { image, width, height, at, thumb: preview, bytes: image.size + preview.length * 2 };
}

export function readSample(src: HTMLCanvasElement, small: HTMLCanvasElement, at: number): Sample {
  const { width, height } = small;
  const ctx = small.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, width, height);
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const data = new Uint8Array(width * height);
  for (let i = 0; i < data.length; i++) {
    data[i] = (rgba[4 * i] * 77 + rgba[4 * i + 1] * 150 + rgba[4 * i + 2] * 29) >> 8;
  }
  return { width, height, data, at };
}

export class Session {
  readonly small = canvas(160, 100);
  readonly detector = new PageDetector();
  readonly reel = new Rewind<Frame>();
  private previous?: Frame;
  settled = false;

  ingest(sample: Sample, frame: Frame) {
    const decision = this.detector.observe(sample);
    this.reel.push(frame);
    this.settled = decision.settled;
    const previous = this.previous;
    if (decision.settled) this.previous = frame;
    if (previous && decision.save === previous.at) return previous;
  }
}

export function drawCamera(c: HTMLCanvasElement, v: HTMLVideoElement, rotation: number) {
  const w = v.videoWidth,
    h = v.videoHeight;
  if (!w || !h) return false;
  const scale = Math.min(1, 1600 / Math.max(w, h));
  const width = Math.round((rotation % 180 ? h : w) * scale),
    height = Math.round((rotation % 180 ? w : h) * scale);
  if (c.width !== width || c.height !== height) {
    c.width = width;
    c.height = height;
  }
  const ctx = c.getContext('2d')!;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(v, (-w * scale) / 2, (-h * scale) / 2, w * scale, h * scale);
  ctx.restore();
  return true;
}

import { canvas, jpeg, thumb, type Page, type Box } from './capture.ts';
import { Notes, type Mark, type Ink } from './marks.ts';
import { layers } from './paint.ts';

// .inkrewind v1: "INKR", little-endian index length and CRC32, UTF-8 JSON index,
// then one JPEG per page in order. Keep pictures out of base64 and JSON.
const magic = 0x494e4b52;
const maxImages = 48 * 1024 ** 2;
const previewReserve = 32 * 1024;
const maxIndex = 8 * 1024 ** 2;
const maxPages = 80;
type Reason = 'invalid' | 'version' | 'limit' | 'image';
export class LessonError extends Error {
  readonly code: Reason;
  constructor(code: Reason) {
    super(code);
    this.name = 'LessonError';
    this.code = code;
  }
}
function check(ok: unknown, code: Reason = 'invalid'): asserts ok {
  if (!ok) throw new LessonError(code);
}

export function cleanLessonTitle(value: string) {
  const plain = value
    .normalize('NFC')
    .replace(
      /[\x00-\x1f\x7f-\x9f\u061c\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ud800-\udfff<>:"/\\|?*]/gu,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .replace(/^[ .]+/, '');
  const title = Array.from(plain)
    .slice(0, 64)
    .join('')
    .replace(/[ .]+$/, '');
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(title) ? '' : title;
}

// Accidental transfer damage, including bit flips inside otherwise decodable JPEGs.
const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n;
});
function checksum(bytes: Uint8Array) {
  let crc = -1;
  for (const byte of bytes) crc = (crc >>> 8) ^ table[(crc ^ byte) & 255];
  return ~crc >>> 0;
}

function record(v: unknown, keys: string): asserts v is Record<string, unknown> {
  check(typeof v === 'object' && v !== null && !Array.isArray(v));
  const fields = keys.split(' ');
  check(Object.keys(v).length === fields.length && fields.every((k) => Object.hasOwn(v, k)));
}
function integer(n: unknown, low: number, high: number): asserts n is number {
  check(typeof n === 'number' && Number.isInteger(n) && low <= n && n <= high);
}
function dimensions(width: number, height: number) {
  integer(width, 16, 2048);
  integer(height, 16, 2048);
  // Allow rounding when downscaling e.g. a 6:1 image to 2048 × 341.
  check(Math.max(width, height) <= 6 * Math.min(width, height) + 3);
}
function box(b: Box, width: number, height: number): Box {
  integer(b.x, 0, width);
  integer(b.y, 0, height);
  integer(b.w, 1, width - b.x);
  integer(b.h, 1, height - b.y);
  return { x: b.x, y: b.y, w: b.w, h: b.h };
}

// Never put editable handwriting behind a privacy mask in the file. A stroke
// touching a mask is omitted as a whole, including a line crossing between taps.
function overlaps({ points, width, kind }: Ink, b: Box) {
  const pad = width / 2 + 1;
  if (points.length === 2) {
    // A long diagonal's bounding box may contain a name far from the line.
    // Test the two page axes and the segment normal, plus the arrow tip.
    const [a, z] = points,
      dx = z.x - a.x,
      dy = z.y - a.y;
    const mx = b.x + b.w / 2,
      my = b.y + b.h / 2;
    const rx = b.w / 2 + pad,
      ry = b.h / 2 + pad;
    const head = kind === 'arrow' ? Math.min(width * 4.9, Math.hypot(dx, dy) * 0.48) : 0;
    if (Math.abs(z.x - mx) <= rx + head && Math.abs(z.y - my) <= ry + head) return true;
    return (
      Math.abs(a.x + dx / 2 - mx) <= rx + Math.abs(dx) / 2 &&
      Math.abs(a.y + dy / 2 - my) <= ry + Math.abs(dy) / 2 &&
      Math.abs((mx - a.x) * dy - (my - a.y) * dx) <= rx * Math.abs(dy) + ry * Math.abs(dx)
    );
  }
  return points.some((p, i) => {
    // Quadratic smoothing stays inside the hull of adjacent control points.
    const a = points[i - 1] ?? p,
      c = points[i + 1] ?? p;
    return (
      Math.min(a.x, p.x, c.x) - pad <= b.x + b.w &&
      Math.max(a.x, p.x, c.x) + pad >= b.x &&
      Math.min(a.y, p.y, c.y) - pad <= b.y + b.h &&
      Math.max(a.y, p.y, c.y) + pad >= b.y
    );
  });
}

function markReader() {
  let remaining = 150_000;
  return (marks: readonly Mark[], width: number, height: number, saving: boolean) => {
    check(Array.isArray(marks));
    check(marks.length <= 256, 'limit');
    return marks.map((m: Mark): Mark => {
      check(m && typeof m === 'object');
      if (m.kind === 'question') {
        if (!saving) record(m, 'kind x y w h');
        return { kind: 'question', ...box(m, width, height) };
      }
      if (!saving) record(m, 'kind color width points');
      const { kind, color, points } = m;
      check(kind === 'pen' || kind === 'highlight' || kind === 'arrow');
      check(typeof color === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(color));
      check(Number.isFinite(m.width) && m.width > 0 && m.width <= 256);
      check(Array.isArray(points) && points.length > 0);
      check(
        points.length <= (kind === 'arrow' ? 2 : 3000) && (remaining -= points.length) >= 0,
        'limit',
      );
      return {
        kind,
        color,
        width: m.width,
        points: points.map((p) => {
          if (!saving) record(p, 'x y');
          let { x, y } = p;
          check(Number.isFinite(x) && Number.isFinite(y));
          // Snapping a line at 45° can move its endpoint past the page.
          if (saving) {
            x = Math.max(0, Math.min(width, x));
            y = Math.max(0, Math.min(height, y));
          }
          check(x >= 0 && y >= 0 && x <= width && y <= height);
          return { x, y };
        }),
      };
    });
  };
}

type Entry = { width: number; height: number; size: number; crc: number; marks: Mark[] };
type Index = { version: 1; title: string; current: number; pages: Entry[] };

// Check the frame header *before* allocating a browser bitmap. An untrusted
// index cannot make a large JPEG safe merely by declaring a small width.
function inspectImage(bytes: Uint8Array, width: number, height: number) {
  const n = bytes.length;
  check(
    bytes[0] === 255 && bytes[1] === 216 && bytes[n - 2] === 255 && bytes[n - 1] === 217,
    'image',
  );
  let found = false;
  for (let at = 2; at + 4 <= n;) {
    check(bytes[at++] === 255, 'image');
    while (bytes[at] === 255) at++;
    const marker = bytes[at++];
    const size = bytes[at] * 256 + bytes[at + 1];
    check(size >= 2 && at + size <= n - 2, 'image');
    if (marker === 218) {
      check(found, 'image');
      return;
    }
    if (marker >= 192 && marker <= 207 && marker !== 196) {
      check(
        !found && [192, 193, 194].includes(marker) && size >= 11 && bytes[at + 2] === 8,
        'image',
      );
      check(
        bytes[at + 3] * 256 + bytes[at + 4] === height &&
          bytes[at + 5] * 256 + bytes[at + 6] === width,
        'image',
      );
      found = true;
    }
    at += size;
  }
  throw new LessonError('image');
}

async function raster(image: Blob, width: number, height: number, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const bmp = await createImageBitmap(image).catch(() => {
    throw new LessonError('image');
  });
  try {
    signal?.throwIfAborted();
    check(bmp.width === width && bmp.height === height, 'image');
    const c = canvas(width, height);
    const ctx = c.getContext('2d');
    check(ctx, 'image');
    ctx.drawImage(bmp, 0, 0);
    return { c, ctx };
  } finally {
    bmp.close();
  }
}

// Only pictures freshly encoded here are safe to reuse. Never carry a foreign
// JPEG's EXIF, thumbnail or trailing data through to a plain PDF export.
const sanitized = new WeakSet<Blob>();
async function encode(c: HTMLCanvasElement, budget: number, signal?: AbortSignal) {
  for (const quality of [0.92, 0.88, 0.76, 0.52, 0.28]) {
    signal?.throwIfAborted();
    const image = await jpeg(c, quality).catch(() => {
      throw new LessonError('image');
    });
    check(image.type === 'image/jpeg', 'image');
    if (image.size <= budget) {
      sanitized.add(image);
      return image;
    }
  }
  throw new LessonError('limit');
}

function previewWithin(c: HTMLCanvasElement, budget: number) {
  for (const width of [248, 160, 96, 48, 24, 16]) {
    const url = thumb(c, width);
    check(url.startsWith('data:image/jpeg'), 'image');
    if (2 * url.length <= budget) return url;
  }
  throw new LessonError('limit');
}

export async function saveLesson(
  pages: readonly Page[],
  current = 0,
  signal?: AbortSignal,
  title = '',
): Promise<Blob> {
  signal?.throwIfAborted();
  check(pages.length > 0);
  check(pages.length <= maxPages, 'limit');
  integer(current, 0, pages.length - 1);
  const readMarks = markReader();
  // Freeze the entire selection and editable geometry before the first await.
  const frozen = pages.map(({ width, height, image, masks, notes }) => {
    dimensions(width, height);
    check(image.type === 'image/jpeg', 'image');
    const covers = masks.map((b) => box(b, width, height));
    const marks = readMarks(notes.marks, width, height, true).filter(
      (m) => m.kind === 'question' || !covers.some((b) => overlaps(m, b)),
    );
    return { width, height, image, covers, marks };
  });
  const index: Index = { version: 1, title: cleanLessonTitle(title), current, pages: [] };
  const images: Blob[] = [];
  // Leave room for each regenerated thumbnail and a small fixed JPEG header.
  // Share the rest by compressed size so a single busy page can use more.
  const original = frozen.reduce((sum, p) => sum + p.image.size, 0);
  check(original > 0 && original <= maxImages, 'limit');
  const base = 8192;
  const share = (maxImages - frozen.length * (previewReserve + base)) / original;
  for (const page of frozen) {
    const { width, height, covers, marks } = page;
    let image = page.image;
    const budget = base + Math.floor(image.size * share);
    if (covers.length || !sanitized.has(image) || image.size > budget) {
      const { c, ctx } = await raster(image, width, height, signal);
      try {
        layers(ctx, [], covers, 'clean');
        image = await encode(c, budget, signal);
      } finally {
        c.width = 1;
      }
    }
    signal?.throwIfAborted();
    const data = new Uint8Array(await image.arrayBuffer());
    inspectImage(data, width, height);
    index.pages.push({ width, height, size: image.size, crc: checksum(data), marks });
    images.push(image);
  }
  signal?.throwIfAborted();
  const metadata = new TextEncoder().encode(JSON.stringify(index));
  check(metadata.length <= maxIndex, 'limit');
  const header = new DataView(new ArrayBuffer(12));
  header.setUint32(0, magic);
  header.setUint32(4, metadata.length, true);
  header.setUint32(8, checksum(metadata), true);
  return new Blob([header.buffer, metadata, ...images], { type: 'application/octet-stream' });
}

async function readIndex(file: Blob) {
  check(file.size >= 12);
  check(file.size <= 12 + maxIndex + maxImages, 'limit');
  const header = new DataView(await file.slice(0, 12).arrayBuffer());
  check(header.getUint32(0) === magic);
  const size = header.getUint32(4, true);
  check(size <= maxIndex && file.size <= 12 + size + maxImages, 'limit');
  check(size > 0 && 12 + size < file.size);
  const bytes = new Uint8Array(await file.slice(12, 12 + size).arrayBuffer());
  check(checksum(bytes) === header.getUint32(8, true));
  let index: Index;
  try {
    index = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new LessonError('invalid');
  }
  record(index, 'version title current pages');
  check(index.version === 1, 'version');
  check(typeof index.title === 'string' && index.title.length <= 128);
  check(Array.isArray(index.pages) && index.pages.length);
  check(index.pages.length <= maxPages, 'limit');
  integer(index.current, 0, index.pages.length - 1);
  const readMarks = markReader();
  let end = 12 + size;
  for (const entry of index.pages) {
    record(entry, 'width height size crc marks');
    dimensions(entry.width, entry.height);
    integer(entry.size, 1, maxImages);
    integer(entry.crc, 0, 0xffffffff);
    entry.marks = readMarks(entry.marks, entry.width, entry.height, false);
    end += entry.size;
  }
  check(end === file.size);
  return { index, offset: 12 + size };
}

export async function openLesson(file: Blob, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const { index, offset } = await readIndex(file);
  let start = offset;
  const extra = Math.floor((maxImages - (file.size - offset)) / index.pages.length);
  check(extra >= previewReserve, 'limit');
  const pages: Page[] = [];
  // No callbacks commit partial pages. A damaged final sheet aborts the whole import.
  for (const { width, height, size, crc, marks } of index.pages) {
    signal?.throwIfAborted();
    const part = file.slice(start, start + size, 'image/jpeg');
    start += size;
    const data = new Uint8Array(await part.arrayBuffer());
    check(checksum(data) === crc);
    inspectImage(data, width, height);
    const { c, ctx } = await raster(part, width, height, signal);
    try {
      // Different browsers need not produce the same number of JPEG bytes.
      const budget = size + extra;
      const image = await encode(c, budget - previewReserve / 2, signal);
      signal?.throwIfAborted();
      const notes = new Notes();
      notes.marks.push(...marks);
      layers(ctx, marks, [], 'screen');
      const preview = previewWithin(c, budget - image.size);
      const used = image.size + 2 * preview.length;
      pages.push({
        width,
        height,
        image,
        thumb: preview,
        at: 0,
        bytes: used,
        kind: 'import',
        notes,
        masks: [],
      });
    } finally {
      c.width = 1;
    }
  }
  return { pages, current: index.current, title: cleanLessonTitle(index.title) };
}

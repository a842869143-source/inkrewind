import type { Point } from './marks.ts';

export const shapes = ['line', 'rectangle', 'ellipse', 'triangle', 'square', 'circle'] as const;
export type Shape = (typeof shapes)[number];
export function isShape(tool: string | undefined): tool is Shape {
  return shapes.some((shape) => tool === shape);
}

const paths = {
  shapes: 'M3 13V4H12V8M17 4L22 13H12ZM10 10a6 6 0 1 0 4 6',
  line: 'M6 18 18 6M3 19a2 2 0 1 0 4 0 2 2 0 0 0-4 0M17 5a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
  rectangle: 'M2 5h20v14H2Z',
  ellipse: 'M2 12a10 7 0 1 0 20 0 10 7 0 1 0-20 0Z',
  triangle: 'M12 3 22 20H2Z',
  square: 'M4 4h16v16H4Z',
  circle: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0Z',
};
export function shapeIcon(shape: Shape | 'shapes') {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[shape]}"/></svg>`;
}

type Bounds = { width: number; height: number };

// Quantize to 45 degrees before clipping, so the angle stays exact at page edges.
export function snappedEnd(start: Point, end: Point, { width, height }: Bounds): Point {
  const step = Math.PI / 4;
  const angle = step * Math.round(Math.atan2(end.y - start.y, end.x - start.x) / step);
  const dx = Math.round(Math.cos(angle));
  const dy = Math.round(Math.sin(angle));
  const limit = (at: number, d: number, max: number) => (!d ? Infinity : d > 0 ? max - at : at);
  const length = Math.min(
    Math.hypot(end.x - start.x, end.y - start.y) / Math.hypot(dx, dy),
    limit(start.x, dx, width),
    limit(start.y, dy, height),
  );
  return { x: start.x + dx * length, y: start.y + dy * length };
}

// Shapes are ordinary pen strokes. Repeat each interior vertex so that the
// freehand midpoint smoother in paint.ts draws a sharp corner. Every outline
// takes one undo step and travels unchanged through version 1 lesson files.
function polygon(first: Point, ...vertices: Point[]) {
  return [first, ...vertices.flatMap((p) => [p, p]), first];
}

export function shapePoints(
  shape: Shape,
  a: Point,
  b: Point,
  page: Bounds,
  shift = false,
): Point[] {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const min = (Math.min(page.width, page.height) / 900) * 6;
  if (Math.hypot(dx, dy) < min) return [a];
  if (shape === 'line') return [a, shift ? snappedEnd(a, b, page) : b];

  let x = b.x,
    y = b.y;
  if (shift || shape === 'square' || shape === 'circle') {
    const ratio = shape === 'triangle' ? Math.sqrt(3) / 2 : 1;
    const right = dx > 0 || (!dx && a.x <= page.width / 2);
    const down = dy > 0 || (!dy && a.y <= page.height / 2);
    const width = Math.min(
      Math.max(Math.abs(dx), Math.abs(dy) / ratio),
      right ? page.width - a.x : a.x,
      (down ? page.height - a.y : a.y) / ratio,
    );
    x = a.x + (right ? width : -width);
    y = a.y + (down ? width : -width) * ratio;
  }
  if (Math.abs(x - a.x) < min || Math.abs(y - a.y) < min) return [a];
  if (shape === 'rectangle' || shape === 'square') {
    return polygon(a, { x, y: a.y }, { x, y }, { x: a.x, y });
  }
  const cx = (a.x + x) / 2;
  if (shape === 'triangle') return polygon({ x: cx, y: a.y }, { x, y }, { x: a.x, y });

  const cy = (a.y + y) / 2;
  const rx = (x - a.x) / 2,
    ry = (y - a.y) / 2;
  const points = Array.from({ length: 64 }, (_, i) => {
    const angle = (i * Math.PI) / 32;
    return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
  });
  points.push(points[0]);
  return points;
}

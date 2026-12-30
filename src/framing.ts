import type { Box, Page } from './capture.ts';
import { Notes, contains, type Mark, type Point } from './marks.ts';

export interface Size {
  width: number;
  height: number;
}
export const whole = ({ width, height }: Size): Box => ({ x: 0, y: 0, w: width, h: height });
export const sizeAfter = (size: Size, turns: number): Size =>
  turns % 2
    ? { width: size.height, height: size.width }
    : { width: size.width, height: size.height };

// Coordinates denote the edges of pixels, so a clockwise turn maps a box
// ending at the bottom boundary to one touching the new left boundary.
function turn({ x, y }: Point, { width, height }: Size, turns: number): Point {
  switch (turns) {
    case 1:
      return { x: height - y, y: x };
    case 2:
      return { x: width - x, y: height - y };
    case 3:
      return { x: y, y: width - x };
    default:
      return { x, y };
  }
}
export function turnBox(box: Box, size: Size, turns: number): Box {
  const a = turn(box, size, turns),
    b = turn({ x: box.x + box.w, y: box.y + box.h }, size, turns);
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y),
  };
}
export function canTrim(box: Box, size: Size) {
  return (
    [box.x, box.y, box.w, box.h].every(Number.isInteger) &&
    box.x >= 0 &&
    box.y >= 0 &&
    box.x + box.w <= size.width &&
    box.y + box.h <= size.height &&
    Math.min(box.w, box.h) >= 16 &&
    Math.max(box.w, box.h) <= Math.min(box.w, box.h) * 6 + 3
  );
}

// Clip both kinds of covers exactly, even if only one pixel remains. A
// partly cut stroke cannot be restored as an editable path outside the
// page, and joining disconnected points would draw a line the user never drew.
export function frameLayers(
  page: Pick<Page, 'notes' | 'masks' | 'width' | 'height'>,
  turns: number,
  crop = whole(sizeAfter(page, turns)),
) {
  function clip(b: Box): Box[] {
    const r = turnBox(b, page, turns);
    const x = Math.max(0, r.x - crop.x),
      y = Math.max(0, r.y - crop.y);
    const w = Math.min(crop.w, r.x + r.w - crop.x) - x,
      h = Math.min(crop.h, r.y + r.h - crop.y) - y;
    return w > 0 && h > 0 ? [{ x, y, w, h }] : [];
  }
  const notes = new Notes();
  for (const m of page.notes.marks) {
    if (m.kind === 'question') {
      const [area] = clip(m);
      if (area) notes.marks.push({ kind: 'question', ...area });
    } else {
      const turned = m.points.map((p) => turn(p, page, turns));
      if (turned.every((p) => contains(crop, p))) {
        const copy: Mark = {
          ...m,
          points: turned.map((p) => ({ x: p.x - crop.x, y: p.y - crop.y })),
        };
        notes.marks.push(copy);
      }
    }
  }
  return {
    notes,
    masks: page.masks.flatMap(clip),
    removed: page.notes.marks.length - notes.marks.length,
  };
}

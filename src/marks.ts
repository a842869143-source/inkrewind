import type { Box } from './capture.ts';

export type Point = { x: number; y: number };
export type Tool = 'pen' | 'highlight' | 'arrow' | 'eraser' | 'question' | 'laser';
export type Ink = {
  kind: 'pen' | 'highlight' | 'arrow';
  points: Point[];
  color: string;
  width: number;
};
export type Answer = Box & { kind: 'question' };
export type Mark = Ink | Answer;
export type Edition = 'lesson' | 'practice' | 'clean';
export const answers = (marks: readonly Mark[]) =>
  marks.filter((m): m is Answer => m.kind === 'question');

// History contains edit operations, never copies of classroom images. Revealing
// a box is a temporary viewing choice. It cannot change a printed worksheet.
type Change = { index: number; removed: Mark[]; added: Mark[] };
export class Notes {
  readonly marks: Mark[] = [];
  readonly revealed = new Set<Answer>();
  private past: Change[] = [];
  private future: Change[] = [];
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
  private apply(change: Change, forward: boolean) {
    const { index, removed, added } = change;
    const old = forward ? removed : added;
    const next = forward ? added : removed;
    for (const mark of old) if (mark.kind === 'question') this.revealed.delete(mark);
    this.marks.splice(index, old.length, ...next);
  }
  private commit(change: Change) {
    this.apply(change, true);
    this.past.push(change);
    if (this.past.length > 64) this.past.shift();
    this.future.length = 0;
  }
  add(...added: Mark[]) {
    if (!added.length || this.marks.length + added.length > 256) return false;
    this.commit({ index: this.marks.length, removed: [], added });
    return true;
  }
  remove(mark: Mark) {
    const index = this.marks.indexOf(mark);
    if (index !== -1) this.commit({ index, removed: [mark], added: [] });
  }
  undo() {
    const edit = this.past.pop();
    if (edit) {
      this.apply(edit, false);
      this.future.push(edit);
    }
  }
  redo() {
    const edit = this.future.pop();
    if (edit) {
      this.apply(edit, true);
      this.past.push(edit);
    }
  }
}

export function fitPoint(
  rect: { left: number; top: number; width: number; height: number },
  w: number,
  h: number,
  clientX: number,
  clientY: number,
  clamp = false,
): Point | undefined {
  // Fullscreen canvases use object-fit: contain. Ignore their letterbox bars.
  const scale = Math.min(rect.width / w, rect.height / h);
  if (!(scale > 0)) return;
  const x = (clientX - rect.left - rect.width / 2) / scale + w / 2;
  const y = (clientY - rect.top - rect.height / 2) / scale + h / 2;
  if (!clamp && (x < 0 || x > w || y < 0 || y > h)) return;
  return { x: Math.max(0, Math.min(w, x)), y: Math.max(0, Math.min(h, y)) };
}
export function rectangle(a: Point, b: Point): Box {
  const x = Math.floor(Math.min(a.x, b.x)),
    y = Math.floor(Math.min(a.y, b.y));
  return { x, y, w: Math.ceil(Math.max(a.x, b.x)) - x, h: Math.ceil(Math.max(a.y, b.y)) - y };
}
export const contains = (b: Box, p: Point) =>
  p.x >= b.x && p.y >= b.y && p.x <= b.x + b.w && p.y <= b.y + b.h;
export function hit(mark: Mark, p: Point, tolerance: number) {
  if (mark.kind === 'question') return contains(mark, p);
  return mark.points.some((b, i) => {
    const a = mark.points[i - 1] ?? b,
      dx = b.x - a.x,
      dy = b.y - a.y;
    const t = Math.max(
      0,
      Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)),
    );
    return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)) <= mark.width / 2 + tolerance;
  });
}

// These are authored regions on the built-in geometry sheets only.
export function sampleAnswers(index: number): Answer[] {
  const regions = [
    [
      [1111, 214, 300, 104],
      [61, 318, 632, 162],
      [62, 540, 618, 165],
    ],
    [
      [789, 392, 557, 136],
      [837, 549, 497, 147],
      [446, 342, 151, 121],
    ],
    [
      [69, 391, 535, 210],
      [70, 612, 573, 150],
      [673, 739, 706, 97],
    ],
  ];
  return regions[index].map(([x, y, w, h]) => ({ kind: 'question', x, y, w, h }));
}

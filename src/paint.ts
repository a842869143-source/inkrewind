import type { Box } from './capture.ts';
import type { Answer, Ink, Mark } from './marks.ts';
import { answers } from './marks.ts';

export function ink(ctx: CanvasRenderingContext2D, mark: Ink) {
  const { kind, points, width, color } = mark,
    first = points[0],
    last = points.at(-1)!;
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  if (kind === 'highlight') {
    // A real marker tints the paper and leaves dark type legible.
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.49;
  }
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  if (points.length < 2) {
    ctx.arc(first.x, first.y, width / 2, 0, 2 * Math.PI);
    ctx.fill();
  } else if (kind === 'arrow') {
    const slope = Math.atan2(last.y - first.y, last.x - first.x);
    const head = Math.min(width * 4.9, Math.hypot(last.y - first.y, last.x - first.x) * 0.48);
    ctx.lineTo(last.x, last.y);
    for (const offset of [-0.55, 0.55]) {
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(
        last.x - Math.cos(slope + offset) * head,
        last.y - Math.sin(slope + offset) * head,
      );
    }
    ctx.stroke();
  } else {
    for (let i = 1; i < points.length - 1; i++) {
      const a = points[i],
        b = points[i + 1];
      ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
  ctx.restore();
}

function hide(ctx: CanvasRenderingContext2D, box: Answer, index: number, printed: boolean) {
  const { x, y, w, h } = box;
  const unit = Math.min(ctx.canvas.width, ctx.canvas.height) / 900;
  ctx.save();
  ctx.fillStyle = printed ? '#fffdf4' : '#ffe895';
  ctx.fillRect(x, y, w, h);
  const inset = Math.min(w * 0.09, h * 0.09, 5 * unit);
  ctx.lineWidth = Math.max(1, 2 * unit);
  ctx.setLineDash([8 * unit, 6 * unit]);
  ctx.strokeStyle = printed ? '#758886' : '#b58013';
  ctx.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
  const radius = Math.min(printed ? 18 * unit : 28 * unit, h * 0.31, w * 0.24);
  if (radius >= 4) {
    const cx = printed ? x + inset + radius * 1.4 : x + w / 2;
    const cy = printed ? y + inset + radius * 1.35 : y + h / 2;
    ctx.fillStyle = printed ? '#e4f1ec' : '#0e5246';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = printed ? '#114e45' : '#fffbea';
    ctx.font = '750 ' + radius * 1.18 + 'px Jakarta, sans-serif';
    ctx.fillText(String(index + 1), cx, cy, radius * 1.6);
  }
  ctx.restore();
}

// Composite only into a fresh rendering of the source. Masks must be the
// very last paint operation, including for plain and practice exports.
export function layers(
  ctx: CanvasRenderingContext2D,
  marks: readonly Mark[],
  masks: readonly Box[],
  mode: 'lesson' | 'practice' | 'clean' | 'screen',
  shown?: ReadonlySet<Answer>,
) {
  if (mode === 'lesson' || mode === 'screen') {
    for (const mark of marks) if (mark.kind !== 'question') ink(ctx, mark);
  }
  if (mode === 'practice' || mode === 'screen') {
    answers(marks).forEach((box, i) => {
      if (mode === 'practice' || !shown?.has(box)) hide(ctx, box, i, mode === 'practice');
    });
  }
  ctx.fillStyle = '#131923';
  for (const { x, y, w, h } of masks) ctx.fillRect(x, y, w, h);
}

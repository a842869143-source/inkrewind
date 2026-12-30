import { action, button, el, t, toast } from './ui.ts';
import {
  answers,
  contains,
  fitPoint,
  hit,
  rectangle,
  sampleAnswers,
  type Ink,
  type Mark,
  type Point,
  type Tool,
} from './marks.ts';
import { thumb, type Frame, type Page } from './capture.ts';
import { layers } from './paint.ts';
import { laserPointer } from './laser.ts';

const pens = ['pen', 'highlight', 'arrow', 'eraser'] as const;
const tools = ['laser', 'draw', 'question'] as const;
const palette = [
  [
    ['#da3934', t('朱红', 'Red')],
    ['#155bbe', t('蓝', 'Blue')],
    ['#008366', t('绿', 'Green')],
    ['#202932', t('墨黑', 'Ink')],
  ],
  [
    ['#ffce18', t('黄', 'Yellow')],
    ['#36dfa4', t('薄荷', 'Mint')],
    ['#52adff', t('天蓝', 'Sky')],
    ['#ff7ca7', t('粉', 'Pink')],
  ],
];
export const teachingMarkup = {
  buttons: `<div id="teachbar" role="group" aria-label="${t('讲解工具', 'Teaching tools')}">
    ${action('laser', 'laser', t('激光笔', 'Laser'))}
    ${action('draw', 'pen', t('批注', 'Annotate'))}
    ${action('question', 'question', t('遮答案', 'Hide answers'))}
  </div>`,
  shelf: `<div id="teachShelf" hidden>
    <div id="laserHint" hidden>${t('按住拖动，松手后轨迹消失', 'Drag to point. Your trail fades on release.')}</div>
    <div id="inkOptions" hidden>
      <div class="instruments">
        ${action('pen', 'pen', t('画笔', 'Pen'), 'square', true)}
        ${action('highlight', 'highlight', t('荧光笔', 'Highlighter'), 'square', true)}
        ${action('arrow', 'arrow', t('箭头', 'Arrow'), 'square', true)}
        ${action('eraser', 'eraser', t('点按擦除一笔或一个遮挡', 'Erase a stroke or cover'), 'square', true)}
      </div>
      <div id="swatches" role="group" aria-label="${t('颜色', 'Color')}">
        ${palette[0].map((_, i) => `<button type="button" class="square swatch" id="color${i}"></button>`).join('')}
      </div>
      ${action('weight', 'weight', t('加粗', 'Thicker strokes'), 'square', true)}
      <span id="inkHint"></span>
    </div>
    <div id="questionOptions" hidden>
      <span id="quizHint"></span><span id="progress" aria-live="polite"></span>
      ${action('revealNext', 'show', t('揭晓下一步', 'Reveal next'))}
      ${action('resetAnswers', 'reset', t('重新遮住', 'Hide again'), 'square', true)}
    </div>
    <div id="editHistory">
      ${action('undoNote', 'undo', t('撤销批注或答案框', 'Undo annotation'), 'square', true)}
      ${action('redoNote', 'redo', t('重做批注或答案框', 'Redo annotation'), 'square', true)}
    </div>
    ${action('endTool', 'check', t('完成', 'Done'), 'primary')}
  </div>`,
};

type State = {
  page: () => Page | undefined;
  frame: () => Frame | undefined;
  canPin: () => boolean;
  sample: (page: Page) => number | undefined;
  pin: () => Page | undefined;
  prepare: () => void;
  change: () => void;
};
type Gesture = { page: Page; id: number; start: Point; mark: Mark };
const pressed = (id: string, on: boolean) => button(id).setAttribute('aria-pressed', String(on));
export function teaching(state: State) {
  const workspace = el('workspace'),
    stage = el('stage'),
    review = el<HTMLCanvasElement>('review');
  const ctx = review.getContext('2d')!;
  const clearLaser = laserPointer(stage);
  let drawing: Gesture | undefined;
  let tap: { mark: Mark; id: number; x: number; y: number } | undefined;
  let bitmap: ImageBitmap | undefined;
  let current: Frame | undefined;
  let epoch = 0;
  let tool: Tool | undefined;
  let lastPen: Ink['kind'] = 'pen';
  let thick = false;
  const colors = [0, 0];
  let pendingThumb = false;
  let frameRequest = 0;
  let pendingReveal = 0;
  let menuOpen = false;
  function paint() {
    cancelAnimationFrame(frameRequest);
    frameRequest = 0;
    if (!bitmap) return;
    const page = state.page();
    ctx.drawImage(bitmap, 0, 0);
    if (!page) return;
    const { marks, revealed } = page.notes;
    layers(ctx, drawing ? [...marks, drawing.mark] : marks, page.masks, 'screen', revealed);
  }
  function preview() {
    if (!frameRequest) frameRequest = requestAnimationFrame(paint);
  }
  function updateThumb() {
    const page = state.page();
    if (!page) return;
    if (!bitmap) {
      pendingThumb = true;
      return;
    }
    pendingThumb = false;
    // Thumbnails stay closed even if the presenter has revealed every answer.
    ctx.drawImage(bitmap, 0, 0);
    layers(ctx, page.notes.marks, page.masks, 'screen');
    page.thumb = thumb(review, state.sample(page) !== undefined ? 500 : 248);
    page.bytes = page.image.size + 2 * page.thumb.length;
    paint();
    state.change();
  }
  async function show(frame: Frame, token: number) {
    try {
      const img = await createImageBitmap(frame.image);
      if (epoch !== token) {
        img.close();
        return;
      }
      bitmap = img;
      review.width = img.width;
      review.height = img.height;
      if (pendingThumb) updateThumb();
      else paint();
    } catch {
      if (epoch === token)
        toast(t('这一页读取失败，请重新打开。', 'Could not read this page. Open it again.'));
    }
  }
  function menu(open: boolean) {
    menuOpen = open;
    workspace.classList.toggle('tools-open', open);
    button('toolsToggle').setAttribute('aria-expanded', String(open));
  }
  function render() {
    const page = state.page();
    const grading = tool === 'question',
      pointing = tool === 'laser',
      inking = !!tool && !pointing && !grading;
    workspace.classList.toggle('teaching', !!tool);
    stage.classList.toggle('pointing', pointing);
    review.classList.toggle('writing', !!tool && !pointing);
    review.classList.toggle('erasing', tool === 'eraser');
    pressed('toolsToggle', !!tool);
    pressed('question', grading);
    pressed('draw', inking);
    pressed('laser', pointing);
    el('teachShelf').hidden = !tool;
    el('laserHint').hidden = !pointing;
    el('inkOptions').hidden = !inking;
    el('questionOptions').hidden = !grading;
    el('editHistory').hidden = pointing;
    if (!page || !tool || pointing) return;
    const { notes } = page;
    button('undoNote').disabled = !notes.canUndo;
    button('redoNote').disabled = !notes.canRedo;
    if (grading) {
      const count = answers(notes.marks).length;
      const seen = notes.revealed.size;
      el('quizHint').textContent = count
        ? t('点编号揭晓，拖动可再遮一处', 'Tap numbers to reveal or drag to cover more')
        : t('在纸上拖出矩形，遮住答案', 'Drag a box over an answer');
      el('progress').textContent = seen + ' / ' + count;
      for (const id of ['progress', 'revealNext', 'resetAnswers']) el(id).hidden = !count;
      button('revealNext').disabled = seen === count;
      button('resetAnswers').disabled = !seen;
    } else {
      for (const id of pens) pressed(id, tool === id);
      const erasing = tool === 'eraser';
      el('swatches').hidden = button('weight').hidden = erasing;
      pressed('weight', thick);
      el('inkHint').textContent = erasing
        ? t('点一下擦除一笔或一个答案框', 'Tap a stroke or cover to erase it')
        : t('按住 Shift 画直线', 'Hold Shift for a straight line');
      const p = Number(tool === 'highlight');
      palette[p].forEach(([color, title], i) => {
        const swatch = button('color' + i);
        swatch.style.setProperty('--color', color);
        swatch.setAttribute('aria-label', title);
        swatch.title = title;
        pressed(swatch.id, i === colors[p]);
      });
    }
  }
  function stop() {
    clearTimeout(pendingReveal);
    menu(false);
    tap = undefined;
    clearLaser();
    if (drawing) {
      drawing = undefined;
      paint();
    }
    tool = undefined;
    render();
  }
  function sync() {
    const frame = state.frame();
    if (current !== frame) {
      clearTimeout(pendingReveal);
      clearLaser();
      epoch++;
      bitmap?.close();
      bitmap = undefined;
      drawing = undefined;
      pendingThumb = false;
      tap = undefined;
      current = frame;
      ctx.clearRect(0, 0, review.width, review.height);
      if (frame) void show(frame, epoch);
      if (!state.page() && tool !== 'laser') stop();
      else render();
    }
    for (const id of [...tools, 'toolsToggle']) button(id).disabled = !state.canPin();
  }
  function select(next: Tool) {
    menu(false);
    if (next === tool) {
      stop();
      return;
    }
    if (!state.canPin()) return;
    stop();
    state.prepare();
    if (next !== 'laser') {
      const page = state.pin();
      if (!page) return;
      if (next === 'question') {
        const index = state.sample(page);
        if (index !== undefined && !answers(page.notes.marks).length) {
          if (page.notes.add(...sampleAnswers(index))) updateThumb();
        }
      }
    }
    tool = next;
    render();
  }
  function history(redo: boolean) {
    const page = state.page();
    if (!page || !tool || tool === 'laser') return;
    drawing = undefined;
    if (redo) page.notes.redo();
    else page.notes.undo();
    updateThumb();
    render();
  }
  function reveal(mark?: Mark) {
    const notes = state.page()?.notes;
    if (!notes || !mark || mark.kind !== 'question') return;
    notes.revealed.add(mark);
    paint();
    render();
  }
  function step(reverse: boolean) {
    clearTimeout(pendingReveal);
    const notes = state.page()?.notes;
    if (!notes) return false;
    if (reverse) {
      // A teacher may reveal out of order. Retrace the actual sequence.
      const last = Array.from(notes.revealed).at(-1);
      if (!last) return false;
      notes.revealed.delete(last);
      paint();
      render();
    } else {
      const next = answers(notes.marks).find((m) => !notes.revealed.has(m));
      if (!next) return false;
      reveal(next);
    }
    return true;
  }
  button('revealNext').onclick = () => {
    step(false);
  };
  button('resetAnswers').onclick = () => {
    state.page()?.notes.revealed.clear();
    paint();
    render();
  };
  button('toolsToggle').setAttribute('aria-controls', 'teachbar');
  button('toolsToggle').onclick = () => menu(!menuOpen);
  button('laser').onclick = () => select('laser');
  button('question').onclick = () => select('question');
  button('draw').onclick = () =>
    select(tool && tool !== 'question' && tool !== 'laser' ? tool : lastPen);
  button('endTool').onclick = stop;
  button('undoNote').onclick = () => history(false);
  button('redoNote').onclick = () => history(true);
  button('weight').onclick = () => {
    thick = !thick;
    render();
  };
  for (const id of pens)
    button(id).onclick = () => {
      if (id !== 'eraser') lastPen = id;
      tool = id;
      render();
    };
  palette[0].forEach((_, i) => {
    button('color' + i).onclick = () => {
      colors[Number(tool === 'highlight')] = i;
      render();
    };
  });
  const point = (e: PointerEvent, clamp = false) =>
    fitPoint(
      review.getBoundingClientRect(),
      review.width,
      review.height,
      e.clientX,
      e.clientY,
      clamp,
    );
  const unit = () => Math.min(review.width, review.height) / 900;
  review.addEventListener('pointerdown', (e) => {
    const page = state.page();
    if (!page || !bitmap || !e.isPrimary || e.button !== 0 || drawing || tap) return;
    const start = point(e);
    if (!start || tool === 'laser' || review.classList.contains('masking')) return;
    const notes = page.notes;
    const cover = answers(notes.marks)
      .reverse()
      .find((m) => !notes.revealed.has(m) && contains(m, start));
    if (tool === 'eraser') {
      const mark =
        cover ||
        [...notes.marks].reverse().find((m) => m.kind !== 'question' && hit(m, start, 14 * unit()));
      if (mark) {
        notes.remove(mark);
        updateThumb();
        render();
      }
      return;
    }
    if (!tool || tool === 'question') {
      if (cover && !stage.classList.contains('zoomed')) {
        review.setPointerCapture(e.pointerId);
        tap = { mark: cover, id: e.pointerId, x: e.clientX, y: e.clientY };
        return;
      }
      if (!tool) return;
    }
    e.preventDefault();
    review.setPointerCapture(e.pointerId);
    const p = Number(tool === 'highlight');
    const mark: Mark =
      tool === 'question'
        ? { kind: tool, ...rectangle(start, start) }
        : {
            kind: tool,
            points: [start],
            color: palette[p][colors[p]][0],
            width: (p ? 38 : 6.5) * unit() * (thick ? 1.8 : 1),
          };
    drawing = { page, id: e.pointerId, start, mark };
    preview();
  });
  function extend(e: PointerEvent) {
    if (!drawing || drawing.id !== e.pointerId) return;
    const { mark, start } = drawing;
    const next = point(e, true);
    if (!next) return;
    if (mark.kind === 'question') Object.assign(mark, rectangle(start, next));
    else {
      if (e.shiftKey || mark.kind === 'arrow') {
        if (e.shiftKey) {
          const angle = Math.PI / 4;
          const a = Math.round(Math.atan2(next.y - start.y, next.x - start.x) / angle) * angle;
          const dx = Math.cos(a),
            dy = Math.sin(a);
          const extent = (at: number, delta: number, limit: number) =>
            Math.abs(delta) < 1e-8 ? Infinity : (delta > 0 ? limit - at : -at) / delta;
          const d = Math.min(
            Math.hypot(next.y - start.y, next.x - start.x),
            extent(start.x, dx, review.width),
            extent(start.y, dy, review.height),
          );
          next.x = Math.max(0, Math.min(review.width, start.x + dx * d));
          next.y = Math.max(0, Math.min(review.height, start.y + dy * d));
        }
        mark.points = [start, next];
      } else {
        const last = mark.points.at(-1)!;
        if (Math.hypot(next.x - last.x, next.y - last.y) > unit() && mark.points.length < 3000)
          mark.points.push(next);
      }
    }
    preview();
  }
  review.addEventListener('pointermove', extend);
  review.addEventListener('pointerup', (e) => {
    if (tap?.id === e.pointerId) {
      const { x, y, mark } = tap;
      tap = undefined;
      if (Math.hypot(x - e.clientX, y - e.clientY) > 8) return;
      if (tool === 'question') reveal(mark);
      else {
        // Outside the answer tool a double click magnifies the worksheet.
        // Wait briefly so its first click does not uncover the answer.
        clearTimeout(pendingReveal);
        const page = state.page();
        pendingReveal = window.setTimeout(() => {
          if (
            page === state.page() &&
            page?.notes.marks.includes(mark) &&
            !tool &&
            !stage.classList.contains('zoomed') &&
            !document.querySelector('dialog[open]')
          )
            reveal(mark);
        }, 320);
      }
      return;
    }
    if (!drawing || drawing.id !== e.pointerId) return;
    extend(e);
    const { mark, page } = drawing;
    drawing = undefined;
    if (mark.kind === 'question' && (mark.w < 12 * unit() || mark.h < 12 * unit())) {
      paint();
      return;
    }
    if (!page.notes.add(mark))
      toast(t('本页标记已满，请先擦掉一些。', 'Page full. Erase a few marks first.'));
    updateThumb();
    render();
  });
  for (const event of ['pointercancel', 'lostpointercapture'] as const)
    review.addEventListener(event, (e) => {
      if (tap?.id === e.pointerId) tap = undefined;
      if (drawing?.id === e.pointerId) {
        drawing = undefined;
        paint();
      }
    });
  function shortcut(e: KeyboardEvent) {
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (tool && tool !== 'laser' && (key === 'z' || key === 'y')) {
        history(e.shiftKey || key === 'y');
        return true;
      }
      return false;
    }
    if (key === 'escape' && (tool || menuOpen)) {
      stop();
      return true;
    }
    if (key === ' ' && tool === 'question' && !(e.target as Element).closest('button')) {
      button('revealNext').click();
      return true;
    }
    const id = key === 'p' ? 'draw' : key === 'q' ? 'question' : key === 'l' ? 'laser' : '';
    if (!id) return false;
    if (!e.repeat) button(id).click();
    return true;
  }
  for (const [index, key] of ['L', 'P', 'Q'].entries()) {
    const b = button(tools[index]);
    b.setAttribute('aria-keyshortcuts', key);
    b.title += ' (' + key + ')';
  }
  document.addEventListener('pointerdown', (e) => {
    if (menuOpen && !(e.target as Element).closest('#teachbar,#toolsToggle')) menu(false);
  });
  menu(false);
  render();
  return { sync, stop, step, shortcut, updateThumb, active: () => !!tool };
}

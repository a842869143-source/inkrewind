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
import { isShape, shapeIcon, shapePoints, shapes, snappedEnd, type Shape } from './geometry.ts';

const shapeNames: Record<Shape, string> = {
  line: t('直线', 'Line'),
  rectangle: t('矩形', 'Rectangle'),
  ellipse: t('椭圆', 'Ellipse'),
  triangle: t('三角形', 'Triangle'),
  square: t('正方形', 'Square'),
  circle: t('正圆', 'Circle'),
};
const shapeLabel = t('几何图形', 'Shapes');
const hints: Record<Shape, string> = {
  line: t('按住 Shift 对齐到 45°', 'Hold Shift to snap to 45°'),
  rectangle: t('按住 Shift 画正方形', 'Hold Shift for a square'),
  ellipse: t('按住 Shift 画正圆', 'Hold Shift for a circle'),
  triangle: t('按住 Shift 画等边三角形', 'Hold Shift for equal sides'),
  square: t('拖动调整正方形大小', 'Drag to size the square'),
  circle: t('拖动调整圆的大小', 'Drag to size the circle'),
};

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
        <button type="button" class="square" id="shapeToggle" aria-keyshortcuts="G"
          aria-label="${shapeLabel}" title="${shapeLabel} (G)" aria-controls="shapeMenu"
          aria-expanded="false">${shapeIcon('shapes')}</button>
        <div id="shapeMenu" role="group" aria-label="${shapeLabel}" hidden>
          ${shapes.map((shape) => '<button type="button" id="shape-' + shape + '">' + shapeIcon(shape) + shapeNames[shape] + '</button>').join('')}
        </div>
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
  painted: (page: Page) => void;
};
type Instrument = Tool | Shape;
type Gesture = { page: Page; id: number; start: Point; mark: Mark; shape?: Shape };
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
  let tool: Instrument | undefined;
  let lastPen: Ink['kind'] | Shape = 'pen';
  let thick = false;
  const colors = [0, 0];
  const pendingThumb = new WeakSet<Page>();
  let frameRequest = 0;
  let pendingReveal = 0;
  let menuOpen = false;
  const shapeToggle = button('shapeToggle'),
    shapeMenu = el('shapeMenu');
  const shapeButtons = shapes.map((shape) => button('shape-' + shape));
  function paint() {
    cancelAnimationFrame(frameRequest);
    frameRequest = 0;
    if (!bitmap) return;
    const page = state.page();
    if (page && page !== current) return;
    ctx.drawImage(bitmap, 0, 0);
    if (!page) return;
    const { marks, revealed } = page.notes;
    const mark = drawing?.mark;
    const previewMark =
      mark && (!drawing?.shape || mark.kind === 'question' || mark.points.length > 1);
    layers(ctx, previewMark ? [...marks, mark] : marks, page.masks, 'screen', revealed);
    state.painted(page);
  }
  function preview() {
    if (!frameRequest) frameRequest = requestAnimationFrame(paint);
  }
  function updateThumb() {
    const page = state.page();
    if (!page) return;
    if (!bitmap) {
      pendingThumb.add(page);
      return;
    }
    pendingThumb.delete(page);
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
      review.setAttribute('aria-busy', 'false');
      const page = state.page();
      if (page && pendingThumb.has(page)) updateThumb();
      else paint();
    } catch {
      if (epoch === token) {
        review.setAttribute('aria-busy', 'false');
        toast(t('这一页读取失败，请重新打开。', 'Could not read this page. Open it again.'));
      }
    }
  }
  function closeShapes(restore = false) {
    if (shapeMenu.hidden) return;
    shapeMenu.hidden = true;
    shapeToggle.setAttribute('aria-expanded', 'false');
    if (restore) shapeToggle.focus({ preventScroll: true });
  }
  function cancelDrawing() {
    if (!drawing) return;
    drawing = undefined;
    paint();
  }
  function geometry() {
    if (!shapeMenu.hidden) {
      closeShapes(true);
      return;
    }
    if (!state.canPin()) return;
    if (!tool || tool === 'question' || tool === 'laser') select(lastPen);
    if (!state.page() || el('inkOptions').hidden) return;
    menu(false);
    cancelDrawing();
    shapeToggle.setAttribute('aria-expanded', 'true');
    shapeMenu.hidden = false;
    shapeButtons[isShape(tool) ? shapes.indexOf(tool) : 0].focus({ preventScroll: true });
  }
  function menu(open: boolean) {
    if (open) closeShapes();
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
      const shape = isShape(tool) ? tool : undefined;
      pressed('shapeToggle', !!shape);
      const symbol = shape ?? 'shapes';
      if (shapeToggle.dataset.icon !== symbol) {
        shapeToggle.innerHTML = shapeIcon(symbol);
        shapeToggle.dataset.icon = symbol;
        const label = shape ? shapeLabel + ' · ' + shapeNames[shape] : shapeLabel;
        shapeToggle.title = label + ' (G)';
        shapeToggle.setAttribute('aria-label', label);
        for (const name of shapes) pressed('shape-' + name, name === shape);
      }
      const erasing = tool === 'eraser';
      el('swatches').hidden = button('weight').hidden = erasing;
      pressed('weight', thick);
      el('inkHint').textContent = erasing
        ? t('点一下擦除一笔或一个答案框', 'Tap a stroke or cover to erase it')
        : shape
          ? hints[shape]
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
    closeShapes();
    tap = undefined;
    clearLaser();
    cancelDrawing();
    tool = undefined;
    render();
  }
  function sync() {
    const frame = state.frame();
    if (current !== frame) {
      closeShapes();
      clearTimeout(pendingReveal);
      clearLaser();
      epoch++;
      bitmap?.close();
      bitmap = undefined;
      drawing = undefined;
      review.setAttribute('aria-busy', String(!!frame));
      tap = undefined;
      current = frame;
      ctx.clearRect(0, 0, review.width, review.height);
      if (frame) void show(frame, epoch);
      if (!state.page() && tool !== 'laser') stop();
      else render();
    }
    for (const id of [...tools, 'toolsToggle']) button(id).disabled = !state.canPin();
  }
  function select(next: Instrument) {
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
    if (!page || !tool || tool === 'laser' || !bitmap) return;
    if (redo ? !page.notes.canRedo : !page.notes.canUndo) return;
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
  shapeToggle.onclick = geometry;
  shapeMenu.onkeydown = (e) => {
    const i = shapeButtons.indexOf(e.target as HTMLButtonElement);
    const shifts: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -3,
      ArrowDown: 3,
      Home: -i,
      End: shapes.length - 1 - i,
    };
    if (e.key === 'Escape') closeShapes(true);
    else if (Object.hasOwn(shifts, e.key)) {
      shapeButtons[(i + shifts[e.key] + shapes.length) % shapes.length].focus({
        preventScroll: true,
      });
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  shapeButtons.forEach((b, i) => {
    b.onclick = () => {
      cancelDrawing();
      closeShapes(true);
      lastPen = tool = shapes[i];
      render();
    };
  });
  const outsideShapes = (e: Event) => !(e.target as Element).closest('#shapeMenu,#shapeToggle');
  document.addEventListener('focusin', (e) => {
    if (!shapeMenu.hidden && outsideShapes(e)) closeShapes();
  });
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (shapeMenu.hidden || !outsideShapes(e)) return;
      closeShapes();
      // A tap on the paper to dismiss the picker must not ink or erase the page.
      if (stage.contains(e.target as Node)) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
  window.addEventListener('blur', () => {
    closeShapes();
    cancelDrawing();
    tap = undefined;
    clearTimeout(pendingReveal);
  });
  button('weight').onclick = () => {
    cancelDrawing();
    thick = !thick;
    render();
  };
  for (const id of pens)
    button(id).onclick = () => {
      closeShapes();
      cancelDrawing();
      if (id !== 'eraser') lastPen = id;
      tool = id;
      render();
    };
  palette[0].forEach((_, i) => {
    button('color' + i).onclick = () => {
      cancelDrawing();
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
            kind: isShape(tool) ? 'pen' : tool,
            points: [start],
            color: palette[p][colors[p]][0],
            width: (p ? 38 : 6.5) * unit() * (thick ? 1.8 : 1),
          };
    drawing = { page, id: e.pointerId, start, mark, shape: isShape(tool) ? tool : undefined };
    preview();
  });
  function extend(e: PointerEvent) {
    if (!drawing || drawing.id !== e.pointerId) return;
    const { mark, start } = drawing;
    const next = point(e, true);
    if (!next) return;
    if (mark.kind === 'question') Object.assign(mark, rectangle(start, next));
    else if (drawing.shape)
      mark.points = shapePoints(drawing.shape, start, next, review, e.shiftKey);
    else if (e.shiftKey || mark.kind === 'arrow')
      mark.points = [start, e.shiftKey ? snappedEnd(start, next, review) : next];
    else {
      const last = mark.points.at(-1)!;
      if (Math.hypot(next.x - last.x, next.y - last.y) > unit() && mark.points.length < 3000)
        mark.points.push(next);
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
    const { mark, page, shape } = drawing;
    drawing = undefined;
    if (
      page !== state.page() ||
      (shape && mark.kind !== 'question' && mark.points.length < 2) ||
      (mark.kind === 'question' && (mark.w < 12 * unit() || mark.h < 12 * unit()))
    ) {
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
    if (e.isComposing) return false;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (tool && tool !== 'laser' && (key === 'z' || key === 'y')) {
        history(e.shiftKey || key === 'y');
        return true;
      }
      return false;
    }
    if (key === 'g') {
      if (!e.repeat) geometry();
      return true;
    }
    if (key === 'escape' && !shapeMenu.hidden) {
      closeShapes(true);
      return true;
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
  return {
    sync,
    stop,
    step,
    shortcut,
    updateThumb,
    geometry,
    ready: () => !!bitmap && current === state.page(),
    active: () => !!tool,
  };
}

import { canvas, jpeg, thumb, type Box, type Page } from './capture.ts';
import { canTrim, frameLayers, sizeAfter, turnBox, whole } from './framing.ts';
import { rectangle, type Point } from './marks.ts';
import { layers } from './paint.ts';
import { action, button, el, modal, t } from './ui.ts';

type Drag = { id: number; corner: string; start: Point; original: Box };
export async function editFrame(page: Page, apply: (result: Page) => boolean) {
  let image: ImageBitmap | undefined;
  const dlg = modal(
    t('裁剪与旋转', 'Crop and rotate'),
    `
    <div class="trim-stage">
      <div id="trimArea" tabindex="0" role="group" aria-label="${t('裁剪范围', 'Crop area')}" aria-describedby="trimHelp">
        <canvas id="trimImage" width="1" height="1"></canvas>
        <div id="trimBox">${['nw', 'ne', 'se', 'sw'].map((dir) => '<i data-corner="' + dir + '"></i>').join('')}</div>
      </div>
    </div>
    <div class="trim-tools">
      ${action('trimLeft', 'rotate', t('向左旋转', 'Rotate left'), 'square', true)}
      ${action('trimRight', 'rotate', t('向右旋转', 'Rotate right'), 'square', true)}
      <output id="trimSize"></output>
      ${action('trimReset', 'reset', t('重置', 'Reset'), 'ghost')}
      ${action('trimApply', 'check', t('应用', 'Apply'), 'primary')}
    </div>
    <p id="trimHelp">${t('拖框选择保留区域，拖动角点微调。方向键向内裁边，按住 Shift 向外还原。', 'Drag to keep an area. Adjust the corners or trim an edge with an arrow key. Hold Shift to extend it.')}</p>
    <p id="trimStatus" role="status"></p>`,
    () => image?.close(),
  );
  dlg.classList.add('trim-dialog');
  const area = el('trimArea'),
    box = el('trimBox'),
    size = el('trimSize');
  const preview = el<HTMLCanvasElement>('trimImage');
  const status = el('trimStatus'),
    left = button('trimLeft'),
    right = button('trimRight'),
    reset = button('trimReset'),
    save = button('trimApply');
  let turns = 0,
    region = whole(page),
    drag: Drag | undefined,
    busy = true;
  const dimensions = () => sizeAfter(page, turns);
  const untouched = () =>
    region.x === 0 &&
    region.y === 0 &&
    region.w === dimensions().width &&
    region.h === dimensions().height;
  const px = (value: number, limit: number) => (100 * value) / limit + '%';
  function lock(working: boolean) {
    busy = left.disabled = right.disabled = working;
    if (working) reset.disabled = save.disabled = true;
    area.setAttribute('aria-busy', String(working));
  }
  function refresh() {
    const { width, height } = dimensions();
    size.textContent = region.w + ' × ' + region.h;
    box.style.left = px(region.x, width);
    box.style.top = px(region.y, height);
    box.style.width = px(region.w, width);
    box.style.height = px(region.h, height);
    box.classList.toggle('picked', !untouched());
    reset.disabled = busy || (!turns && untouched());
    const valid = canTrim(region, dimensions());
    box.classList.toggle('invalid', !valid);
    save.disabled = reset.disabled || !valid;
    status.textContent = '';
    if (!valid)
      status.textContent = t(
        '选区太窄，请扩大范围。',
        'This crop is too narrow. Select a wider area.',
      );
    else if (!drag && !untouched()) {
      const { removed } = frameLayers(page, turns, region);
      if (removed)
        status.textContent = t(
          '有 ' + removed + ' 处笔迹或答案框超出范围，将被移除。',
          removed +
            (removed === 1
              ? ' mark will be removed by this crop.'
              : ' marks will be removed by this crop.'),
        );
    }
  }
  function paint(c: HTMLCanvasElement, crop: Box) {
    c.width = crop.w;
    c.height = crop.h;
    const ctx = c.getContext('2d')!;
    const { width, height } = dimensions();
    ctx.save();
    ctx.translate(width / 2 - crop.x, height / 2 - crop.y);
    ctx.rotate((turns * Math.PI) / 2);
    ctx.drawImage(image!, -page.width / 2, -page.height / 2);
    ctx.restore();
    return ctx;
  }
  function redraw() {
    const { width, height } = dimensions();
    const ctx = paint(preview, whole({ width, height }));
    // Never flash raw names or revealed answers during a rotation.
    const { notes, masks } = frameLayers(page, turns);
    layers(ctx, notes.marks, masks, 'screen');
    area.parentElement!.style.setProperty('--ratio', String(width / height));
    refresh();
  }
  function rotate(by: number) {
    drag = undefined;
    region = turnBox(region, dimensions(), by);
    turns = (turns + by) % 4;
    redraw();
  }
  left.onclick = () => rotate(3);
  right.onclick = () => rotate(1);
  reset.onclick = () => {
    drag = undefined;
    turns = 0;
    region = whole(page);
    redraw();
  };
  const constrain = (n: number, end: number) => Math.max(0, Math.min(Math.round(n), end));
  function position(e: PointerEvent) {
    const { width, height } = dimensions();
    const r = area.getBoundingClientRect();
    return {
      x: constrain((width * (e.clientX - r.left)) / r.width, width),
      y: constrain((height * (e.clientY - r.top)) / r.height, height),
    };
  }
  area.onpointerdown = (e) => {
    if (busy || !e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    area.focus({ preventScroll: true });
    area.setPointerCapture(e.pointerId);
    const target = e.target as HTMLElement;
    const corner = target.dataset.corner || (target === box && !untouched() ? 'move' : '');
    drag = { id: e.pointerId, corner, start: position(e), original: region };
    area.classList.add('cropping');
  };
  function move(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId || busy) return;
    const end = position(e),
      { start, corner, original: r } = drag;
    const { width, height } = dimensions();
    if (corner === 'move') {
      region = {
        ...r,
        x: constrain(r.x + end.x - start.x, width - r.w),
        y: constrain(r.y + end.y - start.y, height - r.h),
      };
    } else if (corner) {
      const west = corner.includes('w'),
        north = corner.includes('n');
      const x = r.x + (west ? 0 : r.w),
        y = r.y + (north ? 0 : r.h);
      region = rectangle(
        { x: r.x + (west ? r.w : 0), y: r.y + (north ? r.h : 0) },
        {
          x: constrain(x + end.x - start.x, width),
          y: constrain(y + end.y - start.y, height),
        },
      );
    } else region = rectangle(start, end);
    refresh();
  }
  area.onpointermove = move;
  function end(e: PointerEvent, cancel = false) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!cancel) move(e);
    if (cancel || region.w < 4 || region.h < 4) region = drag.original;
    drag = undefined;
    area.classList.remove('cropping');
    refresh();
  }
  area.onpointerup = (e) => end(e);
  area.onlostpointercapture = (e) => end(e, true);
  area.onpointercancel = (e) => end(e, true);
  area.onkeydown = (e) => {
    if (busy || drag || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key))
      return;
    e.preventDefault();
    const { width, height } = dimensions();
    const step =
      (e.shiftKey ? -1 : 1) *
      (e.altKey ? 1 : Math.max(1, Math.round(Math.min(width, height) / 100)));
    let { x, y, w, h } = region;
    if (e.key === 'ArrowLeft') {
      const d = Math.min(w - 1, Math.max(-x, step));
      x += d;
      w -= d;
    }
    if (e.key === 'ArrowRight') w = Math.min(width - x, Math.max(1, w - step));
    if (e.key === 'ArrowUp') {
      const d = Math.min(h - 1, Math.max(-y, step));
      y += d;
      h -= d;
    }
    if (e.key === 'ArrowDown') h = Math.min(height - y, Math.max(1, h - step));
    region = { x, y, w, h };
    refresh();
  };
  save.onclick = async () => {
    if (busy || save.disabled || drag || !image) return;
    lock(true);
    const c = canvas(region.w, region.h);
    try {
      const { notes, masks } = frameLayers(page, turns, region);
      const ctx = paint(c, region);
      const blob = await jpeg(c, 0.95);
      if (!dlg.open) return;
      layers(ctx, notes.marks, masks, 'screen');
      const preview = thumb(c);
      const next = {
        ...page,
        width: c.width,
        height: c.height,
        image: blob,
        thumb: preview,
        bytes: blob.size + 2 * preview.length,
        masks,
        notes,
      };
      if (apply(next)) dlg.close();
      else {
        lock(false);
        refresh();
        status.textContent = t(
          '空间不足，请先保存课件或整理页面。',
          'Not enough space. Save your lesson or free up a page.',
        );
      }
    } catch {
      lock(false);
      refresh();
      status.textContent = t(
        '无法处理这张图片。原页面未改动。',
        'Could not process this image. The page is unchanged.',
      );
    } finally {
      c.width = 1;
    }
  };
  lock(true);
  try {
    const bmp = await createImageBitmap(page.image);
    if (!dlg.open) {
      bmp.close();
      return;
    }
    image = bmp;
    lock(false);
    redraw();
    area.focus({ preventScroll: true });
  } catch {
    lock(true);
    status.textContent = t(
      '图片读取失败，请重新打开。',
      'Could not read this page. Please reopen it.',
    );
  }
}

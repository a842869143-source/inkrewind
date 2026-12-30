import { action, button, el, label, t } from './ui.ts';

type FocusPoint = { x: number; y: number };
const center = () => ({ x: 0.5, y: 0.5 });
const clamp = (n: number) => Math.min(1, Math.max(0, n));

// The lens changes only CSS geometry. It must never become part of an
// annotation, a saved page, the rewind buffer, or an exported handout.
export function magnifier(canZoom: () => boolean, prepare: () => void, editing: () => boolean) {
  const stage = el('stage');
  const bar = el('zoomHint');
  const surfaces = [el<HTMLCanvasElement>('surface'), el<HTMLCanvasElement>('review')];
  bar.innerHTML = `${action('zoomOut', 'minus', t('缩小一级', 'Zoom out'), 'square', true)}
  <button id="zoomValue" type="button" aria-label="${t('恢复原始大小', 'Reset zoom')}" title="${t('恢复原始大小', 'Reset zoom')}"></button>
  ${action('zoomIn', 'plus', t('放大一级', 'Zoom in'), 'square', true)}
  <span>${t('拖动画面', 'Drag to pan')}</span>`;
  const zoomButton = button('zoom');
  let origin = center();
  let scale = 1;
  let drag: { start: FocusPoint; origin: FocusPoint; pointer: number } | undefined;
  function position(point: FocusPoint) {
    origin = { x: clamp(point.x), y: clamp(point.y) };
    for (const canvas of surfaces)
      canvas.style.transformOrigin = origin.x * 100 + '% ' + origin.y * 100 + '%';
  }
  function set(level: number, anchor?: FocusPoint) {
    const target = Math.min(4, Math.max(1, level));
    if (target === scale || (target > 1 && !canZoom())) return;
    if (scale === 1) prepare();
    const on = target > 1;
    drag = undefined;
    // Keep a wheel or double-click anchor under the pointer between scales.
    if (!on) position(center());
    else if (anchor) {
      const ratio = (target - scale) / (target - 1);
      position({
        x: origin.x + ratio * (anchor.x - origin.x),
        y: origin.y + ratio * (anchor.y - origin.y),
      });
    }
    scale = target;
    stage.style.setProperty('--magnification', String(scale));
    stage.classList.toggle('zoomed', on);
    bar.hidden = !on;
    button('zoomValue').textContent = Math.round(scale * 100) + '%';
    button('zoomIn').disabled = scale >= 4;
    zoomButton.setAttribute('aria-pressed', String(on));
    label(
      'zoom',
      on ? 'shrink' : 'zoom',
      on ? t('还原画面', 'Reset zoom') : t('放大画面', 'Zoom in'),
      true,
    );
  }
  const toggle = (on: boolean) => set(on ? 2 : 1);
  const adjust = (delta: number) => set(scale + delta);
  zoomButton.onclick = () => toggle(scale === 1);
  button('zoomIn').onclick = () => adjust(0.5);
  button('zoomOut').onclick = () => adjust(-0.5);
  button('zoomValue').onclick = () => set(1);
  for (const c of surfaces) {
    const anchor = (e: MouseEvent) => {
      const r = c.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    };
    c.ondblclick = (e) => {
      if (!editing()) set(scale === 1 ? 2 : 1, anchor(e));
    };
    c.addEventListener(
      'wheel',
      (e) => {
        if (scale === 1 || !e.deltaY || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
        e.preventDefault();
        set(scale + (e.deltaY > 0 ? -0.25 : 0.25), anchor(e));
      },
      { passive: false },
    );
    c.addEventListener('pointerdown', (e) => {
      if (scale === 1 || !e.isPrimary || e.button !== 0) return;
      c.setPointerCapture(e.pointerId);
      drag = { pointer: e.pointerId, start: { x: e.clientX, y: e.clientY }, origin };
    });
    c.addEventListener('pointermove', (e) => {
      if (!drag || drag.pointer !== e.pointerId || !c.hasPointerCapture(e.pointerId) || scale === 1)
        return;
      position({
        x: drag.origin.x + (drag.start.x - e.clientX) / (c.clientWidth * (scale - 1)),
        y: drag.origin.y + (drag.start.y - e.clientY) / (c.clientHeight * (scale - 1)),
      });
    });
    c.addEventListener('lostpointercapture', () => {
      drag = undefined;
    });
  }
  return { toggle, adjust, active: () => scale > 1 };
}

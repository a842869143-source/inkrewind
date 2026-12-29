import { el } from './ui.ts';

// A pointer trail is a transient DOM overlay. Neither the camera sampler nor
// any of the image compositors can read it.
export function laserPointer(stage: HTMLElement) {
  const beam = el('beam');
  const paths = beam.querySelectorAll('path');
  const dot = beam.querySelector('circle')!;
  let pointer: number | undefined;
  let points: string[] = [];
  let timer = 0;
  function hide() {
    clearTimeout(timer);
    beam.setAttribute('hidden', '');
    beam.classList.remove('fading');
    pointer = undefined;
    points = [];
    for (const path of paths) path.removeAttribute('d');
  }
  function move(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    const rect = stage.getBoundingClientRect();
    const x = String(Math.round(e.clientX - rect.left));
    const y = String(Math.round(e.clientY - rect.top));
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', y);
    const point = x + ' ' + y;
    if (point === points.at(-1)) return;
    points.push(point);
    if (points.length > 720) points.shift();
    const d = 'M' + points.join(' L');
    for (const path of paths) path.setAttribute('d', d);
  }
  stage.addEventListener('pointerdown', (e) => {
    if (
      !stage.classList.contains('pointing') ||
      !e.isPrimary ||
      e.button !== 0 ||
      (e.target as Element).closest('button')
    )
      return;
    e.preventDefault();
    hide();
    pointer = e.pointerId;
    stage.setPointerCapture(pointer);
    move(e);
    beam.removeAttribute('hidden');
  });
  stage.addEventListener('pointermove', move);
  stage.addEventListener('pointerup', (e) => {
    if (pointer !== e.pointerId) return;
    move(e);
    pointer = undefined;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) hide();
    else {
      beam.classList.add('fading');
      timer = window.setTimeout(hide, 810);
    }
  });
  for (const event of ['pointercancel', 'lostpointercapture'] as const)
    stage.addEventListener(event, (e) => {
      if (pointer === e.pointerId) hide();
    });
  window.addEventListener('blur', hide);
  window.addEventListener('resize', hide);
  return hide;
}

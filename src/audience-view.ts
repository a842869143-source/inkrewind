import { t } from './ui.ts';

// Only a composed, saved sheet and transient pointer coordinates cross into
// this window. There is no video, URL to join, stream or message listener.
export function audienceWindow(done: () => void, key: (key: string) => void) {
  const win = window.open('', '_blank', 'popup,width=1120,height=720');
  if (!win) return;
  try {
    win.opener = null;
    const doc = win.document;
    doc.documentElement.lang = document.documentElement.lang;
    doc.title = t('拾页 · 学生屏', 'InkRewind · Student view');
    const style = doc.createElement('style');
    style.textContent = `
      * { box-sizing: border-box }
      [hidden] { display: none !important }
      body { margin: 0; color: #e5f5ed; background: #10191c; overflow: hidden;
        font-family: system-ui, "Microsoft YaHei UI", sans-serif; user-select: none; }
      body, section { display: grid; place-items: center; height: 100vh; }
      section { align-content: center; text-align: center; gap: 3vh; padding: 3vw; }
      section img { width: min(26vw, 30vh); }
      h1, p { margin: 0; line-height: 1.35; text-wrap: balance; }
      h1 { font-size: clamp(28px, 8vmin, 128px); font-weight: 620; }
      time { color: #ffe895; font: 650 26vmin/1.1 system-ui, sans-serif; font-variant-numeric: tabular-nums; }
      p { font-size: clamp(16px, 3vmin, 42px); color: #b5c9c3; }
      :fullscreen p { display: none; }
      #sheet { position: relative; line-height: 0; width: min(100vw, 100vh * var(--ratio)); }
      canvas { width: 100%; height: auto; display: block; }
      svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: hidden; }
      .fade { opacity: 0; transition: opacity .76s ease-out }
      @media (prefers-reduced-motion: reduce) { .fade { transition: none } }
    `;
    doc.head.append(style);
    doc.body.innerHTML = `<section>
      <img alt="">
      <h1></h1><time hidden></time>
      <p>${t('把这个窗口移到投影屏，双击全屏。', 'Move this window to the projector. Double-click for fullscreen.')}</p>
      </section><div id="sheet" hidden>
      <canvas id="studentPage" width="1" height="1" aria-label="${t('老师展示的讲义', 'Presented page')}"></canvas>
      <svg hidden aria-hidden="true" preserveAspectRatio="none" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path stroke="#fff" opacity=".82"/><path stroke="#e33b27"/>
        <circle fill="#e33b27" stroke="#fff"/>
      </svg></div>`;
    const section = doc.querySelector('section')!;
    const title = doc.querySelector('h1')!;
    const hint = doc.querySelector('p')!;
    const cat = doc.querySelector('img')!;
    cat.src = document.querySelector<HTMLImageElement>('.brand img')!.src;
    const clock = doc.querySelector('time')!;
    const sheet = doc.getElementById('sheet')!;
    const canvas = doc.querySelector('canvas')!;
    const ctx = canvas.getContext('2d')!;
    const trail = doc.querySelector('svg')!;
    const [edge, stroke] = trail.querySelectorAll('path');
    const tip = trail.querySelector('circle')!;

    function clearLaser() {
      trail.setAttribute('hidden', '');
      edge.removeAttribute('d');
      stroke.removeAttribute('d');
    }
    function reset() {
      clearLaser();
      sheet.hidden = true;
      sheet.style.cssText = '';
      canvas.width = canvas.height = 1;
      section.hidden = false;
    }
    function cover(label: string, time = '', initial = false) {
      if (!sheet.hidden) reset();
      title.textContent = label;
      clock.hidden = !time;
      clock.textContent = time;
      hint.hidden = !initial;
      cat.hidden = !!time;
    }
    function render(source: HTMLCanvasElement) {
      if (canvas.width !== source.width || canvas.height !== source.height) {
        canvas.width = source.width;
        canvas.height = source.height;
        sheet.style.setProperty('--ratio', String(source.width / source.height));
      }
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(source, 0, 0);
      section.hidden = true;
      sheet.hidden = false;
    }
    function zoom(scale: string, origin: string) {
      sheet.style.transformOrigin = origin || 'center';
      sheet.style.transform = 'scale(' + (scale || '1') + ')';
    }

    // Project the temporary SVG into real image space, ignoring letterboxing.
    // Only coordinates and path commands written by laserPointer are read.
    function laser(beam: SVGSVGElement, source: HTMLCanvasElement) {
      if (beam.hasAttribute('hidden') || sheet.hidden) return clearLaser();
      const path = beam.querySelector('path')?.getAttribute('d');
      const dot = beam.querySelector('circle');
      if (!path || !dot) return clearLaser();
      const r = source.getBoundingClientRect(),
        b = beam.getBoundingClientRect();
      const ratio = Math.min(r.width / source.width, r.height / source.height);
      if (!(ratio > 0)) return clearLaser();
      const x = r.left - b.left + (r.width - source.width * ratio) / 2;
      const y = r.top - b.top + (r.height - source.height * ratio) / 2;
      trail.setAttribute('viewBox', [x, y, source.width * ratio, source.height * ratio].join(' '));
      for (const p of [edge, stroke]) p.setAttribute('d', path);
      edge.setAttribute('stroke-width', '6');
      stroke.setAttribute('stroke-width', '3');
      tip.setAttribute('r', '6');
      tip.setAttribute('stroke-width', '2');
      tip.setAttribute('cx', dot.getAttribute('cx') || '0');
      tip.setAttribute('cy', dot.getAttribute('cy') || '0');
      trail.classList.toggle('fade', beam.classList.contains('fading'));
      trail.removeAttribute('hidden');
    }
    function fullscreen() {
      if (doc.fullscreenElement) void doc.exitFullscreen().catch(() => {});
      else void doc.documentElement.requestFullscreen?.().catch(() => {});
    }
    doc.ondblclick = fullscreen;
    doc.onkeydown = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      const name = event.key.toLowerCase();
      if (!['f', 'v', 'h', 'pageup', 'pagedown', 'arrowleft', 'arrowright'].includes(name)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (name === 'f') fullscreen();
      else key(name);
    };
    function connected() {
      try {
        return !win!.closed && win!.document === doc;
      } catch {
        return false;
      }
    }
    // Losing the opener, navigating or closing either window must never leave
    // the last worksheet on the projector after the teacher has finished.
    let disposed = false;
    const check = window.setInterval(() => {
      if (!connected()) close();
    }, 900);
    function close() {
      if (disposed) return;
      disposed = true;
      window.clearInterval(check);
      window.removeEventListener('pagehide', close);
      reset();
      if (connected()) win!.close();
      done();
    }
    win.addEventListener('pagehide', close, { once: true });
    window.addEventListener('pagehide', close, { once: true });
    cover(t('准备上课', 'Ready for class'), '', true);
    return {
      cover,
      render,
      zoom,
      laser,
      clearLaser,
      close,
      connected,
      focus: () => {
        if (connected()) win.focus();
      },
    };
  } catch {
    win.close();
    return;
  }
}

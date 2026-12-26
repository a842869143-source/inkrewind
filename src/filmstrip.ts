import type { Frame } from './capture.ts';
import { el, fmt, input, t } from './ui.ts';

// The range input handles pointer capture, touch and the keyboard. The strip,
// ruler and magnifier all use the same frame indices, even for variable-rate input.
export function filmstrip(frames: () => Frame[]) {
  const seek = input('seek');
  const film = el<HTMLCanvasElement>('film');
  const ruler = el('scale');
  const needle = el('needle');
  const loupe = el('loupe');
  const image = loupe.querySelector('img')!;
  const time = loupe.querySelector('time')!;
  const position = (length: number, fraction: number) => Math.round((length - 1) * fraction);
  const timestamp = (at: number) => fmt(at) + '.' + Math.floor((at % 1000) / 100);

  function point() {
    const reel = frames();
    const frame = reel[seek.valueAsNumber];
    needle.hidden = !frame;
    needle.style.left = 100 * (Number(seek.max) ? seek.valueAsNumber / Number(seek.max) : 1) + '%';
    seek.setAttribute('aria-valuetext', frame ? timestamp(frame.at) : t('无画面', 'No frames'));
  }

  function ticks(reel: Frame[], width: number) {
    if (!reel.length) {
      ruler.replaceChildren();
      return;
    }
    const start = reel[0].at;
    const end = reel[reel.length - 1].at;
    const step =
      Math.max(1, Math.ceil((end - start) / (1000 * Math.max(1, Math.floor(width / 108))))) * 1000;
    const labels: HTMLElement[] = [];
    function tick(x: number, at: number) {
      const label = document.createElement('span');
      label.style.left = x * 100 + '%';
      label.textContent = fmt(at);
      labels.push(label);
    }
    tick(0, start);
    // Frames can be irregularly spaced. Map whole seconds to their position
    // between the two surrounding frames, instead of faking uniform timestamps.
    let i = 1,
      last = 0;
    for (let at = Math.ceil((start + 1) / step) * step; at < end; at += step) {
      while (i < reel.length - 1 && reel[i].at < at) i++;
      const a = reel[i - 1].at,
        b = reel[i].at;
      const x = (i - 1 + (at - a) / Math.max(1, b - a)) / (reel.length - 1);
      if ((x - last) * width < 76 || (1 - x) * width < 76) continue;
      tick(x, at);
      last = x;
    }
    if (reel.length > 1 && fmt(end) !== labels.at(-1)!.textContent) tick(1, end);
    ruler.replaceChildren(...labels);
  }

  let lastFilm = -Infinity;
  let generation = 0;
  function draw(force = false) {
    const reel = frames();
    point();
    if (!reel.length || force) dismiss();
    if (!force && performance.now() - lastFilm < 700 && reel.length) return;
    lastFilm = reel.length ? performance.now() : -Infinity;
    const ticket = ++generation;
    const w = film.clientWidth,
      h = film.clientHeight;
    if (!w || !h) return;
    ticks(reel, w);
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio);
    const ctx = film.getContext('2d')!;
    if (!reel.length) {
      ctx.clearRect(0, 0, film.width, film.height);
      return;
    }
    const count = Math.max(2, Math.min(24, Math.round(w / (h * 1.6))));
    const cells = Array.from({ length: count }, (_, i) => {
      const img = new Image();
      img.src = reel[position(reel.length, i / (count - 1))].thumb;
      return img;
    });
    // Replace the previous strip in a single paint, never a row of loading gaps.
    void Promise.all(cells.map((img) => img.decode()))
      .then(() => {
        if (ticket !== generation) return;
        if (film.width !== width || film.height !== height) {
          film.width = width;
          film.height = height;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.imageSmoothingQuality = 'high';
        cells.forEach((img, i) => {
          const left = Math.round((i * width) / count);
          const right =
            Math.round(((i + 1) * width) / count) - (i === count - 1 ? 0 : Math.round(ratio * 2));
          const size = Math.min((right - left) / img.naturalWidth, height / img.naturalHeight);
          const dw = img.naturalWidth * size,
            dh = img.naturalHeight * size;
          ctx.drawImage(img, left + (right - left - dw) / 2, (height - dh) / 2, dw, dh);
        });
      })
      .catch(() => {
        /* The slider remains usable if a preview cannot be decoded. */
      });
  }

  function dismiss() {
    if (loupe.hidden) return;
    loupe.hidden = true;
    image.removeAttribute('src');
  }
  seek.addEventListener('pointermove', (e) => {
    const reel = frames();
    if (seek.disabled || e.pointerType !== 'mouse' || e.buttons || !reel.length) return dismiss();
    const { left, width } = seek.getBoundingClientRect();
    const x = Math.max(0, Math.min(width, e.clientX - left));
    const frame = reel[position(reel.length, x / width)];
    if (image.getAttribute('src') !== frame.thumb) image.src = frame.thumb;
    time.textContent = timestamp(frame.at);
    loupe.hidden = false;
    const half = loupe.offsetWidth / 2;
    loupe.style.left = Math.max(half, Math.min(width - half, x)) + 'px';
  });
  for (const name of ['pointerleave', 'pointerdown', 'pointercancel', 'blur', 'keydown']) {
    seek.addEventListener(name, dismiss);
  }
  new ResizeObserver(() => draw(true)).observe(film);
  return { draw, point, dismiss };
}

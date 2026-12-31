import { canvas, still, type Page } from './capture.ts';
import { asPage } from './desk-files.ts';
import { icon } from './icons.ts';
import { modal, t } from './ui.ts';

const names = {
  blank: t('白纸', 'Blank'),
  grid: t('方格纸', 'Graph'),
  axes: t('坐标系', 'Axes'),
  dots: t('点阵纸', 'Dots'),
  ruled: t('横线纸', 'Ruled'),
  hanzi: t('田字格', 'Hanzi grid'),
  letters: t('四线三格', 'Handwriting'),
  staff: t('五线谱', 'Music staff'),
} as const;
type Pattern = keyof typeof names;
export type SheetStyle = { pattern: Pattern; portrait: boolean };
const labels = new WeakMap<Page, string>();
export const paperName = (page: Page) => labels.get(page);

// Use the same drawing for the chooser and final page. Guides become part of
// the sheet pixels, so a print or a v1 lesson file needs no extra fonts or data.
function draw(c: HTMLCanvasElement, { pattern, portrait }: SheetStyle, preview = false) {
  const w = portrait ? 900 : 1440,
    h = portrait ? 1440 : 900;
  const ctx = c.getContext('2d')!;
  c.width = preview ? w / 3 : w;
  c.height = preview ? h / 3 : h;
  if (preview) ctx.scale(1 / 3, 1 / 3);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  const guide = preview ? '#a6c5c2' : '#cddfdf';
  const blue = preview ? '#517fac' : '#9dbbda';
  const weight = preview ? 6 : 2;
  const line = (x: number, y: number, endX: number, endY: number, color: string, size = weight) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
  };
  if (pattern === 'grid' || pattern === 'dots') {
    const step = pattern === 'dots' ? 48 : 36;
    if (pattern === 'grid') {
      for (let x = 19; x < w; x += step) line(x, 0, x, h, guide);
      for (let y = 19; y < h; y += step) line(0, y, w, y, guide);
    } else {
      ctx.fillStyle = preview ? '#538980' : '#99b7b1';
      for (let y = (h / 2) % step || step; y < h; y += step)
        for (let x = (w / 2) % step || step; x < w; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, preview ? 4.4 : 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
    }
  } else if (pattern === 'axes') {
    const a = w / 2,
      b = h / 2,
      step = 60,
      ink = '#334d61';
    const nx = Math.floor((a - 42) / step),
      ny = Math.floor((b - 42) / step);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.font = '500 20px Jakarta, sans-serif';
    for (let i = -nx; i <= nx; i++) {
      const x = a + i * step;
      if (!i) continue;
      line(x, b - ny * step, x, b + ny * step, guide);
      line(x, b - 7, x, b + 7, ink, 3);
      ctx.fillText(String(i), x, b + 29);
    }
    for (let i = -ny; i <= ny; i++) {
      const y = b - i * step;
      if (!i) continue;
      line(a - nx * step, y, a + nx * step, y, guide);
      line(a - 7, y, a + 7, y, ink, 3);
      ctx.fillText(String(i), a - 24, y + 7);
    }
    line(18, b, w - 18, b, ink, 3.5);
    line(a, h - 18, a, 18, ink, 3.5);
    for (const sign of [-1, 1]) {
      line(w - 19, b, w - 36, b + sign * 8, ink, 3.5);
      line(a, 19, a + sign * 8, 36, ink, 3.5);
    }
    ctx.fillText('0', a - 18, b + 27);
    ctx.font = 'italic 31px Georgia, serif';
    ctx.fillText('x', w - 25, b - 19);
    ctx.fillText('y', a + 24, 32);
  } else if (pattern === 'hanzi') {
    const size = 132,
      dx = (w % size) / 2,
      dy = (h % size) / 2;
    const red = preview ? '#c6544f' : '#df8d88';
    for (let i = 0; i < 2; i++) {
      ctx.setLineDash(i ? [9, 8] : []);
      const inset = (size * i) / 2;
      for (let x = dx + inset; x <= w - dx; x += size)
        line(x, dy, x, h - dy, red, preview ? 4 : i ? 2 : 3);
      for (let y = dy + inset; y <= h - dy; y += size)
        line(dx, y, w - dx, y, red, preview ? 4 : i ? 2 : 3);
    }
  } else if (pattern === 'ruled') {
    for (let y = 90; y < h - 32; y += 62) line(40, y, w - 40, y, blue);
    line(128, 30, 128, h - 26, '#e3a69e');
  } else if (pattern === 'letters' || pattern === 'staff') {
    const music = pattern === 'staff';
    const lines = music ? 5 : 4,
      spacing = music ? 21 : 36;
    const step = music ? 166 : 180;
    const count = Math.floor(h / step);
    const top = (h - (count - 1) * step - (lines - 1) * spacing) / 2;
    for (let n = 0; n < count; n++) {
      for (let i = 0; i < lines; i++) {
        const y = top + step * n + i * spacing;
        line(48, y, w - 48, y, music ? '#62747a' : i === 2 ? '#cd6f67' : blue);
      }
    }
  }
}

export async function paper(pattern: Pattern, portrait = false): Promise<Page> {
  const sheet = canvas(1, 1);
  draw(sheet, { pattern, portrait });
  const page = asPage(await still(sheet, 0));
  labels.set(page, names[pattern]);
  return page;
}

export function choosePaper(
  note: string,
  insert: (style: SheetStyle) => void,
  createCards?: () => void,
) {
  const patterns = Object.keys(names) as Pattern[];
  let portrait = false;
  const dialog = modal(
    t('选择纸张', 'Choose paper'),
    `<div class="paper-settings">
    <p>${note}</p>
    <div class="paper-turn" role="group" aria-label="${t('纸张方向', 'Orientation')}">
      <button type="button" id="landscapePaper" aria-pressed="true">${icon('landscape')}${t('横向', 'Landscape')}</button>
      <button type="button" id="portraitPaper" aria-pressed="false">${icon('portrait')}${t('竖向', 'Portrait')}</button>
    </div></div>
    <div id="paperSamples">${patterns.map((id) => `<button type="button" id="sheet-${id}"><canvas aria-hidden="true"></canvas><span>${names[id]}</span></button>`).join('')}</div>
    ${createCards ? `<button type="button" id="paperCards">${icon('cards')}${t('粘贴两列，追加问答卡', 'Add cards at the end')}${icon('right')}</button>` : ''}`,
  );
  dialog.classList.add('paper-dialog');
  if (createCards) {
    dialog.querySelector<HTMLButtonElement>('#paperCards')!.onclick = () => {
      dialog.close();
      createCards();
    };
  }
  const turns = dialog.querySelectorAll<HTMLButtonElement>('.paper-turn button');
  const options = dialog.querySelectorAll<HTMLButtonElement>('#paperSamples button');
  function update() {
    dialog.classList.toggle('upright', portrait);
    turns.forEach((button, i) => button.setAttribute('aria-pressed', String(!!i === portrait)));
    options.forEach((button, i) =>
      draw(button.querySelector('canvas')!, { pattern: patterns[i], portrait }, true),
    );
  }
  turns.forEach((button, i) => {
    button.onclick = () => {
      portrait = i === 1;
      update();
    };
  });
  options.forEach((button, i) => {
    button.onclick = () => {
      if (!dialog.open) return;
      dialog.close();
      insert({ pattern: patterns[i], portrait });
    };
  });
  update();
  options[0].focus({ preventScroll: true });
}

import { answers, type Edition, type Mark } from './marks.ts';
import { layers } from './paint.ts';
import { canvas, jpeg, thumb, type Page } from './capture.ts';
import { action, fmt, modal, t, toast } from './ui.ts';
import { pdfPages } from './page-range.ts';
import { planSheets, rangeText, type Layout, type SheetPlan } from './handouts.ts';

type Sheet = Omit<Page, 'notes'> & { marks: Mark[] };
function snapshot({ notes, ...page }: Page): Sheet {
  return { ...page, masks: page.masks.slice(), marks: notes.marks.slice() };
}
async function flattened(page: Sheet, edition: Edition) {
  const c = canvas(page.width, page.height),
    ctx = c.getContext('2d')!;
  const image = await createImageBitmap(page.image);
  ctx.drawImage(image, 0, 0);
  image.close();
  layers(ctx, page.marks, page.masks, edition);
  return c;
}
const encodePhoto = (c: HTMLCanvasElement) => jpeg(c, 0.93);
const forPdf = (c: HTMLCanvasElement) =>
  // Small pages go straight into pdf-lib. In a background tab or during a
  // resize, waiting for the browser's toBlob idle callback can cost seconds
  // per page. Larger scans keep their asynchronous, lower-memory path.
  c.width * c.height <= 1920 * 1080 ? c.toDataURL('image/jpeg', 0.93) : encodePhoto(c);

async function photo<T>(page: Sheet, edition: Edition, encode: (c: HTMLCanvasElement) => T) {
  // Do not place the original image under a rectangle in the PDF.
  const changed =
    page.masks.length ||
    (edition === 'practice' && answers(page.marks).length) ||
    (edition === 'lesson' && page.marks.some((m) => m.kind !== 'question'));
  if (!changed) return page.image;
  const c = await flattened(page, edition);
  try {
    return await encode(c);
  } finally {
    c.width = 1;
  }
}

type Active = () => boolean;
const ruleColor = [0.68, 0.74, 0.74] as const;
const numberColor = [0.17, 0.3, 0.31] as const;
async function pdf(pages: Sheet[], sheets: SheetPlan[], edition: Edition, active: Active) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  if (!active()) return;
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = sheets[0].numbers.length ? await doc.embedFont(StandardFonts.Helvetica) : undefined;
  for (const { width, height, images, numbers, rules } of sheets) {
    if (!active()) return;
    const sheet = doc.addPage([width, height]);
    for (const image of images) {
      if (!active()) return;
      const data = await photo(pages[image.index], edition, forPdf);
      if (!active()) return;
      const item = await doc.embedJpg(typeof data === 'string' ? data : await data.arrayBuffer());
      sheet.drawImage(item, {
        x: image.x,
        y: height - image.y - image.height,
        width: image.width,
        height: image.height,
      });
    }
    for (const { x, y, length } of rules) {
      const baseline = height - y;
      sheet.drawLine({
        start: { x, y: baseline },
        end: { x: x + length, y: baseline },
        thickness: 0.55,
        color: rgb(...ruleColor),
      });
    }
    for (const { x, y, text } of numbers)
      sheet.drawText(text, { x, y: height - y, font, size: 10, color: rgb(...numberColor) });
  }
  if (!active()) return;
  const bytes = await doc.save({ useObjectStreams: false });
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}

// Paint a scaled proof or a full-size long JPG. Work one image at a time.
async function compose(
  pages: Sheet[],
  sheet: SheetPlan,
  edition: Edition,
  active: Active,
  proof = false,
) {
  const scale = proof ? Math.min(1.6, 1040 / Math.max(sheet.width, sheet.height)) : 1;
  const c = canvas(Math.round(sheet.width * scale), Math.round(sheet.height * scale));
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = sheet.images.length > 1 && !sheet.numbers.length ? '#d1d9e3' : '#fff';
  ctx.fillRect(0, 0, sheet.width + 1, sheet.height + 1);
  ctx.imageSmoothingQuality = 'high';
  for (const { index, x, y, width, height } of sheet.images) {
    const rendered = await flattened(pages[index], edition);
    try {
      if (!active()) {
        c.width = 1;
        return;
      }
      ctx.drawImage(rendered, x, y, width, height);
    } finally {
      rendered.width = 1;
    }
  }
  ctx.fillStyle = '#adbdbd';
  for (const { x, y, length } of sheet.rules) ctx.fillRect(x, y, length, 0.55);
  ctx.fillStyle = '#2b4d4f';
  ctx.font = '10px sans-serif';
  for (const { x, y, text } of sheet.numbers) ctx.fillText(text, x, y);
  return c;
}

async function strip(pages: Sheet[], sheet: SheetPlan, edition: Edition, active: Active) {
  const c = await compose(pages, sheet, edition, active);
  if (!c) return;
  try {
    return await jpeg(c, 0.92);
  } finally {
    c.width = 1;
  }
}
function dated(suffix: string) {
  return 'InkRewind-' + new Date().toISOString().slice(0, 10) + '-' + suffix;
}
export function save(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = dated(name);
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

// Closing a native dialog queues its close event. A new export can already
// be open while the old controls still exist in the document.
function controls(dlg: HTMLDialogElement) {
  const el = <T extends HTMLElement = HTMLElement>(id: string) => dlg.querySelector<T>('#' + id)!;
  return { el, button: (id: string) => el<HTMLButtonElement>(id) };
}

function proofViewer(dlg: HTMLDialogElement, pages: Sheet[]) {
  const { el, button } = controls(dlg);
  const wide = matchMedia('(min-width: 820px)');
  const toggle = button('outPreviewToggle');
  const previous = button('outPrev'),
    next = button('outNext');
  const paper = el<HTMLCanvasElement>('handoutPreview');
  const position = el('outIndex'),
    hint = el('outHint');
  let index = 0,
    revision = 0;
  let sheets: SheetPlan[] = [],
    edition: Edition = 'practice';
  async function paint() {
    const token = ++revision;
    const active = () => dlg.open && token === revision;
    paper.hidden = true;
    paper.width = 1;
    previous.disabled = index === 0;
    next.disabled = index >= sheets.length - 1;
    position.textContent = sheets.length ? index + 1 + ' / ' + sheets.length : '';
    toggle.disabled = !sheets.length && !dlg.classList.contains('show-proof');
    if (!wide.matches && !dlg.classList.contains('show-proof')) return;
    if (!sheets.length) {
      hint.textContent = t('选好页码后在这里预览', 'Select pages to preview the file.');
      return;
    }
    hint.textContent = t('正在预览…', 'Loading preview…');
    try {
      const rendered = await compose(pages, sheets[index], edition, active, true);
      if (!active() || !rendered) return;
      paper.width = rendered.width;
      paper.height = rendered.height;
      paper.getContext('2d')!.drawImage(rendered, 0, 0);
      rendered.width = 1;
      paper.hidden = false;
      hint.textContent = '';
    } catch {
      if (active())
        hint.textContent = t('无法预览，请检查所选页面。', 'Preview failed. Check selected pages.');
    }
  }
  previous.onclick = () => {
    if (index > 0) {
      index--;
      void paint();
    }
  };
  next.onclick = () => {
    if (index + 1 < sheets.length) {
      index++;
      void paint();
    }
  };
  toggle.onclick = () => {
    const visible = dlg.classList.toggle('show-proof');
    toggle.setAttribute('aria-expanded', String(visible));
    toggle.textContent = visible ? t('设置', 'Settings') : t('预览', 'Preview');
    void paint();
  };
  wide.addEventListener('change', paint);
  dlg.addEventListener(
    'close',
    () => {
      wide.removeEventListener('change', paint);
      paper.width = 1;
    },
    { once: true },
  );
  return (plan: SheetPlan[], mode: Edition, reset: boolean) => {
    // Keep the teacher's place when switching edition or imposition.
    const first = sheets[index]?.images[0].index;
    index = reset
      ? 0
      : Math.max(
          0,
          plan.findIndex((s) => s.images.some((p) => p.index === first)),
        );
    sheets = plan;
    edition = mode;
    void paint();
  };
}

function layoutChoice(value: Layout, title: string, path: string) {
  return `<label><input type="radio" name="layout" value="${value}" ${value === 'single' ? 'checked' : ''}>
    <svg viewBox="0 0 24 30" width="24" height="30" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
      <rect x="2" y="1" width="20" height="28" rx="1.5"/><path d="${path}"/>
    </svg>${title}</label>`;
}

export function exportPages(book: Page[], current = -1, initialSelection?: number[]) {
  // Freeze the set. Captures arriving while reviewing are never silently included.
  const pages = book.map(snapshot);
  const all = pages.map((_, i) => i);
  const hasCurrent = Number.isInteger(current) && current >= 0 && current < pages.length;
  let order = initialSelection
    ? [
        ...new Set(
          initialSelection.filter((i) => Number.isInteger(i) && i >= 0 && i < pages.length),
        ),
      ]
    : all;
  const covered = pages.some((p) => answers(p.marks).length);
  const inked = pages.some((p) => p.marks.some((m) => m.kind !== 'question'));
  const variants = covered || inked;
  let edition: Edition = covered ? 'practice' : 'lesson';
  const editions: { key: Edition; name: string; hint: string }[] = [];
  if (covered)
    editions.push({
      key: 'practice',
      name: t('练习版', 'Practice'),
      hint: t(
        '隐藏答案和批注。请逐页检查是否漏遮。',
        'Answers and ink hidden. Check each page for clues.',
      ),
    });
  if (inked)
    editions.push({
      key: 'lesson',
      name: t('讲解版', 'Lesson'),
      hint: covered
        ? t('显示答案，保留批注。', 'Shows answers and annotations.')
        : t('保留画笔、箭头和荧光笔。', 'Includes pen, arrows and highlights.'),
    });
  editions.push({
    key: 'clean',
    name: inked ? t('原稿', 'Plain') : t('答案版', 'Answers'),
    hint: covered
      ? t('显示答案，去掉批注。', 'Shows answers without ink.')
      : t('去掉所有批注。', 'Removes all annotations.'),
  });
  let previewVersion = 0;
  let ready: File | undefined;
  let generation = 0;
  const dlg = modal(
    t('导出与分享', 'Export & share'),
    `
    <div class="handout-body">
    <div class="export-options">
    ${
      variants
        ? `<div id="editions" role="radiogroup" aria-label="${t('讲义版本', 'Handout edition')}">
      ${editions.map(({ key, name }) => `<label><input type="radio" name="edition" value="${key}" ${edition === key ? 'checked' : ''}>${name}</label>`).join('')}
    </div><p id="editionHint" role="status"></p>`
        : `<p>${t('仅导出已存页。请先检查姓名和人脸。', 'Only saved pages are included. Check names and faces first.')}</p>`
    }
    <div class="choice-heading" ${pages.length < 2 ? 'hidden' : ''}>
      <label for="outRange">${t('导出页码', 'Pages')}</label>
      <button type="button" id="outCurrent" ${hasCurrent ? '' : 'hidden'}>${t('仅本页', 'Current')}</button>
      <button type="button" id="selectPages"></button>
    </div>
    <div class="out-range" ${pages.length < 2 ? 'hidden' : ''}>
      <input type="text" id="outRange" autocomplete="off" maxlength="2048" spellcheck="false" dir="ltr" aria-describedby="outRangeHint outStatus">
      <span id="outRangeHint">${pages.length > 2 ? t('如 3, 1-2，先排第 3 页', '3, 1-2 starts with 3') : t('输入 2, 1 可交换顺序', 'Use 2, 1 to reverse')}</span>
    </div>
    <div id="choices" class="choices"></div>
    <div class="formats" role="radiogroup" aria-label="${t('导出格式', 'File format')}">
      <label><input type="radio" name="format" checked value="pdf"> PDF</label>
      <label><input type="radio" name="format" value="jpg"> ${t('长图', 'Long JPG')}<small>${t('最多 6 页', 'Up to 6 pages')}</small></label>
    </div>
    <div id="handoutLayouts" role="radiogroup" aria-label="${t('PDF 排版', 'PDF layout')}">
      ${layoutChoice('single', t('原比例', 'Original'), 'M5 5H19V25H5Z')}
      ${layoutChoice('two', t('A4 双拼', 'A4 pairs'), 'M5 5H19V13H5ZM5 17H19V25H5Z')}
      ${layoutChoice('notes', t('A4 笔记', 'A4 notes'), 'M5 5H12V9H5ZM5 13H12V17H5ZM5 21H12V25H5ZM14 6H19M14 9H19M14 14H19M14 17H19M14 22H19M14 25H19')}
    </div>
    <p id="outLayoutHint"></p>
    </div>
    <div id="outProof">
      <div class="pdf-sheet"><canvas id="handoutPreview" hidden role="img" aria-label="${t('成品预览', 'Output preview')}"></canvas><span id="outHint"></span></div>
      <div class="pdf-turn">${action('outPrev', 'left', t('预览上一张', 'Previous sheet'), 'square', true)}
        <span id="outIndex" aria-live="polite"></span>${action('outNext', 'right', t('预览下一张', 'Next sheet'), 'square', true)}
      </div>
    </div>
    </div>
    <div class="export-foot"><div class="row format-info" id="outStatus" role="status"></div>
    <div class="row end download-row">
      <button type="button" id="outPreviewToggle" class="border" aria-expanded="false" aria-controls="outProof">${t('预览', 'Preview')}</button>
      ${action('native', 'share', t('分享文件', 'Share file'), 'border')}
      ${action('download', 'download', t('下载', 'Download'), 'primary')}
    </div></div>
  `,
    () => {
      generation++;
      previewVersion++;
      clearTimeout(defer);
      ready = undefined;
    },
  );
  dlg.classList.add('export-dialog');
  const { el, button } = controls(dlg);
  const proof = proofViewer(dlg, pages);
  let defer = 0;
  const status = el('outStatus'),
    range = el<HTMLInputElement>('outRange');
  const download = button('download'),
    native = button('native');
  const tray = el('choices');
  const choices = pages.map((page, index) => {
    const label = document.createElement('label');
    label.innerHTML =
      '<img alt=""><span><input type="checkbox">' +
      t('第 ', 'Page ') +
      (index + 1) +
      t(' 页', '') +
      (page.kind === 'import' || page.kind === 'example' ? '' : ' · ' + fmt(page.at)) +
      '</span>';
    tray.append(label);
    const box = label.querySelector('input')!;
    box.setAttribute('aria-label', t('第 ', 'Page ') + (index + 1));
    return box;
  });
  async function previews(mode: Edition) {
    const token = ++previewVersion;
    // Never leave an old edition visible while decoding a new thumbnail.
    const images = [...tray.querySelectorAll('img')].map((old) => {
      const image = new Image();
      image.alt = '';
      old.replaceWith(image);
      return image;
    });
    for (const [i, p] of pages.entries()) {
      if (!p.marks.length && !p.masks.length) {
        images[i].src = p.thumb;
        continue;
      }
      try {
        const c = await flattened(p, mode);
        try {
          if (token !== previewVersion || !dlg.open) return;
          images[i].src = thumb(c);
        } finally {
          c.width = 1;
        }
      } catch {
        if (token === previewVersion) images[i].alt = t('无法预览', 'Unavailable');
      }
    }
  }
  function variant() {
    const picked = dlg.querySelector<HTMLInputElement>('input[name="edition"]:checked')?.value as
      Edition | undefined;
    if ((!picked || picked === edition) && previewVersion) return;
    if (picked) {
      edition = picked;
      el('editionHint').textContent =
        editions.find((row) => row.key === picked)!.hint +
        (pages.some((p) => p.masks.length) ? t('姓名遮挡始终保留。', ' Name masks stay on.') : '');
    }
    void previews(edition);
  }
  const selectPages = button('selectPages');
  let rangeError = '';
  function select(orderToUse: number[], source: 'range' | 'checkbox' | 'preset' = 'preset') {
    order = orderToUse;
    if (source !== 'range') {
      range.value = rangeText(order);
      rangeError = '';
    }
    range.setAttribute('aria-invalid', String(!!rangeError));
    choices.forEach((box, i) => {
      box.checked = order.includes(i);
    });
    selectPages.textContent =
      order.length === pages.length ? t('取消全选', 'Deselect all') : t('全选', 'Select all');
    // Move only the thumbnail tray. Focusing a typed range must not scroll
    // the whole dialog or move the teacher's caret.
    if (source !== 'checkbox' && order.length) {
      const row = choices[order[0]].closest('label')!.getBoundingClientRect();
      const viewport = tray.getBoundingClientRect();
      if (row.top < viewport.top || row.bottom > viewport.bottom)
        tray.scrollTop += row.top - viewport.top - 4;
    }
    refresh(true);
  }
  selectPages.onclick = () => select(order.length === pages.length ? [] : all);
  button('outCurrent').onclick = () => {
    if (hasCurrent) select([current]);
  };
  range.oninput = () => {
    rangeError = '';
    let indices: number[] = [];
    if (range.value.trim()) {
      try {
        indices = pdfPages(range.value, pages.length).map((page) => page - 1);
      } catch {
        rangeError = t(
          '共 ' + pages.length + ' 页。请用逗号分隔页码或从小到大的范围。',
          'Use pages 1 to ' + pages.length + '. Separate pages or increasing ranges with commas.',
        );
      }
    }
    select(indices, 'range');
  };
  range.onkeydown = (event) => {
    if (event.key === 'Enter' && !event.isComposing && order.length) {
      range.blur();
      range.value = rangeText(order);
    }
  };
  dlg.onchange = (event) => {
    if (event.target === range) return;
    const index = choices.findIndex((box) => box === event.target);
    if (index < 0) return refresh();
    if (!choices[index].checked)
      return select(
        order.filter((i) => i !== index),
        'checkbox',
      );
    // Preserve a custom sequence. For ordinary checkboxes, retain book order.
    const added = [...order, index];
    if (order.every((n, i) => !i || n > order[i - 1])) added.sort((a, b) => a - b);
    select(added, 'checkbox');
  };
  function refresh(resetProof = false) {
    variant();
    const job = ++generation,
      mode = edition;
    const active = () => job === generation && dlg.open;
    const isPdf =
      dlg.querySelector<HTMLInputElement>('input[name="format"]:checked')!.value === 'pdf';
    const layout: Layout = isPdf
      ? (dlg.querySelector<HTMLInputElement>('input[name="layout"]:checked')!.value as Layout)
      : 'strip';
    el('handoutLayouts').hidden = !isPdf;
    el('outLayoutHint').textContent = {
      single: t('每页按原比例单独排版。', 'Each page keeps its proportions.'),
      two: t('每张 A4 放两页，自动选择横向或纵向。', 'Two per A4 sheet. Orientation adapts.'),
      notes: t('每张 A4 放三页，右侧留横线记笔记。', 'Three per A4 sheet with space for notes.'),
      strip: t('按所选顺序从上到下拼接。', 'Pages are joined in order, top to bottom.'),
    }[layout];
    ready = undefined;
    download.disabled = native.disabled = true;
    download.onclick = null;
    native.hidden = true;
    clearTimeout(defer);
    const error =
      rangeError ||
      (!order.length
        ? t('至少选择一页。', 'Select at least one page.')
        : !isPdf && order.length > 6
          ? t('长图最多选 6 页。更多页面请用 PDF。', 'Choose up to 6 pages or switch to PDF.')
          : '');
    status.classList.toggle('out-error', !!error);
    const sheets = error ? [] : planSheets(pages, order, layout);
    proof(sheets, mode, resetProof);
    if (error) {
      status.textContent = error;
      return;
    }
    const count = order.length;
    const a4 = layout === 'two' || layout === 'notes';
    status.textContent = t('正在本机生成…', 'Preparing on this device…');
    defer = window.setTimeout(async () => {
      if (!active()) return;
      try {
        const blob = await (isPdf
          ? pdf(pages, sheets, mode, active)
          : strip(pages, sheets[0], mode, active));
        if (!active() || !blob) return;
        const suffix =
          (variants ? mode + '-' : '') +
          count +
          (a4 ? '-a4-' + layout + '.pdf' : isPdf ? '-pages.pdf' : '-steps.jpg');
        ready = new File([blob], dated(suffix), { type: blob.type });
        status.textContent =
          count +
          t(' 页', ' selected') +
          ' · ' +
          (isPdf ? 'PDF' : 'JPG') +
          (a4
            ? ' · ' + sheets.length + t(' 张 A4', sheets.length === 1 ? ' A4 sheet' : ' A4 sheets')
            : '') +
          ' · ' +
          Math.ceil(blob.size / 1024) +
          ' KB';
        download.disabled = false;
        download.onclick = () => {
          if (active()) save(blob, suffix);
        };
        native.hidden = !navigator.canShare?.({ files: [ready] });
        native.disabled = false;
      } catch {
        if (!active()) return;
        status.classList.add('out-error');
        status.textContent = t(
          '生成失败。请减少页数或逐页保存图片。',
          'Export failed. Select fewer pages or save individual images.',
        );
      }
    }, 120);
  }
  native.onclick = async () => {
    const file = ready;
    if (!file) return;
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if (ready === file && (e as Error).name !== 'AbortError')
        status.textContent = t(
          '请下载文件后手动分享。',
          'Download the file and share it manually.',
        );
    }
  };
  select(order);
}

export async function downloadPage(page: Page, index: number) {
  try {
    const sheet = snapshot(page);
    const edition = answers(sheet.marks).length ? 'practice' : 'lesson';
    save(
      await photo(sheet, edition, encodePhoto),
      (sheet.marks.length ? edition + '-' : '') + 'page-' + index + '.jpg',
    );
  } catch {
    toast(t('图片保存失败，请重试。', 'Could not save image. Try again.'));
  }
}

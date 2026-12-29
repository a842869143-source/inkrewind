import { answers, type Edition, type Mark } from './marks.ts';
import { layers } from './paint.ts';
import { canvas, jpeg, thumb, type Page } from './capture.ts';
import { action, button, el, fmt, modal, t, toast } from './ui.ts';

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
async function photo(page: Sheet, edition: Edition) {
  // Do not place the original image under a rectangle in the PDF.
  const changed =
    page.masks.length ||
    (edition === 'practice' && answers(page.marks).length) ||
    (edition === 'lesson' && page.marks.some((m) => m.kind !== 'question'));
  return changed ? jpeg(await flattened(page, edition), 0.93) : page.image;
}

async function pdf(pages: Sheet[], edition: Edition, active: () => boolean) {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.create({ updateMetadata: false });
  for (const page of pages) {
    if (!active()) return;
    const item = await doc.embedJpg(await (await photo(page, edition)).arrayBuffer());
    const { width, height } = item.scaleToFit(816, 816);
    doc.addPage([width, height]).drawImage(item, { x: 0, y: 0, width, height });
  }
  const bytes = await doc.save({ useObjectStreams: false });
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}
async function strip(pages: Sheet[], edition: Edition, active: () => boolean) {
  // Stay under common mobile canvas limits, even with portrait pages.
  const ratio = pages.reduce((s, p) => s + p.height / p.width, 0);
  const width = Math.min(1280, Math.floor(7900 / ratio), Math.floor(Math.sqrt(9e6 / ratio)));
  const heights = pages.map((p) => Math.round((width * p.height) / p.width));
  const c = canvas(width, heights.reduce((s, h) => s + h, 0) + 12 * (pages.length - 1));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d1d9e3';
  ctx.fillRect(0, 0, c.width, c.height);
  let y = 0;
  for (const [i, p] of pages.entries()) {
    if (!active()) return;
    const rendered = await flattened(p, edition);
    ctx.drawImage(rendered, 0, y, width, heights[i]);
    rendered.width = 1;
    y += heights[i] + 12;
  }
  return await jpeg(c, 0.92);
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

export function exportPages(book: Page[]) {
  // Freeze the set. Captures arriving while reviewing are never silently included.
  const pages = book.map(snapshot);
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
        '遮住所有答案框，去掉批注。请检查每页是否漏遮。',
        'All answer boxes stay closed. No ink. Check each page for other clues.',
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
    <div class="export-options"><p>${variants ? t('「遮住姓名」在每一版都有效。', 'Name masks apply to every edition.') : t('仅导出勾选的已存页。检查姓名和人脸，漏掉最后一页时请先手动存页。', 'Only checked pages are included. Check for names and faces. Save the final page first if needed.')}</p>
    ${
      variants
        ? `<div id="editions" role="radiogroup" aria-label="${t('讲义版本', 'Handout edition')}">
      ${editions.map(({ key, name }) => `<label><input type="radio" name="edition" value="${key}" ${edition === key ? 'checked' : ''}>${name}</label>`).join('')}
    </div><p id="editionHint" role="status"></p>`
        : ''
    }
    <div class="choice-heading">
      <strong>${t('要导出的页面', 'Pages to export')}</strong>
      <button type="button" id="selectPages" ${pages.length < 2 ? 'hidden' : ''}></button>
    </div>
    <div id="choices" class="choices"></div>
    <div class="formats" role="radiogroup" aria-label="${t('导出格式', 'File format')}">
      <label><input type="radio" name="format" checked value="pdf"> PDF</label>
      <label><input type="radio" name="format" value="jpg"> ${t('长图', 'Long JPG')}<small>${t('最多 6 页', 'Up to 6 pages')}</small></label>
    </div>
    </div><div class="export-foot"><div class="row format-info" id="outStatus" role="status"></div>
    <div class="row end download-row">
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
  let defer = 0;
  const status = el('outStatus');
  const download = button('download'),
    native = button('native');
  const choices = pages.map((page, index) => {
    const label = document.createElement('label');
    label.innerHTML =
      '<img alt=""><span><input type="checkbox" checked>' +
      t('第 ', 'Page ') +
      (index + 1) +
      t(' 页', '') +
      (page.kind === 'import' || page.kind === 'example' ? '' : ' · ' + fmt(page.at)) +
      '</span>';
    label.querySelector('img')!.src = page.thumb;
    el('choices').append(label);
    const box = label.querySelector('input')!;
    box.setAttribute('aria-label', t('第 ', 'Page ') + (index + 1));
    return box;
  });
  async function previews(mode: Edition) {
    const token = ++previewVersion;
    const images = el('choices').querySelectorAll('img');
    pages.forEach((p, i) => {
      if (p.marks.length) images[i].style.visibility = 'hidden';
    });
    for (const [i, p] of pages.entries()) {
      if (!p.marks.length) continue;
      try {
        const c = await flattened(p, mode);
        if (token !== previewVersion || !dlg.open) return;
        images[i].src = thumb(c);
        c.width = 1;
        images[i].style.visibility = '';
      } catch {
        if (token === previewVersion) images[i].removeAttribute('src');
      }
    }
  }
  function variant() {
    if (!variants) return;
    const picked = dlg.querySelector<HTMLInputElement>('input[name="edition"]:checked')!
      .value as Edition;
    if (picked === edition && previewVersion) return;
    edition = picked;
    el('editionHint').textContent = editions.find((row) => row.key === picked)!.hint;
    void previews(picked);
  }
  const selectPages = button('selectPages');
  selectPages.onclick = () => {
    const all = choices.every((box) => box.checked);
    for (const box of choices) box.checked = !all;
    refresh();
  };
  function refresh() {
    variant();
    const job = ++generation,
      mode = edition;
    const active = () => job === generation && dlg.open;
    const chosen = pages.filter((_, i) => choices[i].checked);
    selectPages.textContent =
      chosen.length === pages.length ? t('取消全选', 'Deselect all') : t('全选', 'Select all');
    const isPdf =
      dlg.querySelector<HTMLInputElement>('input[name="format"]:checked')!.value === 'pdf';
    ready = undefined;
    download.disabled = native.disabled = true;
    native.hidden = true;
    clearTimeout(defer);
    if (!chosen.length) {
      status.textContent = t('至少选择一页。', 'Select at least one page.');
      return;
    }
    if (!isPdf && chosen.length > 6) {
      status.textContent = t(
        '长图最多选 6 页。更多页面请用 PDF。',
        'Choose up to 6 pages or switch to PDF.',
      );
      return;
    }
    status.textContent = t('正在本机生成…', 'Preparing on this device…');
    defer = window.setTimeout(async () => {
      if (job !== generation || !dlg.open) return;
      try {
        const blob = await (isPdf ? pdf(chosen, mode, active) : strip(chosen, mode, active));
        if (!active() || !blob) return;
        const suffix =
          (variants ? mode + '-' : '') + chosen.length + (isPdf ? '-pages.pdf' : '-steps.jpg');
        ready = new File([blob], dated(suffix), { type: blob.type });
        status.textContent =
          chosen.length +
          t(' 页', ' selected') +
          ' · ' +
          (isPdf ? 'PDF' : 'JPG') +
          ' · ' +
          Math.ceil(blob.size / 1024) +
          ' KB';
        download.disabled = false;
        download.onclick = () => save(blob, suffix);
        native.hidden = !navigator.canShare?.({ files: [ready] });
        native.disabled = false;
      } catch {
        if (job === generation)
          status.textContent = t(
            '生成失败。请减少页数或逐页保存图片。',
            'Export failed. Select fewer pages or save individual images.',
          );
      }
    }, 120);
  }
  native.onclick = async () => {
    if (ready)
      try {
        await navigator.share({ files: [ready] });
      } catch (e) {
        if ((e as Error).name !== 'AbortError')
          status.textContent = t(
            '请下载文件后手动分享。',
            'Download the file and share it manually.',
          );
      }
  };
  dlg.onchange = refresh;
  refresh();
}

export async function downloadPage(page: Page, index: number) {
  try {
    const sheet = snapshot(page);
    const edition = answers(sheet.marks).length ? 'practice' : 'lesson';
    save(
      await photo(sheet, edition),
      (sheet.marks.length ? edition + '-' : '') + 'page-' + index + '.jpg',
    );
  } catch {
    toast(t('图片保存失败，请重试。', 'Could not save image. Try again.'));
  }
}

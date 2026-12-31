import { Notes } from './marks.ts';
import type { Page, Frame } from './capture.ts';
import { action, button, el, input, modal, t, toast } from './ui.ts';
import { save } from './output.ts';
import type { PdfBook } from './pdf.ts';

export const pageLimit = 80;
export const byteLimit = 48 * 1024 ** 2;
export const bytes = (pages: readonly Frame[]) => pages.reduce((n, p) => n + p.bytes, 0);
export const asPage = (frame: Frame): Page => ({
  ...frame,
  kind: 'import',
  masks: [],
  notes: new Notes(),
});
export interface DeskFiles {
  lesson: () => Page[];
  receive: (pages: Page[], current: number, title?: string) => boolean;
  timestamp: () => number;
}

function film(parent: HTMLElement, pages: readonly Page[]) {
  for (const page of pages.slice(0, 3)) {
    const img = new Image();
    img.alt = '';
    img.src = page.thumb;
    parent.append(img);
  }
  if (pages.length > 3) {
    const extra = document.createElement('span');
    extra.textContent = '+' + (pages.length - 3);
    parent.append(extra);
  }
}
const pageCount = (n: number) => t(n + ' 页', n + (n === 1 ? ' page' : ' pages'));
const errorMessage = (e: unknown) => {
  const code = e instanceof Error && 'code' in e ? e.code : '';
  if (code === 'version')
    return t(
      '这个课件来自其他版本，请用保存它的版本打开。',
      'Try the version of InkRewind that created this lesson.',
    );
  if (code === 'limit')
    return t(
      '课件过大，请减少页面或笔迹后再试。',
      'This lesson is too large. Reduce its pages or annotations.',
    );
  if (code === 'image')
    return t(
      '课件里有无法读取的页面，请检查原文件。',
      'One of the pages could not be read. Check the original file.',
    );
  return t(
    '无法读取课件。请检查文件是否完整。',
    'Could not read this lesson. Check that the file is complete.',
  );
};
export function saveClass(
  pages: readonly Page[],
  current: number,
  title: string,
  named: (name: string) => void,
) {
  const book = [...pages];
  if (!book.length) return;
  const cancel = new AbortController();
  const redacted = book.some((p) => p.masks.length);
  const dlg = modal(
    t('保存可编辑课件', 'Save editable lesson'),
    `
  <form id="saveClassForm">
    <div class="lesson-strip" aria-hidden="true"></div>
    <label for="className">${t('课件名称', 'Lesson name')}</label>
    <div class="name-field"><input type="text" id="className" maxlength="64" autocomplete="off" spellcheck="false"><span>.inkrewind</span></div>
    <p>${t('只保存已存的页面、笔迹和答案框。下次在「打开文件」中选取课件，就能接着编辑。', 'Includes saved pages, ink and answer boxes. Choose Open file next time to keep editing.')}</p>
    <p class="class-note">${t('教师自用，课件含可揭晓的答案。发给学生请导出练习 PDF。', 'For teachers. Answers can be revealed. Send students a practice PDF instead.')}</p>
    ${redacted ? `<p class="class-note">${t('遮住的姓名会永久抹除，触及遮挡区域的笔迹也会移除。请另行检查课件名称。', 'Name masks are permanent. Strokes that touch a mask will be removed. Check the lesson name separately.')}</p>` : ''}
    <div class="lesson-foot"><span id="fileStatus" role="status">${pageCount(book.length)}</span>
    <button class="primary" id="writeClass" type="submit">${t('下载课件', 'Download lesson')}</button></div>
  </form>`,
    () => cancel.abort(),
  );
  dlg.classList.add('class-dialog');
  film(dlg.querySelector('.lesson-strip')!, book);
  const name = input('className');
  const submit = button('writeClass');
  const status = el('fileStatus');
  const fallback = t('我的课堂', 'My lesson');
  name.value = title || fallback;
  name.focus();
  name.select();
  el<HTMLFormElement>('saveClassForm').onsubmit = async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    name.disabled = true;
    status.textContent = t('正在打包课件…', 'Preparing lesson…');
    try {
      const { saveLesson, cleanLessonTitle } = await import('./lesson.ts');
      if (!dlg.open) return;
      const title = cleanLessonTitle(name.value.replace(/\.inkrewind$/i, '')) || fallback;
      const blob = await saveLesson(book, Math.max(0, current), cancel.signal, title);
      if (!dlg.open) return;
      save(blob, title + '.inkrewind');
      named(title);
      dlg.close();
      toast(
        t(
          '课件已生成。下次用「打开文件」继续编辑。',
          'Lesson ready. Use Open file to edit it again.',
        ),
      );
    } catch (e) {
      if (!dlg.open) return;
      status.textContent =
        e instanceof Error && 'code' in e
          ? errorMessage(e)
          : t(
              '课件生成失败，请减少页数后重试。',
              'Could not create the lesson. Retry with fewer pages.',
            );
      submit.disabled = false;
      name.disabled = false;
    }
  };
}

// Only a deliberate action can bring the example into a real classroom.
// A separate download is still possible if the current lesson is full.
export function recoverSample(pages: readonly Page[], saveCopy: () => void, append: () => boolean) {
  const dlg = modal(
    t('取回示例页', 'Recover sample pages'),
    `<div class="lesson-strip" aria-hidden="true"></div>
    <p>${t(
      '你改过的示例共 ' + pages.length + ' 页。可以单独保存，也可以加到本课末尾。答案会重新盖住。',
      'Your edited sample has ' +
        pageCount(pages.length) +
        '. Save a copy or add it to the end of this lesson with answers covered.',
    )}</p>
    <p id="sampleStatus" role="status">${t('刷新或关闭标签后无法取回。', 'Available only until you reload or close this tab.')}</p>
    <div class="row end sample-options">
      ${action('saveSample', 'lesson', t('单独保存', 'Save separately'), 'border')}
      ${action('addSample', 'plus', t('添加到本课', 'Add to lesson'), 'primary')}
    </div>`,
  );
  dlg.classList.add('class-dialog', 'sample-dialog');
  film(dlg.querySelector('.lesson-strip')!, pages);
  button('saveSample').onclick = () => {
    dlg.close();
    saveCopy();
  };
  button('addSample').onclick = () => {
    if (append()) dlg.close();
    else
      el('sampleStatus').textContent = t(
        '本课空间不足，请单独保存或先整理页面。',
        'No room in this lesson. Save separately or free some space first.',
      );
  };
}

export async function readClass(file: File, desk: DeskFiles) {
  const cancel = new AbortController();
  const dlg = modal(
    t('打开课件', 'Open lesson'),
    `
    <div class="lesson-strip" hidden></div><strong id="readName"></strong>
    <p id="readStatus" role="status">${t('正在检查课件…', 'Checking the lesson…')}</p>
    <div class="row end">${action('openClass', 'book', t('打开课件', 'Open lesson'), 'primary')}</div>
  `,
    () => cancel.abort(),
  );
  dlg.classList.add('class-dialog');
  const open = button('openClass'),
    status = el('readStatus');
  open.hidden = true;
  try {
    const { openLesson } = await import('./lesson.ts');
    if (!dlg.open) return;
    const { pages, current, title } = await openLesson(file, cancel.signal);
    if (!dlg.open) return;
    const existing = desk.lesson();
    const space = pageLimit - existing.length;
    if (pages.length > space || bytes(existing) + bytes(pages) > byteLimit) {
      status.textContent = t(
        '当前课堂装不下这份课件。请先保存本课，再清空或在新标签页打开。',
        'This lesson won’t fit. Save your work and clear the desk, or open it in another tab.',
      );
      return;
    }
    const strip = dlg.querySelector<HTMLElement>('.lesson-strip')!;
    film(strip, pages);
    strip.hidden = false;
    el('readName').textContent = title || t('未命名课件', 'Untitled lesson');
    status.textContent =
      pageCount(pages.length) +
      t('，所有答案框已重新遮住。', ' with all answer boxes closed.') +
      (existing.length
        ? t(
            '课件会接在当前课堂末尾，已有页面不变。',
            ' Pages will be appended to your current lesson.',
          )
        : '');
    if (existing.length) open.querySelector('span')!.textContent = t('添加到本课', 'Add to lesson');
    open.hidden = false;
    open.focus();
    open.onclick = () => {
      if (desk.receive(pages, current, title)) dlg.close();
      else
        status.textContent = t(
          '已存页面增加，空间不足，请先整理页面。',
          'More pages arrived. Free some space before opening this lesson.',
        );
    };
  } catch (e) {
    if (dlg.open) status.textContent = errorMessage(e);
  }
}

export async function readPdf(file: File, desk: DeskFiles) {
  let document: PdfBook | undefined,
    preview: AbortController | undefined,
    page = 1;
  const source = new AbortController();
  const dlg = modal(
    t('导入 PDF 讲义', 'Import PDF pages'),
    `
    <p class="pdf-load" id="pdfLoad" role="status">${t('正在本机打开讲义…', 'Opening the PDF on this device…')}</p>
    <form id="pdfForm" hidden>
    <div class="pdf-view">
      <div class="pdf-sheet"><img id="pdfImage" alt="${t('讲义预览', 'Page preview')}" hidden><span id="previewStatus" role="status"></span></div>
      <div class="pdf-turn">${action('pdfPrev', 'left', t('预览上一页', 'Preview previous page'), 'square', true)}
      <span id="pdfIndex" aria-live="polite"></span>${action('pdfNext', 'right', t('预览下一页', 'Preview next page'), 'square', true)}</div>
    </div>
    <div class="pdf-settings">
      <strong id="pdfName"></strong>
      <label for="pdfRange">${t('导入页码', 'Pages to import')}</label>
      <input type="text" id="pdfRange" maxlength="2048" autocomplete="off" spellcheck="false" dir="ltr" aria-describedby="rangeHelp pdfResult" placeholder="1, 3-5">
      <div class="pdf-quick"><button type="button" id="pdfAll">${t('全部', 'All pages')}</button><button type="button" id="pdfThis">${t('仅预览页', 'Previewed page')}</button></div>
      <p id="rangeHelp">${t('例如 1, 3-5。按输入顺序添加，重复页只取一次。', 'Try 1, 3-5. Pages appear in this order. Repeats are skipped.')}</p>
      <p class="pdf-flat">${t('每页转为图片，可批注和遮答案。原 PDF 不变。', 'Each page becomes an image you can mark up. The original PDF stays intact.')}</p>
      <div id="pdfResult" role="status"></div>
      <button type="submit" id="pdfAdd" class="primary"></button>
      <button type="button" id="pdfCancel" hidden>${t('取消导入', 'Cancel import')}</button>
    </div>
    </form>`,
    () => {
      source.abort();
      preview?.abort();
      void document?.close();
    },
  );
  dlg.classList.add('pdf-dialog');
  const loading = el('pdfLoad');
  const range = input('pdfRange'),
    form = el<HTMLFormElement>('pdfForm');
  const result = el('pdfResult'),
    add = button('pdfAdd'),
    all = button('pdfAll'),
    current = button('pdfThis');
  const previous = button('pdfPrev'),
    next = button('pdfNext'),
    position = el('pdfIndex'),
    cancel = button('pdfCancel');
  const image = el<HTMLImageElement>('pdfImage'),
    caption = el('previewStatus');
  let pdf!: typeof import('./pdf.ts');
  let importing = false;
  let chosen: number[] = [];
  function validate() {
    if (!document || importing) return;
    try {
      chosen = pdf.pdfPages(range.value, document.count, pageLimit - desk.lesson().length);
      range.setAttribute('aria-invalid', 'false');
      add.disabled = false;
      add.textContent = t('导入 ' + chosen.length + ' 页', 'Import ' + pageCount(chosen.length));
      result.textContent = '';
    } catch (e) {
      chosen = [];
      range.setAttribute('aria-invalid', 'true');
      result.textContent = pdf.pdfError(e);
      add.textContent = t('导入讲义', 'Import pages');
      add.disabled = true;
    }
  }
  function lock(value: boolean) {
    importing = value;
    range.disabled = all.disabled = current.disabled = value;
    previous.disabled = value || page <= 1;
    next.disabled = value || page >= (document?.count || 1);
    cancel.hidden = !value;
    add.hidden = value;
  }
  async function turn(n: number) {
    if (importing || !document || n < 1 || n > document.count || !dlg.open) return;
    preview?.abort();
    const task = (preview = new AbortController());
    page = n;
    position.textContent = n + ' / ' + document.count;
    previous.disabled = n === 1;
    next.disabled = n === document.count;
    image.hidden = true;
    caption.textContent = t('正在预览…', 'Loading preview…');
    try {
      const url = await document.preview(n, task.signal);
      if (!dlg.open || task.signal.aborted) return;
      image.src = url;
      image.hidden = false;
      caption.textContent = '';
    } catch (e) {
      if (!task.signal.aborted && dlg.open) caption.textContent = pdf.pdfError(e);
    }
  }
  const pick = (first: number, last: number) => {
    range.value = first === last ? String(first) : first + '-' + last;
    validate();
  };
  cancel.onclick = () => dlg.close();
  try {
    pdf = await import('./pdf.ts');
    if (!dlg.open) return;
    document = await pdf.openPdf(file, source.signal);
    if (!dlg.open) {
      void document.close();
      return;
    }
    const available = pageLimit - desk.lesson().length;
    if (!available) {
      loading.textContent = t(
        '已存满 80 页。请先保存课件或整理页面。',
        'The 80-page limit is reached. Save your lesson and free some space.',
      );
      void document.close();
      return;
    }
    const count = document.count,
      max = Math.min(available, count);
    loading.hidden = true;
    form.hidden = false;
    el('pdfName').textContent = file.name;
    el('pdfName').title = file.name;
    pick(1, max);
    if (count > available) {
      all.textContent = t('前 ' + max + ' 页', 'First ' + pageCount(max));
      el('rangeHelp').textContent = t(
        '还可添加 ' + max + ' 页。输入 1, 3-5 等页码调整顺序。',
        'Space for ' + pageCount(max) + '. Type a range such as 1, 3-5.',
      );
    }
    previous.onclick = () => void turn(page - 1);
    next.onclick = () => void turn(page + 1);
    range.oninput = validate;
    range.onchange = () => {
      if (chosen[0] && chosen[0] !== page) void turn(chosen[0]);
    };
    all.onclick = () => pick(1, max);
    current.onclick = () => pick(page, page);
    void turn(1);
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (importing || !document || !dlg.open) return;
      validate();
      if (!chosen.length) return;
      preview?.abort();
      if (image.hidden) caption.textContent = '';
      lock(true);
      cancel.focus();
      const progress = (n: number, total: number) => {
        result.textContent = t('正在导入 ', 'Importing ') + n + ' / ' + total;
      };
      progress(0, chosen.length);
      try {
        const frames = await document.render(chosen, {
          signal: source.signal,
          at: desk.timestamp(),
          byteLimit: byteLimit - bytes(desk.lesson()),
          progress,
        });
        if (!dlg.open) return;
        if (!desk.receive(frames.map(asPage), 0)) {
          lock(false);
          result.textContent = t(
            '课堂空间不足，请减少页数。',
            'Not enough space. Select fewer pages.',
          );
          return;
        }
        dlg.close();
        if (el('toast').hidden)
          toast(t('已导入 ' + frames.length + ' 页讲义', 'Imported ' + pageCount(frames.length)));
      } catch (e) {
        if (!dlg.open) return;
        lock(false);
        result.textContent = pdf.pdfError(e);
        if (image.hidden) void turn(page);
      }
    };
  } catch (e) {
    if (dlg.open)
      loading.textContent = pdf
        ? pdf.pdfError(e)
        : t(
            '无法加载 PDF 阅读器，请重新连接后再试。',
            'Could not load the PDF reader. Reconnect and retry.',
          );
  }
}

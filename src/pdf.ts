import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFWorker } from 'pdfjs-dist';
import { canvas, still, type Frame } from './capture.ts';

// Both the web and USB editions compile the same worker and local resources.
// Never hand a PDF-provided string to a URL resolver, fetch or DOM viewer.
declare const __PDF_WORKER__: string;
declare const __PDF_DATA__: Record<string, string>;
const fileLimit = 32 * 1024 ** 2;
const bookLimit = 48 * 1024 ** 2;
const pageLimit = 80;

class PdfIssue extends Error {
  readonly cn: string;
  constructor(cn: string, en: string) {
    super(en);
    this.cn = cn;
  }
}

function unsupported() {
  return new PdfIssue(
    '当前浏览器无法启动 PDF 阅读器。请更新浏览器，或将页面另存为图片导入。',
    'The PDF reader could not start. Update your browser or import the pages as images.',
  );
}

export function pdfError(
  error: unknown,
  zh = typeof document !== 'undefined' && document.documentElement.lang.startsWith('zh'),
): string {
  if (error instanceof PdfIssue) return zh ? error.cn : error.message;
  switch (error instanceof Error ? error.name : '') {
    case 'PasswordException':
      return zh
        ? '这份 PDF 需要密码。请选择无密码的副本。'
        : 'This PDF requires a password. Choose an unlocked copy.';
    case 'RenderingCancelledException':
    case 'AbortError':
      return zh ? '已取消 PDF 导入。' : 'PDF import cancelled.';
    default:
      return zh
        ? '读不出这份 PDF。请检查文件是否完整，或将所需页面另存为图片导入。'
        : 'Cannot read this PDF. Check the file or import the pages as images.';
  }
}

// Input order is teaching order. A repeated page is imported only once.
// Check range length before expanding it, even for an unusually long document.
export function pdfPages(text: string, count: number, space = pageLimit): number[] {
  const limit = Number.isSafeInteger(space) ? Math.max(0, Math.min(space, pageLimit)) : 0;
  const full = () =>
    new PdfIssue(
      limit
        ? '本次最多可导入 ' + limit + ' 页，请缩小页码范围。'
        : '课堂已满，请先保存课堂再移除一些页面。',
      limit
        ? 'Select at most ' + limit + (limit === 1 ? ' page.' : ' pages.')
        : 'Save your lesson, then remove some pages to make room.',
    );
  if (!limit) throw full();
  const malformed = () =>
    new PdfIssue(
      '请输入页码，用逗号分隔，例如 1, 3-5。',
      'Use comma-separated pages or ranges, such as 1, 3-5.',
    );
  if (!text || text.length > 2048) throw malformed();
  const pages = new Set<number>();
  for (const piece of text.normalize('NFKC').split(/[,、]/)) {
    const match = /^(\d+)(?:\s*[-–—~至]\s*(\d+))?$/.exec(piece.trim());
    if (!match) throw malformed();
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (!Number.isSafeInteger(count) || start < 1 || end < 1 || start > count || end > count)
      throw new PdfIssue(
        '这份 PDF 共 ' + count + ' 页，请检查页码。',
        count === 1
          ? 'This PDF has only one page.'
          : 'Page numbers must be between 1 and ' + count + '.',
      );
    if (end < start)
      throw new PdfIssue(
        '起始页不能大于结束页。',
        'Start each range with the smaller page number.',
      );
    if (end - start + 1 > limit) throw full();
    for (let n = start; n <= end; n++) {
      pages.add(n);
      if (pages.size > limit) throw full();
    }
  }
  return Array.from(pages);
}

class LocalData {
  async fetch({ filename }: { filename: string }) {
    if (!Object.hasOwn(__PDF_DATA__, filename)) throw new Error('Unsupported PDF resource');
    // Decode only the assets the page actually needs. PDF.js transfers these
    // buffers to the document's worker, so they cannot be reused between calls.
    return Uint8Array.from(atob(__PDF_DATA__[filename]), (char) => char.charCodeAt(0));
  }
}

type RenderOptions = {
  signal?: AbortSignal;
  at?: number;
  byteLimit?: number;
  progress?: (done: number, total: number) => void;
};
export type PdfBook = {
  count: number;
  preview: (pageNumber: number, signal?: AbortSignal) => Promise<string>;
  render: (pages: readonly number[], options?: RenderOptions) => Promise<Frame[]>;
  close: () => Promise<void>;
};

function check(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
}

export async function openPdf(file: File, signal?: AbortSignal): Promise<PdfBook> {
  check(signal);
  if (file.size > fileLimit)
    throw new PdfIssue('请选择 32 MB 以内的 PDF。', 'Choose a PDF no larger than 32 MB.');
  if (!file.size) throw new PdfIssue('PDF 是空文件。', 'The PDF is empty.');
  if (!(await file.slice(0, 1024).text()).includes('%PDF-'))
    throw new PdfIssue('请选择有效的 PDF 文件。', 'Choose a valid PDF file.');
  check(signal);
  const data = new Uint8Array(await file.arrayBuffer());
  check(signal);
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs').catch(() => {
    throw unsupported();
  });
  check(signal);

  const url = URL.createObjectURL(new Blob([__PDF_WORKER__], { type: 'text/javascript' }));
  let port: Worker | undefined;
  let worker: PDFWorker | undefined;
  let task: PDFDocumentLoadingTask | undefined;
  let doc: PDFDocumentProxy;
  let closing: Promise<void> | undefined;
  const lifetime = new AbortController();

  // PDF.js owns its document transport. We own the supplied worker port.
  async function dispose() {
    signal?.removeEventListener('abort', close);
    lifetime.abort();
    let timer: number | undefined;
    try {
      if (task)
        await Promise.race([
          task.destroy().catch(() => {}),
          // A broken worker cannot acknowledge a close message.
          new Promise<void>((done) => {
            timer = window.setTimeout(done, 1000);
          }),
        ]);
    } finally {
      clearTimeout(timer);
      worker?.destroy();
      port?.terminate();
      URL.revokeObjectURL(url);
    }
  }
  function close() {
    return (closing ??= dispose());
  }
  function fail() {
    lifetime.abort(unsupported());
    void close();
  }
  function guard(cancel?: AbortSignal) {
    if (lifetime.signal.aborted) throw lifetime.signal.reason;
    check(cancel);
  }
  async function wait<T>(work: Promise<T>, cancel?: AbortSignal, stop?: () => void) {
    let abort!: () => void;
    const interrupted = new Promise<never>((_, reject) => {
      abort = () => {
        reject(lifetime.signal.reason ?? new DOMException('Cancelled', 'AbortError'));
        stop?.();
      };
      lifetime.signal.addEventListener('abort', abort, { once: true });
      cancel?.addEventListener('abort', abort, { once: true });
    });
    try {
      return await Promise.race([work, interrupted]);
    } finally {
      lifetime.signal.removeEventListener('abort', abort);
      cancel?.removeEventListener('abort', abort);
    }
  }

  try {
    try {
      // A classic worker also starts in a file: tab with an opaque origin.
      port = new Worker(url, { name: 'InkRewind PDF' });
      port.addEventListener('error', fail, { once: true });
      worker = pdf.PDFWorker.create({ port });
    } catch {
      throw unsupported();
    }
    signal?.addEventListener('abort', close, { once: true });
    task = pdf.getDocument({
      data,
      worker,
      disableWorkerRendering: true,
      useWorkerFetch: false,
      BinaryDataFactory: LocalData,
      useWasm: true,
      enableXfa: false,
      useSystemFonts: true,
      stopAtErrors: true,
      maxImageSize: 32 * 1024 ** 2,
      canvasMaxAreaInBytes: fileLimit,
    });
    doc = await wait(task.promise);
    guard();
    if (!Number.isSafeInteger(doc.numPages) || doc.numPages < 1) throw new Error('No pages');
  } catch (error) {
    await close();
    throw error;
  }

  async function draw<T>(
    n: number,
    edge: number,
    read: (page: HTMLCanvasElement) => T | Promise<T>,
    cancel?: AbortSignal,
  ): Promise<T> {
    guard(cancel);
    if (!Number.isSafeInteger(n) || n < 1 || n > doc.numPages)
      throw new PdfIssue('请检查 PDF 页码。', 'Check the PDF page number.');
    const page = await wait(doc.getPage(n), cancel);
    let sheet: HTMLCanvasElement | undefined;
    try {
      guard(cancel);
      const { width, height } = page.getViewport({ scale: 1 });
      const long = Math.max(width, height);
      if (!Number.isFinite(long) || !(long > 0) || long > 6 * Math.min(width, height))
        throw new PdfIssue(
          '页面过长，请先裁剪或分页。',
          'Crop or split this unusually long page first.',
        );
      const viewport = page.getViewport({ scale: edge / long });
      sheet = canvas(Math.round(viewport.width), Math.round(viewport.height));
      const paint = page.render({ canvas: sheet, viewport, background: '#ffffff' });
      await wait(paint.promise, cancel, () => paint.cancel());
      guard(cancel);
      // A failed image decoder can leave a null object despite a successful
      // render. A valid empty sheet has no such object and is still importable.
      for (const objects of [page.objs, page.commonObjs]) {
        for (const [, data] of objects) {
          if (data === null)
            throw new PdfIssue(
              '无法读取 PDF 中的图片。请将所需页面另存为图片后导入。',
              'A PDF image could not be decoded. Save the pages as images and import those.',
            );
          if (typeof data === 'string')
            throw new PdfIssue(
              'PDF 字体无法读取。请嵌入字体后重试，或将页面另存为图片。',
              'A PDF font could not be read. Embed the fonts or import the pages as images.',
            );
        }
      }
      const result = await read(sheet);
      guard(cancel);
      return result;
    } finally {
      page.cleanup();
      if (sheet) sheet.width = sheet.height = 0;
    }
  }

  return {
    count: doc.numPages,
    preview: (n, cancel) => draw(n, 600, (sheet) => sheet.toDataURL('image/jpeg', 0.82), cancel),
    async render(pages, { signal: cancel, at = 0, byteLimit = bookLimit, progress } = {}) {
      guard(cancel);
      if (pages.length > pageLimit || !pages.every(Number.isSafeInteger))
        throw new PdfIssue('请检查要导入的页码。', 'Check the selected pages.');
      const selected = pdfPages(pages.join(','), doc.numPages);
      let budget = Math.min(bookLimit, byteLimit);
      const frames: Frame[] = [];
      // Only one full-size canvas at a time. The caller receives a complete
      // batch or nothing, so a failed page cannot partially replace a lesson.
      for (const n of selected) {
        const frame = await draw(n, 2048, (sheet) => still(sheet, at), cancel);
        budget -= frame.bytes;
        if (!(budget >= 0))
          throw new PdfIssue(
            '课堂剩余空间不足，请减少页数，或先保存课堂再清空。',
            'Not enough lesson space. Select fewer pages or save and clear your lesson.',
          );
        frames.push(frame);
        progress?.(frames.length, selected.length);
        guard(cancel);
      }
      return frames;
    },
    close,
  };
}

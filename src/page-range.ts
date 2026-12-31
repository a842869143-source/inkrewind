// Shared by page selection and PDF import. Keep the PDF renderer lazy.
export const pageLimit = 80;

export class PdfIssue extends Error {
  readonly cn: string;
  constructor(cn: string, en: string) {
    super(en);
    this.cn = cn;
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

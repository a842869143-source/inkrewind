// Preview and PDF share top-left coordinates in points. Only the PDF writer
// flips the y axis. The JPG strip uses the same placement model in pixels.
export type Layout = 'single' | 'two' | 'notes' | 'strip';
type Size = { width: number; height: number };
type Rect = Size & { x: number; y: number };
export type SheetPlan = Size & {
  images: (Rect & { index: number })[];
  rules: { x: number; y: number; length: number }[];
  numbers: { x: number; y: number; text: string }[];
};

export function rangeText(indices: readonly number[]) {
  const parts: string[] = [];
  for (let i = 0; i < indices.length; i++) {
    const start = indices[i];
    while (indices[i + 1] === indices[i] + 1) i++;
    const end = indices[i];
    parts.push(start === end ? String(start + 1) : start + 1 + '-' + (end + 1));
  }
  return parts.join(', ');
}

function fit(source: Size, width: number, height: number) {
  const scale = Math.min(width / source.width, height / source.height);
  return { width: source.width * scale, height: source.height * scale };
}

function photoStrip(pages: readonly Size[], order: readonly number[]): SheetPlan {
  // Keep portrait strips under common mobile canvas limits.
  const ratio = order.reduce((sum, i) => sum + pages[i].height / pages[i].width, 0);
  const width = Math.min(1280, Math.floor(7900 / ratio), Math.floor(Math.sqrt(9e6 / ratio)));
  let y = 0;
  const images = order.map((index) => {
    const height = Math.round((width * pages[index].height) / pages[index].width);
    const image = { x: 0, y, width, height, index };
    y += height + 12;
    return image;
  });
  return { width, height: y - 12, images, rules: [], numbers: [] };
}

const short = 595.28,
  long = 841.89; // 210 × 297 mm
const margin = 32,
  gutter = 20;

function a4(
  pages: readonly Size[],
  indices: readonly number[],
  notes: boolean,
  horizontal: boolean,
): SheetPlan {
  const width = horizontal ? long : short,
    height = horizontal ? short : long;
  const sheet: SheetPlan = { width, height, images: [], rules: [], numbers: [] };
  const cols = horizontal ? 2 : 1,
    rows = notes ? 3 : horizontal ? 1 : 2;
  const cellW = (width - margin * 2 - gutter * (cols - 1)) / cols;
  const cellH = (height - margin * 2 - 22 - gutter * (rows - 1)) / rows;
  for (const [slot, index] of indices.entries()) {
    const x = margin + (slot % cols) * (cellW + gutter);
    const top = margin + Math.floor(slot / cols) * (cellH + gutter);
    const h = cellH - 20;
    const size = fit(pages[index], cellW * (notes ? 0.58 : 1), h);
    sheet.images.push({
      index,
      ...size,
      x: notes ? x : x + (cellW - size.width) / 2,
      y: top + 20 + (h - size.height) / 2,
    });
    // Keep source page numbers when a handout is printed out of lesson order.
    sheet.numbers.push({ x, y: top + 8, text: String(index + 1).padStart(2, '0') });
    sheet.rules.push({ x: x + 21, y: top + 5, length: cellW - 21 });
    if (notes) {
      const writing = x + Math.max(cellW * 0.35, size.width + gutter);
      for (let n = 1; n <= 10; n++)
        sheet.rules.push({ x: writing, y: top + 20 + (n * h) / 10, length: x + cellW - writing });
    }
  }
  return sheet;
}

export function planSheets(
  pages: readonly Size[],
  order: readonly number[],
  layout: Layout,
): SheetPlan[] {
  if (!order.length) return [];
  if (layout === 'strip') return [photoStrip(pages, order)];
  if (layout === 'single')
    return order.map((index) => {
      const size = fit(pages[index], 816, 816);
      return { ...size, images: [{ ...size, x: 0, y: 0, index }], rules: [], numbers: [] };
    });

  const sheets: SheetPlan[] = [];
  const count = layout === 'notes' ? 3 : 2;
  const area = (sheet: SheetPlan) => sheet.images.reduce((sum, p) => sum + p.width * p.height, 0);
  for (let i = 0; i < order.length; i += count) {
    const indices = order.slice(i, i + count);
    let sheet = a4(pages, indices, layout === 'notes', false);
    if (layout === 'two') {
      const sideBySide = a4(pages, indices, false, true);
      // Stand portrait scans side by side. Stack wide slides top to bottom.
      if (area(sideBySide) > area(sheet)) sheet = sideBySide;
    }
    sheet.numbers.push({
      x: sheet.width - margin - 32,
      y: sheet.height - margin + 2,
      text: sheets.length + 1 + ' / ' + Math.ceil(order.length / count),
    });
    sheets.push(sheet);
  }
  return sheets;
}

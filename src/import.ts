import { canvas, still, type Frame } from './capture.ts';
import { readPdf, readClass, type DeskFiles } from './desk-files.ts';
import { button, el, input, t, toast } from './ui.ts';

async function decode(file: File, at: number) {
  if (file.size > 32 * 1024 ** 2) throw new Error('size');
  const image = await createImageBitmap(file);
  try {
    const { width: w, height: h } = image;
    if (Math.min(w, h) < 16 || Math.max(w, h) > 6 * Math.min(w, h)) throw new Error('shape');
    const scale = Math.min(1, 2048 / Math.max(w, h));
    const page = canvas(Math.round(w * scale), Math.round(h * scale));
    const ctx = page.getContext('2d')!;
    // A white backing keeps transparent screenshots legible. Re-encoding the
    // pixels also avoids including source filenames and metadata in exports.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, page.width, page.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, page.width, page.height);
    return await still(page, at);
  } finally {
    image.close();
  }
}
type Importer = DeskFiles & {
  video: (file: File) => void;
  add: (frame: Frame) => boolean;
  space: () => number;
};
export function importMedia(desk: Importer) {
  const { video, add, timestamp, space } = desk;
  let sequence = 0;
  const picker = input('videoFile'),
    opener = button('file');
  const cancel = () => {
    sequence++;
    opener.disabled = false;
  };
  async function receive(files: File[]) {
    if (!files.length || opener.disabled || document.querySelector('dialog[open]')) return;
    const first = files[0];
    if (files.length === 1) {
      if (/\.inkrewind$/i.test(first.name)) return readClass(first, desk);
      if (first.type === 'application/pdf' || /\.pdf$/i.test(first.name))
        return readPdf(first, desk);
    }
    if (files.length === 1 && first.type.startsWith('video/')) {
      video(files[0]);
      return;
    }
    if (!files.every((f) => ['image/png', 'image/jpeg', 'image/webp'].includes(f.type))) {
      toast(
        t(
          '请选择一份 PDF 或课件、一段视频，或一组 PNG、JPG、WebP 图片。',
          'Choose one PDF, lesson or video, or a set of PNG, JPEG or WebP images.',
        ),
      );
      return;
    }
    if (files.length > space()) {
      toast(
        t(
          '最多保存 80 页。请先减少图片数量或导出后清空。',
          'Up to 80 pages. Import fewer images or export and clear first.',
        ),
      );
      return;
    }
    const token = ++sequence;
    opener.disabled = true;
    let failed = 0;
    try {
      for (const file of files) {
        try {
          const frame = await decode(file, timestamp());
          if (token !== sequence) return;
          if (!add(frame)) return;
        } catch {
          failed++;
        }
        if (token !== sequence) return;
      }
      if (failed)
        toast(
          t(
            '有 ' + failed + ' 张未能读取。请使用 32 MB 以内的普通讲义图片。',
            failed + ' could not be read. Use a page image up to 32 MB.',
          ),
        );
    } finally {
      if (token === sequence) opener.disabled = false;
    }
  }
  opener.title = t(
    '打开 PDF、图片、视频或 .inkrewind 课件',
    'Open a PDF, images, a video or an .inkrewind lesson',
  );
  opener.onclick = () => picker.click();
  picker.onchange = () => {
    const files = Array.from(picker.files || []);
    picker.value = '';
    void receive(files);
  };
  document.addEventListener('paste', (e) => {
    if ((e.target as HTMLElement).closest('input[type="text"],textarea,[contenteditable],dialog'))
      return;
    const pictures = Array.from(e.clipboardData?.files || []).filter((f) =>
      f.type.startsWith('image/'),
    );
    if (pictures.length) {
      e.preventDefault();
      void receive(pictures);
    }
  });
  const workspace = el('workspace');
  document.addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    if (!document.querySelector('dialog[open]')) workspace.classList.add('dropping');
  });
  const leave = () => workspace.classList.remove('dropping');
  document.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) leave();
  });
  document.addEventListener('drop', (e) => {
    leave();
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    void receive(Array.from(e.dataTransfer.files));
  });
  return cancel;
}

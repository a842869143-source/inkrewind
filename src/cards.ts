import { canvas, jpeg, thumb, type Page } from './capture.ts';
import { asPage, bytes, byteLimit, pageLimit } from './desk-files.ts';
import {
  cardLines,
  maxPairs,
  parsePairs,
  perSheet,
  type CardSource,
  type Pair,
} from './card-pairs.ts';
import { layers } from './paint.ts';
import type { Answer } from './marks.ts';
import { action, button, el, input, modal, t } from './ui.ts';
import { icon } from './icons.ts';

const sample = [
  ['turn left', '向左转'],
  ['go straight', '直走'],
  ['across from', '在……对面'],
  ['next to', '紧挨着'],
  ['at the corner', '在拐角处'],
  ['on your right', '在你的右手边'],
  ['cross the street', '穿过马路'],
  ['at the traffic light', '在红绿灯处'],
] as Pair[];
const sampleTitle = t('英语 · 问路短语', 'Giving directions');
const defaultTitle = t('随堂问答', 'Quick review');
const textFace = 'Jakarta,"Microsoft YaHei","PingFang SC",sans-serif';
const titleFace = 'Fraunces,"Noto Serif SC","Songti SC",serif';

function drawSheet(sheet: HTMLCanvasElement, title: string, pairs: Pair[], index: number) {
  const ink = '#172f49',
    green = '#076b5d',
    blue = '#2158a6';
  const ctx = sheet.getContext('2d')!;
  const text = (value: string, x: number, y: number, font: string, color = ink, max = 600) => {
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.fillText(value, x, y, max);
  };
  const rule = (y: number, color = '#d3e1df') => {
    ctx.fillStyle = color;
    ctx.fillRect(62, y, 1316, 2);
  };
  ctx.fillStyle = '#fffefb';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.textBaseline = 'middle';
  text(title, 64, 79, '700 57px ' + titleFace, ink, 1080);
  ctx.textAlign = 'right';
  text(
    t('问答卡', 'Review') + '    ' + (index + 1) + ' / ' + Math.ceil(pairs.length / perSheet),
    1370,
    80,
    '650 32px ' + textFace,
    green,
    238,
  );
  rule(138, green);
  ctx.textAlign = 'left';
  text(t('问题', 'Prompt'), 172, 184, '650 28px ' + textFace, green);
  text(t('答案', 'Answer'), 784, 184, '650 28px ' + textFace, green);
  rule(220);

  function cell(s: string, x: number, y: number, color: string) {
    const w = 546;
    ctx.font = '600 45px ' + textFace;
    const lines = cardLines(s, w, (value) => ctx.measureText(value).width);
    lines.forEach((value, i) => {
      const baseline = lines.length === 1 ? y : y + (i - 0.5) * 48;
      text(
        value,
        x,
        baseline,
        (lines.length === 1 ? '600 45px ' : '600 36px ') + textFace,
        color,
        w,
      );
    });
  }
  const boxes: Answer[] = [];
  const start = index * perSheet;
  pairs.slice(start, start + perSheet).forEach(([q, a], position) => {
    const y = 300 + position * 158;
    ctx.fillStyle = '#e1f1eb';
    ctx.beginPath();
    ctx.arc(99, y, 32, 0, 2 * Math.PI);
    ctx.fill();
    ctx.textAlign = 'center';
    text(String(start + position + 1), 99, y, '650 28px ' + textFace, green, 48);
    ctx.textAlign = 'left';
    cell(q, 172, y, ink);
    // The entire answer is inset from all edges. Even compressed sheets
    // have clear white margins between the text and the closed cover.
    ctx.save();
    ctx.beginPath();
    ctx.rect(778, y - 50, 555, 100);
    ctx.clip();
    cell(a, 784, y, blue);
    ctx.restore();
    boxes.push({ kind: 'question', x: 760, y: y - 60, w: 606, h: 120 });
    rule(y + 78);
  });
  return boxes;
}
async function makeSheet(title: string, pairs: Pair[], index: number): Promise<Page> {
  const sheet = canvas(1440, 900);
  const boxes = drawSheet(sheet, title, pairs, index);
  const image = await jpeg(sheet, 0.94);
  layers(sheet.getContext('2d')!, boxes, [], 'screen');
  const preview = thumb(sheet);
  sheet.width = 1;
  const page = asPage({
    image,
    width: 1440,
    height: 900,
    at: 0,
    thumb: preview,
    bytes: image.size + 2 * preview.length,
  });
  page.notes.marks.push(...boxes);
  return page;
}

interface CardDesk {
  book: () => Page[];
  add: (pages: Page[], title: string) => boolean;
}

export function cardMaker(desk: CardDesk, source?: 'example' | CardSource) {
  const useExample = source === 'example',
    table = typeof source === 'object' ? source : undefined;
  const instructions =
    table?.type === 'csv'
      ? t('CSV 表格，每行两列，用英文逗号分隔。', 'CSV table. Use a comma between the two columns.')
      : table
        ? t('TSV 表格，每行两列，用制表符分隔。', 'TSV table. Use a tab between the two columns.')
        : t(
            '从表格复制两列，或每行输入一组「问题 | 答案」。',
            'Paste two columns or type one question | answer per line.',
          );
  let index = 0,
    busy = false;
  const dlg = modal(
    t('粘贴制卡', 'Make cards'),
    `<div class="card-work">
      <div class="card-input">
        <label for="cardTitle">${t('讲义标题', 'Worksheet title')}</label>
        <input type="text" maxlength="28" autocomplete="off" spellcheck="false" id="cardTitle" placeholder="${defaultTitle}">
        <label for="cardPairs">${t('问题与答案', 'Questions and answers')}</label>
        <p id="cardInstructions">${instructions}</p>
        <textarea id="cardPairs" autocomplete="off" spellcheck="false" rows="8" aria-describedby="cardInstructions cardStatus" placeholder="${t('直角有几度 | 90°\n平角有几度 | 180°', 'Right angle | 90°\nStraight angle | 180°')}"></textarea>
        <div class="card-switch">
          <label><input type="checkbox" id="cardReverse">${t('交换问答', 'Reverse sides')}</label>
          <label id="cardHeader" hidden><input type="checkbox" id="cardSkip">${t('跳过表头', 'Skip header')}</label>
          <button type="button" id="cardExample">${t('填入示例', 'Use example')}</button>
        </div>
      </div>
      <div class="card-proof">
        <div id="cardCaption"><strong></strong>
        <label><input type="checkbox" id="cardPeek">${t('预览答案', 'See answers')}</label></div>
        <canvas id="cardPreview" width="1440" height="900" aria-label="${t('生成的练习页预览', 'Worksheet preview')}"></canvas>
        <div id="cardPaging">
          ${action('cardBack', 'left', t('前一页', 'Previous page'), 'square', true)}
          <span id="cardIndex"></span>
          ${action('cardForward', 'right', t('后一页', 'Next page'), 'square', true)}
        </div>
      </div>
    </div>
    <div class="card-submit">
       <span role="status" id="cardStatus"></span>
       <button type="button" class="primary" id="cardCreate">${icon('sheet')}<span>${t('生成练习页', 'Create pages')}</span></button>
    </div>`,
  );
  dlg.classList.add('cards-dialog');
  const title = input('cardTitle');
  const entries = el<HTMLTextAreaElement>('cardPairs');
  const skip = input('cardSkip'),
    header = el('cardHeader');
  const parse = () => parsePairs(entries.value, swap.checked, table?.type, skip.checked);
  const swap = input('cardReverse'),
    peek = input('cardPeek');
  const preview = el<HTMLCanvasElement>('cardPreview');
  const previous = button('cardBack'),
    next = button('cardForward');
  const submit = button('cardCreate'),
    sampleButton = button('cardExample');
  const note = el('cardStatus');
  const form = dlg.querySelector<HTMLElement>('.card-work')!;
  const caption = dlg.querySelector('#cardCaption strong')!;
  const head = () => title.value.trim() || defaultTitle;
  const full = t(
    '课件容量不足。请减少题目或先导出已有讲义。',
    'Not enough room. Use fewer pairs or export the current lesson first.',
  );
  function status(message: string, error = false) {
    note.textContent = message;
    note.classList.toggle('mistake', error);
  }
  function update() {
    if (busy || !dlg.open) return;
    header.hidden = !entries.value.trim().includes('\n');
    if (header.hidden) skip.checked = false;
    const result = parse();
    const empty = !result.ok && result.reason === 'empty';
    entries.setAttribute('aria-invalid', String(!result.ok && !empty));
    sampleButton.hidden = !empty || !header.hidden;
    const pairs: Pair[] = result.ok
      ? result.pairs
      : empty
        ? sample.map(([a, b]) => (swap.checked ? [b, a] : [a, b]))
        : [];
    const count = Math.ceil(pairs.length / perSheet);
    const countOK = count + desk.book().length <= pageLimit;
    submit.disabled = !result.ok || !countOK;
    if (result.ok) {
      const total = pairs.length;
      status(
        countOK
          ? t(
              total + ' 题，生成 ' + count + ' 页，答案已遮好。',
              total +
                (total === 1 ? ' prompt' : ' prompts') +
                ' on ' +
                count +
                (count === 1 ? ' page' : ' pages') +
                '. Answers start covered.',
            )
          : full,
        !countOK,
      );
    } else {
      const n = result.line;
      if (empty)
        status(t('每页 4 题。内容只在本机处理。', 'Four per sheet. Processed on this device.'));
      else if (result.reason === 'many')
        status(
          t(
            '一次最多 ' + maxPairs + ' 题，请分批粘贴。',
            'Paste at most ' + maxPairs + ' pairs at a time.',
          ),
          true,
        );
      else if (result.reason === 'length')
        status(
          t(
            '第 ' + n + ' 行太长，问题和答案各限 48 字。',
            'Line ' + n + ' is too long. Use up to 48 characters on each side.',
          ),
          true,
        );
      else
        status(
          t(
            '请检查第 ' + n + ' 行。每行需要两列，不能留空。',
            'Check line ' + n + '. Provide two non-empty columns.',
          ),
          true,
        );
    }
    preview.hidden = !count;
    el('cardPaging').hidden = count <= 1;
    peek.disabled = !count;
    caption.textContent = empty
      ? t('示例', 'Example')
      : count
        ? t('练习预览', 'Preview')
        : t('修正后可预览', 'Fix the row to preview');
    if (!count) {
      preview.getContext('2d')!.clearRect(0, 0, preview.width, preview.height);
      return;
    }
    index = Math.max(0, Math.min(index, count - 1));
    el('cardIndex').textContent = index + 1 + ' / ' + count;
    previous.disabled = !index;
    next.disabled = index + 1 >= count;
    const covers = drawSheet(
      preview,
      empty && !title.value.trim() ? sampleTitle : head(),
      pairs,
      index,
    );
    if (!peek.checked) layers(preview.getContext('2d')!, covers, [], 'screen');
  }
  const fill = () => {
    if (entries.value.trim()) return;
    if (!title.value.trim()) title.value = sampleTitle;
    entries.value = sample
      .map((pair) => pair.join(table ? (table.type === 'csv' ? ',' : '\t') : ' | '))
      .join('\n');
    skip.checked = false;
    index = 0;
    update();
  };
  entries.oninput = () => {
    index = 0;
    update();
  };
  title.oninput = swap.onchange = skip.onchange = peek.onchange = update;
  sampleButton.onclick = fill;
  previous.onclick = () => {
    index--;
    update();
    if (previous.disabled) next.focus({ preventScroll: true });
  };
  next.onclick = () => {
    index++;
    update();
    if (next.disabled) previous.focus({ preventScroll: true });
  };
  submit.onclick = async () => {
    const result = parse();
    if (!result.ok || busy || !dlg.open) return;
    const title = head();
    const pairs = result.pairs;
    const total = Math.ceil(pairs.length / perSheet);
    const pages: Page[] = [];
    form.inert = true;
    submit.disabled = busy = true;
    try {
      for (let i = 0; i < total; i++) {
        status(t('正在生成第 ' + (i + 1) + ' 页…', 'Preparing page ' + (i + 1) + '…'));
        pages.push(await makeSheet(title, pairs, i));
        if (!dlg.open) return;
        if (
          pages.length + desk.book().length > pageLimit ||
          bytes(pages) + bytes(desk.book()) > byteLimit
        )
          return status(full, true);
      }
      if (!desk.add(pages, title)) return status(full, true);
      dlg.close();
    } catch {
      status(
        t('未能生成练习页，请减少题目再试。', 'Could not create pages. Try fewer pairs.'),
        true,
      );
    } finally {
      form.inert = false;
      submit.disabled = busy = false;
    }
  };
  dlg.onkeydown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      submit.click();
    }
  };
  dlg.addEventListener(
    'close',
    () => {
      entries.value = title.value = '';
      preview.width = 1;
    },
    { once: true },
  );
  if (table) entries.value = table.text;
  if (useExample) fill();
  else update();
  if (!useExample && !matchMedia('(pointer: coarse)').matches) entries.focus();
}

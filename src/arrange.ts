import type { Page } from './capture.ts';
import { byteLimit, bytes, pageLimit } from './desk-files.ts';
import { choosePaper, paper, type SheetStyle } from './paper.ts';
import { copyPage } from './copy-page.ts';
import { icon } from './icons.ts';
import { action, modal, t } from './ui.ts';

type Arrangement = { pages: Page[]; current: Page; reference?: Page; draw?: boolean };
const pageName = (number: number) => t('第 ' + number + ' 页', 'Page ' + number);

// The user may dismiss this dialog without changing the live book. Keep the
// page objects themselves intact, including annotations and their undo stacks.
export function arrangePages(
  book: readonly Page[],
  selected: Page | undefined,
  apply: (result: Arrangement) => void,
) {
  const pages = book.slice();
  let current = selected && pages.includes(selected) ? selected : pages.at(-1);
  let reference: Page | undefined;
  let inserting = false;
  const full = pages.length >= pageLimit || bytes(pages) >= byteLimit;
  const limit = t('页面已满，请先腾出空间。', 'No room for a sheet. Free up space first.');
  const dialog = modal(
    t('整理页面', 'Organize pages'),
    `<div class="arrange-tools" ${pages.length ? '' : 'hidden'}>
      <div class="arrange-order">
        ${action('arrangeEarlier', 'left', t('前移', 'Earlier'))}
        ${action('arrangeLater', 'right', t('后移', 'Later'))}
      </div>
      ${action('arrangePin', 'pin', t('固定对照', 'Pin to compare'))}
      ${action('arrangeCopy', 'copy', t('复制此页', 'Duplicate page'), 'square', true)}
      <span class="arrange-count" role="status"></span>
    </div>
    <ol id="arrangeList" aria-label="${t('讲义顺序', 'Page order')}" ${pages.length ? '' : 'hidden'}></ol>
    <p class="arrange-help" id="arrangeHelp"></p>
    <div class="arrange-foot">
      <div class="arrange-insert" role="group" aria-label="${t('插入演算纸', 'Insert a sheet')}">
        ${action('arrangeBlank', 'paper', t('白纸', 'Blank'), 'border')}
        ${action('arrangeGrid', 'grid', t('方格纸', 'Grid'), 'border')}
        ${action('arrangeMore', 'sheet', t('更多纸张', 'More paper'), 'border')}
      </div>
      ${action('arrangeOpen', 'check', t('打开', 'Open'), 'primary')}
    </div>
    <p class="arrange-error" role="alert"></p>`,
  );
  dialog.classList.add('arrange-dialog');
  const control = (id: string) => dialog.querySelector<HTMLButtonElement>('#arrange' + id)!;
  const earlier = control('Earlier'),
    later = control('Later'),
    pin = control('Pin');
  const open = control('Open'),
    blank = control('Blank'),
    grid = control('Grid'),
    more = control('More'),
    copy = control('Copy');
  const list = dialog.querySelector<HTMLOListElement>('#arrangeList')!;
  const count = dialog.querySelector('.arrange-count')!;
  const help = dialog.querySelector('.arrange-help')!;
  const error = dialog.querySelector('.arrange-error')!;
  const insertTools = dialog.querySelector<HTMLElement>('.arrange-insert')!;
  const items = new Map<Page, HTMLLIElement>();
  let dragging: Page | undefined;

  function refresh() {
    const index = current ? pages.indexOf(current) : -1;
    pages.forEach((page, i) => {
      const item = items.get(page)!;
      const btn = item.querySelector('button')!;
      const active = current === page;
      const fixed = reference === page;
      btn.tabIndex = active ? 0 : -1;
      btn.setAttribute('aria-pressed', String(active));
      btn.setAttribute('aria-label', pageName(i + 1) + (fixed ? t('，已固定', ', pinned') : ''));
      btn.classList.toggle('fixed-page', fixed);
      btn.querySelector('span')!.textContent = pageName(i + 1);
    });
    count.textContent = index + 1 + ' / ' + pages.length;
    earlier.disabled = index <= 0;
    later.disabled = index === pages.length - 1;
    pin.disabled = pages.length < 2;
    pin.setAttribute('aria-pressed', String(!!reference));
    const pinLabel = reference ? t('取消固定', 'Unpin') : t('固定对照', 'Pin to compare');
    pin.querySelector('span')!.textContent = pin.title = pinLabel;
    pin.setAttribute('aria-label', pinLabel);
    const changed = pages.some((page, i) => page !== book[i]);
    const label = reference
      ? t('两页同屏', 'Compare')
      : changed
        ? t('应用并打开', 'Apply & open')
        : t('打开第 ' + (index + 1) + ' 页', 'Open page ' + (index + 1));
    insertTools.hidden = !!reference;
    open.hidden = !current;
    open.title = label;
    open.setAttribute('aria-label', label);
    help.textContent = !current
      ? t('选一张演算纸，开始书写。', 'Choose a sheet to start writing.')
      : reference
        ? t(
            '已固定' + pageName(pages.indexOf(reference) + 1) + '，再选一页同屏对照。',
            pageName(pages.indexOf(reference) + 1) + ' is pinned. Choose another page to compare.',
          )
        : t(
            (pages.length > 1 ? '拖动缩略图可排序。' : '') + '演算纸会插在选中页之后。',
            (pages.length > 1 ? 'Drag to reorder. ' : '') +
              'A new sheet opens after the selected page.',
          );
    open.innerHTML = icon(reference ? 'split' : 'check') + '<span>' + label + '</span>';
    blank.disabled = grid.disabled = more.disabled = full;
    copy.hidden = !!reference;
    copy.disabled = full || !current;
    error.textContent = full && !reference ? limit : '';
  }

  function select(page: Page, focus = true) {
    if (page === reference) reference = current;
    current = page;
    refresh();
    const btn = items.get(page)!.querySelector('button')!;
    if (focus) btn.focus({ preventScroll: true });
    btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function move(page: Page, to: number, trigger?: HTMLButtonElement) {
    const from = pages.indexOf(page);
    if (to < 0 || to >= pages.length || to === from) return;
    pages.splice(from, 1);
    pages.splice(to, 0, page);
    list.insertBefore(items.get(page)!, list.children[to > from ? to + 1 : to] ?? null);
    if (page === reference) refresh();
    else {
      select(page, !trigger);
      if (trigger?.disabled) items.get(page)!.querySelector('button')!.focus();
    }
  }

  function endDrag() {
    if (dragging) items.get(dragging)!.classList.remove('arrange-moving');
    dragging = undefined;
    list.querySelector('.arrange-target')?.classList.remove('arrange-target');
  }

  for (const page of pages) {
    const item = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    // Only the pre-rendered, masked thumbnail belongs in this view.
    btn.innerHTML = `<img draggable="false" alt=""><span></span>${icon('grip')}${icon('check')}${icon('pin')}`;
    btn.querySelector('img')!.src = page.thumb;
    btn.setAttribute('aria-keyshortcuts', 'Shift+ArrowLeft Shift+ArrowRight Shift+Home Shift+End');
    btn.title = t(
      '方向键选择，Shift 加左右键移动',
      'Arrows select, Shift with left or right moves',
    );
    btn.onclick = () => select(page);
    btn.onkeydown = (event) => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      const index = pages.indexOf(page);
      const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
      const targets: Record<string, number> = {
        ArrowLeft: index - 1,
        ArrowRight: index + 1,
        ArrowUp: index - columns,
        ArrowDown: index + columns,
        Home: 0,
        End: pages.length - 1,
      };
      if (!(event.key in targets)) return;
      event.preventDefault();
      const target = targets[event.key];
      if (event.shiftKey) move(page, target);
      else if (pages[target]) select(pages[target]);
    };
    btn.draggable = pages.length > 1;
    btn.ondragstart = (e) => {
      if (!e.dataTransfer) return;
      dragging = page;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('application/x-inkrewind-page', 'move');
      item.classList.add('arrange-moving');
    };
    btn.ondragover = (e) => {
      if (!dragging || dragging === page) return;
      e.preventDefault();
      item.classList.add('arrange-target');
    };
    btn.ondragleave = () => item.classList.remove('arrange-target');
    btn.ondrop = (e) => {
      if (!dragging) return;
      e.preventDefault();
      const source = dragging;
      endDrag();
      move(source, pages.indexOf(page));
    };
    btn.ondragend = endDrag;
    item.append(btn);
    items.set(page, item);
    list.append(item);
  }

  earlier.onclick = () => current && move(current, pages.indexOf(current) - 1, earlier);
  later.onclick = () => current && move(current, pages.indexOf(current) + 1, later);
  pin.onclick = () => {
    if (!current) return;
    if (reference) reference = undefined;
    else {
      reference = current;
      const i = pages.indexOf(current);
      current = pages[i + 1] ?? pages[i - 1];
    }
    select(current);
  };
  open.onclick = () => {
    if (!current || inserting) return;
    dialog.close();
    apply({ pages, current, reference });
  };

  copy.onclick = () => {
    if (!current || inserting || reference || full) return;
    if (bytes(pages) + current.bytes > byteLimit) {
      error.textContent = limit;
      return;
    }
    const duplicate = copyPage(current);
    pages.splice(pages.indexOf(current) + 1, 0, duplicate);
    dialog.close();
    apply({ pages, current: duplicate });
  };

  async function insert({ pattern, portrait }: SheetStyle) {
    if (inserting || full) return;
    inserting = true;
    const index = current ? pages.indexOf(current) + 1 : 0;
    const body = dialog.querySelector<HTMLElement>('.modal-body')!;
    body.inert = true;
    body.setAttribute('aria-busy', 'true');
    let sheet: Page;
    try {
      sheet = await paper(pattern, portrait);
    } catch {
      error.textContent = t('无法创建演算纸，请重试。', 'Could not create the sheet. Try again.');
      return;
    } finally {
      inserting = false;
      body.inert = false;
      body.removeAttribute('aria-busy');
    }
    if (!dialog.open) return;
    if (bytes(pages) + sheet.bytes > byteLimit) {
      error.textContent = limit;
      return;
    }
    pages.splice(index, 0, sheet);
    dialog.close();
    apply({ pages, current: sheet, draw: true });
  }
  blank.onclick = () => void insert({ pattern: 'blank', portrait: false });
  grid.onclick = () => void insert({ pattern: 'grid', portrait: false });
  more.onclick = () =>
    choosePaper(
      current
        ? t('在选中页后插入。', 'Insert after the selected page.')
        : t('选一张纸开始书写。', 'Pick a sheet to begin.'),
      (style) => void insert(style),
    );
  dialog.setAttribute('aria-describedby', 'arrangeHelp');
  if (current) select(current);
  else {
    refresh();
    blank.focus();
  }
}

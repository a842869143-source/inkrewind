import { icon, type Icon } from './icons.ts';
import { button, el, input, modal, t, repo } from './ui.ts';
import { showOfflineStatus } from './offline-status.ts';

declare const __WEB__: boolean;

type Tool = [id: string, symbol: Icon, name: string, detail: string, key?: string];
const tools: Tool[] = [
  [
    'file',
    'folder',
    t('打开文件', 'Open a file'),
    t('PDF、图片、视频或可编辑课件', 'PDF, images, video or an editable lesson'),
    'Ctrl O',
  ],
  [
    'saveLesson',
    'lesson',
    t('保存课件', 'Save an editable lesson'),
    t('下次打开 .inkrewind 接着讲', 'Keep your pages and editable ink in one file'),
    'Ctrl S',
  ],
  [
    'recoverDemo',
    'book',
    t('取回示例页', 'Recover sample pages'),
    t(
      '将修改过的示例另存，或添加到本课',
      'Save edited sample pages separately or add them to this lesson',
    ),
  ],
  [
    'arrange',
    'grid',
    t('整理页面', 'Organize pages'),
    t('排序、插入演算纸或固定对照页', 'Reorder, insert graph paper or pin a reference'),
    'O',
  ],
  [
    'blankStart',
    'paper',
    t('白纸开讲', 'Start with blank paper'),
    t('从一张空白页开始本课', 'Start a new lesson on a blank sheet of paper'),
  ],
  [
    'trim',
    'crop',
    t('裁剪与旋转', 'Crop and rotate'),
    t('裁掉多余白边，调整讲义方向', 'Trim the margins or fix a sideways page'),
    'C',
  ],
  [
    'curtain',
    'curtain',
    t('遮屏与计时', 'Hide the screen'),
    t('换卷或给学生 1、3、5 分钟独立思考', 'Pause for a paper change or start a timer'),
    'H',
  ],
  [
    'tryQuiz',
    'question',
    t('体验随堂练习', 'Try a guided quiz'),
    t('三页几何讲义，按编号揭晓答案', 'Three geometry pages with answers to reveal'),
  ],
  [
    'question',
    'question',
    t('遮答案', 'Cover answers'),
    t('拖框出题，点编号揭晓', 'Draw answer boxes and reveal each step'),
    'Q',
  ],
  [
    'draw',
    'pen',
    t('批注', 'Annotate'),
    t('画笔、荧光笔、箭头和橡皮', 'Pen, highlighter, arrow and eraser'),
    'P',
  ],
  [
    'laser',
    'laser',
    t('激光笔', 'Laser pointer'),
    t('按住拖动，松手消失', 'Drag to point. Release to fade.'),
    'L',
  ],
  [
    'redact',
    'mask',
    t('遮住姓名', 'Cover names'),
    t('在已存页遮住姓名和人脸', 'Hide names and faces on a saved page'),
  ],
  [
    'sideBySide',
    'split',
    t('两页同屏', 'Side by side'),
    t('对比已存页和当前画面', 'Compare a saved page and the current view'),
  ],
  [
    'zoom',
    'zoom',
    t('放大讲义', 'Zoom into a page'),
    t('双击局部放大，拖动画面，按 0 还原', 'Double click a detail, drag to pan, press 0 to reset'),
    '+',
  ],
  [
    'project',
    'expand',
    t('全屏展示', 'Present'),
    t('投影时用翻页笔逐步讲解', 'Use a clicker to reveal answers or advance'),
    'F',
  ],
  [
    'export',
    'download',
    t('导出与分享', 'Export & share'),
    t('练习和讲解版本，PDF 或长图', 'Practice or annotated PDF and long JPG'),
  ],
  [
    'camera',
    'camera',
    t('开摄像头', 'Start camera'),
    t('使用本机相机或 USB 展台', 'Use a local camera or USB visualizer'),
  ],
  [
    'pair',
    'phone',
    t('连接手机', 'Pair phone'),
    t('用手机作为实物展台', 'Use a phone as your document camera'),
  ],
  [
    'capture',
    'save',
    t('存页', 'Save page'),
    t('把当前画面放入页册', 'Keep the current frame in the tray'),
    'S',
  ],
  ['rewind', 'rewind', t('回看', 'Rewind'), t('找回最近的画面', 'Recover a recent frame'), 'R'],
];
export function classroomTools() {
  const noticeLink =
    location.protocol === 'file:'
      ? URL.createObjectURL(
          new Blob([el('notices').textContent || ''], { type: 'text/plain;charset=utf-8' }),
        )
      : './notices.txt';
  const help = button('help');
  help.setAttribute('aria-keyshortcuts', 'Control+k Meta+k /');
  help.onclick = (event) => {
    let active = 0;
    const dlg = modal(
      t('课堂工具', 'Classroom tools'),
      `
      <div class="tool-search">${icon('search')}<input type="search" id="findTool" role="combobox" aria-autocomplete="list" aria-controls="toolList" aria-expanded="true" autocomplete="off" aria-label="${t('搜索功能', 'Find a tool')}" placeholder="${t('输入关键词，如 PDF、计时、演算纸', 'Try PDF, timer or paper')}"></div>
      <div id="toolList" role="listbox" aria-label="${t('可用操作', 'Available tools')}"></div>
      <p id="noTools" role="status" hidden>${t('这里找不到这个工具。试试其他关键词，或打开下方指南。', 'No match here. Try another word or open the guide below.')}</p>
      <details id="toolGuide"><summary>${t('使用指南与快捷键', 'Guide and keyboard shortcuts')}</summary><ol>
<li>${t('用「打开文件」导入 PDF、课件、视频或多张图片。也可粘贴截图。PDF 可指定页码，如 1, 3-5。', 'Open a PDF, lesson, video or images. You can also paste screenshots. Choose PDF pages in teaching order, for example 1, 3-5.')}</li>
<li>${t('在「整理」中拖动排序、固定对照页或插入演算纸。「保存课件」保留可编辑笔迹和答案框。课件包含答案，请勿当作练习发给学生。', 'Organize pages to change order, pin a reference or add paper. Save lesson keeps editable ink and answer boxes. Lesson files contain answers. Send students a practice PDF instead.')}</li>
<li>${t('手机可直接开后置摄像头。将镜头固定，画面尽量填满纸张或白板。请先确认拍摄许可。', 'Start the camera on a phone or computer. Get permission first. Keep it steady with the sheet or board filling the view.')}</li>
<li>${t('翻页或擦除前后，各停一秒左右，手移出画面。自动检测有时会漏存或多存。', 'Move hands away. Hold still for about a second before and after a turn or wipe. Auto-save can miss a page or add an extra one.')}</li>
<li>${t('点「两页同屏」对照上一页和当前画面。要对照更早的一页，先点选它。', 'Choose Side by side to compare the last page with the current view. To use an earlier page, select it first.')}</li>
<li>${t('拖动时间条回看最近约 20 秒，找到需要的画面再补存。画面越大，能回看的时间可能越短。', 'Drag the timeline to recover up to 20 seconds of recent stills. Large frames shorten this window. Save any frame you want to keep.')}</li>
<li>${t('用激光笔临时指示。批注或遮答案会先存下当前帧，直播仍会继续。按住 Shift 可以画直线。', 'Point with the laser. Annotate or Hide answers saves the current frame while capture continues. Hold Shift to draw straight lines.')}</li>
<li>${t('在答案上拖出矩形，点编号逐步揭晓。练习版会重新遮住所有答案并去掉批注，讲解版会显示答案和批注。遮挡只作用于这一页。', 'Drag over an answer and tap its number to reveal it. Practice hides all covered answers and removes annotations. Lesson shows the answers and annotations. Check every page separately.')}</li>
<li>${t('记得手动存下最后一页。点已存页，用「遮住姓名」框选隐私区域。导出只包括勾选的页面。', 'Save the final page manually. Select a saved page, then Cover names and drag to mask sensitive areas. Export only the pages you check.')}</li>
</ol>
<div class="keys">
<span><kbd>←</kbd> <kbd>→</kbd> ${t('翻看已存页', 'Browse saved pages')}</span>
<span><kbd>+</kbd> <kbd>−</kbd> <kbd>0</kbd> ${t('放大、缩小、还原', 'Zoom in, out and reset')}</span>
<span><kbd>PgUp</kbd> <kbd>PgDn</kbd> ${t('逐步揭晓或翻页', 'Step through answers and pages')}</span>
<span><kbd>H</kbd> ${t('遮屏与计时', 'Hide screen and time a task')}</span>
<span><kbd>C</kbd> ${t('裁剪与旋转', 'Crop and rotate')}</span>
<span><kbd>O</kbd> ${t('整理页面', 'Organize pages')}</span>
<span><kbd>Ctrl S</kbd> ${t('保存课件', 'Save lesson')}</span>
<span><kbd>S</kbd> ${t('存页', 'Save page')}</span>
<span><kbd>R</kbd> ${t('回看', 'Rewind')}</span>
<span><kbd>L</kbd> ${t('激光笔', 'Laser')}</span>
<span><kbd>P</kbd> ${t('批注', 'Annotate')}</span>
<span><kbd>Q</kbd> ${t('遮答案', 'Hide answers')}</span>
<span><kbd>Ctrl Z</kbd> ${t('撤销批注', 'Undo stroke')}</span>
<span><kbd>F</kbd> ${t('全屏展示', 'Present')}</span>
<span><kbd>B</kbd> ${t('全屏时两页同屏', 'Compare in presentation')}</span>
</div>
<p>${t('页面仅存在本标签的内存里。导出后请关闭标签。离线缓存只存应用资源。手机配对需联网。', 'Pages live in this tab’s memory. Export before closing. The offline cache stores app files only. Phone pairing requires a network.')}</p>
<p><a href="${repo}" target="_blank" rel="noopener noreferrer">GitHub</a>　<a href="${noticeLink}" target="_blank" rel="noopener">${t('开源许可', 'Licenses')}</a></p></details>`,
    );
    dlg.classList.add('tools-dialog');
    // Offline copies already embed the complete app and never register a worker.
    if (__WEB__) showOfflineStatus(dlg);
    const find = input('findTool'),
      list = el('toolList'),
      guide = el<HTMLDetailsElement>('toolGuide');
    let matches: Tool[] = [];
    const choose = (i: number, scroll = true) => {
      if (!matches.length) {
        find.removeAttribute('aria-activedescendant');
        return;
      }
      active = (i + matches.length) % matches.length;
      for (let n = 0; n < list.children.length; n++)
        list.children[n].setAttribute('aria-selected', String(n === active));
      const item = list.children[active];
      find.setAttribute('aria-activedescendant', item.id);
      if (scroll) item.scrollIntoView({ block: 'nearest' });
    };
    const run = (index: number) => {
      if (!matches[index]) return;
      const target = button(matches[index][0]);
      if (target.disabled) return;
      dlg.close();
      target.click();
    };
    const refresh = () => {
      guide.open = false;
      const terms = find.value.toLowerCase().trim().split(/\s+/);
      matches = tools.filter(([id, , name, detail, key]) => {
        const target = button(id);
        if (target.disabled || target.hidden || target.closest('[hidden]')) return false;
        const aliases: Record<string, string> = {
          arrange: '白纸 方格纸 空白 草稿纸 blank worksheet grid scratch',
          file: '导入 讲义 import png jpg 视频 图片 .inkrewind',
          recoverDemo: '找回 恢复 示例课件 演算纸 restore demo changes',
          curtain: '倒计时 timer break',
          question: '遮挡 揭晓 reveal 答案 quiz',
          export: '练习 讲解版 download jpg',
          draw: '写字 画图 直线 pencil ink',
        };
        const line = [id, name, detail, key, target.title, aliases[id]].join(' ').toLowerCase();
        return terms.every((term) => line.includes(term));
      });
      // Prefer visible tool names over incidental matches in hints or synonyms.
      const query = terms.join(' ');
      if (query) {
        const score = ([, , name, , key]: Tool) => {
          const title = name.toLowerCase();
          if (title === query || key?.toLowerCase() === query) return 0;
          if (title.startsWith(query)) return 1;
          if (terms.every((word) => title.includes(word))) return 2;
          return 3;
        };
        matches.sort((a, b) => score(a) - score(b));
      }
      list.replaceChildren();
      el('noTools').hidden = !!matches.length;
      matches.forEach(([id, symbol, name, detail, key], n) => {
        const row = document.createElement('div');
        row.id = 'tool-' + id;
        row.setAttribute('role', 'option');
        row.innerHTML =
          icon(symbol) +
          '<span><strong>' +
          name +
          '</strong><small>' +
          detail +
          '</small></span>' +
          (key ? '<kbd>' + key + '</kbd>' : '');
        row.onclick = () => run(n);
        list.append(row);
      });
      choose(0, false);
      list.scrollTop = 0;
    };
    find.oninput = refresh;
    find.onkeydown = (e) => {
      if (e.isComposing) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        run(active);
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        choose(active + (e.key === 'ArrowDown' ? 1 : -1));
      }
    };
    guide.ontoggle = () => {
      list.hidden = guide.open;
      find.setAttribute('aria-expanded', String(!guide.open));
      if (guide.open) el('noTools').hidden = true;
      else el('noTools').hidden = !!matches.length;
    };
    find.onfocus = () => (guide.open = false);
    refresh();
    // On a touch screen, let the teacher tap a tool without the keyboard covering it.
    if ((event as PointerEvent).pointerType !== 'touch') find.focus();
  };
}

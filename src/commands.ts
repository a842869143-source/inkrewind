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
    t('课件、PDF、图片、视频或 CSV 和 TSV 表格', 'Lessons, PDF, images, video, CSV or TSV'),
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
    'addSheet',
    'sheet',
    t('选择纸张', 'Choose paper'),
    t(
      '坐标系、田字格、点阵纸、横线、四线三格或五线谱',
      'Axes, dots, ruled sheets, handwriting, Hanzi or music staff',
    ),
    'N',
  ],
  [
    'makeCards',
    'cards',
    t('粘贴制卡', 'Make cards'),
    t('粘贴表格两列，生成问答卡', 'Turn two columns into practice sheets'),
    'T',
  ],
  [
    'startRecall',
    'recall',
    t('抽题自测', 'Self-test'),
    t('逐题回忆，重练没记住的题', 'Review one answer at a time and retry missed questions'),
    'D',
  ],
  [
    'audience',
    'audience',
    t('学生屏', 'Student view'),
    t('单独打开投影窗口，只展示确认过的已存页', 'Show a saved page in a separate projector window'),
    'V',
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
    'geometry',
    'geometry',
    t('几何图形', 'Geometry'),
    t('直线、矩形、圆和三角形', 'Lines, rectangles, circles and triangles'),
    'G',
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
    t('练习和讲解版、长图或 A4 合印与笔记纸', 'Practice, notes, two-up A4 PDF or long JPG'),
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
  [
    'invite',
    'share',
    t('分享拾页', 'Share InkRewind'),
    t('复制公开示例链接，或让同事扫码试用', 'Show a QR code or copy a public example link'),
  ],
];

// Each shelf follows a classroom task. Some tools are useful in two places.
// The unfiltered list keeps its familiar order for keyboard users.
const shelves = [
  { id: 'all', label: t('全部', 'All'), items: [] },
  {
    id: 'prep',
    label: t('备课', 'Prep'),
    items: [
      'file',
      'makeCards',
      'addSheet',
      'arrange',
      'blankStart',
      'trim',
      'saveLesson',
      'recoverDemo',
    ],
  },
  {
    id: 'teach',
    label: t('讲课', 'Teach'),
    items: [
      'audience',
      'curtain',
      'geometry',
      'draw',
      'laser',
      'sideBySide',
      'project',
      'zoom',
      'camera',
      'pair',
      'capture',
      'rewind',
    ],
  },
  {
    id: 'study',
    label: t('练习', 'Study'),
    items: ['startRecall', 'makeCards', 'tryQuiz', 'question', 'export'],
  },
  { id: 'share', label: t('分享', 'Share'), items: ['export', 'redact', 'saveLesson', 'invite'] },
];
export function classroomTools(openGeometry: () => void) {
  const control = (id: string) => button(id === 'geometry' ? 'draw' : id);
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
      <div id="toolShelves" role="group" aria-label="${t('按用途筛选', 'Filter tools by task')}">
        ${shelves.map(({ id, label }) => `<button type="button" data-shelf="${id}" aria-controls="toolList">${label}</button>`).join('')}
      </div>
      <div id="toolList" role="listbox" aria-label="${t('可用操作', 'Available tools')}"></div>
      <p id="noTools" role="status" hidden>${t('这里找不到这个工具。试试其他关键词，或打开下方指南。', 'No match here. Try another word or open the guide below.')}</p>
      <details id="toolGuide"><summary>${t('使用指南与快捷键', 'Guide and keyboard shortcuts')}</summary><ol>
<li>${t('用「打开文件」导入 PDF、课件、视频或多张图片。也可粘贴截图。PDF 可指定页码，如 1, 3-5。', 'Open a PDF, lesson, video or images. You can also paste screenshots. Choose PDF pages in teaching order, for example 1, 3-5.')}</li>
<li>${t('在「整理」中拖动排序、固定对照页或插入演算纸。「保存课件」保留可编辑笔迹和答案框。课件包含答案，请勿当作练习发给学生。', 'Organize pages to change order, pin a reference or add paper. Save lesson keeps editable ink and answer boxes. Lesson files contain answers. Send students a practice PDF instead.')}</li>
<li>${t('按 T 从表格粘贴两列，或每行输入「问题 | 答案」。交换问答后可反向练习，每页最多四题。按 N 添加纸张，按 G 在纸上画图。', 'Press T and paste two columns or type one question | answer per line. Reverse sides to practice the other way. Each sheet holds up to four pairs. N adds paper. G opens shapes.')}</li>
<li>${t('手机可直接开后置摄像头。将镜头固定，画面尽量填满纸张或白板。请先确认拍摄许可。', 'Start the camera on a phone or computer. Get permission first. Keep it steady with the sheet or board filling the view.')}</li>
<li>${t('翻页或擦除前后，各停一秒左右，手移出画面。自动检测有时会漏存或多存。', 'Move hands away. Hold still for about a second before and after a turn or wipe. Auto-save can miss a page or add an extra one.')}</li>
<li>${t('点「两页同屏」对照上一页和当前画面。要对照更早的一页，先点选它。', 'Choose Side by side to compare the last page with the current view. To use an earlier page, select it first.')}</li>
<li>${t('拖动时间条回看最近约 20 秒，找到需要的画面再补存。画面越大，能回看的时间可能越短。', 'Drag the timeline to recover up to 20 seconds of recent stills. Large frames shorten this window. Save any frame you want to keep.')}</li>
<li>${t('用激光笔临时指示。批注或遮答案会先存下当前帧，直播仍会继续。按住 Shift 可以画直线。', 'Point with the laser. Annotate or Hide answers saves the current frame while capture continues. Hold Shift to draw straight lines.')}</li>
<li>${t('在答案上拖出矩形，点编号逐步揭晓。练习版会重新遮住所有答案并去掉批注，讲解版会显示答案和批注。遮挡只作用于这一页。', 'Drag over an answer and tap its number to reveal it. Practice hides all covered answers and removes annotations. Lesson shows the answers and annotations. Check every page separately.')}</li>
<li>${t('记得手动存下最后一页。点已存页，用「遮住姓名」框选隐私区域。导出只包括勾选的页面。', 'Save the final page manually. Select a saved page, then Cover names and drag to mask sensitive areas. Export only the pages you check.')}</li>
<li>${t('选好已存页，按 V 打开学生屏，拖到扩展显示器。再次按 V 投放，换页自动定格，遮屏会清除定格。投放前请确认姓名已遮好。', 'Select a saved page and press V. Move the student window to an extended display, then press V again. Check names first. Changing pages freezes the last one. H clears a frozen page.')}</li>
<li>${t('有答案框后按 D 自测。先回忆再揭晓，没记住的题可以再练，也能选中所在页面打印。', 'Press D to study covered answers. Think before revealing. Retry missed answers or print their pages.')}</li>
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
<span><kbd>T</kbd> ${t('粘贴制卡', 'Make cards')}</span>
<span><kbd>N</kbd> ${t('选用纸张', 'Choose paper')}</span>
<span><kbd>G</kbd> ${t('绘制几何图形', 'Draw a shape')}</span>
<span><kbd>D</kbd> ${t('用答案框自测', 'Self-test on covered answers')}</span>
<span><kbd>V</kbd> ${t('打开学生屏、投放或定格', 'Open, show or freeze student view')}</span>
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
    let matches: Tool[] = [],
      shelf = shelves[0];
    const filters = el('toolShelves');
    const buttons = [...filters.querySelectorAll<HTMLButtonElement>('button')];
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
      const id = matches[index][0];
      const target = control(id);
      if (target.disabled) return;
      dlg.close();
      if (id === 'geometry') openGeometry();
      else target.click();
    };
    const refresh = () => {
      guide.open = false;
      const terms = find.value.toLowerCase().trim().split(/\s+/);
      for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.shelf === shelf.id));
      matches = tools.filter(([id, , name, detail, key]) => {
        if (shelf.items.length && !shelf.items.includes(id)) return false;
        const target = control(id);
        if (target.disabled || (id !== 'makeCards' && target.closest('[hidden]'))) return false;
        const aliases: Record<string, string> = {
          arrange: '白纸 方格纸 空白 草稿纸 复制 副本 blank worksheet grid scratch copy duplicate',
          invite: '二维码 示例 群 分享链接 QR link share demo',
          makeCards:
            '单词 英语 闪卡 复习 Excel CSV TSV 表格 词汇 vocabulary spreadsheet excel paste pair question',
          addSheet:
            '字帖 语文 英语 数学 坐标纸 音乐 练字格 纸张 竖向 横向 templates graph penmanship manuscript',
          audience: '双屏 第二屏 副屏 投屏 投影 大屏 定格 projector screen display freeze',
          geometry: '图形 椭圆 正方形 正圆 方框 画圆 shapes square ellipse',
          startRecall: '复习 错题 练习 随机 卡片 flashcards quiz recall drill retry',
          file: '导入 讲义 import png jpg 视频 图片 .inkrewind csv tsv 表格',
          recoverDemo: '找回 恢复 示例课件 演算纸 restore demo changes',
          curtain: '倒计时 timer break',
          question: '遮挡 揭晓 reveal 答案 quiz',
          export: '练习 讲解版 打印 二合一 合并 讲义 排版 download jpg print handout',
          draw: '写字 画图 pencil ink',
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
      if (shelf.items.length)
        matches.sort((a, b) => shelf.items.indexOf(a[0]) - shelf.items.indexOf(b[0]));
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
    // Typing always searches the whole desk. A previously chosen category
    // must never make a known shortcut disappear.
    find.oninput = () => {
      shelf = shelves[0];
      refresh();
    };
    buttons.forEach((b, i) => {
      b.onclick = () => {
        shelf = shelves[i];
        find.value = '';
        refresh();
      };
      b.onkeydown = (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          find.focus();
          choose(0);
        }
      };
    });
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
      list.hidden = filters.hidden = guide.open;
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

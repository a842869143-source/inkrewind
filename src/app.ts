import { magnifier } from './magnifier.ts';
import { classroomTools } from './commands.ts';
import { curtain } from './curtain.ts';
import { editFrame } from './trim.ts';
import { arrangePages } from './arrange.ts';
import { choosePaper, paper, paperName } from './paper.ts';
import { audience } from './audience.ts';
import type { CardSource } from './card-pairs.ts';
import { cardMaker } from './cards.ts';
import { openRecall } from './recall.ts';
import { bytes, pageLimit, byteLimit, recoverSample, saveClass } from './desk-files.ts';
import { importMedia } from './import.ts';
import { layers } from './paint.ts';
import { Notes, answers, sampleAnswers, fitPoint, rectangle, type Point } from './marks.ts';
import { teaching } from './teaching.ts';
import { downloadPage, exportPages } from './output.ts';
import {
  canvas,
  thumb,
  drawCamera,
  Session,
  readSample,
  still,
  type Frame,
  type Page,
} from './capture.ts';
import { editedExample, worksheet, turn } from './demo.ts';
import {
  button as btn,
  el,
  fmt,
  input,
  t,
  zh,
  initLanguage,
  initTheme,
  toast,
  confirmAction,
  label,
  modal,
} from './ui.ts';
import { camera, closeTracks, mediaError, stayAwake } from './media.ts';
import { studio } from './studio.ts';
import { filmstrip } from './filmstrip.ts';

studio();
initLanguage();
initTheme();
btn('compare').hidden = btn('exitProject').hidden = true;
const surface = el<HTMLCanvasElement>('surface'),
  review = el<HTMLCanvasElement>('review');
const seek = input('seek');
const auto = input('auto');
const books = { demo: [] as Page[], lesson: [] as Page[] };
let source: 'demo' | 'camera' | 'phone' | 'file' | 'stopped' | 'photos' = 'demo';
let session = new Session();
let browsing: Frame | undefined;
let selected: Page | undefined;
let pinned: Frame[] = [];
const examplePages = new WeakMap<Blob, number>();
let samplePosition = 0;
// A sheet may still be encoding when the teacher clears a lesson, starts
// another capture or imports a book. Invalidate that work at each boundary.
let paperRequest = 0;
let demoIndex = 1;
let demoTime = 0;
let lessonName = '',
  exampleName = '';
let fixed: Page | undefined;
let held = false,
  captureGeneration = 0;
let busy = false,
  comparing = false;
let demoSheets: HTMLCanvasElement[] = [];
const pages = () => (source === 'demo' ? books.demo : books.lesson);
const frames = () => (pinned.length ? pinned : session.reel.frames);
const strip = filmstrip(frames);
const screen = audience({ current: () => selected, pages });

function exerciseActions(intro: boolean) {
  const n = pages().reduce((sum, p) => sum + answers(p.notes.marks).length, 0);
  btn('tryQuiz').hidden = !intro;
  btn('startRecall').hidden = !intro && !n;
  btn('startRecall').disabled = source === 'demo' && busy;
  el('exerciseRow').hidden = btn('startRecall').hidden;
  btn('cardShortcut').disabled = btn('makeCards').disabled =
    (source === 'demo' && busy) || books.lesson.length >= pageLimit;
  el('recallCount').textContent = intro ? '' : n + t(' 题', n === 1 ? ' box' : ' boxes');
  el('hint').hidden = (intro || !!n) && (source === 'demo' || !books.demo.length);
}

function selfTest() {
  const book = pages().slice();
  const current = selected ? book.indexOf(selected) : -1;
  openRecall(book, current, (indices) => exportPages(book, current, indices));
}

function demoTitle(index: number) {
  return [
    t('直角三角形', 'Right triangles'),
    t('勾股定理', 'Pythagoras'),
    t('公园近路', 'Park shortcut'),
  ][index];
}
const kindText = (kind: Page['kind']) =>
  kind === 'example'
    ? t('练习', 'Quiz')
    : kind === 'import'
      ? t('讲义', 'Sheet')
      : kind === 'auto'
        ? t('自动', 'Auto')
        : kind === 'manual'
          ? t('手动', 'Manual')
          : t('补存', 'Rewind');

function renderList() {
  clearNotice();
  const list = el('pages'),
    saved = el('saved'),
    book = pages();
  const demo = source === 'demo';
  el('pagesTitle').textContent = t('页面', 'Pages');
  el('count').textContent = String(book.length);
  const classTitle = el('classTitle');
  classTitle.textContent = classTitle.title = demo ? exampleName : lessonName;
  classTitle.hidden = !classTitle.title;
  btn('arrange').disabled = demo && busy;
  btn('saveLesson').disabled = !book.length || (demo && busy);
  const intro =
    demo &&
    !busy &&
    demoIndex === 1 &&
    book.length === 1 &&
    examplePages.get(book[0].image) === 0 &&
    !book[0].notes.marks.length &&
    !book[0].masks.length;
  btn('addSheet').disabled = (demo && busy) || book.length >= pageLimit;
  exerciseActions(intro);
  el('firstSheet').hidden = !intro;
  el('pages').classList.toggle('starter', intro);
  for (const id of ['compare', 'projectPrev', 'sideBySide'])
    btn(id).disabled = !book.length || (source === 'photos' && book.length < 2);
  btn('clear').disabled = !book.length;
  btn('export').disabled = !book.length || (source === 'demo' && busy);
  list.hidden = !book.length;
  el('empty').hidden = !!book.length;
  const recover = !demo && books.demo.length > 0;
  btn('recoverDemo').hidden = !recover;
  el('hintLabel').hidden = recover;
  el('hintLabel').textContent =
    source === 'demo'
      ? t('示例与正式课堂分开保存', 'Sample pages stay separate')
      : t('关闭前请保存课件或导出', 'Save or export before closing');
  const offset = [list.scrollLeft, list.scrollTop];
  saved.replaceChildren();
  book.forEach((page, index) => {
    const li = document.createElement('li'),
      b = document.createElement('button');
    b.className = 'page';
    if (page.width < page.height) b.classList.add('tall');
    b.innerHTML =
      '<img alt=""><span class="page-caption"><strong></strong><small></small><time></time></span>';
    b.querySelector('img')!.src = page.thumb;
    const sample = examplePages.get(page.image);
    const title = t('第 ' + (index + 1) + ' 页', 'Page ' + (index + 1));
    const named = sample !== undefined && demo;
    b.querySelector('strong')!.textContent = named ? demoTitle(sample) : title;
    if (named) b.setAttribute('aria-label', title + ' · ' + demoTitle(sample));
    b.querySelector('small')!.textContent = paperName(page) || kindText(page.kind);
    b.querySelector('time')!.textContent =
      page.kind === 'import' || page.kind === 'example' ? '' : fmt(page.at);
    b.setAttribute('aria-current', String(page === selected));
    b.onclick = () => choose(page);
    li.append(b);
    saved.append(li);
  });
  // Only demo pages have a "now" thumbnail. Never expose a student's live
  // camera feed next to a cropped or masked page in the review tray.
  const current = btn('current');
  const latest = session.reel.frames.at(-1);
  current.hidden = !demo || busy || !latest || book.some((p) => p.image === latest.image);
  list.classList.toggle('compact', book.length + Number(!current.hidden) >= 3);
  if (!current.hidden && latest) {
    current.querySelector('img')!.src = latest.thumb;
    current.querySelector('strong')!.textContent = demoTitle(demoIndex);
    current.querySelector('small')!.textContent = t('当前', 'Current');
    current.disabled = !browsing;
    current.setAttribute('aria-current', String(!browsing));
  } else current.querySelector('img')!.removeAttribute('src');
  list.scrollTo(offset[0], offset[1]);
}

let noticeTimer = 0;
function announceSave(kind: Page['kind']) {
  const message =
    kind === 'auto' ? t('上一页已存下', 'Previous page saved') : t('页面已保存', 'Page saved');
  const notice = el('savedNotice');
  notice.textContent = message;
  el('count').hidden = true;
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(clearNotice, 2100);
}
function clearNotice() {
  clearTimeout(noticeTimer);
  el('count').hidden = false;
  el('savedNotice').textContent = '';
}

function archive(frame: Frame, kind: Page['kind']) {
  const book = pages();
  if (book.some((p) => p.image === frame.image))
    return toast(t('这一帧已经存下了', 'This frame is already saved'));
  if (book.length >= pageLimit || bytes(book) + frame.bytes > byteLimit) {
    auto.checked = false;
    toast(t('已到保存上限，请先导出并清空。', 'Page limit reached. Export and clear to continue.'));
    return;
  }
  const p: Page = { ...frame, kind, masks: [], notes: new Notes() };
  book.push(p);
  renderList();
  screen.sync();
  const list = el('pages');
  if (!selected) {
    list.scrollTop = list.scrollHeight;
    list.scrollLeft = list.scrollWidth;
  }
  if (source === 'demo' && busy) return;
  el('saved').lastElementChild?.classList.add('added');
  announceSave(kind);
  return p;
}

function timeline() {
  const reel = frames();
  if (!browsing) {
    seek.max = String(Math.max(0, reel.length - 1));
    seek.value = seek.max;
    el('rangeLabel').textContent =
      reel.length > 1
        ? Number(((reel.at(-1)!.at - reel[0].at) / 1000).toFixed(1)) + t(' 秒', ' s')
        : '—';
  }
  btn('rewind').disabled = seek.disabled = reel.length < 2;
  strip.draw(source === 'demo');
}
function refreshView() {
  const frozen = !!browsing;
  const gallery = source === 'photos';
  const second = referencePage();
  surface.hidden = !!second || ((frozen || gallery) && !comparing);
  el('emptyDesk').hidden = !(gallery && !frozen);
  void compareImages(second);
  stage.classList.toggle(
    'portrait',
    frozen ? browsing!.width < browsing!.height : !gallery && surface.width < surface.height,
  );
  review.hidden = !frozen;
  stage.classList.toggle('split', comparing);
  stage.classList.toggle('demo', source === 'demo' && !frozen);
  if (source === 'demo') {
    el('folio').textContent = demoIndex + 1 + ' / 3';
    surface.setAttribute(
      'aria-label',
      [
        t(
          '直角三角形，两条直角边的平方和等于斜边的平方。',
          'In a right triangle the squares of the two legs add up to the square of the hypotenuse.',
        ),
        t(
          '边长为 3、4、5 的直角三角形，三个正方形的面积分别为 9、16 和 25。',
          'A 3–4–5 triangle with a square on each side. The areas are 9, 16 and 25.',
        ),
        t(
          '公园长 12 米、宽 5 米，对角线长 13 米，比沿边走短 4 米。',
          'The diagonal across a 12 by 5 meter park is 13 meters, saving 4 meters.',
        ),
      ][demoIndex],
    );
  }
  workspace.dataset.view = frozen ? 'review' : source;
  if (frozen || !frames().length) strip.dismiss();
  el('app').classList.toggle('lesson', source !== 'demo');
  btn('compare').setAttribute('aria-pressed', String(comparing));
  el('demoRow').hidden = source !== 'demo' || frozen;
  el('liveRow').hidden = source === 'demo' || frozen;
  el('reviewRow').hidden = !frozen;
  el('timeControls').hidden = !!selected || gallery;
  el('actions').hidden = !selected;
  el('tag').textContent = frozen
    ? selected
      ? t('已存页面', 'Saved page')
      : t('回看', 'Rewind')
    : source === 'demo'
      ? t('示例讲义', 'Sample lesson')
      : source === 'stopped'
        ? t('已结束', 'Stopped')
        : t('实时', 'Live');
  if (comparing)
    el('tag').textContent = gallery
      ? t('两页同屏', 'Side by side')
      : t('已存页 + 当前画面', 'Saved + current');
  else if (frozen && running()) el('tag').textContent += t(' · 仍在采集', ' · Still capturing');
  el('tag').dataset.live = String(!frozen && source !== 'stopped' && source !== 'demo');
  btn('rotate').hidden = gallery || source === 'demo' || source === 'stopped' || frozen;
  btn('prev').hidden = btn('next').hidden = !selected;
  btn('stopReview').hidden = !(selected && running());
  btn('zoom').disabled = gallery && !frozen;
  if (btn('zoom').disabled) zoom(false);
  btn('capture').disabled =
    cameraPending() || (!browsing && (!session.reel.frames.length || (source === 'demo' && busy)));
  const saveLabel = browsing ? t('补存这一帧', 'Save this frame') : t('存下此页', 'Save page');
  const backLabel = gallery
    ? t('下课', 'End lesson')
    : source === 'demo'
      ? t('返回示例', 'Back to demo')
      : source === 'stopped'
        ? t('返回', 'Back')
        : t('回到实时', 'Back to live');
  if (btn('capture').title !== saveLabel) label('capture', 'save', saveLabel);
  if (btn('returnLive').title !== backLabel)
    label('returnLive', gallery ? 'trash' : 'back', backLabel);
  if (selected) {
    const i = pages().indexOf(selected);
    btn('prev').disabled = !neighbor(-1);
    btn('returnLive').hidden = gallery && presenting;
    btn('next').disabled = !neighbor(1);
    btn('unmask').disabled = !selected.masks.length;
    const singleLabel = answers(selected.notes.marks).length
      ? t('存练习图', 'Practice JPG')
      : t('存图片', 'Save JPG');
    if (btn('single').title !== singleLabel) label('single', 'download', singleLabel);
    el('savedCaption').textContent = t('已存第 ' + (i + 1) + ' 页', 'Saved page ' + (i + 1));
    el('reviewTitle').textContent = i + 1 + ' / ' + pages().length;
    if (selected.kind !== 'import' && selected.kind !== 'example') {
      const timestamp = document.createElement('span');
      timestamp.textContent = '  ·  ' + fmt(selected.at);
      el('reviewTitle').append(timestamp);
    }
  } else if (browsing) {
    el('reviewTitle').textContent = t('回看  ', 'Rewind  ') + fmt(browsing.at);
    strip.point();
    el('rangeLabel').textContent =
      '−' + ((pinned.at(-1)!.at - browsing.at) / 1000).toFixed(1) + 's';
  } else timeline();
  el('state').textContent =
    source === 'demo'
      ? browsing
        ? t('拖动时间条选择画面', 'Drag to choose a frame')
        : auto.checked
          ? t('拖动时间条回看', 'Drag to rewind')
          : t('自动保存已关闭', 'Auto-save is off')
      : source === 'stopped'
        ? ''
        : session.settled
          ? t('画面稳定', 'Steady')
          : t('等待稳定', 'Waiting for stillness');
  el('stillLive').hidden = !(frozen && running() && !comparing);
  btn('curtain').disabled = source === 'demo' && busy;
  if (held) {
    const message = document.getElementById('curtainNote');
    if (message) message.textContent = curtainMessage();
  }
  btn('current').disabled = !frozen;
  btn('current').setAttribute('aria-current', String(!frozen));
  el('saved')
    .querySelectorAll('button')
    .forEach((n, i) => n.setAttribute('aria-current', String(pages()[i] === selected)));
  screen.sync();
  tools.sync();
  if (gallery && !frozen) el('tag').textContent = t('本地图片', 'Local images');
}

function choose(page: Page) {
  masking(false);
  selected = page;
  browsing = page;
  pinned = [];
  refreshView();
  const tile = el('saved').children[pages().indexOf(page)] as HTMLElement | undefined;
  if (tile && !presenting) {
    const list = el('pages'),
      box = list.getBoundingClientRect(),
      r = tile.getBoundingClientRect();
    if (r.top < box.top || r.bottom > box.bottom)
      list.scrollTop += r.top < box.top ? r.top - box.top - 4 : r.bottom - box.bottom + 4;
    if (r.left < box.left || r.right > box.right)
      list.scrollLeft += r.left < box.left ? r.left - box.left - 4 : r.right - box.right + 4;
  }
}
function scrub(at: number) {
  masking(false);
  if (!pinned.length) pinned = session.reel.frames.slice();
  if (!pinned.length) return;
  selected = undefined;
  seek.value = String(Math.min(at, pinned.length - 1));
  browsing = pinned[Number(seek.value)];
  refreshView();
}
function resume() {
  comparing = false;
  fixed = undefined;
  masking(false);
  tools.stop();
  selected = browsing = undefined;
  pinned = [];
  if (source === 'photos' && pages().length) choose(pages().at(-1)!);
  else refreshView();
  strip.draw(true);
}
function neighbor(direction: 1 | -1) {
  const book = pages();
  const index = selected ? book.indexOf(selected) : book.length;
  const p = book[index + direction];
  return p && comparing && p === fixed ? book[index + 2 * direction] : p;
}
function navigate(direction: 1 | -1) {
  const next = neighbor(direction);
  if (next) choose(next);
}
btn('prev').onclick = () => navigate(-1);
btn('next').onclick = () => navigate(1);
btn('returnLive').onclick = () => (source === 'photos' ? btn('finish').click() : resume());
btn('current').onclick = resume;
btn('rewind').onclick = () =>
  scrub(Math.max(0, (browsing ? Number(seek.value) : frames().length - 1) - 5));
seek.oninput = () => scrub(Number(seek.value));
auto.onchange = refreshView;
btn('capture').onclick = () => {
  const frame = browsing || session.reel.frames.at(-1);
  if (frame) archive(frame, browsing ? 'rewind' : 'manual');
};
btn('clear').onclick = () =>
  confirmAction(
    t('清空已存页面？', 'Clear saved pages?'),
    source === 'photos'
      ? t('图片和批注将从本次会话移除。', 'This removes images and notes from this session.')
      : t(
          '只清空当前列表。最近画面仍可在时间条中回看。',
          'This clears the page list. Recent frames remain in the rewind strip.',
        ),
    t('清空', 'Clear'),
    () => {
      cancelImport();
      paperRequest++;
      forgetDeleted();
      if (source === 'demo') exampleName = '';
      else lessonName = '';
      screen.blank();
      pages().length = 0;
      renderList();
      resume();
    },
  );
let deleted: { page: Page; book: Page[]; index: number; replacement?: Page } | undefined;
let deletionTimer = 0;
function forgetDeleted() {
  deleted = undefined;
  clearTimeout(deletionTimer);
  el('deleted').hidden = true;
}
function keepUndo(page: Page, book: Page[], index: number, replacement?: Page) {
  forgetDeleted();
  deleted = { page, book, index, replacement };
  el('editNotice').textContent = replacement
    ? t('页面已调整', 'Page adjusted')
    : t('已删除这一页', 'Page removed');
  el('deleted').hidden = false;
  deletionTimer = window.setTimeout(forgetDeleted, 12000);
}
btn('forgetPage').onclick = forgetDeleted;
btn('restore').onclick = () => {
  if (!deleted || deleted.book !== pages()) return forgetDeleted();
  const { book, page, index, replacement } = deleted;
  const at = replacement ? book.indexOf(replacement) : Math.min(book.length, index);
  if (at < 0) return forgetDeleted();
  if (
    (!replacement && book.length >= pageLimit) ||
    bytes(book) - (replacement?.bytes || 0) + page.bytes > byteLimit
  ) {
    toast(t('页面已满，无法恢复。', 'Free space to restore this page.'));
    return;
  }
  book.splice(at, replacement ? 1 : 0, page);
  forgetDeleted();
  renderList();
  choose(page);
};
btn('remove').onclick = () => {
  const book = pages(),
    i = book.indexOf(selected!);
  if (i < 0) return;
  const [page] = book.splice(i, 1);
  keepUndo(page, book, i);
  renderList();
  if (book.length) choose(book[Math.min(i, book.length - 1)]);
  else resume();
};

function paintDemo(c: HTMLCanvasElement) {
  surface.getContext('2d')!.drawImage(c, 0, 0);
}
async function feedDemo(c: HTMLCanvasElement, count: number) {
  const local = session;
  paintDemo(c);
  const frame = await still(c, demoTime, 500);
  if (local !== session) return;
  const index = demoSheets.indexOf(c);
  if (index !== -1) examplePages.set(frame.image, index);
  const sample = readSample(c, session.small, demoTime);
  for (let i = 0; i < count; i++) {
    const at = demoTime;
    const saved = local.ingest({ ...sample, at }, { ...frame, at });
    if (saved && auto.checked) archive(saved, 'auto');
    demoTime += 320;
  }
}
const drill = location.hash === '#drill';
const quiz = location.hash === '#quiz' || drill;
async function practicePages() {
  const first = books.demo[0],
    second = session.reel.frames.at(-1);
  if (!first || !second) return;
  const third = await still(demoSheets[2], demoTime, 500);
  if (source !== 'demo') return;
  const prepared = [first, second, third].map((frame, index): Page => {
    const notes = new Notes();
    // The built-in question covers belong to the lesson, not the undo stack.
    notes.marks.push(...sampleAnswers(index));
    const c = canvas(frame.width, frame.height);
    const ctx = c.getContext('2d')!;
    ctx.drawImage(demoSheets[index], 0, 0);
    layers(ctx, notes.marks, [], 'screen');
    examplePages.set(frame.image, index);
    const preview = thumb(c, 500);
    return {
      ...frame,
      thumb: preview,
      bytes: frame.image.size + 2 * preview.length,
      kind: 'example',
      notes,
      masks: [],
    };
  });
  books.demo = prepared;
  choose(prepared[1]);
}
async function startExample() {
  busy = btn('flip').disabled = true;
  btn('export').disabled = true;
  renderList();
  refreshView();
  await Promise.all(
    ['60px Kalam', '650 62px Fraunces', '600 24px Jakarta'].map((font) =>
      document.fonts.load(font).catch(() => {}),
    ),
  );
  if (source !== 'demo') return;
  demoSheets = [0, 1, 2].map((i) => worksheet(i, zh));
  await feedDemo(demoSheets[0], 12);
  if (source !== 'demo') return;
  await feedDemo(turn(demoSheets[0], demoSheets[1], 0.4), 1);
  if (source !== 'demo') return;
  await feedDemo(demoSheets[1], 11);
  if (source !== 'demo') return;
  if (quiz) await practicePages();
  if (source !== 'demo') return;
  el('toast').hidden = true;
  busy = btn('flip').disabled = false;
  renderList();
  refreshView();
  if (quiz && selected) {
    btn('question').click();
    if (drill) selfTest();
  }
  if (location.hash === '#cards' && !document.querySelector('dialog[open]')) makeCards('example');
}
btn('flip').onclick = async () => {
  if (busy || source !== 'demo') return;
  busy = btn('flip').disabled = true;
  btn('export').disabled = btn('capture').disabled = true;
  tools.sync();
  const before = pages().length;
  const next = (demoIndex + 1) % 3,
    local = session;
  for (const f of [0.18, 0.43, 0.7, 0.94]) {
    if (local !== session) return;
    await feedDemo(turn(demoSheets[demoIndex], demoSheets[next], f), 1);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      await new Promise((r) => setTimeout(r, 80));
  }
  if (local !== session) return;
  demoIndex = next;
  await feedDemo(demoSheets[demoIndex], 10);
  if (local !== session) return;
  busy = btn('flip').disabled = false;
  renderList();
  refreshView();
  if (pages().length > before) {
    const list = el('pages');
    list.scrollTop = list.scrollHeight;
    list.scrollLeft = list.scrollWidth;
    el('saved').lastElementChild?.classList.add('added');
    announceSave('auto');
  }
};
async function loadQuiz(recall: boolean) {
  if (busy || source !== 'demo' || btn('tryQuiz').hidden) return;
  busy = btn('flip').disabled = true;
  tools.stop();
  zoom(false);
  renderList();
  try {
    screen.blank();
    await practicePages();
    if (source === 'demo' && selected) {
      if (location.protocol !== 'file:') history.replaceState(null, '', '#quiz');
    }
  } catch {
    toast(t('无法打开练习，请刷新示例。', 'Could not open the quiz. Reload the example.'));
  } finally {
    if (source === 'demo') {
      busy = btn('flip').disabled = false;
      renderList();
      refreshView();
      if (selected) {
        btn('question').click();
        if (recall) selfTest();
      }
    }
  }
}
btn('tryQuiz').onclick = () => void loadQuiz(false);
btn('startRecall').onclick = () => {
  if (!btn('tryQuiz').hidden) void loadQuiz(true);
  else if (!btn('startRecall').hidden) selfTest();
};
const video = el<HTMLVideoElement>('video');
const cameraPicker = el<HTMLSelectElement>('cameras');
let samplePending = false;
let phoneReady: (() => void) | undefined;
let anim = 0,
  rotation = 0,
  epoch = 0,
  lastDraw = 0,
  lastStill = -Infinity;
let localURL = '',
  requestSerial = 0,
  connectionEnd: (() => void) | undefined;
let lock: WakeLockSentinel | undefined;
const running = () => source === 'file' || source === 'camera' || source === 'phone';
async function keepScreenOn() {
  if (!running()) return;
  const token = await stayAwake();
  if (!running()) void token?.release();
  else lock = token;
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void keepScreenOn();
});
function detach() {
  cancelAnimationFrame(anim);
  phoneReady = undefined;
  const disconnect = connectionEnd;
  connectionEnd = undefined;
  video.onended = video.onerror = null;
  video.pause();
  closeTracks(video.srcObject as MediaStream | null);
  video.srcObject = null;
  video.removeAttribute('src');
  video.load();
  if (localURL) URL.revokeObjectURL(localURL);
  localURL = '';
  void lock?.release();
  lock = undefined;
  disconnect?.();
}
function stop() {
  requestSerial++;
  source = 'stopped';
  detach();
  el('liveName').textContent = t('已结束', 'Stopped');
  btn('play').hidden = cameraPicker.hidden = true;
  btn('stop').hidden = true;
  btn('finish').hidden = false;
  el('hintLabel').textContent = t(
    '可补存最后一帧，导出后点「下课清除」。',
    'Save the last frame if needed. Export before ending the lesson.',
  );
  el('liveRow').querySelector('.dot')!.setAttribute('hidden', '');
  btn('camera').disabled = false;
  refreshView();
}
function collect(now: number) {
  if (!running()) return;
  anim = requestAnimationFrame(collect);
  if (held || video.readyState < 2 || now - lastDraw < 49) return;
  if (source === 'file' && video.paused && lastStill !== -Infinity) return;
  lastDraw = now;
  const at = source === 'file' ? Math.round(video.currentTime * 1000) : Math.round(now - epoch);
  const sampleDue = at - lastStill >= 255 && !samplePending;
  if (browsing && !comparing && !sampleDue) return;
  if (!drawCamera(surface, video, rotation)) return;
  if (!browsing) el('stage').classList.toggle('portrait', surface.width < surface.height);
  if (!sampleDue) return;
  lastStill = at;
  samplePending = true;
  el('clock').textContent = fmt(at);
  const current = session;
  const generation = captureGeneration;
  const sample = readSample(surface, current.small, at);
  still(surface, at)
    .then((frame) => {
      if (current !== session || !running() || held || generation !== captureGeneration) return;
      const saved = current.ingest(sample, frame);
      if (phoneReady) {
        phoneReady();
        phoneReady = undefined;
      }
      if (saved && auto.checked) archive(saved, 'auto');
      if (!browsing) refreshView();
    })
    .catch(() => {
      if (current === session) {
        stop();
        toast(
          t('无法缓存画面，请先导出页面。', 'Could not buffer this image. Export the saved pages.'),
        );
      }
    })
    .finally(() => (samplePending = false));
}

async function cameraOptions() {
  try {
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
      (d) => d.kind === 'videoinput',
    );
    if (source !== 'camera') return;
    cameraPicker.replaceChildren(
      ...devices.map((d, i) => new Option(d.label || 'Camera ' + (i + 1), d.deviceId)),
    );
    cameraPicker.value =
      (video.srcObject as MediaStream)?.getVideoTracks()[0]?.getSettings().deviceId || '';
    cameraPicker.hidden = devices.length < 2;
  } catch {
    cameraPicker.hidden = true;
  }
}

function leaveExample() {
  if (source !== 'demo') return;
  demoSheets = [];
  if (!editedExample(books.demo, examplePages)) {
    books.demo.length = 0;
    return;
  }
  samplePosition = Math.max(0, selected ? books.demo.indexOf(selected) : books.demo.length - 1);
  for (const page of books.demo) page.notes.revealed.clear();
  toast(
    t(
      '示例修改仍在本标签。点放大镜，搜索「取回示例页」。',
      'Your edits are still in this tab. Find “Recover sample pages” in Tools.',
    ),
  );
}

async function begin(
  kind: 'phone' | 'file' | 'camera',
  media: MediaStream | File,
  disconnect?: () => void,
) {
  cancelImport();
  paperRequest++;
  screen.blank();
  const serial = ++requestSerial;
  detach();
  el('latestCaption').textContent = t('当前画面', 'Current view');
  if (source === 'demo') forgetDeleted();
  leaveExample();
  source = kind;
  surface.setAttribute('aria-label', t('实时画面', 'Live view'));
  rotation = 0;
  session = new Session();
  connectionEnd = disconnect;
  pinned = [];
  selected = browsing = undefined;
  el('stage').classList.remove('portrait');
  surface.width = 1440;
  surface.height = 900;
  el('clock').textContent = '00:00';
  el('liveName').textContent =
    kind === 'camera'
      ? t('本机摄像头', 'Camera')
      : kind === 'phone'
        ? t('手机画面', 'Phone')
        : t('本地视频', 'Local video');
  el('liveRow').querySelector('.dot')!.removeAttribute('hidden');
  cameraPicker.hidden = btn('finish').hidden = true;
  btn('play').hidden = kind !== 'file';
  btn('stop').hidden = false;
  btn('camera').disabled = kind === 'camera';
  label('play', 'pause', t('暂停', 'Pause'), true);
  renderList();
  resume();
  if (media instanceof File) {
    localURL = URL.createObjectURL(media);
    video.src = localURL;
  } else {
    video.srcObject = media;
    media.getVideoTracks()[0]?.addEventListener(
      'ended',
      () => {
        if (serial === requestSerial) stop();
      },
      { once: true },
    );
  }
  video.onended = stop;
  video.onerror = () => {
    if (serial === requestSerial) {
      stop();
      toast(mediaError(null));
    }
  };
  try {
    await video.play();
    if (serial !== requestSerial) return;
    if (kind === 'camera') void cameraOptions();
    epoch = performance.now();
    lastStill = -Infinity;
    lastDraw = 0;
    anim = requestAnimationFrame(collect);
    void keepScreenOn();
  } catch (e) {
    if (serial === requestSerial) {
      stop();
      toast(mediaError(e));
    }
  }
}
let cameraRequest: number | undefined;
const cameraPending = () => cameraRequest === requestSerial;
async function startCamera(id?: string) {
  if (cameraRequest !== undefined) return;
  const serial = (cameraRequest = requestSerial);
  btn('camera').disabled = true;
  btn('camera').setAttribute('aria-busy', 'true');
  // A permission prompt can cover the desk for seconds. Never let a
  // quick "save" or annotation pin the stale frame from the last source.
  refreshView();
  try {
    const stream = await camera(id);
    if (serial !== requestSerial) {
      closeTracks(stream);
      return;
    }
    await begin('camera', stream);
  } catch (e) {
    toast(mediaError(e));
  } finally {
    cameraRequest = undefined;
    btn('camera').removeAttribute('aria-busy');
    btn('camera').disabled = source === 'camera';
    if (serial === requestSerial) refreshView();
  }
}

btn('camera').onclick = () => void startCamera();
cameraPicker.onchange = () => {
  const id = cameraPicker.value;
  stop();
  void startCamera(id);
};
btn('stop').onclick = btn('stopReview').onclick = stop;
btn('finish').onclick = () =>
  confirmAction(
    t('结束这堂课？', 'End this lesson?'),
    books.demo.length
      ? t(
          '本课页面、改过的示例页和回看缓存都会移除。请先保存需要的课件。',
          'This clears the lesson, edited sample pages and rewind frames. Save anything you need first.',
        )
      : t(
          '已存页面和回看缓存都会从本次会话中移除。请确保先导出需要的内容。',
          'Remove this lesson’s pages and rewind frames from the session. Export anything you need first.',
        ),
    t('清除并返回示例', 'Clear and return to demo'),
    () => {
      forgetDeleted();
      screen.close();
      paperRequest++;
      books.demo.length = books.lesson.length = 0;
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      // Keep a direct quiz link useful for the next class. Skip modes
      // that would reopen a modal on a shared machine.
      if (['#cards', '#drill'].includes(location.hash)) {
        try {
          history.replaceState(null, '', '#demo');
        } catch {
          location.replace('#demo');
        }
      }
      location.reload();
    },
  );
function prepareBook() {
  paperRequest++;
  if (source !== 'demo' && (source !== 'stopped' || session.reel.frames.length)) return;
  requestSerial++;
  leaveExample();
  forgetDeleted();
  comparing = false;
  fixed = undefined;
  session = new Session();
  pinned = [];
  source = 'photos';
  busy = false;
  el('liveName').textContent = t('本地讲义', 'Local pages');
  btn('stop').hidden = btn('play').hidden = cameraPicker.hidden = true;
  btn('finish').hidden = false;
  el('liveRow').querySelector('.dot')!.setAttribute('hidden', '');
  el('clock').textContent = '';
  surface.width = surface.height = 1;
  selected = browsing = undefined;
}
function receive(incoming: Page[], current: number, title?: string) {
  // Read and validate the whole document before touching the desk. Live
  // captures may have occupied some of the space during rendering.
  const book = books.lesson;
  if (
    !incoming[current] ||
    book.length + incoming.length > pageLimit ||
    bytes(book) + bytes(incoming) > byteLimit
  )
    return false;
  screen.blank();
  prepareBook();
  if (!book.length) lessonName = title || '';
  book.push(...incoming);
  if (incoming === books.demo) books.demo = [];
  if (lens.active()) zoom(false);
  tools.stop();
  fixed = undefined;
  comparing = false;
  renderList();
  choose(incoming[current]);
  return true;
}
const cancelImport = importMedia({
  cards: makeCards,
  lesson: () => books.lesson,
  receive,
  video: (file) => void begin('file', file),
  timestamp: () => session.reel.frames.at(-1)?.at || 0,
  space: () => pageLimit - books.lesson.length,
  add: (frame) => {
    if (frame.bytes + bytes(books.lesson) > byteLimit) {
      toast(
        t(
          '本课空间不足，请减少图片数量。',
          'Not enough space in this lesson. Choose fewer images.',
        ),
      );
      return false;
    }
    screen.blank();
    prepareBook();
    const page = archive(frame, 'import');
    if (!page) return false;
    if (lens.active()) zoom(false);
    tools.stop();
    choose(page);
    return true;
  },
});
btn('recoverDemo').onclick = () => {
  if (source === 'demo' || !books.demo.length) return;
  const sample = books.demo;
  recoverSample(
    sample,
    () =>
      saveClass(sample, samplePosition, exampleName || t('示例讲义', 'Sample lesson'), (name) => {
        exampleName = name;
      }),
    () => {
      // receive checks capacity again in case a live page arrived during the preview.
      return sample === books.demo && receive(sample, samplePosition, exampleName);
    },
  );
};
btn('saveLesson').onclick = () => {
  const book = pages();
  saveClass(
    book,
    selected ? book.indexOf(selected) : book.length - 1,
    book === books.demo ? exampleName : lessonName,
    (name) => {
      if (book === books.demo) exampleName = name;
      else lessonName = name;
      renderList();
    },
  );
};
btn('arrange').setAttribute('aria-keyshortcuts', 'O');
btn('arrange').title = t(
  '整理页面、插入演算纸或固定对照页 (O)',
  'Organize pages, add paper or pin a reference (O)',
);
btn('arrange').onclick = () => {
  const book = pages();
  const original = new Set(book);
  arrangePages(book, selected, (result) => {
    if (book !== pages()) return;
    const arrivals = book.filter((p) => !original.has(p));
    const ordered = [...result.pages, ...arrivals];
    if (ordered.length > pageLimit || bytes(ordered) > byteLimit) {
      toast(t('课堂已满，请先整理页面。', 'Lesson full. Free some space first.'));
      return;
    }
    if (lens.active()) zoom(false);
    tools.stop();
    masking(false);
    book.splice(0, book.length, ...ordered);
    fixed = result.reference;
    comparing = !!fixed;
    renderList();
    choose(result.current);
    if (result.draw) {
      btn('draw').click();
      btn('pen').click();
    }
    if (comparing && !presenting) present();
    else refreshView();
  });
};
btn('blankStart').onclick = async () => {
  if (source !== 'demo' || busy || el('firstSheet').hidden) return;
  const request = ++paperRequest;
  btn('blankStart').disabled = true;
  try {
    const blank = await paper('blank');
    if (request === paperRequest && source === 'demo' && receive([blank], 0)) {
      btn('draw').click();
      btn('pen').click();
    }
  } catch {
    toast(t('无法创建白纸，请重试。', 'Could not open a blank page. Try again.'));
  } finally {
    btn('blankStart').disabled = false;
  }
};
function makeCards(source?: 'example' | CardSource) {
  if (document.querySelector('dialog[open]')) return;
  if (btn('makeCards').disabled)
    return toast(
      t('请先等页面载入或为本课腾出空间。', 'Wait for the desk or free up some pages first.'),
    );
  cardMaker(
    {
      book: () => books.lesson,
      add: (items, title) => {
        if (!receive(items, 0, title)) return false;
        btn('question').click();
        return true;
      },
    },
    source,
  );
}
btn('cardShortcut').onclick = btn('makeCards').onclick = () => makeCards();
btn('addSheet').title = t('选择纸张或粘贴制卡 (N)', 'Choose paper or make cards (N)');
btn('addSheet').onclick = () => {
  const book = pages(),
    start = source === 'demo' && !el('firstSheet').hidden;
  const anchor = selected || book.at(-1);
  choosePaper(
    start || !book.length
      ? t('选一张纸开始新课堂。', 'Start a new lesson with one sheet.')
      : t('在选中页后插入。', 'Insert after the selected page.'),
    async ({ pattern, portrait }) => {
      const request = ++paperRequest;
      btn('addSheet').disabled = true;
      try {
        const sheet = await paper(pattern, portrait);
        if (request !== paperRequest || book !== pages()) return;
        if (start) {
          if (!receive([sheet], 0)) return;
        } else {
          if (book.length >= pageLimit || bytes(book) + sheet.bytes > byteLimit) {
            toast(t('课堂已满，请先整理页面。', 'Lesson full. Free some space first.'));
            return;
          }
          const index = anchor ? book.indexOf(anchor) : -1;
          book.splice(index < 0 ? book.length : index + 1, 0, sheet);
          fixed = undefined;
          comparing = false;
          tools.stop();
          renderList();
          choose(sheet);
        }
        btn('draw').click();
        btn('pen').click();
      } catch {
        toast(t('纸张创建失败，请重试。', 'Could not create the sheet. Try again.'));
      } finally {
        btn('addSheet').disabled = pages().length >= pageLimit || (source === 'demo' && busy);
      }
    },
    () => makeCards(),
  );
};
btn('chooseFile').onclick = () => btn('file').click();
let adjacent: Page | undefined;
// Imported sheets and annotated demo pages must not be copied onto the raw
// capture surface. A separate, closed preview avoids giving the answer away.
function referencePage() {
  if (!comparing || !selected) return;
  if (fixed && fixed !== selected && pages().includes(fixed)) return fixed;
  const book = pages(),
    i = book.indexOf(selected);
  if (source === 'photos') return book[i + 1] || book[i - 1];
  if (source !== 'demo') return;
  const same = (page: Page) => examplePages.get(page.image) === demoIndex;
  const marked = book.find((p) => same(p) && (p.masks.length || p.notes.marks.length));
  if (!marked) return;
  return same(selected) ? book.find((p) => !same(p)) || marked : marked;
}
async function compareImages(page: Page | undefined) {
  const book = pages(),
    reference = el<HTMLCanvasElement>('reference');
  if (
    page === adjacent &&
    (!page || el('latestCaption').dataset.slot === String(book.indexOf(page)))
  )
    return;
  adjacent = page;
  reference.hidden = !page;
  reference.width = reference.height = 1;
  if (!page) {
    el('latestCaption').textContent = t('当前画面', 'Current view');
    return;
  }
  const title = t('第 ' + (book.indexOf(page) + 1) + ' 页', 'Page ' + (book.indexOf(page) + 1));
  el('latestCaption').dataset.slot = String(book.indexOf(page));
  el('latestCaption').textContent = title;
  reference.setAttribute('aria-label', title);
  try {
    const image = await createImageBitmap(page.image);
    if (page === adjacent) {
      reference.width = image.width;
      reference.height = image.height;
      const ctx = reference.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      layers(ctx, page.notes.marks, page.masks, 'screen');
    }
    image.close();
  } catch {
    toast(t('图片读取失败', 'Could not open image'));
  }
}
btn('play').onclick = async () => {
  if (video.paused) await video.play();
  else video.pause();
  label(
    'play',
    video.paused ? 'play' : 'pause',
    video.paused ? t('继续播放', 'Play') : t('暂停', 'Pause'),
    true,
  );
};
btn('rotate').onclick = () => {
  rotation = (rotation + 90) % 360;
  session = new Session();
  lastStill = -Infinity;
  refreshView();
  strip.draw(true);
};
window.addEventListener('pagehide', () => {
  if (running()) stop();
});
window.addEventListener('beforeunload', (e) => {
  if (books.lesson.length || editedExample(books.demo, examplePages)) {
    e.preventDefault();
    e.returnValue = true;
  }
});
let stroke: { start: Point; pointer: number; page: Page } | undefined;
const cover = document.createElement('div');
cover.className = 'cover';
cover.hidden = true;
el('stage').append(cover);
function masking(on: boolean) {
  stroke = undefined;
  cover.hidden = true;
  review.classList.toggle('masking', on);
  btn('redact').setAttribute('aria-pressed', String(on));
  if (on) screen.masking(selected);
  else screen.sync();
  if (on) {
    tools.stop();
    zoom(false);
  }
  if (on)
    toast(
      t(
        '在画面上拖出矩形，导出时会抹掉里面的像素。',
        'Drag a rectangle to cover text and faces in exports.',
      ),
    );
}
btn('trim').setAttribute('aria-keyshortcuts', 'C');
btn('trim').onclick = () => {
  const page = selected,
    book = pages();
  if (!page || presenting) return;
  masking(false);
  tools.stop();
  zoom(false);
  void editFrame(page, (replacement) => {
    const index = book.indexOf(page);
    if (book !== pages() || index < 0 || bytes(book) - page.bytes + replacement.bytes > byteLimit)
      return false;
    book[index] = replacement;
    keepUndo(page, book, index, replacement);
    renderList();
    choose(replacement);
    return true;
  });
};
btn('redact').onclick = () => masking(!review.classList.contains('masking'));
btn('export').onclick = () => exportPages(pages(), selected ? pages().indexOf(selected) : -1);
btn('single').onclick = () => {
  if (selected) void downloadPage(selected, pages().indexOf(selected) + 1);
};
btn('unmask').onclick = () => {
  if (selected && tools.ready()) {
    screen.masking(selected);
    selected.masks.pop();
    tools.updateThumb();
  }
};
function maskPoint(e: PointerEvent, clamp = false) {
  if (!selected) return;
  return fitPoint(
    review.getBoundingClientRect(),
    selected.width,
    selected.height,
    e.clientX,
    e.clientY,
    clamp,
  );
}
review.addEventListener('pointerdown', (e) => {
  if (
    !review.classList.contains('masking') ||
    !selected ||
    !tools.ready() ||
    !e.isPrimary ||
    e.button !== 0
  )
    return;
  const start = maskPoint(e);
  if (!start) return;
  review.setPointerCapture(e.pointerId);
  stroke = { start, pointer: e.pointerId, page: selected };
});
review.addEventListener('pointermove', (e) => {
  if (stroke?.pointer !== e.pointerId || !selected) return;
  const end = maskPoint(e, true);
  if (!end) return;
  const r = stage.getBoundingClientRect(),
    c = review.getBoundingClientRect();
  const scale = Math.min(c.width / selected.width, c.height / selected.height);
  const b = rectangle(stroke.start, end);
  Object.assign(cover.style, {
    left: c.left - r.left + c.width / 2 + (b.x - selected.width / 2) * scale + 'px',
    top: c.top - r.top + c.height / 2 + (b.y - selected.height / 2) * scale + 'px',
    width: b.w * scale + 'px',
    height: b.h * scale + 'px',
  });
  cover.hidden = false;
});
for (const event of ['pointercancel', 'lostpointercapture'] as const)
  review.addEventListener(event, (e) => {
    if (stroke?.pointer !== e.pointerId) return;
    stroke = undefined;
    cover.hidden = true;
  });
review.addEventListener('pointerup', (e) => {
  if (stroke?.pointer !== e.pointerId || !selected || selected !== stroke.page) return;
  const start = stroke.start,
    end = maskPoint(e, true);
  stroke = undefined;
  cover.hidden = true;
  if (!end) return;
  const b = rectangle(start, end);
  if (b.w < 2 || b.h < 2) return;
  selected.masks.push(b);
  tools.updateThumb();
});
btn('pair').onclick = async () => {
  if (location.protocol === 'file:') {
    modal(
      t('手机配对需要在线版', 'Pairing uses the web edition'),
      `<p>${t('单文件版不连接配对服务。可以使用本机摄像头或本地视频。手机配对请用电脑打开在线版。', 'This portable file supports local cameras and videos. To pair a phone, open the web app on the receiving computer.')}</p><p><a href="https://a842869143-source.github.io/inkrewind/" target="_blank" rel="noreferrer">InkRewind ↗</a></p>`,
    );
    return;
  }
  const { receiver } = await import('./phone.ts');
  receiver({
    onVideo: (stream, end, ready) => {
      void begin('phone', stream, end);
      phoneReady = ready;
    },
    onStop: () => {
      if (source === 'phone') stop();
    },
    onShutter: () => {
      const latest = session.reel.frames.at(-1);
      if (source === 'phone' && latest && !held) archive(latest, 'manual');
    },
  });
};
btn('invite').onclick = async () => {
  (await import('./links.ts')).shareTool(
    source === 'demo' && !!selected && answers(selected.notes.marks).length > 0,
  );
};
const workspace = el('workspace');
const stage = el('stage');
let presenting = false;
function curtainMessage() {
  return source === 'camera' || source === 'phone'
    ? t(
        '摄像头仍连接。遮屏期间不采集新画面。',
        'Camera connected. No new frames are saved while hidden.',
      )
    : t(
        '计时结束后仍保持遮屏，按 H 或点下方按钮恢复。',
        'The screen stays hidden when time is up. Press H or use the button to return.',
      );
}
curtain(() => {
  held = true;
  captureGeneration++;
  const playing = source === 'file' && !video.paused;
  if (playing) video.pause();
  return {
    note: curtainMessage(),
    resume: () => {
      held = false;
      if (playing && source === 'file')
        void video.play().catch(() => label('play', 'play', t('继续播放', 'Play'), true));
    },
  };
}, screen.curtain);
const tools = teaching({
  painted: screen.painted,
  page: () => selected,
  frame: () => browsing,
  canPin: () =>
    !cameraPending() &&
    (!!browsing || ((source !== 'demo' || !busy) && !!session.reel.frames.length)),
  sample: (page) => examplePages.get(page.image),
  pin: () => {
    if (selected) return selected;
    const f = browsing || session.reel.frames.at(-1);
    if (!f) return;
    const find = () => pages().find((p) => p.image === f.image);
    const page = find() || archive(f, browsing ? 'rewind' : 'manual');
    if (page) choose(page);
    return page || undefined;
  },
  prepare: () => {
    if (lens.active()) zoom(false);
    masking(false);
  },
  change: () => {
    if (!selected) return;
    if (deleted?.replacement === selected) forgetDeleted();
    if (source === 'demo' && !btn('tryQuiz').hidden) renderList();
    else exerciseActions(false);
    const image = el('saved').querySelectorAll('img')[pages().indexOf(selected)];
    if (image) image.src = selected.thumb;
    refreshView();
  },
});
function setPresentation(on: boolean) {
  presenting = on;
  btn('returnLive').hidden = source === 'photos' && on;
  btn('exitProject').hidden = btn('compare').hidden = !on;
  if (!on && comparing) {
    fixed = undefined;
    comparing = false;
    refreshView();
  }
  btn('projectPrev').hidden = !on;
  workspace.classList.toggle('present', on);
  document.body.classList.toggle('projecting', on);
}
function present() {
  if (presenting) {
    setPresentation(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  } else {
    masking(false);
    setPresentation(true);
    if (workspace.requestFullscreen) void workspace.requestFullscreen().catch(() => {});
  }
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) setPresentation(false);
});
btn('project').onclick = btn('exitProject').onclick = present;
function previousPage() {
  navigate(-1);
}
btn('projectPrev').onclick = previousPage;
btn('sideBySide').onclick = () => {
  if (presenting || !pages().length || btn('sideBySide').disabled) return;
  present();
  btn('compare').click();
};
btn('compare').onclick = () => {
  if (!presenting || !pages().length) return;
  zoom(false);
  comparing = !comparing;
  if (!comparing) fixed = undefined;
  if (comparing && !selected) choose(pages().at(-1)!);
  else refreshView();
};
const lens = magnifier(
  () => !comparing && !btn('zoom').disabled,
  () => {
    tools.stop();
    masking(false);
  },
  () => tools.active() || review.classList.contains('masking'),
);
const zoom = lens.toggle;
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.altKey || e.isComposing) return;
  const target = e.target;
  const hide = !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'h';
  if (
    target instanceof HTMLElement &&
    target.matches('select,input,textarea') &&
    e.key !== 'Escape' &&
    !(hide && target.matches('input[type="range"], input[type="checkbox"], input[type="radio"]'))
  )
    return;
  if (document.querySelector('dialog[open]')) {
    // The teacher may be in an export dialog. H is still an emergency
    // blank for the projector, but never intercept text being typed.
    if (hide) screen.blank();
    return;
  }
  if (!presenting && !e.isComposing) {
    const key = e.key.toLowerCase();
    const command = (e.ctrlKey || e.metaKey) && !e.shiftKey;
    const id =
      command && key === 's'
        ? 'saveLesson'
        : command && key === 'o'
          ? 'file'
          : (command && key === 'k') || (!command && (key === '/' || key === '?'))
            ? 'help'
            : '';
    if (id) {
      e.preventDefault();
      if (!e.repeat) btn(id).click();
      return;
    }
  }
  if (tools.shortcut(e)) {
    e.preventDefault();
    return;
  }
  if (e.ctrlKey || e.metaKey) return;
  switch (e.key.toLowerCase()) {
    case '+':
    case '=':
      lens.adjust(0.5);
      break;
    case '-':
      if (!lens.active()) return;
      lens.adjust(-0.5);
      break;
    case '0':
      if (!lens.active()) return;
      zoom(false);
      break;
    case 'v':
      if (!e.repeat && !(source === 'demo' && busy)) screen.shortcut();
      break;
    case 'n':
      if (!e.repeat) btn('addSheet').click();
      break;
    case 't':
      if (!e.repeat) makeCards();
      break;
    case 'd':
      if (btn('startRecall').hidden) return;
      if (!e.repeat) btn('startRecall').click();
      break;
    case 'f':
      present();
      break;
    case 'b':
      if (presenting) btn('compare').click();
      break;
    case 'c':
      if (!selected || presenting) return;
      if (!e.repeat) btn('trim').click();
      break;
    case 'o':
      if (!e.repeat) btn('arrange').click();
      break;
    case 'h':
      if (!e.repeat) btn('curtain').click();
      break;
    case 'pageup':
    case 'pagedown': {
      if (!presenting && !selected) return;
      const reverse = e.key.toLowerCase() === 'pageup';
      if (!e.repeat && !tools.step(reverse)) navigate(reverse ? -1 : 1);
      break;
    }
    case 'arrowleft':
      previousPage();
      break;
    case 'arrowright':
      if (selected && !btn('next').disabled) btn('next').click();
      else if (browsing && !presenting) resume();
      break;
    case 'r':
      if (!selected) btn('rewind').click();
      break;
    case 's':
      if (!selected) btn('capture').click();
      break;
    case 'escape':
      if (review.classList.contains('masking')) masking(false);
      else if (presenting) present();
      else if (lens.active()) zoom(false);
      else if (browsing) resume();
      else return;
      break;
    default:
      return;
  }
  e.preventDefault();
});
for (const [name, key] of [
  ['addSheet', 'N'],
  ['startRecall', 'D'],
  ['makeCards', 'T'],
])
  btn(name).setAttribute('aria-keyshortcuts', key);
classroomTools(tools.geometry);
if (quiz) el('app').classList.add('making-quiz');
void startExample()
  .catch(() => {
    toast(
      t(
        '示例加载失败。仍可导入本地讲义。',
        'The example failed to load. You can still open a local sheet.',
      ),
    );
  })
  .finally(() => el('app').classList.remove('making-quiz'));

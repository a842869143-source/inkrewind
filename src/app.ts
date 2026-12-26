import { downloadPage, exportPages, flattened } from './output.ts';
import { thumb, drawCamera, Session, readSample, still, type Frame, type Page } from './capture.ts';
import { worksheet, turn } from './demo.ts';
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
  repo,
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
let source: 'demo' | 'camera' | 'phone' | 'file' | 'stopped' = 'demo';
let session = new Session();
let browsing: Frame | undefined;
let selected: Page | undefined;
let pinned: Frame[] = [];
let pageDraw = 0;
let demoIndex = 1;
let demoTime = 0;
let busy = false,
  comparing = false;
let demoSheets: HTMLCanvasElement[] = [];
const pages = () => (source === 'demo' ? books.demo : books.lesson);
const frames = () => (pinned.length ? pinned : session.reel.frames);
const strip = filmstrip(frames);
const kindText = (kind: Page['kind']) =>
  kind === 'auto'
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
  el('pagesTitle').textContent = demo ? t('页面', 'Pages') : t('已存页面', 'Saved pages');
  el('count').textContent = demo
    ? t('已存 ' + book.length, book.length + ' saved')
    : String(book.length);
  for (const id of ['compare', 'projectPrev', 'sideBySide']) btn(id).disabled = !book.length;
  btn('clear').disabled = !book.length;
  btn('export').disabled = !book.length || (source === 'demo' && busy);
  list.hidden = !book.length;
  el('empty').hidden = !!book.length;
  el('hint').textContent =
    source === 'demo'
      ? t('示例与课堂页面分开保存。', 'Demo pages stay separate.')
      : t('仅本次会话有效，关闭前请导出。', 'Export before closing this tab.');
  const offset = [list.scrollLeft, list.scrollTop];
  saved.replaceChildren();
  book.forEach((page, index) => {
    const li = document.createElement('li'),
      b = document.createElement('button');
    b.className = 'page';
    b.innerHTML =
      '<img alt=""><span class="page-caption"><strong></strong><small></small><time></time></span>';
    b.querySelector('img')!.src = page.thumb;
    b.querySelector('strong')!.textContent = t('第 ' + (index + 1) + ' 页', 'Page ' + (index + 1));
    b.querySelector('small')!.textContent = kindText(page.kind);
    b.querySelector('time')!.textContent = fmt(page.at);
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
  if (book.length >= 80 || book.reduce((n, p) => n + p.bytes, frame.bytes) > 48 * 1024 ** 2) {
    auto.checked = false;
    toast(t('已到保存上限，请先导出并清空。', 'Page limit reached. Export and clear to continue.'));
    return;
  }
  const p: Page = { ...frame, kind, masks: [] };
  book.push(p);
  renderList();
  const list = el('pages');
  if (!selected) {
    list.scrollTop = list.scrollHeight;
    list.scrollLeft = list.scrollWidth;
  }
  if (source === 'demo' && busy) return;
  el('saved').lastElementChild?.classList.add('added');
  announceSave(kind);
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
  surface.hidden = frozen && !comparing;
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
  el('timeControls').hidden = !!selected;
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
  if (comparing) el('tag').textContent = t('已存页 + 当前画面', 'Saved + current');
  else if (frozen && running()) el('tag').textContent += t(' · 仍在采集', ' · Still capturing');
  el('tag').dataset.live = String(!frozen && source !== 'stopped' && source !== 'demo');
  btn('rotate').hidden = source === 'demo' || source === 'stopped' || frozen;
  btn('prev').hidden = btn('next').hidden = !selected;
  btn('capture').disabled =
    !browsing && (!session.reel.frames.length || (source === 'demo' && busy));
  const saveLabel = browsing ? t('补存这一帧', 'Save this frame') : t('存下此页', 'Save page');
  const backLabel =
    source === 'demo'
      ? t('返回示例', 'Back to demo')
      : source === 'stopped'
        ? t('返回', 'Back')
        : t('回到实时', 'Back to live');
  if (btn('capture').title !== saveLabel) label('capture', 'save', saveLabel);
  if (btn('returnLive').title !== backLabel) label('returnLive', 'back', backLabel);
  if (selected) {
    const i = pages().indexOf(selected);
    btn('prev').disabled = i <= 0;
    btn('next').disabled = i === pages().length - 1;
    btn('unmask').disabled = !selected.masks.length;
    el('savedCaption').textContent = t('已存第 ' + (i + 1) + ' 页', 'Saved page ' + (i + 1));
    el('reviewTitle').textContent = i + 1 + ' / ' + pages().length + '  ·  ' + fmt(selected.at);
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
  btn('current').disabled = !frozen;
  btn('current').setAttribute('aria-current', String(!frozen));
  el('saved')
    .querySelectorAll('button')
    .forEach((n, i) => n.setAttribute('aria-current', String(pages()[i] === selected)));
}

async function paintReview() {
  if (!browsing) return;
  const current = ++pageDraw;
  const bitmap = await createImageBitmap(browsing.image);
  if (current !== pageDraw || !browsing) {
    bitmap.close();
    return;
  }
  review.width = bitmap.width;
  review.height = bitmap.height;
  const ctx = review.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  ctx.fillStyle = '#131923';
  for (const b of selected?.masks || []) ctx.fillRect(b.x, b.y, b.w, b.h);
}
function choose(page: Page) {
  masking(false);
  selected = page;
  browsing = page;
  pinned = [];
  refreshView();
  void paintReview();
}
function scrub(at: number) {
  if (!pinned.length) pinned = session.reel.frames.slice();
  if (!pinned.length) return;
  selected = undefined;
  seek.value = String(Math.min(at, pinned.length - 1));
  browsing = pinned[Number(seek.value)];
  refreshView();
  void paintReview();
}
function resume() {
  comparing = false;
  masking(false);
  pageDraw++;
  selected = browsing = undefined;
  pinned = [];
  refreshView();
  strip.draw(true);
}
btn('prev').onclick = () => choose(pages()[pages().indexOf(selected!) - 1]);
btn('next').onclick = () => choose(pages()[pages().indexOf(selected!) + 1]);
btn('returnLive').onclick = btn('current').onclick = resume;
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
    t(
      '只清空当前列表。最近画面仍可在时间条中回看。',
      'This clears the page list. Recent frames remain in the rewind strip.',
    ),
    t('清空', 'Clear'),
    () => {
      pages().length = 0;
      renderList();
      resume();
    },
  );
btn('remove').onclick = () => {
  const book = pages(),
    i = book.indexOf(selected!);
  if (i < 0) return;
  book.splice(i, 1);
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
  const sample = readSample(c, session.small, demoTime);
  for (let i = 0; i < count; i++) {
    const at = demoTime;
    const saved = local.ingest({ ...sample, at }, { ...frame, at });
    if (saved && auto.checked) archive(saved, 'auto');
    demoTime += 320;
  }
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
  el('toast').hidden = true;
  busy = btn('flip').disabled = false;
  renderList();
  refreshView();
}
btn('flip').onclick = async () => {
  if (busy || source !== 'demo') return;
  busy = btn('flip').disabled = true;
  btn('export').disabled = btn('capture').disabled = true;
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
  el('hint').textContent = t(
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
  if (video.readyState < 2 || now - lastDraw < 49) return;
  if (source === 'file' && video.paused && lastStill !== -Infinity) return;
  lastDraw = now;
  const at = source === 'file' ? Math.round(video.currentTime * 1000) : Math.round(now - epoch);
  const sampleDue = at - lastStill >= 255 && !samplePending;
  if (browsing && !comparing && !sampleDue) return;
  if (!drawCamera(surface, video, rotation)) return;
  el('stage').classList.toggle('portrait', surface.width < surface.height);
  if (!sampleDue) return;
  lastStill = at;
  samplePending = true;
  el('clock').textContent = fmt(at);
  const current = session;
  const sample = readSample(surface, current.small, at);
  still(surface, at)
    .then((frame) => {
      if (current !== session || !running()) return;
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

async function begin(
  kind: 'phone' | 'file' | 'camera',
  media: MediaStream | File,
  disconnect?: () => void,
) {
  const serial = ++requestSerial;
  detach();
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
let asking = false;
async function startCamera(id?: string) {
  if (asking) return;
  asking = true;
  const serial = requestSerial;
  btn('camera').disabled = true;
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
    asking = false;
    btn('camera').disabled = source === 'camera';
  }
}

btn('camera').onclick = () => void startCamera();
cameraPicker.onchange = () => {
  const id = cameraPicker.value;
  stop();
  void startCamera(id);
};
btn('stop').onclick = stop;
btn('finish').onclick = () =>
  confirmAction(
    t('结束这堂课？', 'End this lesson?'),
    t(
      '已存页面和回看缓存都会从本次会话中移除。请确保先导出需要的内容。',
      'Remove this lesson’s pages and rewind frames from the session. Export anything you need first.',
    ),
    t('清除并返回示例', 'Clear and return to demo'),
    () => {
      books.lesson.length = 0;
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      location.reload();
    },
  );
btn('file').onclick = () => input('videoFile').click();
input('videoFile').onchange = () => {
  const picker = input('videoFile'),
    file = picker.files?.[0];
  picker.value = '';
  if (file) void begin('file', file);
};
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
  if (books.lesson.length) {
    e.preventDefault();
    e.returnValue = true;
  }
});
let stroke: { x: number; y: number; pointer: number; page: Page } | undefined;
const cover = document.createElement('div');
cover.className = 'cover';
cover.hidden = true;
el('stage').append(cover);
function masking(on: boolean) {
  stroke = undefined;
  cover.hidden = true;
  review.classList.toggle('masking', on);
  btn('redact').setAttribute('aria-pressed', String(on));
  if (on) zoom(false);
  if (on)
    toast(
      t(
        '在画面上拖出矩形，导出时会抹掉里面的像素。',
        'Drag a rectangle to cover text and faces in exports.',
      ),
    );
}
btn('redact').onclick = () => masking(!review.classList.contains('masking'));
btn('export').onclick = () => exportPages(pages());
btn('single').onclick = () => {
  if (selected) void downloadPage(selected, pages().indexOf(selected) + 1);
};
async function updateMask(p: Page) {
  if (selected === p) {
    refreshView();
    void paintReview();
  }
  const next = await flattened(p);
  if (pages().includes(p)) {
    p.thumb = thumb(next, source === 'demo' ? 500 : 248);
    renderList();
  }
}
btn('unmask').onclick = () => {
  if (selected) {
    selected.masks.pop();
    void updateMask(selected);
  }
};
function boxAt(event: PointerEvent) {
  const r = review.getBoundingClientRect(),
    s = stroke!;
  const x = Math.min(r.right, Math.max(r.left, event.clientX));
  const y = Math.min(r.bottom, Math.max(r.top, event.clientY));
  return { x: Math.min(x, s.x), y: Math.min(y, s.y), w: Math.abs(x - s.x), h: Math.abs(y - s.y) };
}
review.addEventListener('pointerdown', (e) => {
  if (!review.classList.contains('masking') || !selected || !e.isPrimary) return;
  review.setPointerCapture(e.pointerId);
  stroke = { x: e.clientX, y: e.clientY, pointer: e.pointerId, page: selected };
});
review.addEventListener('pointermove', (e) => {
  if (stroke?.pointer !== e.pointerId) return;
  const r = el('stage').getBoundingClientRect(),
    b = boxAt(e);
  Object.assign(cover.style, {
    left: b.x - r.left + 'px',
    top: b.y - r.top + 'px',
    width: b.w + 'px',
    height: b.h + 'px',
  });
  cover.hidden = false;
});
review.addEventListener('pointercancel', () => {
  stroke = undefined;
  cover.hidden = true;
});
review.addEventListener('pointerup', (e) => {
  if (stroke?.pointer !== e.pointerId || !selected || selected !== stroke.page) return;
  const b = boxAt(e),
    r = review.getBoundingClientRect();
  stroke = undefined;
  cover.hidden = true;
  if (b.w < 4 || b.h < 4) return;
  selected.masks.push({
    x: Math.floor(((b.x - r.left) * selected.width) / r.width),
    y: Math.floor(((b.y - r.top) * selected.height) / r.height),
    w: Math.ceil((b.w * selected.width) / r.width) + 1,
    h: Math.ceil((b.h * selected.height) / r.height) + 1,
  });
  void updateMask(selected);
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
      if (source === 'phone' && latest) archive(latest, 'manual');
    },
  });
};
btn('invite').onclick = async () => {
  (await import('./links.ts')).shareTool();
};
const workspace = el('workspace');
const stage = el('stage');
let presenting = false,
  zoomed = false;
function setPresentation(on: boolean) {
  presenting = on;
  btn('exitProject').hidden = btn('compare').hidden = !on;
  if (!on && comparing) {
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
  const i = selected ? pages().indexOf(selected) : pages().length;
  if (i > 0) choose(pages()[i - 1]);
}
btn('projectPrev').onclick = previousPage;
btn('sideBySide').onclick = () => {
  if (presenting || !pages().length) return;
  present();
  btn('compare').click();
};
btn('compare').onclick = () => {
  if (!presenting || !pages().length) return;
  zoom(false);
  comparing = !comparing;
  if (comparing && !selected) choose(pages().at(-1)!);
  else refreshView();
};
function zoom(on: boolean) {
  if (on && comparing) return;
  zoomed = on;
  if (on) masking(false);
  stage.classList.toggle('zoomed', on);
  for (const c of [surface, review]) c.style.transformOrigin = 'center';
  el('zoomHint').hidden = !on;
  el('zoomHint').textContent = t('拖动画面 · 双击还原', 'Drag to pan · Double click to reset');
  btn('zoom').setAttribute('aria-pressed', String(on));
  label(
    'zoom',
    on ? 'shrink' : 'zoom',
    on ? t('还原画面', 'Reset zoom') : t('放大画面', 'Zoom in'),
    true,
  );
}
btn('zoom').onclick = () => zoom(!zoomed);
for (const c of [surface, review]) {
  c.ondblclick = () => {
    if (!review.classList.contains('masking')) zoom(!zoomed);
  };
  let px = 0,
    py = 0,
    x = 0.5,
    y = 0.5;
  c.addEventListener('pointerdown', (e) => {
    if (!zoomed || !e.isPrimary) return;
    c.setPointerCapture(e.pointerId);
    px = e.clientX;
    py = e.clientY;
    const origin = getComputedStyle(c).transformOrigin.split(' ');
    x = parseFloat(origin[0]) / c.clientWidth;
    y = parseFloat(origin[1]) / c.clientHeight;
  });
  c.addEventListener('pointermove', (e) => {
    if (!zoomed || !c.hasPointerCapture(e.pointerId)) return;
    const pct = (a: number) => Math.min(100, Math.max(0, a * 100)) + '%';
    c.style.transformOrigin =
      pct(x + (px - e.clientX) / c.clientWidth) + ' ' + pct(y + (py - e.clientY) / c.clientHeight);
  });
}
document.addEventListener('keydown', (e) => {
  if (
    e.defaultPrevented ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    document.querySelector('dialog[open]')
  )
    return;
  const target = e.target as HTMLElement;
  if (target.matches('select,input,textarea') && e.key !== 'Escape') return;
  switch (e.key.toLowerCase()) {
    case 'f':
      present();
      break;
    case 'b':
      if (presenting) btn('compare').click();
      break;
    case 'arrowleft':
      previousPage();
      break;
    case 'arrowright':
      if (selected && !btn('next').disabled) btn('next').click();
      else if (browsing) resume();
      break;
    case 'r':
      if (!selected) btn('rewind').click();
      break;
    case 's':
      if (!selected) btn('capture').click();
      break;
    case 'escape':
      if (presenting) present();
      else if (zoomed) zoom(false);
      else if (browsing) resume();
      else return;
      break;
    default:
      return;
  }
  e.preventDefault();
});
const noticeLink =
  location.protocol === 'file:'
    ? URL.createObjectURL(
        new Blob([el('notices').textContent || ''], { type: 'text/plain;charset=utf-8' }),
      )
    : './notices.txt';
btn('help').onclick = () =>
  modal(
    t('拾页使用指南', 'Using InkRewind'),
    `
<ol>
<li>${t('手机可直接开后置摄像头。将镜头固定，画面尽量填满纸张或白板。请先确认拍摄许可。', 'Start the camera on a phone or computer. Get permission first. Keep it steady with the sheet or board filling the view.')}</li>
<li>${t('翻页或擦除前后，各停一秒左右，手移出画面。自动检测有时会漏存或多存。', 'Move hands away. Hold still for about a second before and after a turn or wipe. Auto-save can miss a page or add an extra one.')}</li>
<li>${t('点「两页同屏」对照上一页和当前画面。要对照更早的一页，先点选它。', 'Choose Side by side to compare the last page with the current view. To use an earlier page, select it first.')}</li>
<li>${t('拖动时间条回看最近约 20 秒，找到需要的画面再补存。画面越大，能回看的时间可能越短。', 'Drag the timeline to recover up to 20 seconds of recent stills. Large frames shorten this window. Save any frame you want to keep.')}</li>
<li>${t('记得手动存下最后一页。点已存页，用「遮住姓名」框选隐私区域。导出只包括勾选的页面。', 'Save the final page manually. Select a saved page, then Cover names and drag to mask sensitive areas. Export only the pages you check.')}</li>
</ol>
<div class="keys">
<span><kbd>←</kbd> <kbd>→</kbd> ${t('翻看已存页及返回实时', 'Browse pages and return to live')}</span>
<span><kbd>S</kbd> ${t('存页', 'Save page')}</span>
<span><kbd>R</kbd> ${t('回看', 'Rewind')}</span>
<span><kbd>F</kbd> ${t('全屏展示', 'Present')}</span>
<span><kbd>B</kbd> ${t('全屏时两页同屏', 'Compare in presentation')}</span>
</div>
<p>${t('页面仅存在本标签的内存里。导出后请关闭标签。离线缓存只存应用资源。手机配对需联网。', 'Pages live in this tab’s memory. Export before closing. The offline cache stores app files only. Phone pairing requires a network.')}</p>
<p><a href="${repo}" target="_blank" rel="noopener noreferrer">GitHub</a>　<a href="${noticeLink}" target="_blank" rel="noopener">${t('开源许可', 'Licenses')}</a></p>`,
  );
void startExample();

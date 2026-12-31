import { canvas, type Box, type Page } from './capture.ts';
import { answers, type Answer } from './marks.ts';
import { layers } from './paint.ts';
import { focusArea, RecallQueue } from './recall-queue.ts';
import { action, button, el, modal, t, toast } from './ui.ts';

interface Sheet {
  image: Blob;
  boxes: Answer[];
  masks: Box[];
}

function intersects(a: Box, b: Box) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// No teacher ink or desk reveal state enters this rendering. Composite off the
// visible canvas so even an interrupted render cannot flash the original.
function compose(
  paper: HTMLCanvasElement,
  image: ImageBitmap,
  { boxes, masks }: Sheet,
  active: Answer,
  shown: boolean,
) {
  paper.width = image.width;
  paper.height = image.height;
  const ctx = paper.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  layers(ctx, boxes, [], 'screen', shown ? new Set([active]) : undefined);

  // Quiet the other answers without uncovering their intersection with this one.
  if (boxes.length > 1) {
    ctx.save();
    ctx.beginPath();
    for (const b of boxes) if (b !== active) ctx.rect(b.x, b.y, b.w, b.h);
    ctx.clip();
    layers(ctx, boxes, [], 'practice');
    ctx.restore();
  }
  const unit = Math.max(1, Math.min(image.width, image.height) / 240);
  const { x, y, w, h } = active;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = unit * 2;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = '#096757';
  ctx.lineWidth = unit;
  ctx.strokeRect(x, y, w, h);
  layers(ctx, [], masks, 'clean');
}

export function openRecall(
  book: Page[],
  current: number,
  exportMissed?: (indices: number[]) => void,
): void {
  const sheets: Sheet[] = book.map(({ image, masks, notes }) => ({
    image,
    masks: masks.map((m) => ({ ...m })),
    boxes: answers(notes.marks).map((q) => ({ ...q })),
  }));
  const round = new RecallQueue(
    sheets.map((sheet) => sheet.boxes.length),
    current,
  );
  if (!round.total) {
    toast(
      t(
        '先点「遮答案」，在讲义上框出要自测的内容。',
        'Use Hide answers to cover a few answers first.',
      ),
    );
    return;
  }
  let epoch = 0;
  let cached: { blob: Blob; image: ImageBitmap } | undefined;
  let zoomed = false;
  let toExport: number[] | undefined;
  const paper = canvas(1, 1);
  const dialog = modal(
    t('自测', 'Self-test'),
    `<div id="recallTools">
      <span id="recallCounter"></span>
      <button type="button" id="recallShuffle" aria-pressed="false" title="${t('打乱未答题目', 'Shuffle unanswered questions')}" aria-label="${t('打乱未答题目', 'Shuffle unanswered questions')}">
        <svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6H5C11 6 13 18 18 18H21M18 15L21 18L18 21M3 18H5C8 18 9 15 10 14M14 9C15 7 16 6 18 6H21M18 3L21 6L18 9"/></svg>
        <span>${t('打乱', 'Shuffle')}</span>
      </button>
      ${action('recallZoom', 'zoom', t('放大本题', 'Focus on box'))}
    </div>
    <div id="recallStage">
      <canvas id="recallCanvas" role="img" width="1" height="1" hidden></canvas>
      <span id="recallLoading" role="status"></span>
    </div>
    <div id="recallFoot">
      <div id="recallPrompt" tabindex="-1" role="status" aria-atomic="true">
        <strong id="recallTarget"></strong>
        <span id="recallHint"></span>
      </div>
      <div class="recall-actions">
        ${action('recallReload', 'reset', t('重试', 'Try again'), 'border')}
        ${action('recallReveal', 'show', t('看答案', 'Reveal'), 'primary')}
        ${action('recallAgain', 'reset', t('再练', 'Again'), 'border')}
        ${action('recallGot', 'check', t('记住了', 'Got it'), 'primary')}
      </div>
    </div>
    <div id="recallSummary" hidden>
      <h3 id="recallResult" tabindex="-1"></h3>
      <p id="recallReview"></p>
      <dl id="recallList"></dl>
      <div class="recall-actions">
        ${action('recallRestart', 'reset', t('全部重来', 'Start over'))}
        ${action('recallExport', 'download', t('导出练习页', 'Export pages'), 'border')}
        ${action('recallRetry', 'play', t('只练未记住的', 'Retry missed'), 'primary')}
        ${action('recallDone', 'check', t('回到讲义', 'Back to lesson'), 'primary')}
      </div>
    </div>`,
    () => {
      epoch++;
      release();
      if (toExport) exportMissed?.(toExport);
    },
  );
  dialog.classList.add('recall-dialog');
  const tools = el('recallTools'),
    stage = el('recallStage'),
    foot = el('recallFoot'),
    counter = el('recallCounter'),
    loading = el('recallLoading'),
    preview = el<HTMLCanvasElement>('recallCanvas'),
    prompt = el('recallPrompt'),
    hint = el('recallHint'),
    target = el('recallTarget'),
    list = el('recallList'),
    summary = el('recallSummary');
  const shuffle = button('recallShuffle'),
    zoom = button('recallZoom'),
    reload = button('recallReload'),
    reveal = button('recallReveal'),
    again = button('recallAgain'),
    got = button('recallGot'),
    retry = button('recallRetry'),
    download = button('recallExport'),
    done = button('recallDone');
  dialog.querySelector('.dismiss')!.before(tools);
  zoom.setAttribute('aria-pressed', 'false');
  for (const [control, key, label] of [
    [reveal, 'Space', t('空格', 'Space')],
    [again, '1', '1'],
    [got, '2', '2'],
  ] as const) {
    control.setAttribute('aria-keyshortcuts', key);
    const kbd = document.createElement('kbd');
    kbd.textContent = label;
    kbd.setAttribute('aria-hidden', 'true');
    control.append(kbd);
  }

  function release() {
    cached?.image.close();
    cached = undefined;
    paper.width = preview.width = 1;
    preview.hidden = true;
  }

  function finish() {
    release();
    tools.hidden = stage.hidden = foot.hidden = true;
    dialog.classList.add('recall-finished');
    summary.hidden = false;
    const missed = round.missed;
    const result = el('recallResult');
    const score = round.total - missed + ' / ' + round.total;
    result.textContent = t('这一轮记住了 ' + score + ' 题', 'Recalled ' + score + ' this round');
    el('recallReview').textContent = missed
      ? t('可以单独重练这些题，也可以导出整页练习。', 'Retry these boxes or export the full pages.')
      : t(
          '本轮全部记住了。关闭自测后清空记录。',
          'All recalled. Closing this window clears the results.',
        );
    if (missed && !exportMissed)
      el('recallReview').textContent = t('下面这些题可以再练一遍。', 'Try these boxes again.');
    list.replaceChildren();
    for (const [page, indices] of round.byPage()) {
      const term = document.createElement('dt'),
        value = document.createElement('dd');
      term.textContent = t('第 ' + (page + 1) + ' 页', 'Page ' + (page + 1));
      value.textContent = indices.map((i) => i + 1).join(t('、', ', '));
      list.append(term, value);
    }
    list.hidden = retry.hidden = !missed;
    download.hidden = !missed || !exportMissed;
    done.hidden = !!missed;
    result.focus();
  }

  function display() {
    const card = round.card;
    if (!card || !cached) return;
    const active = sheets[card.page].boxes[card.box];
    const focus = focusArea(paper, active);
    zoom.disabled = focus.w === paper.width && focus.h === paper.height;
    const { x, y, w, h } =
      zoomed && !zoom.disabled ? focus : { x: 0, y: 0, w: paper.width, h: paper.height };
    preview.width = w;
    preview.height = h;
    preview.getContext('2d')!.drawImage(paper, x, y, w, h, 0, 0, w, h);
    stage.style.setProperty('--sheet-ratio', String(w / h));
    preview.hidden = false;
  }

  async function update(focus = true) {
    const id = ++epoch;
    const card = round.card;
    if (!card) return finish();
    const sheet = sheets[card.page],
      box = sheet.boxes[card.box];
    tools.hidden = stage.hidden = foot.hidden = false;
    summary.hidden = true;
    dialog.classList.remove('recall-finished');
    counter.textContent = round.completed + 1 + ' / ' + round.total;
    shuffle.hidden = round.total < 2;
    shuffle.setAttribute('aria-pressed', String(round.shuffled));
    const page = card.page + 1,
      number = card.box + 1;
    target.textContent = t(
      '第 ' + page + ' 页 · ' + number + ' 号框',
      'Page ' + page + ' · Box ' + number,
    );
    const overlap = [...sheet.boxes, ...sheet.masks].some((b) => b !== box && intersects(b, box));
    hint.textContent = round.shown
      ? overlap
        ? t('重叠的部分仍会遮住。', 'Overlapping areas stay covered.')
        : t('和你想到的一样吗？', 'Did you remember it?')
      : t('想一想绿框里的答案。', 'Recall what’s inside the green outline.');
    preview.setAttribute(
      'aria-label',
      target.textContent +
        t(round.shown ? '，已揭晓' : '，已遮住', round.shown ? ', revealed' : ', covered'),
    );
    reload.hidden = true;
    reveal.hidden = round.shown;
    again.hidden = got.hidden = !round.shown;

    try {
      if (!cached || cached.blob !== sheet.image) {
        release();
        loading.textContent = t('正在读取讲义…', 'Opening page…');
        zoom.disabled = reveal.disabled = again.disabled = got.disabled = true;
        const image = await createImageBitmap(sheet.image);
        if (id !== epoch || !dialog.open) {
          image.close();
          return;
        }
        cached = { blob: sheet.image, image };
      }
      compose(paper, cached.image, sheet, box, round.shown);
      display();
      loading.textContent = '';
      reveal.disabled = again.disabled = got.disabled = false;
      if (focus) (round.shown ? prompt : reveal).focus({ preventScroll: true });
    } catch {
      if (id !== epoch || !dialog.open) return;
      release();
      zoom.disabled = true;
      loading.textContent = t('无法读取本页，请重试。', 'Could not read this page. Please retry.');
      reveal.hidden = again.hidden = got.hidden = true;
      reload.hidden = false;
      reload.focus();
    }
  }

  shuffle.onclick = (event) => {
    round.toggleShuffle();
    // Pointer users can immediately resume with Space. Keyboard users keep
    // normal tab order and Space behavior on the toggle itself.
    void update(event.detail > 0);
  };
  zoom.onclick = (event) => {
    zoomed = !zoomed;
    zoom.setAttribute('aria-pressed', String(zoomed));
    display();
    if (event.detail > 0) (round.shown ? prompt : reveal).focus({ preventScroll: true });
  };
  reload.onclick = () => void update();
  reveal.onclick = () => {
    if (round.reveal()) void update();
  };
  function grade(known: boolean) {
    if (cached && !preview.hidden && round.grade(known)) void update();
  }
  again.onclick = () => grade(false);
  got.onclick = () => grade(true);
  function restart(missed: boolean) {
    round.restart(missed);
    void update();
  }
  retry.onclick = () => restart(true);
  button('recallRestart').onclick = () => restart(false);
  download.onclick = () => {
    toExport = [...round.byPage().keys()];
    dialog.close();
  };
  done.onclick = () => dialog.close();

  dialog.onkeydown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing || !dialog.open) return;
    const key = event.key;
    if (key === ' ' && !(event.target as Element).closest('button') && !reveal.hidden) {
      event.preventDefault();
      if (!event.repeat) reveal.click();
    }
    if ((key === '1' || key === '2') && !again.hidden && summary.hidden) {
      event.preventDefault();
      if (!event.repeat) grade(key === '2');
    }
  };
  void update();
}

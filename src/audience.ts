import type { Page } from './capture.ts';
import { audienceWindow } from './audience-view.ts';
import { action, button, el, label, t, toast } from './ui.ts';
import { icon } from './icons.ts';

export const audienceBar = `<div id="castingBar" hidden>
    <span id="screenState" role="status">${icon('audience')}<strong></strong><span></span></span>
    ${action('castToggle', 'play', t('投放此页', 'Show page'), 'primary')}
    ${action('castBlank', 'curtain', t('清空学生屏', 'Blank student view'), 'square', true)}
    ${action('castClose', 'close', t('关闭学生屏', 'Close student view'), 'square', true)}
  </div>`;

type Desk = { current: () => Page | undefined; pages: () => Page[] };

// A manual cut between pages lets the teacher look ahead privately. Only the
// page they explicitly sent can follow the pen. Never fall back to live video.
export function audience(desk: Desk) {
  const trigger = button('audience'),
    bar = el('castingBar');
  const status = el('screenState'),
    action = button('castToggle');
  const review = el<HTMLCanvasElement>('review'),
    stage = el('stage');
  const beam = document.querySelector<SVGSVGElement>('#beam')!;
  let view: ReturnType<typeof audienceWindow>;
  let ready: Page | undefined;
  let sent: Page | undefined;
  let following = false,
    hidden = false,
    blanked = false;
  const help = t(
    '打开单独的学生屏，只投放选好的已存页 (V)',
    'Open a separate window for selected saved pages (V)',
  );
  trigger.title = help;
  trigger.setAttribute('aria-keyshortcuts', 'V');
  trigger.setAttribute('aria-pressed', 'false');

  function controls() {
    if (!view) return;
    const current = desk.current();
    const index = sent && desk.pages().indexOf(sent);
    const pageNo = index === undefined ? '' : t('第 ' + (index + 1) + ' 页', 'p. ' + (index + 1));
    bar.dataset.mode = following ? 'show' : sent ? 'hold' : 'ready';
    status.querySelector('strong')!.textContent = following
      ? t('正在投放 ', 'Showing ') + pageNo
      : sent
        ? t('已定格 ', 'Frozen on ') + pageNo
        : blanked
          ? t('学生屏已遮住', 'Screen hidden')
          : t('学生屏待机', 'View ready');
    status.querySelector('span')!.textContent = following
      ? t('批注与揭晓同步，换页自动定格', 'Ink and answers sync. Changing pages freezes this one.')
      : current
        ? t('确认遮好姓名再投放', 'Check name masks before showing the page.')
        : t('请先选一张已存页', 'Choose a saved page first.');
    label(
      'castToggle',
      following ? 'pause' : 'play',
      following
        ? t('定格', 'Freeze')
        : current
          ? t('投放此页', 'Show page')
          : t('选择页面', 'Pick page'),
    );
    action.title += ' (V)';
    action.disabled =
      !following &&
      (current ? current !== ready || review.classList.contains('masking') : !desk.pages().length);
    button('castBlank').disabled = !sent;
  }

  function zoom() {
    if (!following || !view || hidden) return;
    view.zoom(stage.style.getPropertyValue('--magnification'), review.style.transformOrigin);
  }
  function laser() {
    if (following && !hidden) view?.laser(beam, review);
  }
  const pointer = new MutationObserver(laser);
  const lens = new MutationObserver(zoom);
  function copy() {
    if (!following || hidden || !sent || sent !== ready || sent !== desk.current()) return;
    view?.render(review);
  }
  function freeze() {
    if (!following) return;
    following = false;
    view?.clearLaser();
    controls();
  }
  function blank() {
    if (!view) return;
    blanked = true;
    sent = undefined;
    following = false;
    if (!hidden) view?.cover(t('画面已遮住', 'Screen hidden'));
    controls();
  }
  function toggle() {
    if (!view || hidden || action.disabled) return;
    if (following) return freeze();
    const page = desk.current();
    if (!page) return button('arrange').click();
    if (page !== ready || !desk.pages().includes(page) || review.classList.contains('masking'))
      return;
    sent = page;
    blanked = false;
    following = true;
    copy();
    zoom();
    laser();
    controls();
  }
  function key(name: string) {
    if (name === 'h' && hidden) return button('resumeScreen')?.click();
    if (document.querySelector('dialog[open]')) {
      if (name === 'h') blank();
      return;
    }
    if (name === 'v') return toggle();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
  }
  function close() {
    pointer.disconnect();
    lens.disconnect();
    view = sent = undefined;
    following = blanked = false;
    bar.hidden = true;
    trigger.title = help;
    trigger.setAttribute('aria-pressed', 'false');
  }
  function open() {
    if (view?.connected()) return view.focus();
    view?.close();
    view = audienceWindow(close, key);
    if (!view) {
      toast(
        t(
          '未能打开学生屏。允许弹出窗口后重试，或按 F 全屏。',
          'Allow a pop-up for the student view or press F for fullscreen.',
        ),
      );
      return;
    }
    bar.hidden = false;
    trigger.title = t('切到学生屏窗口', 'Focus student window');
    trigger.setAttribute('aria-pressed', 'true');
    pointer.observe(beam, { attributes: true, subtree: true });
    lens.observe(stage, { attributes: true, attributeFilter: ['style'] });
    lens.observe(review, { attributes: true, attributeFilter: ['style'] });
    controls();
  }
  trigger.onclick = open;
  action.onclick = toggle;
  button('castBlank').onclick = blank;
  button('castClose').onclick = () => view?.close();
  return {
    shortcut: () => (view?.connected() ? toggle() : open()),
    blank,
    close: () => view?.close(),
    // Run before the next decode. During a rapid page change, stale pixels
    // cannot be sent even if both pages have exactly the same dimensions.
    sync() {
      const page = desk.current();
      if (ready !== page) ready = undefined;
      if (!view) return;
      if (sent && !desk.pages().includes(sent)) return blank();
      if (sent !== page) freeze();
      controls();
    },
    painted(page: Page) {
      if (page !== desk.current()) return;
      if (ready !== page) {
        ready = page;
        controls();
      }
      copy();
    },
    masking(page: Page | undefined) {
      if (sent && page === sent) blank();
      else controls();
    },
    curtain(title?: string, time = '') {
      hidden = title !== undefined;
      if (!view) return;
      if (hidden) view.cover(title!, time);
      else if (following && sent && sent === ready && sent === desk.current()) {
        copy();
        zoom();
      } else blank();
    },
  };
}

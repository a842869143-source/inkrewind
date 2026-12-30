import { t } from './ui.ts';

// An open tab and a registration can both exist before the first install
// finishes. Ask its controlling worker about the specific cache it serves.
export function showOfflineStatus(dialog: HTMLDialogElement) {
  const label = document.createElement('small'),
    detail = document.createElement('p');
  label.id = 'offlineStatus';
  label.setAttribute('role', 'status');
  const close = dialog.querySelector('.dismiss')!;
  close.before(label);
  dialog.querySelector('#toolGuide summary')!.after(detail);
  const set = (state: 'ready' | 'checking' | 'unavailable') => {
    const ready = state === 'ready',
      checking = state === 'checking';
    label.dataset.status = state;
    label.textContent = ready
      ? t('✓ 已可离线', '✓ Offline ready')
      : checking
        ? t('正在准备离线…', 'Checking…')
        : t('离线未就绪', 'Not verified');
    label.title = detail.textContent = ready
      ? t(
          '网页工具已缓存。课件仍需单独保存，手机配对需要网络。',
          'App files are cached. Save your lesson separately. Pairing requires a network.',
        )
      : checking
        ? t(
            '首次打开请保持联网，等「已可离线」出现再断网。',
            'Stay connected until you see “Offline ready” on your first visit.',
          )
        : t(
            '无法确认离线缓存。请保持联网，或提前下载单文件版。',
            'Offline access is unconfirmed. Stay online or download the standalone HTML before class.',
          );
  };
  let service: ServiceWorkerContainer;
  try {
    service = navigator.serviceWorker;
  } catch {
    set('unavailable');
    return;
  }
  if (!service) {
    set('unavailable');
    return;
  }
  let port: MessagePort | undefined;
  let timer = 0;
  const lifetime = new AbortController();
  function reset() {
    clearTimeout(timer);
    port?.close();
    port = undefined;
  }
  function check() {
    reset();
    if (!dialog.open) return;
    set('checking');
    const controller = service.controller;
    timer = window.setTimeout(
      () => {
        reset();
        set('unavailable');
      },
      controller?.state === 'activated' ? 5000 : 18000,
    );
    if (!controller) return;
    if (controller.state !== 'activated') {
      controller.addEventListener('statechange', check, { once: true, signal: lifetime.signal });
      return;
    }
    const channel = new MessageChannel();
    port = channel.port1;
    port.onmessage = (event) => {
      if (port !== channel.port1 || controller !== service.controller) return;
      reset();
      set(event.data === true ? 'ready' : 'unavailable');
    };
    try {
      controller.postMessage('inkrewind:offline-status', [channel.port2]);
    } catch {
      reset();
      set('unavailable');
    }
  }
  service.addEventListener('controllerchange', check, { signal: lifetime.signal });
  dialog.addEventListener(
    'close',
    () => {
      lifetime.abort();
      reset();
    },
    { once: true },
  );
  check();
}

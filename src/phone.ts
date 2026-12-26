import { Peer, type DataConnection, type MediaConnection } from 'peerjs';
import { action, button, el, modal, t, initTheme, toast } from './ui.ts';
import { cleanURL, qr } from './links.ts';
import { camera, closeTracks, mediaError, stayAwake } from './media.ts';

// No external STUN or TURN. Use direct local candidates, or fail closed.
function token() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('');
}
function device() {
  return new Peer('ir-' + token(), {
    host: '0.peerjs.com',
    secure: true,
    port: 443,
    debug: 0,
    config: { iceServers: [] },
  });
}
// Match the sample lesson. This is a diagram, never a live camera preview.
const pairingIllustration = `<div class="pair-diagram" aria-hidden="true">
  <svg viewBox="0 0 328 116" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
    <rect x="36" y="13" width="52" height="90" rx="10" fill="var(--paper)"/>
    <path d="M56 20h12M54 96h16"/>
    <path d="M46 70V44l32 26Z" fill="var(--active-bg)"/>
    <path d="M47 63h6v7" stroke-width="1.5"/>
    <path d="M105 58h66" stroke-dasharray="1 7"/>
    <path d="M164 52l7 6-7 6"/>
    <path d="M122 40q12-12 24 0m-19 5q7-7 14 0m-9 5q2-2 4 0"/>
    <rect x="192" y="19" width="108" height="72" rx="6" fill="var(--paper)"/>
    <path d="M182 91h128l-8 7H190Z" fill="var(--paper)"/>
    <path d="M219 76V34l54 42Z" fill="var(--active-bg)"/>
    <path d="M220 67h8v8" stroke-width="1.6"/>
    <path d="M250 39l15 12M66 42l8 6" stroke="#d78c22" stroke-width="4"/>
  </svg>
</div>`;
const privacy = t(
  '仅配对时使用 PeerJS Cloud 交换连接信息，服务能看到 IP 和连接元数据。画面通过 WebRTC 直连，不开麦克风。',
  'Pairing uses PeerJS Cloud for signaling. It sees IP addresses and connection metadata. Video travels directly via WebRTC, without audio.',
);
const failure = t(
  '连接失败或已超时。请连接同一个允许设备互访的 Wi-Fi，或直接用手机打开拾页。',
  'Connection timed out or failed. Use the same Wi-Fi without client isolation, or run InkRewind on the phone itself.',
);
type HostOptions = {
  onVideo: (stream: MediaStream, close: () => void, ready: () => void) => void;
  onStop: () => void;
  onShutter: () => void;
};

export function receiver(options: HostOptions) {
  let peer: Peer | undefined,
    pending: DataConnection | undefined,
    video: MediaConnection | undefined;
  let live = false,
    approved = false,
    done = false,
    timeout = 0,
    deadline = 0;
  const key = token();
  const dlg = modal(
    t('用手机当摄像头', 'Use a phone as a camera'),
    `
    <div id="pairSteps">${pairingIllustration}<p>${t('连接同一 Wi-Fi，用自己的手机扫码。核对两端的 6 位数字，在电脑上确认后才会传送画面。请勿投屏展示配对码。', 'Use the same Wi-Fi and scan with your own phone. Match the six digits and approve on this computer to start video. Keep the code off the projector.')}</p>
    <p>${privacy}</p>
    ${location.protocol === 'http:' ? '<p>' + t('本机开发地址无法跨设备扫码，请使用 HTTPS 部署。', 'A localhost URL cannot be scanned from another device. Deploy to HTTPS first.') + '</p>' : ''}
    <div class="row end">${action('openCode', 'phone', t('生成配对码', 'Create pairing code'), 'primary')}</div></div>
    <p id="pairStatus" role="status"></p><div class="qr" id="pairCode"></div>
    <div id="verify" hidden><strong id="hostPin" class="pin"></strong>
    <div class="row end">${action('reject', 'close', t('拒绝', 'Reject'), 'border')}${action('approve', 'check', t('数字一致，接收', 'Codes match, accept'), 'primary')}</div></div>`,
    () => {
      if (!live) finish();
    },
  );
  const status = el('pairStatus');
  function finish(message?: string, notify = true) {
    if (done) return;
    done = true;
    clearTimeout(timeout);
    peer?.destroy();
    if (dlg.open) dlg.close();
    if (live && notify) options.onStop();
    if (message) toast(message);
  }
  function expiry(delay: number) {
    clearTimeout(timeout);
    timeout = window.setTimeout(() => finish(failure), delay);
  }
  button('reject').onclick = () => finish();
  button('approve').onclick = () => {
    if (!pending?.open || Date.now() >= deadline) return finish(failure);
    approved = true;
    el('verify').hidden = true;
    status.textContent = t('正在接收视频…', 'Connecting video…');
    expiry(18000);
    pending.send({ kind: 'approved' });
  };
  button('openCode').onclick = () => {
    el('pairSteps').hidden = true;
    status.textContent = t('正在连接配对服务…', 'Contacting signaling service…');
    expiry(16000);
    try {
      peer = device();
    } catch {
      return finish(failure);
    }
    peer.on('error', () => {
      if (!live) finish(failure);
    });
    peer.on('open', (id) => {
      if (done || deadline) return;
      deadline = Date.now() + 120000;
      expiry(120000);
      const url = cleanURL();
      url.hash = 'pair=' + id + '.' + key;
      el('pairCode').append(qr(url.href));
      status.textContent = t(
        '请在两分钟内扫码。不要转发此码。',
        'Scan within two minutes. Keep this code private.',
      );
    });
    peer.on('connection', (d) => {
      if (done || pending || Date.now() >= deadline) {
        d.close();
        return;
      }
      const drop = window.setTimeout(() => {
        if (d !== pending) d.close();
      }, 15000);
      d.on('close', () => {
        clearTimeout(drop);
        if (d === pending) finish();
      });
      d.on('error', () => {
        if (d === pending) finish(failure);
      });
      d.on('data', (raw) => {
        const msg = raw as { kind?: string; key?: string; pin?: string };
        if (!msg || done) return;
        if (d === pending) {
          if (msg.kind === 'stop') finish();
          if (live && msg.kind === 'save') options.onShutter();
          return;
        }
        if (
          pending ||
          Date.now() >= deadline ||
          msg.kind !== 'join' ||
          msg.key !== key ||
          typeof msg.pin !== 'string' ||
          !/^\d{6}$/.test(msg.pin)
        ) {
          d.close();
          return;
        }
        clearTimeout(drop);
        pending = d;
        el('pairCode').replaceChildren();
        status.textContent = t(
          '只在你的手机上也显示下列数字时接收。',
          'Accept only if your phone shows the same digits.',
        );
        el('hostPin').textContent = msg.pin;
        el('verify').hidden = false;
      });
    });
    peer.on('call', (call) => {
      if (done || !approved || !pending?.open || video || call.peer !== pending.peer) {
        call.close();
        return;
      }
      video = call;
      call.on('error', () => finish(failure));
      call.on('close', () => finish());
      call.on('stream', (stream) => {
        if (done || live || !stream.getVideoTracks().length) return;
        live = true;
        clearTimeout(timeout);
        dlg.close();
        options.onVideo(
          new MediaStream(stream.getVideoTracks()),
          () => finish(undefined, false),
          () => {
            if (pending?.open) pending.send({ kind: 'ready' });
          },
        );
      });
      call.answer();
    });
  };
}

export function sender(invitation: string) {
  initTheme();
  const valid = /^(ir-[a-f0-9]{32})\.([a-f0-9]{32})$/.exec(invitation);
  const app = el('app');
  app.innerHTML = `<section class="sender">
    <div class="brand"><img src="./icon.svg" width="34" height="34" alt="">InkRewind</div>
    <h2>${t('用这台手机拍摄', 'Use this phone as a camera')}</h2>
    <video id="preview" muted playsinline hidden></video>
    <p role="status" id="connection"></p><strong id="phonePin" class="pin" hidden></strong>
    <div id="intro">${pairingIllustration}<p>${t('只扫描自己电脑上的配对码。核对两端的 6 位数字，在电脑上确认后才会发送画面。', 'Use a code from your own computer. Compare the digits. Video waits for computer approval.')}</p><p>${privacy}</p></div>
    ${action('connect', 'camera', t('预览并配对', 'Preview & pair'), 'primary')}
    ${action('shutter', 'save', t('在电脑存页', 'Save on computer'), 'primary')}
    ${action('disconnect', 'stop', t('断开连接', 'Disconnect'), 'border')}
    <a href="./">${t('直接在手机使用拾页', 'Use InkRewind on this phone')}</a>
  </section>`;
  const status = el('connection'),
    preview = el<HTMLVideoElement>('preview');
  let peer: Peer | undefined,
    link: DataConnection | undefined,
    stream: MediaStream | undefined,
    awake: WakeLockSentinel | undefined;
  let done = false,
    sharing = false,
    timer = 0;
  button('disconnect').hidden = button('shutter').hidden = true;
  function finish(msg?: string) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    if (link?.open) link.send({ kind: 'stop' });
    closeTracks(stream || null);
    peer?.destroy();
    void awake?.release();
    preview.srcObject = null;
    preview.hidden = el('phonePin').hidden = el('intro').hidden = true;
    button('shutter').hidden = button('disconnect').hidden = button('connect').hidden = true;
    status.textContent =
      msg || t('连接已结束。重新配对请扫描新码。', 'Disconnected. Scan a new code to reconnect.');
  }
  if (!valid) {
    finish(t('无效的配对码。', 'Invalid invitation.'));
    return;
  }
  const [, remote, key] = valid;
  const pin = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  function expiry(ms: number) {
    clearTimeout(timer);
    timer = window.setTimeout(() => finish(failure), ms);
  }
  button('disconnect').onclick = () => finish();
  button('shutter').onclick = () => {
    if (link?.open && sharing) link.send({ kind: 'save' });
  };
  window.addEventListener('pagehide', () => finish());
  async function wake() {
    if (!stream || done) return;
    const lock = await stayAwake();
    if (done) void lock?.release();
    else awake = lock;
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void wake();
  });
  button('connect').onclick = async () => {
    button('connect').hidden = el('intro').hidden = true;
    button('disconnect').hidden = false;
    status.textContent = t('请允许摄像头权限。', 'Allow camera access to preview.');
    try {
      stream = await camera();
      if (done) {
        closeTracks(stream);
        return;
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => finish());
      preview.srcObject = stream;
      preview.hidden = false;
      await preview.play();
      if (done) return;
      void wake();
      status.textContent = t('本地预览，正在连接电脑…', 'Local preview. Connecting…');
      expiry(20000);
      peer = device();
      peer.on('error', () => {
        if (!sharing) finish(failure);
      });
      peer.on('open', () => {
        if (!peer || done || link) return;
        link = peer.connect(remote, { reliable: true, serialization: 'json' });
        link.on('close', () => finish());
        link.on('error', () => finish(failure));
        link.on('open', () => {
          if (done) return;
          expiry(120000);
          el('phonePin').textContent = pin;
          el('phonePin').hidden = false;
          status.textContent = t(
            '仅本机预览。请在电脑上核对数字。',
            'Local preview only. Check these digits on your computer.',
          );
          link?.send({ kind: 'join', key, pin });
        });
        link.on('data', (msg) => {
          if (sharing && (msg as { kind?: string })?.kind === 'ready') {
            button('shutter').hidden = false;
            return;
          }
          if (
            done ||
            sharing ||
            !stream ||
            !peer ||
            (msg as { kind?: string })?.kind !== 'approved'
          )
            return;
          sharing = true;
          clearTimeout(timer);
          const call = peer.call(remote, stream);
          call.on('close', () => finish());
          call.on('error', () => finish(failure));
          el('phonePin').hidden = true;
          status.textContent = t(
            '正在共享摄像头，请保持此页面在前台。',
            'Sharing camera. Keep this page open.',
          );
        });
      });
    } catch (e) {
      finish(mediaError(e));
    }
  };
}

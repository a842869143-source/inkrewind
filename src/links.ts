import qrcode from 'qrcode-generator';
import { canvas } from './capture.ts';
import { action, button, el, modal, t, zh, repo } from './ui.ts';

export function cleanURL() {
  // Never propagate a pairing capability, user-provided query or a local filename.
  const url = new URL('./', location.href);
  if (zh) url.searchParams.set('lang', 'zh');
  return url;
}
export function qr(text: string) {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const side = code.getModuleCount(),
    scale = 8;
  const c = canvas((side + 8) * scale, (side + 8) * scale);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#09192e';
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++)
      if (code.isDark(y, x)) ctx.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
  return c;
}

export function shareTool() {
  const url = cleanURL();
  if (url.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    url.href = 'https://a842869143-source.github.io/inkrewind/' + (zh ? '?lang=zh' : '');
  }
  url.hash = 'demo';
  const copy = t('复制链接', 'Copy link');
  modal(
    t('分享拾页', 'Share InkRewind'),
    `
    <p>${t('扫码或打开链接即可试用示例讲义。你的页面、摄像头画面和配对信息不会被分享。', 'This opens the sample lesson. It never includes your pages, camera or pairing invitation.')}</p>
    <div class="qr" id="shareCode"></div><input readonly id="cleanLink" aria-label="${t('示例链接', 'Demo link')}">
    <div class="row end share-row"><a href="${repo}" target="_blank" rel="noopener noreferrer">GitHub</a><span class="spacer"></span>
    ${action('copy', 'copy', copy, 'border')}${action('shareLink', 'share', t('分享', 'Share'), 'primary')}</div>`,
  );
  el('shareCode').append(qr(url.href));
  const field = el<HTMLInputElement>('cleanLink');
  field.value = url.href;
  button('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      button('copy').textContent = t('已复制', 'Copied');
    } catch {
      field.focus();
      field.select();
      button('copy').textContent = t('请手动复制', 'Copy selection');
    }
  };
  button('shareLink').hidden = !navigator.share;
  button('shareLink').onclick = async () => {
    try {
      await navigator.share({ title: 'InkRewind', url: url.href });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') button('copy').click();
    }
  };
}

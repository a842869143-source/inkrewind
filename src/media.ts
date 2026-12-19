import { t } from './ui.ts';

export async function camera(id?: string, front = false) {
  if (!isSecureContext || !navigator.mediaDevices?.getUserMedia)
    throw new DOMException('Unavailable', 'SecurityError');
  return await navigator.mediaDevices.getUserMedia({
    video: {
      ...(id
        ? { deviceId: { exact: id } }
        : { facingMode: { ideal: front ? 'user' : 'environment' } }),
      width: { ideal: 1600 },
      height: { ideal: 1000 },
      frameRate: { ideal: 20, max: 30 },
    },
    audio: false,
  });
}
export function closeTracks(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}
export function mediaError(e: unknown) {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'SecurityError')
    return t(
      '请使用 HTTPS 或本机 localhost，并在系统浏览器中打开。',
      'Open in a browser using HTTPS or localhost.',
    );
  if (name === 'NotAllowedError')
    return t(
      '未获摄像头权限，请检查浏览器权限，或使用本地视频。',
      'Camera permission denied. Check site settings or open a local video.',
    );
  if (name === 'NotFoundError')
    return t(
      '未发现摄像头，试试连接手机或导入视频。',
      'No camera found. Pair a phone or open a video.',
    );
  if (name === 'NotReadableError')
    return t(
      '摄像头忙，请退出占用它的应用后重试。',
      'Camera busy. Close other camera apps and retry.',
    );
  return t(
    '无法读取画面。请重试，或换用浏览器支持的视频。',
    'Could not play the source. Try a different camera or supported video.',
  );
}

export async function stayAwake() {
  try {
    if (document.visibilityState === 'visible' && 'wakeLock' in navigator)
      return await navigator.wakeLock.request('screen');
  } catch {
    /* The device decides whether to allow a wake lock. */
  }
  return undefined;
}

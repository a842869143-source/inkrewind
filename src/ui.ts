import { icon, type Icon } from './icons.ts';
export const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
export const button = (id: string) => el<HTMLButtonElement>(id);
export const input = (id: string) => el<HTMLInputElement>(id);
export const repo = 'https://github.com/a842869143-source/inkrewind';
const param = new URL(location.href).searchParams.get('lang');
let pref: string | null = null;
try {
  pref = localStorage.getItem('inkrewind-lang');
} catch {}
export const zh = (param || pref || navigator.language).startsWith('zh');
export function t(cn: string, en: string) {
  return zh ? cn : en;
}
document.documentElement.lang = t('zh-CN', 'en');
document.title = t('拾页 InkRewind · 可回看的实物展台', 'InkRewind · Document camera');
export function action(id: string, i: Icon, label: string, style = '', compact = false) {
  return (
    '<button type="button" id="' +
    id +
    '" class="' +
    style +
    '" aria-label="' +
    label +
    '" title="' +
    label +
    '">' +
    icon(i) +
    (compact ? '' : '<span>' + label + '</span>') +
    '</button>'
  );
}
export function label(id: string, i: Icon, text: string, compact = false) {
  const b = button(id);
  b.title = text;
  b.setAttribute('aria-label', text);
  b.innerHTML = icon(i) + (compact ? '' : '<span>' + text + '</span>');
}
export function fmt(ms: number) {
  const n = Math.max(0, Math.floor(ms / 1000));
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
}
let timer = 0;
export function toast(text: string) {
  const p = el('toast');
  p.textContent = text;
  p.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(() => (p.hidden = true), 3500);
}
export function initLanguage() {
  button('language').onclick = () => {
    const lang = t('en', 'zh');
    try {
      localStorage.setItem('inkrewind-lang', lang);
    } catch {}
    const url = new URL(location.href);
    url.searchParams.set('lang', lang);
    location.href = url.href;
  };
}
export function modal(title: string, content: string, onclose?: () => void) {
  // close() removes a dialog from the top layer synchronously. The close
  // event is queued, so another action in this task could still find its IDs.
  document.querySelectorAll('dialog[data-panel]:not([open])').forEach((old) => old.remove());
  const dialog = document.createElement('dialog');
  dialog.dataset.panel = '';
  dialog.setAttribute('aria-label', title);
  el('toast').hidden = true;
  dialog.innerHTML =
    '<div class="modal-head"><h2>' +
    title +
    '</h2><button class="square dismiss" aria-label="' +
    t('关闭', 'Close') +
    '">' +
    icon('close') +
    '</button></div><div class="modal-body">' +
    content +
    '</div>';
  dialog.querySelector('button.dismiss')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener(
    'close',
    () => {
      dialog.remove();
      onclose?.();
    },
    { once: true },
  );
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
export function confirmAction(
  title: string,
  body: string,
  confirm: string,
  done: () => void,
  danger = true,
) {
  const dialog = modal(
    title,
    '<p>' +
      body +
      '</p><div class="row end"><button id="cancel">' +
      t('取消', 'Cancel') +
      '</button><button id="ok" class="' +
      (danger ? 'danger' : 'primary') +
      '">' +
      confirm +
      '</button></div>',
  );
  button('cancel').onclick = () => dialog.close();
  button('ok').onclick = () => {
    dialog.close();
    done();
  };
}

export function initTheme() {
  let dark = false;
  try {
    dark = localStorage.getItem('inkrewind-theme') === 'dark';
  } catch {}
  const theme = document.getElementById('theme');
  function apply() {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? '#182022' : '#ffffff');
    if (theme) {
      label(
        'theme',
        dark ? 'sun' : 'moon',
        dark
          ? t('切换至浅色模式', 'Switch to light mode')
          : t('切换至深色模式', 'Switch to dark mode'),
        true,
      );
    }
  }
  apply();
  if (theme)
    theme.onclick = () => {
      dark = !dark;
      apply();
      try {
        localStorage.setItem('inkrewind-theme', dark ? 'dark' : 'light');
      } catch {}
    };
}

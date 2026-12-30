import { action, button, el, fmt, t } from './ui.ts';
import { icon } from './icons.ts';

// Use a top-layer dialog so the tray and toolbar stay covered even when
// the browser leaves fullscreen. Countdown completion never uncovers a page.
export function curtain(pause: () => { note: string; resume: () => void }) {
  const trigger = button('curtain');
  trigger.setAttribute('aria-keyshortcuts', 'H');
  trigger.title += ' (H)';
  trigger.onclick = () => {
    if (document.querySelector('dialog[open]')) return;
    const panel = document.createElement('dialog');
    panel.id = 'curtainPanel';
    panel.setAttribute('aria-labelledby', 'curtainTitle');
    panel.innerHTML = `
      <div class="curtain-inner">
      <img src="./ink-cat.webp" width="116" height="78" alt="">
      <h2 id="curtainTitle">${t('画面已遮住', 'Screen hidden')}</h2>
      <time id="timeLeft" hidden></time>
      <p id="curtainNote"></p>
      <div class="think-time" role="group" aria-label="${t('限时思考', 'Thinking time')}">
      ${icon('timer')}<span>${t('思考计时', 'Think for')}</span>
      ${[1, 3, 5].map((n) => `<button type="button" data-minutes="${n}">${n} ${t('分钟', 'min')}</button>`).join('')}
      ${action('cancelClock', 'close', t('取消计时', 'Cancel timer'), 'square', true)}
      </div>
      ${action('resumeScreen', 'show', t('恢复画面', 'Show screen'), 'primary')}
      </div>`;
    document.body.append(panel);
    const { note, resume } = pause();
    el('curtainNote').textContent = note;
    const time = el('timeLeft'),
      title = el('curtainTitle');
    const hidden = title.textContent;
    const cancel = button('cancelClock');
    let ticker = 0;
    function reset() {
      clearInterval(ticker);
      title.textContent = hidden;
      time.hidden = cancel.hidden = true;
      panel.classList.remove('finished');
      panel
        .querySelectorAll('button[data-minutes]')
        .forEach((b) => b.setAttribute('aria-pressed', 'false'));
    }
    reset();
    cancel.onclick = reset;
    panel.querySelectorAll<HTMLButtonElement>('button[data-minutes]').forEach((b) => {
      b.onclick = () => {
        reset();
        b.setAttribute('aria-pressed', 'true');
        time.hidden = cancel.hidden = false;
        title.textContent = t('独立思考', 'Think it through');
        const end = Date.now() + Number(b.dataset.minutes) * 60000;
        function tick() {
          const ms = Math.max(0, Math.ceil((end - Date.now()) / 1000) * 1000);
          time.textContent = fmt(ms);
          if (!ms) {
            clearInterval(ticker);
            title.textContent = t('时间到', 'Time’s up');
            panel.classList.add('finished');
          }
        }
        tick();
        ticker = window.setInterval(tick, 250);
      };
    });
    // Escape may be used to leave browser fullscreen. It must not reveal
    // an unmasked feed behind the curtain.
    panel.oncancel = (e) => e.preventDefault();
    panel.onkeydown = (e) => {
      if (e.key.toLowerCase() === 'h' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        panel.close();
      }
    };
    button('resumeScreen').onclick = () => panel.close();
    panel.onclose = () => {
      clearInterval(ticker);
      panel.remove();
      resume();
    };
    panel.showModal();
    button('resumeScreen').focus();
  };
}

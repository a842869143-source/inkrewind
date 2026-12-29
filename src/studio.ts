import { action as btn, el, repo, t, zh } from './ui.ts';
import { teachingMarkup } from './teaching.ts';
import { icon } from './icons.ts';

export function studio() {
  el('app').innerHTML = `
<header class="topbar">
  <h1 class="brand"><img src="./ink-cat.webp" width="65" height="44" alt="">InkRewind${zh ? '<span>拾页</span>' : ''}</h1>
  <div class="sources row" role="group" aria-label="${t('画面来源', 'Image source')}">
    ${btn('camera', 'camera', t('开摄像头', 'Start camera'), 'primary')}
    ${btn('pair', 'phone', t('连接手机', 'Pair phone'), 'ghost')}
    ${btn('file', 'folder', t('导入图像或视频', 'Open media'), 'ghost')}
    <input hidden type="file" id="videoFile" multiple accept="video/*,image/png,image/jpeg,image/webp">
  </div>
  <nav aria-label="${t('工具与偏好', 'Tools and preferences')}">
    <span class="privacy" id="privacy">${icon('lock')}${t('画面留在本机', 'On this device')}</span>
    ${btn('invite', 'share', t('分享工具', 'Share app'), 'square', true)}
    ${btn('help', 'help', t('帮助与快捷键', 'Help & shortcuts'), 'square', true)}
    ${btn('theme', 'moon', t('深色模式', 'Dark mode'), 'square', true)}
    <button id="language" aria-label="${t('Switch to English', '切换中文')}" title="${t('Switch to English', '切换中文')}">${t('EN', '中文')}</button>
    <a class="github" href="${repo}" target="_blank" rel="noopener noreferrer">GitHub${icon('external')}</a>
  </nav>
</header>
<main>
<section class="station" aria-label="${t('展台', 'Document camera')}">
  <div id="workspace">
    <div class="viewbar row">
      <div class="status row" id="demoRow">
        <span class="sample">${icon('book')}${t('示例讲义', 'Sample lesson')}</span>
        <span id="folio" aria-live="polite"></span>
        ${btn('flip', 'right', t('翻一页', 'Turn page'), 'demo-btn')}
      </div>
      <div class="status row" id="liveRow" hidden>
        <span class="dot"></span><strong id="liveName"></strong>
        <span id="clock">00:00</span>
        <select hidden id="cameras" aria-label="${t('选择摄像头', 'Camera selection')}"></select>
        ${btn('play', 'pause', t('暂停', 'Pause'), 'square', true)}
        ${btn('finish', 'trash', t('下课清除', 'End & clear'), 'border')}
        ${btn('stop', 'stop', t('结束', 'Stop'), 'border')}
      </div>
      <div id="reviewRow" class="status row" hidden>
        <span id="reviewTitle"></span>
        <span id="stillLive" hidden>${t('仍在采集', 'Capturing')}</span>
        ${btn('prev', 'left', t('上一页', 'Previous page'), 'square', true)}
        ${btn('next', 'right', t('下一页', 'Next page'), 'square', true)}
        ${btn('returnLive', 'back', t('回到实时', 'Back to live'), 'demo-btn')}
      </div>
      <div class="spacer"></div>
      ${teachingMarkup.buttons}
      <div class="spacer teach-gap"></div>
      <div class="viewtools row">
        ${btn('toolsToggle', 'pen', t('讲解工具', 'Teaching tools'), 'square', true)}
        ${btn('rotate', 'rotate', t('旋转画面', 'Rotate camera'), 'square', true)}
        ${btn('zoom', 'zoom', t('放大画面', 'Zoom in'), 'square', true)}
        ${btn('project', 'expand', t('全屏展台', 'Present'), 'square', true)}
        ${btn('compare', 'split', t('两页同屏', 'Side by side'), 'project-btn')}
        ${btn('exitProject', 'shrink', t('退出全屏', 'Exit presentation'), 'square', true)}
      </div>
    </div>
    <div id="stage">
      <video id="video" playsinline muted hidden></video>
      <div class="pane latest">
        <span class="pane-label">${icon('book')}<span id="latestCaption">${t('当前画面', 'Current view')}</span></span>
        <canvas id="reference" hidden width="1" height="1"></canvas>
        <canvas id="surface" width="1440" height="900" aria-label="${t('实时画面', 'Live view')}"></canvas>
      </div>
      <div class="pane earlier">
        <span class="pane-label">${icon('stack')}<span id="savedCaption"></span></span>
        <canvas id="review" width="1440" height="900" hidden aria-label="${t('回看画面', 'Review')}"></canvas>
      </div>
      <svg id="beam" hidden aria-hidden="true"><path/><path/><circle r="6"/></svg>
      <div id="dropHint">${icon('folder')}${t('松开以导入图片或视频', 'Drop images or a video')}</div>
      <div id="emptyDesk" hidden>${icon('photo')}<strong>${t('拖入图片或粘贴截图', 'Drop images or paste a screenshot')}</strong>${btn('chooseFile', 'folder', t('选择文件', 'Browse files'), 'primary')}</div>
      <div id="tag"></div>
      <div id="zoomHint" hidden></div>
      <button id="projectPrev" class="project-btn" hidden>${icon('rewind')}${t('上一页', 'Last page')}</button>
    </div>
    ${teachingMarkup.shelf}
  </div>
  <div id="timeControls">
    <div class="controls row">
      ${btn('rewind', 'rewind', t('回看', 'Rewind'), 'ghost')}
      <span id="rangeLabel"></span>
      <span id="state"></span>
      <div class="spacer"></div>
      <label class="switch"><input type="checkbox" id="auto" checked><span></span>${t('翻页自动存', 'Auto-save on turn')}</label>
      ${btn('capture', 'save', t('存下此页', 'Save page'), 'ink')}
    </div>
    <div class="reel">
      <div class="scrub">
        <canvas id="film" width="960" height="56" aria-hidden="true"></canvas>
        <div id="needle" aria-hidden="true"></div>
        <input id="seek" type="range" min="0" max="0" value="0" aria-label="${t('回看最近画面', 'Rewind recent frames')}">
        <div id="loupe" hidden aria-hidden="true"><img alt=""><time></time></div>
      </div>
      <div id="scale" aria-hidden="true"></div>
    </div>
  </div>
  <div id="actions" class="controls row" hidden>
    ${btn('redact', 'mask', t('遮住姓名', 'Cover names'), 'ink')}
    ${btn('unmask', 'undo', t('撤销遮名', 'Undo mask'), 'ghost')}
    <span class="spacer"></span>${btn('single', 'download', t('存图片', 'Save JPG'), 'ghost')}
    ${btn('remove', 'trash', t('删除这一页', 'Delete page'), 'square', true)}
  </div>
</section>
<aside aria-labelledby="pagesTitle">
  <div class="pages-heading">${icon('stack')}<h2 id="pagesTitle">${t('已存页面', 'Saved pages')}</h2><span id="count">0</span><span id="savedNotice" role="status"></span><div class="spacer"></div>${btn('clear', 'trash', t('清空', 'Clear all'), 'square', true)}</div>
  <div id="pages">
    <ol id="saved"></ol>
    <button class="page" id="current" type="button" hidden>
      <img alt="">
      <span class="page-caption"><strong>${t('当前画面', 'Current view')}</strong></span>
    </button>
  </div>
  <div id="empty">${icon('stack')}<p>${t('翻页或擦除时，上一张稳定的画面会出现在这里。', 'When you turn a page or wipe the board, the last steady view appears here.')}</p></div>
  <div class="export-footer">
    <p id="hint"></p>
    ${btn('sideBySide', 'split', t('两页同屏', 'Side by side'), 'border')}
    ${btn('export', 'download', t('导出与分享', 'Export & share'), 'primary')}
  </div>
</aside>
</main>
<div id="toast" role="status" hidden></div>
`;
}

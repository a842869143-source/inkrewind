import { action as btn, el, repo, t, zh } from './ui.ts';
import { icon } from './icons.ts';

export function studio() {
  el('app').innerHTML = `
<header>
<h1 class="brand"><img src="./icon.svg" width="40" height="40" alt="">InkRewind${zh ? '<span>拾页</span>' : ''}</h1>
<span class="privacy" id="privacy">${icon('lock')}${t('画面留在本机', 'On this device')}</span>
<nav>
${btn('invite', 'share', t('分享工具', 'Share app'), 'ghost')}
${btn('help', 'help', t('帮助与快捷键', 'Help & shortcuts'), 'square', true)}
<button id="language" aria-label="${t('Switch to English', '切换中文')}">${t('EN', '中文')}</button>
<a class="github" href="${repo}" target="_blank" rel="noopener noreferrer">GitHub${icon('external')}</a>
</nav></header>
<main>
<section class="station" aria-label="${t('展台', 'Document camera')}">
<div class="tools row">
${btn('camera', 'camera', t('开摄像头', 'Start camera'), 'primary')}
${btn('pair', 'phone', t('连接手机', 'Pair phone'), 'border')}
${btn('file', 'file', t('导入视频', 'Open video'), 'border')}
<input hidden type="file" id="videoFile" accept="video/*">
<div class="spacer"></div>
${btn('rotate', 'rotate', t('旋转画面', 'Rotate camera'), 'square', true)}
${btn('zoom', 'zoom', t('放大画面', 'Zoom in'), 'square', true)}
${btn('project', 'expand', t('全屏展台', 'Present'), 'square', true)}
</div>
<div id="workspace">
<div id="stage">
<video id="video" playsinline muted hidden></video>
<canvas id="surface" width="1440" height="900" aria-label="${t('实时画面', 'Live view')}"></canvas>
<canvas id="review" width="1440" height="900" hidden aria-label="${t('回看画面', 'Review')}"></canvas>
<div id="tag"></div>
<div id="zoomHint" hidden></div>
<button id="compare" class="dark-btn" hidden>${icon('split')}${t('两页同屏', 'Side by side')}</button>
<button id="projectPrev" class="dark-btn" hidden>${icon('rewind')}${t('上一页', 'Last page')}</button>
<button id="exitProject" class="square" hidden aria-label="${t('退出全屏', 'Exit presentation')}">${icon('shrink')}</button>
</div>
<div class="status row" id="demoRow">
<span class="sample">${t('示例讲义', 'Demo')}</span>
<span class="explain">${t('翻一页，看看上一页存到了哪里。', 'Turn the page to save this one.')}</span>
${btn('flip', 'flip', t('翻一页', 'Turn page'), 'demo-btn')}
</div>
<div class="status row" id="liveRow" hidden>
<span class="dot"></span><strong id="liveName"></strong>
<span id="clock">00:00</span>
<span class="spacer"></span>
<select hidden id="cameras" aria-label="${t('选择摄像头', 'Camera selection')}"></select>
${btn('play', 'pause', t('暂停', 'Pause'), 'square', true)}
${btn('finish', 'trash', t('下课清除', 'End & clear'), 'dark-btn')}
${btn('stop', 'stop', t('结束', 'Stop'), 'dark-btn')}
</div>
<div id="reviewRow" class="status row" hidden>
<span id="reviewTitle"></span><span class="spacer"></span>
${btn('prev', 'left', t('上一页', 'Previous page'), 'square', true)}
${btn('next', 'right', t('下一页', 'Next page'), 'square', true)}
${btn('returnLive', 'back', t('回到实时', 'Back to live'), 'demo-btn')}
</div>
</div>
<div id="timeControls">
<div class="reel">
${btn('rewind', 'rewind', t('回看', 'Rewind'), 'ghost')}
<div class="scrub">
<canvas id="film" width="960" height="56" aria-hidden="true"></canvas>
<input id="seek" type="range" min="0" max="0" value="0" aria-label="${t('回看最近画面', 'Rewind recent frames')}">
</div>
<span id="rangeLabel"></span>
</div>
<div class="controls row">
${btn('capture', 'save', t('存下此页', 'Save page'), 'ink')}
<label class="switch"><input type="checkbox" id="auto" checked><span></span>${t('翻页自动存', 'Auto-save on turn')}</label>
<div class="spacer"></div>
<span id="state"></span>
</div></div>
<div id="actions" class="controls row" hidden>
${btn('redact', 'mask', t('遮住姓名', 'Cover names'), 'ink')}
${btn('unmask', 'undo', t('撤销', 'Undo'), 'ghost')}
<span class="spacer"></span>${btn('single', 'download', t('存图片', 'Save JPG'), 'ghost')}
${btn('remove', 'trash', t('删除这一页', 'Delete page'), 'square', true)}
</div>
</section>
<aside aria-labelledby="pagesTitle">
<div class="pages-heading">${icon('stack')}<h2 id="pagesTitle">${t('已存页面', 'Saved pages')}</h2><span id="count">0</span><div class="spacer"></div>${btn('clear', 'trash', t('清空', 'Clear all'), 'square', true)}</div>
<ol id="pages"></ol>
<div id="empty">${icon('stack')}<p>${t('翻页或擦除时，上一张稳定的画面会出现在这里。', 'When you turn a page or wipe the board, the last steady view appears here.')}</p></div>
<div class="export-footer">
${btn('sideBySide', 'split', t('两页同屏', 'Side by side'), 'border')}
${btn('export', 'share', t('导出与分享', 'Export & share'), 'primary')}
<p id="hint"></p>
</div>
</aside>
</main>
<div id="toast" role="status" hidden></div>
`;
}

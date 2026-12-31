import { action as btn, el, repo, t, zh } from './ui.ts';
import { audienceBar } from './audience.ts';
import { teachingMarkup } from './teaching.ts';
import { icon } from './icons.ts';

export function studio() {
  el('app').innerHTML = `
<header class="topbar">
  <h1 class="brand"><img src="./ink-cat.webp" width="65" height="44" alt="">InkRewind${zh ? '<span>拾页</span>' : ''}</h1>
  <div class="sources row" role="group" aria-label="${t('画面来源', 'Image source')}">
    ${btn('camera', 'camera', t('开摄像头', 'Start camera'), 'primary')}
    ${btn('pair', 'phone', t('连接手机', 'Pair phone'), 'ghost')}
    ${btn('file', 'folder', t('打开文件', 'Open file'), 'ghost')}
    ${btn('saveLesson', 'lesson', t('保存课件', 'Save lesson'), 'ghost')}
    <input hidden type="file" id="videoFile" multiple accept=".inkrewind,.csv,.tsv,.pdf,application/pdf,video/*,image/png,image/jpeg,image/webp">
  </div>
  <nav aria-label="${t('工具与偏好', 'Tools and preferences')}">
    <span class="privacy" id="privacy">${icon('lock')}${t('画面留在本机', 'On this device')}</span>
    ${btn('invite', 'share', t('分享工具', 'Share app'), 'square', true)}
    <button id="help" class="square" type="button" aria-label="${t('搜索工具与帮助', 'Find tools and help')}" title="${t('搜索工具与帮助', 'Find tools and help')} (Ctrl K)">${icon('search')}<span>${t('找工具', 'Tools')}</span><kbd>Ctrl K</kbd></button>
    ${btn('theme', 'moon', t('深色模式', 'Dark mode'), 'square', true)}
    <button id="language" aria-label="${t('Switch to English', '切换中文')}" title="${t('Switch to English', '切换中文')}">${t('EN', '中文')}</button>
    <a class="github" href="${repo}" target="_blank" rel="noopener noreferrer">GitHub${icon('external')}</a>
  </nav>
</header>
<main>
<section class="station" aria-label="${t('展台', 'Document camera')}">
  <div id="workspace">
    ${audienceBar}
    <div class="viewbar row">
      <div class="status row" id="demoRow">
        <span class="sample">${icon('book')}${t('示例讲义', '<span>Sample<span class="long-detail"> lesson</span></span>')}</span>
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
        ${btn('stopReview', 'stop', t('停止采集', 'Stop capture'), 'square', true)}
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
        ${btn('curtain', 'curtain', t('暂时遮屏', 'Hide screen'), 'square', true)}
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
      <div id="dropHint">${icon('folder')}${t('松开以打开讲义、图片、视频或两列表格', 'Drop a lesson, PDF, image, video, CSV or TSV')}</div>
      <div id="emptyDesk" hidden>${icon('photo')}<strong>${t('拖入 PDF、课件或图片，也可粘贴截图', 'Drop a PDF, lesson or images, or paste a screenshot')}</strong>${btn('chooseFile', 'folder', t('选择文件', 'Browse files'), 'primary')}</div>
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
    ${btn('trim', 'crop', t('裁剪与旋转', 'Crop and rotate'), 'ghost')}
    <span class="spacer"></span>${btn('single', 'download', t('存图片', 'Save JPG'), 'ghost')}
    ${btn('remove', 'trash', t('删除这一页', 'Delete page'), 'square', true)}
  </div>
</section>
<aside aria-labelledby="pagesTitle">
  <div class="pages-heading"><h2 id="pagesTitle">${t('已存页面', 'Saved pages')}</h2><span id="count">0</span><span id="savedNotice" role="status"></span><div class="spacer"></div><button type="button" id="cardShortcut" class="ghost">${icon('cards')}<span>${t('制卡', 'Cards')}</span></button><button type="button" class="square" id="addSheet" aria-label="${t('添加纸张', 'Add paper')}">${icon('sheet')}<span>${t('纸张', 'Paper')}</span></button>${btn('arrange', 'grid', t('整理', 'Organize'), 'ghost')}${btn('clear', 'trash', t('清空', 'Clear all'), 'square', true)}</div>
  <div id="classTitle" hidden></div>
  <div id="pages">
    <ol id="saved"></ol>
    <button class="page" id="current" type="button" hidden>
      <img alt="">
      <span class="page-caption"><strong></strong><small></small></span>
    </button>
    <div id="firstSheet" hidden>
      <button id="makeCards" title="${t('粘贴表格，生成问答卡', 'Make cards from two columns')} (T)">${icon('cards')}<span>${t('粘贴制卡', 'Make cards')}</span></button>
      <button id="blankStart">${icon('pen')}<span>${t('白纸开讲', 'Blank page')}</span></button>
    </div>
  </div>
  <div id="empty">${icon('stack')}<p>${t('翻页或擦除时，上一张稳定的画面会出现在这里。', 'When you turn a page or wipe the board, the last steady view appears here.')}</p></div>
  <div class="export-footer">
    <div id="hint"><span id="hintLabel"></span><button type="button" id="recoverDemo" hidden>${icon('book')}${t('取回示例页', 'Recover sample pages')}${icon('right')}</button></div>
    <div id="exerciseRow" hidden><button id="tryQuiz" hidden><span class="answer-chip">${icon('question')}</span><span>${t('分步揭晓', '<span class="long-label">Guided </span>quiz')}</span></button>
    <button type="button" id="startRecall" hidden>${icon('recall')}<span>${t('抽题自测', 'Self-test')}</span><small id="recallCount"></small></button></div>
    <div id="viewActions">
      ${btn('sideBySide', 'split', t('两页同屏', 'Compare'), 'border')}
      <button type="button" id="audience" class="border" aria-label="${t('学生屏', 'Student view')}">${icon('audience')}<span>${t('学生屏', '<span class="long-label">Student view</span><span class="short-label">Project</span>')}</span></button>
    </div>
    ${btn('export', 'download', t('导出与分享', 'Export & share'), 'primary')}
  </div>
</aside>
</main>
<div id="toast" role="status" hidden></div>
<div id="deleted" hidden><span id="editNotice" role="status">${t('已删除这一页', 'Page removed')}</span>${btn('restore', 'undo', t('撤销', 'Undo'), 'ghost')}${btn('forgetPage', 'close', t('关闭', 'Dismiss'), 'square', true)}</div>
`;
}

# Data handling and classroom checklist

[English guide](../README.md) · [中文指南](../README.zh-CN.md)

## What stays where

| Action | Data and lifetime |
| --- | --- |
| Open the web app | The site host receives ordinary website requests. A service worker caches a fixed list of app assets under this site’s scope. Local storage can remember the language and light or dark appearance. InkRewind has no analytics SDK, account service or application database. |
| Switch from a sample to your own materials | Edited sample pages stay separate in this tab until you reload, close it, or use End & clear. In Tools, choose Recover sample pages to save a copy or append them explicitly. Opening a quiz and revealing answers alone does not retain a copy. |
| Start camera | Only after the user acts, the browser requests video with audio disabled. An off-screen canvas and in-memory JPEG stills support rewind. The app makes no continuous recording. |
| Import a sheet | A file picker, drop or paste action supplies the image. The browser decodes PNG, JPEG and WebP, adds a white backing and encodes a new JPEG. File names and source metadata stay out of the book. Images are limited to 32 MiB each, at least 16 pixels on each side and a 6∶1 aspect ratio in either direction. The longest edge is capped at 2048 pixels. |
| Make cards | Only a paste, a file you choose or your own typing supplies text. Preview and creation run locally. Titles and both columns are drawn into the sheet. Answers remain in the teacher's lesson. Keep the source table to change the wording later. |
| Self-test | The test uses a separate view of answer boxes. Ratings stay in this test and disappear when the dialog closes. Exporting missed questions selects the complete source pages for practice. Check the other questions and margins as well. |
| Student view | A separate local window starts blank. Set the operating system to extend your display and check name masks before showing a saved page. Markup, reveals and zoom follow that page. A page turn freezes it until you show another. Hiding a frozen screen clears it. Close the student window when finished. Desktop mirroring or screen-sharing software can expose the entire teacher desk. |
| Open a PDF | Choose one unlocked PDF up to 32 MiB. PDF.js receives bytes from this device. A local worker renders the preview and selected pages using packaged resources and system fonts. Only the final raster pages enter the lesson. Missing fonts, unusual scans and unsupported PDF features can change the result. Verify the preview. |
| Save or open a lesson | An [editable lesson](lesson-format.md) contains the title, current page, ordered JPEGs and marks, including revealable answers. It omits rewind frames, original files, pairing information and undo history. Name masks are burned into the images. Strokes that might touch those masks are removed. Opening the file starts with answers covered. A lesson can contain up to 80 pages. Images and previews share 48 MiB on the desk. |
| Organize, crop or remove | Reordering changes the in-memory book. Cropping creates a new raster for this page and keeps the remaining covers. Cropping or removing a page may leave an undo copy in this tab for up to 12 seconds. Dismiss the undo notice or clear the session to discard that option. A camera frame may still be available in rewind. |
| Hide the screen | The curtain covers the app and pauses new frame collection on this desk. A local video is paused. A connected camera remains active and a paired phone may still transmit video. Use Stop to disconnect. The timer never reopens the screen by itself. |
| Open video | A browser object URL refers to the selected local file. Playback is muted. Only rendered frames enter the rewind and export path. The original file is unaffected. |
| Review pages | While the source is running it keeps capturing even in review. Rewind can hold an additional fixed set of frames while you scrub. Stopping the source leaves pages and recent stills available for export. Clearing the page list leaves the rewind strip intact. |
| Annotate | The first edit on a live or rewind frame pins a saved page. Pen, highlighter, arrows and answer boxes live in this tab, with up to 256 marks and 64 undo operations per page. A laser trail lives on a temporary overlay and disappears on release. |
| Hide answers | This is a teaching aid. Selecting an answer can reveal it immediately. Practice export fills all boxes and omits annotations, regardless of the presentation state. Lesson and plain exports show the answers. Unmarked areas, other pages and camera feeds may reveal the same information. |
| Cover names | Each saved page has an independent set of rectangles. The original in memory allows undo. The rectangle is painted over every other mark **before** JPEG or PDF encoding, including in plain, practice and teacher copies. Other frames may still show the same details. |
| Export | Only checked, saved pages enter a new file. The PDF contains rendered images of the chosen edition. A4 sheets may include two or three images and ruled lines. There is no OCR, hidden text, input filename or embedded source video. A download or a target chosen in the system share sheet is outside the app’s control. |
| Share app | Builds a public example URL from the site directory, language and a fixed example fragment (`#demo`, `#quiz`, `#drill` or `#cards`). It never encodes your worksheet, notes or query string. On localhost and in the portable build, this points to the public demo. |
| End & clear | After Stop, confirm this action to discard the lesson and reload the app. The example will reappear. Browsers control memory reclamation, tab restoration and download history. This is not secure erasure. |

Open Classroom tools to check offline readiness. The active service worker checks the app files in its own cache and returns only a yes or no. The browser can clear those files later. Save the lesson separately and bring the single-file edition for a computer you have never used.

The single-file edition contains its interface fonts, code, local PDF worker, character maps and library notices. Its Content Security Policy disallows network connections. Opening an external link is still your choice.

## Optional phone pairing

1. Generate a code away from the projector. The receiving page makes a short-lived invitation. It includes random values in the URL fragment. The phone removes that fragment from its address bar when loading it. Treat the QR, the URL and the comparison digits as private.
2. Only after an explicit action on each side does the app contact the [PeerJS signaling service](https://peerjs.com/client/faq). It can see IP addresses, session identifiers, connection descriptions and candidate metadata. Its availability and data practices are outside this project’s control.
3. The phone first shows a local preview. A data channel carries the invitation check and six-digit comparison. Confirm the digits only on the intended computer. The computer accepts one sender. The phone starts a video call after approval. This comparison helps catch the wrong device. It is not an identity guarantee.
4. Both pages use WebRTC with an empty ICE server list. There is no application media relay or external STUN configuration. Devices must be able to reach each other. Captive portals, browser policies, network isolation and blocked signaling can prevent connections. Use standalone mode where pairing is unsuitable.
5. Disconnect after use. Stop a camera before leaving a device unattended. Keep tabs in the foreground during lessons. A backgrounded phone may suspend video.

## 教室检查单

- 先取得拍摄许可，检查学校对个人设备和外部连接的要求。尽量只拍自己的纸面或白板。
- 先用虚构题目试拍。不要把配对码展示给全班。核对两端数字，确认是自己的设备再接收。
- 导入一份无密码 PDF 最多 32 MiB。课内最多保存 80 页，图像和预览共用 48 MiB。特殊字体或扫描件请先检查预览。
- 制卡时标题和两列内容都绘入讲义，教师课件仍含答案。自测的评分只留到本轮窗口关闭。导出未记住的题会选中整页，别忘了检查同页的其他内容。
- 双屏教学使用系统扩展模式。先把待机窗口移到大屏，再选已存页投放。翻页后大屏仍有旧题，需要时请遮屏或清空学生屏。系统镜像或第三方屏幕共享仍可能显示教师桌面。
- 回看时仍在采集。「清空」只清除已存列表，时间条仍可回看。用完请点「结束 → 下课清除」。
- 从改过的示例转到正式课堂，示例只暂存在本标签。点放大镜搜索「取回示例页」，可单独保存或加入本课。清空本课列表仍可取回示例。刷新、关闭标签或下课清除后无法再取回。
- 「遮答案」可随时揭晓，只适合做题。练习版会重新留白，讲解版和原稿显示答案。姓名、人脸等隐私请用「遮住姓名」，每个版本都会保留这一层。
- 课件保存笔迹和可揭晓的答案。发作业请导出练习版并复查每一页。课件名也不要包含姓名。裁剪或删除后可短暂撤销，撤销副本只留在本标签页。
- 按 H 遮屏暂停采集，但本机相机仍连接，配对手机可能仍在传送画面。需要断开时请点停止采集。
- 遮挡只影响当前已存页。导出前逐张检查所有勾选页。已经下载或分享的文件由你管理。
- 网页版点放大镜，等「已可离线」出现再断网。此提示只核对当时的应用缓存，浏览器之后仍可能清理。课件请另存。
- 需要全程离线时，提前下载单文件版。学校网络不允许配对时，用单文件里的本机摄像头、PDF、课件、图片或视频即可。

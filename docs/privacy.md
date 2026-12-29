# Data handling and classroom checklist

[English guide](../README.md) · [中文指南](../README.zh-CN.md)

## What stays where

| Action | Data and lifetime |
| --- | --- |
| Open the web app | The site host receives ordinary website requests. A service worker caches a fixed list of app assets under this site’s scope. Local storage can remember the language and light or dark appearance. InkRewind has no analytics SDK, account service or application database. |
| Start camera | Only after the user acts, the browser requests video with audio disabled. An off-screen canvas and in-memory JPEG stills support rewind. The app makes no continuous recording. |
| Import a sheet | A file picker, drop or paste action supplies the image. The browser decodes PNG, JPEG and WebP, adds a white backing and encodes a new JPEG. File names and source metadata stay out of the book. Images are limited to 32 MB each, at least 16 pixels on each side and a 6∶1 aspect ratio in either direction. The longest edge is capped at 2048 pixels. |
| Open video | A browser object URL refers to the selected local file. Playback is muted. Only rendered frames enter the rewind and export path. The original file is unaffected. |
| Review pages | While the source is running it keeps capturing even in review. Rewind can hold an additional fixed set of frames while you scrub. Stopping the source leaves pages and recent stills available for export. Clearing the page list leaves the rewind strip intact. |
| Annotate | The first edit on a live or rewind frame pins a saved page. Pen, highlighter, arrows and answer boxes live in this tab, with up to 256 marks and 64 undo operations per page. A laser trail lives on a temporary overlay and disappears on release. |
| Hide answers | This is a teaching aid. Selecting an answer can reveal it immediately. Practice export fills all boxes and omits annotations, regardless of the presentation state. Lesson and plain exports show the answers. Unmarked areas, other pages and camera feeds may reveal the same information. |
| Cover names | Each saved page has an independent set of rectangles. The original in memory allows undo. The rectangle is painted over every other mark **before** JPEG or PDF encoding, including in plain, practice and teacher copies. Other frames may still show the same details. |
| Export | Only checked, saved pages enter a new file. A PDF has one raster image per page. There is no OCR, hidden text, input filename or embedded source video. A download or a target chosen in the system share sheet is outside the app’s control. |
| Share app | Builds a public example URL from the site directory, language and a fixed demo or quiz fragment. It never encodes your worksheet, notes or query string. On localhost and in the portable build, this points to the public demo. |
| End & clear | After Stop, confirm this action to discard the lesson and reload the app. The example will reappear. Browsers control memory reclamation, tab restoration and download history. This is not secure erasure. |

The single-file edition contains its fonts, code and library notices. Its Content Security Policy disallows network connections. Opening an external link is still your choice.

## Optional phone pairing

1. Generate a code away from the projector. The receiving page makes a short-lived invitation. It includes random values in the URL fragment. The phone removes that fragment from its address bar when loading it. Treat the QR, the URL and the comparison digits as private.
2. Only after an explicit action on each side does the app contact the [PeerJS signaling service](https://peerjs.com/client/faq). It can see IP addresses, session identifiers, connection descriptions and candidate metadata. Its availability and data practices are outside this project’s control.
3. The phone first shows a local preview. A data channel carries the invitation check and six-digit comparison. Confirm the digits only on the intended computer. The computer accepts one sender. The phone starts a video call after approval. This comparison helps catch the wrong device. It is not an identity guarantee.
4. Both pages use WebRTC with an empty ICE server list. There is no application media relay or external STUN configuration. Devices must be able to reach each other. Captive portals, browser policies, network isolation and blocked signaling can prevent connections. Use standalone mode where pairing is unsuitable.
5. Disconnect after use. Stop a camera before leaving a device unattended. Keep tabs in the foreground during lessons. A backgrounded phone may suspend video.

## 教室检查单

- 先取得拍摄许可，检查学校对个人设备和外部连接的要求。尽量只拍自己的纸面或白板。
- 先用虚构题目试拍。不要把配对码展示给全班。核对两端数字，确认是自己的设备再接收。
- 回看时仍在采集。「清空」只清除已存列表，时间条仍可回看。用完请点「结束 → 下课清除」。
- 「遮答案」可随时揭晓，只适合做题。练习版会重新留白，讲解版和原稿显示答案。姓名、人脸等隐私请用「遮住姓名」，每个版本都会保留这一层。
- 遮挡只影响当前已存页。导出前逐张检查所有勾选页。已经下载或分享的文件由你管理。
- 需要全程离线时，提前下载单文件版。学校网络不允许配对时，用本机摄像头、图片或本地视频即可。

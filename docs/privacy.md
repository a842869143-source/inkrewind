# Data handling and classroom checklist

[English guide](../README.md) · [中文指南](../README.zh-CN.md)

## What stays where

| Action | Data and lifetime |
| --- | --- |
| Open the web app | The site host receives ordinary website requests. A service worker caches a fixed list of app assets under this site’s scope. Local storage can remember the language and light or dark appearance. InkRewind has no analytics SDK, account service or application database. |
| Start camera | Only after the user acts, the browser requests video with audio disabled. An off-screen canvas and in-memory JPEG stills support rewind. The app makes no continuous recording. |
| Open video | A browser object URL refers to the selected local file. Playback is muted. Only rendered frames enter the rewind and export path. The original file is unaffected. |
| Review pages | While the source is running it keeps capturing even in review. Rewind can hold an additional fixed set of frames while you scrub. Stopping the source leaves pages and recent stills available for export. Clearing the page list leaves the rewind strip intact. |
| Cover names | Each saved page has an independent set of rectangles. The original in memory allows undo. The rectangle is painted into pixels **before** JPEG or PDF encoding. Other frames may still show the same details. |
| Export | Only checked, saved pages enter a new file. A PDF has one raster image per page. There is no OCR, hidden text, input filename or embedded source video. A download or a target chosen in the system share sheet is outside the app’s control. |
| Share app | Builds a clean demo URL from the site directory and language. On localhost and in the portable build, this points to the public demo. |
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
- 遮挡只影响当前已存页。导出前逐张检查所有勾选页。已经下载或分享的文件由你管理。
- 需要全程离线时，提前下载单文件版。学校网络不允许配对时，用本机摄像头或本地视频即可。

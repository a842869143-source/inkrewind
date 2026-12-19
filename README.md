# InkRewind · 拾页

**A document camera with a rewind button.** Turn the page. When someone asks to see the last line again, put it back alongside the live view.

[Try a lesson](https://a842869143-source.github.io/inkrewind/#demo)  ·  [Download the offline HTML](https://github.com/a842869143-source/inkrewind/releases/latest/download/InkRewind.html)  ·  [简体中文](README.zh-CN.md)  ·  [Sample PDF](https://github.com/a842869143-source/inkrewind/releases/latest/download/lesson-en.pdf)

[![The example catches the previous page, shows it beside the current sheet and exports a handout.](docs/assets/rewind.gif)](https://a842869143-source.github.io/inkrewind/#demo)

## Try it in ten seconds

1. Open the [interactive example](https://a842869143-source.github.io/inkrewind/#demo) and choose **Turn page**. The example needs no camera permission.
2. Open the newly saved page. Press **F** and then **B** to compare it with the current page.
3. Return to the live view. Drag **Rewind** to rescue an earlier frame. Save the frames you want.

The demo runs original geometry worksheets through the capture detector. Starting a real lesson switches to a separate page list.

## Teach with what you have

| Setup | How to start |
| --- | --- |
| Old phone, no computer | Open the web app on your phone, tap **Start camera**, prop it securely over paper and write. |
| Projector and phone | Open the web app on the computer. Choose **Pair phone**, scan the temporary QR with your phone, compare the six digits and accept on the computer. Keep both tabs open on the same Wi-Fi. |
| USB document camera or webcam | Choose **Start camera**. If several inputs are available, select one after allowing camera access. |
| School computer without Internet | Copy [InkRewind.html](https://github.com/a842869143-source/inkrewind/releases/latest/download/InkRewind.html) to a USB drive. Open the file in a current desktop browser. No installer. Pairing needs the online version. |
| Existing lesson recording | Choose **Open video**. The video plays locally, muted, at normal speed. Only formats your browser decodes will work. |

Keep the camera still and fill the frame with the sheet or board. Take your hand away and pause for about a second before and after turning or erasing. **Save the last page manually** before you finish. It has no following turn.

### What if the camera misses a page?

InkRewind watches for a steady view followed by the disappearance of much of its writing. It saves the earlier view. A moving camera, faint pencil, a slow partial wipe, repeated layouts or a hand left on the sheet can fool it. **Rewind** holds up to 20 seconds of recent stills, within a memory budget. Review pauses your view while capture continues. This works even with auto-save off.

| Key | Action |
| --- | --- |
| ← / → | Step through saved pages, then return to live |
| F / B | Present, then toggle side by side |
| R / S | Rewind, then save the displayed frame |
| Esc | Leave presentation, zoom or review |

## Send a handout or share the tool

- **Export & share** lets you review the selected pages before creating a PDF or a long JPEG of up to six steps. You can save an individual JPEG, too. The handout has no watermark. A system share sheet appears on supported devices.
- Select a saved page and choose **Cover names**. Draw opaque rectangles over sensitive details. Each export flattens these rectangles into the pixels. Check **every** selected page. The original stays available in this tab until the session is cleared.
- **Share app** produces a link and QR to the sample lesson. It contains no learner work or pairing invitation.

**Export before closing or refreshing.** Pages live in tab memory. Use **Stop → End & clear** on shared computers. A downloaded file stays wherever you saved it.

Local camera and file mode work without an account. The app does not request microphone access or send lesson media to a processing server. Optional pairing contacts [PeerJS Cloud](https://peerjs.com/client/faq) for signaling. It sees connection metadata. Media travels directly between browsers with no relay configured. School network isolation can prevent pairing. Use a USB camera or standalone phone in that case. [Privacy and limits](docs/privacy.md)

## Run from source

Use Node.js 22.18+ or 24 and npm.

```sh
npm ci
npm start
```

Open [localhost:4173/inkrewind/](http://localhost:4173/inkrewind/). `npm run build` produces a static `dist/` site and the self-contained `portable/InkRewind.html`. Serve the site over HTTPS for camera access on another device. A phone cannot use a computer’s localhost URL.

```sh
npm test
npx playwright install chromium
npm run check
```

[How detection works](docs/detection.md)  ·  [Contribute a reproducible example](CONTRIBUTING.md)  ·  [Report a missed page](https://github.com/a842869143-source/inkrewind/issues/new?template=page.yml)  ·  [MIT license](LICENSE)

Please use invented examples when reporting issues. A description of a missed transition is more useful than a photo of student work.

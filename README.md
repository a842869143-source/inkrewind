<p align="center">
  <a href="https://a842869143-source.github.io/inkrewind/?lang=en#demo">
    <picture>
      <source media="(max-width: 600px) and (prefers-color-scheme:dark)" srcset="docs/assets/mobile-en-dark.webp">
      <source media="(max-width: 600px)" srcset="docs/assets/mobile-en.webp">
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-en-dark.webp">
      <img width="100%" src="docs/assets/hero-en.webp" alt="InkRewind · A document camera you can rewind. Open the sample lesson.">
    </picture>
  </a>
</p>

<p align="center">
  One phone. <strong>Two pages at once.</strong>
</p>

<p align="center">
  <a href="https://a842869143-source.github.io/inkrewind/?lang=en#demo"><picture><source media="(max-width: 840px)" srcset="docs/assets/demo-en-mini.svg"><img src="docs/assets/demo-en.svg" alt="Try the demo"></picture></a><a
  href="https://github.com/a842869143-source/inkrewind/releases/latest/download/InkRewind.html"><picture><source media="(max-width: 840px)" srcset="docs/assets/offline-en-mini.svg"><img src="docs/assets/offline-en.svg" alt="Offline HTML"></picture></a><a
  href="README.zh-CN.md"><picture><source media="(max-width: 840px)" srcset="docs/assets/lang-en-mini.svg"><img src="docs/assets/lang-en.svg" alt="简体中文"></picture></a>
</p>

<p align="center">
  <a href="https://a842869143-source.github.io/inkrewind/?lang=en#demo">
    <picture>
      <source media="(max-width: 600px) and (prefers-reduced-motion: reduce)" srcset="docs/assets/phone-compare-en.png">
      <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/compare-en.png">
      <source media="(max-width: 600px)" type="image/webp" srcset="docs/assets/touch-en.webp">
      <source media="(max-width: 600px)" srcset="docs/assets/touch-en.gif">
      <source media="(min-width: 601px)" type="image/webp" srcset="docs/assets/rewind.webp">
      <img width="100%" src="docs/assets/rewind.gif" alt="The 3–4–5 triangle stays on screen beside a new problem about a shortcut through a park. Try the two steps in your browser.">
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://github.com/a842869143-source/inkrewind/releases/latest/download/InkRewind-en.mp4">15 s video</a>&nbsp; ·
  <a href="https://github.com/a842869143-source/inkrewind/releases/latest/download/lesson-en.pdf">PDF</a>&nbsp; ·
  <a href="https://github.com/a842869143-source/inkrewind/releases/latest/download/steps-en.jpg">Long JPG</a>
</p>

In the [sample lesson](https://a842869143-source.github.io/inkrewind/?lang=en#demo), click **Turn page**, then **Side by side**. InkRewind puts the 3–4–5 triangle beside the new park problem. The demo needs no camera permission.

## Bring it to class

**Phone as a document camera.** Open [InkRewind](https://a842869143-source.github.io/inkrewind/?lang=en#demo), tap **Start camera** and steady the phone over your paper. A webcam or USB document camera works on a computer, too.

**Phone and projector.** Connect both devices to the same Wi-Fi. Choose **Pair phone** on the computer. Scan its private code with your phone. Check that the six digits match before accepting, then keep both tabs open.

**Offline.** Save [InkRewind.html](https://github.com/a842869143-source/inkrewind/releases/latest/download/InkRewind.html) on a USB drive. Open it in a current desktop browser to use a local camera or **Open video**. Phone pairing requires the web edition.

<p align="center">
  <a href="https://a842869143-source.github.io/inkrewind/?lang=en#demo">
    <picture>
      <source media="(max-width: 600px)" srcset="docs/assets/phone-cover-en.png">
      <img width="100%" src="docs/assets/cover-en.png" alt="Three pages exported from the sample lesson. Scan the QR code or tap to try InkRewind on your phone.">
    </picture>
  </a>
</p>

Share this [demo card](docs/assets/cover-en.png) with a colleague. The code opens the public lesson without classroom images or pairing details.

## Keep the steps that matter

1. **Before a turn or wipe**, move your hand away. Pause for a second before and after. InkRewind looks for writing that disappears between steady views and saves the earlier one.
2. **Missed a step?** Hover to preview the last few seconds. Drag back and choose **Save this frame**. Rewind holds up to 20 seconds of stills while the camera keeps running.
3. **Save the last page manually.** Select a thumbnail to **Cover names**. Check each page, then use **Export & share** for a watermark-free PDF or a long JPG of up to six pages.

**Export before you refresh, change language or close the tab.** Pages live in tab memory. On a shared computer, finish with **Stop → End & clear**.

<details>
<summary><strong>Projector shortcuts</strong></summary>

| Keys | Action |
| --- | --- |
| <kbd>←</kbd> <kbd>→</kbd> | Step through saved pages and back to live |
| <kbd>F</kbd> <kbd>B</kbd> | Enter presentation, then toggle side by side |
| <kbd>R</kbd> <kbd>S</kbd> | Rewind, then save the frame |
| <kbd>Esc</kbd> | Leave presentation, zoom or review |

</details>

<details>
<summary><strong>What can the camera miss?</strong></summary>

Faint pencil, repeated layouts, a partial wipe or a moving camera can fool the detector. Fill the view with the paper or board. Dense images can shorten the rewind window. Rewind works with auto-save off.

**Open video** plays a local recording muted, at normal speed. File support depends on the browser.

</details>

<details>
<summary><strong>Privacy, pairing and classroom networks</strong></summary>

Local camera and video processing run in your browser. InkRewind requests no microphone access. Masks are flattened into exported pixels. The originals remain in session memory until cleared.

Optional pairing uses [PeerJS Cloud](https://peerjs.com/client/faq) for signaling. It sees connection metadata, including IP addresses. Video travels directly between browsers, with no media relay configured. School Wi-Fi isolation can block pairing. Try a standalone phone or USB camera in that case. [Data handling and limits](docs/privacy.md)

</details>

<details>
<summary><strong>How do the sample pages work?</strong></summary>

The demo uses the live detector and keeps separate pages. For a different comparison, select an older thumbnail before choosing **Side by side**. **Current view** returns to the example. Save that view first to include it in exports.

The moon button switches the workspace theme. The lesson and exported pages keep their original colors.

</details>

## Which frame does InkRewind save?

<p align="center">
  <a href="docs/detection.md">
    <picture>
      <source media="(max-width: 600px)" srcset="docs/assets/phone-board-en.webp">
      <img width="100%" src="docs/assets/board-en.webp" alt="Write x² = 9, add x = ±3, then erase the board. The saved frame contains both lines.">
    </picture>
  </a>
</p>

The [detector](src/detector.ts) compares two steady views as 160 × 100 thumbnails in your browser. Adding the answer leaves the question intact. Erasing the board removes enough of the original marks to trigger a save of the **last steady frame before the wipe**. [See the rules and their limits](docs/detection.md).

## Run locally

Use npm with Node.js 22.18+ or 24.

```sh
npm ci
npm start
```

Open [localhost:4173/inkrewind/](http://localhost:4173/inkrewind/). Running `npm run build` produces the static `dist/` site and the self-contained `portable/InkRewind.html`. Serve over HTTPS for camera access on another device.

[Contribute and test](CONTRIBUTING.md) · [Report a missed page](https://github.com/a842869143-source/inkrewind/issues/new?template=page.yml) · [MIT license](LICENSE)

Please recreate problems with invented examples. Keep student work and private pairing codes out of issues.

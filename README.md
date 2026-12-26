<p align="center">
  <a href="https://a842869143-source.github.io/inkrewind/#demo">
    <picture>
      <source media="(max-width: 600px)" srcset="docs/assets/mobile-en.webp">
      <img width="100%" src="docs/assets/hero-en.webp" alt="InkRewind · A document camera with a rewind button. Try the interactive lesson.">
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://a842869143-source.github.io/inkrewind/#demo"><strong>Live demo</strong></a> &nbsp;·&nbsp;
  <a href="https://github.com/a842869143-source/inkrewind/releases/latest/download/InkRewind.html">Offline HTML</a> &nbsp;·&nbsp;
  <a href="README.zh-CN.md">中文</a>
</p>

<p align="center">
  <strong>Use your phone as a document camera.</strong><br>
  Show the last page beside the live view, then send the class a PDF.
</p>

<p align="center">
  <a href="https://a842869143-source.github.io/inkrewind/#demo">
    <picture>
      <source media="(max-width: 600px) and (prefers-reduced-motion: reduce)" srcset="docs/assets/phone-compare-en.png">
      <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/compare-en.png">
      <source media="(max-width: 600px)" srcset="docs/assets/touch-en.gif">
      <img width="100%" src="docs/assets/rewind.gif" alt="InkRewind saves a worked triangle example when the sheet turns. Side by side brings it back next to the new problem.">
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://github.com/a842869143-source/inkrewind/releases/latest/download/InkRewind-en.mp4">15s video</a> &nbsp;·&nbsp;
  <a href="https://github.com/a842869143-source/inkrewind/releases/latest/download/lesson-en.pdf">PDF</a> &nbsp;·&nbsp;
  <a href="https://github.com/a842869143-source/inkrewind/releases/latest/download/steps-en.jpg">Long JPG</a>
</p>

## Try it in two clicks

Open the [sample lesson](https://a842869143-source.github.io/inkrewind/#demo). Choose **Turn page**, then **Side by side**. The 3–4–5 triangle comes back next to the park problem. Select an older thumbnail first to compare a different page.

The demo uses the same detector as a live lesson. It needs no camera permission and keeps its own set of pages. The **Current view** thumbnail in the demo brings you back to the example and is excluded from exports until saved.

Hover over the timeline to preview a moment, or drag to inspect it. The moon button switches to a dark workspace without changing the colors of your lesson or exported pages.

## Bring it to class

<p align="center">
  <a href="https://a842869143-source.github.io/inkrewind/#demo"><img width="100%" src="docs/assets/cover-en.png" alt="Scan or tap to try the sample lesson on a phone. The demo needs no sign-in or camera permission."></a>
</p>

**One phone** · Open [InkRewind](https://a842869143-source.github.io/inkrewind/#demo), tap **Start camera** and steady the phone above your paper. A USB document camera or webcam works on a computer, too.

**Phone and projector** · Put both devices on the same Wi-Fi. On the computer, choose **Pair phone**. Scan the private code with your phone. Check that all six digits match before accepting. Keep both tabs open.

**No internet** · Save [InkRewind.html](https://github.com/a842869143-source/inkrewind/releases/latest/download/InkRewind.html) on a USB drive and open it in a current desktop browser. The single file supports a local camera and **Open video**. Use the web edition for phone pairing.

To show a colleague, share the [demo card](docs/assets/cover-en.png) above. It opens the example without any classroom pages or pairing details.

## Keep the steps that matter

1. **Before a turn or wipe**, move your hand away and hold still for a second. Pause again afterward. InkRewind looks for writing that disappears between two steady views.
2. **If it misses a step**, drag the strip back and choose **Save this frame**. The strip holds up to 20 seconds of stills. A running camera keeps capturing as you look back.
3. **Save the final page manually.** Select a thumbnail and use **Cover names** to hide private details. Check every page, then choose **Export & share** for a PDF or a long JPG of up to six pages. Both are watermark-free.

**Export before refreshing, switching languages or closing the tab.** Pages live in tab memory. On shared computers, finish with **Stop → End & clear**.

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

**Open video** plays a local recording muted, at normal speed. File support depends on the browser. [How detection works](docs/detection.md)

</details>

<details>
<summary><strong>Privacy, pairing and classroom networks</strong></summary>

Local camera and video processing run in your browser. InkRewind requests no microphone access. Masks are flattened into exported pixels. The originals remain in session memory until cleared.

Optional pairing uses [PeerJS Cloud](https://peerjs.com/client/faq) for signaling. It sees connection metadata, including IP addresses. Video travels directly between browsers, with no media relay configured. School Wi-Fi isolation can block pairing. Try a standalone phone or USB camera in that case. [Data handling and limits](docs/privacy.md)

</details>

## Run locally

Use Node.js 22.18+ or 24 and npm.

```sh
npm ci
npm start
```

Open [localhost:4173/inkrewind/](http://localhost:4173/inkrewind/). Running `npm run build` produces the static `dist/` site and the self-contained `portable/InkRewind.html`. Serve over HTTPS for camera access on another device.

[Contribute and test](CONTRIBUTING.md) · [Report a missed page](https://github.com/a842869143-source/inkrewind/issues/new?template=page.yml) · [MIT license](LICENSE)

Please recreate problems with invented examples. Keep student work and private pairing codes out of issues.

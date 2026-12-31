# Contributing to InkRewind

A small failed example helps more than a large recording. English and Chinese reports are welcome.

- For a [missed or extra page](https://github.com/a842869143-source/inkrewind/issues/new?template=page.yml), describe the sheet, lighting, device, timing and expected result. Please recreate failures with invented writing. Do not upload classroom material, QR codes, invitations or private addresses.
- For [camera or pairing problems](https://github.com/a842869143-source/inkrewind/issues/new?template=device.yml), note the browser and whether a standalone camera works on each device.
- For [lessons and PDFs](https://github.com/a842869143-source/inkrewind/issues/new?template=lesson.yml), give the edition, page range, screen size and steps that fail with the public geometry exercise. Keep original classroom files private.
- For wording or translations, include which button, screen size and task were unclear.

## Develop

Use Node.js 22.18+ or 24. Run `npm ci`, then `npm start`. Rebuild after changes. The preview server binds only to loopback. For phone pairing use two reachable browsers over HTTPS. Avoid placing test invitations in logs.

```sh
npm test
npx playwright install chromium
npm run check
```

To use installed Chrome on Windows, set `$env:BROWSER_CHANNEL='chrome'` before running `npm run check` in PowerShell. Use `msedge` for installed Edge. If 4173 is occupied, set `$env:PORT='4368'` as well. The tests use a fake camera and a local WebSocket signaling substitute. They never need a physical camera. Test outputs are ignored by Git.

`npm run check` type-checks the project, runs unit tests, builds both editions, verifies the generated files and runs browser tests. Run `npm run verify` by itself to check an existing build. It checks the offline asset list, generated chunks, embedded resources, notices and the portable script hash. Do not commit `dist/`, `portable/` or personal classroom files.

## Where to start

- Detection thresholds and failure cases belong in [src/detector.ts](src/detector.ts) and [tests/detector.test.ts](tests/detector.test.ts). Add a failing fixture before tuning the detector. Keep the old cases passing.
- Pairing is isolated in [src/phone.ts](src/phone.ts). Keep transmission behind explicit approval.
- The app entry point is [src/main.ts](src/main.ts). Widgets and styles live in [src/studio.ts](src/studio.ts) and [public/studio.css](public/studio.css). Check a phone width and a projector size in both languages.
- Page annotations and their undo history live in [src/marks.ts](src/marks.ts). Use [src/paint.ts](src/paint.ts) to render the same coordinates on screen and in exports. Keep transient laser trails off the camera and page canvases.
- Check [tests/browser/teaching.spec.ts](tests/browser/teaching.spec.ts) for synthetic image fixtures, practice sheets, privacy masks and the offline copy.
- [PDF import](src/pdf.ts) renders selected pages locally. Resources and third-party notices are assembled in [scripts/pdf-assets.mjs](scripts/pdf-assets.mjs). Test the USB edition offline as well as the web app.
- The [editable lesson format](docs/lesson-format.md) is implemented in [src/lesson.ts](src/lesson.ts). Test saving, reopening, re-editing and corrupt or cancelled imports. Keep name masks permanent and answer covers editable.
- [Page order](src/arrange.ts), [crop geometry](src/framing.ts) and [screen controls](src/curtain.ts) have separate modules. Preserve the positions of masks on rotations and never reopen the projector screen on a timer.
- The [table parser](src/card-pairs.ts) respects quoted multiline cells. Keep pasted text and imported tables out of storage. Check [card creation](tests/browser/cards.spec.ts) for atomic cancellation and preview tests.
- The [self-test queue](src/recall-queue.ts) reads existing answer boxes. Try [one question at a time](tests/browser/recall.spec.ts) and check that reviews never change the teacher’s reveals or undo history.
- [Student view](src/audience.ts) renders one explicitly chosen saved page. Test changes in [two windows](tests/browser/audience.spec.ts), including rapid navigation, hidden names, blocked popups and clearing the lesson.
- [Paper](src/paper.ts), [geometry](src/geometry.ts) and [copies](src/copy-page.ts) reuse the editable lesson format. Reopen a file to check the actual marks.
- Export behavior lives in [src/output.ts](src/output.ts). [A4 layout](src/handouts.ts) uses the same page plan for preview and export. Check the actual exported pixels and PDF image objects when changing privacy masks.
- A build produces the static web app and the portable HTML. Always test both. Keep external assets and telemetry out of the default path.

In a pull request, describe the user-visible change, reproducible steps, and any real-device limitations. Only include synthetic examples that you have permission to distribute.

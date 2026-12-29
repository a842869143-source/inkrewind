# Contributing to InkRewind

A small failed example helps more than a large recording. English and Chinese reports are welcome.

- For a [missed or extra page](https://github.com/a842869143-source/inkrewind/issues/new?template=page.yml), describe the sheet, lighting, device, timing and expected result. Please recreate failures with invented writing. Do not upload classroom material, QR codes, invitations or private addresses.
- For [camera or pairing problems](https://github.com/a842869143-source/inkrewind/issues/new?template=device.yml), note the browser and whether a standalone camera works on each device.
- For wording or translations, include which button, screen size and task were unclear.

## Develop

Use Node.js 22.18+ or 24. Run `npm ci`, then `npm start`. Rebuild after changes. The preview server binds only to loopback. For phone pairing use two reachable browsers over HTTPS. Avoid placing test invitations in logs.

```sh
npm test
npx playwright install chromium
npm run check
```

To use installed Chrome on Windows, set `$env:BROWSER_CHANNEL='chrome'` before running `npm run check` in PowerShell. Use `msedge` for installed Edge. If 4173 is occupied, set `$env:PORT='4368'` as well. The tests use a fake camera and a local WebSocket signaling substitute. They never need a physical camera. Test outputs are ignored by Git.

## Where to start

- Detection thresholds and failure cases belong in [src/detector.ts](src/detector.ts) and [tests/detector.test.ts](tests/detector.test.ts). Add a failing fixture before tuning the detector. Keep the old cases passing.
- Pairing is isolated in [src/phone.ts](src/phone.ts). Keep transmission behind explicit approval.
- The app entry point is [src/main.ts](src/main.ts). Widgets and styles live in [src/studio.ts](src/studio.ts) and [public/studio.css](public/studio.css). Check a phone width and a projector size in both languages.
- Page annotations and their undo history live in [src/marks.ts](src/marks.ts). Use [src/paint.ts](src/paint.ts) to render the same coordinates on screen and in exports. Keep transient laser trails off the camera and page canvases.
- Check [tests/browser/teaching.spec.ts](tests/browser/teaching.spec.ts) for synthetic image fixtures, practice sheets, privacy masks and the offline copy.
- Export behavior lives in [src/output.ts](src/output.ts). Check the actual exported pixels when changing privacy masks.
- A build produces the static web app and the portable HTML. Always test both. Keep external assets and telemetry out of the default path.

In a pull request, describe the user-visible change, reproducible steps, and any real-device limitations. Only include synthetic examples that you have permission to distribute.

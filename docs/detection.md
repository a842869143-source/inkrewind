# What counts as a page turn?

The task is to preserve the last usable **earlier** still. A moving sheet is a poor time to take a picture. InkRewind keeps the latest settled frame and waits for evidence that the writing has gone away.

## Data path

1. The camera or local video draws to a canvas, longest side up to 1,600 pixels. The app requests stills roughly every 255 ms and skips a sample if the last image is still encoding. A live preview can update more frequently.
2. [Capture](../src/capture.ts) makes an aligned JPEG and 160 × 100 grayscale thumbnail. [PageDetector](../src/detector.ts) compares the small image with an anchor. More than 1.2% of pixels changing by over 30 gray levels starts a new candidate. The current rule needs three samples spanning at least 460 ms.
3. The detector checks brightness differences over 8 × 8 tiles after removing the median change. A large local shift suggests a sleeve or shadow. An obstructed scene can eventually rebaseline without archiving.
4. Contrast edges stand in for writing of either polarity. Match them within a one-pixel neighborhood. If over 43% of earlier edges disappear and the missing count exceeds 0.4% of thumbnail area, the previous settled JPEG is offered for saving.
5. Adding strokes usually keeps the old edges. The earlier frame is replaced as the writing settles. Manual save and rewind remain independent of the heuristic.

These are tunable heuristics, not measured accuracy on representative classrooms. No face removal, OCR, model weights or video uploads are involved. The example uses generated pages, a turn transition and synthetic timestamps through the same detector.

## Working limits

- The rolling strip evicts the oldest entries at 20 seconds or an estimated 16 MiB. Scrubbing pins a snapshot of that window until you return. Large or noisy images shorten the window.
- Each page list accepts up to 80 pages or an estimated 48 MiB of compressed frames and thumbnails. Hitting a limit turns off auto-save. Export, clear and re-enable it. These bounds do not cap total browser memory. Decoders, canvases and PDFs require additional space.
- A long JPEG accepts 1 to 6 checked pages. Its width scales down to fit the combined height. Prefer PDF for detailed pages.
- The last sheet needs manual capture. A static hand can become the baseline. Gradual erasure can lose an intermediate step. Sparse strokes, identical worksheets and camera movement can cause false negatives or false positives. Point the camera at one writing surface, leave margins small and pause before transitions.

## Reproduction

Run `npm test` for white paper, dark board, jitter, occlusion, a partial writing sequence, a short pause and buffer eviction. The browser suite also generates a short local WebM with a moving occluder, an extra line and a turn. The test checks for ink in the final line, since simply counting one saved page would have missed an earlier regression.

A useful field test uses three invented sheets on a fixed stand. Add a line, pause, flip. Wait, partially cover the second page, then remove the cover and flip again. Manually save the third page. Compare the resulting handout with the originals. Report misses, false saves, and whether rewind was enough to recover them. Please keep learner data out of public issues.

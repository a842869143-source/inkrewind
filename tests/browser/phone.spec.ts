import { test, expect, type WebSocketRoute } from '@playwright/test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';

test('phone needs a matching code and computer approval before sending real WebRTC video', async ({
  page,
  context,
}) => {
  // Replace only the third-party signaling server. Both peer connections,
  // QR encoding/decoding, data channel and video tracks run in Chromium.
  const peers = new Map<string, WebSocketRoute>();
  const kinds: string[] = [];
  await context.routeWebSocket('wss://0.peerjs.com/**', (socket) => {
    const id = new URL(socket.url()).searchParams.get('id')!;
    peers.set(id, socket);
    socket.onMessage((raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'HEARTBEAT') return;
      if (msg.type === 'OFFER') kinds.push(msg.payload.type);
      peers.get(msg.dst)?.send(JSON.stringify({ ...msg, src: id }));
    });
    socket.onClose(() => {
      peers.delete(id);
    });
    socket.send(JSON.stringify({ type: 'OPEN' }));
  });
  await page.goto('./');
  await page.locator('#pair').click();
  await expect(page.locator('#openCode')).toBeVisible({ timeout: 2000 });
  expect(peers.size).toBe(0);
  await page.locator('#openCode').click();
  await expect(page.locator('#pairCode canvas')).toBeVisible();
  const qr = PNG.sync.read(await page.locator('#pairCode canvas').screenshot());
  const url = jsQR(new Uint8ClampedArray(qr.data), qr.width, qr.height)!.data;
  expect(url).toContain('/inkrewind/#pair=');
  const sender = await context.newPage();
  await sender.setViewportSize({ width: 380, height: 780 });
  await sender.goto(url);
  await sender.locator('#connect').click();
  await expect(page.locator('#hostPin')).toHaveText(/^[0-9]{6}$/, { timeout: 10000 });
  await expect(sender.locator('#phonePin')).toHaveText(await page.locator('#hostPin').innerText());
  expect(kinds).toEqual(['data']);
  await page.locator('#approve').click();
  await expect(page.locator('#liveName')).toHaveText('Phone', { timeout: 9000 });
  expect(kinds).toEqual(['data', 'media']);
  await expect
    .poll(() => page.locator('#video').evaluate((v: HTMLVideoElement) => v.videoWidth))
    .toBeGreaterThan(0);
  await sender.locator('#shutter').click();
  await expect(page.locator('#pages li')).toHaveCount(1);
  await sender.locator('#disconnect').click();
  await expect(page.locator('#liveName')).toHaveText('Stopped');
  await expect(sender.locator('#preview')).toHaveJSProperty('srcObject', null);
});

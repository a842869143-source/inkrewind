import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve('dist');
const policy = (await readFile('public/index.html', 'utf8')).match(
  /Content-Security-Policy" content="([^"]+)/,
)[1];
const mime = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  webmanifest: 'application/manifest+json',
  png: 'image/png',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  txt: 'text/plain',
};
const port = Number(process.env.PORT || 4173);
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/') {
      res.writeHead(302, { Location: '/inkrewind/' });
      res.end();
      return;
    }
    const filename = url.pathname.replace(/^\/inkrewind\//, '') || 'index.html';
    if (!/^[\w.-]+$/.test(filename) || filename.startsWith('..')) throw Error();
    const data = await readFile(path.join(root, filename));
    res.writeHead(200, {
      'Content-Type': mime[filename.split('.').at(-1)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': policy,
    });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}).listen(port, '127.0.0.1', () =>
  console.log('InkRewind → http://127.0.0.1:' + port + '/inkrewind/'),
);

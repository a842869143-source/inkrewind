// A USB-friendly copy for school computers: no server, CDN or install.
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

export async function portable(define) {
  const read = (file) => readFile('dist/' + file, 'utf8');
  const uri = async (file, mime) =>
    'data:' + mime + ';base64,' + (await readFile('dist/' + file)).toString('base64');
  const icon = await uri('icon.svg', 'image/svg+xml');
  const cat = await uri('ink-cat.webp', 'image/webp');
  const js = await build({
    define,
    entryPoints: ['src/main.ts'],
    bundle: true,
    format: 'iife',
    minify: true,
    write: false,
    legalComments: 'none',
    target: ['chrome100', 'safari16', 'firefox106'],
  });
  const source = js.outputFiles[0].text
    .replaceAll('./icon.svg', icon)
    .replaceAll('./ink-cat.webp', cat)
    .trim();
  if (/<\/script/i.test(source)) throw new Error('Unsafe inline script boundary');
  const hash = createHash('sha256').update(source).digest('base64');
  const css = (await read('studio.css'))
    .replaceAll('./fraunces.woff2', await uri('fraunces.woff2', 'font/woff2'))
    .replaceAll('./jakarta.woff2', await uri('jakarta.woff2', 'font/woff2'))
    .replaceAll('./kalam.woff2', await uri('kalam.woff2', 'font/woff2'));
  const policy =
    "default-src 'none'; script-src 'sha256-" +
    hash +
    "' 'wasm-unsafe-eval'; worker-src blob:; base-uri 'none'; object-src 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src blob:; connect-src 'none'";
  const notices = (await read('notices.txt')).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  const html = (await read('index.html'))
    .replace(
      /(<meta http-equiv="Content-Security-Policy" content=")[^"]+"/,
      (_, start) => start + policy + '"',
    )
    .replace('./icon.svg', icon)
    .replace(/<link rel="manifest"[^>]+>/, '')
    .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + css + '</style>')
    .replace(/<script type="module"[^>]*><\/script>/, '')
    .replace(
      '</body>',
      () => '<pre id="notices" hidden>' + notices + '</pre><script>' + source + '</script></body>',
    );
  await mkdir('portable', { recursive: true });
  await writeFile('portable/InkRewind.html', html);
  console.log('Portable HTML ' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB');
}

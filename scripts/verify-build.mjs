// Read only the shipping artifacts. No server, browser or package imports required.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
const files = new Map();
let webBytes = 0;
for (const file of await readdir(dist, { withFileTypes: true })) {
  assert(file.isFile(), 'Unexpected directory or link in dist: ' + file.name);
  const data = await readFile(new URL(file.name, dist));
  assert(data.length || file.name === '.nojekyll', 'Empty asset: ' + file.name);
  files.set(file.name, data);
  webBytes += data.length;
}
function text(name) {
  requireAsset(name);
  return files.get(name).toString('utf8');
}
function requireAsset(name) {
  assert(files.has(name), 'Missing build asset: ' + name);
}

// Match the generated header without executing the service worker.
const sw = text('sw.js');
const header = /^const version="([0-9a-f]+)", assets=(\[[^\n]+\]);\r?\n/.exec(sw);
assert(header, 'Missing service worker manifest');
const assets = [...files.keys()].filter((n) => n !== 'sw.js').sort();
const cached = assets.filter((n) => n !== '.nojekyll' && n !== 'preview.png');
assert.deepEqual(JSON.parse(header[2]).sort(), cached, 'Offline cache and dist disagree');
const version = createHash('sha256').update(sw.slice(header[0].length));
for (const name of assets) version.update(name).update(files.get(name));
assert.equal(version.digest('hex').slice(0, 12), header[1], 'Stale service worker version');

// Both static and lazy esbuild imports use a quoted relative chunk name.
const index = text('index.html');
assert.match(index, /<script\b[^>]*\bsrc="\.\/app\.js"/);
for (const name of ['.nojekyll', 'preview.png', 'ink-cat.webp']) requireAsset(name);
for (const [, name] of index.matchAll(/(?:src|href)="\.\/([^"]+)"/g)) requireAsset(name);
for (const { src } of JSON.parse(text('app.webmanifest')).icons)
  requireAsset(src.replace(/^\.\//, ''));
const reachable = new Set(['app.js']);
for (const entry of reachable) {
  for (const [, name] of text(entry).matchAll(/["']\.\/(chunk-[\w-]+\.js)["']/g)) {
    assert(files.has(name), entry + ' references missing ' + name);
    reachable.add(name);
  }
}
for (const name of cached) {
  if (name.endsWith('.js')) assert(reachable.has(name), 'Unreferenced bundle: ' + name);
}

// Only inspect markup outside the bundle. The app itself contains HTML templates
// and links to the repository, neither of which is a USB runtime dependency.
const html = await readFile(new URL('../portable/InkRewind.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
assert.equal(scripts.length, 1, 'Expected a single inline script');
const [[tag, attributes, source]] = scripts;
assert(source.trim() && !/\bsrc\s*=/i.test(attributes), 'Portable script must be inline');
const markup = html.replace(tag, '');
assert.doesNotMatch(markup, /<link\b[^>]*(?:stylesheet|modulepreload)/i);
const css = markup.match(/<style>([\s\S]*?)<\/style>/i)?.[1];
assert(css?.trim(), 'Missing portable stylesheet');
assert.doesNotMatch(css, /@import\b/i);
for (const [, url] of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) {
  assert(url.startsWith('data:'), 'Non-embedded CSS resource: ' + url.slice(0, 80));
}
for (const [, name] of text('studio.css').matchAll(/url\(['"]?\.\/([^'")]+\.woff2)/g)) {
  const data = files.get(name);
  assert(data && css.includes(data.toString('base64')), 'Missing or stale portable font: ' + name);
}
const policy = markup.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/i)?.[1];
assert(policy, 'Missing portable Content Security Policy');
const directives = new Map(
  policy
    .split(';')
    .filter(Boolean)
    .map((part) => {
      const [name, ...values] = part.trim().split(/\s+/);
      return [name, values.sort()];
    }),
);
const hash = createHash('sha256').update(source).digest('base64');
assert.deepEqual(
  directives.get('script-src'),
  ["'sha256-" + hash + "'", "'wasm-unsafe-eval'"],
  'Portable inline script hash or script sources do not match',
);
assert.deepEqual(directives.get('worker-src'), ['blob:']);
assert.deepEqual(directives.get('style-src'), ["'unsafe-inline'"]);
assert.deepEqual(directives.get('font-src'), ['data:']);
for (const name of ['default-src', 'connect-src']) {
  assert.deepEqual(directives.get(name), ["'none'"], name + ' must disallow network access');
}

const notices = text('notices.txt');
for (const name of [
  '@fontsource/kalam',
  '@fontsource-variable/fraunces',
  '@fontsource-variable/plus-jakarta-sans',
  'pdfjs-dist',
  'pdfjs-dist/cmaps/LICENSE',
  'pdfjs-dist/standard_fonts/LICENSE_FOXIT',
  'pdfjs-dist/wasm/LICENSE_JBIG2',
  'pdfjs-dist/wasm/LICENSE_OPENJPEG',
  'pdfjs-dist/wasm/LICENSE_PDFJS_JBIG2',
  'pdfjs-dist/wasm/LICENSE_PDFJS_OPENJPEG',
]) {
  const section = notices.split('----- ' + name + ' ')[1]?.split('\n----- ')[0];
  assert(
    section && /copyright|license/i.test(section.slice(section.indexOf('\n'))),
    'Missing license: ' + name,
  );
}
const escaped = notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
assert(markup.includes(escaped), 'Portable license text differs from the web build');

const size = (n) => Math.round(n / 1024) + ' KiB';
console.log(
  `Verified ${header[1]} · ${cached.length} offline assets · ${reachable.size - 1} chunks` +
    ` · Web ${size(webBytes)} · USB ${size(Buffer.byteLength(html))}`,
);

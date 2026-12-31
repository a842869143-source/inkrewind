import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { portable } from './portable.mjs';
import { pdfAssets, pdfNotices } from './pdf-assets.mjs';
import { copyFile, readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { basename, resolve } from 'node:path';

const dest = 'dist/';
await mkdir(dest, { recursive: true });
const define = await pdfAssets();
const result = await build({
  define: { ...define, __WEB__: 'true' },
  entryPoints: { app: 'src/main.ts' },
  bundle: true,
  outdir: dest,
  format: 'esm',
  splitting: true,
  chunkNames: 'chunk-[hash]',
  minify: true,
  metafile: true,
  target: ['chrome100', 'safari16', 'firefox106'],
  legalComments: 'inline',
  logLevel: 'info',
});
const assets = Object.keys(result.metafile.outputs).map((x) => basename(x));
const sheets = [
  'studio.css',
  'lessons.css',
  'arrange.css',
  'paper.css',
  'geometry.css',
  'recall.css',
  'handouts.css',
  'cards.css',
  'desk.css',
];
for (const file of await readdir('public')) {
  if (sheets.includes(file)) continue;
  await copyFile('public/' + file, dest + file);
  assets.push(file);
}
const css = await Promise.all(sheets.map((name) => readFile('public/' + name, 'utf8')));
await writeFile(dest + 'studio.css', css.join('\n'));
assets.push('studio.css');
for (const [file, pkg] of Object.entries({
  'fraunces.woff2': '@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2',
  'jakarta.woff2':
    '@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2',
  'kalam.woff2': '@fontsource/kalam/files/kalam-latin-400-normal.woff2',
})) {
  await copyFile('node_modules/' + pkg, dest + file);
  assets.push(file);
}
const modules = new Set([
  '@fontsource/kalam',
  '@fontsource-variable/plus-jakarta-sans',
  '@fontsource-variable/fraunces',
]);
for (const s of Object.keys(result.metafile.inputs)) {
  const m = s.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/);
  if (m) modules.add(m[1]);
}
let notices = await readFile('LICENSE', 'utf-8');
for (const name of Array.from(modules).sort()) {
  const folder = resolve('node_modules', name);
  const file = (await readdir(folder)).find((n) => /^(licen[sc]e|ofl|copyright)(\..+)?$/i.test(n));
  const pkg = JSON.parse(await readFile(folder + '/package.json', 'utf8'));
  if (name === 'qrcode-generator' && !file) {
    const mit = await readFile('LICENSE', 'utf8');
    notices +=
      '\n\n----- ' +
      name +
      ' ' +
      pkg.version +
      ' -----\n' +
      mit.replace('2026 a842869143-source', '2009 Kazuhiko Arase');
    continue;
  }
  if (!file) throw new Error('Missing license in ' + name);
  notices +=
    '\n\n----- ' +
    name +
    ' ' +
    pkg.version +
    ' -----\n' +
    (await readFile(folder + '/' + file, 'utf8'));
}
await writeFile(dest + 'notices.txt', notices + (await pdfNotices()));
assets.push('notices.txt');
const sw = await readFile('src/offline.js', 'utf8');
const hash = createHash('sha256').update(sw);
for (const name of assets.sort()) hash.update(name).update(await readFile(dest + name));
const version = hash.digest('hex').slice(0, 12);
await writeFile(
  dest + 'sw.js',
  'const version=' +
    JSON.stringify(version) +
    ', assets=' +
    JSON.stringify(assets.filter((x) => !x.startsWith('.') && x !== 'preview.png')) +
    ';\n' +
    sw,
);
// Discard only stale generated chunks left by previous local builds.
for (const name of await readdir(dest)) {
  if (/^chunk-[A-Z0-9]{8}\.js$/.test(name) && !assets.includes(name)) await unlink(dest + name);
}
console.log('Built ' + version);
await portable({ ...define, __WEB__: 'false' });

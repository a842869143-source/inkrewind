import { transform } from 'esbuild';
import { readFile, readdir } from 'node:fs/promises';

const pdf = new URL('../node_modules/pdfjs-dist/', import.meta.url);
const read = (file, encoding) => readFile(new URL(file, pdf), encoding);

// These data are used only by the lazily imported PDF reader. Reading the files
// here keeps the web app and the self-contained USB file on the same version.
export async function pdfAssets() {
  const maps = (await readdir(new URL('cmaps/', pdf))).filter((n) => n.endsWith('.bcmap')).sort();
  const files = [
    ...maps.map((n) => 'cmaps/' + n),
    'standard_fonts/FoxitSymbol.pfb',
    'standard_fonts/FoxitDingbats.pfb',
    'wasm/jbig2.wasm',
    'wasm/openjpeg.wasm',
  ];
  const data = {};
  for (const file of files) data[file.split('/').pop()] = (await read(file)).toString('base64');
  // A classic Blob worker also starts on file: with the network disabled.
  const { code: worker } = await transform(await read('legacy/build/pdf.worker.min.mjs', 'utf8'), {
    format: 'iife',
    target: ['chrome100', 'safari16', 'firefox106'],
    minify: true,
    legalComments: 'inline',
    define: { 'import.meta.url': 'self.location.href' },
  });
  return {
    __PDF_WORKER__: JSON.stringify(worker),
    __PDF_DATA__: JSON.stringify(data),
  };
}

export async function pdfNotices() {
  let text = '';
  for (const file of [
    'cmaps/LICENSE',
    'standard_fonts/LICENSE_FOXIT',
    'wasm/LICENSE_JBIG2',
    'wasm/LICENSE_OPENJPEG',
    'wasm/LICENSE_PDFJS_JBIG2',
    'wasm/LICENSE_PDFJS_OPENJPEG',
  ]) {
    text += '\n\n----- pdfjs-dist/' + file + ' -----\n' + (await read(file, 'utf8'));
  }
  return text;
}

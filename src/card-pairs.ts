export const perSheet = 4;
export const maxPairs = 80 * perSheet;
export type Pair = [string, string];
export type CardSource = { text: string; type: 'csv' | 'tsv' };
export const sourceLimit = 90000;

export function tableText(bytes: Uint8Array) {
  // Explicit UTF-16 byte order marks are common in spreadsheet TSV files.
  const encoding =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? 'utf-16be'
        : 'utf-8';
  const value = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  if (value.includes('\0')) throw new Error('binary');
  return value;
}
export type CardInput =
  | { ok: true; pairs: Pair[] }
  | { ok: false; reason: 'many' | 'columns' | 'length' | 'empty'; line: number };

// Spreadsheets quote cells containing tabs or newlines. Splitting physical
// lines first could show part of a multi-line answer as the next prompt.
function* rows(source: string, type?: CardSource['type']) {
  const separator = type === 'csv' ? ',' : '\t';
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
  let start = 0,
    entry = 0,
    line = 1,
    first = 1,
    quoted = false;
  let cells: string[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') line++;
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') i++;
        else quoted = false;
      }
      continue;
    }
    if (c === '"' && !text.slice(entry, i).trim()) quoted = true;
    if (c !== separator && c !== '\n') continue;
    cells.push(text.slice(entry, i));
    entry = i + 1;
    if (c === separator) continue;
    const raw = text.slice(start, i);
    if (raw.trim()) {
      const fields =
        cells.length === 1
          ? type || raw.includes('\n')
            ? []
            : raw.split(/[|｜]/u)
          : cells
              .map((value) => value.trim())
              .map((value) =>
                value.startsWith('"') && value.endsWith('"')
                  ? value
                      .slice(1, -1)
                      .replace(/""/g, '"')
                      .replace(/[\t\n]/g, ' ')
                  : value,
              );
      yield { line: first, fields };
    }
    start = entry;
    first = line;
    cells = [];
  }
  if (quoted) yield { line: first, fields: [] };
}

export function parsePairs(
  source: string,
  reverse = false,
  type?: CardSource['type'],
  skipHeader = false,
): CardInput {
  if (source.length > sourceLimit) return { ok: false, reason: 'many', line: 0 };
  const pairs: Pair[] = [];
  for (const { line, fields: raw } of rows(source, type)) {
    if (skipHeader && raw.length === 2) {
      skipHeader = false;
      continue;
    }
    if (pairs.length === maxPairs) return { ok: false, reason: 'many', line };
    const fields = raw.map((f) =>
      f
        .normalize('NFC')
        .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '')
        .trim(),
    );
    if (
      fields.length !== 2 ||
      fields.some((f) => !/[\p{Letter}\p{Number}\p{Symbol}\p{Punctuation}]/u.test(f))
    )
      return { ok: false, reason: 'columns', line };
    if (fields.some((f) => Array.from(f).length > 48)) return { ok: false, reason: 'length', line };
    const [front, back] = fields;
    pairs.push(reverse ? [back, front] : [front, back]);
  }
  return pairs.length ? { ok: true, pairs } : { ok: false, reason: 'empty', line: 0 };
}

export function cardLines(text: string, width: number, measure: (s: string) => number): string[] {
  if (measure(text) <= width) return [text];
  const chars =
    typeof Intl.Segmenter === 'function'
      ? Array.from(
          new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text),
          (part) => part.segment,
        )
      : Array.from(text);
  let best = Infinity;
  let lines = [text];
  for (let i = 1; i < chars.length; i++) {
    const a = chars.slice(0, i).join('').trimEnd();
    const b = chars.slice(i).join('').trimStart();
    if (!a || !b) continue;
    const breaksWord =
      /[\p{Script=Latin}0-9]$/u.test(a) &&
      /^[\p{Script=Latin}0-9]/u.test(b) &&
      !/\s/u.test(chars[i - 1] + chars[i]);
    const cost = Math.max(measure(a), measure(b)) + (breaksWord ? width * 0.31 : 0);
    if (cost <= best) {
      best = cost;
      lines = [a, b];
    }
  }
  return lines;
}

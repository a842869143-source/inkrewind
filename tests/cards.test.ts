import test from 'node:test';
import assert from 'node:assert/strict';
import { cardLines, maxPairs, parsePairs, tableText } from '../src/card-pairs.ts';

test('spreadsheet cells, pasted Chinese and typed pairs stay in teaching order', () => {
  assert.deepEqual(parsePairs(' café | coffee\r\n\r\n |x|\t 3 \n书｜book'), {
    ok: true,
    pairs: [
      ['café', 'coffee'],
      ['|x|', '3'],
      ['书', 'book'],
    ],
  });
  assert.deepEqual(parsePairs('2 + 2\t4\n城堡｜castle', true), {
    ok: true,
    pairs: [
      ['4', '2 + 2'],
      ['castle', '城堡'],
    ],
  });
});
test('malformed or overlong rows reject the whole set without truncation', () => {
  assert.deepEqual(parsePairs('a|b\n\nsecond'), { ok: false, reason: 'columns', line: 3 });
  for (const input of [
    'x\t\tz',
    'x\t',
    '\tanswer',
    'a|b|c',
    '｜',
    ' \t ',
    'a|' + '声'.repeat(49),
  ]) {
    assert.equal(parsePairs(input).ok, false);
  }
  assert.ok(parsePairs('a|b\n'.repeat(maxPairs)).ok);
  assert.deepEqual(parsePairs('a|b\n'.repeat(maxPairs + 1)), {
    ok: false,
    reason: 'many',
    line: maxPairs + 1,
  });
});
test('two-line cards preserve the whole term and prefer word boundaries', () => {
  const measure = (x: string) => x.length;
  assert.deepEqual(cardLines('Could you help?', 9, measure), ['Could you', 'help?']);
  assert.deepEqual(cardLines('你好世界', 3, measure), ['你好', '世界']);
  assert.deepEqual(cardLines('1 + 2', 6, measure), ['1 + 2']);
  assert.equal(cardLines('a'.repeat(48), 6, measure).join(''), 'a'.repeat(48));
});

test('quoted spreadsheet answers cannot turn into extra public questions', () => {
  assert.deepEqual(parsePairs('问\t"第一行\r\n第二行|第三行"\n"left\t""or"" right"\t好'), {
    ok: true,
    pairs: [
      ['问', '第一行 第二行|第三行'],
      ['left "or" right', '好'],
    ],
  });
  assert.deepEqual(parsePairs('问\t"第一行\n第二行|第三行"\n\nerror'), {
    ok: false,
    reason: 'columns',
    line: 4,
  });
  for (const row of ['问\t"unfinished\nnext|line', 'title | \u200b', '\u2060\tanswer', 'ok\t""']) {
    assert.equal(parsePairs(row).ok, false);
  }
  assert.deepEqual(parsePairs('\uFEFF"第一行|A\n第二行"\t答'), {
    ok: true,
    pairs: [['第一行|A 第二行', '答']],
  });
  assert.deepEqual(parsePairs('问\t  "第一行\n第二行|A"  '), {
    ok: true,
    pairs: [['问', '第一行 第二行|A']],
  });
  assert.ok(parsePairs('👨‍👩‍👦|family').ok);
  assert.deepEqual(
    cardLines('👨‍👩‍👦🚲', 1, (s) => s.length),
    ['👨‍👩‍👦', '🚲'],
  );
});

test('local spreadsheet files use explicit delimiters, never execute cells and skip a header only on request', () => {
  const csv = '\uFEFFTerm,Answer\r\n"x, y","a ""quote"""\r\n=2+2,"four\nunits"\r\n|x|,3';
  const result = parsePairs(csv, false, 'csv', true);
  assert.deepEqual(result, {
    ok: true,
    pairs: [
      ['x, y', 'a "quote"'],
      ['=2+2', 'four units'],
      ['|x|', '3'],
    ],
  });
  assert.deepEqual(parsePairs('left|east', false, 'csv'), {
    ok: false,
    reason: 'columns',
    line: 1,
  });
  assert.deepEqual(parsePairs('A,B\nX,Y,Z', false, 'csv', true), {
    ok: false,
    reason: 'columns',
    line: 2,
  });
  assert.deepEqual(parsePairs('A\tB\nX\tY', true, 'tsv'), {
    ok: true,
    pairs: [
      ['B', 'A'],
      ['Y', 'X'],
    ],
  });
  const text = '学校\tSchool';
  for (const enc of ['utf8', 'utf16le'] as const)
    assert.equal(tableText(Buffer.from('\uFEFF' + text, enc)), text);
  assert.equal(tableText(Buffer.from('\uFEFF' + text, 'utf16le').swap16()), text);
  assert.throws(() => tableText(Buffer.from([0xee, 0xff, 0xee])));
  assert.throws(() => tableText(Buffer.from([0, 1, 2])));
});

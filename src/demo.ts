import { canvas, type Page } from './capture.ts';
import { sampleAnswers } from './marks.ts';

// Viewing the quiz, flipping paper and revealing a built-in answer must stay
// disposable. Keep only work that the teacher could not simply reopen.
export function editedExample(pages: readonly Page[], samples: WeakMap<Blob, number>) {
  return pages.some((page, position) => {
    const index = samples.get(page.image);
    if (page.masks.length || index === undefined) return true; // includes a crop or new sheet
    if (page.kind === 'example' && (pages.length !== 3 || index !== position)) return true;
    const marks = page.notes.marks;
    if (!marks.length && page.kind !== 'example') return false;
    const preset = sampleAnswers(index);
    return (
      marks.length !== preset.length ||
      marks.some((mark, i) => {
        const p = preset[i];
        return (
          mark.kind !== 'question' ||
          mark.x !== p.x ||
          mark.y !== p.y ||
          mark.w !== p.w ||
          mark.h !== p.h
        );
      })
    );
  });
}

// Three original, printable geometry notes. They feed the classroom detector
// just like a camera does. A square on a side of length n has n × n cells.
const ink = '#172f49',
  blue = '#2355af',
  jade = '#07786c',
  orange = '#bc522c';
const body = 'Jakarta, "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
const title = 'Fraunces, "Noto Serif SC", "Songti SC", "STSong", serif';

export function worksheet(index: number, zh: boolean) {
  const paper = canvas(1440, 900);
  const g = paper.getContext('2d')!;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const lang = (cn: string, en: string) => (zh ? cn : en);
  function shape(d: string, stroke = ink, width = 4, fill = '') {
    const path = new Path2D(d);
    if (fill) {
      g.fillStyle = fill;
      g.fill(path);
    }
    if (stroke) {
      g.lineWidth = width;
      g.strokeStyle = stroke;
      g.stroke(path);
    }
  }
  function text(
    str: string,
    x: number,
    y: number,
    size: number,
    style: {
      color?: string;
      weight?: number;
      font?: string;
      max?: number;
      align?: CanvasTextAlign;
    } = {},
  ) {
    const { color = ink, weight = 500, font = body, max = 1280, align = 'left' } = style;
    g.save();
    g.fillStyle = color;
    g.textAlign = align;
    g.font = weight + ' ' + size + 'px ' + font;
    g.fillText(str, x, y, max);
    g.restore();
  }
  function pen(str: string, x: number, y: number, size: number, color = ink, max = 620) {
    g.save();
    g.translate(x, y);
    g.rotate(-0.023);
    text(str, 0, 0, size, {
      color,
      weight: 400,
      max,
      align: 'center',
      font: 'Kalam, "Kaiti SC", KaiTi, "Noto Serif SC", serif',
    });
    g.restore();
  }
  function dot(x: number, y: number, r: number, fill: string) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  }
  function marker(x: number, y: number, w: number, color: string) {
    g.save();
    g.translate(x, y);
    shape(`M0 -12 Q${w * 0.4} -22 ${w} -20 l-12 50 Q${w * 0.6} 23 -8 36 Z`, '', 0, color);
    shape(`M-2 29 Q${w * 0.45} 16 ${w} 21`, color, 7);
    g.restore();
  }
  // The paper detail is baked into each page, not drawn over live or saved work.
  g.fillStyle = '#fffefa';
  g.fillRect(0, 0, paper.width, paper.height);
  g.fillStyle = '#e3eaf0';
  for (let y = 17; y < 900; y += 32) for (let x = 16; x < 1440; x += 32) g.fillRect(x, y, 2, 2);
  const titles = [
    lang('直角三角形', 'Right triangles'),
    lang('勾股定理', 'The Pythagorean theorem'),
    lang('穿过公园的近路', 'A shortcut through the park'),
  ];
  const questions = [
    lang(
      '找出斜边，看看三条边之间有什么关系。',
      'Which side is the longest? How are the three lengths related?',
    ),
    lang(
      '两条直角边分别长 3 和 4，斜边有多长？',
      'The legs measure 3 and 4. How long is the hypotenuse?',
    ),
    lang(
      '公园长 12 米、宽 5 米。从 A 到 B 走对角线有多远？',
      'The park measures 12 m by 5 m. How far is the diagonal from A to B?',
    ),
  ];
  text(titles[index], 78, index === 0 ? 137 : 111, zh ? 68 : 63, {
    font: title,
    weight: 680,
    max: 1080,
  });
  if (index !== 0) text(questions[index], 81, 179, zh ? 37 : 33, { color: '#455d73', max: 1280 });
  text(lang('几何笔记', 'Geometry'), 1230, 98, 29, { weight: 580, color: jade, align: 'right' });
  shape('M1260 67V103', '#c0cecd', 2);
  text('0' + (index + 1), 1360, 103, 48, { weight: 600, color: jade, font: title, align: 'right' });

  // Each tile set has its own local coordinate system, so even the diagonal
  // square uses exact, equally-sized cells, with no perspective distortion.
  function tiles(
    x: number,
    y: number,
    n: number,
    angle: number,
    fill: string,
    stroke: string,
    label: string,
  ) {
    const size = n * 58;
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = fill;
    g.fillRect(0, 0, size, size);
    g.strokeStyle = stroke;
    g.globalAlpha = 0.35;
    g.lineWidth = 2.3;
    for (let i = 1; i < n; i++) {
      g.beginPath();
      g.moveTo(58 * i, 0);
      g.lineTo(58 * i, size);
      g.moveTo(0, 58 * i);
      g.lineTo(size, 58 * i);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.lineWidth = 5;
    g.strokeRect(0, 0, size, size);
    g.translate(size / 2, size / 2);
    g.rotate(-angle);
    g.font = '600 65px Fraunces';
    g.textAlign = 'center';
    g.lineWidth = 13;
    g.strokeStyle = fill;
    g.strokeText(label, 0, 22);
    g.fillStyle = stroke;
    g.fillText(label, 0, 22);
    g.restore();
  }
  function answer(str: string, note: string) {
    marker(891, 643, 300, '#ffdf77c9');
    pen(str, 1040, 651, 101, blue, 290);
    shape('M1220 609q18 13 28 35q19-43 58-76', jade, 10);
    text(note, 1076, 777, zh ? 36 : 32, { align: 'center', color: jade, max: 548, weight: 580 });
  }
  if (index === 0) {
    g.save();
    g.translate(637, -18);
    shape('M173 705V315L693 705Z', ink, 6, '#d6e7ff');
    shape('M173 315L693 705', blue, 8);
    shape('M173 657H221V705', jade, 5, '#bde9d9');
    shape('M173 705V315M173 705H693', ink, 6);
    for (const [x, y] of [
      [173, 315],
      [173, 705],
      [693, 705],
    ])
      dot(x, y, 9, ink);
    pen('a', 114, 532, 76, jade);
    pen('b', 439, 685, 72, orange);
    pen('c', 478, 495, 83, blue);
    pen(lang('斜边', 'Hypotenuse'), 635, 308, 43, blue, 274);
    shape('M594 331Q518 337 495 416M487 379L495 416L530 395', blue, 5);
    g.restore();
    g.save();
    g.translate(-692, -72);
    text(lang('勾股定理', 'Pythagorean theorem'), 1062, 326, zh ? 47 : 39, {
      align: 'center',
      font: title,
      weight: 620,
      max: 550,
    });
    marker(783, 483, 571, '#bfe9d7a8');
    pen('a² + b² = c²', 1065, 492, 96, ink, 566);
    text(lang('两条直角边的平方和', 'The squares of the two legs'), 1062, 670, zh ? 40 : 34, {
      color: '#455d73',
      align: 'center',
      max: 550,
    });
    text(lang('等于斜边的平方。', 'add up to the square of c.'), 1062, 739, zh ? 40 : 34, {
      color: '#455d73',
      align: 'center',
      max: 550,
    });
    g.restore();
    shape('M83 744H1352', '#c7d6dc', 2);
    text(questions[0], 83, 825, zh ? 40 : 37, { weight: 570, color: jade, max: 1260 });
  } else if (index === 1) {
    // Leg lengths are 3 × 58 and 4 × 58. The normal to (232,174) is (174,-232).
    tiles(142, 437, 3, 0, '#b4e7d8', jade, '3²');
    tiles(316, 611, 4, 0, '#ffdac1', orange, '4²');
    tiles(490, 205, 5, Math.atan2(3, 4), '#c3d8ff', blue, '5²');
    shape('M316 611V437L548 611Z', ink, 5.5, '#fffefa');
    shape('M316 581H346V611', ink, 4);
    pen('3', 344, 559, 41, jade);
    pen('4', 427, 601, 42, orange);
    pen('c', 411, 545, 48, blue);
    pen('3² + 4² = c²', 1060, 344, 83, ink, 555);
    pen('9 + 16 = 25', 1060, 482, 82, ink, 538);
    shape('M822 526Q1029 509 1297 520', '#88a2bc', 3);
    answer('c = 5', lang('长度为正，取正平方根。', 'Take the positive square root.'));
  } else {
    const x = 735,
      y = 367,
      w = 600,
      h = 250;
    // A scaled 12 × 5 rectangle and a dashed diagonal connect A and B.
    g.save();
    g.translate(x, y);
    shape('M0 0H600V250H0Z', '#498574', 4, '#ddf4df');
    g.save();
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    shape('M-15 203Q81 223 162 113T331 -5M470 -35Q366 66 365 94T217 282', '#fffefa', 18);
    shape('M420 -10Q493 105 617 92L620 -10Z', '', 0, '#b1dfea');
    g.restore();
    for (const [px, py, r] of [
      [92, 143, 28],
      [119, 172, 22],
      [350, 35, 23],
      [373, 58, 16],
      [365, 198, 22],
      [521, 129, 19],
      [221, 207, 15],
    ]) {
      dot(px + 4, py + 4, r, '#94cdae');
      dot(px, py, r, '#61ab85');
      dot(px - r * 0.24, py - r * 0.2, r * 0.67, '#7dc79e');
    }
    shape('M0 0V250H600', orange, 6);
    shape('M0 218H32V250', orange, 4);
    g.setLineDash([16, 14]);
    shape('M0 0L600 250', blue, 7);
    g.setLineDash([]);
    for (const [dx, dy] of [
      [0, 0],
      [w, h],
    ]) {
      dot(dx, dy, 16, blue);
      dot(dx, dy, 7, 'white');
    }
    pen('A', -3, -29, 58);
    pen('B', 6 + w, h + 64, 58);
    pen('d', 289, 86, 57, blue);
    pen('12 m', 300, h + 78, 55);
    pen('5 m', -74, 149, 46);
    g.restore();
    pen('d² = 12² + 5²', 344, 351, 79, ink, 551);
    pen('= 144 + 25', 371, 472, 72, ink, 498);
    pen('= 169', 286, 575, 72, ink, 480);
    marker(126, 702, 392, '#ffdf77bf');
    pen('d = 13 m', 326, 711, 95, blue, 411);
    shape('M537 675 q18 13 28 35q19-43 58-76', jade, 10);
    text(
      lang('沿边走 17 米，抄近路少走 4 米。', 'The diagonal saves 4 m on a 17 m walk.'),
      1022,
      796,
      zh ? 36 : 32,
      { align: 'center', color: jade, max: 680, weight: 580 },
    );
  }
  return paper;
}

export function turn(left: HTMLCanvasElement, right: HTMLCanvasElement, fraction: number) {
  const frame = canvas(left.width, left.height);
  const g = frame.getContext('2d')!;
  g.drawImage(right, 0, 0);
  const x = Math.round(left.width * (1 - fraction));
  g.save();
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(x + 70, 0);
  g.lineTo(x - 70, 900);
  g.lineTo(0, 900);
  g.clip();
  g.drawImage(left, 0, 0);
  const shade = g.createLinearGradient(x - 240, 450, x + 30, 491);
  shade.addColorStop(0, '#24213b00');
  shade.addColorStop(0.4, '#19264b35');
  shade.addColorStop(0.42, '#d7d6cb');
  shade.addColorStop(0.96, '#fffef8');
  g.fillStyle = shade;
  g.fillRect(0, 0, 1440, 900);
  g.restore();
  return frame;
}

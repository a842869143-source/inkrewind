import { canvas } from './capture.ts';

// Three original worksheets. They double as repeatable image fixtures, with
// different distributions of writing for the same detector used in class.
export function worksheet(index: number, zh: boolean) {
  const paper = canvas(1440, 900);
  const g = paper.getContext('2d')!;
  const ink = '#203956',
    blue = '#215ad7',
    coral = '#db5738',
    teal = '#078573';
  g.fillStyle = '#fffef9';
  g.fillRect(0, 0, 1440, 900);
  g.fillStyle = '#cdd9df';
  for (let x = 14; x < 1440; x += 31)
    for (let y = 15; y < 900; y += 31) {
      g.beginPath();
      g.arc(x, y, 1.35, 0, 7);
      g.fill();
    }
  g.lineJoin = 'round';
  g.lineCap = 'round';
  function shape(d: string, stroke = ink, width = 5, fill = '') {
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
  function note(
    text: string,
    x: number,
    y: number,
    size = 52,
    color = ink,
    tilt = -0.02,
    max = 1300,
  ) {
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    g.font = size + 'px Kalam,"KaiTi","STKaiti",serif';
    g.fillStyle = color;
    g.fillText(text, 0, 0, max);
    g.restore();
  }
  const en = ['Right triangles', 'The 3–4–5 triangle', 'A shortcut through the park'];
  const cn = ['直角三角形', '勾股定理 · 例题', '穿过公园的近路'];
  const end = zh ? [505, 598, 694][index] : [615, 717, 955][index];
  shape('M90 151 Q285 143 ' + end + ' 135', '#ffe478', 38);
  note((zh ? cn : en)[index], 84, 147, 79, ink, -0.025);
  note(index + 1 + ' / 3', 1222, 125, 48, '#61708b', 0.025);
  if (index === 0) {
    shape('M175 664 Q176 445 177 272 Q370 437 652 666 Q430 660 175 664 Z', blue, 7, '#e5f0fd');
    shape('M176 618 L220 618 L220 664', blue);
    note('a', 100, 508, 78);
    note('b', 384, 759, 78);
    note('c', 448, 454, 80, coral);
    shape('M692 308 Q534 260 477 372 M475 324 L477 372 L516 345', coral, 5);
    note(zh ? '斜边' : 'hypotenuse', 731, 324, 54, coral);
    note('a² + b² = c²', 731, 534, 92, ink, -0.01, 618);
    shape('M729 571 Q950 552 1255 558', teal, 6);
    note(zh ? '两条直角边的平方和' : 'The two shorter sides', 747, 690, 48, teal);
    note(zh ? '等于斜边的平方。' : 'give us the longest one.', 745, 759, 48, teal);
  } else if (index === 1) {
    // Base vectors (212, 0) and (0, -159). Outward squares have areas 9, 16 and 25.
    g.save();
    g.translate(73, 96);
    g.scale(1.065, 1.065);
    shape('M215 463 L214 304 L55 303 L56 462 Z', teal, 5, '#cdf1de');
    shape('M215 463 L427 463 L428 675 L216 676 Z', coral, 5, '#ffe0ce');
    shape('M214 304 L427 463 L586 251 L373 92 Z', blue, 5, '#d8e7ff');
    shape('M215 463 L214 304 L427 463 Z', ink, 5, '#fffdf7');
    shape('M215 438 L241 438 L241 463', ink, 4);
    note('3²', 98, 413, 68, teal);
    note('4²', 288, 601, 68, coral);
    note('5²', 361, 309, 72, blue);
    note('3', 233, 416, 40);
    note('4', 307, 454, 41);
    note('5', 283, 400, 41);
    g.restore();
    note('3² + 4² = c²', 818, 326, 75, ink, -0.023, 533);
    note('9 + 16 = 25', 834, 460, 73, ink, -0.023, 520);
    shape('M796 520 Q1014 496 1270 505', blue, 4);
    shape('M895 670 Q1008 647 1168 653', '#ffe580', 60);
    note('c = 5', 911, 674, 97, blue);
    shape('M1224 618 Q1233 626 1244 648 L1293 574', teal, 11);
    note(
      zh ? '取正值，因为 c 表示长度。' : 'A length is positive.',
      801,
      807,
      48,
      teal,
      -0.02,
      568,
    );
  } else {
    shape('M131 294 L748 288 L751 681 L133 684 Z', '#559871', 5, '#e4f3d9');
    g.setLineDash([15, 17]);
    shape('M157 317 L725 660', blue, 8);
    g.setLineDash([]);
    shape('M157 316 L157 661 L725 660', coral, 7);
    for (const [x, y] of [
      [157, 316],
      [725, 660],
    ]) {
      g.beginPath();
      g.arc(x, y, 14, 0, Math.PI * 2);
      g.fillStyle = blue;
      g.fill();
    }
    for (const [x, y] of [
      [514, 366],
      [625, 395],
      [292, 542],
      [675, 497],
    ]) {
      g.save();
      g.translate(x, y);
      shape('M0 5 L0 34', '#6f7257', 6);
      shape('M0 -40 L-24 4 L-15 4 L-35 25 L31 25 L16 4 L23 4 Z', teal, 4, '#a1d9af');
      g.restore();
    }
    note('12 m', 373, 768, 61, coral);
    note('5 m', 34, 502, 45, coral);
    note('d', 366, 430, 65, blue);
    note('A', 117, 271, 55);
    note('B', 762, 695, 55);
    note('d² = 12² + 5²', 850, 380, 69, ink, -0.02, 521);
    note('= 169', 932, 497, 73);
    shape('M867 660 Q1140 637 1296 643', '#ffe478', 54);
    note('d = 13 m', 871, 666, 91, blue, -0.02, 456);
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

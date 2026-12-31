# Editable lessons · 可编辑课件

[English guide](../README.md) · [中文指南](../README.zh-CN.md) · [Writer and reader](../src/lesson.ts) · [Tests](../tests/lesson.test.ts)

**For teachers.** An `.inkrewind` file includes answers under the numbered boxes. Open it from **Open file** and keep editing. A practice PDF is the version to distribute. Neither the file extension nor the checksum provides access control.

**教师留用。** 课件含可揭晓的答案。打开拾页，点 **打开文件** 选择课件。重新打开时会回到保存时那一页，所有答案框重新盖好，笔迹仍能擦除。发给学生请选择 **练习版** 导出 PDF。课件没有加密，校验只用于发现损坏。

| Contents / 内容 | Editable file / 课件 |
| --- | --- |
| Saved sheets / 已存讲义 | One raster image per page in teaching order. 每页一张图片，顺序与页册一致。 |
| Ink / 批注 | Editable pen strokes, arrows, highlights and numbered answer boxes. 画笔、箭头、荧光笔、答案框可以继续编辑。 |
| Privacy / 隐私 | Name masks replace pixels permanently. Strokes touching a mask are conservatively discarded. 遮名写入像素，可能触及遮挡的笔迹会整笔移除。 |
| Session / 本次课堂 | Title and current page only. 只记录课件名和当前页。回看、撤销、揭晓状态、对照页、计时、源文件名、视频和配对信息均不保存。 |

Try [English](https://github.com/a842869143-source/inkrewind/releases/latest/download/classroom-en.inkrewind) or [中文示例](https://github.com/a842869143-source/inkrewind/releases/latest/download/classroom-zh.inkrewind). Each has three pages and nine answer boxes. The middle page opens first. With an existing lesson on the desk, opening another appends its pages. The demo is separate. Opening or saving large files may re-encode JPEGs at lower quality. Keep your original document.

## How classroom tools round-trip

A generated worksheet stores the title and both columns as pixels. Each answer has its own editable box. Paper templates are background images, and geometric shapes use the existing stroke format. Page copies have independent marks. The CSV, clipboard text, self-test order, grades, student view and print layout never enter the lesson. Keep the source table if you plan to edit individual terms.

制卡时，标题和两列内容绘入页面，答案框仍可调整。学科纸是底图，几何图形按笔迹保存，副本有独立的标记。课件不带源表、剪贴板原文、自测顺序、评分、学生屏状态和打印版式。要改词条请保留原表。

## Version 1 on disk

All offsets are zero-based. A file has a 12-byte header, one UTF-8 JSON object with no byte order mark, then contiguous JPEG data in page order. There is no compression wrapper, linked resource, script or original PDF.

| Offset | Length | Value |
| --- | --- | --- |
| 0 | 4 | ASCII `INKR`, bytes `49 4e 4b 52` in hexadecimal |
| 4 | 4 | Index length `N`, unsigned little-endian |
| 8 | 4 | CRC-32 of the `N` index bytes, unsigned little-endian |
| 12 | `N` | UTF-8 JSON index |
| `12 + N` | Sum of page sizes | Page JPEGs, without padding or trailing bytes |

Both checksum fields use standard CRC-32/ISO-HDLC over the respective bytes. The index keys below are required. The reader rejects additional fields.

| Object | Fields |
| --- | --- |
| Index | `version` (1), `title` (string), `current` (zero-based page), `pages` (array) |
| Page | `width`, `height`, `size` (JPEG bytes), `crc` (unsigned CRC-32 of JPEG), `marks` (array) |
| Answer | `kind` (`question`), `x`, `y`, `w`, `h` in integer image pixels |
| Ink | `kind` (`pen`, `highlight` or `arrow`), `color` (three or six hexadecimal digits after `#`), `width` in pixels, `points` (array) |
| Point | `x`, `y` in finite image coordinates |

The origin is the top left. X increases to the right, Y downwards. Answer order follows the order of question marks in the array. Paint ink first, then the closed answer boxes. Each answer must have positive area within the image. The reader starts with no undo history and no answers revealed.

## Limits and validation

- **Pages** — 1 to 80. A side is 16 to 2048 pixels. The long edge may be up to six times the short edge plus three pixels of rounding tolerance. The decoded dimensions must match the index.
- **Size** — up to 8 MiB of index data. The combined JPEG budget is 48 MiB minus at least 32 KiB per page for regenerated thumbnails. The desk separately checks images and previews against a shared 48 MiB limit.
- **Marks** — at most 256 per page and 150,000 ink points per file. A stroke has 1 to 3,000 points, an arrow has 1 or 2. Stroke width must be positive and at most 256 pixels.
- **Titles** — the writer normalizes and keeps at most 64 Unicode code points. The reader checks the input length before cleaning unsafe filename characters. Do not put student names in the title.
- **Loading** — validate the entire file before appending pages. Decode and re-encode each JPEG so original image metadata does not follow it into another export. A cancellation, decoding error or bad checksum leaves the desk untouched.

中文限制见[课堂检查单](privacy.md)。导入 PDF 会将选中的页面转为图片，原 PDF 的文字层、链接、表单和目录不会成为课件的一部分。

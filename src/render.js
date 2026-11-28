// Canvas renderer for decoded pages. 40x25 cells; each cell is 12x20 logical px (SAA5050 aspect).
import { ROWS, COLS, PALETTE, decodePage, sixelBits, codeToChar, C } from './teletext.js';

export const CELL_W = 12;
export const CELL_H = 20;

export function createRenderer(canvas, { scale = 2, font = 'Bedstead' } = {}) {
  const ctx = canvas.getContext('2d');
  canvas.width = COLS * CELL_W * scale;
  canvas.height = ROWS * CELL_H * scale;
  const W = CELL_W * scale; const H = CELL_H * scale;

  function drawMosaic(x, y, code, color, separated, h) {
    const bits = sixelBits(code);
    const cw = W / 2; const rh = h / 3;
    ctx.fillStyle = color;
    const gap = separated ? Math.max(1, Math.round(scale)) : 0;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
      if (!bits[r * 2 + c]) continue;
      const x0 = Math.round(x + c * cw) + gap; const y0 = Math.round(y + r * rh);
      const x1 = Math.round(x + (c + 1) * cw); const y1 = Math.round(y + (r + 1) * rh) - gap;
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
  }

  function drawGlyph(x, y, code, color, dbl) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.textBaseline = 'top';
    ctx.font = `${H}px ${font}, "Courier New", monospace`;
    if (dbl) {
      ctx.translate(x, y);
      ctx.scale(1, 2);
      ctx.fillText(codeToChar(code), 0, 0, W);
    } else {
      ctx.fillText(codeToChar(code), x, y, W);
    }
    ctx.restore();
  }

  /**
   * Draw a page. `opts.flashOn` toggles flashing cells, `opts.reveal` shows concealed text,
   * `opts.header` overrides row 0 codes, `opts.cursor` = {x,y} draws an editor caret.
   */
  function paintCell(cell, px, py, h, flashOn, reveal) {
    ctx.fillStyle = PALETTE[cell.bg];
    ctx.fillRect(px, py, W, h);
    const hidden = (cell.flash && !flashOn) || (cell.conceal && !reveal);
    if (hidden || cell.ch === 0x20) return;
    const fg = PALETTE[cell.fg];
    if (cell.mosaic || cell.heldGlyph) drawMosaic(px, py, cell.ch, fg, cell.separated, h);
    else drawGlyph(px, py, cell.ch, fg, cell.dbl && h > H);
  }

  // Boxed rows (Start Box … End Box): slide the 36 content cells left in sub-cell
  // pixels, wrapping, clipped to the box so the edges stay put.
  function isDigitCode(code) {
    return code >= 0x30 && code <= 0x39;
  }

  // If cols 3-5 are a 3-digit page number, keep them fixed and crawl only cols 7-38.
  function crawlSpan(raw) {
    if (isDigitCode(raw[3]) && isDigitCode(raw[4]) && isDigitCode(raw[5])) {
      return { start: 7, count: 32 };
    }
    return { start: 3, count: 36 };
  }

  function drawCrawlingRow(row, y, crawlPx, raw, flashOn, reveal) {
    const py = y * H;
    const { start, count } = crawlSpan(raw);
    const end = start + count - 1; // inclusive
    for (let x = 0; x < COLS; x++) {
      if (x >= start && x <= end) continue;
      paintCell(row[x], x * W, py, H, flashOn, reveal);
    }
    const left = start * W;
    const period = count * W;
    const off = ((Math.round(crawlPx) % period) + period) % period;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, py, period, H);
    ctx.clip();
    for (const shift of [0, period]) {
      for (let i = 0; i < count; i++) {
        paintCell(row[start + i], left + i * W - off + shift, py, H, flashOn, reveal);
      }
    }
    ctx.restore();
  }

  function draw(page, opts = {}) {
    const { flashOn = true, reveal = false, cursor = null, crawlPx = 0 } = opts;
    const decoded = decodePage(page);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < ROWS; y++) {
      const row = decoded[y];
      if (row[0]?.hidden) continue;
      const raw = page[y] || [];
      const isTicker = crawlPx > 0 && raw[0] === C.START_BOX && raw[39] === C.END_BOX;
      if (isTicker) {
        drawCrawlingRow(row, y, crawlPx, raw, flashOn, reveal);
        continue;
      }
      const rowIsDouble = row.some((c) => c.dbl && c.control === undefined);
      for (let x = 0; x < COLS; x++) {
        const h = rowIsDouble && y < ROWS - 1 ? H * 2 : H;
        paintCell(row[x], x * W, y * H, h, flashOn, reveal);
      }
    }
    if (cursor) {
      ctx.strokeStyle = flashOn ? '#ffffff' : '#ff1fff';
      ctx.lineWidth = Math.max(1, scale);
      ctx.strokeRect(cursor.x * W + 1, cursor.y * H + 1, W - 2, H - 2);
    }
  }

  function cellAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const x = Math.floor(((clientX - r.left) / r.width) * COLS);
    const fy = ((clientY - r.top) / r.height) * ROWS;
    const y = Math.floor(fy);
    const sx = Math.floor((((clientX - r.left) / r.width) * COLS - x) * 2);
    const sy = Math.floor((fy - y) * 3);
    return { x: Math.min(COLS - 1, Math.max(0, x)), y: Math.min(ROWS - 1, Math.max(0, y)), sx, sy };
  }

  return { draw, cellAt, canvas };
}

// Canvas renderer for decoded pages. 40x25 cells; each cell is 12x20 logical px (SAA5050 aspect).
import { ROWS, COLS, PALETTE, decodePage, sixelBits, codeToChar } from './teletext.js';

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
  function draw(page, opts = {}) {
    const { flashOn = true, reveal = false, cursor = null } = opts;
    const decoded = decodePage(page);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < ROWS; y++) {
      const row = decoded[y];
      if (row[0]?.hidden) continue;
      const rowIsDouble = row.some((c) => c.dbl && c.control === undefined);
      for (let x = 0; x < COLS; x++) {
        const cell = row[x];
        const px = x * W; const py = y * H;
        const h = rowIsDouble && y < ROWS - 1 ? H * 2 : H;
        ctx.fillStyle = PALETTE[cell.bg];
        ctx.fillRect(px, py, W, h);
        const hidden = (cell.flash && !flashOn) || (cell.conceal && !reveal);
        if (hidden || cell.ch === 0x20) continue;
        const fg = PALETTE[cell.fg];
        const gh = cell.dbl ? H * 2 : H;
        if (cell.mosaic || cell.heldGlyph) drawMosaic(px, py, cell.ch, fg, cell.separated, gh);
        else drawGlyph(px, py, cell.ch, fg, cell.dbl);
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

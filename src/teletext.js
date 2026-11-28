// Teletext core: a real 40x25 page buffer using the ETS 300 706 Level 1 spacing attributes.
// Pages are stored the way a broadcast decoder saw them: 7-bit codes, control codes occupy a cell.
export const ROWS = 25;
export const COLS = 40;

export const C = Object.freeze({
  ALPHA_RED: 0x01, ALPHA_GREEN: 0x02, ALPHA_YELLOW: 0x03, ALPHA_BLUE: 0x04,
  ALPHA_MAGENTA: 0x05, ALPHA_CYAN: 0x06, ALPHA_WHITE: 0x07,
  FLASH: 0x08, STEADY: 0x09, END_BOX: 0x0a, START_BOX: 0x0b,
  NORMAL_HEIGHT: 0x0c, DOUBLE_HEIGHT: 0x0d,
  MOS_RED: 0x11, MOS_GREEN: 0x12, MOS_YELLOW: 0x13, MOS_BLUE: 0x14,
  MOS_MAGENTA: 0x15, MOS_CYAN: 0x16, MOS_WHITE: 0x17,
  CONCEAL: 0x18, CONTIGUOUS: 0x19, SEPARATED: 0x1a,
  BLACK_BG: 0x1c, NEW_BG: 0x1d, HOLD: 0x1e, RELEASE: 0x1f,
});

export const PALETTE = ['#000000', '#ff1f1f', '#22ff22', '#ffff1f', '#2b4dff', '#ff1fff', '#1fffff', '#ffffff'];
export const COLOR_NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];

export function blankPage() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0x20));
}

// English (UK) G0 national option subset: codes that differ from ASCII.
const TO_CODE = new Map([
  ['£', 0x23], ['#', 0x5f], ['½', 0x5c], ['←', 0x5b], ['→', 0x5d], ['↑', 0x5e],
  ['—', 0x60], ['¼', 0x7b], ['‖', 0x7c], ['¾', 0x7d], ['÷', 0x7e], ['■', 0x7f],
]);
const FROM_CODE = new Map([...TO_CODE].map(([ch, code]) => [code, ch]));
const FOLD = new Map([
  ['‘', "'"], ['’', "'"], ['“', '"'], ['”', '"'], ['–', '-'], ['…', '...'], ['•', '*'],
  ['[', '('], [']', ')'], ['_', '-'], ['`', "'"], ['{', '('], ['}', ')'], ['|', '/'], ['~', '-'], ['\\', '/'],
  ['°', 'o'], ['é', 'e'], ['è', 'e'], ['á', 'a'], ['à', 'a'], ['ó', 'o'], ['ö', 'o'], ['ü', 'u'], ['í', 'i'], ['ñ', 'n'], ['ç', 'c'],
]);

/** Map one Unicode character to a 7-bit teletext code (lossy, like a real newsroom terminal). */
export function charToCode(ch) {
  if (TO_CODE.has(ch)) return TO_CODE.get(ch);
  const folded = FOLD.get(ch);
  if (folded !== undefined) return folded.length === 1 ? charToCode(folded) : 0x2e;
  const n = ch.codePointAt(0);
  if (n >= 0x20 && n < 0x7f) return n;
  const plain = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (plain && plain !== ch) return charToCode(plain[0]);
  return 0x3f; // '?' like a decoder showing an unknown glyph
}

/** Map a 7-bit alpha code back to the glyph we draw with the Bedstead font. */
export function codeToChar(code) {
  if (FROM_CODE.has(code)) return FROM_CODE.get(code);
  return String.fromCharCode(code);
}

/** Text (folded to fit the 7-bit set) as code array. Multi-char folds expand. */
export function textToCodes(text) {
  const out = [];
  for (const ch of String(text ?? '')) {
    const f = FOLD.get(ch);
    if (f && f.length > 1) for (const c of f) out.push(charToCode(c));
    else out.push(charToCode(ch));
  }
  return out;
}

/** Word-wrap plain text to a width, hard-splitting words that are too long. */
export function wrap(text, width) {
  const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let cur = '';
  for (let w of words) {
    while (w.length > width) {
      if (cur) { lines.push(cur); cur = ''; }
      lines.push(w.slice(0, width - 1) + '-');
      w = w.slice(width - 1);
    }
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= width) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Sixel bit order in a mosaic cell: [row][col] -> bit value inside the 7-bit code. */
export const SIXEL_BITS = [[0x01, 0x02], [0x04, 0x08], [0x10, 0x40]];

/** Encode a 2x3 block (array of 6 booleans: tl,tr,ml,mr,bl,br) to a mosaic code. */
export function sixelCode(cells) {
  let code = 0x20;
  const flat = [cells[0], cells[1], cells[2], cells[3], cells[4], cells[5]];
  const bits = [0x01, 0x02, 0x04, 0x08, 0x10, 0x40];
  flat.forEach((on, i) => { if (on) code |= bits[i]; });
  return code;
}

/** Decode a mosaic code into 6 booleans. */
export function sixelBits(code) {
  return [0x01, 0x02, 0x04, 0x08, 0x10, 0x40].map((b) => (code & b) !== 0);
}

export function isMosaicGlyph(code) {
  return (code >= 0x20 && code <= 0x3f) || (code >= 0x60 && code <= 0x7f);
}

/**
 * Convert a bitmap (array of strings, '#' or 'X' = lit) into rows of mosaic codes.
 * Each output cell covers 2 pixels across and 3 down.
 */
export function bitmapToMosaic(bitmap) {
  const h = bitmap.length;
  const w = Math.max(0, ...bitmap.map((r) => r.length));
  const lit = (x, y) => y < h && x < (bitmap[y] || '').length && /[#X@*]/.test(bitmap[y][x]);
  const rows = [];
  for (let y = 0; y < h; y += 3) {
    const row = [];
    for (let x = 0; x < w; x += 2) {
      row.push(sixelCode([lit(x, y), lit(x + 1, y), lit(x, y + 1), lit(x + 1, y + 1), lit(x, y + 2), lit(x + 1, y + 2)]));
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Decode one row into renderable cells, applying spacing attributes exactly as a
 * Level 1 decoder would: set-at attributes take effect in the current cell,
 * set-after attributes from the next cell; control cells show as space or held mosaic.
 */
export function decodeRow(codes) {
  const cells = [];
  let fg = 7; let bg = 0; let mosaic = false; let flash = false; let dbl = false;
  let conceal = false; let separated = false; let hold = false;
  let held = 0x20; let heldSep = false;
  for (let x = 0; x < COLS; x++) {
    const code = (codes[x] ?? 0x20) & 0x7f;
    // set-at attributes
    if (code === C.STEADY) flash = false;
    if (code === C.NORMAL_HEIGHT) { dbl = false; held = 0x20; }
    if (code === C.CONCEAL) conceal = true;
    if (code === C.CONTIGUOUS) separated = false;
    if (code === C.SEPARATED) separated = true;
    if (code === C.BLACK_BG) bg = 0;
    if (code === C.NEW_BG) bg = fg;
    if (code === C.HOLD) hold = true;

    let cell;
    if (code < 0x20) {
      cell = { ch: 0x20, fg, bg, mosaic, flash, dbl, conceal, separated, control: code };
      if (hold && mosaic) { cell.ch = held; cell.separated = heldSep; cell.heldGlyph = true; }
    } else {
      cell = { ch: code, fg, bg, mosaic: mosaic && isMosaicGlyph(code), flash, dbl, conceal, separated };
      if (mosaic && isMosaicGlyph(code)) { held = code; heldSep = separated; }
    }
    cells.push(cell);

    // set-after attributes
    if (code >= C.ALPHA_RED && code <= C.ALPHA_WHITE) { fg = code; mosaic = false; conceal = false; held = 0x20; }
    if (code >= C.MOS_RED && code <= C.MOS_WHITE) { fg = code - 0x10; mosaic = true; conceal = false; }
    if (code === C.FLASH) flash = true;
    if (code === C.DOUBLE_HEIGHT) { dbl = true; held = 0x20; }
    if (code === C.RELEASE) hold = false;
  }
  return cells;
}

/** Decode a whole page; rows under a double-height row are suppressed (as on air). */
export function decodePage(page) {
  const out = [];
  let skipNext = false;
  for (let y = 0; y < ROWS; y++) {
    if (skipNext) {
      out.push(decodeRow(new Array(COLS).fill(0x20)).map((c) => ({ ...c, hidden: true })));
      skipNext = false;
      continue;
    }
    const row = decodeRow(page[y]);
    out.push(row);
    if (y > 0 && y < ROWS - 1 && row.some((c) => c.dbl && c.control === undefined)) skipNext = true;
  }
  return out;
}

/**
 * Page builder: write text/attributes onto a page with clipping.
 * Tokens: numbers are raw codes, strings are text.
 */
export class PageBuilder {
  constructor() { this.page = blankPage(); }

  put(y, x, ...parts) {
    if (y < 0 || y >= ROWS) return x;
    for (const part of parts) {
      const codes = typeof part === 'number' ? [part] : Array.isArray(part) ? part : textToCodes(part);
      for (const c of codes) {
        if (x >= 0 && x < COLS) this.page[y][x] = c & 0x7f;
        x++;
      }
    }
    return x;
  }

  /** Fill a full row with a background colour band, then write content after it. */
  band(y, bgColor, ...parts) {
    const row = new Array(COLS).fill(0x20);
    this.page[y] = row;
    let x = 0;
    if (bgColor) { x = this.put(y, 0, bgColor, C.NEW_BG); }
    return this.put(y, x, ...parts);
  }

  mosaic(y, x, color, rows) {
    rows.forEach((r, i) => this.put(y + i, x, color, r));
  }

  build() {
    const p = this.page.map((r) => r.slice());
    if (this.links) p.links = this.links;
    return p;
  }
}

/** Pad or truncate text to an exact width (in cells). */
export function fit(text, width, align = 'left') {
  const s = String(text ?? '');
  if (s.length >= width) return s.slice(0, width);
  const pad = width - s.length;
  if (align === 'right') return ' '.repeat(pad) + s;
  if (align === 'center') return ' '.repeat(Math.floor(pad / 2)) + s + ' '.repeat(Math.ceil(pad / 2));
  return s + ' '.repeat(pad);
}

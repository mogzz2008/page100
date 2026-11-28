import { test } from 'node:test';
import assert from 'node:assert/strict';
import { C, decodeRow, decodePage, blankPage, PageBuilder, textToCodes, charToCode, codeToChar, wrap, fit, sixelCode, sixelBits, bitmapToMosaic, isMosaicGlyph, COLS, ROWS } from '../src/teletext.js';

test('page buffer is 25 rows of 40 cells', () => {
  const p = blankPage();
  assert.equal(p.length, ROWS);
  assert.ok(p.every((r) => r.length === COLS && r.every((c) => c === 0x20)));
});

test('alpha colour is set-after: the control cell keeps the old colour', () => {
  const row = decodeRow([C.ALPHA_RED, 0x41, C.ALPHA_GREEN, 0x42]);
  assert.equal(row[0].fg, 7);
  assert.equal(row[1].fg, 1);
  assert.equal(row[2].fg, 1);
  assert.equal(row[3].fg, 2);
});

test('new background is set-at and takes the current foreground', () => {
  const row = decodeRow([C.ALPHA_BLUE, C.NEW_BG, C.ALPHA_YELLOW, 0x41, C.BLACK_BG, 0x42]);
  assert.equal(row[1].bg, 4);
  assert.equal(row[3].bg, 4);
  assert.equal(row[3].fg, 3);
  assert.equal(row[4].bg, 0);
  assert.equal(row[5].bg, 0);
});

test('mosaic mode: sixel codes become graphics, capitals blast through', () => {
  const row = decodeRow([C.MOS_CYAN, 0x7f, 0x41, 0x21]);
  assert.equal(row[1].mosaic, true);
  assert.equal(row[2].mosaic, false); // 0x41 'A' blast-through
  assert.equal(row[3].mosaic, true);
  assert.equal(row[1].fg, 6);
});

test('hold mosaic repeats the last sixel in control cells', () => {
  const row = decodeRow([C.MOS_RED, C.HOLD, 0x7f, C.MOS_GREEN, 0x20]);
  assert.equal(row[3].heldGlyph, true);
  assert.equal(row[3].ch, 0x7f);
});

test('flash, conceal and separated flags propagate', () => {
  const row = decodeRow([C.FLASH, 0x41, C.STEADY, 0x42, C.CONCEAL, 0x43, C.MOS_WHITE, C.SEPARATED, 0x7f]);
  assert.equal(row[1].flash, true);
  assert.equal(row[3].flash, false);
  assert.equal(row[5].conceal, true);
  assert.equal(row[6].conceal, true, 'colour change is set-after, so its own cell is still concealed');
  assert.equal(row[8].separated, true);
  assert.equal(row[8].conceal, false, 'a colour code ends conceal');
});

test('double height suppresses the next row, like a real decoder', () => {
  const p = blankPage();
  p[5] = [C.DOUBLE_HEIGHT, ...textToCodes('BIG')].concat(new Array(36).fill(0x20));
  p[6] = textToCodes('should be hidden'.padEnd(40));
  const d = decodePage(p);
  assert.equal(d[5][1].dbl, true);
  assert.ok(d[6].every((c) => c.hidden));
  assert.ok(!d[7][0].hidden);
});

test('UK G0 set: # and £ swap places, unknown glyphs fold', () => {
  assert.equal(charToCode('£'), 0x23);
  assert.equal(charToCode('#'), 0x5f);
  assert.equal(codeToChar(0x5f), '#');
  assert.equal(charToCode('é'), 'e'.charCodeAt(0));
  assert.equal(charToCode('😀'), 0x3f);
  assert.deepEqual(textToCodes('…'), [0x2e, 0x2e, 0x2e]);
  assert.ok(textToCodes('“Hi” — [ok]').every((c) => c >= 0x20 && c < 0x80));
});

test('wrap respects width and splits monster words', () => {
  const lines = wrap('the quick brown fox jumps over the lazy dog', 10);
  assert.ok(lines.every((l) => l.length <= 10));
  assert.equal(lines.join(' '), 'the quick brown fox jumps over the lazy dog');
  const long = wrap('a'.repeat(25), 10);
  assert.ok(long.every((l) => l.length <= 10));
  assert.equal(long.join('').replace(/-/g, ''), 'a'.repeat(25));
  assert.deepEqual(wrap('', 10), []);
});

test('fit pads, truncates and aligns', () => {
  assert.equal(fit('ab', 4), 'ab  ');
  assert.equal(fit('ab', 4, 'right'), '  ab');
  assert.equal(fit('ab', 5, 'center'), ' ab  ');
  assert.equal(fit('abcdef', 3), 'abc');
});

test('sixel encode/decode round-trips all 64 patterns', () => {
  for (let n = 0; n < 64; n++) {
    const bits = [0, 1, 2, 3, 4, 5].map((i) => Boolean(n & (1 << i)));
    const code = sixelCode(bits);
    assert.ok(isMosaicGlyph(code), `code ${code} must be a mosaic glyph`);
    assert.deepEqual(sixelBits(code), bits);
  }
  assert.equal(sixelCode([true, true, true, true, true, true]), 0x7f);
});

test('bitmapToMosaic packs 2x3 pixels per cell', () => {
  const rows = bitmapToMosaic(['##', '##', '##', '#.', '..', '..']);
  assert.equal(rows.length, 2);
  assert.equal(rows[0][0], 0x7f);
  assert.equal(rows[1][0], sixelCode([true, false, false, false, false, false]));
});

test('PageBuilder clips at the edges and carries fastext links', () => {
  const b = new PageBuilder();
  b.put(3, 38, 'ABCDE');
  b.put(-1, 0, 'nope');
  b.put(30, 0, 'nope');
  b.links = [['X', 101]];
  const p = b.build();
  assert.equal(p[3][38], 0x41);
  assert.equal(p[3][39], 0x42);
  assert.deepEqual(p.links, [['X', 101]]);
  assert.ok(p.every((r) => r.length === 40));
});

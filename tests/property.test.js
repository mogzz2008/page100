// Property-based tests covering Req 1.1-1.4 (phase 2) and Req 3.2 (phase 4).
// Uses fast-check; every property is checked over many random inputs via fc.assert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { encodePage, decodePageHash } from '../src/hash.js';
import { decodeRow, textToCodes, sixelCode, sixelBits, wrap, COLS, ROWS } from '../src/teletext.js';
import { pageTranscript } from '../src/transcript.js';

// Generator that matches the design spec: a 25x40 page of 7-bit codes (0-127).
const anyPage = fc.array(
  fc.array(fc.integer({ min: 0, max: 127 }), { minLength: 40, maxLength: 40 }),
  { minLength: 25, maxLength: 25 },
);

// Req 1.1 — hash round-trip: decodePageHash(encodePage(p)) === p for every 25x40 page.
test('Req 1.1: hash round-trip is lossless for any 25x40 page of 7-bit codes', () => {
  fc.assert(
    fc.property(anyPage, (page) => {
      const decoded = decodePageHash(encodePage(page));
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          assert.equal(
            decoded[y][x],
            page[y][x],
            `mismatch at row ${y} col ${x}: expected ${page[y][x]}, got ${decoded[y][x]}`,
          );
        }
      }
    }),
    { numRuns: 200 },
  );
});

// Req 1.2 — decodeRow always returns exactly 40 cells with fg and bg in 0-7.
test('Req 1.2: decodeRow returns 40 cells with fg/bg in 0-7 for any input row', () => {
  const anyRow = fc.array(fc.integer({ min: 0, max: 127 }), { minLength: 40, maxLength: 40 });
  fc.assert(
    fc.property(anyRow, (row) => {
      const cells = decodeRow(row);
      assert.equal(cells.length, COLS, `expected ${COLS} cells, got ${cells.length}`);
      for (const cell of cells) {
        assert.ok(
          Number.isInteger(cell.fg) && cell.fg >= 0 && cell.fg <= 7,
          `fg out of range: ${cell.fg}`,
        );
        assert.ok(
          Number.isInteger(cell.bg) && cell.bg >= 0 && cell.bg <= 7,
          `bg out of range: ${cell.bg}`,
        );
      }
    }),
    { numRuns: 500 },
  );
});

// Req 1.3 — every code from textToCodes is in 0x20-0x7F.
test('Req 1.3: textToCodes only produces codes in 0x20-0x7F for any string input', () => {
  // Use fc.string to cover arbitrary Unicode, including multi-char fold paths.
  fc.assert(
    fc.property(fc.string({ minLength: 0, maxLength: 100 }), (text) => {
      const codes = textToCodes(text);
      for (const code of codes) {
        assert.ok(
          Number.isInteger(code) && code >= 0x20 && code <= 0x7f,
          `code 0x${code.toString(16)} out of printable range for input ${JSON.stringify(text)}`,
        );
      }
    }),
    { numRuns: 1000 },
  );
});

// Req 1.4 — sixelBits(sixelCode(bits)) === bits for every 6-bit pattern.
test('Req 1.4: sixelBits(sixelCode(bits)) is identity for any 6-bit boolean pattern', () => {
  const anyBits = fc.array(fc.boolean(), { minLength: 6, maxLength: 6 });
  fc.assert(
    fc.property(anyBits, (bits) => {
      const roundTrip = sixelBits(sixelCode(bits));
      assert.deepEqual(
        roundTrip,
        bits,
        `round-trip failed for bits ${JSON.stringify(bits)}`,
      );
    }),
    // 2^6 = 64 possible inputs; 200 runs easily covers the full space.
    { numRuns: 200 },
  );
});

// Req 5.2 — wrap never exceeds column budget and never loses a word.
test('Req 5.2: wrap never exceeds column budget and never loses a word', () => {
  // Build inputs as space-joined arrays of ASCII words, each word ≤38 chars,
  // so no monster-word splitting occurs and the round-trip identity holds.
  const asciiWord = fc.stringMatching(/^[\x21-\x7e]+$/)
    .filter((s) => s.length >= 1 && s.length <= 38);
  const asciiText = fc.array(asciiWord, { minLength: 0, maxLength: 20 })
    .map((words) => words.join(' '));

  fc.assert(
    fc.property(asciiText, (text) => {
      const normalised = text.trim().replace(/\s+/g, ' ');
      const lines = wrap(normalised, 38);

      // Every line fits within the width budget.
      for (const line of lines) {
        assert.ok(
          line.length <= 38,
          `line too long (${line.length}): ${JSON.stringify(line)}`,
        );
      }

      // Rejoining lines must reproduce the normalised text exactly.
      const rejoined = lines.join(' ').trim();
      assert.equal(
        rejoined,
        normalised,
        `text lost/changed after wrap:\n  in:  ${JSON.stringify(normalised)}\n  out: ${JSON.stringify(rejoined)}`,
      );
    }),
    { numRuns: 1000 },
  );
});

// Req 3.2 (phase 4) — FOR ANY 25x40 page buffer, pageTranscript never contains
// a control code (0x00-0x1F in row content) and has at most 23 lines.
test('Req 3.2: pageTranscript has no control codes and at most 23 lines for any page', () => {
  const anyPage25x40 = fc.array(
    fc.array(fc.integer({ min: 0, max: 0x7f }), { minLength: 40, maxLength: 40 }),
    { minLength: 25, maxLength: 25 },
  );

  fc.assert(
    fc.property(anyPage25x40, (page) => {
      const t = pageTranscript(page);

      // At most 23 lines (rows 1-23, some may be suppressed or empty)
      const lines = t.length === 0 ? [] : t.split('\n');
      assert.ok(
        lines.length <= 23,
        `expected <=23 lines, got ${lines.length}`,
      );

      // Each row's content characters must be >= 0x20
      // (\n is the structural row separator, not content)
      for (const row of lines) {
        for (const ch of row) {
          const cp = ch.codePointAt(0);
          assert.ok(
            cp >= 0x20,
            `control code 0x${cp.toString(16)} in transcript row: ${JSON.stringify(row)}`,
          );
        }
      }
    }),
    { numRuns: 500 },
  );
});

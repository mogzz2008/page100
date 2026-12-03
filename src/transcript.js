// Pure transcript function: decodes a 25x40 page buffer to plain text for screen readers.
// No DOM imports. Implements Req 2.1-2.4 / Design §9.
import { decodePage, codeToChar } from './teletext.js';

/**
 * Produce a plain-text transcript of the visible page content.
 *
 * Rules (ETS 300 706 / accessibility spec):
 *   - Rows 0 (header) and 24 (Fastext) are excluded.
 *   - Rows whose first cell has hidden === true (DH continuation) are skipped entirely.
 *   - Mosaic cells (cell.mosaic || cell.heldGlyph) are omitted (output nothing).
 *   - Concealed cells are omitted when reveal === false; included when reveal === true.
 *   - Control cells (ch < 0x20) and spaces (ch === 0x20) → ' '.
 *   - All other cells → codeToChar(cell.ch).
 *   - Trailing spaces are trimmed per row; empty rows are discarded.
 *   - Rows joined with '\n'.
 *   - Result contains no character with codepoint 0x00–0x1F.
 *   - Result has at most 23 lines.
 *
 * @param {number[][]} page  25×40 page buffer (raw 7-bit codes)
 * @param {{ reveal?: boolean }} [options]
 * @returns {string}
 */
export function pageTranscript(page, { reveal = false } = {}) {
  const decoded = decodePage(page);
  const lines = [];

  for (let y = 1; y <= 23; y++) {
    const row = decoded[y];

    // Skip double-height continuation rows
    if (row[0] && row[0].hidden === true) continue;

    let rowText = '';
    for (const cell of row) {
      // Skip concealed cells unless revealed
      if (cell.conceal && !reveal) continue;
      // Skip mosaic cells
      if (cell.mosaic || cell.heldGlyph) continue;
      // Control codes and spaces → space character
      if (cell.ch < 0x20 || cell.ch === 0x20) {
        rowText += ' ';
      } else {
        rowText += codeToChar(cell.ch);
      }
    }

    // Trim trailing spaces
    rowText = rowText.trimEnd();

    // Discard empty rows
    if (rowText.length > 0) {
      lines.push(rowText);
    }
  }

  return lines.join('\n');
}

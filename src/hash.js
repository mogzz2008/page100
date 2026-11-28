// edit.tf-compatible page hashes: 25 rows x 40 cells x 7 bits, packed MSB-first, base64url.
// The same URL format used by the teletext art community since 2014, so pages round-trip
// between Page 100 and edit.tf / zxnet.co.uk/teletext/editor.
import { ROWS, COLS, blankPage } from './teletext.js';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function encodePage(page, meta = 0) {
  const bits = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const v = (page[y]?.[x] ?? 0x20) & 0x7f;
      for (let b = 6; b >= 0; b--) bits.push((v >> b) & 1);
    }
  }
  while (bits.length % 6) bits.push(0);
  let out = '';
  for (let i = 0; i < bits.length; i += 6) {
    let n = 0;
    for (let b = 0; b < 6; b++) n = (n << 1) | bits[i + b];
    out += B64[n];
  }
  return `${meta}:${out}`;
}

export function decodePageHash(hash) {
  const raw = String(hash || '').replace(/^#/, '');
  const data = raw.includes(':') ? raw.slice(raw.indexOf(':') + 1) : raw;
  const page = blankPage();
  if (!data) return page;
  const bits = [];
  for (const ch of data.split(':')[0]) {
    const n = B64.indexOf(ch);
    if (n < 0) throw new Error(`Invalid page hash character "${ch}"`);
    for (let b = 5; b >= 0; b--) bits.push((n >> b) & 1);
  }
  for (let i = 0; i < ROWS * COLS; i++) {
    let v = 0;
    for (let b = 0; b < 7; b++) v = (v << 1) | (bits[i * 7 + b] || 0);
    page[Math.floor(i / COLS)][i % COLS] = bits.length >= (i + 1) * 7 ? v : 0x20;
  }
  return page;
}

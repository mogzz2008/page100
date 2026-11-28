import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodePage, decodePageHash } from '../src/hash.js';
import { blankPage, C } from '../src/teletext.js';
import { indexPage, galleryPages } from '../src/pages.js';

test('blank page encodes to the known edit.tf length (7000 bits -> 1167 chars)', () => {
  const h = encodePage(blankPage());
  assert.match(h, /^0:[A-Za-z0-9_-]{1167}$/);
});

test('round-trips real pages exactly', () => {
  for (const p of [indexPage(), ...galleryPages()]) {
    const back = decodePageHash('#' + encodePage(p));
    assert.deepEqual(back, p.map((r) => r.slice()));
  }
});

test('decodes a hand-made edit.tf hash: first cell red alpha', () => {
  const p = blankPage();
  p[0][0] = C.ALPHA_RED;
  const h = encodePage(p);
  assert.equal(decodePageHash(h)[0][0], C.ALPHA_RED);
  assert.equal(decodePageHash('#' + h)[24][39], 0x20);
});

test('rejects garbage characters, tolerates empty hashes', () => {
  assert.throws(() => decodePageHash('0:@@@@'), /Invalid/);
  assert.deepEqual(decodePageHash(''), blankPage());
  const short = decodePageHash('0:QQ');
  assert.equal(short.length, 25);
});

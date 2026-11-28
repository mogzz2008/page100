import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pressDigit, stepPage, searchSequence, headerRow, resolvePage } from '../src/magazine.js';
import { makeFeeds } from '../src/data.js';
import { COLS } from '../src/teletext.js';

const fx = (n) => JSON.parse(readFileSync(new URL(`../fixtures/${n}`, import.meta.url)));
const offline = makeFeeds({
  fetchImpl: async (url) => {
    if (String(url).startsWith('http')) throw new Error('offline');
    return { ok: true, json: async () => fx(String(url).split('/').pop()) };
  },
  fixtureBase: 'fixtures/',
});

test('three-digit entry, magazines 1-8 only', () => {
  let s = pressDigit('', 3); assert.equal(s.entry, '3');
  s = pressDigit(s.entry, 0); assert.equal(s.entry, '30');
  s = pressDigit(s.entry, 0); assert.ok(s.complete); assert.equal(s.target, 300);
  assert.equal(pressDigit('', 0).entry, '');
  assert.equal(pressDigit('', 9).entry, '');
  assert.equal(pressDigit('123', 4).entry, '4');
  assert.equal(pressDigit('1', 'x').entry, '1');
});

test('page stepping wraps 100 <-> 899', () => {
  assert.equal(stepPage(100, -1), 899);
  assert.equal(stepPage(899, 1), 100);
  assert.equal(stepPage(300, 1), 301);
});

test('search sequence always lands on the target', () => {
  for (const [a, b] of [[100, 300], [888, 101], [400, 400]]) {
    const s = searchSequence(a, b, 10);
    assert.equal(s.at(-1), b);
    assert.ok(s.every((n) => n >= 100 && n <= 899));
  }
});

test('header row is exactly 40 cells and shows page + clock', () => {
  const row = headerRow({ entry: '300', showing: 300, now: new Date('2026-11-27T23:04:33Z') });
  assert.equal(row.length, COLS);
  const s = row.map((c) => (c >= 0x20 ? String.fromCharCode(c) : ' ')).join('');
  assert.match(s, /P300/);
  assert.match(s, /PAGE100/);
  assert.match(s, /18:04\/33/);
});

test('routing resolves every advertised page offline', async () => {
  for (const n of [100, 101, 102, 110, 300, 301, 309, 310, 311, 312, 400, 401, 500, 600, 700, 888]) {
    const r = await resolvePage(n, offline, { now: new Date('2026-11-27T12:00:00') });
    assert.ok(r.pages.length >= 1, `page ${n}`);
    assert.ok(!r.missing, `page ${n} should exist`);
  }
  const miss = await resolvePage(555, offline);
  assert.ok(miss.missing);
  assert.equal((await resolvePage(700, offline)).editor, true);
  assert.equal((await resolvePage(401, offline)).input, 'city');
  assert.match((await resolvePage(102, offline)).link, /news\.ycombinator\.com\/item\?id=\d+/);
});

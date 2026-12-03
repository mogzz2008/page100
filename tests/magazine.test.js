import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pressDigit, stepPage, searchSequence, headerRow, resolvePage } from '../src/magazine.js';
import { makeFeeds } from '../src/data.js';
import { COLS, decodePage } from '../src/teletext.js';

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
  for (const n of [100, 101, 102, 110, 300, 301, 309, 310, 311, 312, 320, 321, 400, 401, 500, 600, 700, 801, 888]) {
    const r = await resolvePage(n, offline, { now: new Date('2026-11-27T12:00:00') });
    assert.ok(r.pages.length >= 1, `page ${n}`);
    assert.ok(!r.missing, `page ${n} should exist`);
  }
  const miss = await resolvePage(555, offline);
  assert.ok(miss.missing);
  assert.equal((await resolvePage(700, offline)).editor, true);
  assert.equal((await resolvePage(401, offline)).input, 'city');
  assert.match((await resolvePage(102, offline)).link, /news\.ycombinator\.com\/item\?id=\d+/);
  // 320 and 321 must fall back to recorded fixtures offline
  const r320 = await resolvePage(320, offline, { now: new Date('2026-11-27T12:00:00') });
  assert.equal(r320.live, false, '320 is recorded feed offline');
  const r321 = await resolvePage(321, offline, { now: new Date('2026-11-27T12:00:00') });
  assert.equal(r321.live, false, '321 is recorded feed offline');
});

test('page 801 resolves to 1 page, falls back to recorded feed offline', async () => {
  const r = await resolvePage(801, offline, { now: new Date('2026-11-27T12:00:00') });
  assert.ok(!r.missing, '801 should exist');
  assert.equal(r.pages.length, 1, '801 is one page');
  assert.equal(r.pages[0].length, 25, '25 rows');
  assert.ok(r.pages[0].every((row) => row.length === 40), 'each row 40 cells');
  // offline feed always falls back to fixture, so live is false
  assert.equal(r.live, false, '801 is recorded feed offline');
});

test('page 666 resolves to 4 or more subpages', async () => {
  const r = await resolvePage(666, offline);
  assert.ok(!r.missing, '666 should exist');
  assert.ok(r.pages.length >= 4, `expected >=4 subpages, got ${r.pages.length}`);
  for (const page of r.pages) {
    assert.equal(page.length, 25, 'each subpage has 25 rows');
    assert.ok(page.every((row) => row.length === COLS), 'each row is 40 cells');
  }
});

test('index page 100 does not mention 666', async () => {
  const r = await resolvePage(100, offline);
  assert.equal(r.pages.length, 1);
  const flat = r.pages[0].flat();
  // Scan for the byte sequence '6','6','6' (0x36,0x36,0x36)
  const cells = flat.map((c) => String.fromCharCode(c)).join('');
  assert.ok(!cells.includes('666'), 'index must not contain the digits 666');
});

test('page 888 contains concealed cells hinting at the ghost page', async () => {
  const r = await resolvePage(888, offline);
  assert.equal(r.pages.length, 1);
  const decoded = decodePage(r.pages[0]);
  const allCells = decoded.flat();
  assert.ok(allCells.some((c) => c.conceal), '888 should have at least one concealed cell');
  // The concealed hint must not spell out "666" in plain visible characters
  const visible = allCells.filter((c) => !c.conceal).map((c) => String.fromCharCode(c.char)).join('');
  assert.ok(!visible.includes('666'), '666 must not appear in non-concealed text on 888');
});

// ---- Task B5: stationCheck feed loader ----

test('stationCheck feed resolves offline with ene and eq arrays', async () => {
  const r = await offline.stationCheck();
  assert.equal(r.live, false, 'offline → recorded feed');
  assert.ok(Array.isArray(r.data.ene), 'data.ene is array');
  assert.ok(Array.isArray(r.data.eq), 'data.eq is array');
  assert.ok(r.data.eq.length > 0, 'data.eq has records');
});

// ---- Task C1: routing for page 330 ----

test('resolvePage(330) returns station prompt page', async () => {
  const r = await resolvePage(330, offline);
  assert.equal(r.input, 'station', 'input mode is station');
  assert.equal(r.pages.length, 1, 'one page (prompt)');
  assert.equal(r.pages[0].length, 25, '25 rows');
  assert.ok(r.pages[0].every((row) => row.length === 40), 'each row 40 cells');
  assert.equal(r.live, true, '330 starts in prompt mode (not feed-dependent)');
});

test('routing resolves page 330 in the advertised-pages list', async () => {
  for (const n of [100, 101, 102, 110, 300, 301, 309, 310, 311, 312, 320, 321, 330, 400, 401, 500, 600, 700, 801, 888]) {
    const r = await resolvePage(n, offline, { now: new Date('2026-11-27T12:00:00') });
    assert.ok(r.pages.length >= 1, `page ${n} has pages`);
    assert.ok(!r.missing, `page ${n} should exist`);
  }
});

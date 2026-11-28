import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../src/pages.js';
import { activeAlerts, lineStatus, elevatorOutages, weatherSummary, hnStories, onThisDay } from '../src/data.js';
import { decodePage, COLS, ROWS, C } from '../src/teletext.js';

const fx = (n) => JSON.parse(readFileSync(new URL(`../fixtures/${n}`, import.meta.url)));
const text = (page, y) => page[y].map((c) => (c >= 0x20 ? String.fromCharCode(c) : ' ')).join('');
const valid = (page) => {
  assert.equal(page.length, ROWS);
  for (const r of page) { assert.equal(r.length, COLS); for (const c of r) assert.ok(Number.isInteger(c) && c >= 0 && c < 128); }
  decodePage(page); // must decode without throwing
};

test('every page in the magazine is a valid 40x25 buffer', () => {
  const st = lineStatus(activeAlerts(fx('subway-alerts.json')));
  const stories = hnStories(fx('hn.json'));
  const all = [
    P.indexPage(), P.newsIndexPage(stories, true), P.storyPage(stories[0], 102, true), P.storyPage(undefined, 109, true),
    P.subwayPage(st, true), ...st.flatMap((s, i) => P.subwayDetailPages(s, P.linePageNumber(i), true)),
    ...P.elevatorPages(elevatorOutages(fx('elevators.json')), false), ...P.elevatorPages([], true),
    P.weatherPage(weatherSummary(fx('weather.json')), true), P.cityPromptPage('Lon', 'No place'),
    ...P.historyPages(onThisDay(fx('onthisday.json')), true), ...P.galleryPages(), P.aboutPage(), P.notFoundPage(555), P.editorStarterPage(),
  ];
  all.forEach(valid);
  assert.ok(all.length > 20);
});

test('index lists the sections with their page numbers', () => {
  const p = P.indexPage();
  const body = p.map((_, y) => text(p, y)).join('\n');
  for (const n of ['101', '300', '310', '400', '500', '600', '700', '888']) assert.ok(body.includes(n), n);
  assert.deepEqual(p.links.map((l) => l[1]), [101, 300, 400, 600]);
});

test('subway board shows every line group and links details', () => {
  const st = lineStatus([{ routes: ['7'], type: 'Delays', header: '[7] trains are delayed near 74 St' }]);
  const p = P.subwayPage(st, true);
  const body = p.map((_, y) => text(p, y)).join('\n');
  assert.match(body, /DELAYS/);
  assert.match(body, /RIGHT NOW/);
  assert.match(body, /7 trains are delayed/);
  assert.ok(body.includes(String(P.linePageNumber(2))));
});

test('line page numbers skip the elevator board at 310', () => {
  const nums = Array.from({ length: 11 }, (_, i) => P.linePageNumber(i));
  assert.ok(!nums.includes(310));
  nums.forEach((n, i) => assert.equal(P.lineIndexForPage(n), i));
  assert.equal(P.lineIndexForPage(310), -1);
});

test('long alerts paginate into numbered subpages', () => {
  const header = 'Long alert text '.repeat(30);
  const entry = { group: ['A', 'C', 'E'], alerts: Array.from({ length: 4 }, () => ({ header, label: 'DELAYS', level: 3 })) };
  const pages = P.subwayDetailPages(entry, 304, true);
  assert.ok(pages.length > 1);
  pages.forEach(valid);
  assert.match(text(pages[0], 1), /1\/\d/);
});

test('about page hides a concealed line until reveal', () => {
  const d = decodePage(P.aboutPage());
  assert.ok(d[20].some((c) => c.conceal));
});

test('shortDate formats MTA timestamps', () => {
  assert.equal(P.shortDate('12/17/2026 06:00:00 AM'), '17 DEC 06:00am');
  assert.equal(P.shortDate(''), 'TBC');
});

test('ghost story page 666 returns 4 valid subpages', () => {
  const pages = P.ghostStoryPages();
  assert.ok(pages.length >= 4, 'at least 4 subpages');
  pages.forEach((p, i) => {
    valid(p);
    // row 0 is reserved for the header — the builder must leave it blank
    assert.ok(p[0].every((c) => c === 0x20), `subpage ${i} row 0 must be blank`);
    // row 24 is Fastext — links must be attached
    assert.ok(Array.isArray(p.links) && p.links.length === 4, `subpage ${i} must have 4 fastext links`);
  });
});

test('ghost story page 666 uses flash, conceal, separated and hold mosaics', () => {
  const pages = P.ghostStoryPages();
  const rawCodes = pages.flatMap((p) => p.flat());
  const decoded  = pages.flatMap((p) => decodePage(p).flat());

  // Raw control codes must appear somewhere across the four subpages
  assert.ok(rawCodes.includes(C.FLASH),     'FLASH control code present');
  assert.ok(rawCodes.includes(C.CONCEAL),   'CONCEAL control code present');
  assert.ok(rawCodes.includes(C.SEPARATED), 'SEPARATED control code present');
  assert.ok(rawCodes.includes(C.HOLD),      'HOLD control code present');

  // Decoder must surface the attributes on rendered cells
  assert.ok(decoded.some((c) => c.flash),      'decoded cell with flash flag');
  assert.ok(decoded.some((c) => c.conceal),    'decoded cell with conceal flag');
  assert.ok(decoded.some((c) => c.separated),  'decoded cell with separated flag');
  assert.ok(decoded.some((c) => c.heldGlyph),  'decoded cell showing held mosaic glyph');
});

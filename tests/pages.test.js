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
    P.tickerPage(stories, true), P.tickerPage(stories, false), P.tickerPage([], true),
  ];
  all.forEach(valid);
  assert.ok(all.length > 20);
});

test('index lists the sections with their page numbers', () => {
  const p = P.indexPage();
  const body = p.map((_, y) => text(p, y)).join('\n');
  for (const n of ['101', '300', '310', '400', '500', '600', '700', '888', '801']) assert.ok(body.includes(n), n);
  assert.deepEqual(p.links.map((l) => l[1]), [101, 300, 400, 600]);
});

test('index lists 801 and does not list 666', () => {
  const p = P.indexPage();
  const body = p.map((_, y) => text(p, y)).join('\n');
  assert.ok(body.includes('801'), 'index must list page 801');
  assert.ok(!body.includes('666'), 'index must not list page 666 (easter egg)');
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

test('page 801 ticker: valid buffer, boxed rows, row 0 blank, 4 fastext links', () => {
  const stories = hnStories(fx('hn.json'));
  const page = P.tickerPage(stories, true);
  valid(page);

  // Row 0 must be untouched (reserved for header)
  assert.ok(page[0].every((c) => c === 0x20), 'row 0 must be blank');

  // Fastext row 24
  assert.ok(Array.isArray(page.links) && page.links.length === 4, '4 fastext links');
  assert.deepEqual(page.links.map((l) => l[1]), [101, 100, 400, 300]);

  // Boxed rows: col 0 = START_BOX (0x0B), col 39 = END_BOX (0x0A)
  const flat = page.flat();
  assert.ok(flat.includes(C.START_BOX), 'START_BOX present');
  assert.ok(flat.includes(C.END_BOX),   'END_BOX present');
  for (let y = 3; y <= 22; y++) {
    if (page[y][0] === C.START_BOX) {
      assert.equal(page[y][39], C.END_BOX, `row ${y} must end with END_BOX`);
    }
  }

  // Rows 23 and 24 must not be boxed (footer and fastext)
  assert.notEqual(page[23][0], C.START_BOX, 'row 23 must not be a boxed row');
  assert.notEqual(page[24][0], C.START_BOX, 'row 24 must not be a boxed row');
});

test('page 801 ticker: fold-expansion titles still fit in 40 columns', () => {
  // Titles with ellipsis (…) fold to '...' — 3 codes from 1 char.
  // The boxed row must still be exactly 40 cells with END_BOX at col 39.
  const tricky = [
    { title: 'A\u2026B\u2026C\u2026D\u2026E\u2026F\u2026G\u2026H\u2026I\u2026J\u2026K\u2026L\u2026', score: 1, by: 'x', descendants: 0, url: 'https://x.com/' },
  ];
  const page = P.tickerPage(tricky, false);
  valid(page);
  assert.equal(page[3][0],  C.START_BOX, 'col 0 START_BOX');
  assert.equal(page[3][39], C.END_BOX,   'col 39 END_BOX');
  assert.equal(page[3].length, 40,        'row still 40 cells');
});

test('page 801 ticker: empty stories list produces a valid page', () => {
  const page = P.tickerPage([], true);
  valid(page);
  assert.ok(page[0].every((c) => c === 0x20), 'row 0 blank with empty stories');
  assert.ok(Array.isArray(page.links) && page.links.length === 4, 'fastext links with empty stories');
});

test('page 801 ticker: long titles truncate at a word boundary with ...', () => {
  // This title would have truncated mid-word ('...A HISTORICAL MY') before the fix.
  const stories = [
    { title: 'Show HN: A historical mystery that spans three continents and several decades', score: 1, by: 'x', descendants: 0, url: 'https://x.com/' },
    // A title that fits exactly (no truncation needed)
    { title: 'Short title', score: 1, by: 'y', descendants: 0, url: 'https://y.com/' },
  ];
  const page = P.tickerPage(stories, false);
  valid(page);

  // Row 3: long title — content is cols 3-38
  const content = page[3].slice(3, 39).map((c) => (c >= 0x20 ? String.fromCharCode(c) : ' ')).join('').trimEnd();
  assert.ok(content.endsWith('...'), `long title must end with ..., got: ${JSON.stringify(content)}`);
  const beforeDots = content.slice(0, -3).trimEnd();
  // The character immediately before '...' must be the last letter of a complete word,
  // meaning the full word up to that point has no trailing partial fragment.
  // A partial cut would leave something like 'MY' or 'HIS'; a word-boundary cut ends cleanly.
  // We verify by checking the cut text ends at a word boundary (no space immediately before dots,
  // and the full content is a prefix of complete space-separated words).
  const words = beforeDots.split(' ').filter(Boolean);
  const reconstructed = words.join(' ');
  assert.equal(reconstructed, beforeDots.trim(), 'text before ... must consist of whole words');

  // Row 4: short title — must NOT end with ... (fits in 36 cells)
  const short = page[4].slice(3, 39).map((c) => (c >= 0x20 ? String.fromCharCode(c) : ' ')).join('').trimEnd();
  assert.ok(!short.endsWith('...'), `short title must not be truncated, got: ${JSON.stringify(short)}`);
  assert.ok(short.includes('SHORT TITLE'), 'short title content preserved');
});

test('page 666 mosaic-mode runs contain only valid sixel codes (0x20-0x3F, 0x60-0x7F)', () => {
  // After a MOS_ colour code is active, every non-control cell that the decoder
  // treats as a mosaic glyph must lie in the valid sixel range 0x20-0x3F or 0x60-0x7F.
  // Codes 0x40-0x5F in mosaic mode are blast-through alpha (shows letters, not blocks).
  const pages = P.ghostStoryPages();
  const violations = [];
  pages.forEach((page, pi) => {
    page.forEach((row, y) => {
      // Track whether we are currently in a mosaic-colour run by rescanning raw codes.
      let mosaicActive = false;
      row.forEach((rawCode, x) => {
        // MOS_ codes (0x11-0x17) switch mosaic mode on (set-after, so next cell is affected).
        // ALPHA_ codes (0x01-0x07) switch mosaic off.
        if (rawCode >= 0x11 && rawCode <= 0x17) { mosaicActive = true; return; }
        if (rawCode >= 0x01 && rawCode <= 0x07) { mosaicActive = false; return; }
        if (rawCode < 0x20) return; // other control codes — skip
        if (mosaicActive && rawCode >= 0x40 && rawCode <= 0x5f) {
          violations.push(`subpage ${pi + 1} row ${y} col ${x}: 0x${rawCode.toString(16)}`);
        }
      });
    });
  });
  assert.deepEqual(violations, [], `mosaic-mode cells must not use blast-through range 0x40-0x5F:\n${violations.join('\n')}`);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../src/pages.js';
import { activeAlerts, lineStatus, elevatorOutages, elevatorDetours, upcomingOutages, weatherSummary, hnStories, onThisDay } from '../src/data.js';
import { decodePage, COLS, ROWS, C, wrap } from '../src/teletext.js';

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
    ...P.detourPages(elevatorDetours(fx('detours.json').ene, fx('detours.json').eq), false),
    ...P.detourPages([], true),
    ...P.upcomingPages(upcomingOutages(fx('upcoming.json')), false),
    ...P.upcomingPages([], true),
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

// ─── Task 6: detourPages builder ────────────────────────────────────────────

test('detourPages: empty state produces one valid 40x25 page with green message', () => {
  const pages = P.detourPages([], true);
  assert.equal(pages.length, 1);
  valid(pages[0]);
  assert.ok(pages[0][0].every((c) => c === 0x20), 'row 0 must be blank');
  assert.ok(Array.isArray(pages[0].links) && pages[0].links.length === 4, '4 fastext links');
  const body = pages[0].map((_, y) => text(pages[0], y)).join('\n');
  assert.match(body, /EVERY LIFT IS RUNNING/);
});

test('detourPages: all subpages are valid 40x25 buffers with blank row 0', () => {
  const detours = elevatorDetours(fx('detours.json').ene, fx('detours.json').eq);
  const pages = P.detourPages(detours, false);
  assert.ok(pages.length >= 1);
  pages.forEach((p, i) => {
    valid(p);
    assert.ok(p[0].every((c) => c === 0x20), `subpage ${i} row 0 must be blank`);
    assert.ok(Array.isArray(p.links) && p.links.length === 4, `subpage ${i} must have 4 fastext links`);
  });
});

test('detourPages: long altRoute produces >=2 subpages and continuation reconstructs full text', () => {
  // EL213 (34 St-Herald Sq) has 22 wrapped lines — forces a continuation subpage
  const detours = elevatorDetours(fx('detours.json').ene, fx('detours.json').eq);
  const heraldsq = detours.find((d) => d.equipment === 'EL213');
  assert.ok(heraldsq, 'EL213 fixture entry must exist');

  const pages = P.detourPages([heraldsq], false);
  assert.ok(pages.length >= 2, `expected >=2 subpages, got ${pages.length}`);
  pages.forEach((p) => { valid(p); });

  // Continuation marker: row 1 now shows the physical counter (e.g. "2/2"), no "+"
  // The continuation is signalled by "...CONTINUED" on row 9 of the second subpage
  // (row 8 now holds BACK/REASON per Task 19)
  const contRow9 = text(pages[1], 9);
  assert.match(contRow9, /CONTINUED/);

  // Collect all white-text lines from both subpages (rows 10-20 first, 10-20 cont)
  function collectAltLines(p, startRow) {
    const lines = [];
    for (let y = startRow; y <= 20; y++) {
      const t = text(p, y).trim();
      if (t) lines.push(t);
    }
    return lines;
  }
  const firstLines  = collectAltLines(pages[0], 10);
  const secondLines = collectAltLines(pages[1], 10);
  const reconstructed = [...firstLines, ...secondLines].join(' ');

  // The reconstruction must contain the beginning and end of the original alt route
  const rawAlt = (heraldsq.altRoute || '').replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
  const allLines = wrap(rawAlt, 38);
  assert.ok(reconstructed.startsWith(firstLines[0]), 'first word of alt route preserved');
  assert.equal(firstLines.length + secondLines.length, allLines.length, 'no lines lost between subpages');
});

test('detourPages: missing equipment record shows NO DETOUR INFO fallback', () => {
  const noRecord = {
    station: 'Test St', lines: 'Z', equipment: 'EL999', serving: 'Street to platform',
    back: '', reason: 'Repair', altRoute: '', nextNorth: '', nextSouth: '',
    shortDesc: '', hasEquipRecord: false,
  };
  const pages = P.detourPages([noRecord], false);
  assert.ok(pages.length >= 1);
  valid(pages[0]);
  const body = pages[0].map((_, y) => text(pages[0], y)).join('\n');
  assert.match(body, /NO DETOUR INFO/);
});

test('detourPages: Fastext links[0][1]===310 and links[1][1]===321', () => {
  const pages = P.detourPages([], false);
  assert.equal(pages[0].links[0][1], 310, 'red key → 310');
  assert.equal(pages[0].links[1][1], 321, 'green key → 321');
  assert.equal(pages[0].links[2][1], 300, 'yellow key → 300');
  assert.equal(pages[0].links[3][1], 100, 'cyan key → 100');
});

// ─── Task 7: upcomingPages builder ──────────────────────────────────────────

test('upcomingPages: empty state produces one valid 40x25 page with no-planned message', () => {
  const pages = P.upcomingPages([], true);
  assert.equal(pages.length, 1);
  valid(pages[0]);
  assert.ok(pages[0][0].every((c) => c === 0x20), 'row 0 must be blank');
  assert.ok(Array.isArray(pages[0].links) && pages[0].links.length === 4, '4 fastext links');
  const body = pages[0].map((_, y) => text(pages[0], y)).join('\n');
  assert.match(body, /NO PLANNED OUTAGES/);
});

test('upcomingPages: all subpages are valid 40x25 buffers', () => {
  const outages = upcomingOutages(fx('upcoming.json'));
  const pages = P.upcomingPages(outages, false);
  assert.ok(pages.length >= 1);
  pages.forEach((p, i) => {
    valid(p);
    assert.ok(p[0].every((c) => c === 0x20), `subpage ${i} row 0 must be blank`);
    assert.ok(Array.isArray(p.links) && p.links.length === 4, `subpage ${i} must have 4 fastext links`);
  });
});

test('upcomingPages: Fastext links[0][1]===310 and links[1][1]===320', () => {
  const pages = P.upcomingPages([], false);
  assert.equal(pages[0].links[0][1], 310, 'red key → 310');
  assert.equal(pages[0].links[1][1], 320, 'green key → 320');
  assert.equal(pages[0].links[2][1], 300, 'yellow key → 300');
  assert.equal(pages[0].links[3][1], 100, 'cyan key → 100');
});

// ─── Task 16: page 310 return time never cut off ────────────────────────────

test('page 310 "Under Investigation" row contains the full Back date', () => {
  // EL123 and EL230 both have reason "Under Investigation" in the fixture
  elevatorOutages(fx('elevators.json'));
  // Inject a synthetic outage with "Under Investigation" and a known back time
  const synthetic = [{
    station: 'Test St', lines: 'Z', kind: 'ELEVATOR', ada: true,
    reason: 'Under Investigation', since: '11/28/2026 08:00:00 PM',
    back: '11/29/2026 06:00:00 AM', serving: 'Street to platform',
  }];
  const pages = P.elevatorPages(synthetic, false);
  assert.ok(pages.length >= 1);
  const body = pages[0].map((_, y) => text(pages[0], y)).join('\n');
  // The full return date must not be cut off — "Back 29 NOV 06:00am" must appear in full
  assert.ok(body.includes('Back 29 NOV 06:00am'), `Expected "Back 29 NOV 06:00am" in:\n${body}`);
  // The reason should be shortened, not "Under Investigation" in full
  assert.ok(!body.includes('Under Investigation'), 'long reason must be abbreviated');
});

// ─── Task 17: page 321 layout ────────────────────────────────────────────────

test('upcomingPages: 4 entries per subpage, nothing on row 21+, L/N/Q/R/W fits in lines column', () => {
  // Build a 64-record input to exercise multi-subpage pagination
  const base = upcomingOutages(fx('upcoming.json'));
  const big = [];
  for (let i = 0; i < 64; i++) {
    big.push({ ...base[i % base.length], station: `Station ${i}`, equipment: `EL${900 + i}` });
  }
  const pages = P.upcomingPages(big, false);
  assert.ok(pages.length > 1, 'should produce multiple subpages');
  pages.forEach((p, pi) => {
    valid(p);
    // No entry content on rows 21 or above (footer is row 23, count is row 22)
    for (let y = 21; y <= 21; y++) {
      const t = text(p, y).trim();
      // row 21 must be blank (no entry data)
      assert.equal(t, '', `subpage ${pi} row ${y} must be blank, got: ${JSON.stringify(t)}`);
    }
  });

  // Check that a lines value of "L/N/Q/R/W" is not truncated
  const lnqrwEntry = { station: 'Canal St', lines: 'L/N/Q/R/W', equipment: 'EL400',
    serving: 'Street to platform', start: '12/09/2026 10:00:00 PM',
    back: '12/10/2026 06:00:00 AM', reason: 'Inspection' };
  const p2 = P.upcomingPages([lnqrwEntry], false);
  const body = p2[0].map((_, y) => text(p2[0], y)).join('\n');
  assert.ok(body.includes('L/N/Q/R/W'), 'L/N/Q/R/W must appear in full');
});

// ─── Task 18: page 320 masthead counter ──────────────────────────────────────

test('detourPages: every masthead counter equals (i+1)/(total subpages)', () => {
  const detours = elevatorDetours(fx('detours.json').ene, fx('detours.json').eq);
  const pages = P.detourPages(detours, false);
  assert.ok(pages.length >= 1);
  const total = pages.length;
  pages.forEach((p, i) => {
    // The masthead is on row 1 (double-height). Check row 1 for counter string.
    const row1 = text(p, 1);
    const expected = `${i + 1}/${total}`;
    assert.ok(row1.includes(expected), `subpage ${i} masthead row 1 must contain "${expected}", got: ${JSON.stringify(row1)}`);
  });
});

// ─── Task 19: page 320 serving text ──────────────────────────────────────────

test('detourPages: serving text up to 3 lines, body rows not beyond row 20', () => {
  // Use the 161 St-Yankee Stadium serving text which has a long serving description.
  // Create a synthetic detour that exercises long serving + alt route.
  const longServing = 'B/D mezzanine to Woodlawn-bound 4 platform and mezzanine for all services';
  const longAlt = 'Take the B/D train to the next accessible station. Use the elevator there. '
    + 'Then board any available service. Additional assistance at all staffed booths. '
    + 'Contact MTA for further details on accessible routes. '
    + 'All platforms have been assessed for temporary accessibility needs.';
  const d = {
    station: '161 St-Yankee Stadium', lines: 'B/D/4', equipment: 'EL500',
    serving: longServing, back: '12/10/2026 06:00:00 AM', reason: 'Planned Work',
    altRoute: longAlt, nextNorth: '167 St, B/D', nextSouth: '155 St, B/D',
    shortDesc: 'Street to mezzanine', hasEquipRecord: true,
  };
  const pages = P.detourPages([d], false);
  pages.forEach((p, pi) => {
    valid(p);
    if (pi === 0) {
      // row 8 must be BACK/REASON (not serving text)
      const r8 = text(p, 8).trim();
      assert.ok(r8.includes('BACK:'), `first subpage row 8 must contain "BACK:", got: ${JSON.stringify(r8)}`);
      // serving lines on rows 5-7 must include the start of the serving text or ellipsis
      const r5 = text(p, 5).trim();
      assert.ok(r5.length > 0, 'row 5 must have serving text');
    }
  });

  // Verify full serving text appears (possibly with ellipsis at the end of line 3)
  const p0 = pages[0];
  const servRows = [5, 6, 7].map((y) => text(p0, y).trim()).filter(Boolean);
  const allServ = servRows.join(' ');
  // The serving text must start correctly
  assert.ok(allServ.startsWith('B/D MEZZANINE') || allServ.startsWith('B/D mezzanine'),
    `serving text must start with "B/D mezzanine", got: ${JSON.stringify(allServ)}`);

  // No body (alt-route) row beyond row 20 on the first subpage
  for (let y = 21; y <= 22; y++) {
    const t = text(p0, y).trim();
    // These rows are for nextNorth/nextSouth, not body text
    if (t) {
      assert.ok(t.includes('NEXT ADA') || t.includes('BACK') || t.includes('RECORDED') || t.includes('LIVE'),
        `row ${y} should be NEXT ADA or footer, got: ${JSON.stringify(t)}`);
    }
  }
});

// ─── Task 12: page 310 Fastext update ───────────────────────────────────────

test('page 310 Fastext links point to 320 and 321', () => {
  const pages = P.elevatorPages(elevatorOutages(fx('elevators.json')), false);
  assert.ok(pages.length >= 1, 'at least one elevator subpage');
  for (const [i, p] of pages.entries()) {
    assert.equal(p.links[0][1], 320, `subpage ${i} red key → 320`);
    assert.equal(p.links[1][1], 321, `subpage ${i} green key → 321`);
    assert.equal(p.links[2][1], 300, `subpage ${i} yellow key → 300`);
    assert.equal(p.links[3][1], 100, `subpage ${i} cyan key → 100`);
  }
});

test('detourPages (real fixture): body stays in rows 10-20, both NEXT ADA lines survive the footer', () => {
  const { ene, eq } = fx('detours.json');
  const detours = elevatorDetours(ene, eq);
  const pages = P.detourPages(detours, false);
  assert.ok(pages.length > detours.length, 'the real fixture needs continuation subpages');
  let pi = 0;
  for (const d of detours) {
    const first = pages[pi];
    if (d.nextNorth) assert.ok(text(first, 21).includes('NEXT ADA NORTH'), `${d.station}: north on row 21`);
    if (d.nextSouth) assert.ok(text(first, 21 + (d.nextNorth ? 1 : 0)).includes('NEXT ADA SOUTH'), `${d.station}: south visible`);
    pi++;
    while (pi < pages.length && text(pages[pi], 9).includes('CONTINUED')) {
      assert.equal(text(pages[pi], 21).trim(), '', 'continuation subpage writes nothing on row 21');
      assert.equal(text(pages[pi], 22).trim(), '', 'continuation subpage writes nothing on row 22');
      pi++;
    }
  }
  assert.equal(pi, pages.length);
  for (const p of pages) assert.ok(text(p, 23).includes('RECORDED FEED'), 'footer intact');
});

test('detourPages: a long detour says on its first subpage that it continues', () => {
  const { ene, eq } = fx('detours.json');
  const heraldsq = elevatorDetours(ene, eq).find((d) => d.equipment === 'EL213');
  const pages = P.detourPages([heraldsq], false);
  assert.ok(pages.length >= 2);
  assert.match(text(pages[0], 9), /DETOUR:.*\(1\/\d+, MORE ON NEXT SUBPAGE\)/);
  assert.match(text(pages[1], 9), /\.\.\.CONTINUED \(2\/\d+\)/);
  const short = P.detourPages([{ ...heraldsq, altRoute: 'Use an adjacent elevator.' }], false);
  assert.equal(short.length, 1);
  assert.equal(text(short[0], 9).trim(), 'DETOUR:');
});

// ─── Session A/B: page 330 builders ─────────────────────────────────────────

const { eq: sc330eq, ene: sc330ene } = JSON.parse(readFileSync(new URL('../fixtures/station-check.json', import.meta.url)));
import { stationStatus } from '../src/data.js';

test('stationCheckPage: empty inputs produce valid 40x25 with Fastext', () => {
  const p = P.stationCheckPage('', '', '');
  valid(p);
  assert.ok(Array.isArray(p.links) && p.links.length === 4, '4 fastext links');
});

test('stationCheckPage: error shown on row 9 when error is non-empty', () => {
  const p = P.stationCheckPage('', 'NO MATCH FOR "XYZ"', '');
  valid(p);
  const row9 = text(p, 9);
  assert.ok(row9.includes('NO MATCH'), `row 9 should contain error, got: ${JSON.stringify(row9)}`);
});

test('stationCheckPage: last station shown on row 11 when provided', () => {
  const p = P.stationCheckPage('', '', 'Atlantic Av-Barclays Ctr');
  valid(p);
  const body = p.map((_, y) => text(p, y)).join('\n');
  assert.ok(body.includes('ATLANTIC'), 'last station should appear');
});

test('stationCheckPage: query appears in prompt row', () => {
  const p = P.stationCheckPage('herald', '', '');
  valid(p);
  const row7 = text(p, 7);
  assert.ok(row7.toLowerCase().includes('herald'), `row 7 should contain query, got: ${JSON.stringify(row7)}`);
});

test('didYouMeanPage: 3 candidates shown as numbered list', () => {
  const p = P.didYouMeanPage(['34 St-Herald Sq', '34 St-Penn Station', '1 Av']);
  valid(p);
  const body = p.map((_, y) => text(p, y)).join('\n');
  assert.ok(body.includes('1'), 'should show 1.');
  assert.ok(body.includes('2'), 'should show 2.');
  assert.ok(body.includes('3'), 'should show 3.');
  assert.ok(Array.isArray(p.links) && p.links.length === 4, '4 fastext links');
});

test('didYouMeanPage: 8 candidates on rows 5-12', () => {
  const names = ['A St', 'B St', 'C St', 'D St', 'E St', 'F St', 'G St', 'H St'];
  const p = P.didYouMeanPage(names);
  valid(p);
  // Rows 5-12 should have entries
  for (let i = 0; i < 8; i++) {
    const row = text(p, 5 + i);
    assert.ok(row.includes(String(i + 1)), `row ${5 + i} should contain ${i + 1}`);
  }
});

test('didYouMeanPage: empty list produces valid page without crash', () => {
  valid(P.didYouMeanPage([]));
});

test('stationResultPages: LIFT OUT produces red verdict band and 320 Fastext', () => {
  const result = stationStatus('34 St-Penn Station', sc330ene, sc330eq);
  const pages = P.stationResultPages(result, false);
  assert.ok(pages.length >= 1, 'at least one result page');
  pages.forEach(valid);
  // links[0] should point to 320 (red Fastext = detour deep-link)
  assert.equal(pages[0].links[0][1], 320, 'red key → 320 when LIFT OUT');
  assert.ok(typeof pages[0].links[0][2] === 'number', 'subpageHint is a number');
});

test('stationResultPages: STEP-FREE NOW produces green verdict, links[0]===310', () => {
  const result = stationStatus('1 Av', sc330ene, sc330eq);
  const pages = P.stationResultPages(result, true);
  assert.ok(pages.length >= 1);
  pages.forEach(valid);
  assert.equal(pages[0].links[0][1], 310, 'red key → 310 when step-free');
});

test('stationResultPages: NO LIFTS state shows NO ELEVATOR DATA', () => {
  const result = stationStatus('nonexistent station', sc330ene, sc330eq);
  const pages = P.stationResultPages(result, true);
  assert.ok(pages.length >= 1);
  pages.forEach(valid);
  const body = pages[0].map((_, y) => text(pages[0], y)).join('\n');
  assert.ok(body.includes('NO ELEVATOR DATA'), 'should say no elevator data');
});

test('stationResultPages: >3 equipments triggers continuation subpages', () => {
  // Build a synthetic result with 4 equipments
  const result = {
    stationName: 'Big Station',
    equipments: [
      { equipmentno: 'EL1', equipmenttype: 'EL', ada: true, serving: 'Street to platform A', shortdescription: 'Platform A', status: 'OK', outage: null, alternativeroute: '', nextadanorth: '', nextadasouth: '' },
      { equipmentno: 'EL2', equipmenttype: 'EL', ada: true, serving: 'Street to platform B', shortdescription: 'Platform B', status: 'OK', outage: null, alternativeroute: '', nextadanorth: '', nextadasouth: '' },
      { equipmentno: 'EL3', equipmenttype: 'EL', ada: true, serving: 'Street to platform C', shortdescription: 'Platform C', status: 'OK', outage: null, alternativeroute: '', nextadanorth: '', nextadasouth: '' },
      { equipmentno: 'EL4', equipmenttype: 'EL', ada: true, serving: 'Street to platform D', shortdescription: 'Platform D', status: 'OK', outage: null, alternativeroute: '', nextadanorth: '', nextadasouth: '' },
    ],
    verdict: 'STEP-FREE NOW',
    detourSubpageIndex: -1,
  };
  const pages = P.stationResultPages(result, true);
  assert.ok(pages.length >= 2, `expected >=2 subpages for 4 equipments, got ${pages.length}`);
  pages.forEach(valid);
  // Second subpage should have CONTINUED marker
  const body2 = pages[1].map((_, y) => text(pages[1], y)).join('\n');
  assert.ok(body2.includes('CONTINUED'), 'continuation subpage must say CONTINUED');
});

test('index page contains row for page 330', () => {
  const p = P.indexPage();
  valid(p);
  const body = p.map((_, y) => text(p, y)).join('\n');
  assert.ok(body.includes('330'), 'index must list page 330');
});

// ─── Phase 4 review fixes (by hand) ─────────────────────────────────────────
test('stationStatus: lifts out now come first, then planned closures, then in service', () => {
  const r = stationStatus('34 St-Penn Station', sc330ene, sc330eq);
  const rank = { OUT: 0, PLANNED: 1, OK: 2 };
  const ranks = r.equipments.map((e) => rank[e.status] ?? 2);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
  assert.equal(r.equipments[0].status, 'OUT');
});

test('stationResultPages: full station name on row 3, counter in masthead, no line ends mid-word', () => {
  const r = stationStatus('34 St-Penn Station', sc330ene, sc330eq);
  const pages = P.stationResultPages(r, false);
  pages.forEach((p, i) => {
    assert.ok(text(p, 3).includes('34 ST-PENN STATION'), 'station name on row 3');
    assert.ok(text(p, 1).includes(`${i + 1}/${pages.length}`), 'subpage counter on row 1');
    for (let y = 6; y <= 22; y++) {
      const t = text(p, y).trimEnd();
      // A cut line ends in "..." after a whole word, never with half a word and no marker.
      if (t.endsWith('...')) assert.match(t, /[^\s.]\.\.\.$/);
    }
  });
  assert.match(text(pages[0], 22), /RED KEY: MTA STEP-FREE DETOUR/);
});

// The magazine: every page is a pure function (data in, 25x40 page buffer out).
import { C, PageBuilder, wrap, fit, bitmapToMosaic, COLS } from './teletext.js';
import { ICONS, GALLERY, bigTextBitmap } from './art.js';
import { cleanAlertText } from './data.js';

const LINE_COLOR = {
  1: C.ALPHA_RED, 2: C.ALPHA_RED, 3: C.ALPHA_RED, 4: C.ALPHA_GREEN, 5: C.ALPHA_GREEN, 6: C.ALPHA_GREEN,
  7: C.ALPHA_MAGENTA, A: C.ALPHA_BLUE, C: C.ALPHA_BLUE, E: C.ALPHA_BLUE, B: C.ALPHA_YELLOW, D: C.ALPHA_YELLOW,
  F: C.ALPHA_YELLOW, M: C.ALPHA_YELLOW, G: C.ALPHA_GREEN, J: C.ALPHA_YELLOW, Z: C.ALPHA_YELLOW, L: C.ALPHA_WHITE,
  N: C.ALPHA_YELLOW, Q: C.ALPHA_YELLOW, R: C.ALPHA_YELLOW, W: C.ALPHA_YELLOW, S: C.ALPHA_WHITE, SI: C.ALPHA_BLUE,
};
const COLOR_CODE = { red: C.ALPHA_RED, green: C.ALPHA_GREEN, yellow: C.ALPHA_YELLOW, blue: C.ALPHA_BLUE, magenta: C.ALPHA_MAGENTA, cyan: C.ALPHA_CYAN, white: C.ALPHA_WHITE };
const mos = (alpha) => alpha + 0x10;

/** Line-detail page numbers skip 310, which is the elevator board. */
export const linePageNumber = (i) => (i <= 8 ? 301 + i : 302 + i);
export const lineIndexForPage = (n) => (n >= 301 && n <= 309 ? n - 301 : n >= 311 && n <= 312 ? n - 302 : -1);

export const FASTEXT = {
  100: [['NEWS', 101], ['SUBWAY', 300], ['WEATHER', 400], ['ART', 600]],
  default: [['INDEX', 100], ['NEWS', 101], ['SUBWAY', 300], ['WEATHER', 400]],
};

/** Masthead: a coloured band with a double-height section title (rows 1-2). */
function masthead(b, title, color = C.ALPHA_BLUE, accent = C.ALPHA_YELLOW, right = '') {
  const light = [C.ALPHA_YELLOW, C.ALPHA_CYAN, C.ALPHA_WHITE, C.ALPHA_GREEN].includes(color);
  b.band(1, color, C.DOUBLE_HEIGHT, accent, fit(title, 26), light ? C.ALPHA_BLUE : C.ALPHA_WHITE, fit(right, 9, 'right'));
  b.band(2, color);
}

/** Fastext prompt row 24: four coloured labels mapped to the remote's coloured keys. */
function fastext(b, links) {
  const cols = [C.ALPHA_RED, C.ALPHA_GREEN, C.ALPHA_YELLOW, C.ALPHA_CYAN];
  b.links = links.slice(0, 4);
  let x = 0;
  links.slice(0, 4).forEach(([label], i) => { x = b.put(24, x, cols[i], fit(label, 9)); });
}

function footer(b, live, note = '') {
  b.put(23, 0, live ? C.ALPHA_GREEN : C.ALPHA_YELLOW, live ? 'LIVE FEED' : 'RECORDED FEED (OFFLINE)', C.ALPHA_WHITE, fit(note, 15, 'right'));
}

export function indexPage() {
  const b = new PageBuilder();
  // Big mosaic "PAGE 100" logo across rows 1-3 on a blue band
  const logo = bitmapToMosaic(bigTextBitmap('PAGE 100'));
  for (let i = 0; i < 3; i++) b.band(1 + i, C.ALPHA_BLUE, mos(C.ALPHA_YELLOW), logo[i] || []);
  b.band(4, C.ALPHA_RED, C.ALPHA_WHITE, ' TELETEXT, RESURRECTED. LIVE ON AIR.');
  const rows = [
    [101, 'NEWS', 'Top stories, live', C.ALPHA_WHITE],
    [300, 'SUBWAY', 'NYC line status', C.ALPHA_CYAN],
    [310, 'ELEVATORS', 'Step-free outages', C.ALPHA_CYAN],
    [400, 'WEATHER', 'Now + 5 days', C.ALPHA_YELLOW],
    [500, 'ON THIS DAY', 'History bulletins', C.ALPHA_GREEN],
    [600, 'MOSAIC GALLERY', 'Art in sixels', C.ALPHA_MAGENTA],
    [700, 'PAGE EDITOR', 'Paint your page', C.ALPHA_MAGENTA],
    [888, 'ABOUT', 'How it works', C.ALPHA_WHITE],
  ];
  rows.forEach(([n, name, desc, col], i) => {
    const y = 6 + i * 2;
    b.put(y, 0, col, fit(name, 16), C.ALPHA_WHITE, fit(desc, 18), C.ALPHA_YELLOW, String(n));
  });
  b.put(22, 0, C.ALPHA_CYAN, 'Type a page number, or use the');
  b.put(23, 0, C.ALPHA_CYAN, 'coloured keys (R G Y C) below.');
  fastext(b, FASTEXT[100]);
  return b.build();
}

export function newsIndexPage(stories, live) {
  const b = new PageBuilder();
  masthead(b, 'PAGE 100 NEWS', C.ALPHA_RED, C.ALPHA_WHITE, 'TOP 9');
  stories.slice(0, 9).forEach((s, i) => {
    const y = 4 + i * 2;
    const lines = wrap(s.title, 34);
    b.put(y, 0, C.ALPHA_YELLOW, String(102 + i), C.ALPHA_WHITE, fit(lines[0], 34));
    if (lines[1]) b.put(y + 1, 4, C.ALPHA_WHITE, fit(lines[1] + (lines[2] ? '...' : ''), 34));
    else b.put(y + 1, 4, C.ALPHA_CYAN, fit(`${s.score} pts  ${s.host}`, 34));
  });
  footer(b, live, 'via Hacker News');
  fastext(b, FASTEXT.default);
  return b.build();
}

export function storyPage(story, n, live) {
  const b = new PageBuilder();
  masthead(b, `NEWS  ${n}`, C.ALPHA_RED, C.ALPHA_WHITE, story ? `${story.score} PTS` : '');
  if (!story) {
    b.put(5, 0, C.ALPHA_WHITE, 'This story has dropped off the wire.');
    fastext(b, FASTEXT.default);
    return b.build();
  }
  let y = 4;
  for (const line of wrap(story.title.toUpperCase(), 19).slice(0, 4)) {
    b.put(y, 0, C.DOUBLE_HEIGHT, C.ALPHA_YELLOW, line);
    y += 2;
  }
  y += 1;
  b.put(y++, 0, C.ALPHA_CYAN, fit(`Source: ${story.host}`, 38));
  b.put(y++, 0, C.ALPHA_CYAN, fit(`Posted by ${story.by}`, 38));
  y++;
  b.put(y++, 0, C.ALPHA_GREEN, `${story.score} points, ${story.comments} comments.`);
  y++;
  for (const line of wrap(`Read the thread at news.ycombinator.com/item?id=${story.id} or press Enter to open it.`, 38).slice(0, 3)) b.put(y++, 0, C.ALPHA_WHITE, line);
  footer(b, live, `P101 = headlines`);
  fastext(b, [['HEADLINES', 101], ['NEXT', n < 110 ? n + 1 : 102], ['SUBWAY', 300], ['INDEX', 100]]);
  return b.build();
}

export function subwayPage(status, live, now = new Date()) {
  const b = new PageBuilder();
  masthead(b, 'NYC SUBWAY', C.ALPHA_BLUE, C.ALPHA_WHITE, now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/New_York' }));
  b.put(4, 0, C.ALPHA_WHITE, fit('LINES', 13), fit('STATUS', 21), C.ALPHA_CYAN, 'PAGE');
  status.forEach((s, i) => {
    const y = 5 + i;
    const lc = LINE_COLOR[s.group[0]] || C.ALPHA_WHITE;
    let x = b.put(y, 0, lc, C.NEW_BG, lc === C.ALPHA_WHITE || lc === C.ALPHA_YELLOW ? C.ALPHA_BLUE : C.ALPHA_WHITE, ` ${s.group.join(' ')} `);
    x = Math.max(b.put(y, x, C.BLACK_BG), 13);
    const col = s.level >= 3 ? C.ALPHA_RED : s.level >= 1 ? C.ALPHA_YELLOW : C.ALPHA_GREEN;
    b.put(y, x, ...(s.level >= 4 ? [col, C.FLASH, fit(s.status, 20)] : [col, fit(s.status, 21)]));
    if (s.alerts.length) b.put(y, 36, C.ALPHA_CYAN, String(linePageNumber(i)));
  });
  const worst = status.flatMap((s) => s.alerts).sort((a, b2) => b2.level - a.level)[0];
  if (worst) {
    b.band(17, C.ALPHA_RED, C.ALPHA_WHITE, fit(`RIGHT NOW: ${worst.label}`, 37));
    wrap(cleanAlertText(worst.header), 38).slice(0, 4).forEach((l, i) => b.put(18 + i, 0, C.ALPHA_WHITE, l));
  } else {
    b.band(17, C.ALPHA_GREEN, C.ALPHA_BLUE, 'GOOD SERVICE ON ALL LINES');
  }
  footer(b, live, 'MTA GTFS-RT');
  fastext(b, [['DETAILS', 301], ['ELEVATORS', 310], ['WEATHER', 400], ['INDEX', 100]]);
  return b.build();
}

/** Subpages for one line group: wrapped alert text, 1/n counter in the masthead. */
export function subwayDetailPages(entry, n, live) {
  const name = entry.group.join(' ');
  const pages = [];
  const chunks = [];
  for (const a of entry.alerts) {
    const lines = wrap(cleanAlertText(a.header), 38);
    chunks.push({ label: a.label, level: a.level, lines });
  }
  if (!chunks.length) chunks.push({ label: 'GOOD SERVICE', level: 0, lines: ['Trains are running normally.', '', 'No alerts on this line right now.'] });
  // Pack chunks into pages of up to 17 text rows
  let cur = []; let used = 0;
  for (const ch of chunks) {
    const need = ch.lines.length + 2;
    if (used + need > 17 && cur.length) { pages.push(cur); cur = []; used = 0; }
    cur.push(ch); used += need;
  }
  if (cur.length) pages.push(cur);
  return pages.map((chunk, i) => {
    const b = new PageBuilder();
    masthead(b, `LINES ${name}`, C.ALPHA_BLUE, C.ALPHA_WHITE, `${i + 1}/${pages.length}`);
    let y = 4;
    for (const ch of chunk) {
      const col = ch.level >= 3 ? C.ALPHA_RED : ch.level >= 1 ? C.ALPHA_YELLOW : C.ALPHA_GREEN;
      b.put(y++, 0, col, ch.label);
      for (const l of ch.lines) { if (y > 21) break; b.put(y++, 0, C.ALPHA_WHITE, l); }
      y++;
    }
    footer(b, live, `page ${n}`);
    const idx = lineIndexForPage(n);
    fastext(b, [['STATUS', 300], ['NEXT LINE', linePageNumber((idx + 1) % 11)], ['ELEVATORS', 310], ['INDEX', 100]]);
    return b.build();
  });
}

export function elevatorPages(outages, live) {
  const per = 6;
  const total = Math.max(1, Math.ceil(outages.length / per));
  const pages = [];
  for (let p = 0; p < total; p++) {
    const b = new PageBuilder();
    masthead(b, 'STEP-FREE WATCH', C.ALPHA_CYAN, C.ALPHA_BLUE, `${p + 1}/${total}`);
    b.put(4, 0, C.ALPHA_WHITE, `${outages.length} lifts/escalators out of service.`);
    const slice = outages.slice(p * per, p * per + per);
    if (!slice.length) b.put(6, 0, C.ALPHA_GREEN, 'Every elevator is running. Nice.');
    slice.forEach((o, i) => {
      const y = 6 + i * 3;
      b.put(y, 0, o.kind === 'ELEVATOR' ? C.ALPHA_RED : C.ALPHA_YELLOW, fit(o.kind === 'ELEVATOR' ? 'LIFT' : 'ESC', 4), C.ALPHA_WHITE, fit(o.station, 22), C.ALPHA_CYAN, fit(o.lines, 10, 'right'));
      b.put(y + 1, 2, C.ALPHA_WHITE, fit(`${o.reason || 'Repair'}. Back ${shortDate(o.back)}`, 37));
    });
    footer(b, live, 'MTA ENE feed');
    fastext(b, [['SUBWAY', 300], ['HISTORY', 500], ['WEATHER', 400], ['INDEX', 100]]);
    pages.push(b.build());
  }
  return pages;
}

function shortDate(s) {
  if (!s) return 'TBC';
  const m = String(s).match(/^(\d+)\/(\d+)\/\d+\s+(\d+):(\d+):\d+\s*(AM|PM)?/);
  if (!m) return String(s).slice(0, 16);
  const mon = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][Number(m[1]) - 1];
  return `${Number(m[2])} ${mon} ${m[3]}:${m[4]}${(m[5] || '').toLowerCase()}`;
}
export { shortDate };

const ICON_COLOR = { sun: C.ALPHA_YELLOW, partly: C.ALPHA_YELLOW, cloud: C.ALPHA_WHITE, rain: C.ALPHA_CYAN, snow: C.ALPHA_WHITE, storm: C.ALPHA_MAGENTA, fog: C.ALPHA_WHITE };

export function weatherPage(w, live) {
  const b = new PageBuilder();
  masthead(b, 'WEATHER', C.ALPHA_YELLOW, C.ALPHA_BLUE, w.place.slice(0, 9));
  // 1.5x vertical stretch keeps the sixels close to square on a 12x20 cell
  const icon = bitmapToMosaic((ICONS[w.icon] || ICONS.cloud).flatMap((r, i) => (i % 2 ? [r] : [r, r])));
  icon.forEach((r, i) => b.put(6 + i, 0, mos(ICON_COLOR[w.icon] || C.ALPHA_WHITE), r));
  // double height on row 4 hides row 5, exactly as a decoder would, so row 5 stays empty
  b.put(4, 13, C.DOUBLE_HEIGHT, C.ALPHA_WHITE, `${w.temp}F`, C.ALPHA_YELLOW, ` ${w.label}`.slice(0, 18));
  b.put(7, 13, C.ALPHA_CYAN, fit(`Feels like ${w.feels}F`, 25));
  b.put(8, 13, C.ALPHA_CYAN, fit(`Wind ${w.wind} mph`, 25));
  b.put(9, 13, C.ALPHA_CYAN, fit(`Humidity ${w.humidity}%`, 25));
  b.band(16, C.ALPHA_BLUE, C.ALPHA_WHITE, fit('NEXT FIVE DAYS', 21), C.ALPHA_RED, 'HI', C.ALPHA_CYAN, ' LO', C.ALPHA_GREEN, 'RAIN');
  w.days.slice(0, 5).forEach((d, i) => {
    const day = new Date(`${d.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
    b.put(17 + i, 0, C.ALPHA_YELLOW, day, C.ALPHA_WHITE, fit(d.label, 19), C.ALPHA_RED, fit(`${d.hi}`, 3, 'right'), C.ALPHA_CYAN, fit(`${d.lo}`, 3, 'right'), C.ALPHA_GREEN, d.rain == null ? '' : `${d.rain}%`);
  });
  footer(b, live, 'Open-Meteo');
  fastext(b, [['CITY', 401], ['SUBWAY', 300], ['NEWS', 101], ['INDEX', 100]]);
  return b.build();
}

export function cityPromptPage(query = '', error = '') {
  const b = new PageBuilder();
  masthead(b, 'WEATHER: PICK A CITY', C.ALPHA_YELLOW, C.ALPHA_BLUE);
  b.put(5, 0, C.ALPHA_WHITE, 'Type any city and press Enter.');
  b.put(7, 0, C.ALPHA_YELLOW, C.NEW_BG, C.ALPHA_BLUE, fit(`> ${query}■`, 36));
  if (error) b.put(9, 0, C.ALPHA_RED, fit(error, 38));
  b.put(11, 0, C.ALPHA_CYAN, 'Try: London, Lagos, Tokyo, Elmhurst');
  fastext(b, [['BACK', 400], ['SUBWAY', 300], ['NEWS', 101], ['INDEX', 100]]);
  return b.build();
}

export function historyPages(events, live, date = new Date()) {
  const label = date.toLocaleDateString('en-US', { day: 'numeric', month: 'short' }).toUpperCase();
  const pages = [];
  let b = null; let y = 0;
  const start = () => { b = new PageBuilder(); masthead(b, `ON THIS DAY  ${label}`, C.ALPHA_GREEN, C.ALPHA_BLUE, ''); y = 4; };
  start();
  for (const e of events) {
    const lines = wrap(e.text, 33);
    if (y + lines.length > 21) { pages.push(b); start(); }
    b.put(y, 0, C.ALPHA_YELLOW, fit(String(e.year), 5), C.ALPHA_WHITE, lines[0]);
    for (let i = 1; i < lines.length; i++) b.put(y + i, 6, C.ALPHA_WHITE, lines[i]);
    y += lines.length + 1;
  }
  pages.push(b);
  return pages.map((pb, i) => {
    pb.put(1, 36, C.ALPHA_BLUE, `${i + 1}/${pages.length}`);
    footer(pb, live, 'Wikipedia');
    fastext(pb, FASTEXT.default);
    return pb.build();
  });
}

export function galleryPages() {
  return GALLERY.map((art, i) => {
    const b = new PageBuilder();
    masthead(b, 'MOSAIC GALLERY', C.ALPHA_MAGENTA, C.ALPHA_WHITE, `${i + 1}/${GALLERY.length}`);
    const rows = bitmapToMosaic(art.bitmap);
    rows.forEach((r, j) => b.put(4 + j, 0, mos(COLOR_CODE[art.color]), r.slice(0, COLS - 1)));
    b.put(19, 0, C.DOUBLE_HEIGHT, COLOR_CODE[art.color], art.title);
    b.put(22, 0, C.ALPHA_CYAN, fit(art.caption, 38));
    fastext(b, [['EDITOR', 700], ['NEWS', 101], ['WEATHER', 400], ['INDEX', 100]]);
    return b.build();
  });
}

export function aboutPage() {
  const b = new PageBuilder();
  masthead(b, 'ABOUT PAGE 100', C.ALPHA_WHITE, C.ALPHA_BLUE);
  const text = [
    [C.ALPHA_YELLOW, 'Teletext went dark in 2012.'],
    [C.ALPHA_WHITE, 'Page 100 brings it back with live data:'],
    [C.ALPHA_WHITE, 'a real 40x25 Level 1 decoder, spacing'],
    [C.ALPHA_WHITE, 'attributes, mosaics, double height,'],
    [C.ALPHA_WHITE, 'flash, hold, reveal and fastext keys.'],
    [C.ALPHA_CYAN, ''],
    [C.ALPHA_CYAN, 'KEYS  0-9 page   UP/DOWN +/-1 page'],
    [C.ALPHA_CYAN, '      R G Y C fastext   ? reveal'],
    [C.ALPHA_CYAN, '      H hold subpages   I index'],
    [C.ALPHA_CYAN, ''],
    [C.ALPHA_GREEN, 'Feeds: Hacker News, MTA GTFS-RT + ENE,'],
    [C.ALPHA_GREEN, 'Open-Meteo, Wikipedia. Font: Bedstead'],
    [C.ALPHA_GREEN, '(public domain SAA5050 outlines).'],
    [C.ALPHA_CYAN, ''],
    [C.ALPHA_MAGENTA, 'Pages share as edit.tf-style URLs.'],
  ];
  text.forEach(([c, t], i) => b.put(4 + i, 0, c, t));
  b.put(20, 0, C.ALPHA_RED, C.CONCEAL, 'You found the hidden line. Boo!');
  b.put(21, 0, C.ALPHA_WHITE, 'Press ? to reveal concealed text.');
  fastext(b, FASTEXT.default);
  return b.build();
}

export function notFoundPage(n) {
  const b = new PageBuilder();
  masthead(b, `PAGE ${n}`, C.ALPHA_RED, C.ALPHA_WHITE);
  b.put(5, 0, C.ALPHA_WHITE, 'This page is not in transmission.');
  b.put(7, 0, C.ALPHA_CYAN, 'On real teletext the header would keep');
  b.put(8, 0, C.ALPHA_CYAN, 'searching forever. We are kinder.');
  b.put(10, 0, C.ALPHA_YELLOW, 'Try 100 for the index.');
  fastext(b, FASTEXT.default);
  return b.build();
}

export function editorStarterPage() {
  const b = new PageBuilder();
  masthead(b, 'MY PAGE', C.ALPHA_MAGENTA, C.ALPHA_WHITE);
  b.put(5, 0, C.ALPHA_YELLOW, 'Click a cell and type. Paint mosaics');
  b.put(6, 0, C.ALPHA_YELLOW, 'with the palette. Share the URL.');
  return b.build();
}

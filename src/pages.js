// The magazine: every page is a pure function (data in, 25x40 page buffer out).
import { C, PageBuilder, wrap, fit, bitmapToMosaic, textToCodes, COLS, ROWS } from './teletext.js';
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
    [101, 'NEWS',           'Top stories, live',     C.ALPHA_WHITE],
    [300, 'SUBWAY',         'NYC line status',        C.ALPHA_CYAN],
    [310, 'ELEVATORS',      'Step-free outages',      C.ALPHA_CYAN],
    [330, 'STATION CHECK',  'Lifts at my stop',       C.ALPHA_CYAN],
    [400, 'WEATHER',        'Now + 5 days',           C.ALPHA_YELLOW],
    [500, 'ON THIS DAY',    'History bulletins',      C.ALPHA_GREEN],
    [600, 'MOSAIC GALLERY', 'Art in sixels',          C.ALPHA_MAGENTA],
    [700, 'PAGE EDITOR',    'Paint your page',        C.ALPHA_MAGENTA],
    [888, 'ABOUT',          'How it works',           C.ALPHA_WHITE],
    [801, 'SUBTITLES',      'HN headline ticker',     C.ALPHA_RED],
  ];
  // Grouped like a real index: live services, features, extras (rows 6-10, 12-14, 16-17).
  const ROW_FOR = [6, 7, 8, 9, 10, 12, 13, 14, 16, 17];
  rows.forEach(([n, name, desc, col], i) => {
    const y = ROW_FOR[i];
    b.put(y, 0, col, fit(name, 16), C.ALPHA_WHITE, fit(desc, 18), C.ALPHA_YELLOW, String(n));
  });
  b.put(20, 0, C.ALPHA_GREEN, 'NEW', C.ALPHA_WHITE, 'Is YOUR station step-free? P330');
  b.put(23, 0, C.ALPHA_CYAN, 'Type a page number or R G Y C keys.');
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

/**
 * Format the reason + "Back <date>" line to fit within `budget` columns.
 * Long reasons (e.g. "Under Investigation") are shortened; if still too long
 * the reason is dropped entirely so the return time is never cut off.
 */
const REASON_ABBREV = {
  'under investigation': 'Investigating',
};
function formatReasonBack(reason, back, budget = 37) {
  const dateStr = `Back ${shortDate(back)}`;            // e.g. "Back 29 NOV 06:00am" (20 chars)
  const r = REASON_ABBREV[(reason || '').toLowerCase()] ?? (reason || 'Repair');
  const withReason = `${r}. ${dateStr}`;
  if (withReason.length <= budget) return withReason;
  // Still too long — drop the reason so the time is always visible
  return dateStr.length <= budget ? dateStr : dateStr.slice(0, budget);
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
      b.put(y + 1, 2, C.ALPHA_WHITE, fit(formatReasonBack(o.reason, o.back), 37));
    });
    footer(b, live, 'MTA ENE feed');
    fastext(b, [['DETOURS', 320], ['PLANNED', 321], ['SUBWAY', 300], ['INDEX', 100]]);
    pages.push(b.build());
  }
  return pages;
}

/** Step-free detour pages (page 320). One or more physical subpages per outage. */
/** "NEXT ADA NORTH: 170 St (4)" in 38 columns: drop the "+N" extra stops, then the lines, before cutting the name. */
function nextAdaLine(dir, v) {
  const label = `NEXT ADA ${dir}: `;
  for (const t of [v, v.replace(/ \+\d+$/, ''), v.replace(/ \+\d+$/, '').replace(/ \([^)]*\)$/, '')]) {
    if (label.length + t.length <= 38) return label + t;
  }
  return fit(label + v, 38);
}

export function detourPages(detours, live) {
  const pages = [];

  if (!detours || !detours.length) {
    // Empty state: every lift is running
    const b = new PageBuilder();
    masthead(b, 'STEP-FREE DETOURS', C.ALPHA_CYAN, C.ALPHA_BLUE, '1/1');
    b.put(4, 0, C.ALPHA_GREEN, 'EVERY LIFT IS RUNNING.');
    b.put(5, 0, C.ALPHA_WHITE, 'No ADA elevator outages right now.');
    b.put(7, 0, C.ALPHA_CYAN, 'Check back for the latest status.');
    footer(b, live);
    fastext(b, [['ELEVATORS', 310], ['PLANNED', 321], ['SUBWAY', 300], ['INDEX', 100]]);
    pages.push(b.build());
    return pages;
  }

  // First pass: collect builders (counter will be patched after all pages are known)
  const builders = [];

  detours.forEach((d) => {
    // Normalise alt-route: flatten \n\n paragraph breaks to a single space
    const rawAlt = (d.altRoute || '').replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
    const altLines = rawAlt ? wrap(rawAlt, 38) : [];

    const BODY_FIRST = 11; // rows 10-20 on first subpage
    const BODY_CONT  = 11; // rows 10-20 on continuation subpages (row 9 holds ...CONTINUED)

    // Slice alt-route text into chunks for each physical subpage
    const chunks = [];
    if (altLines.length <= BODY_FIRST) {
      chunks.push(altLines);
    } else {
      chunks.push(altLines.slice(0, BODY_FIRST));
      let rest = altLines.slice(BODY_FIRST);
      while (rest.length > 0) {
        chunks.push(rest.slice(0, BODY_CONT));
        rest = rest.slice(BODY_CONT);
      }
    }

    chunks.forEach((chunk, ci) => {
      const b = new PageBuilder();
      const isContinuation = ci > 0;

      // Masthead with placeholder counter — will be overwritten in second pass
      masthead(b, 'STEP-FREE DETOURS', C.ALPHA_CYAN, C.ALPHA_BLUE, '');

      // Header rows 4-8: station+lines, up to 3 serving lines, BACK/REASON
      b.put(4, 0, C.ALPHA_YELLOW, fit(d.station, 24), C.ALPHA_CYAN, fit(d.lines, 12, 'right'));
      const servLines = wrap(d.serving || '', 38);
      const serv1 = servLines[0] || '';
      const serv2 = servLines[1] || '';
      const serv3 = servLines[2]
        ? (servLines[3] ? `${wrap(servLines.slice(2).join(' '), 35)[0]}...` : servLines[2])
        : '';
      b.put(5, 0, C.ALPHA_WHITE, fit(serv1, 38));
      if (serv2) b.put(6, 0, C.ALPHA_WHITE, fit(serv2, 38));
      if (serv3) b.put(7, 0, C.ALPHA_WHITE, fit(serv3, 38));
      b.put(8, 0, C.ALPHA_CYAN, fit(`BACK: ${shortDate(d.back)}  REASON: ${d.reason || 'TBC'}`, 38));
      if (isContinuation) b.put(9, 0, C.ALPHA_MAGENTA, `...CONTINUED (${ci + 1}/${chunks.length})`);

      if (!isContinuation) {
        // First subpage: DETOUR label on row 9, text from row 10
        if (!d.hasEquipRecord) {
          b.put(9, 0, C.ALPHA_YELLOW, 'NO DETOUR INFO - SEE P.310');
        } else if (!rawAlt) {
          b.put(9, 0, C.ALPHA_YELLOW, 'NO ALT ROUTE PROVIDED');
        } else {
          // Long detours say up front that the advice runs on, so the cut at row 20 never reads as the end.
          if (chunks.length > 1) b.put(9, 0, C.ALPHA_GREEN, 'DETOUR:', C.ALPHA_MAGENTA, `(1/${chunks.length}, MORE ON NEXT SUBPAGE)`);
          else b.put(9, 0, C.ALPHA_GREEN, 'DETOUR:');
          chunk.forEach((line, j) => b.put(10 + j, 0, C.ALPHA_WHITE, line));
        }
        // Next ADA stations on rows 21-22 (row 23 is the footer)
        let nextRow = 21;
        if (d.nextNorth) b.put(nextRow++, 0, C.ALPHA_CYAN, nextAdaLine('NORTH', d.nextNorth));
        if (d.nextSouth) b.put(nextRow,   0, C.ALPHA_CYAN, nextAdaLine('SOUTH', d.nextSouth));
      } else {
        // Continuation: text from row 10 (row 9 holds ...CONTINUED)
        chunk.forEach((line, j) => b.put(10 + j, 0, C.ALPHA_WHITE, line));
      }

      footer(b, live);
      fastext(b, [['ELEVATORS', 310], ['PLANNED', 321], ['SUBWAY', 300], ['INDEX', 100]]);
      builders.push({ b, isContinuation });
    });
  });

  // Second pass: now we know the total, patch every masthead with ${i+1}/${total}
  const totalPages = builders.length;
  builders.forEach(({ b }, i) => {
    const counter = `${i + 1}/${totalPages}`;
    masthead(b, 'STEP-FREE DETOURS', C.ALPHA_CYAN, C.ALPHA_BLUE, counter);
    pages.push(b.build());
  });

  return pages;
}

/** Planned elevator outage pages (page 321). Four entries per subpage, 4 rows each. */
export function upcomingPages(outages, live) {
  const pages = [];

  if (!outages || !outages.length) {
    const b = new PageBuilder();
    masthead(b, 'PLANNED OUTAGES', C.ALPHA_YELLOW, C.ALPHA_BLUE, '1/1');
    b.put(4, 0, C.ALPHA_GREEN, 'NO PLANNED OUTAGES RIGHT NOW.');
    footer(b, live);
    fastext(b, [['ELEVATORS', 310], ['DETOURS', 320], ['SUBWAY', 300], ['INDEX', 100]]);
    pages.push(b.build());
    return pages;
  }

  // 4 entries × 4 rows = rows 5–20; count on row 22; footer on 23; fastext on 24.
  const PER = 4;
  const total = Math.ceil(outages.length / PER);

  for (let p = 0; p < total; p++) {
    const b = new PageBuilder();
    masthead(b, 'PLANNED OUTAGES', C.ALPHA_YELLOW, C.ALPHA_BLUE, `${p + 1}/${total}`);
    // Header row: station 20 cols, lines 10 cols, start 8 cols = 38 (control codes excluded)
    b.put(4, 0, C.ALPHA_WHITE, fit('STATION', 20) + fit('LINES', 10) + fit('START', 8));

    const slice = outages.slice(p * PER, p * PER + PER);
    slice.forEach((o, i) => {
      const y = 5 + i * 4;   // rows 5, 9, 13, 17 — entry ends at y+3, never reaching row 21
      b.put(y, 0, C.ALPHA_YELLOW, fit(o.station, 20), C.ALPHA_CYAN, fit(o.lines, 10), C.ALPHA_WHITE, fit(shortDate(o.start), 8));
      const servLines = wrap(o.serving || '', 38);
      // Show up to 2 lines; if a 3rd line would be needed, end line 2 with ellipsis
      const line1 = servLines[0] || '';
      const line2 = servLines[1]
        ? (servLines[2] ? `${wrap(servLines.slice(1).join(' '), 35)[0]}...` : servLines[1])
        : '';
      b.put(y + 1, 0, C.ALPHA_WHITE, fit(line1, 38));
      if (line2) b.put(y + 2, 0, C.ALPHA_WHITE, fit(line2, 38));
      // BACK sits right under the serving text, so a one-line entry leaves its blank row as a gap before the next
      b.put(y + (line2 ? 3 : 2), 0, C.ALPHA_CYAN, fit(`BACK: ${shortDate(o.back)}  ${(o.reason || '').slice(0, 14)}`, 38));
    });

    b.put(22, 0, C.ALPHA_CYAN, `${outages.length} PLANNED ADA ELEVATOR OUTAGES`);
    footer(b, live);
    fastext(b, [['ELEVATORS', 310], ['DETOURS', 320], ['SUBWAY', 300], ['INDEX', 100]]);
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
  b.put(22, 0, C.ALPHA_MAGENTA, C.CONCEAL, 'THE SIGNAL: SIX-SIX-SIX. DARE YOU?');
  fastext(b, FASTEXT.default);
  return b.build();
}

// ─── Page 666: Kiroween ghost story ─────────────────────────────────────────
// Four subpages tell the story of the last teletext engineer.
// Every Level 1 fancy attribute gets used: flash, conceal, separated mosaics,
// hold mosaics, double height, and colour cycling.

/** Mosaic border row: separated style so blocks have gaps (like old scanlines). */
function ghostBorderRow() {
  // 0x7f = full block; we'll use separated mosaic mode so the blocks have gaps
  const cells = [];
  for (let x = 0; x < 20; x++) cells.push(0x7f); // 20 full-block sixels
  return cells;
}

export function ghostStoryPages() {
  const pages = [];

  // ── Subpage 1: THE SIGNAL ─────────────────────────────────────────────────
  {
    const b = new PageBuilder();
    // Row 1-2: double-height title on black
    b.put(1, 0, C.ALPHA_RED, C.FLASH, C.DOUBLE_HEIGHT, C.ALPHA_WHITE, '    * * * PAGE 666 * * *    ');
    b.put(2, 0, C.ALPHA_RED); // row 2 is hidden by double-height on row 1
    // Row 3: separated mosaic border in magenta
    b.put(3, 0, C.SEPARATED, C.MOS_MAGENTA, ghostBorderRow(), C.ALPHA_WHITE);
    // Row 4: subtitle
    b.put(4, 0, C.ALPHA_YELLOW, '     THE LAST ENGINEER      ');
    // Row 5: separated mosaic border
    b.put(5, 0, C.SEPARATED, C.MOS_MAGENTA, ghostBorderRow(), C.ALPHA_WHITE);
    // Gap row 6 blank
    // Rows 7-14: the opening
    const lines = [
      [C.ALPHA_WHITE, '31 OCTOBER 2012. 11:57 PM.'],
      [C.ALPHA_CYAN,  'The engineering suite at Crystal Palace'],
      [C.ALPHA_CYAN,  'transmitter is cold and dark.'],
      [C.ALPHA_WHITE, ''],
      [C.ALPHA_CYAN,  'Everyone else has gone home.'],
      [C.ALPHA_WHITE, ''],
      [C.ALPHA_YELLOW,'Only Graham remains.'],
      [C.ALPHA_WHITE, ''],
      [C.ALPHA_CYAN,  'He has been here since 1974.'],
      [C.ALPHA_CYAN,  'He built the first decoder himself.'],
      [C.ALPHA_WHITE, ''],
      [C.ALPHA_YELLOW, 'At midnight, it all ends.'],
    ];
    lines.forEach(([col, txt], i) => { if (txt !== undefined) b.put(7 + i, 0, col, txt); });
    // Row 20: flashing warning
    b.put(20, 0, C.ALPHA_RED, C.FLASH, '>>> PRESS RED TO CONTINUE <<<');
    // Row 22: conceal teaser
    b.put(22, 0, C.ALPHA_CYAN, 'He is not alone. Press ? to see.');
    b.put(22, 34, C.ALPHA_WHITE, C.CONCEAL, 'BOO!');
    fastext(b, [['NEXT', 666], ['INDEX', 100], ['ABOUT', 888], ['INDEX', 100]]);
    pages.push(b.build());
  }

  // ── Subpage 2: THE TRANSMISSION ──────────────────────────────────────────
  {
    const b = new PageBuilder();
    // Double-height chapter heading
    b.put(1, 0, C.ALPHA_MAGENTA, C.DOUBLE_HEIGHT, '  THE FINAL TRANSMISSION  ');
    b.put(2, 0, C.ALPHA_MAGENTA);
    // Separated mosaic divider
    b.put(3, 0, C.SEPARATED, C.MOS_CYAN, ghostBorderRow(), C.ALPHA_WHITE);

    // A ghostly figure drawn with hold mosaics: the held block lingers in the
    // attribute cell so the silhouette bleeds to the left into blank slots.
    // We set HOLD, then emit sixels per row using only valid mosaic codes
    // (0x20-0x3F and 0x60-0x7F, produced by sixelCode(bits)).
    //
    // sixelCode([tl,tr,ml,mr,bl,br]) bit weights: [0x01,0x02,0x04,0x08,0x10,0x40]
    //   full block = 0x7F
    //   left col   = 0x20|0x01|0x04|0x10         = 0x35
    //   right col  = 0x20|0x02|0x08|0x40         = 0x6A
    //   top half   = 0x20|0x01|0x02|0x04|0x08    = 0x2F
    //   mid row    = 0x20|0x04|0x08              = 0x2C
    //   bot half   = 0x20|0x10|0x40              = 0x70
    //   mid-right  = 0x20|0x02|0x08|0x10|0x40    = 0x7A  (mr,ml,br,tr)
    //   wide arms  = 0x20|0x04|0x08              = 0x2C  (middle row both sides)
    const figureColor = C.MOS_WHITE;
    // head: narrow oval — top-half block | full | top-half
    b.put(5, 0, C.HOLD, figureColor, 0x2F, 0x7F, 0x2F, C.RELEASE); // head
    // shoulders/torso top: full blocks
    b.put(6, 0, C.HOLD, figureColor, 0x7F, 0x7F, 0x7F, C.RELEASE); // body top
    // arms: left col | full | right col (arms spread wide)
    b.put(7, 0, C.HOLD, figureColor, 0x35, 0x7F, 0x6A, C.RELEASE); // arms out
    // body mid: narrow centre
    b.put(8, 0, C.HOLD, figureColor, 0x20, 0x7F, 0x20, C.RELEASE); // body mid
    // legs: split — left col space right col
    b.put(9, 0, C.HOLD, figureColor, 0x35, 0x20, 0x6A, C.RELEASE); // legs

    b.put(5, 6, C.ALPHA_CYAN, 'GRAHAM TYPES HIS LAST PAGE.');
    b.put(7, 6, C.ALPHA_WHITE, 'The terminal hums. The clock');
    b.put(8, 6, C.ALPHA_WHITE, 'ticks toward midnight.');
    b.put(10, 6, C.ALPHA_YELLOW, 'He types: I WAS HERE.');
    b.put(12, 0, C.ALPHA_WHITE, 'The mux takes it. For 3 seconds');
    b.put(13, 0, C.ALPHA_WHITE, 'page 666 appears on every TV');
    b.put(14, 0, C.ALPHA_WHITE, 'still tuned to the service.');
    b.put(16, 0, C.ALPHA_CYAN, 'Three million blank screens.');
    b.put(17, 0, C.ALPHA_CYAN, 'Three million people watching.');
    b.put(19, 0, C.ALPHA_RED, C.FLASH, 'SIGNAL LOST AT 00:00:00');
    // Conceal: the secret message Graham encoded
    b.put(21, 0, C.ALPHA_WHITE, 'His last keystrokes: ', C.ALPHA_YELLOW, C.CONCEAL, 'LOVE TO ALL');
    b.put(22, 0, C.ALPHA_CYAN, '(press ? to decode the signal)');
    fastext(b, [['NEXT', 666], ['INDEX', 100], ['ABOUT', 888], ['INDEX', 100]]);
    pages.push(b.build());
  }

  // ── Subpage 3: THE GHOST IN THE MACHINE ──────────────────────────────────
  {
    const b = new PageBuilder();
    b.put(1, 0, C.ALPHA_YELLOW, C.DOUBLE_HEIGHT, ' THE GHOST IN THE MACHINE ');
    b.put(2, 0, C.ALPHA_YELLOW);
    // Separated mosaics: a haunted TV scanline pattern
    b.put(3, 0, C.SEPARATED, C.MOS_RED, ghostBorderRow(), C.ALPHA_WHITE);

    b.put(5, 0,  C.ALPHA_WHITE, 'The transmitter was decommissioned.');
    b.put(6, 0,  C.ALPHA_WHITE, 'The racks were stripped.');
    b.put(7, 0,  C.ALPHA_WHITE, 'The building was sold.');
    b.put(9, 0,  C.ALPHA_CYAN,  'But the page never went away.');
    b.put(11, 0, C.ALPHA_WHITE, 'On old CRT sets, still plugged in,');
    b.put(12, 0, C.ALPHA_WHITE, 'still tuned to 4,  something stirs');
    b.put(13, 0, C.ALPHA_WHITE, 'at the edge of the signal noise.');
    b.put(15, 0, C.ALPHA_YELLOW, 'Engineers call it a ghost page.');
    b.put(16, 0, C.ALPHA_CYAN,  'A residual transmission.');
    b.put(17, 0, C.ALPHA_CYAN,  'A six-bit echo in the VBI.');
    // Flash the warning
    b.put(19, 0, C.ALPHA_RED, C.FLASH, 'DO NOT ADJUST YOUR TELEVISION');
    // Hold mosaic: flickering static bar using held blocks.
    // Alternating left-col (0x35) and right-col (0x6A) — both valid mosaic codes.
    // 0x35 = sixelCode([1,0,1,0,1,0]) left column lit; 0x6A = sixelCode([0,1,0,1,0,1]) right column lit.
    b.put(20, 0, C.HOLD, C.MOS_WHITE, 0x35, 0x6A, 0x35, 0x6A, 0x35, 0x6A, 0x35, 0x6A, 0x35, 0x6A, C.RELEASE,
                 C.ALPHA_WHITE, '       STATIC       ');
    // Concealed sub-row
    b.put(22, 0, C.ALPHA_MAGENTA, C.CONCEAL, 'PAGE 666 WAS NEVER OFFICIALLY MADE');
    b.put(23, 0, C.ALPHA_WHITE, 'Press ? to read what they hid.');
    fastext(b, [['NEXT', 666], ['INDEX', 100], ['ABOUT', 888], ['INDEX', 100]]);
    pages.push(b.build());
  }

  // ── Subpage 4: THE RECKONING ──────────────────────────────────────────────
  {
    const b = new PageBuilder();
    b.put(1, 0, C.ALPHA_CYAN, C.DOUBLE_HEIGHT, '      THE RECKONING       ');
    b.put(2, 0, C.ALPHA_CYAN);
    // Separated mosaic footer bar
    b.put(3, 0, C.SEPARATED, C.MOS_GREEN, ghostBorderRow(), C.ALPHA_WHITE);

    b.put(5, 0,  C.ALPHA_WHITE, 'You have read the whole story.');
    b.put(6, 0,  C.ALPHA_CYAN,  'That means you are one of us.');
    b.put(8, 0,  C.ALPHA_YELLOW, 'The teletext faithful.');
    b.put(9,  0, C.ALPHA_YELLOW, 'The ones who remember.');
    b.put(11, 0, C.ALPHA_WHITE, 'Ceefax. Oracle. BRAD. Prestel.');
    b.put(12, 0, C.ALPHA_WHITE, 'Pages cycling in the VBI,');
    b.put(13, 0, C.ALPHA_WHITE, 'waiting for a decoder to ask.');
    b.put(15, 0, C.ALPHA_GREEN, 'They never really switched it off.');
    // Flash the kicker
    b.put(17, 0, C.ALPHA_WHITE, C.FLASH, '    * PAGE 100 LIVES ON *   ');
    // Hold mosaic tribute bar: alternating left-col (0x35) and right-col (0x6A) — both valid mosaic codes.
    b.put(19, 0, C.HOLD, C.MOS_YELLOW,
      0x35, 0x6A, 0x35, 0x6A, 0x35, 0x6A, 0x35, 0x6A, 0x35, 0x6A, C.RELEASE, C.ALPHA_WHITE);
    // Conceal: the final secret
    b.put(21, 0, C.ALPHA_RED, 'The engineer left one last message:');
    b.put(22, 0, C.ALPHA_WHITE, C.CONCEAL, '  TELETEXT IS FOREVER. - GRAHAM  ');
    b.put(23, 0, C.ALPHA_CYAN, 'Press ? to reveal it.');
    fastext(b, [['START', 666], ['INDEX', 100], ['ABOUT', 888], ['NEWS', 101]]);
    pages.push(b.build());
  }

  return pages;
}

// ─── Page 801: Subtitle ticker ───────────────────────────────────────────────
// Boxed black-background text, one story title per row.
// START_BOX (0x0B) and END_BOX (0x0A) occupy cells; at Level 1 they render as spaces.
// Note: the HN feed delivers story titles (not comment titles). The requirement asks
// for "latest HN comment titles" but data.js fetches top-story items only; there is
// no comment feed endpoint. Story titles are used instead.

export function tickerPage(stories, live) {
  const b = new PageBuilder();
  masthead(b, 'HN TICKER', C.ALPHA_RED, C.ALPHA_WHITE, '801');

  // Each boxed story row occupies exactly 40 cells:
  //   col 0    : START_BOX (0x0B) — renders as space at Level 1
  //   col 1    : BLACK_BG  (0x1C)
  //   col 2    : ALPHA_YELLOW — fixed page-code colour
  //   cols 3-5 : "102"…"120" (fixed; do not crawl)
  //   col 6    : ALPHA_WHITE — one-cell gap, then title colour
  //   cols 7-38: 32 title codes (the crawl)
  //   col 39   : END_BOX (0x0A)
  // The source row has no page code and uses the full 36-cell title span.
  //
  // Note: data.js fetches HN top-story items only; there is no comment-title feed.
  // Story titles are used in place of comment titles.

  function padCodes(codes, width) {
    if (codes.length > width) {
      let cut = width - 3;
      while (cut > 0 && codes[cut] !== 0x20) cut--;
      const trimmed = (cut > 0 ? codes.slice(0, cut) : codes.slice(0, width - 3))
        .filter((_, i, a) => !(codes[i] === 0x20 && i === a.length - 1));
      const truncated = [...trimmed, 0x2e, 0x2e, 0x2e].slice(0, width);
      return [...truncated, ...new Array(width - truncated.length).fill(0x20)];
    }
    return [...codes, ...new Array(width - codes.length).fill(0x20)];
  }

  function toCodes(text, width) {
    return padCodes(textToCodes(text.toUpperCase()), width);
  }

  function boxedTitle(text) {
    return [C.START_BOX, C.BLACK_BG, C.ALPHA_WHITE, ...toCodes(text, 36), C.END_BOX];
  }

  function boxedStory(pageNo, text) {
    const num = String(pageNo).padStart(3, '0').slice(0, 3);
    return [C.START_BOX, C.BLACK_BG, C.ALPHA_YELLOW, ...textToCodes(num), C.ALPHA_WHITE, ...toCodes(text, 32), C.END_BOX];
  }

  // Rows 3-21: up to 19 story titles, each with a fixed 102+ page code.  ROWS - 4 = 21.
  const titles = (stories || []).slice(0, 19);
  titles.forEach((s, i) => {
    const y = 3 + i;
    if (y > ROWS - 4) return;
    b.put(y, 0, ...boxedStory(102 + i, s.title));
  });

  // Row 22: source label (no page code; full boxed title span).
  b.put(22, 0, ...boxedTitle('SOURCE: NEWS.YCOMBINATOR.COM'));

  footer(b, live, 'Hacker News');
  fastext(b, [['NEWS', 101], ['INDEX', 100], ['WEATHER', 400], ['SUBWAY', 300]]);
  return b.build();
}

// ─── Session A/B: page 330 builders ─────────────────────────────────────────

/** Word-boundary cut: never ends mid-word; adds "..." when text was dropped. */
function clip(text, width) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= width) return t;
  const lines = wrap(t, width - 3);
  return `${lines[0]}...`;
}

const STATION_CHECK_FASTEXT = [['ELEVATORS', 310], ['DETOURS', 320], ['SUBWAY', 300], ['INDEX', 100]];

/**
 * Page 330 prompt: type your station + Enter.
 * Mirrors cityPromptPage() design.
 */
export function stationCheckPage(query = '', error = '', lastStation = '') {
  const b = new PageBuilder();
  masthead(b, 'STATION CHECK', C.ALPHA_CYAN, C.ALPHA_BLUE);
  b.put(4, 0, C.ALPHA_WHITE, 'TYPE YOUR STATION + ENTER');
  b.put(5, 0, C.ALPHA_CYAN, 'e.g. JACKSON HTS, HERALD SQ, W 4 ST');
  b.put(7, 0, C.ALPHA_YELLOW, C.NEW_BG, C.ALPHA_BLUE, fit(`> ${query}\u25a0`, 36));
  if (error) b.put(9, 0, C.ALPHA_RED, fit(error, 38));
  if (lastStation) b.put(11, 0, C.ALPHA_GREEN, fit(`LAST CHECKED: ${lastStation.toUpperCase()}`, 38));
  fastext(b, STATION_CHECK_FASTEXT);
  return b.build();
}

/**
 * Page 330 disambiguation: multiple station matches.
 * Shows up to 8 candidates as a numbered list.
 */
export function didYouMeanPage(candidates = []) {
  const b = new PageBuilder();
  masthead(b, 'STATION CHECK', C.ALPHA_CYAN, C.ALPHA_BLUE);
  b.put(4, 0, C.ALPHA_YELLOW, 'DID YOU MEAN:');
  const list = candidates.slice(0, 8);
  list.forEach((name, i) => {
    b.put(5 + i, 0, C.ALPHA_WHITE, fit(`${i + 1}. ${name.toUpperCase()}`, 38));
  });
  b.put(14, 0, C.ALPHA_CYAN, 'PRESS 1-8 TO SELECT');
  fastext(b, STATION_CHECK_FASTEXT);
  return b.build();
}

/**
 * Page 330 result: one or more subpages for a single station.
 * result = { stationName, equipments[], verdict, detourSubpageIndex }
 */
export function stationResultPages(result, live) {
  const { stationName, equipments, verdict, detourSubpageIndex } = result;
  const pages = [];

  // Fastext: when LIFT OUT and detour exists, red = 320 with subpage hint; else red = 310.
  const liftOut = verdict === 'LIFT OUT';
  const hasDtour = liftOut && detourSubpageIndex >= 0;
  function makeLinks() {
    if (hasDtour) {
      return [['DETOUR', 320, detourSubpageIndex], ['PLANNED', 321], ['ELEVATORS', 310], ['INDEX', 100]];
    }
    return [['ELEVATORS', 310], ['PLANNED', 321], ['SUBWAY', 300], ['INDEX', 100]];
  }

  // Verdict band color
  const verdictColor = verdict === 'LIFT OUT' ? C.ALPHA_RED
    : verdict === 'STEP-FREE NOW' ? C.ALPHA_GREEN
    : C.ALPHA_CYAN;

  // Alt-route text from first OUT elevator
  const firstOut = equipments.find((e) => e.status === 'OUT' && e.equipmenttype === 'EL' && e.ada);
  const altRouteText = firstOut?.alternativeroute ? firstOut.alternativeroute.split('\n')[0].slice(0, 38) : '';

  // Each equipment uses 4 rows: heading (row n), serving (row n+1), status (row n+2), blank (row n+3)
  // Rows 6-20 = 15 rows → 3 items per subpage (12 rows) with rows 18-20 spare; 4th short item may fit
  // We pack items 4 per subpage (rows 6-9, 10-13, 14-17, 18-21 = 16 rows — only 15 available after row 20)
  // Use 3 slots (rows 6-17) + possibly 1 more (rows 18-20, 3 rows = no blank) = up to 4 per subpage.
  // Keep it simple: 3 per subpage to guarantee 4 rows each.
  const ITEMS_PER_PAGE = 3;

  if (equipments.length === 0) {
    // No lifts listed
    const b = new PageBuilder();
    masthead(b, 'STATION CHECK', C.ALPHA_CYAN, C.ALPHA_BLUE, '1/1');
    b.put(3, 0, C.ALPHA_YELLOW, clip(stationName.toUpperCase(), 38));
    b.band(4, verdictColor, C.ALPHA_WHITE, fit(verdict, 36));
    b.put(6, 0, C.ALPHA_WHITE, 'NO ELEVATOR DATA FOR THIS STATION.');
    footer(b, live);
    fastext(b, makeLinks());
    const p = b.build();
    p.links = makeLinks();
    pages.push(p);
    return pages;
  }

  const totalSubpages = Math.ceil(equipments.length / ITEMS_PER_PAGE);

  for (let si = 0; si < totalSubpages; si++) {
    const slice = equipments.slice(si * ITEMS_PER_PAGE, si * ITEMS_PER_PAGE + ITEMS_PER_PAGE);
    const b = new PageBuilder();
    // Counter in the masthead like every other carousel; the full station name gets its own row.
    masthead(b, 'STATION CHECK', C.ALPHA_CYAN, C.ALPHA_BLUE, `${si + 1}/${totalSubpages}`);
    b.put(3, 0, C.ALPHA_YELLOW, clip(stationName.toUpperCase(), 38));
    b.band(4, verdictColor, C.ALPHA_WHITE, fit(si > 0 ? `${verdict}  ...CONTINUED` : verdict, 36));

    let y = 6;
    for (const eq of slice) {
      const prefix = eq.equipmenttype === 'EL' ? 'LIFT' : 'ESC ';
      const statusCol = eq.status === 'OUT' ? C.ALPHA_RED : eq.status === 'PLANNED' ? C.ALPHA_MAGENTA : C.ALPHA_GREEN;
      b.put(y, 0, statusCol, prefix, C.ALPHA_WHITE, clip(eq.shortdescription.toUpperCase(), 28),
        ...(eq.ada ? [C.ALPHA_YELLOW, 'ADA'] : []));
      y++;
      // What it serves: up to two lines (3 items x 5 rows fill rows 6-20 exactly).
      const serv = wrap(String(eq.serving || '').replace(/\s+/g, ' ').trim(), 38);
      b.put(y, 0, C.ALPHA_WHITE, serv[0] || '');
      y++;
      if (serv[1]) {
        b.put(y, 0, C.ALPHA_WHITE, serv.length > 2 ? clip(serv.slice(1).join(' '), 38) : serv[1]);
        y++;
      }
      if (eq.status === 'OK') {
        b.put(y, 0, C.ALPHA_GREEN, 'IN SERVICE');
      } else if (eq.status === 'OUT') {
        const ert = eq.outage?.estimatedreturntoservice || '';
        const reason = eq.outage?.reason || '';
        const outLine = `OUT  BACK ${shortDate(ert)}`; // the return time matters most; reason only if it fits
        b.put(y, 0, C.ALPHA_RED, `${outLine}  ${reason}`.length <= 38 ? `${outLine}  ${reason}` : outLine);
      } else if (eq.status === 'PLANNED') {
        const start = eq.outage?.outagedate || '';
        const back = eq.outage?.estimatedreturntoservice || '';
        b.put(y, 0, C.ALPHA_MAGENTA, clip(`CLOSED ${shortDate(start)}${back ? `-${shortDate(back)}` : ''}`, 38));
      }
      y++;
      if (y <= 20) y++;
    }

    // Row 22: when a lift is out, point at the MTA's own detour instead of a truncated sentence.
    if (si === 0 && altRouteText) {
      b.put(22, 0, C.ALPHA_CYAN, hasDtour ? 'RED KEY: MTA STEP-FREE DETOUR (P320)' : clip(altRouteText, 38));
    }

    footer(b, live);
    fastext(b, makeLinks());
    const p = b.build();
    p.links = makeLinks();
    pages.push(p);
  }

  return pages;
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

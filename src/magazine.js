// The magazine controller: page routing, the three-digit entry state machine, header row,
// subpage carousel. No DOM here, so it is fully unit-tested.
import { C, textToCodes, fit, COLS } from './teletext.js';
import * as P from './pages.js';

export const MIN_PAGE = 100;
export const MAX_PAGE = 899;

export function headerRow({ entry, showing, now = new Date(), service = 'PAGE100', searching = false }) {
  const day = now.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'America/New_York' }).replace(/,/g, '');
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'America/New_York' }).replace(/:(\d\d)$/, '/$1');
  const codes = [
    C.ALPHA_WHITE, ...textToCodes(fit(`P${entry}`, 4)),
    C.ALPHA_YELLOW, ...textToCodes(service),
    searching ? C.ALPHA_GREEN : C.ALPHA_WHITE, ...textToCodes(String(showing)),
    C.ALPHA_CYAN, ...textToCodes(` ${day}`),
    C.ALPHA_YELLOW, ...textToCodes(` ${time}`),
  ];
  const row = new Array(COLS).fill(0x20);
  // right-align the clock like a real header
  const start = Math.max(0, COLS - codes.length);
  const head = codes.slice(0, 1 + 4 + 1 + service.length + 1 + 3);
  const tail = codes.slice(head.length);
  head.forEach((c, i) => { row[i] = c; });
  tail.forEach((c, i) => { const x = COLS - tail.length + i; if (x >= head.length) row[x] = c; });
  void start;
  return row;
}

/** Keypad entry: digits accumulate to three; returns {entry, complete, target}. */
export function pressDigit(entry, digit) {
  const d = String(digit);
  if (!/^\d$/.test(d)) return { entry, complete: false };
  let next = (entry.length >= 3 ? '' : entry) + d;
  if (next.length === 1 && (d === '0' || d === '9')) next = ''; // magazines are 1-8, like the real thing
  if (next.length === 3) {
    const n = Number(next);
    return { entry: next, complete: true, target: n };
  }
  return { entry: next, complete: false };
}

export function stepPage(n, delta) {
  let v = n + delta;
  if (v < MIN_PAGE) v = MAX_PAGE;
  if (v > MAX_PAGE) v = MIN_PAGE;
  return v;
}

/** The rolling page counter you saw while a decoder waited for your page to come round. */
export function searchSequence(from, to, steps = 12) {
  const seq = [];
  let n = from;
  for (let i = 0; i < steps - 1; i++) {
    n = n + 1 + Math.floor(((to - from + 800) % 800) / steps);
    if (n > MAX_PAGE) n = MIN_PAGE + (n - MAX_PAGE - 1);
    seq.push(n);
  }
  seq.push(to);
  return seq;
}

/** Resolve a page number into one or more subpages plus feed state. */
export async function resolvePage(n, feeds, { now = new Date(), place } = {}) {
  if (n === 100) return { pages: [P.indexPage()], live: true };
  if (n === 101) { const r = await feeds.news(); return { pages: [P.newsIndexPage(r.data, r.live)], live: r.live }; }
  if (n >= 102 && n <= 110) { const r = await feeds.news(); return { pages: [P.storyPage(r.data[n - 102], n, r.live)], live: r.live, link: r.data[n - 102] ? `https://news.ycombinator.com/item?id=${r.data[n - 102].id}` : null }; }
  if (n === 300) { const r = await feeds.subway(); return { pages: [P.subwayPage(r.data, r.live, now)], live: r.live }; }
  if (n === 310) { const r = await feeds.elevators(); return { pages: P.elevatorPages(r.data, r.live), live: r.live }; }
  if (n === 320) { const r = await feeds.detours(); return { pages: P.detourPages(r.data, r.live), live: r.live }; }
  if (n === 321) { const r = await feeds.upcoming(); return { pages: P.upcomingPages(r.data, r.live), live: r.live }; }
  if (n === 330) {
    const lastStation = typeof localStorage !== 'undefined'
      ? localStorage.getItem('p100_last_station') || ''
      : '';
    return {
      pages: [P.stationCheckPage('', '', lastStation)],
      live: true,
      input: 'station',
      lastStation,
    };
  }
  if (P.lineIndexForPage(n) >= 0) {
    const r = await feeds.subway();
    const entry = r.data[P.lineIndexForPage(n)];
    if (!entry) return { pages: [P.notFoundPage(n)], live: true };
    return { pages: P.subwayDetailPages(entry, n, r.live), live: r.live };
  }
  if (n === 400) { const r = await feeds.weather(place); return { pages: [P.weatherPage(r.data, r.live)], live: r.live }; }
  if (n === 401) return { pages: [P.cityPromptPage('')], live: true, input: 'city' };
  if (n === 500) { const r = await feeds.history(now); return { pages: P.historyPages(r.data, r.live, now), live: r.live }; }
  if (n === 600) return { pages: P.galleryPages(), live: true };
  if (n === 666) return { pages: P.ghostStoryPages(), live: true };
  if (n === 801) { const r = await feeds.news(); return { pages: [P.tickerPage(r.data, r.live)], live: r.live }; }
  if (n === 700) return { pages: [P.editorStarterPage()], live: true, editor: true };
  if (n === 888) return { pages: [P.aboutPage()], live: true };
  return { pages: [P.notFoundPage(n)], live: true, missing: true };
}

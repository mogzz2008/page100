// UI glue: the TV, the remote, the keyboard, the editor. Everything stateful about pages lives in magazine.js.
import { createRenderer } from './render.js';
import { makeFeeds, stationStatus } from './data.js';
import { headerRow, pressDigit, stepPage, searchSequence, resolvePage } from './magazine.js';
import { FASTEXT, cityPromptPage, stationCheckPage, stationResultPages, didYouMeanPage } from './pages.js';
import { C, COLS, ROWS, sixelBits, sixelCode, isMosaicGlyph, charToCode, blankPage } from './teletext.js';
import { encodePage, decodePageHash } from './hash.js';
import { createSound } from './sound.js';
import { pageTranscript } from './transcript.js';
import { matchStation } from './stations.js';

const canvas = document.getElementById('screen');
const tv = document.getElementById('tv');
const renderer = createRenderer(canvas, { scale: 2 });
const feeds = makeFeeds({ fixtureBase: './fixtures/' });
const params = new URLSearchParams(location.search);
const sound = createSound();
window.__page100sound = sound; // exposed for the end-to-end checks

const state = {
  showing: 100, entry: '100', typing: '', pages: [], sub: 0, live: true, hold: false, reveal: false,
  flashOn: true, searching: false, link: null, input: null, query: '', error: '',
  place: undefined, editor: false, edit: { page: null, x: 1, y: 4, paint: false, color: C.MOS_YELLOW },
  fastext: FASTEXT[100],
  lastStation: typeof localStorage !== 'undefined' ? localStorage.getItem('p100_last_station') || '' : '',
  didYouMean: [],
};
window.__page100 = state; // exposed for the end-to-end checks

const PAGE_TITLES = {
  100: 'index', 101: 'headlines', 300: 'subway status', 310: 'elevator outages',
  320: 'step-free detours', 321: 'planned outages', 330: 'station check',
  400: 'weather', 401: 'city search', 500: 'on this day', 600: 'gallery',
  700: 'editor', 801: 'subtitles', 888: 'about',
};

function current() { return state.pages[state.sub] || blankPage(); }

/** Update the visually-hidden transcript region and canvas aria-label after navigation. */
function updateTranscript() {
  const page = state.editor ? state.edit.page : current();
  const text = pageTranscript(page, { reveal: state.reveal });
  document.getElementById('transcript').textContent = text;
  // Update canvas aria-label: page number, title, subpage position
  const title = PAGE_TITLES[state.showing] || '';
  const sub = state.pages.length > 1 ? `, ${state.sub + 1} of ${state.pages.length}` : '';
  canvas.setAttribute('aria-label', `Page ${state.showing}${title ? ', ' + title : ''}${sub}`);
}

function frame() {
  const page = (state.editor ? state.edit.page : current()).map((r) => r.slice());
  page[0] = headerRow({ entry: state.entry.padEnd(3, '-'), showing: state.showing, searching: state.searching });
  renderer.draw(page, { flashOn: state.flashOn, reveal: state.reveal, cursor: state.editor ? { x: state.edit.x, y: state.edit.y } : null, crawlPx: state.showing === 801 && !state.searching ? crawlPx : 0 });
  document.getElementById('status-live').textContent = state.live ? 'LIVE' : 'RECORDED';
  document.getElementById('status-live').className = state.live ? 'pill live' : 'pill rec';
  document.getElementById('status-sub').textContent = state.pages.length > 1 ? `${state.sub + 1}/${state.pages.length}${state.hold ? ' HOLD' : ''}` : (state.hold ? 'HOLD' : '');
  state.fastext = pickFastext(current());
  document.querySelectorAll('.fast').forEach((btn, i) => { btn.textContent = state.fastext[i]?.[0] || ''; });
}

let navId = 0;
async function goTo(n, { animate = true, subpageHint = null } = {}) {
  const id = ++navId;
  state.input = null; state.error = '';
  const from = state.showing;
  state.entry = String(n);
  state.searching = true;
  tv.classList.remove('tune'); void tv.offsetWidth; tv.classList.add('tune');
  const pending = resolvePage(n, feeds, { place: state.place });
  if (animate && from !== n) {
    for (const s of searchSequence(from, n, 10)) {
      if (id !== navId) return;
      state.showing = s; sound.play('tick'); frame(); await sleep(45);
    }
  }
  const res = await pending;
  if (id !== navId) return; // a newer page request won
  state.searching = false;
  state.showing = n; state.pages = res.pages; state.sub = 0; state.live = res.live; state.link = res.link || null;
  state.input = res.input || null; state.editor = !!res.editor; state.reveal = false;
  state.fastext = pickFastext(res.pages[0]);
  if (subpageHint != null) state.sub = Math.max(0, Math.min(subpageHint, res.pages.length - 1));
  if (from !== n || !animate) sound.play('found');
  if (state.editor) openEditor(res.pages[0]);
  history.replaceState(null, '', state.editor ? location.hash || '#' : `?p=${n}`);
  updateTranscript();
  frame();
}

function pickFastext(page) { return page?.links || FASTEXT.default; }
function fastLink(i) { return (current().links || FASTEXT.default)[i]?.[1] ?? 100; }

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function digit(d) {
  if (state.editor) return;
  sound.play('click');
  const r = pressDigit(state.typing, d);
  state.typing = r.complete ? '' : r.entry;
  state.entry = r.entry; frame();
  if (r.complete) await goTo(r.target);
}

async function submitCity() {
  const q = state.query.trim();
  if (!q) return;
  try {
    state.place = await feeds.geocode(q);
    feeds.clear();
    state.query = '';
    await goTo(400);
  } catch (e) {
    state.error = String(e.message || e);
    state.pages = [cityPromptPage(state.query, state.error)]; frame();
  }
}

async function submitStation() {
  const q = state.query.trim();
  // If empty and lastStation is set, re-resolve the last station immediately.
  if (!q) {
    if (state.lastStation) { await resolveStation(state.lastStation); }
    return;
  }
  const { eq } = (await feeds.stationCheck()).data;
  const matches = matchStation(q, eq);
  if (!matches.length) {
    state.error = `NO MATCH FOR "${q.toUpperCase()}"`;
    state.pages = [stationCheckPage(state.query, state.error, state.lastStation)];
    updateTranscript(); // a screen reader hears "NO MATCH" too
    frame();
    return;
  }
  if (matches.length > 1) {
    state.didYouMean = matches;
    state.pages = [didYouMeanPage(matches)];
    state.input = 'pick';
    updateTranscript(); // and the numbered DID YOU MEAN list
    frame();
    return;
  }
  await resolveStation(matches[0]);
}

async function resolveStation(stationName) {
  const feedResult = await feeds.stationCheck();
  const { ene, eq } = feedResult.data;
  const result = stationStatus(stationName, ene, eq);
  state.lastStation = stationName;
  if (typeof localStorage !== 'undefined') localStorage.setItem('p100_last_station', stationName);
  state.query = '';
  state.error = '';
  state.pages = stationResultPages(result, feedResult.live);
  state.input = null;
  state.sub = 0;
  state.showing = 330;
  state.live = feedResult.live;
  updateTranscript();
  frame();
}

// ---------- Editor ----------
function openEditor(starter) {
  let page = starter;
  if (location.hash.length > 10) {
    try { page = decodePageHash(location.hash); } catch { /* keep the starter page */ }
  }
  state.edit.page = page.map((r) => r.slice());
  document.body.classList.add('editing');
}
function closeEditor() { document.body.classList.remove('editing'); }
function editPut(code) {
  const e = state.edit;
  e.page[e.y][e.x] = code;
  e.x = Math.min(COLS - 1, e.x + 1);
  saveHash(); frame();
}
function saveHash() { history.replaceState(null, '', `?p=700#${encodePage(state.edit.page)}`); }
function toggleSixel(x, y, sx, sy) {
  const e = state.edit;
  const row = e.page[y];
  // Sixels only show in mosaic mode: if this cell is in alpha mode, drop a mosaic colour code into a free cell to its left.
  let mosaicMode = false;
  for (let i = 0; i < x; i++) {
    if (row[i] >= C.ALPHA_RED && row[i] <= C.ALPHA_WHITE) mosaicMode = false;
    if (row[i] >= C.MOS_RED && row[i] <= C.MOS_WHITE) mosaicMode = true;
  }
  if (!mosaicMode) {
    if (x === 0 || (row[x - 1] !== 0x20 && row[x - 1] >= 0x20)) { toast('Leave a blank cell left of the sixel for the mosaic colour code'); return; }
    row[x - 1] = e.color;
  }
  const code = row[x];
  const bits = isMosaicGlyph(code) ? sixelBits(code) : [false, false, false, false, false, false];
  const i = sy * 2 + sx;
  bits[i] = !bits[i];
  e.page[y][x] = sixelCode(bits);
  saveHash(); frame();
}

// ---------- Input ----------
document.addEventListener('keydown', async (ev) => {
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const k = ev.key;
  if (state.input === 'city') {
    if (k === 'Enter') { ev.preventDefault(); await submitCity(); return; }
    if (k === 'Escape') { await goTo(400); return; }
    if (k === 'Backspace') { state.query = state.query.slice(0, -1); }
    else if (k.length === 1 && state.query.length < 30) state.query += k;
    else return;
    ev.preventDefault();
    state.pages = [cityPromptPage(state.query, state.error)]; frame();
    return;
  }
  if (state.input === 'station') {
    if (k === 'Enter') { ev.preventDefault(); await submitStation(); return; }
    // Esc clears what you typed; Esc on an empty prompt leaves for the index (Requirement 1.1).
    if (k === 'Escape') {
      if (state.query || state.error) { state.query = ''; state.error = ''; state.pages = [stationCheckPage('', '', state.lastStation)]; updateTranscript(); frame(); return; }
      state.input = null; await goTo(100); return;
    }
    if (k === 'Backspace') { state.query = state.query.slice(0, -1); }
    else if (/^[A-Za-z0-9 \-./]$/.test(k) && state.query.length < 30) state.query += k;
    else return;
    ev.preventDefault();
    state.pages = [stationCheckPage(state.query, state.error, state.lastStation)]; frame();
    return;
  }
  if (state.input === 'pick') {
    const d = parseInt(k, 10);
    if (d >= 1 && d <= 8 && state.didYouMean[d - 1]) {
      ev.preventDefault();
      state.input = null;
      await resolveStation(state.didYouMean[d - 1]);
    }
    return;
  }
  if (state.editor) {
    const e = state.edit;
    if (k === 'Escape') { state.editor = false; closeEditor(); await goTo(100); return; }
    if (k === 'ArrowLeft') e.x = Math.max(0, e.x - 1);
    else if (k === 'ArrowRight') e.x = Math.min(COLS - 1, e.x + 1);
    else if (k === 'ArrowUp') e.y = Math.max(1, e.y - 1);
    else if (k === 'ArrowDown' || k === 'Enter') { e.y = Math.min(ROWS - 1, e.y + 1); if (k === 'Enter') e.x = 1; }
    else if (k === 'Backspace') { e.x = Math.max(0, e.x - 1); e.page[e.y][e.x] = 0x20; saveHash(); }
    else if (k.length === 1) { ev.preventDefault(); editPut(charToCode(k)); return; }
    else return;
    ev.preventDefault(); frame();
    return;
  }
  if (/^\d$/.test(k)) return digit(k);
  if (k === 'ArrowUp' || k === '+' || k === 'PageUp') return goTo(stepPage(state.showing, 1));
  if (k === 'ArrowDown' || k === '-' || k === 'PageDown') return goTo(stepPage(state.showing, -1));
  if (k === 'ArrowRight' && state.pages.length > 1) { state.sub = (state.sub + 1) % state.pages.length; updateTranscript(); return frame(); }
  if (k === 'ArrowLeft' && state.pages.length > 1) { state.sub = (state.sub - 1 + state.pages.length) % state.pages.length; updateTranscript(); return frame(); }
  const fx = { r: 0, g: 1, y: 2, c: 3 }[k.toLowerCase()];
  if (fx !== undefined) {
    const link = (current().links || FASTEXT.default)[fx];
    if (link?.[2] != null) return goTo(link[1], { subpageHint: link[2] });
    return goTo(fastLink(fx));
  }
  if (k === '?') { state.reveal = !state.reveal; updateTranscript(); return frame(); }
  if (k.toLowerCase() === 'h') { state.hold = !state.hold; return frame(); }
  if (k.toLowerCase() === 'i') return goTo(100);
  if (k === 'Enter' && state.link) window.open(state.link, '_blank', 'noopener');
});

document.querySelectorAll('[data-digit]').forEach((b) => b.addEventListener('click', () => digit(b.dataset.digit)));
document.querySelectorAll('.fast').forEach((b, i) => b.addEventListener('click', () => {
  const link = (current().links || FASTEXT.default)[i];
  if (link?.[2] != null) return goTo(link[1], { subpageHint: link[2] });
  return goTo(fastLink(i));
}));
document.getElementById('btn-up').addEventListener('click', () => goTo(stepPage(state.showing, 1)));
document.getElementById('btn-down').addEventListener('click', () => goTo(stepPage(state.showing, -1)));
document.getElementById('btn-reveal').addEventListener('click', () => { state.reveal = !state.reveal; updateTranscript(); frame(); });
document.getElementById('btn-hold').addEventListener('click', () => { state.hold = !state.hold; frame(); });
document.getElementById('btn-index').addEventListener('click', () => goTo(100));

// Editor toolbar: each button inserts a real spacing-attribute control code at the cursor.
document.querySelectorAll('[data-code]').forEach((b) => b.addEventListener('click', () => {
  if (!state.editor) return;
  editPut(Number(b.dataset.code));
}));
document.getElementById('btn-paint').addEventListener('click', (ev) => {
  state.edit.paint = !state.edit.paint;
  ev.currentTarget.classList.toggle('on', state.edit.paint);
});
document.getElementById('btn-share').addEventListener('click', async () => {
  saveHash();
  const url = location.href;
  try { await navigator.clipboard.writeText(url); toast('Link copied. It opens in edit.tf too.'); } catch { toast(url); }
});
document.getElementById('btn-clear').addEventListener('click', () => {
  state.edit.page = blankPage(); saveHash(); frame();
});
canvas.addEventListener('click', (ev) => {
  if (!state.editor) return;
  const { x, y, sx, sy } = renderer.cellAt(ev.clientX, ev.clientY);
  if (y === 0) return;
  if (state.edit.paint) toggleSixel(x, y, sx, sy);
  else { state.edit.x = x; state.edit.y = y; frame(); }
});

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2600);
}

// Clocks: header second hand, flash at the SAA5050's ~1 Hz duty cycle, subpage carousel every 9 s.
setInterval(() => { state.flashOn = !state.flashOn; frame(); }, 500);
setInterval(() => {
  if (!state.hold && !state.editor && state.pages.length > 1) { state.sub = (state.sub + 1) % state.pages.length; updateTranscript(); frame(); }
}, 9000);

// Page 801: smooth right-to-left pixel crawl of boxed titles (~2.5 cells/s).
let crawlPx = 0;
let crawlOrigin = 0;
const CRAWL_PX_PER_SEC = 60; // 1 canvas pixel per frame at 60 fps; readable and steady
function tickCrawl(now) {
  requestAnimationFrame(tickCrawl);
  if (state.showing !== 801 || state.editor || state.searching) {
    crawlOrigin = 0;
    return;
  }
  if (!crawlOrigin) crawlOrigin = now;
  crawlPx = ((now - crawlOrigin) / 1000) * CRAWL_PX_PER_SEC;
  frame();
}
requestAnimationFrame(tickCrawl);
setInterval(() => { feeds.clear(); }, 5 * 60 * 1000); // refresh feeds every five minutes

const start = Number(params.get('p')) || (location.hash.length > 10 ? 700 : 100);
document.fonts.load('20px Bedstead').finally(() => goTo(start, { animate: false }));

const sndBtn = document.getElementById('btn-sound');
sndBtn.addEventListener('click', () => {
  const on = sound.toggle();
  sndBtn.setAttribute('aria-pressed', String(on));
  sndBtn.textContent = on ? '♪ SOUND ON' : '♪ SOUND OFF';
  if (on) sound.play('found');
});

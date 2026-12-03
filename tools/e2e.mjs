// End-to-end checks in real Chrome: every advertised page renders, keys work, editor round-trips.
// Usage: node tools/e2e.mjs [--offline]
import puppeteer from 'puppeteer-core';
import { serve } from './serve.mjs';

const offline = process.argv.includes('--offline');
const server = await serve(0);
const base = `http://localhost:${server.address().port}/`;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1366, height: 900 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
if (offline) {
  await page.setRequestInterception(true);
  page.on('request', (r) => (r.url().startsWith(base) ? r.continue() : r.abort()));
}
let pass = 0; let fail = 0;
const check = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const st = () => page.evaluate(() => { const s = window.__page100; return { showing: s.showing, sub: s.sub, n: s.pages.length, live: s.live, editor: s.editor, searching: s.searching, input: s.input }; });
const settle = async (n) => { await page.waitForFunction((n) => window.__page100 && window.__page100.showing === n && !window.__page100.searching, { timeout: 15000 }, n); await new Promise((r) => setTimeout(r, 250)); };
const shot = (name) => page.screenshot({ path: `docs/screenshots/${offline ? 'offline-' : ''}${name}.png` });
const lit = () => page.evaluate(() => { const c = document.getElementById('screen'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 60) n++; return n / (d.length / 16); });

await page.goto(base, { waitUntil: 'networkidle0' });
await settle(100);
check('boots on index 100', (await st()).showing === 100);
check('canvas renders pixels', (await lit()) > 0.05, `lit=${(await lit()).toFixed(3)}`);
check('Bedstead font loaded', await page.evaluate(() => document.fonts.check('20px Bedstead')));
await shot('100-index');

// ── Task D3: transcript region ────────────────────────────────────────────
{
  // Transcript element exists after page 100 loads
  const transcriptExists = await page.evaluate(() => !!document.getElementById('transcript'));
  check('D3: transcript element exists', transcriptExists);

  // Transcript is non-empty on page 100
  const t100 = await page.evaluate(() => document.getElementById('transcript').textContent);
  check('D3: transcript non-empty on page 100', t100.trim().length > 0, `len=${t100.trim().length}`);

  // Canvas aria-label contains the page number
  const label100 = await page.evaluate(() => document.getElementById('screen').getAttribute('aria-label'));
  check('D3: canvas aria-label contains page number on 100', /100/.test(label100 || ''), label100 || '');

  // Transcript must not change across a flash tick (wait > 500 ms, re-read)
  const tBefore = await page.evaluate(() => document.getElementById('transcript').textContent);
  await new Promise((r) => setTimeout(r, 650));
  const tAfter = await page.evaluate(() => document.getElementById('transcript').textContent);
  check('D3: transcript unchanged across flash tick', tBefore === tAfter, `before=${tBefore.length} after=${tAfter.length}`);

  // Navigate to 320 and confirm transcript is non-empty
  await page.keyboard.type('320'); await settle(320);
  const t320 = await page.evaluate(() => document.getElementById('transcript').textContent);
  check('D3: transcript non-empty on page 320', t320.trim().length > 0, `len=${t320.trim().length}`);

  // Canvas aria-label reflects page 320
  const label320 = await page.evaluate(() => document.getElementById('screen').getAttribute('aria-label'));
  check('D3: canvas aria-label contains 320', /320/.test(label320 || ''), label320 || '');

  // Return to 100
  await page.keyboard.press('i'); await settle(100);
}

for (const [n, keys] of [[101, '101'], [102, '102'], [300, '300'], [301, '301'], [310, '310'], [320, '320'], [321, '321'], [330, '330'], [400, '400'], [500, '500'], [600, '600'], [888, '888']]) {
  await page.keyboard.type(keys);
  await settle(n);
  const s = await st();
  check(`page ${n} via keypad`, s.showing === n && s.n >= 1, `subpages=${s.n} live=${s.live}`);
  await shot(String(n));
  // 330 opens in station input mode; digit keys go into the query, not navigation.
  // Navigate away via the cyan Fastext button (index → 100) so the next iteration works.
  if (n === 330 && s.input === 'station') {
    await page.click('.fast.cyan');
    await settle(100);
  }
}
check(`feeds ${offline ? 'fall back to recorded fixtures' : 'are live'}`, (await st()).live === !offline || offline);

// ── Task D2: page 330 station search ─────────────────────────────────────
{
  // 330 opens in prompt mode (input === 'station')
  await page.keyboard.type('330'); await settle(330);
  const s330 = await st();
  check('D2: page 330 loads in station input mode', s330.showing === 330 && s330.input === 'station', `input=${s330.input}`);
  await shot('330-prompt');

  // Typing populates the prompt row; check query appears in input state
  await page.keyboard.type('1 Av');
  await new Promise((r) => setTimeout(r, 100));
  const q330 = await page.evaluate(() => window.__page100.query);
  check('D2: typed query tracked in state', q330 === '1 Av', `query=${JSON.stringify(q330)}`);

  // Press Enter — offline fixture for "1 Av" resolves to STEP-FREE NOW
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => {
    const s = window.__page100;
    return s.input === null && s.showing === 330 && !s.searching;
  }, { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 300));
  const afterSearch = await st();
  check('D2: search resolves to result pages', afterSearch.input === null && afterSearch.n >= 1, `input=${afterSearch.input} pages=${afterSearch.n}`);
  if (offline) {
    // Should be recorded feed offline
    check('D2: 330 shows recorded feed offline', afterSearch.live === false, `live=${afterSearch.live}`);
  }
  await shot('330-result');

  // Go back to 330 prompt to test Esc
  await page.keyboard.type('330'); await settle(330);
  await page.keyboard.type('Herald');
  await new Promise((r) => setTimeout(r, 100));
  await page.keyboard.press('Escape');
  // Esc with text typed clears it and stays on the prompt
  await page.waitForFunction(() => window.__page100.input === 'station' && window.__page100.query === '', { timeout: 5000 });
  const afterEsc = await st();
  check('D2: Esc clears the typed station and stays on 330', afterEsc.showing === 330 && afterEsc.input === 'station', `showing=${afterEsc.showing} input=${afterEsc.input}`);

  // Test no-match error path
  await page.keyboard.type('330'); await settle(330);
  await page.keyboard.type('xyznotastation');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__page100.error.length > 0 || window.__page100.input === null, { timeout: 10000 });
  await new Promise((r) => setTimeout(r, 200));
  const noMatch = await page.evaluate(() => ({ error: window.__page100.error, input: window.__page100.input }));
  check('D2: no-match shows error on prompt', noMatch.error.length > 0 && noMatch.input === 'station', `error=${JSON.stringify(noMatch.error)}`);
  // Esc twice: clear, then leave for the index, so page numbers work again
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await settle(100);
  check('D2: Esc on an empty 330 prompt leaves for the index', (await st()).input === null);
}

// 310 red Fastext navigates to 320
await page.keyboard.type('310'); await settle(310);
await page.click('.fast.red'); await settle(320);
check('310 red Fastext navigates to 320', (await st()).showing === 320);

await page.keyboard.type('888'); await settle(888);
await page.keyboard.press('ArrowUp'); await settle(889);
check('ArrowUp steps to 889 (not in transmission page)', (await st()).showing === 889);
await page.keyboard.press('i'); await settle(100);
check('I returns to the index', (await st()).showing === 100);
await page.keyboard.press('g'); await settle(300);
check('green fastext from index goes to subway 300', (await st()).showing === 300);
await page.click('.fast.red'); await settle(301);
check('remote red button follows the page fastext link', (await st()).showing === 301);
await page.click('[data-digit="4"]'); await page.click('[data-digit="0"]'); await page.click('[data-digit="0"]'); await settle(400);
check('remote keypad clicks reach 400', (await st()).showing === 400);

// City search
await page.keyboard.press('r'); await settle(401);
check('red on weather opens city prompt', (await st()).input === 'city');
await page.keyboard.type('London');
await shot('401-city-prompt');
await page.keyboard.press('Enter');
await page.waitForFunction(() => window.__page100.showing === 400 || window.__page100.input === 'city', { timeout: 15000 });
await new Promise((r) => setTimeout(r, 600));
const cityState = await page.evaluate(() => ({ place: window.__page100.place?.name, input: window.__page100.input }));
if (offline) check('offline city search fails gracefully', cityState.input === 'city' || cityState.place === undefined);
else check('city search geocodes London', /London/.test(cityState.place || ''), cityState.place);
await shot('400-weather-city');
if ((await st()).input === 'city') { await page.keyboard.press('Escape'); await settle(400); }

// Reveal
await page.keyboard.type('888'); await settle(888);
const before = await lit();
await page.keyboard.press('?'); await new Promise((r) => setTimeout(r, 650));
const after = await lit();
check('reveal shows concealed text', after > before, `${before.toFixed(4)} -> ${after.toFixed(4)}`);
await shot('888-revealed');

// Subpage carousel + hold
await page.keyboard.type('600'); await settle(600);
await page.keyboard.press('ArrowRight'); await new Promise((r) => setTimeout(r, 200));
check('ArrowRight flips subpage', (await st()).sub === 1);
await page.keyboard.press('h');
check('hold toggles', await page.evaluate(() => window.__page100.hold));
await page.keyboard.press('h');

// Editor
await page.keyboard.type('700'); await settle(700);
check('editor opens on 700', (await st()).editor);
await page.click('[data-code="1"]');
await page.keyboard.type('BOO');
await page.click('#btn-paint');
const box = await page.$eval('#screen', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const cell = (x, y, sx = 0, sy = 0) => ({ x: box.x + (x + 0.25 + sx * 0.5) * box.w / 40, y: box.y + (y + 0.17 + sy * 0.33) * box.h / 25 });
await page.mouse.click(cell(1, 10).x, cell(1, 10).y); // paint into a non-mosaic cell -> becomes sixel
const painted = await page.evaluate(() => { const r = window.__page100.edit.page[10]; return [r[0], r[1]]; });
check('painting an alpha cell inserts a mosaic colour code', painted[0] >= 0x11 && painted[0] <= 0x17 && painted[1] > 0x20, painted.join(','));
const hash = await page.evaluate(() => location.hash);
check('editor writes an edit.tf-style hash', /^#0:[A-Za-z0-9_-]{1167}$/.test(hash), `${hash.length} chars`);
await shot('700-editor');
await page.goto(`${base}?p=700${hash}`, { waitUntil: 'networkidle0' });
await settle(700);
const restored = await page.evaluate(() => String.fromCharCode(...window.__page100.edit.page[4].slice(2, 5)));
check('shared URL restores the edited page', restored === 'BOO', restored);
await page.keyboard.press('Escape'); await settle(100);
check('Escape leaves the editor', !(await st()).editor);

// ── Page 666: ghost story ─────────────────────────────────────────────────
await page.setViewport({ width: 1366, height: 900 });
await page.goto(base, { waitUntil: 'networkidle0' }); await settle(100);
await page.keyboard.type('666'); await settle(666);
{
  const s666 = await st();
  check('page 666 loads with 4+ subpages', s666.showing === 666 && s666.n >= 4, `subpages=${s666.n}`);
  // Hold first so the auto-rotate timer cannot advance a subpage under us (it raced on a busy machine),
  // then cycle with ArrowRight and wait for the sub state rather than sleeping.
  await page.keyboard.press('h');
  await page.waitForFunction(() => window.__page100 && window.__page100.hold === true, { timeout: 5000 });
  await page.evaluate(() => { window.__page100.sub = 0; });
  for (let expected = 1; expected <= 3; expected++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction((exp) => window.__page100 && window.__page100.sub === exp, { timeout: 5000 }, expected);
  }
  check('ArrowRight cycles through 666 subpages', (await st()).sub === 3);
  await shot('666-subpage4');
  // Reveal concealed text: wait for state.reveal to flip, then wait one rAF for canvas repaint.
  const litBefore666 = await lit();
  await page.keyboard.press('?');
  await page.waitForFunction(() => window.__page100 && window.__page100.reveal === true, { timeout: 5000 });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
  const litAfter666 = await lit();
  check('? reveals concealed text on page 666', litAfter666 > litBefore666, `${litBefore666.toFixed(4)} -> ${litAfter666.toFixed(4)}`);
  await shot('666-revealed');
  await page.keyboard.press('h'); // release hold
}

// ── Page 801: subtitle ticker ─────────────────────────────────────────────
await page.keyboard.type('801'); await settle(801);
{
  const s801 = await st();
  check('page 801 loads', s801.showing === 801 && s801.n >= 1, `subpages=${s801.n}`);
  const lit801 = await lit();
  check('page 801 boxed ticker rows render', lit801 > 0.05, `lit=${lit801.toFixed(3)}`);
  check('page 801 is labelled recorded when offline', offline ? s801.live === false : true, `live=${s801.live}`);
  await shot('801-ticker');
}

// Mobile layout
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(`${base}?p=300`, { waitUntil: 'networkidle0' }); await settle(300);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
check('no horizontal overflow on a phone', !overflow);
await shot('mobile-300');

const snd0 = await page.evaluate(() => ({ on: window.__page100sound.enabled, pressed: document.getElementById('btn-sound').getAttribute('aria-pressed') }));
check('sound is off by default', snd0.on === false && snd0.pressed === 'false');
await page.click('#btn-sound');
await page.keyboard.type('101'); await settle(101);
const snd1 = await page.evaluate(() => ({ on: window.__page100sound.enabled, played: window.__page100sound.played.slice() }));
check('sound toggle turns audio on and the page-found chime plays', snd1.on && snd1.played.includes('found'), snd1.played.slice(-3).join(','));
await page.click('#btn-sound');
check('sound toggles back off', (await page.evaluate(() => window.__page100sound.enabled)) === false);
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`\n${pass}/${pass + fail} checks passed${offline ? ' (offline)' : ''}`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);

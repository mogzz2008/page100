// 1920x1080@60 raw capture for tools/compose-v3.py (v3 cut: commuter hook, step-free detours, real Kiro footage).
// Prereq: (cd video && python3 tts.py --count N)
// Usage: node tools/record-v3.mjs   -> /tmp/kiroween-v3/screen.mp4 + meta.json
import puppeteer from 'puppeteer-core';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';

const OUT = '/tmp/kiroween-v3/';
mkdirSync(OUT, { recursive: true });
const dur = JSON.parse(readFileSync('video/out/durations.json', 'utf8'));
const SCENES = JSON.parse(readFileSync('video/scenes.json', 'utf8'));
const PAD = 0.55; // seconds of picture after each line
const DISPLAY = ':97';
for (const line of execFileSync('ps', ['-eo', 'pid,cmd'], { encoding: 'utf8' }).split('\n')) {
  if (line.includes('Xvfb :97') || (line.includes('x11grab') && line.includes(':97'))) {
    const pid = Number(line.trim().split(/\s+/)[0]);
    if (pid) try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ }
  }
}
process.on('unhandledRejection', (e) => { console.error(e); try { ff?.kill('SIGKILL'); } catch { /* */ } try { xvfb.kill(); } catch { /* */ } process.exit(1); });
const xvfb = spawn('Xvfb', [DISPLAY, '-screen', '0', '1920x1080x24', '-nolisten', 'tcp'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(900);

const server = await serve(0);
const base = `http://localhost:${server.address().port}/`;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: false,
  defaultViewport: null,
  protocolTimeout: 180000, // the box can be busy; a slow evaluate must not abort the take
  env: { ...process.env, DISPLAY },
  args: ['--no-sandbox', '--kiosk', '--window-size=1920,1080', '--window-position=0,0', '--hide-scrollbars',
    '--disable-infobars', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--force-device-scale-factor=1'],
});
const [page] = await browser.pages();
const css = readFileSync('video/rec-style.css', 'utf8');
async function boot(url) {
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => window.__page100 && !window.__page100.searching, { timeout: 30000 });
  await page.addStyleTag({ content: css });
  await page.evaluate(() => {
    const d = document.createElement('div'); d.id = 'gcur';
    d.innerHTML = '<svg width="34" height="34" viewBox="0 0 32 32"><path d="M3 2 L3 26 L10 20 L16 30 L20 28 L14 18 L25 18 Z" fill="#fff200" stroke="#111" stroke-width="1.4"/></svg>';
    document.body.append(d);
    const k = document.createElement('div'); k.className = 'kick'; k.id = 'kick'; document.body.append(k);
  });
}
await boot(`${base}?p=320`);
await sleep(2500);

const kick = (k1, k2, k3 = '') => page.evaluate(({ k1, k2, k3 }) => {
  const k = document.getElementById('kick'); k.classList.remove('in'); void k.offsetWidth;
  k.innerHTML = `<div class="k1">${k1}</div><div class="k2">${k2}</div><div class="k3">${k3}</div>`; k.classList.add('in');
}, { k1, k2, k3 });
const zoom = (s, ox = 420, oy = 420) => page.evaluate(({ s, ox, oy }) => {
  const el = document.querySelector('.set'); el.style.transformOrigin = `${ox}px ${oy}px`; el.style.transform = `scale(${s})`;
}, { s, ox, oy });
const overlay = (html) => page.evaluate((h) => {
  document.querySelectorAll('.ov').forEach((e) => e.remove());
  const d = document.createElement('div'); d.className = 'ov'; d.innerHTML = h; document.body.append(d);
}, html);
const unoverlay = () => page.evaluate(() => document.querySelectorAll('.ov').forEach((e) => {
  e.classList.add('out'); setTimeout(() => e.remove(), 500);
}));
const settle = (n) => page.waitForFunction((n) => window.__page100.showing === n && !window.__page100.searching,
  { timeout: 20000 }, n).catch(() => {});
async function cursorTo(x, y, ms = 360) {
  await page.evaluate(async ({ x, y, ms }) => {
    const c = document.getElementById('gcur'); const r = c.getBoundingClientRect();
    const x0 = r.left; const y0 = r.top; const t0 = performance.now();
    await new Promise((res) => {
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / ms); const e = 1 - Math.pow(1 - p, 3);
        c.style.left = `${x0 + (x - x0) * e}px`; c.style.top = `${y0 + (y - y0) * e}px`;
        if (p < 1) requestAnimationFrame(tick); else res();
      };
      requestAnimationFrame(tick);
      setTimeout(() => { c.style.left = `${x}px`; c.style.top = `${y}px`; res(); }, ms + 400); // never wait on a stalled rAF
    });
  }, { x, y, ms });
}
async function clickSel(sel, ms = 260) {
  const box = await page.$eval(sel, (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await cursorTo(box.x, box.y, ms);
  await page.$eval(sel, (el) => el.classList.add('on'));
  await page.click(sel);
  await sleep(70);
  await page.$eval(sel, (el) => el.classList.remove('on'));
}
async function dial(n) {
  for (const d of String(n)) { await clickSel(`[data-digit="${d}"]`, 200); await sleep(70); }
  await settle(n);
}
const st = () => page.evaluate(() => ({ showing: window.__page100.showing, sub: window.__page100.sub, n: window.__page100.pages.length }));
const screenText = () => page.evaluate(() => (window.__page100.pages[window.__page100.sub] || []).map((r) => String.fromCharCode(...r.map((c) => (c >= 32 && c < 127 ? c : 32)))).join('\n'));

// Pick a Queens detour for the hook, if one is out today.
const QUEENS = ['Rockaway', 'Jamaica', 'Flushing', 'Jackson H', 'Roosevelt', 'Forest Hills', 'Court Sq', 'Queensboro', 'Queens Plaza', 'Astoria',
  'Elmhurst', 'Woodhaven', 'Sutphin', 'Kew Gardens', 'Howard Beach', 'Far Rockaway', 'Mets', 'Briarwood', 'Lefferts', 'Junction Blvd', 'Woodside',
  '74 St', '61 St', '111 St', '103 St-Corona', 'Ditmars', 'Broad Channel', 'Beach ', 'Aqueduct', 'Ozone Park', 'Hunters Point', 'Vernon',
  '21 St-Queensbridge', 'Parsons', '169 St', '179 St', '71 Av', '75 Av', 'Union Tpke', 'Grand Av-Newtown', 'Steinway', '46 St', '65 St', '36 St'];
await page.keyboard.press('h'); // hold the carousel while we pick
let pick = 0;
{
  const { n } = await st();
  const rows = (i, a, b) => page.evaluate((i, a, b) => (window.__page100.pages[i] || []).slice(a, b).map((r) => String.fromCharCode(...r.map((c) => (c >= 32 && c < 127 ? c : 32)))).join(' '), i, a, b);
  const isQueens = (t) => QUEENS.some((q) => new RegExp(`(^|[^0-9A-Za-z])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(t));
  let fallback = -1;
  for (let i = 0; i < n; i++) {
    const head = await rows(i, 3, 6);
    const body = await rows(i, 9, 21);
    if (body.includes('CONTINUED') || /not available|NO DETOUR|NO ALT ROUTE/.test(body)) continue; // the hook needs a real detour
    if (fallback < 0) fallback = i;
    if (isQueens(head)) { pick = i; fallback = -2; break; }
  }
  if (fallback >= 0) pick = fallback;
  for (let i = 0; i < pick; i++) { await page.keyboard.press('ArrowRight'); await sleep(120); }
}
console.log('hook subpage', pick, (await screenText()).split('\n').slice(3, 5).join(' | '));

// Sync marker: a red square at the top-left for 400 ms; compose finds its first frame.
await page.evaluate(() => { const m = document.createElement('div'); m.id = 'sync'; m.style.cssText = 'position:fixed;left:0;top:0;width:48px;height:48px;background:#f00;z-index:9999;display:none'; document.body.append(m); });

const ff = spawn('ffmpeg', ['-y', '-use_wallclock_as_timestamps', '1', '-f', 'x11grab', '-draw_mouse', '0', '-video_size', '1920x1080',
  '-framerate', '60', '-i', `${DISPLAY}.0`, '-vf', 'fps=60,format=yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '14', '-an',
  `${OUT}screen.mp4`], { stdio: ['pipe', 'ignore', 'pipe'] });
let fferr = ''; ff.stderr.on('data', (b) => { fferr += b.toString(); });
await sleep(1500);
await page.evaluate(() => { document.getElementById('sync').style.display = 'block'; });
const t0 = Date.now();
await sleep(400);
await page.evaluate(() => { document.getElementById('sync').remove(); });
await sleep(600);

const starts = {}; const ends = {};
async function scene(id, fn) {
  starts[id] = (Date.now() - t0) / 1000;
  console.log('scene', id, starts[id].toFixed(1));
  const end = Date.now() + (dur[id] + PAD) * 1000;
  await fn();
  const left = end - Date.now();
  if (left > 0) await sleep(left);
  ends[id] = (Date.now() - t0) / 1000;
}
const K = Object.fromEntries(SCENES.map((s) => [s.id, s.kicker]));

await scene('h1', async () => {
  await kick(K.h1, 'STEP-FREE<br>DETOURS', 'Live from the MTA elevator feeds');
  await zoom(1.035, 380, 330);
});
await scene('h2', async () => {
  await zoom(1);
  await overlay('<h1>PAGE 100</h1><p>teletext, resurrected · live New York data</p><div class="tag">KIROWEEN 2026 · RESURRECTION</div>');
  await sleep(3600);
  await page.keyboard.press('h');
  await page.keyboard.press('i');
  await settle(100);
  await kick('P100 · INDEX', 'BACK ON<br>AIR', 'Type a page number');
  await unoverlay();
});
await scene('s2', async () => {
  await sleep(900);
  await dial(600);
  await kick('P600 · MOSAICS', 'THE REAL<br>DECODER', '25 rows · 40 columns · 7-bit codes');
  await sleep(2600);
  await page.keyboard.press('ArrowRight');
  await sleep(2400);
  await dial(888);
});
await scene('s3', async () => {
  await dial(300);
  await kick(K.s3, 'NYC SUBWAY', 'MTA GTFS-RT alerts, live');
  await zoom(1.03, 380, 260);
  await sleep(3000);
  await clickSel('button.fast.red', 300);
  await settle(301);
  await sleep(1400);
  await page.keyboard.press('ArrowRight');
});
await scene('s4', async () => {
  await zoom(1);
  await dial(310);
  await kick('P310', 'STEP-FREE<br>WATCH', 'Every lift and escalator out now');
  await sleep(3200);
  await clickSel('button.fast.red', 320);
  await settle(320);
  await page.keyboard.press('h');
  await kick('P320 · NEW', 'STEP-FREE<br>DETOURS', 'The MTA\'s own accessible route');
  await zoom(1.035, 380, 360);
  await sleep(4200);
  await page.keyboard.press('h');
  await zoom(1);
  await clickSel('button.fast.green', 320);
  await settle(321);
  await kick('P321 · NEW', 'PLANNED<br>CLOSURES', 'Scheduled elevator outages');
});
await scene('s5', async () => {
  await dial(101);
  await kick(K.s5, 'NEWS &amp;<br>WEATHER', 'Hacker News · Open-Meteo');
  await sleep(2600);
  await dial(400);
});
await scene('s6', async () => {
  await dial(666);
  await kick('P666 · HIDDEN', 'THE LAST<br>ENGINEER', 'A Kiroween ghost story');
  await sleep(700);
  await clickSel('#btn-reveal', 240);
  await sleep(1200);
  await dial(801);
  await kick('P801', 'SUBTITLE<br>TICKER', 'Boxed text, Start Box / End Box');
  await sleep(1900);
  await dial(700);
  await kick('P700', 'PAGE<br>EDITOR', 'Real control codes · share as a link');
  await clickSel('#btn-clear', 160);
  await clickSel('[data-code="13"]', 200);
  await clickSel('[data-code="3"]', 200);
  await page.keyboard.type('BOO!', { delay: 90 });
  await clickSel('#btn-paint', 240);
  const box = await page.$eval('#screen', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  let first = true;
  for (let y = 11; y < 12; y++) {
    for (let x = 12; x < 17; x++) {
      for (let sy = 0; sy < 3; sy++) {
        for (let sx = 0; sx < 2; sx++) {
          const cx = box.x + (x + 0.25 + sx * 0.5) * box.w / 40; const cy = box.y + (y + 0.17 + sy * 0.33) * box.h / 25;
          await cursorTo(cx, cy, first ? 240 : 14); first = false;
          await page.mouse.click(cx, cy);
        }
      }
    }
  }
});
// s7 (Kiro terminal) is composited from the asciinema recording; nothing to capture here.
await scene('s8', async () => {
  // Real fallback: cut the network and reload, so the feeds come from fixtures/ and the screen says so.
  await page.setRequestInterception(true);
  page.on('request', (r) => (r.url().startsWith(base) ? r.continue() : r.abort()));
  await boot(`${base}?p=300`);
  await settle(300);
  await kick('OFFLINE?', 'RECORDED<br>FEED', 'Fixtures, labelled honestly');
  await sleep(Math.max(1500, (dur.s8 - 4.2) * 1000));
  await overlay('<h1>PAGE 100</h1><p>back on air</p><div class="tag">KIROWEEN 2026 · OPEN SOURCE · MIT</div><div class="url">mogzz2008.github.io/page100</div>');
});
await sleep(1500);
ff.stdin.write('q');
await new Promise((r) => ff.on('close', r));
await browser.close(); server.close(); xvfb.kill();
const meta = { starts, ends, dur, pad: PAD, recordedAt: new Date().toISOString(), hookSubpage: pick };
writeFileSync(`${OUT}meta.json`, JSON.stringify(meta, null, 2));
console.log(meta);
if (fferr.includes('rror')) console.log('ffmpeg tail:', fferr.slice(-600));

// Records video/out/demo.mp4: Xvfb + Chrome kiosk + ffmpeg x11grab, scenes timed to edge-tts narration.
// Prereq: python video/tts.py (writes video/out/s*.mp3 + durations.json). Usage: node tools/record-demo.mjs
import puppeteer from 'puppeteer-core';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';

const OUT = 'video/out/';
const dur = JSON.parse(readFileSync(`${OUT}durations.json`, 'utf8'));
const DISPLAY = ':97';
const xvfb = spawn('Xvfb', [DISPLAY, '-screen', '0', '1280x720x24', '-nolisten', 'tcp'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(800);
const server = await serve(0);
const base = `http://localhost:${server.address().port}/`;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: false, defaultViewport: null,
  env: { ...process.env, DISPLAY },
  args: ['--no-sandbox', '--kiosk', '--window-size=1280,720', '--window-position=0,0', '--hide-scrollbars', '--disable-infobars', '--no-first-run', '--autoplay-policy=no-user-gesture-required'],
});
const [page] = await browser.pages();
await page.goto(base, { waitUntil: 'networkidle0' });
await page.waitForFunction(() => window.__page100 && window.__page100.showing === 100, { timeout: 20000 });
await page.addStyleTag({ content: `
  .ov{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:99;
      background:radial-gradient(circle at 50% 40%,#101a3a,#05060c 70%);color:#fff;font-family:Bedstead,monospace;transition:opacity .6s}
  .ov h1{font-size:76px;margin:0;color:#ff0;text-shadow:0 0 18px #ff0a}.ov p{font-size:24px;color:#0ff;margin:14px 0 0}
  .ov .tag{margin-top:26px;font-size:18px;color:#f0f;letter-spacing:2px}
  .ov pre{font-size:22px;line-height:1.35;color:#0f0;text-align:left;margin:0;background:#000a;padding:22px 30px;border:2px solid #0ff4;border-radius:10px}
  .ov.out{opacity:0}
  .cap{position:fixed;left:22px;bottom:18px;z-index:98;font:600 20px system-ui,sans-serif;color:#fff;background:#000c;border-left:5px solid #ff0;
       padding:8px 14px;border-radius:6px;transition:opacity .3s}` });
const overlay = (html) => page.evaluate((h) => { document.querySelectorAll('.ov').forEach((e) => e.remove()); const d = document.createElement('div'); d.className = 'ov'; d.innerHTML = h; document.body.append(d); }, html);
const unoverlay = () => page.evaluate(() => document.querySelectorAll('.ov').forEach((e) => { e.classList.add('out'); setTimeout(() => e.remove(), 650); }));
const cap = (t) => page.evaluate((t) => { let c = document.querySelector('.cap'); if (!c) { c = document.createElement('div'); c.className = 'cap'; document.body.append(c); } c.textContent = t; c.style.opacity = t ? 1 : 0; }, t);
const settle = (n) => page.waitForFunction((n) => window.__page100.showing === n && !window.__page100.searching, { timeout: 15000 }, n).catch(() => {});
const dial = async (n) => { for (const d of String(n)) { await page.keyboard.press(d); await sleep(260); } await settle(n); };
await page.mouse.move(1279, 719);
await overlay('<h1>PAGE 100</h1><p>teletext, resurrected · live data · real Level 1 decoder</p><div class="tag">KIROWEEN 2026 · RESURRECTION</div>');
await sleep(600);

const ff = spawn('ffmpeg', ['-y', '-use_wallclock_as_timestamps', '1', '-f', 'x11grab', '-draw_mouse', '0', '-video_size', '1280x720', '-framerate', '30', '-i', `${DISPLAY}.0`,
  '-vf', 'fps=30', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '16', '-pix_fmt', 'yuv420p', `${OUT}screen.mp4`], { stdio: ['pipe', 'ignore', 'ignore'] });
await sleep(800);
const t0 = Date.now(); const starts = {}; const GAP = 450;
async function scene(id, fn) {
  starts[id] = (Date.now() - t0) / 1000;
  const end = Date.now() + dur[id] * 1000 + GAP;
  await fn();
  const left = end - Date.now();
  if (left > 0) await sleep(left);
}
await scene('s1', async () => { await sleep(5200); await unoverlay(); await sleep(700); await cap('P100 · the index, drawn in mosaic graphics'); });
await scene('s2', async () => { await sleep(2500); await cap('Type 3 digits → the header rolls until your page "comes round"'); await dial(888); await sleep(1800); await dial(100); await sleep(2500); await cap('40×25 cells · 7-bit codes · set-after colours · double height · flash · sixels'); });
await scene('s3', async () => { await cap('P101 · live headlines (Hacker News)'); await dial(101); await sleep(2200); await page.keyboard.press('ArrowDown'); await sleep(50); await dial(102); await cap('P102 · one story per page · Enter opens it'); });
await scene('s4', async () => { await cap('P300 · NYC subway status · MTA GTFS-RT live alerts'); await dial(300); await sleep(5200); await cap('P301 · every alert for the line · rotating subpages'); await page.keyboard.press('r'); await sleep(2600); await page.keyboard.press('ArrowRight'); });
await scene('s5', async () => { await cap('P310 · step-free watch · elevators & escalators out now'); await dial(310); });
await scene('s6', async () => { await cap('P400 · weather for Elmhurst, NY (Open-Meteo)'); await dial(400); });
await scene('s7', async () => { await cap('P600 · mosaic gallery'); await dial(600); await sleep(1600); await page.keyboard.press('ArrowRight'); await sleep(1500); await cap('P888 · press ? to reveal concealed text'); await dial(888); await sleep(1000); await page.keyboard.press('?'); });
await scene('s7b', async () => {
  await cap('P666 · hidden ghost story · flash, conceal, separated + hold mosaics');
  await dial(666);
  await sleep(700);
  await page.keyboard.press('?');
  await sleep(900);
  await page.keyboard.press('ArrowRight');
});
await scene('s7c', async () => {
  await cap('P801 · subtitle ticker · boxed text (Start Box / End Box)');
  await dial(801);
  // Stay on 801 for the rest of this scene so the crawl is on screen for 5+ seconds.
});
await scene('s8', async () => {
  await page.keyboard.press('?');
  await cap('P700 · editor · real control codes · paint sixels · share as edit.tf link'); await dial(700); await sleep(600);
  await page.click('[data-code="13"]'); await page.click('[data-code="3"]'); await page.keyboard.type('BOO!', { delay: 160 }); await sleep(400);
  await page.click('#btn-paint');
  const box = await page.$eval('#screen', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  for (let y = 11; y < 14; y++) for (let x = 12; x < 18; x++) for (let sy = 0; sy < 3; sy++) for (let sx = 0; sx < 2; sx++) { if ((y === 13 && (x === 13 || x === 16) && sy === 2)) continue; await page.mouse.click(box.x + (x + 0.25 + sx * 0.5) * box.w / 40, box.y + (y + 0.17 + sy * 0.33) * box.h / 25); await sleep(25); }
  await page.mouse.move(1279, 719);
});
await scene('s9', async () => {
  await cap('');
  await overlay(`<pre>.kiro/
├─ steering/   product · tech · structure  (40×25 rules)
├─ specs/
│  ├─ page100-magazine/  requirements · design · tasks
│  └─ page100-phase2/    property tests · P666 · P801  (run in Kiro CLI)
├─ hooks/      test-on-save · geometry-guard · fixture-refresh
└─ agents/     teletext-editor</pre>`);
});
await scene('s10', async () => {
  await unoverlay(); await page.keyboard.press('Escape'); await settle(100);
  await cap('Feeds down? → RECORDED FEED fallback · 58 unit + 39 e2e checks · MIT');
  await sleep(dur.s10 * 1000 - 3200);
  await cap(''); await overlay('<h1>PAGE 100</h1><p>back on air</p><div class="tag">KIROWEEN 2026 · OPEN SOURCE · MIT</div>');
});
await sleep(2600);
ff.stdin.write('q'); await new Promise((r) => ff.on('close', r));
await browser.close(); server.close(); xvfb.kill();
const ids = Object.keys(starts);
const inputs = ids.flatMap((id) => ['-i', `${OUT}${id}.mp3`]);
const filt = ids.map((id, i) => `[${i + 1}:a]adelay=${Math.round(starts[id] * 1000 + 250)}|${Math.round(starts[id] * 1000 + 250)}[a${i}]`).join(';')
  + ';' + ids.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${ids.length}:normalize=0,apad[a]`;
execFileSync('ffmpeg', ['-y', '-i', `${OUT}screen.mp4`, ...inputs, '-filter_complex', filt, '-map', '0:v', '-map', '[a]',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', 'demo.mp4'], { stdio: 'ignore' });
console.log('starts', starts);
console.log(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', 'demo.mp4']).toString().trim(), 's');

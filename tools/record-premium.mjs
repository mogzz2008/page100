// 1920x1080@60 raw capture for tools/compose-demo.py.
// Prereq: python video/tts.py && python video/synthbed.py
// Usage: node tools/record-premium.mjs
import puppeteer from 'puppeteer-core';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';

const OUT = '/tmp/kiroween-demo/';
mkdirSync(OUT, { recursive: true });
const dur = JSON.parse(readFileSync('video/out/durations.json', 'utf8'));
const DISPLAY = ':97';
for (const line of execFileSync('ps', ['-eo', 'pid,cmd'], { encoding: 'utf8' }).split('\n')) {
  if (line.includes('Xvfb :97') || (line.includes('x11grab') && line.includes(':97'))) {
    const pid = Number(line.trim().split(/\s+/)[0]);
    if (pid) try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
  }
}
const xvfb = spawn('Xvfb', [DISPLAY, '-screen', '0', '1920x1080x24', '-nolisten', 'tcp'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(800);

const server = await serve(0);
const base = `http://localhost:${server.address().port}/`;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: false,
  defaultViewport: null,
  env: { ...process.env, DISPLAY },
  args: [
    '--no-sandbox', '--kiosk', '--window-size=1920,1080', '--window-position=0,0',
    '--hide-scrollbars', '--disable-infobars', '--no-first-run',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const [page] = await browser.pages();
await page.goto(base, { waitUntil: 'networkidle0' });
await page.waitForFunction(() => window.__page100 && window.__page100.showing === 100, { timeout: 20000 });

await page.addStyleTag({ content: `
  html, body, button, canvas { cursor: none !important; }
  html, body { overflow: hidden; }
  .stage { max-width: 1760px; padding: 18px 40px 10px; }
  .brand h1 { font-size: 64px; }
  .brand p { font-size: 22px; color: #d7d1f0; }
  .hint { display: none; }
  .ov{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:99;
      background:radial-gradient(circle at 50% 38%,#1a1240 0%,#0a0714 62%,#050308 100%);color:#fff;
      font-family:Bedstead,monospace;overflow:hidden}
  .ov::before{content:'';position:absolute;inset:0;pointer-events:none;
      background:repeating-linear-gradient(to bottom, rgba(0,0,0,.18) 0 1px, transparent 1px 3px);
      animation:scan 6s linear infinite}
  @keyframes scan { to { background-position: 0 120px; } }
  .ov h1{font-size:110px;margin:0;color:#ff0;letter-spacing:6px;text-shadow:0 0 28px #ff0a, 6px 6px 0 #2b4dff;
      animation:pop .7s cubic-bezier(.2,1.4,.3,1) both}
  .ov p{font-size:28px;color:#0ff;margin:18px 0 0;letter-spacing:1px;animation:pop .7s .15s cubic-bezier(.2,1.4,.3,1) both}
  .ov .tag{margin-top:32px;font-size:20px;color:#f0f;letter-spacing:4px;animation:pop .7s .3s cubic-bezier(.2,1.4,.3,1) both}
  .ov pre{font-size:28px;line-height:1.4;color:#0f0;text-align:left;margin:0;background:#000c;
      padding:28px 40px;border:2px solid #0ff6;border-radius:14px;
      box-shadow:0 0 40px #0ff3, inset 0 0 30px #0f03;animation:pop .5s both}
  .ov.out{opacity:0;transition:opacity .55s}
  @keyframes pop { from { opacity:0; transform:translateY(18px) scale(.96);} to { opacity:1; transform:none;} }
  #gcur{position:fixed;left:960px;top:540px;width:32px;height:32px;z-index:400;pointer-events:none;
        filter:drop-shadow(0 2px 6px #000c)}
` });
await page.evaluate(() => {
  const d = document.createElement('div');
  d.id = 'gcur';
  d.innerHTML = '<svg width="32" height="32" viewBox="0 0 32 32"><path d="M3 2 L3 26 L10 20 L16 30 L20 28 L14 18 L25 18 Z" fill="#fff200" stroke="#111" stroke-width="1.4"/></svg>';
  document.body.append(d);
});

const overlay = (html) => page.evaluate((h) => {
  document.querySelectorAll('.ov').forEach((e) => e.remove());
  const d = document.createElement('div'); d.className = 'ov'; d.innerHTML = h; document.body.append(d);
}, html);
const unoverlay = () => page.evaluate(() => document.querySelectorAll('.ov').forEach((e) => {
  e.classList.add('out'); setTimeout(() => e.remove(), 600);
}));
const settle = (n) => page.waitForFunction(
  (n) => window.__page100.showing === n && !window.__page100.searching,
  { timeout: 15000 }, n,
).catch(() => {});

async function cursorTo(x, y, ms = 380) {
  await page.evaluate(async ({ x, y, ms }) => {
    const c = document.getElementById('gcur');
    const r = c.getBoundingClientRect();
    const x0 = r.left, y0 = r.top;
    const t0 = performance.now();
    await new Promise((res) => {
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / ms);
        const e = 1 - Math.pow(1 - p, 3);
        c.style.left = `${x0 + (x - x0) * e}px`;
        c.style.top = `${y0 + (y - y0) * e}px`;
        if (p < 1) requestAnimationFrame(tick); else res();
      };
      requestAnimationFrame(tick);
    });
  }, { x, y, ms });
}
async function clickSel(sel, ms = 300) {
  const box = await page.$eval(sel, (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await cursorTo(box.x, box.y, ms);
  await page.$eval(sel, (el) => el.classList.add('on'));
  await page.click(sel);
  await sleep(70);
  await page.$eval(sel, (el) => el.classList.remove('on'));
}
async function dial(n) {
  for (const d of String(n)) {
    await clickSel(`[data-digit="${d}"]`, 240);
    await sleep(90);
  }
  await settle(n);
}

const boxes = {};
async function snapBox(tag) {
  boxes[tag] = await page.evaluate(() => {
    const tv = document.getElementById('tv').getBoundingClientRect();
    const sc = document.getElementById('screen').getBoundingClientRect();
    const round = (r) => ({ x: r.x, y: r.y, w: r.width, h: r.height });
    return { tv: round(tv), screen: round(sc) };
  });
  boxes[tag].t = (Date.now() - t0) / 1000;
}

await overlay('<h1>PAGE 100</h1><p>teletext, resurrected · live data · real Level 1 decoder</p><div class="tag">KIROWEEN 2026 · RESURRECTION</div>');
await sleep(400);

const ff = spawn('ffmpeg', [
  '-y', '-use_wallclock_as_timestamps', '1',
  '-f', 'x11grab', '-draw_mouse', '0', '-video_size', '1920x1080', '-framerate', '60',
  '-i', `${DISPLAY}.0`,
  '-vf', 'fps=60,format=yuv420p',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '16', '-an',
  `${OUT}screen.mp4`,
], { stdio: ['pipe', 'ignore', 'pipe'] });
let fferr = '';
ff.stderr.on('data', (b) => { fferr += b.toString(); });
await sleep(800);

const t0 = Date.now();
const starts = {};
const GAP = 380;
async function scene(id, fn) {
  starts[id] = (Date.now() - t0) / 1000;
  const end = Date.now() + dur[id] * 1000 + GAP;
  await fn();
  const left = end - Date.now();
  if (left > 0) await sleep(left);
}

await scene('s1', async () => {
  await sleep(4000);
  await unoverlay();
  await sleep(600);
  await snapBox('index');
});
await scene('s2', async () => {
  await dial(888);
  await sleep(1000);
  await dial(100);
});
await scene('s3', async () => {
  await dial(101);
  await sleep(1500);
  await dial(102);
});
await scene('s4', async () => {
  await dial(300);
  await sleep(2800);
  await clickSel('button.fast.red', 320);
  await sleep(1600);
  await page.keyboard.press('ArrowRight');
  await snapBox('subway');
});
await scene('s5', async () => {
  await dial(310);
});
await scene('s6', async () => {
  await dial(400);
});
await scene('s7', async () => {
  await dial(600);
  await sleep(1400);
  await page.keyboard.press('ArrowRight');
  await sleep(1200);
  await dial(888);
  await sleep(700);
  await clickSel('#btn-reveal', 300);
});
await scene('s7b', async () => {
  await dial(666);
  await snapBox('p666');
  await sleep(600);
  await clickSel('#btn-reveal', 280);
  await sleep(900);
  await page.keyboard.press('ArrowRight');
  // Keep 666 on screen until the line is done, then pre-dial 801 so s7c opens on the ticker.
  const shown = Date.now();
  while (Date.now() - shown < 1600) await sleep(80);
  await dial(801);
  await snapBox('p801');
});
await scene('s7c', async () => {
  // 801 is already settled; let the boxed ticker crawl for the full line.
  const sc = boxes.p801?.screen;
  if (sc) await cursorTo(sc.x + sc.w * 0.5, sc.y + sc.h * 0.45, 700);
  await sleep(Math.max(0, dur.s7c * 1000 - 800));
});
await scene('s8', async () => {
  await dial(700);
  await sleep(400);
  await clickSel('[data-code="13"]', 280);
  await clickSel('[data-code="3"]', 240);
  await page.keyboard.type('BOO!', { delay: 140 });
  await sleep(250);
  await clickSel('#btn-paint', 280);
  const box = await page.$eval('#screen', (c) => {
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  let first = true;
  for (let y = 11; y < 14; y++) {
    for (let x = 12; x < 18; x++) {
      for (let sy = 0; sy < 3; sy++) {
        for (let sx = 0; sx < 2; sx++) {
          if (y === 13 && (x === 13 || x === 16) && sy === 2) continue;
          const cx = box.x + (x + 0.25 + sx * 0.5) * box.w / 40;
          const cy = box.y + (y + 0.17 + sy * 0.33) * box.h / 25;
          await cursorTo(cx, cy, first ? 280 : 28);
          first = false;
          await page.mouse.click(cx, cy);
        }
      }
    }
  }
  await snapBox('editor');
});
await scene('s9', async () => {
  await overlay(`<div class="tag">BUILT WITH KIRO</div><pre>.kiro/
├─ steering/   product · tech · structure  (40×25 rules)
├─ specs/
│  ├─ page100-magazine/  requirements · design · tasks
│  └─ page100-phase2/    property tests · P666 · P801  (run in Kiro CLI)
├─ hooks/      test-on-save · geometry-guard · fixture-refresh
└─ agents/     teletext-editor</pre>`);
  await snapBox('kiro');
});
await scene('s10', async () => {
  await unoverlay();
  await clickSel('#btn-index', 300);
  await settle(100);
  await sleep(Math.max(800, dur.s10 * 1000 - 3600));
  await overlay('<h1>PAGE 100</h1><p>back on air</p><div class="tag">KIROWEEN 2026 · OPEN SOURCE · MIT</div>');
});
await sleep(2400);

ff.stdin.write('q');
await new Promise((r) => ff.on('close', r));
await browser.close();
server.close();
xvfb.kill();

const meta = { starts, boxes, dur, recordedAt: new Date().toISOString(), size: '1920x1080', fps: 60 };
writeFileSync(`${OUT}meta.json`, JSON.stringify(meta, null, 2));
writeFileSync('video/out/record-meta.json', JSON.stringify(meta, null, 2));
const vdur = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `${OUT}screen.mp4`]).toString().trim();
console.log('starts', starts);
console.log('raw', vdur, 's');
if (fferr) console.log('ffmpeg tail:', fferr.slice(-400));

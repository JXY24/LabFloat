'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');

const EDGE = 'C://Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROOT = __dirname;
const OUT = process.env.OUT_DIR || path.join(ROOT, 'frames', 'all');
const FPS = Number(process.env.FPS || 30);
const DUR = Number(process.env.DUR || 59.6);
const DSF = Number(process.env.DSF || 1);
const QUALITY = Number(process.env.JQ || 93);
const START = Number(process.argv[2] || 0);
const END = Number(process.argv[3] || Math.round(DUR * FPS));
const TOTAL = Math.round(DUR * FPS);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    executablePath: EDGE,
    headless: true,
    args: ['--disable-gpu', '--hide-scrollbars', '--force-color-profile=srgb', '--allow-file-access-from-files'],
  });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: DSF });
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.goto('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'), { waitUntil: 'load' });
  await page.waitForFunction(
    () => document.fonts.status === 'loaded' && Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0) && (() => { const v = document.querySelector('#s2dvideo'); return !v || (v.readyState >= 2 && v.duration > 8.9); })(),
    null,
    { timeout: 20000 }
  );
  await page.waitForTimeout(250);
  const t0 = Date.now();
  let done = 0;
  for (let f = START; f < END && f < TOTAL; f++) {
    const file = path.join(OUT, 'f_' + String(f).padStart(5, '0') + '.jpg');
    if (fs.existsSync(file) && fs.statSync(file).size > 8000) { done++; continue; }
    await page.evaluate((t) => window.__seek(t), f / FPS);
    await page.screenshot({ path: file, type: 'jpeg', quality: QUALITY });
    done++;
    if (done % 100 === 0) console.log('PROGRESS', f, 'frames', ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
  console.log('RENDER_DONE', START, END, 'done=' + done, 'sec=' + ((Date.now() - t0) / 1000).toFixed(1), 'errors=' + errs.length);
  errs.slice(0, 5).forEach((e) => console.log(e));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

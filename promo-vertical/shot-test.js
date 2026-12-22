'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');

const EDGE = 'C://Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROOT = __dirname;
const OUT = path.join(ROOT, 'frames', 'test');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    executablePath: EDGE,
    headless: true,
    args: ['--disable-gpu', '--hide-scrollbars', '--force-color-profile=srgb', '--allow-file-access-from-files'],
  });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  page.on('requestfailed', (r) => errs.push('REQFAIL ' + r.url()));
  await page.goto('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'), { waitUntil: 'load' });
  await page.waitForFunction(
    () => document.fonts.status === 'loaded' && Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0) && (() => { const v = document.querySelector('#s2dvideo'); return !v || (v.readyState >= 2 && v.duration > 8.9); })(),
    null,
    { timeout: 20000 }
  );
  await page.waitForTimeout(300);
  const times = process.argv.slice(2).map(Number).filter((n) => !Number.isNaN(n));
  const defaults = [0.9, 2.0, 3.0, 4.2, 5.0, 5.9, 6.5, 7.2, 8.4, 9.5, 10.6, 11.8, 12.7, 13.4, 14.6, 16.0, 17.3, 17.9, 18.3, 19.2, 19.9, 20.6, 21.5, 22.8, 23.7, 24.3, 25.2, 26.1, 26.9, 27.5, 28.4, 29.1, 29.8, 30.6, 31.5, 32.8, 33.6, 34.3, 35.2, 36.2, 37.3, 38.3, 39.3, 40.5, 42.2, 42.7, 43.2, 44.3, 46.3, 47.2, 48.4, 49.9];
  const list = times.length ? times : defaults;
  for (const t of list) {
    await page.evaluate((tt) => window.__seek(tt), t);
    await page.screenshot({ path: path.join(OUT, 't' + t.toFixed(2) + '.jpg'), type: 'jpeg', quality: 92 });
  }
  console.log('SHOTS_DONE', list.length, 'errors=' + errs.length);
  errs.slice(0, 10).forEach((e) => console.log(e));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROOT = __dirname;
const OUT = path.join(ROOT, 'frames', 'test');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    executablePath: EDGE,
    headless: true,
    args: ['--disable-gpu', '--hide-scrollbars', '--force-color-profile=srgb', '--allow-file-access-from-files'],
  });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  page.on('requestfailed', (r) => errs.push('REQFAIL ' + r.url()));
  await page.goto('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'), { waitUntil: 'load' });
  await page.waitForFunction(
    () => document.fonts.status === 'loaded' && Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0),
    null,
    { timeout: 20000 }
  );
  await page.waitForTimeout(300);

  const times = process.argv.slice(2).map(Number).filter((n) => !Number.isNaN(n));
  const defaults = [0.9, 1.9, 2.7, 3.6, 4.6, 5.3, 5.6, 6.3, 7.4, 8.6, 9.7, 11.2, 12.5, 13.0, 14.2, 15.5, 16.8, 17.2, 18.0, 18.9, 19.6, 20.8, 22.2, 23.2, 23.9, 24.6, 25.3, 25.9, 26.3, 27.3, 28.0, 28.4, 29.0, 30.4, 31.5, 32.5, 33.4, 34.5, 35.5, 36.6, 38.0, 39.6, 41.2, 42.6, 43.6, 44.6, 45.8, 47.0, 47.5, 48.0, 49.6, 51.5, 52.9, 53.8, 54.4, 55.0, 56.4, 57.5, 58.4, 59.8, 61.0, 63.0];
  const list = times.length ? times : defaults;
  for (const t of list) {
    await page.evaluate((tt) => window.__seek(tt), t);
    const name = 't' + t.toFixed(2) + '.jpg';
    await page.screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: 92 });
  }
  console.log('SHOTS_DONE', list.length, 'errors=' + errs.length);
  errs.slice(0, 10).forEach((e) => console.log(e));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

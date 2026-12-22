'use strict';
const path = require('path');
const { chromium } = require('playwright-core');
const EDGE = 'C://Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = path.join(__dirname, '..', 'docs', 'promo', 'LabFloat-Promo-Vertical-poster.jpg');
(async () => {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--disable-gpu', '--hide-scrollbars', '--force-color-profile=srgb', '--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto('file:///' + path.join(__dirname, 'index.html').replace(/\\/g, '/'), { waitUntil: 'load' });
  await page.waitForFunction(() => document.fonts.status === 'loaded' && Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 20000 });
  await page.waitForTimeout(300);
  await page.evaluate(async () => { await window.__seek(57.0); const s = document.querySelector('#subsWrap'); if (s) s.style.visibility = 'hidden'; });
  await page.waitForTimeout(120);
  await page.screenshot({ path: OUT, type: 'jpeg', quality: 93 });
  console.log('POSTER_OK', OUT);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

'use strict';
// LabFloat vertical promo — REAL packed-app screen capture for the 8s live demo beat.
// Drives dist/win-unpacked/LabFloat.exe on an isolated copy of the real data dir, captures the
// actual app window frame-by-frame from the Electron main process (webContents.capturePage),
// performs real mouse/keyboard interactions, and records an action timeline for compositing.

const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { _electron: electron } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const EXE = path.join(ROOT, 'dist', 'win-unpacked', 'LabFloat.exe');
const RUN = path.join(__dirname, '.rec');
const DATA = path.join(RUN, 'data');
const FRAMES = path.join(RUN, 'frames');
const SHOTS = path.join(RUN, 'shots');
const DEMO_ID = 'b4d4b4e5-877e-4649-8c77-7a8bbcb1c97a';
const SIM_URL = 'https://phet.colorado.edu/sims/html/membrane-transport/latest/membrane-transport_zh_CN.html';
const CACHE_FILE = path.join(DATA, 'library', 'phet-membrane-transport', 'index.html');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function copyRealData() {
  const src = path.join(process.env.APPDATA, 'LabFloat');
  fs.mkdirSync(DATA, { recursive: true });
  (function cpDir(a, b) { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) { const p = path.join(a, e.name), q = path.join(b, e.name); if (e.isDirectory()) cpDir(p, q); else fs.copyFileSync(p, q); } })(path.join(src, 'library'), path.join(DATA, 'library'));
  const st = JSON.parse(fs.readFileSync(path.join(src, 'state.json'), 'utf8'));
  const state = Object.assign({}, st, {
    currentLabId: DEMO_ID,
    panelBounds: { x: 180, y: 110, width: 960, height: 640 },
    presetId: 'standard',
    iconPos: { x: 1800, y: 140 },
    topmost: true,
    autoStart: false,
    welcomePending: false,
    subject: 'biology',
    phetImportedSubjects: ['biology', 'physics'],
    favorites: [],
    autoHide: false,
    touchMode: false,
    lockPosition: false,
  });
  fs.writeFileSync(path.join(DATA, 'state.json'), JSON.stringify(state, null, 2), 'utf8');
}

(async () => {
  fs.rmSync(RUN, { recursive: true, force: true });
  fs.mkdirSync(FRAMES, { recursive: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  copyRealData();

  const app = await electron.launch({
    executablePath: EXE,
    args: [`--data-dir=${DATA}`, '--dev'],
    cwd: path.dirname(EXE),
  });
  const page = await app.firstWindow();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await sleep(1400);

  // Window geometry
  const geom = await app.evaluate((electron) => {
    const { BrowserWindow } = electron;
    const w = BrowserWindow.getAllWindows().find((x) => x.isVisible() && !x.webContents.getURL().includes('devtools'));
    const r = w.getBounds();
    const c = w.getContentBounds();
    return { bounds: r, content: c, title: w.getTitle(), url: w.webContents.getURL().slice(-40) };
  });
  console.log('GEOM', JSON.stringify(geom));

  // Expand to panel, ensure layout
  await page.evaluate(() => window.labfloat.expand && window.labfloat.expand());
  await sleep(700);
  const snap0 = await page.evaluate(() => window.labfloat.getSnapshot());
  console.log('MODE', JSON.stringify({ mode: snap0.mode, current: snap0.currentLabId, subject: snap0.subject, panel: snap0.panelBounds }));

  // --- Warm-up: make sure membrane-transport is cached offline (first run needs network) ---
  const needWarm = !fs.existsSync(CACHE_FILE) || fs.statSync(CACHE_FILE).size < 1000000;
  console.log('NEED_WARM', needWarm);
  if (needWarm) {
    if (!(await page.locator('#drawer.is-open').count())) {
      await page.click('#btnLibrary');
      await page.waitForSelector('#drawer.is-open', { timeout: 8000 });
    }
    await page.fill('#searchInput', '');
    await sleep(250);
    let booted = false;
    for (let attempt = 1; attempt <= 3 && !booted; attempt++) {
      if (!(await page.locator('#drawer.is-open').count())) {
        await page.click('#btnLibrary');
        await page.waitForSelector('#drawer.is-open', { timeout: 8000 });
        await sleep(300);
      }
      await page.click('#labList .lab-item[data-id="phet-membrane-transport"]');
      const deadline = Date.now() + 65000;
      while (Date.now() < deadline) {
        if (await page.locator('#errorState').isVisible().catch(() => false)) break;
        const f = page.frames().find((fr) => fr.url().startsWith(SIM_URL) || fr.url().startsWith('lab://phet-membrane-transport'));
        if (f) {
          const ok = await f.evaluate(() => Array.from(document.querySelectorAll('button')).some((b) => b.textContent.includes('协助扩散'))).catch(() => false);
          if (ok) { booted = true; break; }
        }
        await sleep(400);
      }
      if (!booted && (await page.locator('#errorState').isVisible().catch(() => false))) {
        await page.click('#errorRetry').catch(() => {});
        await sleep(900);
      }
      console.log('warm attempt', attempt, 'booted=', booted);
    }
    if (!booted) throw new Error('warm-up: PhET did not boot');
    // Wait for the app to write its offline copy (it saves shortly after load)
    const cdl = Date.now() + 18000;
    while (Date.now() < cdl && (!fs.existsSync(CACHE_FILE) || fs.statSync(CACHE_FILE).size < 1000000)) await sleep(300);
    console.log('CACHE', fs.existsSync(CACHE_FILE) ? fs.statSync(CACHE_FILE).size : 0);
    if (await page.locator('#drawer.is-open').count()) {
      await page.click('#btnDrawerClose').catch(() => {});
      await sleep(350);
    }
  }

  // Back to the local demo lab; make sure the panel (not the orb) is open for the live demo
  await page.evaluate(() => window.labfloat.expand());
  await sleep(450);
  await page.evaluate((id) => window.labfloat.openLab(id), DEMO_ID);
  await sleep(900);
  let winInfo = { w: 0, h: 0 };
  for (let k = 0; k < 4; k++) {
    await page.evaluate(() => window.labfloat.expand());
    await sleep(450);
    winInfo = await app.evaluate((electron) => {
      const w = electron.BrowserWindow.getAllWindows().find((x) => x.isVisible() && !x.webContents.getURL().includes('devtools'));
      const b = w.getContentBounds();
      return { w: b.width, h: b.height };
    });
    if (winInfo.w >= 900) break;
  }
  if (await page.locator('#drawer.is-open').count()) {
    await page.click('#btnDrawerClose').catch(() => {});
    await sleep(350);
  }
  const stNow = await page.evaluate(() => window.__labfloatState());
  console.log('READY_TO_RECORD', JSON.stringify({ current: stNow.currentLabId, win: winInfo }));
  if (winInfo.w < 900) throw new Error('panel not open: ' + JSON.stringify(winInfo));
  await page.screenshot({ path: path.join(SHOTS, 'start.png') });

  // --- Start main-process capture loop ---
  await app.evaluate(async (electron, opts) => {
    const { BrowserWindow } = electron;
    const fs = process.getBuiltinModule('fs');
    const path = process.getBuiltinModule('path');
    const win = BrowserWindow.getAllWindows().find((x) => x.isVisible() && !x.webContents.getURL().includes('devtools'));
    fs.mkdirSync(opts.dir, { recursive: true });
    const rec = { frames: [], t0: Date.now(), stop: false };
    globalThis.__rec = rec;
    let i = 0;
    (async function loop() {
      while (!rec.stop) {
        const ts = Date.now() - rec.t0;
        let img;
        try { img = await win.webContents.capturePage(); } catch (_) { break; }
        const buf = img.toPNG();
        const s = img.getSize();
        fs.writeFileSync(path.join(opts.dir, 'r_' + String(i).padStart(5, '0') + '.png'), buf);
        rec.frames.push({ i, t: ts, w: s.width, h: s.height, bytes: buf.length });
        i += 1;
        await new Promise((r) => setTimeout(r, 10));
      }
    })();
  }, { dir: FRAMES });
  await sleep(250);

  const recT = () => app.evaluate(() => Date.now() - globalThis.__rec.t0);
  const actions = [];
  async function log(action, pageX, pageY, extra) {
    const t = await recT();
    actions.push(Object.assign({ action, t, x: pageX === undefined ? null : Math.round(pageX), y: pageY === undefined ? null : Math.round(pageY) }, extra || {}));
  }
  async function realClick(pageX, pageY, hold) {
    await page.mouse.move(pageX, pageY, { steps: 6 });
    await sleep(90);
    await page.mouse.down();
    await sleep(hold || 80);
    await page.mouse.up();
  }

  // 1) Open library drawer
  await sleep(420);
  {
    const b = await page.locator('#btnLibrary').boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await log('clickLibrary', x, y);
    await realClick(x, y);
  }
  await sleep(720);

  // 2) Focus search & type the 9-char phrase char by char (real input events)
  {
    const b = await page.locator('#searchInput').boundingBox();
    const x = b.x + Math.min(b.width - 40, 150), y = b.y + b.height / 2;
    await log('clickSearch', x, y);
    await realClick(x, y);
    await sleep(260);
    const text = '物质的跨膜运输方式';
    await log('typeStart', null, null, { text: '物质的跨膜运输方式' });
    for (const ch of text) {
      await page.keyboard.insertText(ch);
      await sleep(128);
    }
    await log('typeEnd', null, null);
  }
  await sleep(560);

  // 3) Click the result row
  {
    const row = page.locator('#labList .lab-item[data-id="phet-membrane-transport"]');
    const b = await row.boundingBox();
    const x = b.x + b.width * 0.42, y = b.y + Math.min(b.height / 2, 70);
    await log('clickResult', x, y);
    await realClick(x, y);
  }
  const tPick = await recT();
  await sleep(520);
  // wait for sim frame to boot (offline copy => fast)
  let simFrame = null;
  const tBoot0 = Date.now();
  while (Date.now() - tBoot0 < 65000) {
    if (await page.locator('#errorState').isVisible().catch(() => false)) break;
    const f = page.frames().find((fr) => fr.url().startsWith(SIM_URL) || fr.url().startsWith('lab://phet-membrane-transport'));
    if (f) {
      const ok = await f.evaluate(() => Array.from(document.querySelectorAll('button')).some((b) => b.textContent.includes('协助扩散'))).catch(() => false);
      if (ok) { simFrame = f; break; }
    }
    await sleep(150);
  }
  if (!simFrame) throw new Error('PhET frame did not boot during recording');
  await log('simReady', null, null, { bootMs: Date.now() - tBoot0, pickT: tPick });
  console.log('SIM_BOOT_MS', Date.now() - tBoot0);
  await sleep(800);

  // 4) Enter 协助扩散 (two clicks on the tile) — leap motion style, slow enough to read
  {
    const fb = await page.locator('#labFrame').boundingBox();
    const x = fb.x + fb.width * 0.495;
    const y = fb.y + fb.height * 0.44;
    await log('clickAssist1', x, y, { frame: fb });
    await realClick(x, y, 75);
    await sleep(820);
    await log('clickAssist2', x, y, { frame: fb });
    await realClick(x, y, 75);
  }
  await sleep(1500);

  // 5) Switch to 慢速 radio
  {
    const fb = await page.locator('#labFrame').boundingBox();
    const x = fb.x + fb.width * 0.5158;
    const y = fb.y + fb.height * 0.666;
    await log('clickSlow', x, y, { frame: fb });
    await realClick(x, y, 75);
  }
  await sleep(1500);

  // Stop capture
  const frames = await app.evaluate(() => { globalThis.__rec.stop = true; return globalThis.__rec.frames; });
  await sleep(160);
  await page.screenshot({ path: path.join(SHOTS, 'end.png') });
  const lastT = frames.length ? frames[frames.length - 1].t : 0;
  console.log('CAPTURE', JSON.stringify({ frames: frames.length, durationMs: lastT, fps: +(frames.length / (lastT / 1000)).toFixed(1), size: frames[0] ? [frames[0].w, frames[0].h] : null, errors: errs.length }));
  console.log('ACTIONS', JSON.stringify(actions));
  fs.writeFileSync(path.join(RUN, 'actions.json'), JSON.stringify({ frames, actions, geom, lastT, durationMs: lastT }, null, 1), 'utf8');
  await app.close();
})().catch((e) => { console.error('REC_FAIL', e.stack || e); process.exit(1); });

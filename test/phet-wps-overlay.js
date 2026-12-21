'use strict';

// Real WPS Presentation + real PhET: WPS must already be in slideshow mode with the template copy.
// Fresh packaged LabFloat asks for the subject first (生物) → imports 8 PhET built-ins → opens 膜转运
// above the ongoing slideshow; the sim is interactable and WPS still advances underneath.

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const sharp = require('sharp');
const { _electron: electron } = require('playwright-core');
const gui = require('./gui-helpers');

const ROOT = path.resolve(__dirname, '..');
const EXE = path.join(ROOT, 'dist', 'win-unpacked', 'LabFloat.exe');
const RUN = path.join(ROOT, 'test', '.tmp', 'phet-wps');
const DATA = path.join(RUN, 'data');
const SHOTS = path.join(RUN, 'shots');
const SIM_URL = 'https://phet.colorado.edu/sims/html/membrane-transport/latest/membrane-transport_zh_CN.html';
const sleep = gui.sleep;

let app = null;
let page = null;
let keepAwake = null;
const results = [];
let frame = null;
let slideHash = '';

function log(m) { process.stdout.write(`${m}\n`); }
function check(cond, msg) { if (!cond) throw new Error(msg); }
function eq(a, b, msg) { if (a !== b) throw new Error(`${msg} (expected ${JSON.stringify(b)}, got ${JSON.stringify(a)})`); }
async function waitFor(fn, timeout, label) {
  const start = Date.now();
  while (Date.now() - start < (timeout || 6000)) {
    try { if (await fn()) return true; } catch (_) { /* retry */ }
    await sleep(160);
  }
  throw new Error(`waitFor timeout: ${label}`);
}
async function test(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, ok: true });
    log(`PASS  ${name}  (${Date.now() - started}ms)`);
  } catch (err) {
    results.push({ name, ok: false, error: err.message });
    log(`FAIL  ${name}: ${err.message}`);
    try { gui.capture(path.join(SHOTS, `FAIL-${results.length}.png`)); } catch (_) { /* ignore */ }
  }
}
async function regionHash(pngPath) {
  const buf = await sharp(pngPath).extract({ left: 0, top: 0, width: 700, height: 1080 }).removeAlpha().raw().toBuffer();
  return crypto.createHash('sha1').update(buf).digest('hex');
}
async function snap() { return page.evaluate(() => window.labfloat.getSnapshot()); }
async function winState() {
  return app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    return { top: w.isAlwaysOnTop(), visible: w.isVisible(), bounds: w.getBounds() };
  });
}

(async () => {
  fs.rmSync(RUN, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  keepAwake = gui.startKeepAwake(900);
  const where = gui.osWhere();
  if (!where.includes('WPS Presentation Slide Show')) throw new Error(`WPS slideshow is not foreground: ${where}`);
  const baseline = path.join(SHOTS, '00-wps-baseline.png');
  gui.capture(baseline);
  slideHash = await regionHash(baseline);
  log('WPS slideshow baseline captured');

  app = await electron.launch({ executablePath: EXE, args: [`--data-dir=${DATA}`, '--dev'], cwd: path.dirname(EXE) });
  page = await app.firstWindow();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.waitForSelector('.modal.subject-modal', { timeout: 20000 });

  await test('WPS 放映上层：首次使用先选学科「生物」，导入 8 个内置 PhET 链接', async () => {
    await sleep(400);
    await page.screenshot({ path: path.join(SHOTS, 'phet-wps-onboarding.png') });
    await page.click('.subject-option[data-subject="biology"]');
    await sleep(180);
    await page.click('.subject-modal .modal-actions .btn.primary');
    await waitFor(async () => {
      const s = await snap();
      return s.subject === 'biology' && s.needsSubject === false && s.labs.some((l) => l.id === 'phet-membrane-transport');
    }, 6000, 'subject selected and biology built-ins imported');
    await sleep(350);
    const s = await snap();
    eq(s.labs.filter((l) => l.builtin === 'phet').length, 8, '8 biology PhET built-ins');
    eq(s.needsSubject, false, 'subject chosen');
    check((await winState()).top, 'panel topmost over slideshow during onboarding');
  });

  await test('WPS 放映上层：打开「膜转运」，真实 PhET 模拟加载并可交互', async () => {
    await waitFor(async () => (await page.evaluate(() => window.__labfloatState())).drawerOpen, 4000, 'drawer opened');
    await page.waitForTimeout(400);
    await page.click('#labList .lab-item[data-id="phet-membrane-transport"]');
    let booted = false;
    for (let attempt = 1; attempt <= 3 && !booted; attempt += 1) {
      if (attempt > 1) {
        if (await page.locator('#errorState').isVisible().catch(() => false)) await page.click('#errorRetry');
        else await page.evaluate(() => window.labfloat.reloadLab());
        await sleep(900);
      }
      const deadline = Date.now() + 65000;
      while (Date.now() < deadline) {
        if (await page.locator('#errorState').isVisible().catch(() => false)) break;
        const f = page.frames().find((fr) => fr.url().startsWith(SIM_URL));
        if (f) {
          const ok = await f.evaluate(() => Array.from(document.querySelectorAll('button')).some((b) => b.textContent.includes('协助扩散 Screen'))).catch(() => false);
          if (ok) { frame = f; booted = true; break; }
        }
        await sleep(450);
      }
    }
    check(booted, 'PhET membrane transport booted (after retries if needed)');
    await sleep(1700);
    const w = await winState();
    check(w.top && w.visible, 'LabFloat panel stays topmost & visible above WPS');
    const info = await page.evaluate(() => ({
      title: document.querySelector('#labTitle').textContent,
      notice: document.querySelector('#noticeBar').textContent,
      src: document.getElementById('labFrame').src,
    }));
    eq(info.title, '膜转运', 'panel shows 膜转运');
    check(info.src.startsWith(SIM_URL), 'iframe loads direct PhET URL');
    check(info.notice.includes('PhET 在线实验') || info.notice.includes('离线副本'), `PhET/offline notice shown: ${info.notice}`);
    // real mouse inside the sim: enter the 协助扩散 screen
    const fb = await page.locator('#labFrame').boundingBox();
    const click = async (fx, fy) => {
      await page.mouse.move(fb.x + fb.width * fx, fb.y + fb.height * fy);
      await sleep(220);
      await page.mouse.down();
      await sleep(85);
      await page.mouse.up();
    };
    await click(0.495, 0.44);
    await sleep(900);
    await click(0.495, 0.44);
    await sleep(2300);
    const shot = path.join(SHOTS, 'phet-wps-01-over-slideshow.png');
    gui.capture(shot);
    check(fs.statSync(shot).size > 30000, 'desktop screenshot captured');
    // WPS slide area on the left remains visible above/behind the floating panel
    const h = await regionHash(shot);
    eq(h, slideHash, 'WPS slide area unchanged while PhET panel floats on the right');
    eq(await page.evaluate(() => window.__labfloatState().frameReady), true, 'sim ready after clicking 协助扩散');
  });

  await test('切换回 WPS 翻页：放映继续前进，PhET 面板保持置顶与运行', async () => {
    gui.osClick(260, 820);
    await sleep(500);
    let changed = false;
    for (let i = 0; i < 4; i += 1) {
      gui.osMouse('key', 39, 0); // VK_RIGHT
      await sleep(950);
      const probe = path.join(SHOTS, '.probe-wps.png');
      gui.capture(probe);
      const h = await regionHash(probe);
      if (h !== slideHash) { slideHash = h; changed = true; break; }
    }
    if (!changed) throw new Error('WPS slideshow did not advance while PhET floats above it');
    check(gui.osWhere().includes('WPS Presentation Slide Show'), 'WPS slideshow is foreground after advancing');
    const w = await winState();
    check(w.top && w.visible, 'PhET panel still topmost after WPS took focus');
    const alive = await frame.evaluate(() => Array.from(document.querySelectorAll('button')).some((b) => b.textContent.includes('协助扩散 Screen')));
    eq(alive, true, 'PhET sim still running after focusing WPS');
    gui.capture(path.join(SHOTS, 'phet-wps-02-after-wps-advance.png'));
    await sleep(300);
  });

  await test('无渲染层未捕获错误', async () => {
    eq(pageErrors.length, 0, `page errors: ${pageErrors.join(' ; ')}`);
  });

  await app.close();
  fs.writeFileSync(path.join(RUN, 'results.json'), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.ok);
  log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    log('FAILED: ' + failed.map((f) => `${f.name} -> ${f.error}`).join('\n        '));
    process.exit(1);
  }
})().catch((err) => {
  console.error('FATAL', err);
  if (app) { try { app.close(); } catch (_) { /* ignore */ } }
  process.exit(1);
});

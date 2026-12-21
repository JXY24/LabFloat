'use strict';

// PhET online verification: real packaged app, real network.
// 1) first-run subject selection (生物) imports 8 biology-tagged PhET built-ins;
// 2) selecting 膜转运 loads the real PhET HTML5 simulation inside the sandboxed iframe;
// 3) real mouse interaction: enter the 协助扩散 screen, switch playback to 慢速 (visual diff proven);
// 4) pasting the PhET page URL rewrites to the direct embeddable URL and reuses the classified built-in.

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const sharp = require('sharp');
const { _electron: electron } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const { version } = require(path.join(ROOT, 'package.json'));
const EXE = path.join(ROOT, 'dist', 'win-unpacked', 'LabFloat.exe');
const RUN = path.join(ROOT, 'test', '.tmp', 'phet-e2e');
const DATA = path.join(RUN, 'data');
const SHOTS = path.join(RUN, 'shots');
const SIM_URL = 'https://phet.colorado.edu/sims/html/membrane-transport/latest/membrane-transport_zh_CN.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
function log(m) { process.stdout.write(`${m}\n`); }
function check(cond, msg) { if (!cond) throw new Error(msg); }
function eq(a, b, msg) { if (a !== b) throw new Error(`${msg} (expected ${JSON.stringify(b)}, got ${JSON.stringify(a)})`); }
async function waitFor(fn, timeout, label) {
  const start = Date.now();
  while (Date.now() - start < (timeout || 6000)) {
    try { if (await fn()) return true; } catch (_) { /* retry */ }
    await sleep(150);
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
    try { await page.screenshot({ path: path.join(SHOTS, `FAIL-${results.length}.png`) }); } catch (_) { /* ignore */ }
  }
}
async function st() { return page.evaluate(() => window.__labfloatState()); }
async function snap() { return page.evaluate(() => window.labfloat.getSnapshot()); }

async function imageInfo(file) {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}
async function diffRatio(fileA, fileB) {
  const a = await imageInfo(fileA);
  const b = await imageInfo(fileB);
  if (a.width !== b.width || a.height !== b.height) return 1;
  let changed = 0;
  const total = a.width * a.height;
  for (let i = 0; i < total; i += 1) {
    const ia = i * a.channels;
    const ib = i * b.channels;
    if (Math.abs(a.data[ia] - b.data[ib]) + Math.abs(a.data[ia + 1] - b.data[ib + 1]) + Math.abs(a.data[ia + 2] - b.data[ib + 2]) > 36) changed += 1;
  }
  return changed / total;
}
function fileHash(file) { return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex'); }
async function mouseClick(x, y) {
  await page.mouse.move(x, y);
  await sleep(220);
  await page.mouse.down();
  await sleep(85);
  await page.mouse.up();
}

let app = null;
let page = null;

(async () => {
  fs.rmSync(RUN, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  check(fs.existsSync(EXE), 'packaged build exists');

  app = await electron.launch({
    executablePath: EXE,
    args: [`--data-dir=${DATA}`, '--dev'],
    cwd: path.dirname(EXE),
  });
  page = await app.firstWindow();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.waitForSelector('.modal.subject-modal', { timeout: 20000 });

  let simFrame = null;
  const homeShot = path.join(SHOTS, 'phet-03-sim-home.png');
  const assistShot = path.join(SHOTS, 'phet-04-assist-screen.png');
  const slowShot = path.join(SHOTS, 'phet-05-slow-mode.png');

  await test('打包版首次启动：先选学科「生物」，按学科导入 8 个 PhET 内置在线实验', async () => {
    eq(await page.locator('.subject-modal h3').textContent(), '先选择你的任教学科', 'onboarding title');
    await sleep(320);
    await page.screenshot({ path: path.join(SHOTS, 'phet-01-onboarding.png') });
    await page.click('.subject-option[data-subject="biology"]');
    await sleep(180);
    await page.screenshot({ path: path.join(SHOTS, 'phet-02-subject-selected.png') });
    await page.click('.subject-modal .modal-actions .btn.primary');
    await waitFor(async () => {
      const s = await snap();
      return s.subject === 'biology' && s.needsSubject === false;
    }, 6000, 'subject saved');
    await waitFor(async () => (await st()).drawerOpen, 4000, 'drawer auto-opened');
    await sleep(500);
    await page.screenshot({ path: path.join(SHOTS, 'phet-02-biology-drawer.png') });
    const s = await snap();
    const phet = s.labs.filter((l) => l.builtin === 'phet');
    eq(phet.length, 8, '8 biology-tagged built-in PhET labs');
    check(phet.every((l) => l.sourceType === 'url' && l.subjects.includes('biology')), 'built-ins classified by biology tag');
    check(phet.some((l) => l.id === 'phet-membrane-transport' && l.name === '膜转运' && l.subject === 'biology' && l.url === SIM_URL), '膜转运 present and classified as biology');
    eq(await page.locator('#subjectBar .subject-chip[data-subject="biology"]').getAttribute('aria-pressed'), 'true', 'biology filter active');
    eq(await page.locator('#labList .lab-item[data-id="phet-membrane-transport"]').count(), 1, 'membrane transport row in drawer');
  });

  await test('加载在线实验「膜转运」：真实 PhET 页面在沙箱 iframe 内就绪', async () => {
    const t0 = Date.now();
    await page.click('#labList .lab-item[data-id="phet-membrane-transport"]');
    await waitFor(async () => !(await st()).drawerOpen, 3000, 'drawer closed after selecting');
    // The network can be flaky; retry through the real error card / reload when a load fails.
    let booted = false;
    let attempts = 0;
    for (let attempt = 1; attempt <= 3 && !booted; attempt += 1) {
      attempts = attempt;
      if (attempt > 1) {
        if (await page.locator('#errorState').isVisible().catch(() => false)) {
          await page.click('#errorRetry');
        } else {
          await page.evaluate(() => window.labfloat.reloadLab());
        }
        await sleep(900);
      }
      const deadline = Date.now() + 65000;
      while (Date.now() < deadline) {
        if (await page.locator('#errorState').isVisible().catch(() => false)) break;
        const f = page.frames().find((fr) => fr.url().startsWith(SIM_URL));
        if (f) {
          const ok = await f.evaluate(() => Array.from(document.querySelectorAll('button')).some((b) => b.textContent.includes('协助扩散 Screen'))).catch(() => false);
          if (ok) { simFrame = f; booted = true; break; }
        }
        await sleep(450);
      }
      if (!booted) log(`PhET load attempt ${attempt} did not finish; retrying via app reload…`);
    }
    check(booted, 'PhET sim booted and interactive after retries');
    log(`PhET sim booted in ${Date.now() - t0}ms (attempt ${attempts})`);
    await sleep(1500);
    const s = await st();
    eq(await page.locator('#labTitle').textContent(), '膜转运', 'panel title is 膜转运');
    eq(s.currentLabId, 'phet-membrane-transport', 'current lab is built-in membrane transport');
    eq(s.frameReady, true, 'frame ready');
    check(s.frameSrc.startsWith(SIM_URL) || s.frameSrc.startsWith('lab://phet-membrane-transport/'), `frame src is PhET direct URL or cached copy: ${s.frameSrc}`);
    const firstNotice = await page.locator('#noticeBar').textContent();
    check(firstNotice.includes('PhET 在线实验') || firstNotice.includes('离线副本'), `PhET-specific notice visible: ${firstNotice}`);
    const sec = await simFrame.evaluate(() => {
      let parentBlocked = false;
      try { void window.parent.document; } catch (e) { parentBlocked = true; }
      return { requireType: typeof window.require, parentBlocked, title: document.title, screens: Array.from(document.querySelectorAll('button')).filter((b) => b.textContent.includes('Screen')).length };
    });
    eq(sec.requireType, 'undefined', 'no Node in PhET iframe');
    eq(sec.parentBlocked, true, 'PhET iframe cannot read LabFloat DOM');
    check(sec.title.includes('膜转运'), `PhET document title: ${sec.title}`);
    eq(sec.screens >= 4, true, 'four PhET screen buttons found in a11y DOM');
    await page.screenshot({ path: homeShot });
    check(fs.statSync(homeShot).size > 30000, 'home screenshot captured');
  });

  await test('模拟交互：真实鼠标进入「协助扩散」屏幕，画面明显切换', async () => {
    check(!!simFrame, 'sim frame available');
    const fb = await page.locator('#labFrame').boundingBox();
    check(!!fb && fb.width > 800, 'iframe box available');
    const x = fb.x + fb.width * 0.495;
    const y = fb.y + fb.height * 0.44;
    // PhET home screen: first click enlarges/highlights the chosen screen tile, second click enters it.
    await mouseClick(x, y);
    await sleep(900);
    await mouseClick(x, y);
    await sleep(2400);
    await page.screenshot({ path: assistShot });
    const ratio = await diffRatio(homeShot, assistShot);
    log(`home → 协助扩散 screen changed pixel ratio=${ratio.toFixed(4)}`);
    check(ratio > 0.05, `screen visually changed after entering 协助扩散 (changed=${ratio.toFixed(3)})`);
    eq(fileHash(homeShot) !== fileHash(assistShot), true, 'screen hashes differ');
    eq((await st()).frameReady, true, 'sim still ready after interaction');
    check((await page.locator('#labTitle').textContent()) === '膜转运', 'title unchanged');
  });

  await test('模拟交互：点击「慢速」单选，模拟控件状态变化（画面二次变化）', async () => {
    const fb = await page.locator('#labFrame').boundingBox();
    // Calibrated against the 980×660 default panel: slow radio sits at 51.6% width / 66.6% height of the iframe.
    await mouseClick(fb.x + fb.width * 0.5158, fb.y + fb.height * 0.666);
    await sleep(900);
    await page.screenshot({ path: slowShot });
    const ratio = await diffRatio(assistShot, slowShot);
    log(`协助扩散 → 慢速 selected changed pixel ratio=${ratio.toFixed(5)}`);
    check(ratio > 0.0002, `sim control click visibly changed the screen (changed=${ratio.toFixed(5)})`);
    eq(fileHash(assistShot) !== fileHash(slowShot), true, 'control click screenshot differs');
    eq(await simFrame.evaluate(() => typeof window.require), 'undefined', 'still sandboxed after clicks');
  });

  await test('粘贴 PhET 模拟页链接：自动转换为直链并复用已归类的内置实验', async () => {
    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    await page.click('#btnAddUrl');
    await page.waitForSelector('.modal-layer');
    await page.fill('.modal input[type="text"]', 'https://phet.colorado.edu/zh_CN/simulations/membrane-transport');
    await page.screenshot({ path: path.join(SHOTS, 'phet-06-add-page-url.png') });
    await page.click('.modal .btn.primary');
    await waitFor(async () => (await page.locator('.modal-layer').count()) === 0, 4000, 'add url modal closed');
    await waitFor(async () => {
      const t = page.locator('.toast.is-visible');
      return (await t.count()) > 0 && (await t.textContent()).includes('已在实验库中');
    }, 4000, 'existing built-in reuse toast');
    const s = await snap();
    eq(s.labs.filter((l) => l.id === 'phet-membrane-transport').length, 1, 'no duplicate built-in created');
    eq(s.labs.filter((l) => l.builtin === 'phet').length, 8, 'built-in count unchanged');
    eq(s.currentLabId, 'phet-membrane-transport', 'still on membrane transport');
    eq(await page.locator('#labTitle').textContent(), '膜转运', 'title kept after page-url reuse');
    // The normalized direct URL stays stored as-is (no duplicate page URL entry created).
    check(!s.labs.some((l) => l.url.includes('/zh_CN/simulations/')), 'page URL was rewritten before matching');
  });

  await test('离线缓存：PhET 自动保存单文件离线副本，断网后可本地加载并交互', async () => {
    await waitFor(async () => {
      const l = (await snap()).labs.find((x) => x.id === 'phet-membrane-transport');
      return !!(l && l.cached);
    }, 40000, 'PhET offline copy saved');
    const cacheFile = path.join(DATA, 'library', 'phet-membrane-transport', 'index.html');
    check(fs.existsSync(cacheFile), 'cached index.html exists in library');
    const cacheSize = fs.statSync(cacheFile).size;
    check(cacheSize > 500 * 1024, `cached copy looks complete (${cacheSize} bytes)`);
    log(`PhET offline cache saved: ${cacheSize} bytes`);
    // Drawer shows the offline-ready badge.
    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    const metaText = await page.locator('#labList .lab-item[data-id="phet-membrane-transport"] .lab-meta').textContent();
    check(metaText.includes('离线可用'), `drawer marks cached lab offline-ready: ${metaText}`);
    await page.keyboard.press('Escape');
    await waitFor(async () => !(await st()).drawerOpen, 2000, 'drawer closed');
    // Cut the network completely and reload: the lab must load from the lab:// cache and still work.
    await app.evaluate(({ session }) => session.defaultSession.enableNetworkEmulation({ offline: true }));
    await page.evaluate(() => window.labfloat.reloadLab());
    await waitFor(async () => {
      const s = await st();
      return s.frameReady === true && !!s.frameSrc && s.frameSrc.startsWith('lab://phet-membrane-transport/');
    }, 20000, 'cached PhET loads offline from lab://');
    const cachedFrame = page.frames().find((f) => f.url().startsWith('lab://phet-membrane-transport/'));
    check(!!cachedFrame, 'cached lab:// frame exists');
    await waitFor(async () => cachedFrame.evaluate(() => Array.from(document.querySelectorAll('button')).some((b) => b.textContent.includes('协助扩散 Screen'))), 15000, 'cached sim interactive offline');
    check((await page.locator('#noticeText').textContent()).includes('离线副本'), 'offline notice shown for cached copy');
    await page.screenshot({ path: path.join(SHOTS, 'phet-07-offline-cached.png') });
    await app.evaluate(({ session }) => session.defaultSession.enableNetworkEmulation({ offline: false }));
  });

  await test('全程无渲染层未捕获错误', async () => {
    eq(pageErrors.length, 0, `page errors: ${pageErrors.join(' ; ')}`);
  });

  await app.close();
  fs.writeFileSync(path.join(RUN, 'results.json'), JSON.stringify({ version, results, simUrl: SIM_URL }, null, 2));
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

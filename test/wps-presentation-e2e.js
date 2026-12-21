'use strict';

// Real WPS Presentation acceptance: WPS is already in slideshow mode with the template copy.
// The packaged LabFloat build is launched on top and driven with real OS mouse input while
// WPS advances slides underneath.

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const sharp = require('sharp');
const { _electron: electron } = require('playwright-core');
const gui = require('./gui-helpers');

const ROOT = path.resolve(__dirname, '..');
const EXE = path.join(ROOT, 'dist', 'win-unpacked', 'LabFloat.exe');
const RUN = path.join(ROOT, 'test', '.tmp', 'wps-run');
const DATA = path.join(RUN, 'data');
const SHOTS = path.join(RUN, 'shots');

const results = [];
const events = [];
const errors = [];
const sleep = gui.sleep;
let app = null;
let page = null;
let keepAwake = null;
let wpsHash = null;

function log(m) { process.stdout.write(`${m}\n`); }
function check(cond, msg) { if (!cond) throw new Error(msg); }
function eq(a, b, msg) { if (a !== b) throw new Error(`${msg} (expected ${JSON.stringify(b)}, got ${JSON.stringify(a)})`); }
function near(a, b, tol, msg) { if (Math.abs(a - b) > tol) throw new Error(`${msg} (expected ${b}±${tol}, got ${a})`); }

async function test(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, ok: true });
    log(`PASS  ${name}  (${Date.now() - started}ms)`);
  } catch (err) {
    results.push({ name, ok: false, error: err.message });
    log(`FAIL  ${name}: ${err.message}`);
    try { await shot(`FAIL-${results.length}.png`); } catch (_) { /* ignore */ }
  }
}

async function waitFor(fn, timeout, label) {
  const start = Date.now();
  while (Date.now() - start < (timeout || 6000)) {
    try { const v = await fn(); if (v) return v; } catch (_) { /* retry */ }
    await sleep(80);
  }
  throw new Error(`waitFor timeout: ${label || 'condition'}`);
}

async function st() { return page.evaluate(() => window.__labfloatState()); }
async function wb() { return app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds()); }
async function winInfo() { return app.evaluate(({ BrowserWindow, globalShortcut }) => { const w = BrowserWindow.getAllWindows()[0]; return { top: w.isAlwaysOnTop(), visible: w.isVisible(), bounds: w.getBounds() }; }); }
async function shot(name) {
  await sleep(380);
  const p = path.join(SHOTS, name);
  await gui.capture(p);
  events.push({ shot: name, state: await st(), where: gui.osWhere() });
}

// Hash the left 700px strip, which is always pure WPS slide content (never covered by LabFloat).
async function wpsRegionHash(pngPath) {
  const buf = await sharp(pngPath).extract({ left: 0, top: 0, width: 700, height: 1080 }).removeAlpha().raw().toBuffer();
  return crypto.createHash('sha1').update(buf).digest('hex');
}

async function advanceWps() {
  // First click activates WPS if LabFloat had focus; Right-arrow then advances an animation build or slide.
  gui.osClick(260, 820);
  await sleep(450);
  let changed = false;
  for (let i = 0; i < 4; i += 1) {
    gui.osMouse('key', 39, 0); // VK_RIGHT
    await sleep(950);
    const probe = path.join(SHOTS, '.probe-wps.png');
    gui.capture(probe);
    const h = await wpsRegionHash(probe);
    if (h !== wpsHash) { wpsHash = h; changed = true; break; }
  }
  if (!changed) throw new Error('WPS slideshow did not visibly advance after click + arrow keys');
  const where = gui.osWhere();
  check(where.includes('WPS Presentation Slide Show'), `WPS slideshow is foreground after advancing: ${where}`);
}
async function labFrame() {
  await waitFor(() => !!page.frames().find((f) => f.url().startsWith('lab://')), 8000, 'lab frame');
  return page.frames().find((f) => f.url().startsWith('lab://'));
}
async function screenCenter(locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('locator has no bounding box');
  const w = await wb();
  return { x: Math.round(w.x + box.x + box.width / 2), y: Math.round(w.y + box.y + box.height / 2), box };
}
async function osClickLocator(locator) {
  const c = await screenCenter(locator);
  gui.osClick(c.x, c.y);
  await sleep(180);
}
async function osClickId(id) { await osClickLocator(page.locator(`#${id}`)); }
async function waitMode(mode) { await waitFor(async () => (await st()).mode === mode, 4000, `mode ${mode}`); }
async function choosePreset(preset) {
  await osClickId('btnSize');
  await waitFor(() => page.locator('#popSize').isVisible(), 2000, 'size popover visible');
  await osClickLocator(page.locator(`#sizeList [data-preset="${preset}"]`));
  await sleep(420);
}

(async () => {
  fs.rmSync(RUN, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  // Skip first-run subject onboarding for the overlay regression (subject pre-chosen => starts as icon).
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(path.join(DATA, 'state.json'), JSON.stringify({ subject: 'biology', phetImportedSubjects: ['biology'] }), 'utf8');
  keepAwake = gui.startKeepAwake(900);
  check(fs.existsSync(EXE), 'packaged LabFloat.exe exists');

  // Ensure WPS slideshow is foreground and our OS input is working.
  let where = gui.osWhere();
  log(where.split('\n').join(' | '));
  if (!where.includes('WPS Presentation Slide Show')) {
    throw new Error(`WPS slideshow is not foreground before launch: ${where}`);
  }
  gui.capture(path.join(SHOTS, '01-wps-slide1-baseline.png'));
  wpsHash = await wpsRegionHash(path.join(SHOTS, '01-wps-slide1-baseline.png'));

  app = await electron.launch({ executablePath: EXE, args: [`--data-dir=${DATA}`, '--dev'], cwd: path.dirname(EXE) });
  page = await app.firstWindow();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.waitForFunction(() => typeof window.__labfloatState === 'function' && window.__labfloatState().mode === 'icon', null, { timeout: 20000 });
  await waitFor(async () => (await winInfo()).visible, 8000, 'LabFloat visible');
  await sleep(900);
  let demo = null;

  await test('WPS 放映第 1 页：悬浮球置顶出现且不抢焦点', async () => {
    const info = await winInfo();
    eq(info.top, true, 'always-on-top');
    eq(info.bounds.width, 76, 'icon outer width');
    const w = gui.osWhere();
    check(w.includes('WPS Presentation Slide Show'), `WPS show still foreground right after launch: ${w}`);
    await shot('02-icon-over-wps-slide1.png');
  });

  await test('真实 OS 点击悬浮球：面板在 WPS 放映上层展开并锚定', async () => {
    const b = await wb();
    gui.osClick(b.x + 38, b.y + 38);
    await waitMode('panel');
    await sleep(500);
    const s = await st();
    eq(s.panelBounds.width, 960, 'panel width');
    eq(s.panelBounds.height, 640, 'panel height');
    eq(s.panelBounds.x, 936, 'panel anchored x');
    eq(s.panelBounds.y, 330, 'panel anchored y');
    await waitFor(async () => (await st()).frameReady === true, 15000, 'demo lab loads after expand');
    demo = await labFrame();
    await demo.waitForFunction(() => window.__demoState && window.__demoState.mode === 'aerobic', null, { timeout: 8000 });
    await shot('03-panel-over-wps-slide1.png');
    const w = gui.osWhere();
    check(w.includes('LabFloat') || w.includes('实验浮窗'), `LabFloat is foreground after clicking its panel: ${w}`);
  });

  await test('面板覆盖 WPS 时：真实 OS 点击实验页切换为无氧呼吸', async () => {
    const tab = demo.locator('.segmented button[data-mode="anaerobic"]');
    const before = await demo.evaluate(() => window.__demoState);
    await osClickLocator(tab);
    await waitFor(async () => (await demo.evaluate(() => window.__demoState.mode)) === 'anaerobic', 3000, 'anaerobic selected by OS click');
    const after = await demo.evaluate(() => window.__demoState);
    check(after.rate < before.rate, 'anaerobic rate lower');
    const product = await demo.locator('#productVal').textContent();
    check(product.includes('酒精'), 'anaerobic product text updated');
    await shot('04-anaerobic-over-wps-slide1.png');
  });

  await test('WPS 上层打开尺寸弹层并切换小窗（OS 点击）', async () => {
    await osClickId('btnSize');
    await waitFor(() => page.locator('#popSize').isVisible(), 2000, 'size popover');
    await shot('05-size-popover-over-wps.png');
    await osClickLocator(page.locator('#sizeList [data-preset="compact"]'));
    await sleep(450);
    const s = await st();
    eq(s.presetId, 'compact', 'preset compact');
    eq(s.panelBounds.width, 720, 'compact width');
    eq(s.panelBounds.height, 480, 'compact height');
    await shot('06-compact-over-wps-slide1.png');
  });

  await test('收起为图标后操作 WPS 翻页（OS 点击激活 + 方向键）：放映内容前进且图标仍置顶', async () => {
    await osClickId('btnCollapse');
    await waitMode('icon');
    await sleep(300);
    const s = await st();
    eq(s.iconPos.x, 936 + 720 - 56, 'icon x at panel right - 56');
    eq(s.iconPos.y, 330, 'icon y at panel top');
    await shot('07-icon-over-wps-after-collapse.png');
    await advanceWps();
    eq((await st()).mode, 'icon', 'still icon after WPS input');
    await shot('08-icon-over-wps-slide-advanced.png');
  });

  await test('WPS 前进后再次 OS 点击图标展开：面板仍锚定图标并保持小窗', async () => {
    const b = await wb();
    gui.osClick(b.x + 38, b.y + 38);
    await waitMode('panel');
    await sleep(450);
    const s = await st();
    eq(s.panelBounds.width, 720, 'remembered compact width');
    eq(s.panelBounds.height, 480, 'remembered compact height');
    eq(s.panelBounds.x, 936, 'anchored x on reopen');
    eq(s.panelBounds.y, 330, 'anchored y on reopen');
    await shot('09-panel-over-wps-slide-advanced.png');
  });

  await test('WPS 上层恢复标准尺寸、OS 拖动面板与右下角缩放', async () => {
    await choosePreset('standard');
    let s = await st();
    eq(s.panelBounds.width, 960, 'standard width restored');
    eq(s.panelBounds.height, 640, 'standard height restored');
    // Drag header blank area left -170 / down +50 (stays clear of taskbar and right edge)
    const b0 = await wb();
    const start = { x: s.panelBounds.x + 450, y: s.panelBounds.y + 22 };
    gui.osMouse('drag', start.x, start.y, start.x - 170, start.y + 50, ['-Steps', '18', '-StepDelayMs', '24']);
    await sleep(420);
    s = await st();
    near(s.panelBounds.x, 936 - 170, 2, 'panel moved left by OS drag');
    near(s.panelBounds.y, 330 + 50, 2, 'panel moved down by OS drag');
    eq(s.panelBounds.width, 960, 'width unchanged while dragging');
    await shot('10-panel-moved-over-wps.png');
    // Resize from SE handle by -120/-70 via OS drag
    const before = Object.assign({}, s.panelBounds);
    const handle = { x: before.x + before.width - 8, y: before.y + before.height - 8 };
    gui.osMouse('drag', handle.x, handle.y, handle.x - 120, handle.y - 70, ['-Steps', '18', '-StepDelayMs', '24']);
    await sleep(420);
    s = await st();
    near(s.panelBounds.x, before.x, 2, 'resize keeps x');
    near(s.panelBounds.y, before.y, 2, 'resize keeps y');
    near(s.panelBounds.width, before.width - 120, 3, 'width shrunk by OS resize');
    near(s.panelBounds.height, before.height - 70, 3, 'height shrunk by OS resize');
    eq(s.presetId, 'custom', 'preset marked custom after resize');
    eq(await page.evaluate(() => window.__labfloatState().frameReady), true, 'lab still ready after OS resize');
    await shot('11-panel-resized-over-wps.png');
  });

  await test('面板打开时操作 WPS 翻页：放映内容前进，面板仍置顶且尺寸保持', async () => {
    const before = await st();
    await advanceWps();
    const after = await st();
    eq(after.mode, 'panel', 'panel still expanded');
    eq(after.panelBounds.width, before.panelBounds.width, 'panel size unchanged after WPS focus');
    eq(after.panelBounds.height, before.panelBounds.height, 'panel height unchanged after WPS focus');
    eq((await winInfo()).top, true, 'still topmost after WPS got focus');
    await shot('12-panel-over-wps-advanced.png');
  });

  await test('下一动画步：切回有氧呼吸、收起、WPS 前进、再展开', async () => {
    const tab = demo.locator('.segmented button[data-mode="aerobic"]');
    // demo iframe may have been re-laid out but same origin/state; ensure locator bound to current frame
    const fr = await labFrame();
    await osClickLocator(fr.locator('.segmented button[data-mode="aerobic"]'));
    await waitFor(async () => (await fr.evaluate(() => window.__demoState.mode)) === 'aerobic', 3000, 'aerobic selected by OS click');
    const panelBefore = (await st()).panelBounds;
    await osClickId('btnCollapse');
    await waitMode('icon');
    await sleep(250);
    await shot('13-icon-over-wps-advanced.png');
    await advanceWps();
    await shot('14-icon-over-wps-advanced-2.png');
    const b = await wb();
    gui.osClick(b.x + 38, b.y + 38);
    await waitMode('panel');
    await sleep(420);
    const s = await st();
    near(s.panelBounds.width, panelBefore.width, 1, 'custom width retained across collapse + WPS advance');
    near(s.panelBounds.height, panelBefore.height, 1, 'custom height retained');
    await shot('15-panel-over-wps-advanced-2.png');
  });

  await test('再一轮：切换无氧、小窗、收起、WPS 前进、再展开，实验状态保持', async () => {
    const fr = await labFrame();
    await osClickLocator(fr.locator('.segmented button[data-mode="anaerobic"]'));
    await waitFor(async () => (await fr.evaluate(() => window.__demoState.mode)) === 'anaerobic', 3000, 'anaerobic before collapse');
    await choosePreset('compact');
    let s = await st();
    eq(s.panelBounds.width, 720, 'compact width before collapse');
    await osClickId('btnCollapse');
    await waitMode('icon');
    await sleep(250);
    await advanceWps();
    await shot('16-icon-over-wps-advanced-3.png');
    const b = await wb();
    gui.osClick(b.x + 38, b.y + 38);
    await waitMode('panel');
    await sleep(500);
    s = await st();
    eq(s.panelBounds.width, 720, 'compact width after WPS advance');
    eq(s.panelBounds.height, 480, 'compact height after WPS advance');
    const fr2 = await labFrame();
    await waitFor(async () => (await fr2.evaluate(() => window.__demoState.mode)) === 'anaerobic', 3000, 'lab state kept alive');
    await shot('17-panel-over-wps-final.png');
  });

  await test('多轮操作期间无渲染错误', async () => {
    eq(errors.length, 0, `renderer errors: ${errors.join(' ; ')}`);
  });

  fs.writeFileSync(path.join(RUN, 'events.json'), JSON.stringify(events, null, 2));
  fs.writeFileSync(path.join(RUN, 'results.json'), JSON.stringify(results, null, 2));
  try { await app.close(); } catch (_) { /* ignore */ }
  if (keepAwake) { try { keepAwake.kill(); } catch (_) { /* ignore */ } }

  const failed = results.filter((r) => !r.ok);
  log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    log('FAILED: ' + failed.map((f) => `${f.name} -> ${f.error}`).join('\n        '));
    process.exit(1);
  }
})().catch((err) => {
  console.error('FATAL', err);
  if (app) { try { app.close(); } catch (_) { /* ignore */ } }
  if (keepAwake) { try { keepAwake.kill(); } catch (_) { /* ignore */ } }
  process.exit(1);
});

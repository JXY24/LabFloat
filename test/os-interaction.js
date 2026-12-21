'use strict';

// Real OS mouse validation: launches the app with Playwright for state inspection, but drives the
// cursor with user32.dll (SetCursorPos + mouse_event) so Electron's production polling drag/resize
// code paths receive genuine system cursor movement and button events.

const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { _electron: electron } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(ROOT, 'test', '.tmp', 'os-interaction');
const DATA = path.join(TMP, 'data');
const SHOTS = path.join(TMP, 'shots');
const HELPER = path.join(ROOT, 'test', 'helpers', 'os-mouse.ps1');

const results = [];
function log(msg) { process.stdout.write(`${msg}\n`); }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function check(cond, msg) { if (!cond) throw new Error(msg); }
function eq(a, b, msg) { if (a !== b) throw new Error(`${msg} (expected ${JSON.stringify(b)}, got ${JSON.stringify(a)})`); }
function near(actual, expected, tol, msg) {
  if (Math.abs(actual - expected) > tol) throw new Error(`${msg} (expected ${expected}±${tol}, got ${actual})`);
}
function nearObj(actual, expected, tol, msg) {
  for (const key of Object.keys(expected)) near(actual[key], expected[key], tol, `${msg}.${key}`);
}

function osMouse(action, x1, y1, x2, y2, extra) {
  const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', HELPER, '-Action', action, '-X1', String(Math.round(x1)), '-Y1', String(Math.round(y1))];
  if (x2 !== undefined) args.push('-X2', String(Math.round(x2)), '-Y2', String(Math.round(y2)));
  if (extra) args.push(...extra);
  execFileSync('powershell.exe', args, { encoding: 'utf8', timeout: 30000, windowsHide: true });
}

async function waitFor(fn, timeout, label) {
  const start = Date.now();
  while (Date.now() - start < (timeout || 5000)) {
    try { const v = await fn(); if (v) return v; } catch (_) { /* retry */ }
    await sleep(70);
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

let app;
let page;
let wa;
let sf = 1;

async function st() { return page.evaluate(() => window.__labfloatState()); }
async function wb() { return app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds()); }
async function waitMode(mode) { await waitFor(async () => (await st()).mode === mode, 4000, `mode ${mode}`); }
async function waitVisible() { await waitFor(async () => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return !!(w && w.isVisible()); }), 8000, 'window visible'); }

(async () => {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.mkdirSync(DATA, { recursive: true });
  // Preset subject so the app starts directly as the floating icon (skip first-run onboarding).
  fs.writeFileSync(path.join(DATA, 'state.json'), JSON.stringify({ subject: 'biology', phetImportedSubjects: ['biology'] }), 'utf8');

  app = await electron.launch({ executablePath: require('electron'), args: [ROOT, `--data-dir=${DATA}`, '--dev'], cwd: ROOT });
  page = await app.firstWindow();
  await waitVisible();
  const display = await app.evaluate(({ screen }) => ({ workArea: screen.getPrimaryDisplay().workArea, scaleFactor: screen.getPrimaryDisplay().scaleFactor }));
  wa = display.workArea;
  sf = display.scaleFactor;
  if (sf !== 1) {
    log(`SKIP OS interaction test: display scaleTheta scaleFactor=${sf}; helper coordinates assume 100% scaling.`);
    await app.close();
    process.exit(0);
  }
  // V1.3: icon mode no longer loads the experiment page in the background (low-memory start).
  await page.waitForFunction(() => typeof window.__labfloatState === 'function' && window.__labfloatState().mode === 'icon', null, { timeout: 12000 });
  // Let the first transparent frame settle before injecting system-level input.
  await sleep(1800);

  await test('OS 拖动悬浮球（偏心抓取）：窗口跟手、无跳变', async () => {
    const b0 = await wb();
    // grab at (18, 50) inside the 76px window; offset from visible 56px icon is (8, 40)
    const start = { x: b0.x + 18, y: b0.y + 50 };
    const end = { x: 700, y: 400 };
    osMouse('drag', start.x, start.y, end.x, end.y, ['-Steps', '24', '-StepDelayMs', '22']);
    await page.waitForTimeout(350);
    const s = await st();
    const b1 = await wb();
    near(s.iconPos.x, end.x - 8, 1, 'icon x after off-center drag');
    near(s.iconPos.y, end.y - 40, 1, 'icon y after off-center drag');
    eq(s.mode, 'icon', 'still collapsed after drag (not treated as click)');
    eq(b1.width, 76, 'icon window width unchanged');
    near(b1.x, s.iconPos.x - 10, 1, 'outer x matches icon');
    near(b1.y, s.iconPos.y - 10, 1, 'outer y matches icon');
  });

  await test('OS 单击悬浮球展开：面板锚定到图标右上角并钳制进工作区', async () => {
    const b = await wb();
    osMouse('click', b.x + b.width / 2, b.y + b.height / 2);
    await waitMode('panel');
    await page.waitForTimeout(300);
    await waitFor(async () => (await st()).frameReady === true, 15000, 'lab frame ready after first expand');
    const s = await st();
    eq(s.panelBounds.width, 960, 'panel width');
    eq(s.panelBounds.height, 640, 'panel height');
    eq(s.panelBounds.x, 0, 'panel clamped to work area left');
    eq(s.panelBounds.y, s.iconPos.y, 'panel top aligned to icon top');
    eq(s.iconPos.x, 0 + 960 - 56, 'icon synced to panel top-right');
    const w = await wb();
    eq(w.x, -10, 'outer window starts at panel - 10 (transparent margin)');
    eq(w.y, s.panelBounds.y - 10, 'outer window top');
    eq(w.width, 980, 'outer width');
    eq(w.height, 660, 'outer height');
  });

  await test('OS 拖动面板顶栏空白处：窗口跟手并受工作区底边钳制', async () => {
    const before = await st();
    const b0 = await wb();
    const start = { x: b0.x + 10 + 480, y: b0.y + 10 + 22 }; // blank spot in the middle of the header
    const end = { x: start.x + 120, y: start.y + 140 };
    osMouse('drag', start.x, start.y, end.x, end.y, ['-Steps', '24', '-StepDelayMs', '24']);
    await page.waitForTimeout(350);
    const s = await st();
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    near(s.panelBounds.x, before.panelBounds.x + dx, 2, 'panel x follows cursor');
    // 360 + 22 + 140 = 522 target, but max y = 1032 - 640 = 392
    eq(s.panelBounds.y, wa.y + wa.height - 640, 'panel y clamped to work area bottom');
    eq(s.panelBounds.width, 960, 'size unchanged while dragging');
    eq(s.panelBounds.height, 640, 'height unchanged while dragging');
    eq(s.iconPos.x, s.panelBounds.x + 960 - 56, 'icon anchor follows dragged panel');
    eq(s.iconPos.y, s.panelBounds.y, 'icon y follows dragged panel');
    const w = await wb();
    eq(w.x, s.panelBounds.x - 10, 'outer x follows');
    eq(w.y, s.panelBounds.y - 10, 'outer y follows');
  });

  await test('OS 拖动右下角手柄缩放：同步尺寸、内容视口、预设变为自定义', async () => {
    const before = await st();
    const handle = { x: before.panelBounds.x + before.panelBounds.width - 5, y: before.panelBounds.y + before.panelBounds.height - 5 };
    const target = { x: handle.x - 150, y: handle.y - 80 };
    osMouse('drag', handle.x, handle.y, target.x, target.y, ['-Steps', '22', '-StepDelayMs', '22']);
    await page.waitForTimeout(400);
    const s = await st();
    near(s.panelBounds.x, before.panelBounds.x, 1, 'x fixed on SE resize');
    near(s.panelBounds.y, before.panelBounds.y, 1, 'y fixed on SE resize');
    near(s.panelBounds.width, 810, 3, 'width shrunk by deltaX');
    near(s.panelBounds.height, 560, 3, 'height shrunk by deltaY');
    eq(s.presetId, 'custom', 'preset becomes custom');
    eq(s.iconPos.x, s.panelBounds.x + s.panelBounds.width - 56, 'icon anchor follows resize');
    const dims = await page.evaluate(() => { const fw = document.getElementById('frameWrap'); const f = document.getElementById('labFrame'); return { wrapW: fw.clientWidth, wrapH: fw.clientHeight, frameW: parseFloat(f.style.width), frameH: parseFloat(f.style.height) }; });
    eq(dims.wrapW, s.panelBounds.width - 12, 'iframe wrap width matches live resize');
    eq(dims.wrapH, s.panelBounds.height - 54, 'iframe wrap height matches live resize');
    near(dims.frameW, dims.wrapW, 1, 'iframe fills wrap width at zoom 1');
    near(dims.frameH, dims.wrapH, 1, 'iframe fills wrap height at zoom 1');
    const displayed = await page.evaluate(() => ({ w: document.getElementById('panel').getBoundingClientRect().width, h: document.getElementById('panel').getBoundingClientRect().height }));
    near(displayed.w, s.panelBounds.width, 1, 'panel DOM width');
    near(displayed.h, s.panelBounds.height, 1, 'panel DOM height');
  });

  await test('OS 右下角继续缩小：钳制最小尺寸 560×380', async () => {
    const before = await st();
    const handle = { x: before.panelBounds.x + before.panelBounds.width - 5, y: before.panelBounds.y + before.panelBounds.height - 5 };
    osMouse('drag', handle.x, handle.y, before.panelBounds.x + 40, before.panelBounds.y + 40, ['-Steps', '20', '-StepDelayMs', '20']);
    await page.waitForTimeout(350);
    const s = await st();
    eq(s.panelBounds.width, 560, 'minimum width');
    eq(s.panelBounds.height, 380, 'minimum height');
    near(s.panelBounds.x, before.panelBounds.x, 1, 'x fixed at min');
    near(s.panelBounds.y, before.panelBounds.y, 1, 'y fixed at min');
    eq(await page.evaluate(() => window.__labfloatState().frameReady), true, 'lab still alive after tiny resize');
  });

  await test('OS 右下角放大：宽高同步增加', async () => {
    const before = await st();
    const handle = { x: before.panelBounds.x + before.panelBounds.width - 5, y: before.panelBounds.y + before.panelBounds.height - 5 };
    osMouse('drag', handle.x, handle.y, handle.x + 120, handle.y + 70, ['-Steps', '18', '-StepDelayMs', '24']);
    await page.waitForTimeout(350);
    const s = await st();
    near(s.panelBounds.width, 680, 3, 'width grew by +120');
    near(s.panelBounds.height, 450, 3, 'height grew by +70');
    near(s.panelBounds.x, before.panelBounds.x, 1, 'x fixed');
    near(s.panelBounds.y, before.panelBounds.y, 1, 'y fixed');
  });

  await test('OS 拖动左上角手柄：左上移动、右下边固定', async () => {
    const before = await st();
    const right = before.panelBounds.x + before.panelBounds.width;
    const bottom = before.panelBounds.y + before.panelBounds.height;
    const handle = { x: before.panelBounds.x + 5, y: before.panelBounds.y + 5 };
    osMouse('drag', handle.x, handle.y, handle.x + 50, handle.y + 40, ['-Steps', '16', '-StepDelayMs', '24']);
    await page.waitForTimeout(350);
    const s = await st();
    near(s.panelBounds.x, before.panelBounds.x + 50, 3, 'x moved +50');
    near(s.panelBounds.y, before.panelBounds.y + 40, 3, 'y moved +40');
    near(s.panelBounds.x + s.panelBounds.width, right, 2, 'right edge fixed');
    near(s.panelBounds.y + s.panelBounds.height, bottom, 2, 'bottom edge fixed');
  });

  await test('OS 拖动左边缘：左边移动、右边固定、宽度反向变化', async () => {
    const before = await st();
    const right = before.panelBounds.x + before.panelBounds.width;
    const y1 = before.panelBounds.y + Math.round(before.panelBounds.height / 2);
    const x1 = before.panelBounds.x + 3;
    osMouse('drag', x1, y1, x1 - 80, y1, ['-Steps', '16', '-StepDelayMs', '24']);
    await page.waitForTimeout(350);
    const s = await st();
    near(s.panelBounds.x, before.panelBounds.x - 80, 3, 'left edge moved -80');
    near(s.panelBounds.x + s.panelBounds.width, right, 2, 'right edge fixed');
    near(s.panelBounds.y, before.panelBounds.y, 1, 'y fixed');
    near(s.panelBounds.height, before.panelBounds.height, 1, 'height fixed');
  });

  await test('OS 拖动右边缘到屏幕外：最大宽度钳制到工作区右边界', async () => {
    const before = await st();
    const y1 = before.panelBounds.y + Math.round(before.panelBounds.height / 2);
    const x1 = before.panelBounds.x + before.panelBounds.width - 3;
    osMouse('drag', x1, y1, wa.x + wa.width + 120, y1, ['-Steps', '24', '-StepDelayMs', '20']);
    await page.waitForTimeout(350);
    const s = await st();
    eq(s.panelBounds.x + s.panelBounds.width, wa.x + wa.width, 'panel right == work area right');
    near(s.panelBounds.x, before.panelBounds.x, 2, 'left fixed at max grow');
    near(s.panelBounds.height, before.panelBounds.height, 1, 'height unchanged');
  });

  await test('预设尺寸与 OS 点击“收起”：图标落在面板右上角原位', async () => {
    await page.click('#btnSize');
    await page.waitForSelector('#popSize:not([hidden])');
    await page.click('#sizeList [data-preset="compact"]');
    await waitFor(async () => (await st()).panelBounds.width === 720, 3000, 'compact applied');
    await page.waitForTimeout(300);
    const before = await st();
    eq(before.panelBounds.height, 480, 'compact height');
    eq(before.presetId, 'compact', 'compact preset id');
    const w0 = await wb();
    const box = await page.locator('#btnCollapse').boundingBox();
    osMouse('click', w0.x + box.x + box.width / 2, w0.y + box.y + box.height / 2);
    await waitMode('icon');
    await page.waitForTimeout(300);
    const s = await st();
    eq(s.iconPos.x, before.panelBounds.x + before.panelBounds.width - 56, 'icon x at panel right - 56');
    eq(s.iconPos.y, before.panelBounds.y, 'icon y at panel top');
    const w = await wb();
    eq(w.width, 76, 'icon window width');
    eq(w.height, 76, 'icon window height');
    eq(w.x, s.iconPos.x - 10, 'icon window x');
    eq(w.y, s.iconPos.y - 10, 'icon window y');
    await page.screenshot({ path: path.join(SHOTS, 'after-collapse.png'), omitBackground: true });
  });

  await test('OS 拖动悬浮球靠近右边缘：磁吸到屏幕右边缘', async () => {
    const before = await st();
    const start = { x: before.iconPos.x - 10 + 38, y: before.iconPos.y - 10 + 38 };
    const targetCursorX = wa.x + wa.width - 36; // icon x would be 8px from the snapped right edge
    const targetCursorY = 600;
    osMouse('drag', start.x, start.y, targetCursorX, targetCursorY, ['-Steps', '20', '-StepDelayMs', '22']);
    await page.waitForTimeout(350);
    const s = await st();
    eq(s.iconPos.x, wa.x + wa.width - 56, 'snapped to right edge');
    eq(s.mode, 'icon', 'still icon after drag');
    const w = await wb();
    eq(w.x, wa.x + wa.width - 66, 'window outer right edge');
    eq(w.width, 76, 'window width');
    // y should be where the cursor left it (not near top/bottom)
    near(s.iconPos.y, targetCursorY - 28, 2, 'y follows cursor without vertical snap');
  });

  await test('OS 拖动悬浮球到左上角：双边缘吸附且不出屏', async () => {
    const start = { x: wa.x + wa.width - 66 + 38, y: (await st()).iconPos.y - 10 + 38 };
    osMouse('drag', start.x, start.y, wa.x + 20, wa.y + 18, ['-Steps', '22', '-StepDelayMs', '22']);
    await page.waitForTimeout(350);
    const s = await st();
    eq(s.iconPos.x, wa.x, 'snapped left');
    eq(s.iconPos.y, wa.y, 'snapped top');
    eq(s.mode, 'icon', 'still icon');
    // window outer can extend into the 10px shadow margin off-screen; the 56px ball stays fully visible
    const w = await wb();
    eq(w.x, -10, 'outer x');
    eq(w.y, -10, 'outer y');
    await page.screenshot({ path: path.join(SHOTS, 'icon-top-left.png'), omitBackground: true });
  });

  await test('OS 在左上角再次单击展开：面板钳制到 (0,0)，再次收起图标跟随新面板右上角', async () => {
    osMouse('click', 28, 28); // visual icon occupies [0,56]x[0,56], outer window at (-10,-10)
    await waitMode('panel');
    await page.waitForTimeout(300);
    const s = await st();
    eq(s.panelBounds.x, wa.x, 'panel clamped to left');
    eq(s.panelBounds.y, wa.y, 'panel clamped to top');
    eq(s.panelBounds.width, 720, 'compact width remembered');
    eq(s.panelBounds.height, 480, 'compact height remembered');
    eq(s.iconPos.x, 720 - 56, 'icon synced to panel top-right after clamping');
    eq(s.iconPos.y, 0, 'icon y synced');
    const w = await wb();
    eq(w.x, -10, 'outer window x at left edge');
    eq(w.y, -10, 'outer window y at top edge');
    await page.screenshot({ path: path.join(SHOTS, 'panel-top-left.png') });
  });

  await test('贴边自动隐藏：悬浮球吸附右边缘后收成 10px 细条', async () => {
    await page.evaluate(() => window.labfloat.collapse());
    await waitMode('icon');
    await sleep(250);
    const s0 = await st();
    eq(s0.iconPos.x, 664, 'icon x after collapse from compact top-left panel');
    eq(s0.iconPos.y, 0, 'icon y after collapse');
    const start = { x: s0.iconPos.x + 28, y: s0.iconPos.y + 28 };
    const targetCursorX = wa.x + wa.width - 28;
    const targetCursorY = 520;
    osMouse('drag', start.x, start.y, targetCursorX, targetCursorY, ['-Steps', '24', '-StepDelayMs', '20']);
    await page.waitForTimeout(300);
    osMouse('move', wa.x + 300, wa.y + 300);
    await sleep(200);
    await page.evaluate(() => window.labfloat.setAutoHide(true));
    await waitFor(async () => (await st()).peeking === true, 3500, 'icon peeks at right edge');
    const s1 = await st();
    eq(s1.iconPos.x, wa.x + wa.width - 56, 'docked iconPos unchanged while peeking');
    near(s1.iconPos.y, targetCursorY - 28, 2, 'docked y follows drag');
    const w1 = await wb();
    eq(w1.x, wa.x + wa.width - 20, 'peek window shifted right: 10px sliver + 10px pad visible');
    eq(w1.width, 76, 'peek window width unchanged');
    eq(await page.evaluate(() => document.getElementById('app').dataset.peeking), 'true', 'renderer reflects peeking state');
  });

  await test('贴边自动隐藏：OS 鼠标靠近边缘滑出，移开后重新收起', async () => {
    const s1 = await st();
    osMouse('move', wa.x + wa.width - 4, s1.iconPos.y + 28);
    await waitFor(async () => (await st()).peeking === false, 3000, 'hover reveals the icon');
    const w2 = await wb();
    eq(w2.x, s1.iconPos.x - 10, 'revealed window back at docked position');
    osMouse('move', wa.x + 300, wa.y + 300);
    await waitFor(async () => (await st()).peeking === true, 3000, 'leaving re-hides the icon');
    const w3 = await wb();
    eq(w3.x, wa.x + wa.width - 20, 'peek again after cursor leaves');
  });

  await test('贴边自动隐藏：悬停滑出后 OS 点击展开，锚定与自动隐藏互不干扰', async () => {
    const s1 = await st();
    osMouse('move', wa.x + wa.width - 4, s1.iconPos.y + 28);
    await waitFor(async () => (await st()).peeking === false, 3000, 'revealed before click');
    await page.waitForTimeout(180);
    osMouse('click', s1.iconPos.x + 28, s1.iconPos.y + 28);
    await waitMode('panel');
    await page.waitForTimeout(300);
    const s2 = await st();
    eq(s2.peeking, false, 'expanding clears peek');
    eq(s2.mode, 'panel', 'panel opened from hover-revealed icon');
    eq(s2.panelBounds.x + s2.panelBounds.width, s1.iconPos.x + 56, 'panel right edge anchored to icon right');
    eq(s2.panelBounds.y, s1.iconPos.y, 'panel top anchored to icon top');
    const w = await wb();
    eq(w.x, s2.panelBounds.x - 10, 'window at panel outer x');
    await page.screenshot({ path: path.join(SHOTS, 'auto-hide-revealed-panel.png') });
  });

  await app.close();
  fs.writeFileSync(path.join(TMP, 'results.json'), JSON.stringify(results, null, 2));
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

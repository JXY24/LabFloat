'use strict';

// Supplementary PDF-viewer acceptance on Edge's built-in PDF reader (WPS PDF component crashed in this install).
const path = require('path');
const fs = require('fs');
const { _electron: electron } = require('playwright-core');
const gui = require('./gui-helpers');

const ROOT = path.resolve(__dirname, '..');
const EXE = path.join(ROOT, 'dist', 'win-unpacked', 'LabFloat.exe');
const RUN = path.join(ROOT, 'test', '.tmp', 'pdf-edge');
const DATA = path.join(RUN, 'data');
const SHOTS = path.join(RUN, 'shots');
const sleep = gui.sleep;
const results = [];
let app = null;
let page = null;
let keepAwake = null;

function log(m) { process.stdout.write(`${m}\n`); }
function check(c, m) { if (!c) throw new Error(m); }
function eq(a, b, m) { if (a !== b) throw new Error(`${m} (expected ${JSON.stringify(b)}, got ${JSON.stringify(a)})`); }
async function st() { return page.evaluate(() => window.__labfloatState()); }
async function wb() { return app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds()); }
async function waitFor(fn, timeout, label) {
  const t = Date.now();
  while (Date.now() - t < (timeout || 6000)) {
    try { const v = await fn(); if (v) return v; } catch (_) { /* retry */ }
    await sleep(80);
  }
  throw new Error('waitFor timeout: ' + label);
}
async function shot(name) { await sleep(380); gui.capture(path.join(SHOTS, name)); }
async function clickLocator(loc) {
  const b = await loc.boundingBox();
  if (!b) throw new Error('no bbox');
  const w = await wb();
  gui.osClick(w.x + b.x + b.width / 2, w.y + b.y + b.height / 2);
  await sleep(180);
}
async function test(name, fn) {
  const s = Date.now();
  try { await fn(); results.push({ name, ok: true }); log(`PASS  ${name}  (${Date.now() - s}ms)`); }
  catch (e) { results.push({ name, ok: false, error: e.message }); log(`FAIL  ${name}: ${e.message}`); try { await shot(`FAIL-${results.length}.png`); } catch (_) {} }
}

(async () => {
  fs.rmSync(RUN, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  // Skip first-run subject onboarding for the overlay regression (subject pre-chosen => starts as icon).
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(path.join(DATA, 'state.json'), JSON.stringify({ subject: 'biology', phetImportedSubjects: ['biology'] }), 'utf8');
  keepAwake = gui.startKeepAwake(600);
  const where = gui.osWhere();
  if (!where.includes('Edge')) throw new Error('Edge PDF viewer is not foreground: ' + where);
  gui.capture(path.join(SHOTS, '00-edge-pdf-baseline.png'));

  app = await electron.launch({ executablePath: EXE, args: [`--data-dir=${DATA}`, '--dev'], cwd: path.dirname(EXE) });
  page = await app.firstWindow();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.waitForFunction(() => typeof window.__labfloatState === 'function' && window.__labfloatState().mode === 'icon', null, { timeout: 20000 });
  await sleep(1500);

  await test('Edge PDF 阅读器上层：悬浮球置顶出现且 PDF 仍为前台', async () => {
    const w = gui.osWhere();
    check(w.includes('Edge'), 'Edge still foreground after LabFloat launch: ' + w);
    const b = await wb();
    eq(b.width, 76, 'icon outer width');
    await shot('01-icon-over-edge-pdf.png');
  });

  await test('Edge PDF 上层：OS 点击展开、OS 点击切换无氧呼吸', async () => {
    const b = await wb();
    gui.osClick(b.x + 38, b.y + 38);
    await waitFor(async () => (await st()).mode === 'panel', 4000, 'panel mode');
    await sleep(450);
    const s = await st();
    eq(s.panelBounds.width, 960, 'panel width');
    eq(s.panelBounds.x, 936, 'panel anchored x');
    await shot('02-panel-over-edge-pdf.png');
    let frame = null;
    await waitFor(async () => {
      frame = page.frames().find((f) => f.url().startsWith('lab://'));
      return !!frame;
    }, 15000, 'lab frame after expand');
    await frame.waitForFunction(() => window.__demoState && window.__demoState.mode === 'aerobic', null, { timeout: 8000 });
    await clickLocator(frame.locator('.segmented button[data-mode="anaerobic"]'));
    await waitFor(async () => (await frame.evaluate(() => window.__demoState.mode)) === 'anaerobic', 3000, 'anaerobic');
    await shot('03-anaerobic-over-edge-pdf.png');
  });

  await test('Edge PDF 上层：切小窗、收起、切回 Edge 前台后图标仍置顶、再展开保持小窗', async () => {
    await clickLocator(page.locator('#btnSize'));
    await waitFor(() => page.locator('#popSize').isVisible(), 2000, 'size popover');
    await clickLocator(page.locator('#sizeList [data-preset="compact"]'));
    await sleep(450);
    let s = await st();
    eq(s.panelBounds.width, 720, 'compact width over PDF');
    await clickLocator(page.locator('#btnCollapse'));
    await waitFor(async () => (await st()).mode === 'icon', 4000, 'icon mode');
    gui.osClick(160, 400); // gray margin of Edge PDF viewer, outside the floating icon/panel
    await sleep(600);
    const w = gui.osWhere();
    check(w.includes('Edge'), 'Edge back to foreground: ' + w);
    await shot('04-icon-over-edge-pdf-foreground.png');
    check((await st()).mode === 'icon', 'icon stays collapsed');
    const b = await wb();
    gui.osClick(b.x + 38, b.y + 38);
    await waitFor(async () => (await st()).mode === 'panel', 4000, 'panel again');
    await sleep(450);
    s = await st();
    eq(s.panelBounds.width, 720, 'compact width kept');
    eq(s.panelBounds.height, 480, 'compact height kept');
    await shot('05-panel-compact-over-edge-pdf.png');
    eq(errs.length, 0, 'no renderer errors: ' + errs.join(';'));
  });

  try { await app.close(); } catch (_) {}
  if (keepAwake) { try { keepAwake.kill(); } catch (_) {} }
  const failed = results.filter((r) => !r.ok);
  log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exit(1);
})().catch((e) => {
  console.error('FATAL', e);
  if (app) { try { app.close(); } catch (_) {} }
  if (keepAwake) { try { keepAwake.kill(); } catch (_) {} }
  process.exit(1);
});

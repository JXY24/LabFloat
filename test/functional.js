'use strict';

const path = require('path');
const fs = require('fs');
const http = require('http');
const assert = require('assert');
const AdmZip = require('adm-zip');
const { _electron: electron } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(ROOT, 'test', '.tmp', 'functional');
const DATA_DIR = path.join(TMP, 'data');
const FIX = path.join(TMP, 'fixtures');
const SHOTS = path.join(TMP, 'shots');

const results = [];
let app = null;
let page = null;
let consoleErrors = [];

function log(msg) { process.stdout.write(`${msg}\n`); }
function check(cond, msg) { if (!cond) throw new Error(msg); }
function eq(actual, expected, msg) { if (actual !== expected) throw new Error(`${msg} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`); }
function near(actual, expected, tol, msg) { if (Math.abs(actual - expected) > tol) throw new Error(`${msg} (expected ${expected}±${tol}, got ${actual})`); }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function waitFor(fn, timeout, label) {
  const start = Date.now();
  let last;
  while (Date.now() - start < (timeout || 8000)) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (err) { last = err; }
    await sleep(80);
  }
  throw new Error(`waitFor timeout: ${label || 'condition'}${last ? ` (${last.message})` : ''}`);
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
    if (page) {
      try { await page.screenshot({ path: path.join(SHOTS, `FAIL-${results.length}.png`) }); } catch (_) { /* ignore */ }
    }
  }
}

async function state() { return page.evaluate(() => window.__labfloatState()); }
async function snap() { return page.evaluate(() => window.labfloat.getSnapshot()); }
async function winBounds() { return app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds()); }
async function winInfo() {
  return app.evaluate(({ BrowserWindow, globalShortcut }) => {
    const w = BrowserWindow.getAllWindows()[0];
    return {
      bounds: w.getBounds(), visible: w.isVisible(), top: w.isAlwaysOnTop(),
      hotkey: globalShortcut.isRegistered('Alt+Shift+Q'),
    };
  });
}
async function labFrame() {
  await waitFor(() => {
    const f = page.frames().find((fr) => fr.url().startsWith('lab://'));
    return !!f;
  }, 8000, 'lab frame exists');
  return page.frames().find((fr) => fr.url().startsWith('lab://'));
}
async function waitMode(mode) {
  await waitFor(async () => (await state()).mode === mode, 5000, `mode ${mode}`);
}
async function waitTitle(title) {
  await waitFor(async () => (await page.locator('#labTitle').textContent()) === title, 6000, `title ${title}`);
}
async function waitFrameReady(labId) {
  await waitFor(async () => {
    const s = await page.evaluate(() => window.__labfloatState());
    return s.frameReady && s.currentLabId === labId;
  }, 10000, `frame ready ${labId}`);
}
async function importPaths(paths) {
  // Use the renderer's drop-path pipeline so drawer closing and toasts are exercised too.
  return page.evaluate((ps) => window.__labfloatImportPaths(ps), paths);
}
async function openSizePreset(preset) {
  await page.click('#btnSize');
  await page.waitForSelector('#popSize:not([hidden])');
  await page.click(`#sizeList [data-preset="${preset}"]`);
  await page.waitForTimeout(350);
}
async function closeOverlays() {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(120);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(120);
}

function writeFixtures() {
  fs.rmSync(FIX, { recursive: true, force: true });
  fs.mkdirSync(FIX, { recursive: true });

  fs.writeFileSync(path.join(FIX, 'simple.html'), `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"><title>简单导入 · 计数实验</title>
<style>body{font-family:"Microsoft YaHei UI",sans-serif;background:#f6f9fd;color:#17253a;margin:0;display:grid;place-items:center;height:100vh}h1{font-size:24px;margin:0 0 12px}button{font-size:16px;padding:8px 16px;border-radius:10px;border:0;background:#2F6BFF;color:#fff}span{margin-left:10px;font-size:20px;font-weight:700}</style></head>
<body><main><h1 id="title">单文件计数实验</h1><button id="btn" type="button">点击 +1</button><span id="count">0</span></main>
<script>localStorage.setItem('lab', 'simple'); let n = 0; document.getElementById('btn').addEventListener('click', () => { n += 1; document.getElementById('count').textContent = String(n); });</script></body></html>`, 'utf8');

  fs.writeFileSync(path.join(FIX, 'external.html'), `<!DOCTYPE html><html><head><meta charset="utf-8"><title>外链测试实验</title><link rel="stylesheet" href="https://fonts.example.com/demo.css"><link rel="stylesheet" href="https://cdn.example.org/demo.css"></head><body><h1>含外链资源的实验</h1></body></html>`, 'utf8');

  fs.writeFileSync(path.join(FIX, 'xss.html'), `<!DOCTYPE html><html><head><meta charset="utf-8"><title>&lt;img src=x onerror=window.__xss=1&gt;实验</title></head><body><h1>标题注入测试</h1></body></html>`, 'utf8');

  const folder = path.join(FIX, 'folder-lab');
  fs.mkdirSync(path.join(folder, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'index.html'), `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>文件夹综合实验</title><link rel="stylesheet" href="style.css"></head>
<body><h1 id="heading">文件夹相对资源实验</h1><img id="dot" src="assets/dot.svg" alt="dot"><button id="inc" type="button">累加实验次数</button><output id="out">0</output><p id="mod">模块值：</p><script type="module" src="./module.js"></script></body></html>`, 'utf8');
  fs.writeFileSync(path.join(folder, 'style.css'), `body{font-family:"Microsoft YaHei UI",sans-serif;margin:0;padding:30px;background:#eef7f4;color:#0f3f38}h1{font-size:22px;color:#0b7f70}#inc{margin-top:12px;padding:8px 16px;border:0;border-radius:10px;background:#0E9F8C;color:#fff;font-size:15px}output{margin-left:10px;font-size:20px;font-weight:700}`, 'utf8');
  fs.writeFileSync(path.join(folder, 'assets', 'dot.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><circle cx="14" cy="14" r="12" fill="#0E9F8C"/></svg>`, 'utf8');
  fs.writeFileSync(path.join(folder, 'helper.js'), `export const factor = 21;\n`, 'utf8');
  fs.writeFileSync(path.join(folder, 'module.js'), `import { factor } from './helper.js';
window.__moduleValue = factor * 2;
document.getElementById('mod').textContent += String(window.__moduleValue);
const out = document.getElementById('out');
out.textContent = localStorage.getItem('clicks') || '0';
document.getElementById('inc').addEventListener('click', () => {
  const next = Number(localStorage.getItem('clicks') || '0') + 1;
  localStorage.setItem('clicks', String(next));
  out.textContent = String(next);
});
`, 'utf8');

  const badFolder = path.join(FIX, 'folder-bad');
  fs.mkdirSync(badFolder, { recursive: true });
  fs.writeFileSync(path.join(badFolder, 'readme.txt'), 'no entry', 'utf8');
  fs.writeFileSync(path.join(FIX, 'not-lab.txt'), 'not supported', 'utf8');

  // ZIP with a common top folder + macOS junk that must be ignored
  const zip = new AdmZip();
  zip.addFile('myzip/index.html', Buffer.from(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>ZIP 压缩实验</title></head><body><h1 id="zip-title">来自 ZIP 的实验</h1><button id="zip-btn" type="button">ZIP 按钮</button><span id="zip-out">未点击</span><script>localStorage.setItem('zipLoaded','yes');document.getElementById('zip-btn').addEventListener('click',()=>{document.getElementById('zip-out').textContent='已点击';});</script></body></html>`, 'utf8'));
  zip.addFile('myzip/assets/note.txt', Buffer.from('asset', 'utf8'));
  zip.addFile('__MACOSX/myzip/._index.html', Buffer.from('junk', 'utf8'));
  zip.writeZip(path.join(FIX, 'zip-lab.zip'));

  // ZIP without entry
  const zipNoEntry = new AdmZip();
  zipNoEntry.addFile('readme.txt', Buffer.from('nothing', 'utf8'));
  zipNoEntry.writeZip(path.join(FIX, 'zip-no-entry.zip'));

  // ZIP path traversal attempt: AdmZip sanitizes names on addFile, so build a real raw entry name
  const zipSlipFile = path.join(FIX, 'zip-slip.zip');
  const zipSlip = new AdmZip();
  const placeholder = 'aaaaaaaaaaaaaa'; // 14 bytes, same length as ../../evil.txt
  zipSlip.addFile(placeholder, Buffer.from('evil', 'utf8'));
  zipSlip.writeZip(zipSlipFile);
  let zipBytes = fs.readFileSync(zipSlipFile);
  for (let i = 0; i < zipBytes.length - placeholder.length; i += 1) {
    if (zipBytes.slice(i, i + placeholder.length).toString('latin1') === placeholder) {
      zipBytes.write('../../evil.txt', i, 'latin1');
      i += placeholder.length - 1;
    }
  }
  fs.writeFileSync(zipSlipFile, zipBytes);

  fs.writeFileSync(path.join(FIX, 'simple-copy.html'), fs.readFileSync(path.join(FIX, 'simple.html'), 'utf8').replace('简单导入 · 计数实验', '简单导入 · 批量实验'), 'utf8');
}

async function launch(dataDir) {
  consoleErrors = [];
  app = await electron.launch({
    executablePath: require('electron'),
    args: [ROOT, `--data-dir=${dataDir}`, '--dev'],
    cwd: ROOT,
  });
  page = await app.firstWindow();
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    // external-CDN fixture deliberately points at non-resolvable hosts to test offline warnings
    if (msg.type() === 'error') {
      const text = msg.text();
      if (text.includes('ERR_NAME_NOT_RESOLVED') || text.includes('ERR_CONNECTION_REFUSED')) return;
      consoleErrors.push(`console.error: ${text}`);
    }
  });
  await page.waitForFunction(() => typeof window.__labfloatState === 'function' && window.__labfloatState().mode !== null, null, { timeout: 15000 });
  await waitFor(async () => app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    return !!(w && w.isVisible());
  }), 8000, 'window visible');
}

(async () => {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  writeFixtures();

  let demoId = null;
  let simpleId = null;
  let folderId = null;
  let zipId = null;
  let externalId = null;
  let workArea = null;

  await launch(DATA_DIR);

  await test('首次使用：强制先选学科，确认后按学科导入 PhET 内置在线链接', async () => {
    await waitMode('panel');
    await page.waitForSelector('.modal.subject-modal');
    let s = await state();
    eq(s.needsSubject, true, 'needs subject on first run');
    eq(s.modalLocked, true, 'subject modal is locked');
    eq(s.subject, '', 'no subject yet');
    // Onboarding cannot be dismissed by Esc or a scrim click.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    await page.mouse.click(40, 130);
    await page.waitForTimeout(150);
    check(await page.locator('.modal.subject-modal').isVisible(), 'onboarding stays after Esc and scrim click');
    eq(await page.locator('.subject-modal h3').textContent(), '先选择你的任教学科', 'subject modal title');
    const options = await page.locator('.subject-option').allTextContents();
    for (const label of ['物理', '化学', '生物', '数学', '地球科学']) {
      check(options.some((t) => t.includes(label)), `subject option present: ${label}`);
    }
    check(options.some((t) => t.includes('8 个 PhET 互动实验')), 'biology count from catalog shown');
    await page.screenshot({ path: path.join(SHOTS, 'phet-onboarding.png') });
    await page.click('.subject-option[data-subject="biology"]');
    await page.waitForTimeout(140);
    eq(await page.locator('.subject-option[data-subject="biology"]').getAttribute('aria-checked'), 'true', 'biology selected');
    eq(await page.locator('.subject-modal .modal-actions .btn.primary').textContent(), '开始使用「生物」', 'confirm label');
    await page.click('.subject-modal .modal-actions .btn.primary');
    await waitFor(async () => {
      const st = await state();
      return st.subject === 'biology' && (await page.locator('.modal.subject-modal').count()) === 0;
    }, 4000, 'subject chosen and modal closed');
    s = await state();
    eq(s.needsSubject, false, 'subject requirement satisfied');
    eq(s.phetImportedSubjects.join(','), 'biology', 'biology built-ins imported');
    eq(s.subjectFilter, 'biology', 'filter set to chosen subject');
    const phet = s.labs.filter((l) => l.builtin === 'phet');
    eq(phet.length, 8, '8 biology-tagged PhET built-ins imported');
    check(phet.every((l) => l.sourceType === 'url' && l.subjects.includes('biology')), 'built-ins tagged with biology');
    const membrane = phet.find((l) => l.id === 'phet-membrane-transport');
    eq(membrane.name, '膜转运', 'membrane-transport built-in title');
    eq(membrane.url, 'https://phet.colorado.edu/sims/html/membrane-transport/latest/membrane-transport_zh_CN.html', 'membrane-transport direct sim URL');
    // Onboarding opens the drawer filtered to the chosen subject's built-ins.
    await waitFor(async () => (await state()).drawerOpen, 3000, 'drawer opened after onboarding');
    eq(await page.locator('#subjectBar .subject-chip.is-active').getAttribute('data-subject'), 'biology', 'subject filter active');
    eq((await page.locator('#subjectBar .subject-chip[data-subject="biology"]').textContent()).replace(/\s+/g, ''), '生物8', 'biology chip label + count');
    eq(await page.locator('#labList .lab-item').count(), 9, 'drawer lists demo + 8 biology PhET built-ins');
    eq(await page.locator('#labList .lab-group').count(), 1, 'single subject group header');
    check((await page.locator('#labList .lab-group').textContent()).includes('PhET · 生物'), 'group header shows biology');
    const itemsText = await page.locator('#labList .lab-item').allTextContents();
    check(itemsText.some((t) => t.includes('膜转运') && t.includes('PhET 内置 · 生物')), 'membrane transport listed as biology');
    await page.screenshot({ path: path.join(SHOTS, 'phet-biology-drawer.png') });
    await page.keyboard.press('Escape');
    await waitFor(async () => !(await state()).drawerOpen, 2500, 'drawer closed');
    // Collapse for the classic startup checks (icon mode).
    await page.click('#btnCollapse');
    await waitMode('icon');
    await page.waitForTimeout(260);
  });

  await test('启动：默认悬浮球、演示实验自动预载、始终置顶', async () => {
    const info = await winInfo();
    workArea = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().workArea);
    check(info.visible, 'window visible');
    eq(info.top, true, 'alwaysOnTop');
    eq(info.bounds.width, 76, 'icon window width');
    eq(info.bounds.height, 76, 'icon window height');
    const s = await state();
    eq(s.mode, 'icon', 'initial mode');
    eq(s.labs.length, 9, 'seeded labs: demo + 8 biology PhET');
    check(s.labs.filter((l) => l.builtin === 'phet').length === 8, '8 built-in PhET labs');
    eq(s.labs[0].sourceType, 'demo', 'demo is first (newest)');
    eq(s.zoom, 1, 'zoom');
    demoId = s.labs[0].id;
    await waitFrameReady(demoId);
    check(info.hotkey, 'global hotkey Alt+Shift+Q registered');
  });

  await test('展开：悬浮球单击展开并锚定到面板右上角', async () => {
    const s0 = await state();
    const ball = await page.locator('#ball').boundingBox();
    await page.mouse.click(ball.x + ball.width / 2, ball.y + ball.height / 2);
    await waitMode('panel');
    await page.waitForTimeout(260); // let the panel entrance transition settle before pointer clicks inside it
    const s = await state();
    eq(s.panelBounds.width, 960, 'panel width');
    eq(s.panelBounds.height, 640, 'panel height');
    eq(s.panelBounds.x + s.panelBounds.width, s0.iconPos.x + 56, 'panel right aligns with icon right');
    eq(s.panelBounds.y, s0.iconPos.y, 'panel top aligns with icon top');
    const wb = await winBounds();
    eq(wb.width, 980, 'outer width includes shadow pad');
    eq(wb.height, 660, 'outer height includes shadow pad');
    eq(wb.x, s.panelBounds.x - 10, 'outer x');
    eq(wb.y, s.panelBounds.y - 10, 'outer y');
    eq(await page.locator('#labTitle').textContent(), '示例实验 · 酵母菌细胞呼吸', 'title');
    eq(await page.locator('#emptyState').isHidden(), true, 'empty hidden');
  });

  await test('内置实验：页面加载完成、收起态保留运行状态、沙箱隔离', async () => {
    await waitFrameReady(demoId);
    const frame = await labFrame();
    const d0 = await frame.evaluate(() => window.__demoState);
    eq(d0.mode, 'aerobic', 'demo default mode');
    check(d0.rate > 1 && d0.cloud > 20, 'demo initial rate/cloud');
    await frame.click('.segmented button[data-mode="anaerobic"]');
    const d1 = await frame.evaluate(() => window.__demoState);
    eq(d1.mode, 'anaerobic', 'demo switch anaerobic');
    check(d1.rate < d0.rate, 'anaerobic rate lower than aerobic');
    const product = await frame.locator('#productVal').textContent();
    check(product.includes('酒精'), 'anaerobic product includes alcohol');
    await frame.locator('#temp').evaluate((el) => { el.value = '40'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForTimeout(120);
    const d2 = await frame.evaluate(() => window.__demoState);
    eq(d2.temp, 40, 'temp updated');
    check(d2.rate < d1.rate, `high temperature lowers anaerobic rate (${d1.rate} -> ${d2.rate})`);
    await frame.click('#resetBtn');
    const d3 = await frame.evaluate(() => window.__demoState);
    eq(d3.mode, 'aerobic', 'reset mode');
    eq(d3.glucose, 10, 'reset glucose');
    eq(d3.temp, 30, 'reset temp');
    check(d3.cloud > 0 && d3.cloud < 100, 'cloud valid');
    const sec = await frame.evaluate(() => {
      let parentBlocked = false;
      try { void window.parent.document; } catch (e) { parentBlocked = true; }
      return { requireType: typeof window.require, processType: typeof window.process, parentBlocked };
    });
    eq(sec.requireType, 'undefined', 'no node require in lab');
    eq(sec.processType, 'undefined', 'no node process in lab');
    eq(sec.parentBlocked, true, 'parent DOM blocked by cross-origin');
    // collapse & expand again: lab state must survive
    await frame.click('.segmented button[data-mode="anaerobic"]');
    await page.click('#btnCollapse');
    await waitMode('icon');
    await page.waitForTimeout(200);
    const b = await page.locator('#ball').boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await waitMode('panel');
    await page.waitForTimeout(250);
    const frame2 = await labFrame();
    const d4 = await frame2.evaluate(() => window.__demoState);
    eq(d4.mode, 'anaerobic', 'lab state survives collapse/expand');
  });

  await test('预设尺寸：四档切换、工作区适配、iframe 视口同步', async () => {
    for (const p of [{ id: 'compact', w: 720, h: 480 }, { id: 'wide', w: 1120, h: 630 }, { id: 'large', w: 1440, h: 810 }, { id: 'standard', w: 960, h: 640 }]) {
      await openSizePreset(p.id);
      const s = await state();
      eq(s.presetId, p.id, `preset ${p.id}`);
      eq(s.panelBounds.width, p.w, `preset ${p.id} width`);
      eq(s.panelBounds.height, p.h, `preset ${p.id} height`);
      check(s.panelBounds.x >= workArea.x && s.panelBounds.x + s.panelBounds.width <= workArea.x + workArea.width, `${p.id} inside workArea x`);
      check(s.panelBounds.y >= workArea.y && s.panelBounds.y + s.panelBounds.height <= workArea.y + workArea.height, `${p.id} inside workArea y`);
      eq(await page.locator('#popSize').isHidden(), true, 'size popover closed after selection');
      eq(s.zoom, 1, 'zoom unchanged');
      const dims = await page.evaluate(() => { const w = document.getElementById('frameWrap'); return { w: w.clientWidth, h: w.clientHeight }; });
      eq(dims.w, p.w - 12, 'iframe wrap width (6px inset each side)');
      eq(dims.h, p.h - 54, 'iframe wrap height (48px bar + 6px bottom inset)');
      const wb = await winBounds();
      eq(wb.width, p.w + 20, 'outer width tracks preset');
      eq(wb.height, p.h + 20, 'outer height tracks preset');
    }
  });

  await test('实验缩放：按钮、范围限制、iframe 布局与提示', async () => {
    await page.click('#btnMore');
    await page.waitForSelector('#popMore:not([hidden])');
    await page.click('#zoomIn');
    await page.waitForTimeout(160);
    await page.click('#zoomIn');
    await waitFor(async () => (await state()).zoom === 1.2, 3000, 'zoom 1.2');
    eq(await page.locator('#zoomChip').isVisible(), true, 'zoom chip visible');
    eq(await page.locator('#zoomChip').textContent(), '120%', 'zoom chip text');
    const layout = await page.evaluate(() => {
      const f = document.getElementById('labFrame'); const w = document.getElementById('frameWrap');
      return { w: parseFloat(f.style.width), h: parseFloat(f.style.height), tr: f.style.transform, wrapW: w.clientWidth, wrapH: w.clientHeight };
    });
    near(layout.w, layout.wrapW / 1.2, 1, 'frame css width divided by zoom');
    near(layout.h, layout.wrapH / 1.2, 1, 'frame css height divided by zoom');
    eq(layout.tr, 'scale(1.2)', 'frame scaled');
    for (let i = 0; i < 20 && !(await page.locator('#zoomOut').isDisabled()); i += 1) {
      await page.click('#zoomOut');
      await page.waitForTimeout(90);
    }
    await waitFor(async () => (await state()).zoom === 0.5, 3000, 'zoom min 0.5');
    eq(await page.locator('#zoomOut').isDisabled(), true, 'zoomOut disabled at min');
    for (let i = 0; i < 25 && !(await page.locator('#zoomIn').isDisabled()); i += 1) {
      await page.click('#zoomIn');
      await page.waitForTimeout(90);
    }
    await waitFor(async () => (await state()).zoom === 2, 3000, 'zoom max 2');
    eq(await page.locator('#zoomIn').isDisabled(), true, 'zoomIn disabled at max');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
    await page.evaluate(() => window.labfloat.setZoom(1));
    await waitFor(async () => (await state()).zoom === 1, 3000, 'zoom reset 1');
    eq(await page.locator('#zoomChip').isHidden(), true, 'zoom chip hidden at 100%');
  });

  await test('透明度：滑块实时更新悬浮球与面板背景，范围约束生效', async () => {
    await page.click('#btnOpacity');
    await page.waitForSelector('#popOpacity:not([hidden])');
    await page.locator('#iconOpacity').evaluate((el) => { el.value = '50'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.locator('#panelOpacity').evaluate((el) => { el.value = '85'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForTimeout(260);
    const s = await snap();
    near(s.iconOpacity, 0.5, 0.001, 'iconOpacity');
    near(s.panelOpacity, 0.85, 0.001, 'panelOpacity');
    eq(await page.locator('#iconOpacityVal').textContent(), '50%', 'icon opacity label');
    eq(await page.locator('#panelOpacityVal').textContent(), '85%', 'panel opacity label');
    const vars = await page.evaluate(() => ({ icon: getComputedStyle(document.documentElement).getPropertyValue('--icon-idle').trim(), panel: getComputedStyle(document.documentElement).getPropertyValue('--panel-alpha').trim() }));
    eq(vars.icon, '0.5', 'css icon var');
    eq(vars.panel, '0.85', 'css panel var');
    const bg = await page.evaluate(() => getComputedStyle(document.querySelector('.panel-bg')).backgroundColor);
    check(bg.includes('0.85'), `panel bg alpha reflected in ${bg}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
  });

  await test('实验库抽屉：打开、搜索、无结果、清空、Esc 关闭', async () => {
    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    let s = await state();
    eq(s.drawerOpen, true, 'drawer open');
    eq(await page.locator('#labList .lab-item').count(), 9, '9 labs listed');
    eq(await page.locator('#labCount').textContent(), '9 个', 'count label');
    await page.fill('#searchInput', '不存在的关键词');
    await page.waitForTimeout(100);
    check((await page.locator('#labList').textContent()).includes('没有匹配的实验'), 'no match empty state');
    eq(await page.locator('#labList .lab-item').count(), 0, 'no items while no match');
    await page.getByRole('button', { name: '清空搜索' }).click();
    await page.waitForTimeout(120);
    eq(await page.locator('#labList .lab-item').count(), 9, 'items after clearing search');
    eq(await page.inputValue('#searchInput'), '', 'search input cleared');
    eq(await page.locator('#subjectBar .subject-chip[data-subject="all"]').getAttribute('aria-pressed'), 'true', 'clearing search also shows all built-ins');
    await page.fill('#searchInput', '酵母');
    await page.waitForTimeout(100);
    eq(await page.locator('#labList .lab-item').count(), 1, 'match by keyword');
    await page.fill('#searchInput', '');
    await page.keyboard.press('Escape');
    await waitFor(async () => !(await state()).drawerOpen, 2000, 'drawer closed');
    await page.waitForSelector('#drawer', { state: 'hidden' });
    eq(await page.evaluate(() => document.activeElement && document.activeElement.id), 'btnLibrary', 'focus restored to library button');
  });

  await test('学科筛选与分组：全部内置 / 生物标签 / 主学科分组标题 / 组内搜索', async () => {
    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    await page.click('#subjectBar .subject-chip[data-subject="all"]');
    await page.waitForTimeout(140);
    eq(await page.locator('#labList .lab-item').count(), 9, 'all chip keeps demo + 8 built-ins');
    eq(await page.locator('#labList .lab-group').count(), 3, 'grouped by primary subject (物理/化学/生物)');
    const heads = (await page.locator('#labList .lab-group-name').allTextContents()).map((t) => t.trim());
    eq(heads.join(','), '物理,化学,生物', 'subject group order');
    check((await page.locator('#labList .lab-group[data-subject="physics"]').textContent()).includes('2 个内置'), 'physics group holds the 2 cross-listed sims');
    check((await page.locator('#labList .lab-group[data-subject="chemistry"]').textContent()).includes('2 个内置'), 'chemistry group holds molecule polarity + pH');
    check((await page.locator('#labList .lab-group[data-subject="biology"]').textContent()).includes('4 个内置'), 'biology primary group has 4 core sims');

    await page.click('#subjectBar .subject-chip[data-subject="biology"]');
    await page.waitForTimeout(140);
    eq(await page.locator('#labList .lab-group').count(), 1, 'biology filter shows one group header');
    check((await page.locator('#labList .lab-group').textContent()).includes('8 个内置'), 'biology filter covers all 8 tagged sims');
    const tiles = await page.locator('#labList .lab-item .lab-tile.is-subject').allTextContents();
    check(tiles.length === 8 && tiles.every((t) => t === '生'), 'biology built-ins display with 生 tile under the biology filter');
    const metas = await page.locator('#labList .lab-item .lab-meta').allTextContents();
    check(metas.filter((t) => t.startsWith('PhET 内置 · 生物')).length === 8, 'meta shows PhET 内置 · 生物 for all 8 in biology view');

    await page.fill('#searchInput', '膜转运');
    await page.waitForTimeout(140);
    eq(await page.locator('#labList .lab-item').count(), 1, 'search inside subject filter');
    eq(await page.locator('#labList .lab-item .lab-name').textContent(), '膜转运', 'membrane transport found');
    eq(await page.locator('#labCount').textContent(), '1 / 9', 'count reflects nested filter');
    await page.fill('#searchInput', '');
    await page.waitForTimeout(140);
    await page.keyboard.press('Escape');
    await waitFor(async () => !(await state()).drawerOpen, 2000, 'drawer closed');
  });

  await test('重命名：空名校验、取消、保存后标题/列表/快照同步', async () => {
    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    await page.click('#labList .lab-item [data-action="rename"]');
    await page.waitForSelector('.modal-layer');
    await page.fill('.modal input[type="text"]', '   ');
    await page.click('.modal button[type="submit"]');
    await page.waitForTimeout(100);
    eq(await page.locator('.modal-err').textContent(), '请输入实验名称。', 'empty name error');
    await page.fill('.modal input[type="text"]', '细胞呼吸（示范）');
    await page.click('.modal button[type="submit"]');
    await waitTitle('细胞呼吸（示范）');
    await waitFor(async () => (await page.locator('.modal-layer').count()) === 0, 2000, 'modal closed');
    check((await page.locator('#labList').textContent()).includes('细胞呼吸（示范）'), 'drawer list updated');
    const s = await state();
    eq(s.labs[0].name, '细胞呼吸（示范）', 'snapshot name updated');
    // cancel path leaves name untouched
    await page.click('#labList .lab-item [data-action="rename"]');
    await page.waitForSelector('.modal-layer');
    await page.fill('.modal input[type="text"]', '不应保存');
    await page.click('.modal-actions button:not(.primary)');
    await page.waitForTimeout(150);
    eq((await page.locator('#labTitle').textContent()), '细胞呼吸（示范）', 'cancel does not rename');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  });

  await test('导入单文件 HTML：自动选中、标题提取、可交互、重载可用', async () => {
    const res = await importPaths([path.join(FIX, 'simple.html')]);
    eq(res.imported.length, 1, 'imported count');
    eq(res.errors.length, 0, 'no import errors');
    eq(res.imported[0].name, '简单导入 · 计数实验', 'title from html');
    eq(res.imported[0].warnings.externalCount, 0, 'no external warning');
    eq(res.imported[0].warnings.relativeAssets, false, 'no relative warning');
    simpleId = res.imported[0].id;
    await waitTitle('简单导入 · 计数实验');
    await waitFrameReady(simpleId);
    const frame = await labFrame();
    eq(await frame.locator('#title').textContent(), '单文件计数实验', 'frame content');
    await frame.click('#btn');
    await frame.click('#btn');
    eq(await frame.locator('#count').textContent(), '2', 'interactive button works');
    eq(await frame.evaluate(() => localStorage.getItem('lab')), 'simple', 'localStorage works in lab');
    // reload via more menu
    await page.click('#btnMore');
    await page.waitForSelector('#popMore:not([hidden])');
    await page.click('#miReload');
    await page.waitForTimeout(700);
    const frameAfter = await labFrame();
    await waitFor(async () => (await frameAfter.locator('#count').textContent()) === '0', 4000, 'frame reloaded');
    eq(await page.evaluate(() => window.__labfloatState().frameReady), true, 'ready after reload');
    eq(await page.locator('#popMore').isHidden(), true, 'more popover closed after reload');
  });

  await test('外链自检：导入警示、顶部提示条、可关闭且不重复打扰', async () => {
    const res = await importPaths([path.join(FIX, 'external.html')]);
    eq(res.imported.length, 1, 'imported external lab');
    externalId = res.imported[0].id;
    eq(res.imported[0].warnings.externalCount, 2, 'external count');
    eq(res.imported[0].warnings.externalHosts.includes('fonts.example.com'), true, 'external host detected');
    await waitTitle('外链测试实验');
    await waitFor(async () => (await page.locator('.toast.is-visible').count()) > 0 && (await page.locator('.toast').textContent()).includes('外链'), 5000, 'warning toast');
    const toastText = await page.locator('.toast').textContent();
    check(toastText.includes('2 个外链资源') && toastText.includes('断网'), `warning toast content: ${toastText}`);
    eq(await page.locator('#noticeBar').isVisible(), true, 'notice bar visible');
    check((await page.locator('#noticeText').textContent()).includes('fonts.example.com'), 'notice mentions host');
    await page.click('#noticeClose');
    await page.waitForTimeout(100);
    eq(await page.locator('#noticeBar').isHidden(), true, 'notice dismissed');
    await page.click('#btnLabSwitch');
    await page.click(`#switchList .switch-item[data-id="${demoId}"]`);
    await waitTitle('细胞呼吸（示范）');
    await page.click('#btnLabSwitch');
    await page.click(`#switchList .switch-item[data-id="${externalId}"]`);
    await waitTitle('外链测试实验');
    eq(await page.locator('#noticeBar').isHidden(), true, 'dismissed notice stays hidden for the session');
  });

  await test('导入文件夹：复制资源、ES Module、图片、CSS、localStorage 隔离', async () => {
    const res = await importPaths([path.join(FIX, 'folder-lab')]);
    eq(res.imported.length, 1, 'imported folder');
    eq(res.errors.length, 0, 'no errors');
    folderId = res.imported[0].id;
    eq(res.imported[0].sourceType, 'folder', 'sourceType folder');
    eq(res.imported[0].name, '文件夹综合实验', 'folder title');
    await waitTitle('文件夹综合实验');
    await waitFrameReady(folderId);
    const frame = await labFrame();
    await waitFor(async () => (await frame.evaluate(() => window.__moduleValue)) === 42, 5000, 'ES module executed');
    eq(await frame.locator('#mod').textContent(), '模块值：42', 'module import from helper');
    eq(await frame.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(238, 247, 244)', 'external stylesheet applied');
    eq(await frame.evaluate(() => getComputedStyle(document.querySelector('h1')).color), 'rgb(11, 127, 112)', 'stylesheet heading color');
    eq(await frame.evaluate(() => document.getElementById('dot').naturalWidth), 28, 'svg image loaded');
    await frame.click('#inc');
    await frame.click('#inc');
    eq(await frame.locator('#out').textContent(), '2', 'counter works');
    eq(await frame.evaluate(() => localStorage.getItem('clicks')), '2', 'folder lab localStorage');
    eq(await frame.evaluate(() => localStorage.getItem('lab')), null, 'storage isolated per lab origin');
    eq(res.imported[0].warnings.externalCount, 0, 'no external warning for folder');
  });

  await test('导入 ZIP：识别子目录入口、忽略 macOS 垃圾文件、资源可用', async () => {
    const res = await importPaths([path.join(FIX, 'zip-lab.zip')]);
    eq(res.imported.length, 1, 'imported zip');
    eq(res.errors.length, 0, 'no zip errors');
    zipId = res.imported[0].id;
    eq(res.imported[0].sourceType, 'zip', 'sourceType zip');
    eq(res.imported[0].name, 'ZIP 压缩实验', 'zip title');
    await waitTitle('ZIP 压缩实验');
    await waitFrameReady(zipId);
    const frame = await labFrame();
    await frame.click('#zip-btn');
    eq(await frame.locator('#zip-out').textContent(), '已点击', 'zip lab script works');
    eq(await frame.evaluate(() => localStorage.getItem('zipLoaded')), 'yes', 'zip lab storage');
    const entry = path.join(DATA_DIR, 'library', zipId, 'index.html');
    check(fs.existsSync(entry), 'zip entry extracted to library root');
    check(!fs.existsSync(path.join(DATA_DIR, 'library', zipId, '__MACOSX')), 'macOS junk ignored');
  });

  await test('导入失败与边界：类型错误、缺入口、ZIP 路径穿越、混合批量', async () => {
    const before = (await state()).labs.length;
    const res = await importPaths([
      path.join(FIX, 'not-lab.txt'),
      path.join(FIX, 'folder-bad'),
      path.join(FIX, 'zip-no-entry.zip'),
      path.join(FIX, 'zip-slip.zip'),
    ]);
    eq(res.imported.length, 0, 'nothing imported');
    eq(res.errors.length, 4, 'four errors');
    const msgs = res.errors.map((e) => e.message).join(' | ');
    check(msgs.includes('仅支持'), `unsupported type message: ${msgs}`);
    check(msgs.includes('缺少 index.html'), `missing entry folder message: ${msgs}`);
    check(msgs.includes('未找到 index.html'), `missing entry zip message: ${msgs}`);
    check(msgs.includes('路径穿越'), `zip slip rejected: ${msgs}`);
    eq((await state()).labs.length, before, 'lab count unchanged on failure');
    check(!fs.existsSync(path.join(DATA_DIR, 'library', 'evil.txt')), 'no traversal file written to library');
    check(!fs.existsSync(path.join(DATA_DIR, 'evil.txt')), 'no traversal file written to data dir');
    check(!fs.existsSync(path.join(DATA_DIR, 'library', '..', 'evil.txt')), 'no traversal file written outside data dir');
    // Make sure a failed import did not leave temp staging folders
    const stray = fs.readdirSync(path.join(DATA_DIR, 'library')).filter((n) => n.startsWith('.tmp-'));
    eq(stray.length, 0, 'no staging leftovers');

    const mixed = await importPaths([path.join(FIX, 'simple-copy.html'), path.join(FIX, 'not-lab.txt')]);
    eq(mixed.imported.length, 1, 'mixed imported');
    eq(mixed.errors.length, 1, 'mixed errors');
    await waitTitle('简单导入 · 批量实验');
    await waitFor(async () => {
      const visible = page.locator('.toast.is-visible');
      if ((await visible.count()) === 0) return false;
      const text = await visible.textContent();
      return text.includes('已导入「简单导入 · 批量实验」') && text.includes('另有 1 个未导入');
    }, 4000, 'mixed import feedback combined in one toast');
  });

  await test('标题注入安全：HTML 实体标题按纯文本渲染，不执行脚本', async () => {
    const res = await importPaths([path.join(FIX, 'xss.html')]);
    eq(res.imported.length, 1, 'imported xss fixture');
    const injected = res.imported[0].id;
    const expected = '<img src=x onerror=window.__xss=1>实验';
    eq(res.imported[0].name, expected, 'decoded title');
    await waitTitle(expected);
    eq(await page.evaluate(() => window.__xss === undefined), true, 'no script execution in host');
    eq(await page.locator('#labTitle img').count(), 0, 'no element injected into title');
    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    eq(await page.locator('#labList .lab-item img').count(), 0, 'no element injected into drawer');
    check((await page.locator('#labList').textContent()).includes(expected), 'title displayed as text');
    await page.click(`#labList .lab-item[data-id="${injected}"]`);
    await page.waitForTimeout(300);
    eq(await page.locator('.modal-layer').count(), 0, 'no modal leftover');
    // remove the xss lab while it is current through the drawer
    await page.click('#btnLabSwitch');
    await page.click(`#switchList .switch-item[data-id="${demoId}"]`);
    await waitTitle('细胞呼吸（示范）');
    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    await page.click(`#labList .lab-item[data-id="${injected}"] [data-action="remove"]`);
    await page.waitForSelector('.modal-layer');
    await page.click('.modal .btn.danger');
    await waitFor(async () => (await state()).labs.every((l) => l.id !== injected), 3000, 'xss lab removed');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  });

  await test('切换实验与重命名：标题菜单切换、缩放重置、抽屉切换', async () => {
    await page.evaluate(() => window.labfloat.setZoom(1.3));
    await waitFor(async () => (await state()).zoom === 1.3, 2000, 'zoom set 1.3 before switch');
    await page.click('#btnLabSwitch');
    await page.waitForSelector('#popSwitch:not([hidden])');
    check((await page.locator('#switchList').textContent()).includes('文件夹综合实验'), 'switch list contains labs');
    await page.click(`#switchList .switch-item[data-id="${folderId}"]`);
    await waitTitle('文件夹综合实验');
    eq((await state()).zoom, 1, 'zoom reset after lab switch');
    eq(await page.locator('#popSwitch').isHidden(), true, 'switch popover closed');
    await waitFrameReady(folderId);
    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    await page.click(`#labList .lab-item[data-id="${demoId}"]`);
    await waitTitle('细胞呼吸（示范）');
    await waitFor(async () => !(await state()).drawerOpen, 2500, 'drawer closed after selection');
    await waitFrameReady(demoId);
    // persistence: leave state with demo + compact + zoom 1.2 + opacities
    await openSizePreset('compact');
    await page.evaluate(() => window.labfloat.setZoom(1.2));
    await waitFor(async () => (await state()).zoom === 1.2, 2000, 'zoom 1.2');
  });

  await test('移除实验：取消保留、确认删除副本、原文件不动、当前项自动切换', async () => {
    const originalFolder = path.join(FIX, 'folder-lab', 'index.html');
    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    await page.click(`#labList .lab-item[data-id="${folderId}"] [data-action="remove"]`);
    await page.waitForSelector('.modal-layer');
    await page.click('.modal .modal-actions .btn:not(.danger)');
    await page.waitForTimeout(160);
    check((await state()).labs.some((l) => l.id === folderId), 'cancel keeps lab');
    // select folder lab then remove it as current
    await page.click(`#labList .lab-item[data-id="${folderId}"]`);
    await waitTitle('文件夹综合实验');
    await page.waitForTimeout(350);
    if (!(await state()).drawerOpen) {
      await page.click('#btnLibrary');
      await page.waitForSelector('#drawer.is-open');
    }
    await page.click(`#labList .lab-item[data-id="${folderId}"] [data-action="remove"]`);
    await page.waitForSelector('.modal-layer');
    check((await page.locator('.modal').textContent()).includes('不会影响'), 'remove modal explains copy only');
    await page.click('.modal .btn.danger');
    await waitFor(async () => !(await state()).labs.some((l) => l.id === folderId), 3000, 'folder lab removed');
    check(fs.existsSync(originalFolder), 'original folder source untouched');
    check(!fs.existsSync(path.join(DATA_DIR, 'library', folderId)), 'library copy deleted');
    await waitFor(async () => (await page.locator('#labTitle').textContent()) !== '文件夹综合实验', 3000, 'current lab switched after removing current');
    const s = await state();
    check(s.currentLabId && s.currentLabId !== folderId, 'new current selected');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
  });

  await test('设置开关：置顶、快捷键、贴边自动隐藏、开机自启（开发模式禁用提示）', async () => {
    await page.click('#btnMore');
    await page.waitForSelector('#popMore:not([hidden])');
    eq(await page.locator('#toggleTopmost').isChecked(), true, 'topmost switch starts checked');
    await page.locator('#popMore label:has(#toggleTopmost)').click();
    await waitFor(async () => (await winInfo()).top === false, 2500, 'topmost turned off');
    await page.locator('#popMore label:has(#toggleTopmost)').click();
    await waitFor(async () => (await winInfo()).top === true, 2500, 'topmost turned back on');
    eq(await page.locator('#toggleHotkey').isChecked(), true, 'hotkey switch starts checked');
    await page.locator('#popMore label:has(#toggleHotkey)').click();
    await waitFor(async () => (await winInfo()).hotkey === false, 2500, 'hotkey unregistered');
    await page.locator('#popMore label:has(#toggleHotkey)').click();
    await waitFor(async () => (await winInfo()).hotkey === true, 2500, 'hotkey re-registered');
    eq(await page.locator('#hotkeyNote').isHidden(), true, 'no hotkey warning shown');
    // V1.1: auto hide toggle (panel mode never peeks, so this stays deterministic without OS cursor input)
    eq(await page.locator('#toggleAutoHide').isChecked(), false, 'autoHide starts off');
    await page.locator('#popMore label:has(#toggleAutoHide)').click();
    await waitFor(async () => (await snap()).autoHide === true, 2500, 'autoHide turned on');
    eq((await snap()).peeking, false, 'no peeking while panel is open');
    await page.locator('#popMore label:has(#toggleAutoHide)').click();
    await waitFor(async () => (await snap()).autoHide === false, 2500, 'autoHide turned off');
    // V1.1: auto start is intentionally unavailable in dev builds (no registry writes from tests)
    eq(await page.locator('#toggleAutoStart').isDisabled(), true, 'autoStart switch disabled in dev');
    eq(await page.locator('#autoStartNote').isVisible(), true, 'autoStart note visible in dev');
    const devRes = await page.evaluate(() => window.labfloat.setAutoStart(true));
    eq(devRes.ok, false, 'setAutoStart rejected in dev');
    eq(devRes.supported, false, 'autoStart reports unsupported in dev');
    check(devRes.error.includes('打包'), 'autoStart error explains packaged-only');
    eq(await page.locator('#toggleAutoStart').isChecked(), false, 'autoStart still unchecked in dev');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
  });

  await test('切换学科：补全物理内置链接、保留生物链接、抽屉 chips 联动、补全缺失', async () => {
    await page.click('#btnMore');
    await page.waitForSelector('#popMore:not([hidden])');
    eq(await page.locator('#miSubjectLabel').textContent(), '生物', 'more menu shows current subject');
    await page.click('#miSubject');
    await page.waitForSelector('.modal.subject-modal');
    eq(await page.locator('.subject-modal h3').textContent(), '切换任教学科', 'switch modal title');
    // cancel path keeps the current subject
    await page.click('.subject-option[data-subject="physics"]');
    await page.waitForTimeout(100);
    await page.click('.subject-modal .modal-actions .btn:not(.primary)');
    await waitFor(async () => (await page.locator('.modal.subject-modal').count()) === 0, 2000, 'switch modal cancelled');
    eq((await state()).subject, 'biology', 'cancel keeps subject');

    await page.click('#btnMore');
    await page.waitForSelector('#popMore:not([hidden])');
    await page.click('#miSubject');
    await page.waitForSelector('.modal.subject-modal');
    await page.click('.subject-option[data-subject="physics"]');
    await page.waitForTimeout(100);
    eq(await page.locator('.subject-modal .modal-actions .btn.primary').textContent(), '确认切换', 'switch confirm label');
    await page.click('.subject-modal .modal-actions .btn.primary');
    await waitFor(async () => (await state()).subject === 'physics' && (await page.locator('.modal.subject-modal').count()) === 0, 4000, 'subject switched to physics');
    const s = await state();
    eq(s.subjectFilter, 'physics', 'filter follows switched subject');
    eq(s.phetImportedSubjects.slice().sort().join(','), 'biology,physics', 'both seeded subjects recorded');
    const byId = new Map(s.labs.map((l) => [l.id, l]));
    const catalog = require('../assets/phet-sims.json');
    const physicsSims = catalog.simulations.filter((sim) => sim.subjects.includes('physics'));
    check(physicsSims.every((sim) => byId.has(`phet-${sim.slug}`)), 'all 56 physics-tagged PhET sims imported');
    check(byId.has('phet-membrane-transport'), 'biology built-ins kept after switching');
    const phetCount = s.labs.filter((l) => l.builtin === 'phet').length;
    const localCount = s.labs.length - phetCount;
    eq(phetCount, 62, '8 biology + 56 physics with 2 overlap = 62 unique built-ins');

    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    const chipKeys = await page.locator('#subjectBar .subject-chip').evaluateAll((els) => els.map((e) => e.dataset.subject));
    eq(chipKeys.join(','), 'all,physics,biology', 'chips include both seeded subjects');
    eq(await page.locator('#labList .lab-item').count(), localCount + 56, 'physics filter: local labs + 56 physics-tagged built-ins');
    await page.click('#subjectBar .subject-chip[data-subject="all"]');
    await page.waitForTimeout(160);
    eq(await page.locator('#labList .lab-item').count(), localCount + 62, 'all: local labs + 62 built-ins');
    const heads = (await page.locator('#labList .lab-group-name').allTextContents()).map((t) => t.trim());
    eq(heads.join(','), '物理,化学,生物,数学,地球科学', 'all five primary subject groups present for physics-tagged built-ins');
    await page.keyboard.press('Escape');
    await waitFor(async () => !(await state()).drawerOpen, 2000, 'drawer closed');
    await page.waitForTimeout(200);

    // Remove one physics built-in and restore it from More → 补全 current subject
    const rm = await page.evaluate(() => window.labfloat.removeLab('phet-friction'));
    eq(rm.ok, true, 'physics built-in removed');
    await waitFor(async () => !(await state()).labs.some((l) => l.id === 'phet-friction'), 3000, 'friction removed');
    await page.click('#btnMore');
    await page.waitForSelector('#popMore:not([hidden])');
    check((await page.locator('#miImportPhetLabel').textContent()).includes('物理'), 'restore menu label names current subject');
    await page.click('#miImportPhet');
    await waitFor(async () => (await state()).labs.some((l) => l.id === 'phet-friction'), 3000, 'friction restored');
    await waitFor(async () => {
      const t = page.locator('.toast.is-visible');
      return (await t.count()) > 0 && (await t.textContent()).includes('已为「物理」补全 1 个');
    }, 3000, 'restore toast');
    // Back to all so later tests see the full library.
    eq((await state()).subject, 'physics', 'subject stays physics');
    const totalAfter = (await state()).labs.filter((l) => l.builtin === 'phet').length;
    eq(totalAfter, 62, 'restored back to 62 built-ins');
  });

  let remoteServer = null;
  let remoteUrl = '';
  let remotePort = 0;
  let urlLabId = null;

  await test('在线网址实验：弹窗校验、添加后加载本地 HTTP 页面、沙箱隔离与提示条', async () => {
    remoteServer = http.createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!DOCTYPE html><html><head><meta charset="utf-8"><title>在线虚拟实验</title></head><body><h1 id="remote-title">在线实验内容</h1><p id="remote-store"></p><script>window.__remoteRan=true;try{localStorage.setItem("k","ok");document.getElementById("remote-store").textContent="store:"+localStorage.getItem("k");}catch(e){document.getElementById("remote-store").textContent="store:blocked";}</script></body></html>');
    });
    await new Promise((resolve) => remoteServer.listen(0, '127.0.0.1', resolve));
    remotePort = remoteServer.address().port;
    remoteUrl = `http://127.0.0.1:${remotePort}/lab.html`;

    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    await page.click('#btnAddUrl');
    await page.waitForSelector('.modal-layer');
    check((await page.locator('.modal').textContent()).includes('添加在线实验'), 'url modal title');
    await page.waitForTimeout(320);
    await page.screenshot({ path: path.join(SHOTS, 'modal-add-url.png') });
    await page.click('.modal .btn.primary');
    await waitFor(async () => (await page.locator('.modal-err').textContent()).includes('请输入实验网址'), 2000, 'empty url error');
    const input = page.locator('.modal input[type="text"]');
    await input.fill('javascript:alert(1)');
    await page.click('.modal .btn.primary');
    await waitFor(async () => (await page.locator('.modal-err').textContent()).includes('仅支持 http'), 2000, 'protocol rejected');
    await input.fill(remoteUrl);
    await page.click('.modal .btn.primary');
    await waitFor(async () => (await page.locator('.modal-layer').count()) === 0, 3000, 'url modal closed');
    await waitFor(async () => !(await state()).drawerOpen, 3000, 'drawer closed after adding url lab');

    const s1 = await state();
    urlLabId = s1.currentLabId;
    const lab = s1.labs.find((l) => l.id === urlLabId);
    check(lab && lab.sourceType === 'url', 'url lab added');
    eq(lab.url, remoteUrl, 'url stored');
    eq(lab.name, `127.0.0.1:${remotePort}`, 'default name is host');
    eq(await page.locator('#labTitle').textContent(), `127.0.0.1:${remotePort}`, 'title shows host');
    await waitFor(async () => {
      const st = await state();
      return st.frameReady && st.frameSrc && st.frameSrc.startsWith(`http://127.0.0.1:${remotePort}/`);
    }, 10000, 'remote frame ready');
    const rf = page.frames().find((f) => f.url().startsWith(`http://127.0.0.1:${remotePort}/`));
    check(!!rf, 'remote frame exists');
    await waitFor(async () => (await rf.locator('#remote-title').textContent()) === '在线实验内容', 5000, 'remote content rendered');
    eq(await rf.evaluate(() => window.__remoteRan), true, 'remote script ran');
    eq(await rf.evaluate(() => localStorage.getItem('k')), 'ok', 'remote origin storage works inside sandbox');
    eq(await rf.evaluate(() => { try { window.parent.document; return 'leak'; } catch (e) { return 'blocked'; } }), 'blocked', 'remote frame cannot touch parent DOM');
    eq(await rf.evaluate(() => typeof window.require), 'undefined', 'no node integration in remote frame');
    await waitFor(async () => page.locator('#noticeBar').isVisible(), 2500, 'online notice visible');
    check((await page.locator('#noticeBar').textContent()).includes('在线实验：需要联网'), 'online notice text');

    // reload through the real more-menu item
    await page.click('#btnMore');
    await page.waitForSelector('#popMore:not([hidden])');
    await page.click('#miReload');
    await waitFor(async () => {
      const st = await state();
      const f = page.frames().find((fr) => fr.url().startsWith(`http://127.0.0.1:${remotePort}/`));
      return st.frameReady && !!f && f !== rf;
    }, 10000, 'remote frame recreated on reload');
    await page.waitForTimeout(300);
    const rf2 = page.frames().find((f) => f.url().startsWith(`http://127.0.0.1:${remotePort}/`));
    await waitFor(async () => (await rf2.locator('#remote-title').textContent()) === '在线实验内容', 6000, 'remote content after reload');
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, 'online-lab.png') });

    // drawer marks the item as online
    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    const drawerText = await page.locator('#labList').textContent();
    check(drawerText.includes(`在线 · 127.0.0.1:${remotePort}`), 'drawer shows online source and host');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(260);
  });

  await test('实验包：在线实验导出 .labpack 并还原为在线实验（保留名称与网址）', async () => {
    const packDir = path.join(TMP, 'packs');
    fs.mkdirSync(packDir, { recursive: true });
    const packPath = path.join(packDir, 'online.labpack');
    await page.evaluate((id) => window.labfloat.renameLab(id, '在线呼吸实验'), urlLabId);
    await waitFor(async () => (await page.locator('#labTitle').textContent()) === '在线呼吸实验', 2500, 'url lab renamed');
    await app.evaluate(({ dialog }, p) => {
      if (!globalThis.__origSaveDialog) globalThis.__origSaveDialog = dialog.showSaveDialog.bind(dialog);
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: p });
    }, packPath);
    const exp = await page.evaluate(() => window.labfloat.exportPack());
    eq(exp.ok, true, 'exportPack ok');
    eq(exp.path, packPath, 'export path');
    check(fs.existsSync(packPath), 'pack file written');
    const zip = new AdmZip(packPath);
    const manifest = JSON.parse(zip.readAsText('labpack.json'));
    eq(manifest.kind, 'labfloat-labpack', 'manifest kind');
    eq(manifest.version, 1, 'manifest version');
    eq(manifest.name, '在线呼吸实验', 'manifest name');
    eq(manifest.url, remoteUrl, 'manifest url');
    eq(manifest.entry, '', 'url pack has empty entry');

    const rm = await page.evaluate((id) => window.labfloat.removeLab(id), urlLabId);
    eq(rm.ok, true, 'url lab removed');
    await waitFor(async () => !(await state()).labs.some((l) => l.id === urlLabId), 3000, 'url lab gone');
    const imp = await importPaths([packPath]);
    eq(imp.imported.length, 1, 'url pack imported');
    eq(imp.imported[0].sourceType, 'url', 'url pack restores an online lab');
    eq(imp.imported[0].name, '在线呼吸实验', 'url pack keeps name');
    eq(imp.imported[0].url, remoteUrl, 'url pack keeps url');
    urlLabId = imp.imported[0].id;
    await waitFor(async () => {
      const st = await state();
      return st.currentLabId === urlLabId && st.frameReady && !!st.frameSrc && st.frameSrc.startsWith(`http://127.0.0.1:${remotePort}/`);
    }, 10000, 'restored url lab loads');
  });

  await test('实验包：本地实验导出 zip 结构、移除后经“导入实验包”还原、名称与内容保留', async () => {
    const packDir = path.join(TMP, 'packs');
    const packPath = path.join(packDir, 'local.labpack');
    await page.evaluate((id) => window.labfloat.openLab(id), simpleId);
    await waitFor(async () => (await state()).currentLabId === simpleId, 2500, 'simple lab selected');
    await waitFrameReady(simpleId);
    const origFrame = page.frames().find((f) => f.url().startsWith(`lab://${simpleId}/`));
    check(!!origFrame, 'original simple frame exists');
    await origFrame.evaluate(() => localStorage.setItem('orig-key', 'only-original'));
    await page.evaluate((id) => window.labfloat.renameLab(id, '打包导出实验'), simpleId);
    await waitFor(async () => (await page.locator('#labTitle').textContent()) === '打包导出实验', 2500, 'simple lab renamed');
    await app.evaluate(({ dialog }, p) => {
      if (!globalThis.__origSaveDialog) globalThis.__origSaveDialog = dialog.showSaveDialog.bind(dialog);
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: p });
    }, packPath);

    await page.click('#btnMore');
    await page.waitForSelector('#popMore:not([hidden])');
    await page.click('#miExport');
    await waitFor(async () => fs.existsSync(packPath), 5000, 'local pack written via menu');
    await waitFor(async () => {
      const visible = page.locator('.toast.is-visible');
      if ((await visible.count()) === 0) return false;
      const t = await visible.textContent();
      return t.includes('已导出实验包') && t.includes('local.labpack');
    }, 4000, 'export success toast');

    const zip = new AdmZip(packPath);
    const names = zip.getEntries().map((e) => e.entryName);
    eq(names.includes('labpack.json'), true, 'manifest present');
    eq(names.includes('content/index.html'), true, 'content entry present');
    check(names.every((n) => n === 'labpack.json' || n.startsWith('content/')), `no unexpected pack entries: ${names.join(',')}`);
    const manifest = JSON.parse(zip.readAsText('labpack.json'));
    eq(manifest.kind, 'labfloat-labpack', 'manifest kind');
    eq(manifest.name, '打包导出实验', 'manifest name');
    eq(manifest.entry, 'index.html', 'manifest entry');
    check(zip.readAsText('content/index.html').includes('单文件计数实验'), 'content html matches source');

    const rm = await page.evaluate((id) => window.labfloat.removeLab(id), simpleId);
    eq(rm.ok, true, 'source lab removed');
    await waitFor(async () => !(await state()).labs.some((l) => l.id === simpleId), 3000, 'source lab gone');

    // import through the real file dialog IPC path (dialog stubbed in the main process)
    await app.evaluate(({ dialog }, p) => {
      if (!globalThis.__origOpenDialog) globalThis.__origOpenDialog = dialog.showOpenDialog.bind(dialog);
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
    }, packPath);
    const res = await page.evaluate(() => window.labfloat.importDialog('zip'));
    eq(res.imported.length, 1, 'pack imported via dialog');
    const imported = res.imported[0];
    eq(imported.sourceType, 'pack', 'sourceType pack');
    eq(imported.name, '打包导出实验', 'name preserved from manifest');
    await waitFor(async () => {
      const st = await state();
      return st.currentLabId === imported.id && st.frameReady;
    }, 10000, 'pack lab frame ready');
    const pf = page.frames().find((f) => f.url().startsWith(`lab://${imported.id}/`));
    check(!!pf, 'pack lab frame exists');
    check((await pf.locator('#title').textContent()).includes('单文件计数实验'), 'pack lab content renders');
    eq(await pf.evaluate(() => localStorage.getItem('orig-key')), null, 'pack lab origin is isolated from the source lab');
    eq(await pf.evaluate(() => localStorage.getItem('lab')), 'simple', 'pack lab page script ran under its own origin');
    await pf.click('#btn');
    eq(await pf.locator('#count').textContent(), '1', 'pack lab remains interactive');
    check(fs.existsSync(path.join(DATA_DIR, 'library', imported.id, 'index.html')), 'pack copied into library');
    await page.screenshot({ path: path.join(SHOTS, 'pack-imported.png') });
  });

  await test('实验包安全：路径穿越清单、缺少清单、非实验包均被拒绝且不写入外部', async () => {
    const packDir = path.join(FIX, 'packs');
    fs.mkdirSync(packDir, { recursive: true });
    const evilEntry = new AdmZip();
    evilEntry.addFile('labpack.json', Buffer.from(JSON.stringify({ kind: 'labfloat-labpack', version: 1, name: '恶意实验包', entry: '../evil.html' }), 'utf8'));
    evilEntry.addFile('content/index.html', Buffer.from('<h1>evil</h1>', 'utf8'));
    const evilPath = path.join(packDir, 'evil-entry.labpack');
    evilEntry.writeZip(evilPath);
    const evilVersion = new AdmZip();
    evilVersion.addFile('labpack.json', Buffer.from(JSON.stringify({ kind: 'labfloat-labpack', version: 99, name: '未来版本', entry: 'index.html' }), 'utf8'));
    evilVersion.addFile('content/index.html', Buffer.from('<h1>v</h1>', 'utf8'));
    const evilVersionPath = path.join(packDir, 'evil-version.labpack');
    evilVersion.writeZip(evilVersionPath);
    const noManifest = new AdmZip();
    noManifest.addFile('index.html', Buffer.from('<h1>no manifest</h1>', 'utf8'));
    const noManifestPath = path.join(packDir, 'no-manifest.labpack');
    noManifest.writeZip(noManifestPath);

    const beforeCount = (await state()).labs.length;
    const res = await importPaths([evilPath, evilVersionPath, noManifestPath]);
    eq(res.imported.length, 0, 'no malicious pack imported');
    eq(res.errors.length, 3, 'three errors reported');
    check(res.errors[0].message.includes('入口路径非法'), `traversal entry rejected: ${res.errors[0].message}`);
    check(res.errors[1].message.includes('不支持的实验包版本'), `future version rejected: ${res.errors[1].message}`);
    check(res.errors[2].message.includes('不是有效的 LabFloat 实验包'), `missing manifest rejected: ${res.errors[2].message}`);
    eq((await state()).labs.length, beforeCount, 'library unchanged after rejected packs');
    check(!fs.existsSync(path.join(DATA_DIR, 'library', 'evil.html')), 'no traversal file written into library root');
    check(!fs.existsSync(path.join(DATA_DIR, 'evil.html')), 'no traversal file written into data dir');
    // restore: demo lab as current and compact panel for the remaining tests
    await page.evaluate((id) => window.labfloat.openLab(id), demoId);
    await waitTitle('细胞呼吸（示范）');
    await waitFor(async () => (await state()).currentLabId === demoId, 3000, 'demo current again');
    await openSizePreset('compact');
    await waitFor(async () => (await state()).panelBounds.width === 720 && (await state()).panelBounds.height === 480, 3000, 'compact panel restored');
  });

  await test('收起：图标回到面板右上角原位、窗口缩为 76×76、再次展开锚定一致', async () => {
    const before = await state();
    eq(before.mode, 'panel', 'panel mode before collapse');
    await page.click('#btnCollapse');
    await waitMode('icon');
    const collapsed = await state();
    eq(collapsed.iconPos.x, before.panelBounds.x + before.panelBounds.width - 56, 'icon x = panel right - 56');
    eq(collapsed.iconPos.y, before.panelBounds.y, 'icon y = panel top');
    const wb = await winBounds();
    eq(wb.width, 76, 'icon window width after collapse');
    eq(wb.height, 76, 'icon window height after collapse');
    eq(wb.x, collapsed.iconPos.x - 10, 'icon outer x');
    eq(wb.y, collapsed.iconPos.y - 10, 'icon outer y');
    const b = await page.locator('#ball').boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await waitMode('panel');
    const expanded = await state();
    eq(expanded.panelBounds.width, 720, 'remembered compact width');
    eq(expanded.panelBounds.height, 480, 'remembered compact height');
    check(expanded.panelBounds.x + expanded.panelBounds.width === collapsed.iconPos.x + 56 || expanded.panelBounds.x === workArea.x, 'expanded anchored or clamped to work area left');
  });

  await test('触控/手写笔路径：pointerType=touch 坐标驱动拖动与八向缩放', async () => {
    await page.click('#btnCollapse');
    await waitMode('icon');
    await sleep(120);
    await page.evaluate(() => {
      const lf = window.labfloat;
      lf.dragStart('icon', { offsetX: 28, offsetY: 28 }, 'touch');
      lf.dragMove({ x: 360, y: 240 });
    });
    await sleep(180);
    let wbNow = await winBounds();
    eq(wbNow.x, 322, 'touch drag window x follows pointer (360-28-10)');
    eq(wbNow.y, 202, 'touch drag window y follows pointer (240-28-10)');
    await page.evaluate(() => window.labfloat.dragMove({ x: 420, y: 280 }));
    await sleep(150);
    await page.evaluate(() => window.labfloat.dragEnd());
    await sleep(200);
    const s1 = await state();
    eq(s1.mode, 'icon', 'still icon after touch drag end');
    eq(s1.iconPos.x, 392, 'touch drag icon x');
    eq(s1.iconPos.y, 252, 'touch drag icon y');
    await page.evaluate(() => window.labfloat.expand());
    await waitMode('panel');
    await sleep(280);
    const before = await state();
    eq(before.panelBounds.width, 720, 'last compact width used');
    eq(before.panelBounds.height, 480, 'last compact height used');
    eq(before.panelBounds.x, 0, 'anchored panel clamped left');
    eq(before.panelBounds.y, 252, 'anchored panel y = icon y');
    await page.evaluate(() => {
      window.labfloat.resizeStart('se', 'touch', { x: 1000, y: 1000 });
      window.labfloat.resizeMove({ x: 1060, y: 1040 });
    });
    await sleep(180);
    await page.evaluate(() => window.labfloat.resizeEnd());
    await sleep(220);
    const s2 = await state();
    eq(s2.panelBounds.x, before.panelBounds.x, 'touch SE keeps x');
    eq(s2.panelBounds.y, before.panelBounds.y, 'touch SE keeps y');
    eq(s2.panelBounds.width, 780, 'touch SE width +60');
    eq(s2.panelBounds.height, 520, 'touch SE height +40');
    eq(s2.presetId, 'custom', 'touch resize marks custom preset');
    const right2 = s2.panelBounds.x + s2.panelBounds.width;
    const bottom2 = s2.panelBounds.y + s2.panelBounds.height;
    await page.evaluate(() => {
      window.labfloat.resizeStart('nw', 'touch', { x: 500, y: 500 });
      window.labfloat.resizeMove({ x: 530, y: 520 });
    });
    await sleep(180);
    await page.evaluate(() => window.labfloat.resizeEnd());
    await sleep(220);
    const s3 = await state();
    eq(s3.panelBounds.x, s2.panelBounds.x + 30, 'touch NW moves x +30');
    eq(s3.panelBounds.y, s2.panelBounds.y + 20, 'touch NW moves y +20');
    eq(s3.panelBounds.x + s3.panelBounds.width, right2, 'touch NW keeps right edge');
    eq(s3.panelBounds.y + s3.panelBounds.height, bottom2, 'touch NW keeps bottom edge');
    eq(s3.panelBounds.width, 750, 'touch NW width -30');
    eq(s3.panelBounds.height, 500, 'touch NW height -20');
    await openSizePreset('compact');
    await waitFor(async () => (await state()).panelBounds.width === 720, 3000, 'compact restored after touch test');
  });

  await test('清空实验库：空状态引导出现', async () => {
    const s0 = await state();
    await page.evaluate(async (ids) => { for (const id of ids) await window.labfloat.removeLab(id); }, s0.labs.map((l) => l.id));
    await waitFor(async () => (await state()).labs.length === 0, 20000, 'all labs removed');
    await waitFor(async () => page.locator('#emptyState').isVisible(), 3000, 'empty state shown');
    const text = await page.locator('#emptyState').textContent();
    check(text.includes('把虚拟实验室放到课件上层'), 'empty state title');
    eq(await page.locator('#labTitle').textContent(), '实验库为空', 'title in empty state');
    eq(await page.locator('#labFrame').getAttribute('src'), null, 'frame unloaded when library empty');
    await page.screenshot({ path: path.join(SHOTS, 'empty-state.png') });
  });

  await test('无未捕获的页面脚本错误', async () => {
    eq(consoleErrors.length, 0, `console errors: ${consoleErrors.join(' ; ')}`);
  });

  // Persistence across restart: quit, relaunch with the same data dir
  await app.close();
  await sleep(500);

  // Fresh second run with a clean data dir for persistence checks.
  // Pre-seed only the subject so the app skips onboarding and seeds that subject's built-ins on init.
  const DATA2 = path.join(TMP, 'data-persist');
  fs.rmSync(DATA2, { recursive: true, force: true });
  fs.mkdirSync(DATA2, { recursive: true });
  fs.writeFileSync(path.join(DATA2, 'state.json'), JSON.stringify({ subject: 'biology' }), 'utf8');
  let persistedIcon = null;
  await launch(DATA2);
  await test('持久化：首次启动落盘后重启恢复实验库、位置、尺寸、缩放、透明度', async () => {
    let s = await state();
    eq(s.mode, 'icon', 'restart starts collapsed');
    eq(s.labs.length, 9, 'demo + 8 biology built-ins, demo seeded once');
    eq(s.labs[0].sourceType, 'demo', 'demo present');
    eq(s.subject, 'biology', 'subject persisted');
    eq(s.labs.filter((l) => l.builtin === 'phet').length, 8, 'biology built-ins reseeded on init');
    const id = s.labs[0].id;
    // expand, set state
    const b = await page.locator('#ball').boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await waitMode('panel');
    await waitFrameReady(id);
    await openSizePreset('compact');
    await page.evaluate(() => window.labfloat.setZoom(1.2));
    await waitFor(async () => (await state()).zoom === 1.2, 2500, 'zoom 1.2');
    await page.click('#btnOpacity');
    await page.locator('#iconOpacity').evaluate((el) => { el.value = '50'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.locator('#panelOpacity').evaluate((el) => { el.value = '85'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.click('#btnMore');
    await page.waitForSelector('#popMore:not([hidden])');
    await page.locator('#popMore label:has(#toggleAutoHide)').click();
    await waitFor(async () => (await state()).autoHide === true, 2500, 'autoHide enabled before quit');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    await page.keyboard.press('Escape');
    await waitMode('icon');
    await page.waitForTimeout(250);
    s = await state();
    eq(s.mode, 'icon', 'collapsed before quit');
    persistedIcon = { x: s.iconPos.x, y: s.iconPos.y };
    eq(s.panelBounds.width, 720, 'compact before quit');
    await sleep(400);
    await app.close();
    await sleep(600);
    await launch(DATA2);
    const s2 = await state();
    eq(s2.mode, 'icon', 'relaunch icon mode');
    eq(s2.labs.length, 9, 'labs persisted: demo + 8 built-ins');
    eq(s2.phetImportedSubjects.join(','), 'biology', 'seeded subject flag persisted');
    eq(s2.currentLabId, id, 'current lab persisted');
    eq(s2.iconPos.x, persistedIcon.x, 'icon x persisted');
    eq(s2.iconPos.y, persistedIcon.y, 'icon y persisted');
    eq(s2.panelBounds.width, 720, 'panel width persisted');
    eq(s2.panelBounds.height, 480, 'panel height persisted');
    near(s2.iconOpacity, 0.5, 0.001, 'icon opacity persisted');
    near(s2.panelOpacity, 0.85, 0.001, 'panel opacity persisted');
    eq(s2.zoom, 1.2, 'zoom persisted');
    eq(s2.autoHide, true, 'autoHide persisted');
    eq(s2.peeking, false, 'floating icon (not docked) does not peek after relaunch');
    eq(s2.autoStart, false, 'autoStart stays off in dev (no registry writes)');
    const b2 = await page.locator('#ball').boundingBox();
    await page.mouse.click(b2.x + b2.width / 2, b2.y + b2.height / 2);
    await waitMode('panel');
    const s3 = await state();
    eq(s3.panelBounds.width, 720, 'expanded with remembered width');
    eq(s3.panelBounds.height, 480, 'expanded with remembered height');
    eq(await page.locator('#zoomChip').textContent(), '120%', 'zoom chip after relaunch');
    await waitFrameReady(id);
    const fr = await labFrame();
    eq(await fr.evaluate(() => window.__demoState.mode), 'aerobic', 'demo functional after restart');
  });

  if (remoteServer) { try { remoteServer.close(); } catch (_) { /* ignore */ } remoteServer = null; }
  if (app) { try { await app.close(); } catch (_) { /* ignore */ } }
  fs.writeFileSync(path.join(TMP, 'results.json'), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.ok);
  log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    log('FAILED: ' + failed.map((f) => `${f.name} -> ${f.error}`).join('\n        '));
    process.exit(1);
  }
})().catch((err) => {
  console.error('FATAL', err);
  if (remoteServer) { try { remoteServer.close(); } catch (_) { /* ignore */ } }
  if (app) { try { app.close(); } catch (_) { /* ignore */ } }
  process.exit(1);
});

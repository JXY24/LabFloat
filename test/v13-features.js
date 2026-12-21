'use strict';

// V1.3 feature regression: low-memory lazy loading, touch/lock toggles, favorites + keyword search,
// full-library backup/restore, and the relative-assets import prompt.

const path = require('path');
const fs = require('fs');
const assert = require('assert');
const AdmZip = require('adm-zip');
const { _electron: electron } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(ROOT, 'test', '.tmp', 'v13');
const DATA = path.join(TMP, 'data');
const SHOTS = path.join(TMP, 'shots');

function check(cond, msg) { if (!cond) throw new Error(msg); }
function eq(a, b, msg) { if (a !== b) throw new Error(`${msg} (expected ${JSON.stringify(b)}, got ${JSON.stringify(a)})`); }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
async function waitFor(fn, timeout, label) {
  const start = Date.now();
  while (Date.now() - start < (timeout || 6000)) {
    try { if (await fn()) return; } catch (_) { /* retry */ }
    await sleep(120);
  }
  throw new Error(`waitFor timeout: ${label}`);
}

(async () => {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(path.join(DATA, 'state.json'), JSON.stringify({
    subject: 'biology', phetImportedSubjects: [], welcomePending: false,
  }));
  // relative-assets fixture
  const relDir = path.join(TMP, 'rel-lab');
  fs.mkdirSync(relDir, { recursive: true });
  fs.writeFileSync(path.join(relDir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><title>相对资源实验</title></head><body><div id="rel-out">初始化</div><script src="helper.js"></script></body></html>', 'utf8');
  fs.writeFileSync(path.join(relDir, 'helper.js'), 'document.getElementById("rel-out").textContent = "相对资源脚本已加载";', 'utf8');

  const app = await electron.launch({ executablePath: require('electron'), args: [ROOT, `--data-dir=${DATA}`, '--dev'], cwd: ROOT });
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`); });
  const state = () => page.evaluate(() => window.__labfloatState());
  const snap = () => page.evaluate(() => window.labfloat.getSnapshot());
  const winBounds = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds());
  const log = (s) => console.log(s);

  let passed = 0;
  const results = [];
  async function test(name, fn) {
    try {
      await fn();
      passed += 1;
      results.push({ name, ok: true });
      log(`PASS  ${name}`);
    } catch (err) {
      results.push({ name, ok: false, error: err.message });
      try { await page.screenshot({ path: path.join(SHOTS, `FAIL-${results.length}.png`) }); } catch (_) { /* ignore */ }
      throw new Error(`${name}: ${err.message}`);
    }
  }
  const openMore = async () => {
    await page.click('#btnMore');
    await page.waitForSelector('#popMore:not([hidden])');
  };
  const clickToggle = async (id) => {
    await page.locator(`#popMore label:has(#${id})`).click();
  };
  const closePopover = async () => {
    await page.keyboard.press('Escape');
    await waitFor(async () => !(await state()).popover, 2000, 'popover closed');
  };

  await page.waitForFunction(() => typeof window.__labfloatState === 'function' && window.__labfloatState().mode === 'icon' && window.__labfloatState().labs.length >= 9, null, { timeout: 20000 });
  let demoId = (await state()).labs.find((l) => l.sourceType === 'demo').id;
  log(`demo lab id: ${demoId}`);

  await test('低配优化：图标态不加载实验 iframe，展开后才加载', async () => {
    await sleep(1500);
    let s = await state();
    eq(s.mode, 'icon', 'starts collapsed');
    eq(s.frameReady, false, 'no lab frame loaded while collapsed');
    eq(s.frameSrc, null, 'iframe src not set while collapsed');
    await page.evaluate(() => window.labfloat.expand());
    await waitFor(async () => (await state()).mode === 'panel', 3000, 'panel expanded');
    await waitFor(async () => (await state()).frameReady === true, 15000, 'lab loads after expand');
    s = await state();
    check(s.frameSrc && s.frameSrc.startsWith('lab://'), `lab loaded from local protocol: ${s.frameSrc}`);
    await page.screenshot({ path: path.join(SHOTS, 'panel-expanded.png') });
  });

  await test('状态保持：默认收起为悬浮球时实验仍保活（不重载）', async () => {
    await page.evaluate(() => window.labfloat.collapse());
    await waitFor(async () => (await state()).mode === 'icon', 3000, 'collapsed');
    await sleep(400);
    eq((await state()).frameReady, true, 'lab frame kept alive while collapsed');
    await page.evaluate(() => window.labfloat.expand());
    await waitFor(async () => (await state()).mode === 'panel', 3000, 'expanded again');
    await sleep(250);
    eq((await state()).frameReady, true, 'still ready after expand without reload');
  });

  await test('省内存模式：开启后收起释放实验页面，展开重新加载', async () => {
    await openMore();
    await clickToggle('toggleLowMemory');
    await waitFor(async () => (await state()).lowMemory === true, 3000, 'lowMemory on');
    await closePopover();
    await page.evaluate(() => window.labfloat.collapse());
    await waitFor(async () => (await state()).mode === 'icon', 3000, 'collapsed');
    await waitFor(async () => (await state()).frameReady === false, 4000, 'frame released when collapsed');
    eq((await state()).frameSrc, null, 'iframe src cleared on release');
    await page.evaluate(() => window.labfloat.expand());
    await waitFor(async () => (await state()).mode === 'panel', 3000, 'expanded');
    await waitFor(async () => (await state()).frameReady === true, 15000, 'lab reloaded after expand');
    await openMore();
    await clickToggle('toggleLowMemory');
    await waitFor(async () => (await state()).lowMemory === false, 3000, 'lowMemory off');
    await closePopover();
  });

  await test('触控友好模式：放大按钮与菜单点击区域并可持久关闭', async () => {
    const normal = (await page.locator('#btnSize').boundingBox()).height;
    await openMore();
    await clickToggle('toggleTouch');
    await waitFor(async () => (await state()).touchMode === true, 3000, 'touchMode on');
    await closePopover();
    await page.waitForTimeout(120);
    check(await page.evaluate(() => document.body.classList.contains('touch-mode')), 'body.touch-mode set');
    const big = (await page.locator('#btnSize').boundingBox()).height;
    check(big > normal + 3, `touch button taller (${normal} -> ${big})`);
    await openMore();
    await clickToggle('toggleTouch');
    await waitFor(async () => (await state()).touchMode === false, 3000, 'touchMode off');
    await closePopover();
    check(!(await page.evaluate(() => document.body.classList.contains('touch-mode'))), 'body.touch-mode removed');
  });

  await test('锁定位置：禁止拖动/缩放且不影响单击展开，解锁后恢复', async () => {
    await openMore();
    await clickToggle('toggleLock');
    await waitFor(async () => (await state()).lockPosition === true, 3000, 'lock on');
    await closePopover();
    eq(await page.locator('#app').getAttribute('data-lock'), 'true', 'data-lock attr');
    const gripsVisible = await page.locator('.rz').evaluateAll((els) => els.filter((el) => getComputedStyle(el).display !== 'none').length);
    eq(gripsVisible, 0, 'resize grips hidden while locked');
    const before = await winBounds();
    // main-process guard: drag/resize events must be ignored
    await page.evaluate(() => {
      window.labfloat.dragStart('panel', { offsetX: 200, offsetY: 30 }, 'mouse');
      window.labfloat.resizeStart('se', 'mouse', { x: 500, y: 500 });
    });
    await page.waitForTimeout(500);
    await page.evaluate(() => { window.labfloat.dragEnd(); window.labfloat.resizeEnd(); });
    const after = await winBounds();
    eq(after.x, before.x, 'window x unchanged while locked');
    eq(after.y, before.y, 'window y unchanged while locked');
    eq(after.width, before.width, 'window width unchanged while locked');
    eq(after.height, before.height, 'window height unchanged while locked');
    // lock must not block click-to-expand from icon
    await page.evaluate(() => window.labfloat.collapse());
    await waitFor(async () => (await state()).mode === 'icon', 3000, 'collapsed for lock click');
    const ball = await page.locator('#ball').boundingBox();
    await page.mouse.click(ball.x + ball.width / 2, ball.y + ball.height / 2);
    await waitFor(async () => (await state()).mode === 'panel', 3000, 'click expands while locked');
    await openMore();
    await clickToggle('toggleLock');
    await waitFor(async () => (await state()).lockPosition === false, 3000, 'lock off');
    await closePopover();
    eq(await page.locator('#app').getAttribute('data-lock'), 'false', 'lock attr cleared');
  });

  await test('课堂清单与知识点搜索：星标收藏置顶分组、快捷键注册、别名搜索命中', async () => {
    await page.click('#btnLibrary');
    await page.waitForSelector('#drawer.is-open');
    const favBtn = page.locator('#labList .lab-item[data-id="phet-membrane-transport"] .mini-btn.fav');
    await favBtn.click();
    await waitFor(async () => (await state()).favorites.includes('phet-membrane-transport'), 3000, 'favorited');
    await waitFor(async () => (await page.locator('#labList .lab-group[data-subject="favorites"]').count()) === 1, 2000, 'favorites group');
    check((await page.locator('#labList .lab-group[data-subject="favorites"]').textContent()).includes('课堂清单'), 'class group label');
    const favFirst = await page.locator('#labList .lab-item').first().getAttribute('data-id');
    eq(favFirst, 'phet-membrane-transport', 'favorite pinned first');
    const hk = await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Alt+Shift+1'));
    check(hk, 'Alt+Shift+1 registered for first favorite');
    // keyword alias search
    await page.fill('#searchInput', '质壁分离');
    await page.waitForTimeout(140);
    const searchIds = await page.locator('#labList .lab-item').evaluateAll((els) => els.map((e) => e.dataset.id));
    eq(searchIds.join(','), 'phet-membrane-transport', 'keyword 质壁分离 finds membrane transport only');
    await page.fill('#searchInput', '');
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(SHOTS, 'drawer-favorites.png') });
    await page.keyboard.press('Escape');
    await waitFor(async () => !(await state()).drawerOpen, 2000, 'drawer closed');
  });

  let backupPath = '';
  await test('整库备份/恢复：导出、移除后恢复本地实验与课堂清单', async () => {
    backupPath = path.join(TMP, '整库备份.labbackup');
    await app.evaluate(({ dialog }, p) => {
      globalThis.__origSaveDialog = dialog.showSaveDialog;
      globalThis.__origOpenDialog = dialog.showOpenDialog;
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: p });
    }, backupPath);
    await openMore();
    await page.click('#miExportBackup');
    await waitFor(async () => fs.existsSync(backupPath), 8000, 'backup file exists');
    eq((await snap()).favorites.includes('phet-membrane-transport'), true, 'favorite present before export');
    check(fs.statSync(backupPath).size > 1000, 'backup not empty');
    // mutate: remove favorite and remove the demo lab
    await page.evaluate((id) => window.labfloat.toggleFavorite(id), 'phet-membrane-transport');
    await waitFor(async () => !(await state()).favorites.includes('phet-membrane-transport'), 3000, 'unfavorited');
    const rm = await page.evaluate((id) => window.labfloat.removeLab(id), demoId);
    eq(rm.ok, true, 'demo removed for restore test');
    await waitFor(async () => !(await state()).labs.some((l) => l.id === demoId), 4000, 'demo gone');
    // import backup through More menu
    await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, backupPath);
    await openMore();
    await page.click('#miImportBackup');
    await waitFor(async () => (await state()).labs.some((l) => l.id === demoId), 12000, 'demo restored from backup');
    check((await state()).favorites.includes('phet-membrane-transport'), 'favorites restored');
    const restored = (await state()).labs.find((l) => l.id === demoId);
    eq(restored.sourceType, 'demo', 'restored demo meta');
    // restored lab must render again
    await page.evaluate((id) => window.labfloat.openLab(id), demoId);
    await waitFor(async () => (await state()).frameReady === true && (await state()).currentLabId === demoId, 15000, 'restored lab renders');
  });

  await test('整库备份安全：入口路径穿越的清单被拒绝且不产生实验', async () => {
    const evil = path.join(TMP, 'evil.labbackup');
    const z = new AdmZip();
    z.addFile('backup.json', Buffer.from(JSON.stringify({
      kind: 'labfloat-backup', version: 1, settings: {},
      labs: [{ id: 'evil-lab', name: '恶意备份', sourceType: 'file', entry: '../evil.html', importedAt: Date.now() }],
    }), 'utf8'));
    z.addFile('content/evil-lab/index.html', Buffer.from('<h1>evil</h1>', 'utf8'));
    z.writeZip(evil);
    await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, evil);
    const before = (await state()).labs.length;
    const res = await page.evaluate(() => window.labfloat.importBackup());
    eq(res.ok, false, 'malicious backup rejected');
    check(/非法|拒绝/.test(res.error || ''), `error mentions rejected path: ${res.error}`);
    eq((await state()).labs.length, before, 'library untouched');
    check(!(await state()).labs.some((l) => l.id === 'evil-lab'), 'no evil lab added');
  });

  await test('导入单个 HTML 的相对资源提示：可一键改为导入整个文件夹', async () => {
    const htmlPath = path.join(relDir, 'index.html');
    const res = await page.evaluate((p) => window.__labfloatImportPaths([p]), htmlPath);
    eq(res.imported.length, 0, 'single html held back for confirmation');
    eq(res.errors[0].code, 'needs-folder', 'needs-folder code');
    await page.waitForSelector('.modal .modal-actions .btn.primary');
    check((await page.locator('.modal').textContent()).includes('检测到同目录资源'), 'prompt explains relative assets');
    await page.waitForTimeout(320);
    await page.screenshot({ path: path.join(SHOTS, 'modal-relative-assets.png') });
    await page.click('.modal .modal-actions .btn.primary');
    await waitFor(async () => (await state()).labs.some((l) => l.name === '相对资源实验'), 10000, 'folder imported via prompt');
    const lab = (await state()).labs.find((l) => l.name === '相对资源实验');
    eq(lab.sourceType, 'folder', 'imported as folder lab');
    await waitFor(async () => (await state()).currentLabId === lab.id && (await state()).frameReady === true, 15000, 'relative lab renders');
    const frame = page.frames().find((f) => f.url().startsWith(`lab://${lab.id}/`));
    check(frame, 'relative lab frame exists');
    await waitFor(async () => (await frame.locator('#rel-out').textContent()) === '相对资源脚本已加载', 5000, 'relative helper.js executed');
    await page.screenshot({ path: path.join(SHOTS, 'relative-lab-loaded.png') });
  });

  await test('无未捕获脚本错误', async () => { eq(errors.length, 0, errors.join('; ')); });

  await app.close();
  fs.writeFileSync(path.join(TMP, 'results.json'), JSON.stringify({ passed, results }, null, 2));
  log(`\nSUMMARY: ${passed}/${results.length} passed`);
})().catch((err) => {
  console.error('FAIL', err && err.stack ? err.stack : err);
  process.exit(1);
});

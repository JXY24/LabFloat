'use strict';

const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { _electron: electron } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const { version } = require(path.join(ROOT, 'package.json'));
const EXE = path.join(ROOT, 'dist', 'win-unpacked', 'LabFloat.exe');
const TMP = path.join(ROOT, 'test', '.tmp', 'packaged');
const DATA = path.join(TMP, 'data');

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
function queryRunEntries() {
  const script = "$run = Get-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -ErrorAction SilentlyContinue; if ($run) { $run.PSObject.Properties | Where-Object { $_.Name -notlike 'PS*' } | ForEach-Object { $_.Name + ' => ' + $_.Value } }";
  try {
    return execFileSync('powershell.exe', ['-NoProfile', '-Command', script], { encoding: 'utf8', windowsHide: true });
  } catch (_) {
    return '';
  }
}

(async () => {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(path.join(TMP, 'shots'), { recursive: true });
  check(fs.existsSync(EXE), 'packaged exe exists');

  const app = await electron.launch({
    executablePath: EXE,
    args: [`--data-dir=${DATA}`, '--dev', '--open-panel'],
    cwd: path.dirname(EXE),
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.waitForFunction(() => typeof window.__labfloatState === 'function' && window.__labfloatState().mode === 'panel', null, { timeout: 20000 });
  await page.waitForSelector('.modal.subject-modal', { timeout: 10000 });
  eq(await page.locator('.subject-modal h3').textContent(), '先选择你的任教学科', 'onboarding asks for subject first');
  check(await page.evaluate(() => window.__labfloatState().modalLocked), 'onboarding modal locked');
  await page.screenshot({ path: path.join(TMP, 'shots', 'packaged-onboarding.png') });
  // choose 生物 → 8 biology-tagged PhET simulations become built-in online labs
  await page.click('.subject-option[data-subject="biology"]');
  await page.waitForTimeout(160);
  await page.click('.subject-modal .modal-actions .btn.primary');
  await page.waitForFunction(() => {
    const st = window.__labfloatState();
    return st.subject === 'biology' && !st.modalOpen;
  }, null, { timeout: 10000 });
  await page.waitForTimeout(600);
  // onboarding opens the drawer with the chosen subject; close it for the remaining checks
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__labfloatState().drawerOpen, null, { timeout: 4000 });
  await page.waitForTimeout(300);

  const info = await app.evaluate(({ app }) => ({
    packaged: app.isPackaged,
    version: app.getVersion(),
    name: app.getName(),
    resources: process.resourcesPath,
    userData: app.getPath('userData'),
  }));
  console.log('APP_INFO', JSON.stringify(info));
  eq(info.packaged, true, 'app.isPackaged');
  eq(info.version, version, 'version');
  check(fs.existsSync(path.join(info.resources, 'demo-lab', 'index.html')), 'demo lab in resources');
  check(fs.existsSync(path.join(info.resources, 'phet-sims.json')), 'phet-sims.json catalog in resources');
  check(fs.existsSync(path.join(info.resources, 'icon.ico')), 'icon.ico in resources');
  check(fs.existsSync(path.join(info.resources, 'tray.png')), 'tray.png in resources');
  check(info.userData === path.join(DATA, 'runtime'), `userData respects --data-dir (${info.userData})`);

  const s0 = await page.evaluate(() => window.__labfloatState());
  eq(s0.mode, 'panel', 'panel mode after onboarding');
  eq(s0.subject, 'biology', 'subject saved');
  eq(s0.labs.length, 9, 'demo + 8 biology PhET built-ins seeded');
  eq(s0.labs.filter((l) => l.builtin === 'phet').length, 8, '8 built-in PhET labs');
  check(s0.labs.some((l) => l.id === 'phet-membrane-transport' && l.subject === 'biology'), 'membrane-transport built-in classified biology');
  eq(s0.frameReady, true, 'demo frame ready');
  await page.waitForFunction(() => {
    const f = document.getElementById('labFrame');
    return f && f.src && f.src.startsWith('lab://');
  }, null, { timeout: 8000 });
  const title = await page.locator('#labTitle').textContent();
  eq(title, '示例实验 · 酵母菌细胞呼吸', 'demo title');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(TMP, 'shots', 'packaged-panel.png') });

  // interact with demo inside packaged app
  const frame = page.frames().find((f) => f.url().startsWith('lab://'));
  check(!!frame, 'lab frame exists');
  const d0 = await frame.evaluate(() => window.__demoState);
  eq(d0.mode, 'aerobic', 'demo starts aerobic');
  await frame.click('.segmented button[data-mode="anaerobic"]');
  await page.waitForTimeout(200);
  const d1 = await frame.evaluate(() => window.__demoState);
  eq(d1.mode, 'anaerobic', 'demo switches to anaerobic');
  check(d1.rate < d0.rate, 'anaerobic rate lower');
  const stored = await frame.evaluate(() => { localStorage.setItem('packaged-smoke', 'ok'); return localStorage.getItem('packaged-smoke'); });
  eq(stored, 'ok', 'localStorage inside packaged lab');

  // preset + collapse + expand
  await page.click('#btnSize');
  await page.waitForSelector('#popSize:not([hidden])');
  await page.click('#sizeList [data-preset="compact"]');
  await page.waitForTimeout(400);
  let s = await page.evaluate(() => window.__labfloatState());
  eq(s.panelBounds.width, 720, 'compact width');
  eq(s.panelBounds.height, 480, 'compact height');
  await page.click('#btnCollapse');
  await page.waitForFunction(() => window.__labfloatState().mode === 'icon', null, { timeout: 4000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(TMP, 'shots', 'packaged-icon.png'), omitBackground: true });
  const b = await page.locator('#ball').boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForFunction(() => window.__labfloatState().mode === 'panel', null, { timeout: 4000 });
  await page.waitForTimeout(400);
  s = await page.evaluate(() => window.__labfloatState());
  eq(s.panelBounds.width, 720, 'expanded width remembered');
  eq(s.frameReady, true, 'frame still ready after collapse/expand');
  eq(errors.length, 0, `no renderer errors: ${errors.join('; ')}`);

  // import a local html in packaged app through drop pipeline
  const html = path.join(TMP, 'packaged-lab.html');
  fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><title>打包版导入测试</title><h1 id="ok">Packaged import works</h1><script>localStorage.setItem("p","1");</script>', 'utf8');
  const res = await page.evaluate((p) => window.__labfloatImportPaths([p]), html);
  eq(res.imported.length, 1, 'import works in packaged app');
  eq(res.imported[0].name, '打包版导入测试', 'title extracted');
  await page.waitForFunction(() => window.__labfloatState().currentLabId !== null && window.__labfloatState().labs.length === 10, null, { timeout: 5000 });
  await page.waitForTimeout(800);
  const frame2 = page.frames().find((f) => f.url().startsWith('lab://'));
  eq(await frame2.locator('#ok').textContent(), 'Packaged import works', 'imported lab renders');
  await page.screenshot({ path: path.join(TMP, 'shots', 'packaged-imported.png') });

  // V1.1: real Windows startup registration (HKCU Run) in the packaged build; always cleaned up.
  let autoStartOn = false;
  try {
    await page.click('#btnMore');
    await page.waitForSelector('#popMore:not([hidden])');
    check(await page.locator('#toggleAutoStart').isEnabled(), 'autoStart switch enabled in packaged build');
    eq(await page.locator('#autoStartNote').isHidden(), true, 'no dev-only note in packaged build');
    await page.locator('#popMore label:has(#toggleAutoStart)').click();
    await waitFor(async () => (await page.evaluate(() => window.labfloat.getSnapshot())).autoStart === true, 5000, 'autoStart state on');
    autoStartOn = true;
    await page.waitForTimeout(400);
    const regOn = await app.evaluate(({ app }) => app.getLoginItemSettings());
    console.log('LOGIN_ITEM_ON', JSON.stringify(regOn));
    const itemOn = (regOn.launchItems || []).find((it) => it.name === 'LabFloat');
    check(itemOn && /LabFloat\.exe$/i.test(itemOn.path) && itemOn.enabled !== false, 'launch item LabFloat registered and enabled');
    const runOn = queryRunEntries();
    check(/LabFloat\s*=>/i.test(runOn) && runOn.includes('--autostart'), `HKCU Run contains LabFloat --autostart entry: ${runOn.split(/\r?\n/).filter((l) => /labfloat/i.test(l)).join(' | ')}`);
    await page.locator('#popMore label:has(#toggleAutoStart)').click();
    await waitFor(async () => (await page.evaluate(() => window.labfloat.getSnapshot())).autoStart === false, 5000, 'autoStart state off');
    autoStartOn = false;
    await page.waitForTimeout(400);
    const regOff = await app.evaluate(({ app }) => app.getLoginItemSettings());
    console.log('LOGIN_ITEM_OFF', JSON.stringify(regOff));
    check(!(regOff.launchItems || []).some((it) => it.name === 'LabFloat'), 'launch item LabFloat removed');
    const runOff = queryRunEntries();
    check(!/LabFloat\s*=>/i.test(runOff), 'HKCU Run no longer contains LabFloat entry');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  } finally {
    if (autoStartOn) {
      try { await page.evaluate(() => window.labfloat.setAutoStart(false)); } catch (_) { /* ignore */ }
      await sleep(400);
    }
  }

  // V1.1 packaged export pack smoke (dialog stubbed in main process, then always restore)
  await app.evaluate(({ dialog }, p) => {
    globalThis.__pkgOrigSave = dialog.showSaveDialog.bind(dialog);
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path.join(TMP, 'packaged-demo.labpack'));
  const packPath = path.join(TMP, 'packaged-demo.labpack');
  const packRes = await page.evaluate(() => window.labfloat.exportPack());
  eq(packRes.ok, true, 'packaged exportPack ok');
  check(fs.existsSync(packPath), 'packaged pack file exists');

  await app.close();
  console.log('PACKAGED_SMOKE_PASS');
})().catch((err) => { console.error('PACKAGED_SMOKE_FAIL', err); process.exit(1); });

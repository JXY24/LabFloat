'use strict';

/**
 * Regression for auto-start when LabFloat runs as the Portable build.
 * The portable launcher extracts the app to a temp folder, so process.execPath differs from
 * the exe path stored in HKCU\...\Run. This test simulates that environment on the packaged
 * binary and verifies:
 *   1. turning the switch on registers the Portable exe with --autostart (no false failure),
 *   2. relaunching with --autostart keeps autoStart=true,
 *   3. a state file left autoStart=false by an older build is repaired when the Run entry exists,
 *   4. turning the switch off deletes the Run entry.
 * The original Run value is snapshotted and restored at the end.
 */

const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { _electron: electron } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const { version } = require(path.join(ROOT, 'package.json'));
const EXE = path.join(ROOT, 'dist', 'win-unpacked', 'LabFloat.exe');
const PORTABLE = path.join(ROOT, 'dist', `LabFloat-${version}-Portable.exe`);
const TMP = path.join(ROOT, 'test', '.tmp', 'autostart-portable');
const DATA = path.join(TMP, 'data');
const RUN_KEY = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const VALUE_NAME = 'LabFloat';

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

function ps(script) {
  return execFileSync('powershell.exe', ['-NoProfile', '-Command', script], { encoding: 'utf8', windowsHide: true }).trim();
}

function readRunRaw() {
  const out = ps(`$v = (Get-ItemProperty -Path '${RUN_KEY}' -Name '${VALUE_NAME}' -ErrorAction SilentlyContinue).${VALUE_NAME}; if ($null -ne $v) { [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([string]$v)) }`);
  return out ? Buffer.from(out, 'base64').toString('utf8') : null;
}

function removeRunValue() {
  ps(`$p = Get-ItemProperty -Path '${RUN_KEY}' -ErrorAction SilentlyContinue; if ($p -and ($p.PSObject.Properties.Name -contains '${VALUE_NAME}')) { Remove-ItemProperty -Path '${RUN_KEY}' -Name '${VALUE_NAME}' }; Write-Output ok`);
}

function restoreRunRaw(raw) {
  if (raw === null) {
    removeRunValue();
    return;
  }
  const b64 = Buffer.from(raw, 'utf8').toString('base64');
  ps(`$v = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}')); Set-ItemProperty -Path '${RUN_KEY}' -Name '${VALUE_NAME}' -Value $v`);
}

function launch(extraArgs) {
  const env = Object.assign({}, process.env);
  delete env.ELECTRON_RUN_AS_NODE;
  env.PORTABLE_EXECUTABLE_FILE = PORTABLE;
  return electron.launch({
    executablePath: EXE,
    args: [`--data-dir=${DATA}`, '--dev'].concat(extraArgs || []),
    cwd: path.dirname(EXE),
    env,
  });
}

async function openApp(extraArgs) {
  const app = await launch(extraArgs);
  const page = await app.firstWindow();
  await page.waitForFunction(() => typeof window.__labfloatState === 'function' && window.__labfloatState().mode !== null, null, { timeout: 15000 });
  return { app, page };
}

function readState() {
  return JSON.parse(fs.readFileSync(path.join(DATA, 'state.json'), 'utf8'));
}

async function toggleSwitch(page) {
  await page.click('#btnMore');
  await page.waitForSelector('#popMore:not([hidden])');
  await page.locator('#popMore label:has(#toggleAutoStart)').click();
}

(async () => {
  check(fs.existsSync(EXE), 'packaged exe exists');
  check(fs.existsSync(PORTABLE), 'portable exe exists');
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(path.join(TMP, 'shots'), { recursive: true });
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(path.join(DATA, 'state.json'), JSON.stringify({
    version: 1, currentLabId: null, presetId: 'standard',
    panelBounds: { x: null, y: null, width: 960, height: 640 }, iconPos: { x: null, y: null },
    iconOpacity: 0.38, panelOpacity: 0.94, zoom: 1, topmost: true, hotkeyEnabled: true,
    autoHide: false, autoStart: false, subject: 'biology', phetImportedSubjects: ['biology'],
    seededDemo: true, welcomePending: false,
  }));

  const originalRaw = readRunRaw();
  let app = null;
  let passed = 0;
  const results = [];
  const ok = (name) => {
    passed += 1;
    results.push(name);
    console.log(`PASS ${name}`);
  };

  try {
    // Isolate the test from any LabFloat entry already on this machine.
    removeRunValue();

    // 1) Enable in the Portable environment: the switch must stay on.
    {
      const s = await openApp(['--open-panel']);
      app = s.app;
      const snap0 = await s.page.evaluate(() => window.labfloat.getSnapshot());
      eq(snap0.autoStart, false, 'initial autoStart off');
      eq(snap0.autoStartSupported, true, 'autoStart supported in packaged build');
      await toggleSwitch(s.page);
      await waitFor(async () => (await s.page.evaluate(() => window.labfloat.getSnapshot())).autoStart === true, 5000, 'autoStart state on');
      await sleep(500);
      const raw = readRunRaw() || '';
      check(raw.toLowerCase().includes(PORTABLE.toLowerCase()), `Run entry targets Portable exe: ${raw}`);
      check(raw.includes('--autostart'), `Run entry includes --autostart: ${raw}`);
      check((await s.page.locator('.toast.is-visible').count()) > 0 && (await s.page.locator('.toast.is-visible').textContent()).includes('已开启'), 'success toast shown');
      await s.page.screenshot({ path: path.join(TMP, 'shots', 'menu-autostart-on.png') });
      eq(readState().autoStart, true, 'state persisted autoStart=true');
      // Turn off the menu popover is unnecessary; just close the app.
      await s.app.close();
      app = null;
      ok('Portable 模式开启成功、注册便携版 exe + --autostart、状态保持为开');
    }

    // 2) Relaunch the way Windows starts it at login: --autostart and icon-only start.
    {
      const s = await openApp(['--autostart']);
      app = s.app;
      await sleep(700);
      const snap = await s.page.evaluate(() => window.labfloat.getSnapshot());
      eq(snap.mode, 'icon', 'autostart launch stays collapsed');
      eq(snap.autoStart, true, 'autoStart stays on after --autostart launch');
      const raw = readRunRaw() || '';
      check(raw.toLowerCase().includes(PORTABLE.toLowerCase()) && raw.includes('--autostart'), 'Run entry kept on relaunch');
      await s.app.close();
      app = null;
      ok('以 --autostart 重启后开关仍为开、启动项未被误判清除');
    }

    // 3) Legacy-state repair: old builds wrote autoStart=false while the Run entry survived.
    {
      const st = readState();
      st.autoStart = false;
      fs.writeFileSync(path.join(DATA, 'state.json'), JSON.stringify(st, null, 2));
      const s = await openApp(['--autostart']);
      app = s.app;
      await waitFor(async () => (await s.page.evaluate(() => window.labfloat.getSnapshot())).autoStart === true, 5000, 'legacy autoStart repaired to on');
      await sleep(400);
      eq(readState().autoStart, true, 'repaired state persisted');
      const raw = readRunRaw() || '';
      check(raw.toLowerCase().includes(PORTABLE.toLowerCase()) && raw.includes('--autostart'), 'Run entry kept after repair');
      await s.app.close();
      app = null;
      ok('旧版本遗留 autoStart=false + 有效启动项会在启动时自动修复为开');
    }

    // 4) Turn the switch off: the Run entry must be removed.
    {
      const s = await openApp(['--open-panel']);
      app = s.app;
      const before = await s.page.evaluate(() => window.labfloat.getSnapshot());
      eq(before.autoStart, true, 'autoStart on before disabling');
      eq(await s.page.locator('#toggleAutoStart').isChecked(), true, 'switch reflects enabled state');
      await toggleSwitch(s.page);
      await waitFor(async () => (await s.page.evaluate(() => window.labfloat.getSnapshot())).autoStart === false, 5000, 'autoStart state off');
      await sleep(400);
      eq(readRunRaw(), null, 'Run entry removed');
      eq(readState().autoStart, false, 'state persisted autoStart=false');
      check((await s.page.locator('.toast.is-visible').count()) > 0 && (await s.page.locator('.toast.is-visible').textContent()).includes('已关闭'), 'off toast shown');
      await s.app.close();
      app = null;
      ok('关闭开关后 HKCU Run 中 LabFloat 启动项被删除');
    }

    // 5) A normal icon-only launch after disabling must not resurrect autoStart.
    {
      const s = await openApp(['--autostart']);
      app = s.app;
      await sleep(700);
      const snap = await s.page.evaluate(() => window.labfloat.getSnapshot());
      eq(snap.autoStart, false, 'autoStart remains off');
      eq(readRunRaw(), null, 'Run entry still absent');
      await s.app.close();
      app = null;
      ok('关闭后再次启动不会自动恢复启动项');
    }
  } finally {
    if (app) { try { await app.close(); } catch (_) { /* ignore */ } }
    try { restoreRunRaw(originalRaw); } catch (err) { console.log('restore Run entry failed:', err.message); }
    fs.writeFileSync(path.join(TMP, 'results.json'), JSON.stringify(results, null, 2));
  }
  console.log(`SUMMARY: ${passed}/5 passed`);
})().catch((err) => {
  console.error('FAIL', err && err.stack ? err.stack : err);
  process.exit(1);
});

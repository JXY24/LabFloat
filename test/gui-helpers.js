'use strict';

// Shared GUI test helpers: real OS mouse input, screen capture, keep-awake, window queries.

const path = require('path');
const fs = require('fs');
const { execFileSync, spawn } = require('child_process');

const HELPERS = path.join(__dirname, 'helpers');
const MOUSE_PS1 = path.join(HELPERS, 'os-mouse.ps1');
const CAPTURE_PS1 = path.join(HELPERS, 'screen-capture.ps1');
const KEEP_AWAKE_PS1 = path.join(HELPERS, 'keep-awake.ps1');

function psFile(script, args, timeout) {
  return execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script].concat(args || []), {
    encoding: 'utf8',
    timeout: timeout || 30000,
    windowsHide: true,
  });
}

function osMouse(action, x1, y1, x2, y2, extra) {
  const args = ['-Action', action, '-X1', String(Math.round(Number(x1) || 0)), '-Y1', String(Math.round(Number(y1) || 0))];
  if (x2 !== undefined) args.push('-X2', String(Math.round(Number(x2) || 0)), '-Y2', String(Math.round(Number(y2) || 0)));
  if (extra) args.push(...extra);
  return psFile(MOUSE_PS1, args, 40000);
}

function osClick(x, y) { return osMouse('click', x, y); }
function osMove(x, y) { return osMouse('move', x, y); }
function osKey(key) { return psFile(MOUSE_PS1, ['-Action', key], 15000); }
function osProbe(x, y) { return psFile(MOUSE_PS1, ['-Action', 'probe', '-X1', String(x || 600), '-Y1', String(y || 450)], 15000).trim(); }
function osWhere() { return psFile(MOUSE_PS1, ['-Action', 'where'], 15000).trim(); }
function osScreenSize() {
  const m = psFile(MOUSE_PS1, ['-Action', 'screen'], 15000).trim().match(/(\d+)\s*x\s*(\d+)/);
  return m ? { width: Number(m[1]), height: Number(m[2]) } : null;
}

function capture(pathToPng) {
  fs.mkdirSync(path.dirname(pathToPng), { recursive: true });
  return psFile(CAPTURE_PS1, ['-Path', pathToPng], 30000).trim();
}

function startKeepAwake(seconds) {
  const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', KEEP_AWAKE_PS1, '-Seconds', String(seconds || 900)], {
    windowsHide: true,
    stdio: 'ignore',
    detached: false,
  });
  child.unref();
  return child;
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

module.exports = {
  MOUSE_PS1, CAPTURE_PS1, KEEP_AWAKE_PS1,
  osMouse, osClick, osMove, osKey, osProbe, osWhere, osScreenSize, capture, startKeepAwake, sleep,
};

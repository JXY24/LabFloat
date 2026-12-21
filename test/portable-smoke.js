'use strict';
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const { version } = require(path.join(ROOT, 'package.json'));
const EXE = path.join(ROOT, 'dist', `LabFloat-${version}-Portable.exe`);
const DATA = path.join(ROOT, 'test', '.tmp', 'portable-data');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  fs.rmSync(DATA, { recursive: true, force: true });
  if (!fs.existsSync(EXE)) throw new Error('Portable exe missing');
  const env = Object.assign({}, process.env);
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(EXE, [`--data-dir=${DATA}`], { detached: true, stdio: 'ignore', cwd: path.dirname(EXE), env });
  child.unref();
  const deadline = Date.now() + 30000;
  let stateOk = false;
  let demoOk = false;
  while (Date.now() < deadline) {
    await sleep(500);
    const stateFile = path.join(DATA, 'state.json');
    const libFile = path.join(DATA, 'library', 'library.json');
    if (fs.existsSync(stateFile) && fs.existsSync(libFile)) {
      stateOk = true;
      try {
        const lib = JSON.parse(fs.readFileSync(libFile, 'utf8'));
        demoOk = lib.labs && lib.labs.some((l) => l.sourceType === 'demo' && fs.existsSync(path.join(DATA, 'library', l.id, 'index.html')));
      } catch (_) { /* retry */ }
      if (demoOk) break;
    }
  }
  console.log(JSON.stringify({ portableStarted: stateOk, demoSeeded: demoOk, dataDir: DATA }));
  if (!(stateOk && demoOk)) process.exit(1);
  console.log('PORTABLE_SMOKE_PASS');
})().catch((e) => { console.error(e); process.exit(1); });

'use strict';

const fs = require('fs');
const path = require('path');

function writeJsonAtomic(file, data) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  try {
    fs.renameSync(tmp, file);
  } catch (err) {
    // Windows can transiently refuse rename; fall back to copy + unlink.
    fs.copyFileSync(tmp, file);
    try { fs.unlinkSync(tmp); } catch (_) { /* ignore */ }
  }
}

function readJsonSafe(file, onCorrupt) {
  try {
    if (!fs.existsSync(file)) return null;
    const raw = fs.readFileSync(file, 'utf8');
    if (!raw.trim()) return null;
    return JSON.parse(raw);
  } catch (err) {
    try {
      const backup = `${file}.corrupt-${Date.now()}`;
      fs.renameSync(file, backup);
      if (onCorrupt) onCorrupt(backup);
    } catch (_) { /* ignore */ }
    return null;
  }
}

class Store {
  constructor(file, defaults, sanitize) {
    this.file = file;
    this.sanitize = sanitize;
    this.timer = null;
    const raw = readJsonSafe(file);
    this.state = this.sanitize(Object.assign({}, defaults, raw || {}));
  }

  touch() {
    this.scheduleSave();
  }

  scheduleSave() {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, 160);
  }

  flush() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    try {
      writeJsonAtomic(this.file, this.state);
      return true;
    } catch (err) {
      console.error('[LabFloat] Failed to save state:', err.message);
      return false;
    }
  }
}

module.exports = { Store, writeJsonAtomic, readJsonSafe };

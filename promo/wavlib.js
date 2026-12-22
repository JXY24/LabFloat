'use strict';
const fs = require('fs');

function writeWav(file, L, R, sr) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const l = Math.max(-1, Math.min(1, L[i]));
    const r = Math.max(-1, Math.min(1, R[i]));
    buf.writeInt16LE((l * 32767) | 0, 44 + i * 4);
    buf.writeInt16LE((r * 32767) | 0, 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}

function parse(file) {
  const b = fs.readFileSync(file);
  let pos = 12, fmt = null, dataOff = 0, dataLen = 0;
  while (pos + 8 <= b.length) {
    const id = b.toString('ascii', pos, pos + 4);
    const size = b.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (id === 'fmt ') {
      fmt = { ch: b.readUInt16LE(body + 2), sr: b.readUInt32LE(body + 4), bits: b.readUInt16LE(body + 14) };
    } else if (id === 'data') {
      dataOff = body;
      dataLen = size;
      break;
    }
    pos = body + size + (size % 2);
  }
  const ch = fmt.ch, bits = fmt.bits, sr = fmt.sr;
  const frames = Math.floor(dataLen / (ch * bits / 8));
  const mono = new Float32Array(frames);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let s = 0, l = 0, r = 0;
    for (let c = 0; c < ch; c++) {
      const off = dataOff + (i * ch + c) * (bits / 8);
      const v = b.readInt16LE(off) / 32768;
      s += v;
      if (c === 0) l = v;
      if (c === 1) r = v;
    }
    mono[i] = s / ch;
    left[i] = ch > 1 ? l : mono[i];
    right[i] = ch > 1 ? r : mono[i];
  }
  return { sr, mono, left, right };
}

module.exports = { writeWav, readWav: parse };

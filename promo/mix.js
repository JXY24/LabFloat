'use strict';
const path = require('path');
const { writeWav, readWav } = require('./wavlib');

const SR = 48000;
const DUR = 64.3333;
const SH = 2.3333;
const N = Math.round(SR * DUR);
const FL = new Float32Array(N), FR = new Float32Array(N);
const music = readWav(path.join(__dirname, 'audio', 'music.wav'));
const sfx = readWav(path.join(__dirname, 'audio', 'sfx.wav'));

// clip start times (speech start - 0.18) + measured speech lengths
const CLIPS = [
  ['n01', 0.52, 4.47], ['n02', 5.47, 3.28], ['n03', 9.17, 2.69], ['n04', 12.27, 4.71],
  ['n05', 17.47, 1.33], ['n06', 19.22, 3.40], ['n07', 23.07, 4.50], ['n08', 26.22 + SH, 3.99],
  ['n09', 30.87 + SH, 4.94], ['n10', 36.32 + SH, 3.85], ['n11', 40.67 + SH, 3.56], ['n12', 45.07 + SH, 5.65],
  ['n13', 51.27 + SH, 3.97], ['n14', 55.82 + SH, 2.32]
];

const voMix = new Float32Array(N);
const active = new Uint8Array(N);
const peaks = [];
for (let c = 0; c < CLIPS.length; c++) {
  const id = CLIPS[c][0], t0 = CLIPS[c][1], speechLen = CLIPS[c][2];
  const v = readWav(path.join(__dirname, 'audio', 'vo_' + id + '.wav'));
  const m = v.mono || v.left;
  let pk = 0;
  for (let i = 0; i < m.length; i++) pk = Math.max(pk, Math.abs(m[i]));
  const g = pk > 0 ? 0.86 / pk : 1;
  peaks.push(id + ':' + (m.length / SR).toFixed(2) + 's');
  const i0 = Math.floor(t0 * SR);
  for (let i = 0; i < m.length; i++) {
    const fade = Math.min(1, i / 200, (m.length - i) / 200);
    if (i0 + i < N) voMix[i0 + i] += m[i] * g * fade;
  }
  const a0 = Math.floor((t0 - 0.03) * SR), a1 = Math.floor((t0 + speechLen + 0.22) * SR);
  for (let i = a0; i < a1; i++) if (i >= 0 && i < N) active[i] = 1;
}

// smooth ducking envelope
const env = new Float32Array(N);
let e = 0;
for (let i = 0; i < N; i++) {
  const target = active[i] ? 1 : 0;
  const coef = target > e ? 0.0040 : 0.00024;
  e += (target - e) * coef;
  env[i] = e;
}

const MUSIC_BASE = 0.58;
const DUCK = 0.44;
const SFX_GAIN = 0.80;
let peak = 0, sumSq = 0;
for (let i = 0; i < N; i++) {
  const mg = MUSIC_BASE * (1 - DUCK * env[i]);
  const ml = music.left[i] || 0, mr = music.right[i] || 0;
  const sl = sfx.left[i] || 0, sr = sfx.right[i] || 0;
  FL[i] = ml * mg + sl * SFX_GAIN + voMix[i];
  FR[i] = mr * mg + sr * SFX_GAIN + voMix[i];
  peak = Math.max(peak, Math.abs(FL[i]), Math.abs(FR[i]));
  sumSq += FL[i] * FL[i] + FR[i] * FR[i];
}
const gain = (peak > 0.88 ? 0.88 / peak : 1) * 0.76;
for (let i = 0; i < N; i++) { FL[i] *= gain; FR[i] *= gain; }
writeWav(path.join(__dirname, 'audio', 'mix.wav'), FL, FR, SR);
console.log('MIX_OK dur=' + DUR, 'peak_in=' + peak.toFixed(3), 'gain=' + gain.toFixed(3), 'rms=' + Math.sqrt(sumSq / (2 * N)).toFixed(3));
console.log('CLIPS', peaks.join(' '));

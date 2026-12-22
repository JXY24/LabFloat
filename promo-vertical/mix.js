'use strict';
const path = require('path');
const { writeWav, readWav } = require('./wavlib');

const SR = 48000;
const DUR = 59.6;
const N = Math.round(SR * DUR);
const FL = new Float32Array(N), FR = new Float32Array(N);
const music = readWav(path.join(__dirname, 'audio', 'music.wav'));
const sfx = readWav(path.join(__dirname, 'audio', 'sfx.wav'));

// clip start times (speech start - 0.18) + measured speech lengths
const CLIPS = [
  ['v01', 0.24, 5.38], ['v02', 6.62, 3.28], ['v03', 10.44, 2.69], ['v04', 13.67, 4.03],
  ['v05', 18.37, 1.33], ['v06', 20.07, 3.40], ['v07', 24.27, 4.50],
  ['v08a', 31.37, 3.34], ['v08b', 34.97, 3.59],
  ['v08', 38.87, 3.99], ['v09', 43.17, 3.85], ['v10', 47.27, 4.27],
  ['v11', 52.27, 3.97], ['v12', 56.52, 2.32]
];

const voMix = new Float32Array(N);
const active = new Uint8Array(N);
const peaks = [];
let early = 0;
for (let c = 0; c < CLIPS.length; c++) {
  const id = CLIPS[c][0], t0 = CLIPS[c][1], speechLen = CLIPS[c][2];
  const v = readWav(path.join(__dirname, 'audio', 'vo_' + id + '.wav'));
  const m = v.mono || v.left;
  // clip must not run into the next line's gap
  const nextT0 = c < CLIPS.length - 1 ? CLIPS[c + 1][1] : DUR;
  const lastSpeech = t0 + 0.18 + speechLen;
  const gap = nextT0 + 0.18 - lastSpeech;
  if (gap < 0.2) early++;
  let pk = 0;
  for (let i = 0; i < m.length; i++) pk = Math.max(pk, Math.abs(m[i]));
  const g = pk > 0 ? 0.86 / pk : 1;
  peaks.push(id + ':' + (m.length / SR).toFixed(2) + 's gap=' + gap.toFixed(2));
  const i0 = Math.floor(t0 * SR);
  for (let i = 0; i < m.length; i++) {
    const fade = Math.min(1, i / 200, (m.length - i) / 200);
    if (i0 + i < N) voMix[i0 + i] += m[i] * g * fade;
  }
  const a0 = Math.floor((t0 - 0.03) * SR), a1 = Math.floor((t0 + speechLen + 0.22) * SR);
  for (let i = a0; i < a1; i++) if (i >= 0 && i < N) active[i] = 1;
}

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
console.log('MIX_OK dur=' + DUR, 'peak_in=' + peak.toFixed(3), 'gain=' + gain.toFixed(3), 'rms=' + Math.sqrt(sumSq / (2 * N)).toFixed(3), 'tightClips=' + early);
console.log('CLIPS', peaks.join(' '));

'use strict';
/* LabFloat v3 sound design — crisp whooshes, sub impacts, tactile UI ticks. 62.0 s */
const path = require('path');
const { writeWav } = require('./wavlib');
const SR = 48000, DUR = 64.3333, N = Math.ceil(SR * DUR);
const SH = 2.3333;          // events at/after the search beat shift by one bar
const SH_FROM = 25.5;
let SHIFT = true;           // set false while writing the retimed search beat
const L = new Float32Array(N), R = new Float32Array(N);
const TAU = Math.PI * 2;
let seed = 8675309;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
function add(i, l, r) { if (i >= 0 && i < N) { L[i] += l; R[i] += r; } }

function whoosh(t0, dur, amp, f0, f1, p0, p1) {
  if (SHIFT && t0 >= SH_FROM) t0 += SH;
  p0 = p0 === undefined ? 0.35 : p0; p1 = p1 === undefined ? 0.65 : p1;
  const i0 = Math.floor(t0 * SR), n = Math.floor(dur * SR);
  let low = 0, band = 0;
  for (let i = 0; i < n && i0 + i < N; i++) {
    const k = i / n;
    const env = Math.pow(Math.sin(Math.PI * k), 1.6) * amp;
    const cut = f0 + (f1 - f0) * (k * k * (3 - 2 * k));
    const f = 2 * Math.sin(Math.PI * cut / SR);
    const w = rnd();
    low += f * band; const high = w - low - 0.72 * band; band += f * high;
    const p = p0 + (p1 - p0) * k;
    const s = band * env * 1.9;
    add(i0 + i, s * Math.cos(p * Math.PI / 2), s * Math.sin(p * Math.PI / 2));
  }
}

function riser(t0, dur, amp, f0, f1) {
  if (SHIFT && t0 >= SH_FROM) t0 += SH;
  f0 = f0 || 180; f1 = f1 || 1300;
  const i0 = Math.floor(t0 * SR), n = Math.floor(dur * SR);
  let low = 0, band = 0, ph = 0;
  for (let i = 0; i < n && i0 + i < N; i++) {
    const k = i / n;
    const cut = 320 + 2600 * k * k;
    const f = 2 * Math.sin(Math.PI * cut / SR);
    const w = rnd();
    low += f * band; const high = w - low - 0.6 * band; band += f * high;
    ph += TAU * (f0 + (f1 - f0) * k * k) / SR;
    const env = Math.pow(k, 2.1) * amp;
    const s = (band * 0.8 + Math.sin(ph) * 0.3) * env;
    add(i0 + i, s * 0.82, s * 0.82);
  }
}

function downlifter(t0, dur, amp) {
  if (SHIFT && t0 >= SH_FROM) t0 += SH;
  const i0 = Math.floor(t0 * SR), n = Math.floor(dur * SR);
  let low = 0, band = 0, ph = 0;
  for (let i = 0; i < n && i0 + i < N; i++) {
    const k = i / n;
    const cut = 280 + 3000 * Math.pow(1 - k, 2.2);
    const f = 2 * Math.sin(Math.PI * cut / SR);
    const w = rnd();
    low += f * band; const high = w - low - 0.6 * band; band += f * high;
    ph += TAU * (420 * (1 - k * 0.75)) / SR;
    const env = Math.pow(1 - k, 1.7) * amp * Math.min(1, k * 20);
    const s = (band * 0.55 + Math.sin(ph) * 0.35) * env;
    add(i0 + i, s * 0.82, s * 0.82);
  }
}

function impact(t0, amp, f0) {
  if (SHIFT && t0 >= SH_FROM) t0 += SH;
  f0 = f0 || 52;
  const i0 = Math.floor(t0 * SR), n = Math.floor(0.5 * SR);
  let ph = 0;
  for (let i = 0; i < n && i0 + i < N; i++) {
    const t = i / SR;
    const f = f0 + 38 * Math.exp(-t / 0.055);
    ph += TAU * f / SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.17);
    const s = Math.sin(ph) * env * amp;
    add(i0 + i, s, s);
  }
}

function pop(t0, f0, amp, pan) {
  if (SHIFT && t0 >= SH_FROM) t0 += SH;
  pan = pan === undefined ? 0.5 : pan;
  const i0 = Math.floor(t0 * SR), n = Math.floor(0.1 * SR);
  let ph = 0;
  for (let i = 0; i < n && i0 + i < N; i++) {
    const t = i / SR;
    const f = 180 + f0 * Math.exp(-t / 0.03);
    ph += TAU * f / SR;
    const s = Math.sin(ph) * Math.min(1, t / 0.0015) * Math.exp(-t / 0.038) * amp;
    add(i0 + i, s * Math.cos(pan * Math.PI / 2), s * Math.sin(pan * Math.PI / 2));
  }
}

function tick(t0, amp, pan) {
  if (SHIFT && t0 >= SH_FROM) t0 += SH;
  pan = pan === undefined ? 0.5 : pan;
  const i0 = Math.floor(t0 * SR), n = Math.floor(0.022 * SR);
  let prev = 0;
  for (let i = 0; i < n && i0 + i < N; i++) {
    const t = i / SR;
    const w = rnd(); const hp = w - prev; prev = w;
    const s = hp * Math.min(1, t / 0.0008) * Math.exp(-t / 0.0055) * amp;
    add(i0 + i, s * Math.cos(pan * Math.PI / 2), s * Math.sin(pan * Math.PI / 2));
  }
}

function ping(t0, f, amp, pan, decay) {
  if (SHIFT && t0 >= SH_FROM) t0 += SH;
  const g = [Math.cos(pan * Math.PI / 2), Math.sin(pan * Math.PI / 2)];
  const i0 = Math.floor(t0 * SR), d = decay || 0.5, n = Math.floor(d * 4 * SR);
  for (let i = 0; i < n && i0 + i < N; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.003) * Math.exp(-t / d);
    const s = (Math.sin(TAU * f * t) + 0.25 * Math.sin(TAU * f * 2.01 * t) * Math.exp(-t / (d * 0.4))) * env * amp;
    add(i0 + i, s * g[0], s * g[1]);
  }
}

/* A0 / drop into A1 */
whoosh(0.0, 0.9, 0.05, 180, 620, 0.45, 0.55);
riser(4.65, 0.82, 0.075, 220, 1500);
downlifter(5.48, 0.55, 0.085);
impact(5.5, 0.26, 46);
whoosh(5.46, 0.75, 0.1, 700, 5200, 0.4, 0.6);
ping(5.62, 1568, 0.028, 0.34, 0.7); ping(5.68, 2093, 0.024, 0.66, 0.7);
whoosh(7.0, 0.8, 0.03, 2400, 5200, 0.3, 0.7);

/* A1 orb + panel */
whoosh(9.02, 0.5, 0.045, 500, 2200, 0.55, 0.45);
pop(9.14, 640, 0.05, 0.62);
pop(12.24, 720, 0.075, 0.66);
whoosh(12.28, 0.55, 0.075, 300, 2400, 0.6, 0.5);
impact(12.4, 0.09, 58);
[13.02, 13.2, 13.38, 13.56].forEach((tt, i) => { pop(tt, 1060 + i * 120, 0.038, 0.42 + i * 0.05); tick(tt + 0.02, 0.023, 0.5); });
riser(16.75, 0.55, 0.055, 260, 1400);
whoosh(16.95, 0.5, 0.08, 500, 3600, 0.55, 0.5);

/* A2 subjects / 106 / search / offline */
impact(17.3, 0.14, 54);
whoosh(17.3, 0.65, 0.06, 3000, 600, 0.5, 0.5);
for (let i = 0; i < 5; i++) pop(17.64 + i * 0.075, 880 + i * 90, 0.045, 0.4 + i * 0.05);
pop(18.58, 1320, 0.06, 0.5); ping(18.62, 1318, 0.022, 0.5, 0.5);
whoosh(19.3, 0.5, 0.055, 600, 2600, 0.4, 0.6);
[20.1, 20.24, 20.38, 20.52, 20.66, 20.8, 20.94, 21.08, 21.22, 21.36, 21.5, 21.64, 21.78, 21.92, 22.06].forEach((tt, i) => tick(tt, 0.02 + (i % 3) * 0.004, 0.3 + (i % 5) * 0.1));
ping(21.0, 1568, 0.024, 0.3, 0.6);
whoosh(22.62, 0.45, 0.055, 2200, 600, 0.4, 0.6);
/* search (retimed: 9 typed characters + result at 26.05, beat leaves at 28.17) */
SHIFT = false;
whoosh(22.98, 0.45, 0.05, 600, 2800, 0.5, 0.5);
[23.5, 23.75, 24.0, 24.25, 24.5, 24.75, 25.0, 25.25, 25.5].forEach((tt, i) => { tick(tt, 0.045 + (i % 3) * 0.006, 0.38 + (i % 5) * 0.05); pop(tt, 740 + i * 60, 0.03, 0.42); });
pop(26.05, 1180, 0.06, 0.5);
ping(26.10, 1760, 0.025, 0.36, 0.7); ping(26.18, 2349, 0.022, 0.64, 0.7);
pop(27.12, 1320, 0.03, 0.56);
whoosh(28.17, 0.45, 0.06, 2200, 600, 0.5, 0.5);
SHIFT = true;
/* PhET + offline (auto-shifted by SH) */
whoosh(26.08, 0.55, 0.055, 500, 2400, 0.62, 0.45);
[26.68, 27.32, 28.9].forEach((tt, i) => pop(tt, 900 + i * 80, 0.036, 0.58));
whoosh(28.9, 0.35, 0.04, 1400, 3600, 0.6, 0.5);
ping(28.96, 1568, 0.03, 0.6, 0.75); ping(29.02, 2093, 0.024, 0.4, 0.75);
riser(30.25, 0.52, 0.055, 240, 1500);

/* A3 neon speed */
downlifter(30.86, 0.56, 0.09);
impact(30.9, 0.2, 48);
whoosh(30.82, 0.72, 0.09, 4200, 600, 0.32, 0.68);
whoosh(30.98, 0.55, 0.045, 400, 2000, 0.6, 0.45);
[32.98, 33.17, 33.24, 33.43, 33.5].forEach((tt, i) => pop(tt, 760 + i * 90, 0.05, 0.32 + i * 0.08));
pop(34.5, 1300, 0.075, 0.4); impact(34.52, 0.085, 62); tick(34.58, 0.04, 0.42);
whoosh(35.92, 0.42, 0.05, 1800, 500, 0.55, 0.45);
/* low spec */
whoosh(36.14, 0.5, 0.05, 500, 2200, 0.6, 0.45);
for (let i = 0; i < 7; i++) tick(36.48 + i * 0.115, 0.022, 0.36);
ping(37.36, 1318, 0.03, 0.36, 0.65);
whoosh(37.2, 0.55, 0.03, 900, 2200, 0.3, 0.4);
whoosh(37.48, 0.75, 0.035, 1200, 3600, 0.45, 0.55);
pop(38.46, 980, 0.028, 0.4);
/* touch */
whoosh(40.16, 0.45, 0.05, 1800, 500, 0.5, 0.42);
whoosh(40.48, 0.5, 0.045, 500, 2000, 0.55, 0.45);
pop(40.84, 860, 0.04, 0.36);
pop(41.28, 1500, 0.065, 0.36); tick(41.32, 0.04, 0.36); ping(41.36, 1760, 0.018, 0.4, 0.4);
pop(41.96, 1380, 0.065, 0.36); tick(42.0, 0.04, 0.36); ping(42.04, 1568, 0.018, 0.4, 0.4);
riser(44.18, 0.55, 0.06, 220, 1400);
whoosh(44.35, 0.6, 0.09, 3600, 600, 0.55, 0.45);

/* A4 sunrise / import */
downlifter(44.72, 0.5, 0.075);
impact(44.78, 0.17, 50);
whoosh(44.82, 0.7, 0.065, 500, 3200, 0.55, 0.55);
[45.3, 45.42, 45.54, 45.66].forEach((tt, i) => { pop(tt, 820 + i * 100, 0.045, 0.42 + i * 0.05); tick(tt + 0.015, 0.025, 0.45); });
/* file launches + absorbs */
for (let i = 0; i < 4; i++) {
  whoosh(46.2 + i * 0.17, 0.42, 0.035, 700, 2800, 0.36 + i * 0.08, 0.55);
  pop(46.72 + i * 0.17, 540 + i * 50, 0.055, 0.55);
  tick(46.74 + i * 0.17, 0.04, 0.55);
}
whoosh(46.76, 0.6, 0.06, 600, 3600, 0.5, 0.55);
ping(47.16, 1568, 0.03, 0.5, 0.65); ping(47.24, 2093, 0.024, 0.45, 0.65);
[49.16, 49.27, 49.38, 49.49].forEach((tt, i) => pop(tt, 980 + i * 80, 0.035, 0.4 + i * 0.06));
riser(50.55, 0.6, 0.065, 220, 1600);
whoosh(50.8, 0.5, 0.085, 600, 4200, 0.5, 0.55);

/* A5 cosmic finale */
impact(51.15, 0.26, 44);
downlifter(51.18, 0.7, 0.09);
ping(51.46, 1047, 0.03, 0.36, 0.9); ping(51.54, 1568, 0.028, 0.64, 0.9);
whoosh(52.15, 0.85, 0.035, 1800, 5200, 0.35, 0.65);
pop(52.76, 920, 0.05, 0.5);
[52.98, 53.09, 53.2].forEach((tt, i) => pop(tt, 1080 + i * 110, 0.036, 0.42 + i * 0.08));
pop(54.02, 840, 0.055, 0.62);
[54.08, 54.14, 54.2].forEach((tt, i) => tick(tt, 0.025, 0.62));
riser(55.45, 0.55, 0.055, 220, 1400);
whoosh(55.72, 0.65, 0.07, 500, 3000, 0.5, 0.5);
impact(56.0, 0.17, 50);
ping(56.02, 1318, 0.03, 0.36, 0.8); ping(56.1, 1976, 0.026, 0.64, 0.8);
whoosh(56.32, 0.65, 0.045, 1200, 4200, 0.42, 0.58);
impact(56.7, 0.1, 54);
ping(56.72, 1568, 0.028, 0.42, 0.9); ping(56.8, 2093, 0.024, 0.6, 0.9);
ping(57.2, 1047, 0.03, 0.5, 1.2);

let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = peak > 0.9 ? 0.9 / peak : 1;
for (let i = 0; i < N; i++) { L[i] *= g; R[i] *= g; }
writeWav(path.join(__dirname, 'audio', 'sfx.wav'), L, R, SR);
console.log('SFX_OK peak_in=' + peak.toFixed(3), 'gain=' + g.toFixed(3));

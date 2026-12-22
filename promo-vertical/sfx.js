'use strict';
/* LabFloat vertical (Douyin) sound design — 59.6 s incl. 9.4 s live-demo chapter; events at >=29.05 shift by SH. */
const path = require('path');
const { writeWav } = require('./wavlib');
const SR = 48000, DUR = 59.6, N = Math.ceil(SR * DUR);
const SH = 9.4, SH_FROM = 29.05;
let SHIFT = true;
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

/* ---------- S0 cold open ---------- */
whoosh(0.0, 0.9, 0.05, 180, 620, 0.45, 0.55);
[0.42, 0.66, 0.9, 1.1].forEach((tt, i) => { pop(tt, 760 + i * 80, 0.032, 0.38 + i * 0.06); tick(tt + 0.02, 0.022, 0.45); });
[2.12, 2.78, 3.4].forEach((tt, i) => { tick(tt, 0.03, 0.42 + i * 0.07); pop(tt + 0.01, 1040 + i * 80, 0.032, 0.45 + i * 0.07); });
[4.34, 4.66, 4.98, 5.24, 5.50, 5.76].forEach((tt, i) => {
  const hi = i % 2 === 1;
  whoosh(tt, 0.19, 0.04, hi ? 1500 : 820, hi ? 4200 : 2300, hi ? 0.6 : 0.4, hi ? 0.4 : 0.6);
  tick(tt + 0.005, 0.036, hi ? 0.62 : 0.38);
  pop(tt + 0.01, hi ? 1240 : 900, 0.05, hi ? 0.62 : 0.38);
});
riser(5.52, 0.44, 0.062, 240, 1500);
downlifter(5.95, 0.55, 0.085); impact(5.98, 0.26, 46);
whoosh(5.94, 0.75, 0.1, 700, 5200, 0.4, 0.6);
ping(6.08, 1568, 0.028, 0.34, 0.7); ping(6.14, 2093, 0.024, 0.66, 0.7);

/* ---------- S1 brand / orb / panel ---------- */
pop(6.44, 640, 0.05, 0.55);
whoosh(6.95, 0.65, 0.05, 600, 3000, 0.5, 0.5);
ping(7.02, 1318, 0.028, 0.5, 0.8);
[8.2, 8.3, 8.4].forEach((tt, i) => { pop(tt, 1000 + i * 100, 0.038, 0.42 + i * 0.05); tick(tt + 0.02, 0.022, 0.5); });
whoosh(9.1, 0.5, 0.07, 1800, 500, 0.55, 0.45);
whoosh(9.55, 0.55, 0.06, 400, 2200, 0.5, 0.5);
pop(10.35, 720, 0.06, 0.6);
whoosh(10.64, 0.26, 0.03, 1300, 2700, 0.42, 0.58);
tick(10.68, 0.028, 0.48);
whoosh(11.44, 0.26, 0.03, 1300, 2700, 0.58, 0.42);
tick(11.48, 0.028, 0.52);
whoosh(12.14, 0.5, 0.075, 500, 3000, 0.55, 0.5);
pop(12.2, 980, 0.07, 0.6); ping(12.25, 1760, 0.024, 0.62, 0.6);
impact(12.42, 0.09, 58); whoosh(12.38, 0.65, 0.07, 300, 2400, 0.55, 0.5);
[12.95, 13.11, 13.27, 13.43].forEach((tt, i) => { pop(tt, 1060 + i * 120, 0.038, 0.42 + i * 0.05); tick(tt + 0.02, 0.023, 0.5); });
riser(17.55, 0.6, 0.055, 260, 1400);
whoosh(17.78, 0.5, 0.08, 500, 3600, 0.55, 0.5);
impact(18.12, 0.14, 54); whoosh(18.1, 0.65, 0.06, 3000, 600, 0.5, 0.5); downlifter(18.12, 0.5, 0.075);

/* ---------- S2 subjects / 106 / search ---------- */
[18.5, 18.57, 18.64, 18.71, 18.78].forEach((tt, i) => pop(tt, 880 + i * 90, 0.045, 0.4 + i * 0.05));
pop(19.34, 1320, 0.06, 0.5); ping(19.38, 1318, 0.022, 0.5, 0.5);
for (let i = 0; i < 5; i++) { tick(19.5 + i * 0.045, 0.024, 0.42 + i * 0.04); }
pop(20.2, 980, 0.04, 0.5);
whoosh(20.32, 0.45, 0.05, 600, 2400, 0.45, 0.55);
for (let i = 0; i < 15; i++) tick(20.42 + i * 0.08, 0.018 + (i % 3) * 0.004, 0.3 + (i % 5) * 0.1);
ping(21.62, 1568, 0.024, 0.3, 0.6);
for (let i = 0; i < 5; i++) { tick(20.64 + i * 0.08, 0.024, 0.36 + i * 0.04); pop(20.65 + i * 0.08, 900 + i * 70, 0.028, 0.4 + i * 0.04); }
whoosh(23.88, 0.5, 0.055, 2200, 600, 0.4, 0.6);
whoosh(23.98, 0.5, 0.05, 600, 2800, 0.5, 0.5);
[25.0, 25.23, 25.46, 25.69, 25.92, 26.15, 26.38, 26.61, 26.84].forEach((tt, i) => { tick(tt, 0.042 + (i % 3) * 0.006, 0.38 + (i % 5) * 0.05); pop(tt, 740 + i * 60, 0.028, 0.42); });
pop(27.05, 1180, 0.06, 0.5); ping(27.08, 1760, 0.025, 0.36, 0.7); ping(27.15, 2349, 0.022, 0.64, 0.7);
pop(27.95, 1320, 0.028, 0.5);
[27.72, 27.82, 27.92].forEach((tt, i) => pop(tt, 980 + i * 80, 0.032, 0.4 + i * 0.06));
riser(28.7, 0.55, 0.055, 240, 1500);

/* ---------- S3 offline / low spec / import ---------- */
downlifter(29.15, 0.55, 0.085); impact(29.2, 0.2, 48);
whoosh(29.12, 0.7, 0.09, 4200, 600, 0.32, 0.68);
whoosh(29.3, 0.55, 0.045, 400, 2000, 0.6, 0.45);
pop(29.6, 860, 0.045, 0.55);
pop(30.58, 1320, 0.05, 0.55); ping(30.62, 1568, 0.022, 0.55, 0.6);
pop(30.74, 1040, 0.055, 0.5); ping(31.24, 1760, 0.024, 0.5, 0.6);
whoosh(33.35, 0.5, 0.05, 1800, 500, 0.5, 0.45);
whoosh(33.72, 0.5, 0.05, 500, 2200, 0.55, 0.45);
for (let i = 0; i < 7; i++) tick(34.02 + i * 0.2, 0.022, 0.36);
ping(35.48, 1318, 0.03, 0.36, 0.65);
whoosh(35.36, 0.55, 0.03, 900, 2200, 0.3, 0.4);
whoosh(35.55, 0.65, 0.035, 1200, 3600, 0.45, 0.55);
pop(35.9, 980, 0.028, 0.4);
whoosh(37.42, 0.45, 0.05, 1800, 500, 0.5, 0.42);
whoosh(37.7, 0.5, 0.045, 500, 2000, 0.55, 0.45);
[38.2, 38.29, 38.38].forEach((tt, i) => pop(tt, 1000 + i * 90, 0.036, 0.42 + i * 0.05));
SHIFT = false;
/* ---------- S3 import — real-time events (47.2 – 52.1) ---------- */
tick(47.94, 0.028, 0.58); pop(48.0, 860, 0.04, 0.6);
tick(48.22, 0.045, 0.52); pop(48.22, 1040, 0.05, 0.55);
whoosh(48.38, 0.95, 0.03, 600, 1500, 0.52, 0.48);
pop(48.44, 1280, 0.03, 0.46);
tick(49.52, 0.05, 0.5); pop(49.54, 1180, 0.06, 0.5); ping(49.58, 1568, 0.024, 0.5, 0.6);
whoosh(49.56, 0.42, 0.04, 1900, 750, 0.5, 0.5);
pop(49.74, 1000, 0.04, 0.45); ping(49.76, 1760, 0.022, 0.42, 0.62);
pop(50.05, 1320, 0.055, 0.5); ping(50.1, 2093, 0.028, 0.55, 0.7);
pop(50.2, 1480, 0.03, 0.58);

/* ---------- S4 finale — real-time events (52.1 – 59.6) ---------- */
riser(51.45, 0.62, 0.065, 220, 1600);
whoosh(51.7, 0.5, 0.085, 600, 4200, 0.5, 0.55);
impact(52.12, 0.26, 44); downlifter(52.14, 0.7, 0.09);
ping(52.3, 1047, 0.03, 0.36, 0.9); ping(52.38, 1568, 0.028, 0.64, 0.9);
pop(52.72, 920, 0.05, 0.5); ping(52.76, 1760, 0.028, 0.45, 0.75);
for (let i = 0; i < 4; i++) whoosh(53.55 + i * 0.16, 0.3, 0.026, 2200 - i * 180, 850, 0.55 - i * 0.04, 0.45 + i * 0.03);
whoosh(54.58, 0.55, 0.05, 1200, 4200, 0.42, 0.58);
impact(54.72, 0.1, 54);
ping(54.92, 1568, 0.028, 0.42, 0.9); ping(55.14, 1760, 0.03, 0.56, 0.95);
ping(55.9, 1047, 0.025, 0.5, 1.0);
ping(56.7, 1568, 0.028, 0.42, 0.9); ping(56.78, 2093, 0.022, 0.6, 0.9);
ping(58.0, 1318, 0.02, 0.5, 1.2);

/* ---------- live-demo chapter (29.3 – 38.7): real-time events ---------- */
SHIFT = false;
whoosh(29.1, 0.42, 0.055, 900, 2800, 0.45, 0.55);
pop(29.34, 980, 0.05, 0.5);
whoosh(29.36, 0.55, 0.045, 400, 1900, 0.5, 0.5);
tick(29.82, 0.05, 0.5); pop(29.82, 760, 0.045, 0.55);
tick(30.52, 0.05, 0.55); pop(30.52, 820, 0.045, 0.55);
for (let i = 0; i < 9; i++) { const tt = 31.04 + i * 0.1222; tick(tt, 0.04 + (i % 3) * 0.006, 0.38 + (i % 5) * 0.05); pop(tt, 740 + i * 60, 0.028, 0.42); }
tick(32.48, 0.04, 0.5); pop(32.48, 1180, 0.065, 0.5); ping(32.5, 1568, 0.026, 0.5, 0.65);
whoosh(32.54, 0.6, 0.035, 900, 2600, 0.4, 0.6);
pop(33.78, 920, 0.04, 0.5); ping(33.78, 1760, 0.024, 0.5, 0.6);
tick(34.43, 0.045, 0.5); pop(34.43, 1000, 0.05, 0.5);
tick(35.16, 0.045, 0.5); pop(35.16, 1060, 0.052, 0.5); whoosh(35.16, 0.4, 0.03, 1400, 3200, 0.5, 0.5);
tick(36.56, 0.048, 0.5); pop(36.56, 1120, 0.055, 0.5); ping(36.6, 1568, 0.026, 0.5, 0.65);
riser(38.05, 0.55, 0.06, 240, 1500);
whoosh(38.34, 0.5, 0.085, 600, 4200, 0.5, 0.55);
SHIFT = true;

let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = peak > 0.9 ? 0.9 / peak : 1;
for (let i = 0; i < N; i++) { L[i] *= g; R[i] *= g; }
writeWav(path.join(__dirname, 'audio', 'sfx.wav'), L, R, SR);
console.log('SFX_OK peak_in=' + peak.toFixed(3), 'gain=' + g.toFixed(3));

'use strict';
/* LabFloat v3 score — 104 BPM luminous modern pop / ambient-electronic, original synthesis, 62.0 s */
const path = require('path');
const { writeWav } = require('./wavlib');

const SR = 48000, DUR = 64.3333, N = Math.ceil(SR * DUR);
const SH = 2.3333;
const L = new Float32Array(N), R = new Float32Array(N);
const TAU = Math.PI * 2;
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
const panG = (p) => [Math.cos(p * Math.PI / 2), Math.sin(p * Math.PI / 2)];
let seed = 20261222;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
function add(i, l, r) { if (i >= 0 && i < N) { L[i] += l; R[i] += r; } }

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function seg(x, a, b) { return clamp((x - a) / (b - a), 0, 1); }

function padNote(t0, dur, f, amp, pan, bright) {
  const i0 = Math.floor(t0 * SR), n = Math.floor((dur + 0.55) * SR), g = panG(pan);
  const b = bright || 0;
  for (let i = 0; i < n && i0 + i < N; i++) {
    const t = i / SR;
    const a = Math.min(1, t / 0.28) * Math.min(1, Math.max(0, (dur + 0.55 - t) / 0.55));
    if (a <= 0) continue;
    const w = 0.0032 * Math.sin(t * 0.7 + pan * 5);
    const f1 = f * (1 + w), f2 = f * (1 - w);
    const s1 = Math.sin(TAU * f1 * t) + (0.22 + 0.1 * b) * Math.sin(2 * TAU * f1 * t) + (0.06 + 0.05 * b) * Math.sin(3 * TAU * f1 * t) + 0.02 * Math.sin(4 * TAU * f1 * t);
    const s2 = Math.sin(TAU * f2 * t) + 0.18 * Math.sin(2 * TAU * f2 * t) + 0.04 * Math.sin(3 * TAU * f2 * t);
    add(i0 + i, (s1 * 0.62 + s2 * 0.38 * g[0]) * amp * a, (s1 * 0.38 + s2 * 0.62 * g[1]) * amp * a);
  }
}

/* bright bell-pluck with stereo dotted-eighth delay */
function pluck(t0, f, amp, pan, decay, bright) {
  decay = decay || 0.17; bright = bright === undefined ? 1 : bright;
  const i0 = Math.floor(t0 * SR), n = Math.floor(decay * 5.5 * SR), g = panG(pan);
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / decay);
    buf[i] = (Math.sin(TAU * f * t) + 0.36 * bright * Math.sin(2 * TAU * f * t) * Math.exp(-t / (decay * 0.5)) + 0.14 * bright * Math.sin(3 * TAU * f * t) * Math.exp(-t / (decay * 0.32)) + 0.04 * Math.sin(4 * TAU * f * t) * Math.exp(-t / (decay * 0.2))) * env;
  }
  const d1 = Math.floor(0.4327 * SR), d2 = Math.floor(0.8654 * SR);
  for (let i = 0; i < n; i++) {
    const v = buf[i] * amp;
    add(i0 + i, v * g[0], v * g[1]);
    if (i0 + i + d1 < N) add(i0 + i + d1, v * 0.22 * g[1], v * 0.22 * g[0]);
    if (i0 + i + d2 < N) add(i0 + i + d2, v * 0.085 * g[0], v * 0.085 * g[1]);
  }
}

function felt(t0, f, amp, pan, decay) {
  decay = decay || 0.8;
  const i0 = Math.floor(t0 * SR), n = Math.floor(decay * 4.5 * SR), g = panG(pan);
  for (let i = 0; i < n && i0 + i < N; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.007) * Math.exp(-t / decay);
    const s = (Math.sin(TAU * f * t) + 0.25 * Math.sin(2 * TAU * f * t) * Math.exp(-t / (decay * 0.5)) + 0.06 * Math.sin(3 * TAU * f * t) * Math.exp(-t / (decay * 0.3))) * env * amp;
    const k = i * 0 + 0;
    add(i0 + i, s * g[0], s * g[1]);
  }
}

function bassNote(t0, dur, f, amp) {
  const i0 = Math.floor(t0 * SR), n = Math.floor(dur * SR);
  for (let i = 0; i < n && i0 + i < N; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.008) * Math.min(1, Math.max(0, (dur - t) / 0.07));
    const s = Math.sin(TAU * f * t) + 0.3 * Math.sin(2 * TAU * f * t) * Math.exp(-t / 0.12) + 0.1 * Math.sin(3 * TAU * f * t) * Math.exp(-t / 0.06);
    add(i0 + i, s * amp * env * 0.7, s * amp * env * 0.7);
  }
}

function kick(t0, amp) {
  const i0 = Math.floor(t0 * SR), n = Math.floor(0.3 * SR);
  let ph = 0;
  for (let i = 0; i < n && i0 + i < N; i++) {
    const t = i / SR;
    const f = 46 + 84 * Math.exp(-t / 0.035);
    ph += TAU * f / SR;
    let s = Math.sin(ph) * Math.min(1, t / 0.002) * Math.exp(-t / 0.115);
    if (t < 0.004) s += rnd() * 0.18;
    add(i0 + i, s * amp, s * amp);
  }
}

function clap(t0, amp, pan) {
  const g = panG(pan === undefined ? 0.5 : pan);
  const i0 = Math.floor(t0 * SR), n = Math.floor(0.16 * SR);
  const f = 2 * Math.sin(Math.PI * 1550 / SR), q = 0.35;
  let low = 0, band = 0;
  for (let i = 0; i < n && i0 + i < N; i++) {
    const t = i / SR;
    const w = rnd();
    low += f * band; const high = w - low - q * band; band += f * high;
    let env = 0;
    const ks = [0, 0.009, 0.019, 0.029];
    for (let k = 0; k < ks.length; k++) if (t >= ks[k]) env += Math.exp(-(t - ks[k]) / 0.016) * 0.5;
    if (t > 0.034) env += Math.exp(-(t - 0.034) / 0.045) * 0.45;
    const v = band * env * amp;
    add(i0 + i, v * g[0], v * g[1]);
  }
}

function hat(t0, amp, pan, open) {
  const decay = open ? 0.075 : 0.022;
  const g = panG(pan), i0 = Math.floor(t0 * SR), n = Math.floor(decay * 5 * SR);
  let prev = 0;
  for (let i = 0; i < n && i0 + i < N; i++) {
    const t = i / SR;
    const w = rnd(); const hp = w - prev; prev = w;
    const s = hp * Math.min(1, t / 0.001) * Math.exp(-t / decay) * amp;
    add(i0 + i, s * g[0], s * g[1]);
  }
}

function glass(t0, f, amp, pan, decay) {
  const g = panG(pan), i0 = Math.floor(t0 * SR), d = decay || 1.5, n = Math.floor(d * 4 * SR);
  for (let i = 0; i < n && i0 + i < N; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.005) * Math.exp(-t / d);
    const s = Math.sin(TAU * f * t) + 0.32 * Math.sin(TAU * f * 2.01 * t) * Math.exp(-t / (d * 0.5)) + 0.1 * Math.sin(TAU * f * 3.03 * t) * Math.exp(-t / (d * 0.3));
    add(i0 + i, s * env * amp * g[0], s * env * amp * g[1]);
  }
}

/* C major: Cmaj9 / Am9 / Fmaj9 / G6/9 */
const CH = [
  { bass: 36, notes: [48, 55, 59, 62, 64] }, // Cmaj9
  { bass: 33, notes: [45, 52, 55, 59, 60] }, // Am9
  { bass: 41, notes: [48, 53, 57, 60, 64] }, // Fmaj9
  { bass: 43, notes: [43, 50, 55, 59, 64] }  // G6/9
];
const BPM = 104, BEAT = 60 / BPM, BAR = BEAT * 4, OFF = 0.8846;
const S16 = BEAT / 4, S8 = BEAT / 2;

function arc(t) {
  if (t < 3.19) return { z: 'pre', kick: 0, kick4: 0, bass: 0.18, hats: 0, arp: 0.36, pluck: 0.5, clap: 0, pad: 0.55, keys: 0.55, str: 0 };
  if (t < 5.5) return { z: 'build', kick: 0, kick4: 0, bass: 0.35, hats: 0.34, arp: 0.62, pluck: 0.72, clap: 0, pad: 0.74, keys: 0.6, str: 0.2 };
  if (t < 12.4) return { z: 'a1', kick: 0.64, kick4: 0, bass: 0.74, hats: 0.52, arp: 0.7, pluck: 0.78, clap: 0.26, pad: 0.78, keys: 0.62, str: 0.3 };
  if (t < 17.3) return { z: 'a1b', kick: 0.76, kick4: 1, bass: 0.82, hats: 0.68, arp: 0.86, pluck: 0.86, clap: 0.55, pad: 0.84, keys: 0.64, str: 0.36 };
  if (t < 22.95) return { z: 'a2', kick: 0.66, kick4: 1, bass: 0.78, hats: 0.62, arp: 0.86, pluck: 0.84, clap: 0.44, pad: 0.9, keys: 0.68, str: 0.4 };
  if (t < 26.15 + SH) return { z: 'a2b', kick: 0.56, kick4: 1, bass: 0.7, hats: 0.5, arp: 0.82, pluck: 0.74, clap: 0.34, pad: 0.94, keys: 0.7, str: 0.46 };
  if (t < 30.5 + SH) return { z: 'a2c', kick: 0.56, kick4: 1, bass: 0.68, hats: 0.44, arp: 0.82, pluck: 0.72, clap: 0.3, pad: 0.96, keys: 0.66, str: 0.5 };
  if (t < 36.2 + SH) return { z: 'a3', kick: 0.92, kick4: 1, bass: 0.9, hats: 0.84, arp: 0.95, pluck: 0.86, clap: 0.68, pad: 0.76, keys: 0.54, str: 0.26 };
  if (t < 40.45 + SH) return { z: 'a3b', kick: 0.9, kick4: 1, bass: 0.9, hats: 0.86, arp: 0.95, pluck: 0.86, clap: 0.66, pad: 0.78, keys: 0.52, str: 0.28 };
  if (t < 44.8 + SH) return { z: 'a3c', kick: 0.92, kick4: 1, bass: 0.9, hats: 0.9, arp: 0.98, pluck: 0.88, clap: 0.7, pad: 0.82, keys: 0.52, str: 0.3 };
  if (t < 48.1 + SH) return { z: 'a4', kick: 0.74, kick4: 1, bass: 0.78, hats: 0.78, arp: 0.96, pluck: 0.94, clap: 0.58, pad: 0.96, keys: 0.72, str: 0.45 };
  if (t < 51.15 + SH) return { z: 'a4b', kick: 0.72, kick4: 1, bass: 0.76, hats: 0.82, arp: 0.98, pluck: 0.96, clap: 0.62, pad: 1.0, keys: 0.74, str: 0.5 };
  if (t < 57.85 + SH) return { z: 'a5', kick: 0.94, kick4: 1, bass: 0.88, hats: 0.86, arp: 0.96, pluck: 0.9, clap: 0.72, pad: 1.06, keys: 0.8, str: 0.56 };
  return { z: 'out', kick: 0.46, kick4: 0, bass: 0.52, hats: 0.32, arp: 0.68, pluck: 0.82, clap: 0.28, pad: 1.12, keys: 0.9, str: 0.62 };
}

function chordIdx(b) {
  if (b === 0) return 1; // Am9
  if (b === 1) return 2; // Fmaj9
  return (b - 2 + 4) % 4; // C, Am, F, G cycling
}

const ARPS = [
  [0, 2, 4, 2, 3, 1, 4, 2, 0, 2, 5, 3, 4, 2, 3, 1],
  [0, 3, 2, 4, 1, 3, 5, 2, 0, 4, 2, 3, 5, 1, 4, 2],
  [2, 0, 3, 1, 5, 2, 4, 3, 1, 3, 0, 4, 2, 5, 3, 1]
];
const KEYS = [
  [0, 0.0, 3], [1, 1.154, 4], [2, 1.731, 2], [3, 2.596, 3] // beat offsets for melody feel
];

const T0 = 0.6, T1 = 61.9;
// count bars from grid start
const FIRST_BAR = 0;
const LAST_BAR = Math.ceil((DUR - OFF) / BAR);

/* pre-drone for the opening 0 - 5.5 */
padNote(0, 5.6, midi(33), 0.09, 0.5, 0.2);
padNote(0.4, 5.2, midi(45), 0.05, 0.35, 0.1);
padNote(2.9, 2.7, midi(41), 0.06, 0.62, 0.2);
// low sub pulse under cold open
for (let i = 0; i < 7; i++) bassNote(0.25 + i * 0.77, 0.36, midi(33), 0.08);
// tense ticks before the drop
for (let i = 0; i < 12; i++) hat(3.2 + i * 0.192, 0.018 + i * 0.0024, i % 2 ? 0.62 : 0.38, 0);

for (let b = 0; b < LAST_BAR; b++) {
  const s = OFF + b * BAR;
  if (s > DUR - 0.3) break;
  const sMid = s + BAR * 0.5;
  const a = arc(s + 0.04);
  const ci = chordIdx(b);
  const ch = CH[ci];

  /* pads */
  for (let k = 0; k < 5; k++) padNote(s, BAR * 0.98, midi(ch.notes[k]), 0.032 * a.pad, k % 2 ? 0.64 : 0.36, 0.55);

  /* strings */
  if (a.str > 0) {
    padNote(s, BAR, midi(ch.notes[1] + 12), 0.018 * a.str, 0.3, 1.0);
    padNote(s, BAR, midi(ch.notes[3] + 12), 0.016 * a.str, 0.7, 1.0);
    padNote(s, BAR, midi(ch.notes[2] + 24), 0.011 * a.str, 0.48, 0.9);
  }

  /* kick */
  if (a.kick > 0) {
    if (a.kick4) {
      for (let q = 0; q < 4; q++) kick(s + q * BEAT, (q === 0 || q === 2 ? 0.235 : 0.17) * a.kick);
    } else {
      kick(s, 0.235 * a.kick); kick(s + 2 * BEAT, 0.17 * a.kick);
    }
  }

  /* claps / snaps on 2 & 4 */
  if (a.clap > 0) {
    clap(s + BEAT, 0.12 * a.clap, 0.46);
    clap(s + 3 * BEAT, 0.13 * a.clap, 0.54);
  }

  /* hats: 8ths (closed) + 16th ghosts as energy rises */
  if (a.hats > 0) {
    for (let j = 0; j < 8; j++) {
      const off = j % 2 === 1;
      hat(s + j * S8, (off ? 0.05 : 0.028) * a.hats, j % 2 ? 0.62 : 0.38, off && a.hats > 0.75);
      if (a.hats > 0.72 && j % 2 === 0) hat(s + j * S8 + S16, 0.015 * a.hats, 0.56, 0);
    }
  }

  /* bass groove */
  if (a.bass > 0) {
    const hits = [[0, 0.42, 0], [S8, 0.22, 0], [2 * S8, 0.4, 12], [3 * S8, 0.22, 0], [4 * S8, 0.4, 0], [5 * S8, 0.22, 0], [6 * S8, 0.36, 7], [7 * S8, 0.2, 0]];
    for (let h = 0; h < hits.length; h++) {
      if (a.z === 'pre' && h % 2) continue;
      bassNote(s + hits[h][0], hits[h][1], midi(ch.bass + hits[h][2]), 0.078 * a.bass);
    }
    // sidechain-style pump via low-level sine swell on offbeat (skip; pads constant)
  }

  /* bright 16th arpeggio */
  const tones = [ch.notes[0] + 12, ch.notes[1] + 12, ch.notes[2] + 12, ch.notes[3] + 12, ch.notes[4] + 12, ch.notes[2] + 24, ch.notes[3] + 24, ch.notes[4] + 24];
  const pat = ARPS[b % 3];
  const arpN = a.z === 'pre' ? 8 : 16;
  for (let j = 0; j < arpN; j++) {
    if (a.z === 'pre' && j % 2 === 1) continue;
    if (a.z === 'build' && a.arp < 0.7 && j > 10) continue;
    const tt = s + j * S16;
    const idx = pat[j % 16];
    const accent = j % 4 === 0 ? 1.25 : (j % 2 === 0 ? 0.92 : 0.7);
    const amp = 0.042 * a.pluck * accent * (a.z === 'pre' ? 0.68 : 1);
    pluck(tt, midi(tones[idx]), amp, j % 2 ? 0.64 : 0.36, 0.115, 1.0);
    if (j % 8 === 6) pluck(tt + 0.004, midi(tones[(idx + 2) % 8] + 12), amp * 0.5, 0.5, 0.19, 0.8);
  }

  /* warm keys / motif */
  if (a.keys > 0) {
    const kt = KEYS[b % 4];
    felt(s + 0.0, midi(ch.notes[4] + 12), 0.075 * a.keys, 0.42, 0.85);
    felt(s + BEAT * 2, midi(ch.notes[3] + 12), 0.058 * a.keys, 0.58, 0.8);
    if (a.keys > 0.68) {
      felt(s + BEAT * 3 + S8 * 0.5, midi(ch.notes[2] + 24), 0.042 * a.keys, 0.5, 0.95);
    }
  }

  /* glass sparkle at phrase starts */
  if (b % 2 === 1 && a.z !== 'pre') {
    glass(s + 0.02, midi(ch.notes[4] + 24), 0.028 * a.pluck, b % 4 === 1 ? 0.34 : 0.66, 1.35);
  }
}

/* accent chimes on key story beats */
[[5.5, [84, 88, 91]], [17.3, [84, 88]], [20.0, [86, 91]], [26.05, [88, 91]], [26.4 + SH, [84, 88]],
 [30.9 + SH, [81, 88]], [37.3 + SH, [86, 91]], [44.8 + SH, [84, 88]], [48.0 + SH, [86, 91]], [51.15 + SH, [84, 88, 91, 96]],
 [56.0 + SH, [86, 91, 95]], [57.0 + SH, [88, 93, 96]]].forEach(function (a) {
  for (let i = 0; i < a[1].length; i++) glass(a[0] + i * 0.045, midi(a[1][i]), 0.032, i % 2 ? 0.62 : 0.38, 1.7);
});

/* final chord bloom at tagline */
padNote(56.0 + SH, 2.4, midi(48), 0.06, 0.4, 0.8);
padNote(56.0 + SH, 2.4, midi(55), 0.05, 0.6, 0.8);
padNote(56.0 + SH, 2.4, midi(62), 0.045, 0.5, 0.8);
padNote(56.0 + SH, 2.4, midi(67), 0.04, 0.42, 0.8);
padNote(56.0 + SH, 2.6, midi(76), 0.03, 0.58, 0.8);

/* master fades + normalize */
let peak = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  let g = 1;
  if (t < 0.55) g = Math.pow(t / 0.55, 1.2);
  if (t > 58.3 + SH) g = Math.max(0, (61.85 + SH - t) / 3.55);
  L[i] *= g; R[i] *= g;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const norm = peak > 0 ? 0.86 / peak : 1;
for (let i = 0; i < N; i++) { L[i] *= norm; R[i] *= norm; }
writeWav(path.join(__dirname, 'audio', 'music.wav'), L, R, SR);
console.log('MUSIC_OK peak_in=' + peak.toFixed(3), 'norm=' + norm.toFixed(3), 'dur=' + DUR);

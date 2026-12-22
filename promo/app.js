/* LabFloat brand film v3 — deterministic motion timeline (window.__seek(t)) */
(function () {
  'use strict';
  var P = window.P;
  var $ = P.$;
  var DUR = 64.3333;
  var SH = 2.3333;                     // one-bar hold added for the longer 9-char search query
  var SEARCH_END_OLD = 25.88;          // original moment when Beat 3 starts to leave
  var T_SWITCH = SEARCH_END_OLD + SH;  // 28.2133
  var TAU = Math.PI * 2;

  function timeline(t) {
    if (t <= 22.96) return t;
    if (t >= T_SWITCH) return t - SH;
    return 22.96 + (t - 22.96) * (SEARCH_END_OLD - 22.96) / (T_SWITCH - 22.96);
  }

  var SUBS = [
    [0.70, 4.47, '讲到一半，切出课件找实验。课堂，不该被打断。'],
    [5.65, 3.28, 'LabFloat。把实验室，浮在课件上。'],
    [9.35, 2.69, '一颗悬浮球，常驻所有窗口之上。'],
    [12.45, 4.71, '点一下，展开。缩放、透明、贴边，都不挡板书。'],
    [17.65, 1.33, '先选你教的学科。'],
    [19.40, 3.40, '一百零六个 PhET 互动模拟，即刻就位。'],
    [23.25, 4.50, '搜「物质的跨膜运输方式」，膜转运虚拟实验台立刻出现。'],
    [28.7333, 3.99, '打开一次，自动缓存。断网，也照常上课。'],
    [33.3833, 4.94, '常用实验，一个快捷键直达。Alt 加 Shift 加一，切换。'],
    [38.8333, 3.85, '低配电脑？收起就不占用，待机内存减半。'],
    [43.1833, 3.56, '触控大屏，防误触。板书，更从容。'],
    [47.5833, 5.65, '自己的实验，拖进来就能用。免安装，免管理员，每个窗口都能用。'],
    [53.7833, 3.97, 'LabFloat，开源免费。GitHub 搜索 LabFloat。'],
    [58.3333, 2.32, '让每一页课件，都能长出实验。']
  ];

  var CHAPTERS = [
    { id: 'a0', a: 0, b: 5.5, tone: 'dark', no: '01', name: '被切碎的课堂' },
    { id: 'a1', a: 5.5, b: 17.3, tone: 'dark', no: '02', name: '悬浮球 · 一颗就位' },
    { id: 'a2', a: 17.3, b: 30.9, tone: 'light', no: '03', name: '学科 · 106 · 离线' },
    { id: 'a3', a: 30.9, b: 44.8, tone: 'dark', no: '04', name: '课堂效率 · 低配友好' },
    { id: 'a4', a: 44.8, b: 51.15, tone: 'light', no: '05', name: '你的实验 · 每个窗口' },
    { id: 'a5', a: 51.15, b: 62.0, tone: 'dark', no: '06', name: '开源 · 让课件长出实验' }
  ];

  function clamp(v, a, b) { if (a === undefined) a = 0; if (b === undefined) b = 1; return v < a ? a : (v > b ? b : v); }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }
  function eo(k) { k = clamp(k); return 1 - Math.pow(1 - k, 3); }
  function eo5(k) { k = clamp(k); return 1 - Math.pow(1 - k, 5); }
  function eio(k) { k = clamp(k); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function spring(k) { if (k <= 0) return 0; if (k >= 1) return 1; return 1 - Math.exp(-7.6 * k) * Math.cos(k * Math.PI * 2.15); }
  function op(el, v) { if (el) el.style.opacity = clamp(v).toFixed(3); }
  function tf(el, v) { if (el) el.style.transform = v; }
  function flt(el, v) { if (el) el.style.filter = v; }
  function win(t, a, b, fi, fo) { fi = fi || 0.3; fo = fo || 0.3; return seg(t, a, a + fi) * (1 - seg(t, b - fo, b)); }
  function setText(el, s) { if (el && el.textContent !== s) el.textContent = s; }
  function pop(el, t, t0, d, dy, s0) {
    if (!el) return;
    d = d || 0.55; dy = dy === undefined ? 30 : dy; s0 = s0 === undefined ? 0.88 : s0;
    var k = clamp(spring(seg(t, t0 - 0.12, t0 + d)));
    op(el, seg(t, t0 - 0.12, t0 + 0.12));
    tf(el, 'translate3d(0,' + ((1 - k) * dy).toFixed(1) + 'px,0) scale(' + (s0 + (1 - s0) * k).toFixed(4) + ')');
  }
  function slideIn(el, t, t0, d, dy) {
    if (!el) return;
    d = d || 0.7; dy = dy === undefined ? 70 : dy;
    var k = eo5(seg(t, t0, t0 + d));
    op(el, seg(t, t0, t0 + 0.22));
    tf(el, 'translate3d(0,' + ((1 - k) * dy).toFixed(1) + 'px,0)');
    flt(el, 'blur(' + ((1 - k) * 7).toFixed(2) + 'px)');
  }
  function hashf(i, s) { var x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); }

  /* =====================================================================
     CANVAS WORLDS (background aura + sparkle bursts)
     ===================================================================== */
  var fx = $('#fx'), fx2 = $('#fx2');
  var cx = fx.getContext('2d'), c2 = fx2.getContext('2d');
  var W = 960, H = 540;

  function mkPal(base, dark, blobs) { return { base: base, dark: dark, blobs: blobs }; }
  var PAL = [
    mkPal([5, 6, 12], true, [
      { c: [37, 99, 235], a: 0.62, x: 0.72, y: 0.42, r: 0.62, sx: 0.06, sy: 0.05, sp: 0.23, ph: 0.0 },
      { c: [34, 211, 238], a: 0.26, x: 0.22, y: 0.74, r: 0.50, sx: 0.08, sy: 0.06, sp: 0.31, ph: 1.7 },
      { c: [124, 77, 255], a: 0.34, x: 0.60, y: 0.88, r: 0.56, sx: 0.05, sy: 0.06, sp: 0.27, ph: 3.1 },
      { c: [255, 90, 140], a: 0.12, x: 0.94, y: 0.16, r: 0.38, sx: 0.04, sy: 0.05, sp: 0.21, ph: 4.2 },
      { c: [10, 30, 90], a: 0.5, x: 0.06, y: 0.08, r: 0.5, sx: 0.03, sy: 0.04, sp: 0.19, ph: 2.3 }
    ]),
    mkPal([4, 7, 16], true, [
      { c: [36, 96, 255], a: 0.58, x: 0.68, y: 0.40, r: 0.62, sx: 0.06, sy: 0.05, sp: 0.24, ph: 0.14 },
      { c: [0, 200, 255], a: 0.32, x: 0.22, y: 0.28, r: 0.50, sx: 0.07, sy: 0.05, sp: 0.3, ph: 1.9 },
      { c: [124, 88, 255], a: 0.34, x: 0.86, y: 0.84, r: 0.56, sx: 0.05, sy: 0.06, sp: 0.26, ph: 3.3 },
      { c: [255, 110, 170], a: 0.14, x: 0.48, y: 0.06, r: 0.36, sx: 0.05, sy: 0.04, sp: 0.2, ph: 4.4 },
      { c: [8, 24, 78], a: 0.48, x: 0.06, y: 0.86, r: 0.52, sx: 0.04, sy: 0.05, sp: 0.21, ph: 2.6 }
    ]),
    mkPal([240, 244, 252], false, [
      { c: [124, 176, 255], a: 0.52, x: 0.84, y: 0.12, r: 0.58, sx: 0.06, sy: 0.05, sp: 0.22, ph: 0.2 },
      { c: [255, 183, 150], a: 0.5, x: 0.08, y: 0.84, r: 0.56, sx: 0.06, sy: 0.05, sp: 0.28, ph: 1.6 },
      { c: [150, 232, 205], a: 0.46, x: 0.72, y: 0.9, r: 0.5, sx: 0.05, sy: 0.05, sp: 0.3, ph: 3.0 },
      { c: [185, 165, 255], a: 0.42, x: 0.28, y: 0.2, r: 0.52, sx: 0.06, sy: 0.05, sp: 0.24, ph: 4.0 },
      { c: [255, 255, 255], a: 0.7, x: 0.5, y: 0.5, r: 0.5, sx: 0.03, sy: 0.03, sp: 0.18, ph: 2.2 }
    ]),
    mkPal([8, 10, 15], true, [
      { c: [0, 220, 200], a: 0.34, x: 0.16, y: 0.32, r: 0.5, sx: 0.06, sy: 0.05, sp: 0.24, ph: 0.3 },
      { c: [40, 110, 255], a: 0.46, x: 0.8, y: 0.28, r: 0.6, sx: 0.05, sy: 0.05, sp: 0.27, ph: 1.8 },
      { c: [160, 255, 90], a: 0.24, x: 0.56, y: 0.88, r: 0.44, sx: 0.06, sy: 0.05, sp: 0.29, ph: 3.2 },
      { c: [255, 150, 60], a: 0.2, x: 0.08, y: 0.86, r: 0.42, sx: 0.05, sy: 0.05, sp: 0.22, ph: 4.3 },
      { c: [120, 80, 255], a: 0.26, x: 0.44, y: 0.12, r: 0.4, sx: 0.04, sy: 0.04, sp: 0.2, ph: 2.5 }
    ]),
    mkPal([248, 244, 238], false, [
      { c: [112, 165, 255], a: 0.48, x: 0.15, y: 0.2, r: 0.55, sx: 0.06, sy: 0.05, sp: 0.22, ph: 0.5 },
      { c: [255, 165, 112], a: 0.55, x: 0.82, y: 0.28, r: 0.58, sx: 0.05, sy: 0.05, sp: 0.27, ph: 1.9 },
      { c: [255, 120, 170], a: 0.34, x: 0.56, y: 0.88, r: 0.45, sx: 0.05, sy: 0.05, sp: 0.3, ph: 3.3 },
      { c: [120, 225, 196], a: 0.4, x: 0.92, y: 0.82, r: 0.48, sx: 0.05, sy: 0.05, sp: 0.25, ph: 4.1 },
      { c: [255, 255, 255], a: 0.6, x: 0.5, y: 0.45, r: 0.45, sx: 0.03, sy: 0.03, sp: 0.2, ph: 2.4 }
    ]),
    mkPal([4, 5, 12], true, [
      { c: [40, 100, 255], a: 0.62, x: 0.24, y: 0.36, r: 0.62, sx: 0.06, sy: 0.05, sp: 0.23, ph: 0.1 },
      { c: [0, 210, 255], a: 0.38, x: 0.76, y: 0.30, r: 0.52, sx: 0.06, sy: 0.05, sp: 0.29, ph: 1.8 },
      { c: [130, 80, 255], a: 0.45, x: 0.55, y: 0.86, r: 0.58, sx: 0.05, sy: 0.06, sp: 0.26, ph: 3.2 },
      { c: [255, 80, 160], a: 0.22, x: 0.9, y: 0.72, r: 0.45, sx: 0.04, sy: 0.05, sp: 0.22, ph: 4.3 },
      { c: [12, 24, 80], a: 0.55, x: 0.5, y: 0.5, r: 0.6, sx: 0.03, sy: 0.04, sp: 0.19, ph: 2.3 }
    ])
  ];
  // blend schedule: [tStart, tEnd, from, to]
  var BLENDS = [
    [5.34, 6.0, 0, 1],
    [17.05, 17.62, 1, 2],
    [30.66, 31.18, 2, 3],
    [44.56, 45.1, 3, 4],
    [50.94, 51.5, 4, 5]
  ];
  function paletteAt(t) {
    var idx = 0;
    for (var i = 0; i < BLENDS.length; i++) { if (t >= BLENDS[i][0]) idx = BLENDS[i][3]; }
    var from = idx, to = idx, k = 0;
    for (var j = 0; j < BLENDS.length; j++) {
      var b = BLENDS[j];
      if (t >= b[0] && t < b[1]) { from = b[2]; to = b[3]; k = eio((t - b[0]) / (b[1] - b[0])); break; }
    }
    if (from === to) return PAL[to];
    var A = PAL[from], B = PAL[to];
    var out = { base: [0, 0, 0], dark: k < 0.5 ? A.dark : B.dark, blobs: [] };
    var lumA = (A.base[0] + A.base[1] + A.base[2]) / 765, lumB = (B.base[0] + B.base[1] + B.base[2]) / 765;
    out.dark = (lumA * (1 - k) + lumB * k) < 0.5;
    for (var c = 0; c < 3; c++) out.base[c] = Math.round(A.base[c] + (B.base[c] - A.base[c]) * k);
    for (var bi = 0; bi < 5; bi++) {
      var a = A.blobs[bi], bb = B.blobs[bi];
      out.blobs.push({
        c: [a.c[0] + (bb.c[0] - a.c[0]) * k, a.c[1] + (bb.c[1] - a.c[1]) * k, a.c[2] + (bb.c[2] - a.c[2]) * k],
        a: a.a + (bb.a - a.a) * k, x: a.x + (bb.x - a.x) * k, y: a.y + (bb.y - a.y) * k,
        r: a.r + (bb.r - a.r) * k, sx: a.sx + (bb.sx - a.sx) * k, sy: a.sy + (bb.sy - a.sy) * k,
        sp: a.sp + (bb.sp - a.sp) * k, ph: a.ph + (bb.ph - a.ph) * k
      });
    }
    return out;
  }

  // dust particles
  var DUST = [];
  for (var di = 0; di < 64; di++) {
    DUST.push({
      x: hashf(di, 1) * W, y: hashf(di, 2) * H,
      r: 0.7 + hashf(di, 3) * 1.6, a: 0.16 + hashf(di, 4) * 0.4,
      sp: 3 + hashf(di, 5) * 10, ph: hashf(di, 6) * TAU, amp: 8 + hashf(di, 7) * 26
    });
  }

  function drawFX(t) {
    var pal = paletteAt(t);
    cx.globalCompositeOperation = 'source-over';
    cx.fillStyle = 'rgb(' + pal.base[0] + ',' + pal.base[1] + ',' + pal.base[2] + ')';
    cx.fillRect(0, 0, W, H);
    cx.globalCompositeOperation = pal.dark ? 'lighter' : 'source-over';
    for (var i = 0; i < 5; i++) {
      var b = pal.blobs[i];
      var bx = (b.x + Math.sin(t * b.sp + b.ph) * b.sx + Math.cos(t * 0.6 * b.sp + b.ph * 1.4) * b.sx * 0.4) * W;
      var by = (b.y + Math.cos(t * b.sp * 0.85 + b.ph) * b.sy) * H;
      var br = b.r * Math.max(W, H) * (1 + 0.07 * Math.sin(t * b.sp * 1.2 + b.ph));
      var g = cx.createRadialGradient(bx, by, 0, bx, by, br);
      g.addColorStop(0, 'rgba(' + Math.round(b.c[0]) + ',' + Math.round(b.c[1]) + ',' + Math.round(b.c[2]) + ',' + b.a.toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(' + Math.round(b.c[0]) + ',' + Math.round(b.c[1]) + ',' + Math.round(b.c[2]) + ',' + (b.a * 0.35).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + Math.round(b.c[0]) + ',' + Math.round(b.c[1]) + ',' + Math.round(b.c[2]) + ',0)');
      cx.fillStyle = g;
      cx.fillRect(0, 0, W, H);
    }
    // dust
    cx.globalCompositeOperation = pal.dark ? 'lighter' : 'source-over';
    for (var d = 0; d < DUST.length; d++) {
      var p = DUST[d];
      var py = ((p.y - t * p.sp) % H + H) % H;
      var px = (p.x + Math.sin(t * 0.35 + p.ph) * p.amp + W) % W;
      var a = p.a * (pal.dark ? 1 : 0.45) * (0.65 + 0.35 * Math.sin(t * 1.1 + p.ph));
      cx.fillStyle = pal.dark ? 'rgba(190,220,255,' + a.toFixed(3) + ')' : 'rgba(60,96,180,' + a.toFixed(3) + ')';
      cx.beginPath(); cx.arc(px, py, p.r, 0, TAU); cx.fill();
    }
    cx.globalCompositeOperation = 'source-over';
  }

  var BURSTS = [
    { t: 5.5, x: 960, y: 450, n: 76, dur: 1.6, speed: 560, size: 4.2, ring: true, ringR: 430, cols: [[255, 255, 255], [156, 204, 255], [116, 230, 255]] },
    { t: 12.28, x: 1700, y: 310, n: 26, dur: 0.9, speed: 280, size: 3.2, ring: true, ringR: 190, cols: [[255, 255, 255], [140, 205, 255]] },
    { t: 17.22, x: 1300, y: 500, n: 48, dur: 1.1, speed: 560, size: 3.6, cols: [[255, 255, 255], [180, 215, 255], [150, 230, 255]] },
    { t: 18.62, x: 960, y: 620, n: 20, dur: 0.8, speed: 240, size: 3.2, cols: [[255, 255, 255], [110, 231, 183]] },
    { t: 21.05, x: 360, y: 360, n: 24, dur: 0.9, speed: 300, size: 3.2, cols: [[255, 255, 255], [125, 180, 255], [103, 232, 249]] },
    { t: 24.68, x: 960, y: 600, n: 36, dur: 1.0, speed: 320, size: 3.2, cols: [[255, 255, 255], [110, 231, 183], [125, 211, 252]] },
    { t: 29.02, x: 1310, y: 250, n: 20, dur: 0.8, speed: 220, size: 3.0, cols: [[255, 255, 255], [94, 234, 212]] },
    { t: 34.56, x: 728, y: 700, n: 34, dur: 0.85, speed: 380, size: 3.6, ring: true, ringR: 150, cols: [[255, 255, 255], [125, 235, 255]] },
    { t: 37.36, x: 380, y: 420, n: 40, dur: 1.0, speed: 360, size: 3.6, cols: [[255, 255, 255], [125, 255, 220], [190, 255, 140]] },
    { t: 41.38, x: 610, y: 706, n: 20, dur: 0.75, speed: 230, size: 3.0, cols: [[255, 255, 255], [253, 186, 116]] },
    { t: 42.08, x: 610, y: 782, n: 20, dur: 0.75, speed: 230, size: 3.0, cols: [[255, 255, 255], [253, 186, 116]] },
    { t: 46.84, x: 1310, y: 490, n: 60, dur: 1.25, speed: 580, size: 4.0, ring: true, ringR: 540, cols: [[255, 255, 255], [124, 180, 255], [255, 190, 140], [110, 231, 183], [190, 150, 255]] },
    { t: 51.42, x: 960, y: 320, n: 92, dur: 1.8, speed: 680, size: 4.6, ring: true, ringR: 540, cols: [[255, 255, 255], [156, 204, 255], [103, 232, 249], [200, 180, 255]] },
    { t: 53.04, x: 960, y: 660, n: 18, dur: 0.8, speed: 260, size: 3.0, cols: [[255, 255, 255], [125, 232, 249]] },
    { t: 54.12, x: 1690, y: 640, n: 18, dur: 0.85, speed: 240, size: 3.0, cols: [[255, 255, 255], [180, 210, 255]] },
    { t: 56.02, x: 960, y: 460, n: 46, dur: 1.25, speed: 440, size: 3.6, cols: [[255, 255, 255], [160, 210, 255], [130, 230, 255]] },
    { t: 56.72, x: 960, y: 600, n: 36, dur: 1.2, speed: 420, size: 3.4, cols: [[255, 255, 255], [190, 200, 255]] }
  ];
  function drawFX2(t) {
    c2.clearRect(0, 0, 1920, 1080);
    c2.globalCompositeOperation = 'lighter';
    for (var bi = 0; bi < BURSTS.length; bi++) {
      var b = BURSTS[bi];
      var k = (t - b.t) / b.dur;
      if (k <= 0 || k >= 1.05) continue;
      var kc = clamp(k, 0, 1);
      if (b.ring) {
        var rr = b.ringR * eo(kc) + 10;
        var ra = Math.pow(1 - kc, 2.2) * 0.34;
        c2.strokeStyle = 'rgba(200,228,255,' + ra.toFixed(3) + ')';
        c2.lineWidth = 2.2 * (1 - kc * 0.6);
        c2.beginPath(); c2.arc(b.x, b.y, rr, 0, TAU); c2.stroke();
      }
      for (var i = 0; i < b.n; i++) {
        var ang = hashf(i + bi * 13, 1) * TAU;
        var sp = b.speed * (0.28 + 0.72 * hashf(i + bi * 7, 2));
        var dist = sp * (1 - Math.pow(1 - kc, 2.6));
        var px = b.x + Math.cos(ang) * dist;
        var py = b.y + Math.sin(ang) * dist + 34 * kc * kc;
        var sz = b.size * (0.45 + 0.75 * hashf(i + bi * 3, 3)) * (1 - kc * 0.72);
        if (sz < 0.3) continue;
        var al = Math.pow(1 - kc, 1.7) * (0.45 + 0.55 * hashf(i + bi * 5, 4));
        var col = b.cols[Math.floor(hashf(i + bi * 11, 5) * b.cols.length) % b.cols.length];
        c2.fillStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + al.toFixed(3) + ')';
        c2.beginPath(); c2.arc(px, py, sz, 0, TAU); c2.fill();
      }
    }
    c2.globalCompositeOperation = 'source-over';
  }

  /* =====================================================================
     A0 · COLD OPEN
     ===================================================================== */
  function updateA0(t) {
    var A = $('#a0A'), aOut = seg(t, 2.82, 3.16);
    op(A, 1 - aOut);
    tf(A, 'translate3d(' + (-80 * aOut).toFixed(1) + 'px,0,0) scale(' + (1 - 0.04 * aOut).toFixed(4) + ')');
    flt(A, 'blur(' + (10 * aOut).toFixed(2) + 'px)');

    var eye = $('#a0eye'), ek = eo(seg(t, 0.28, 0.8));
    op(eye, seg(t, 0.28, 0.56) * (1 - aOut));
    tf(eye, 'translate3d(0,' + (12 * (1 - ek)).toFixed(1) + 'px,0)');

    var jit = Math.sin(t * 44) * win(t, 1.75, 2.7, 0.12, 0.25);
    [['#a0l1', 0.38, 0], ['#a0l2', 0.6, 1], ['#a0l3', 0.84, 2]].forEach(function (row) {
      var el = $(row[0]), k = eo5(seg(t, row[1], row[1] + 0.62));
      op(el, seg(t, row[1], row[1] + 0.22));
      var sk = (1 - k) * -4 + jit * (row[2] === 1 ? 0.9 : 0.4);
      tf(el, 'translate3d(' + (jit * row[2] * 9).toFixed(1) + 'px,' + (84 * (1 - k)).toFixed(1) + 'px,0) skewX(' + sk.toFixed(2) + 'deg)');
      flt(el, 'blur(' + (8 * (1 - k)).toFixed(2) + 'px)');
    });
    var note = $('#a0note'), nk = eo(seg(t, 1.3, 1.86));
    op(note, seg(t, 1.3, 1.62) * (1 - aOut));
    tf(note, 'translate3d(0,' + (14 * (1 - nk)).toFixed(1) + 'px,0)');

    /* switching cards */
    var st = $('#a0stage'), stOut = seg(t, 2.76, 3.02);
    op(st, seg(t, 0.8, 1.05) * (1 - stOut));
    flt(st, 'blur(' + (9 * stOut).toFixed(2) + 'px)');
    tf(st, 'translate3d(' + (60 * stOut).toFixed(1) + 'px,0,0)');
    var alt = $('#a0alt'), ghost = $('#a0ghost');
    op(ghost, 0.85 * (1 - stOut));
    var cards = [$('#a0c1'), $('#a0c2'), $('#a0c3')];
    var altO = 0, s1o = 0, s2o = 0, s1x = 0, s2x = 0;
    if (t >= 0.9 && t <= 2.9) {
      var ph = seg(t, 0.9, 2.9) * 3.999;
      var p = Math.floor(ph), fr = ph - p;
      var act = ((p % 3) + 3) % 3, prev = (p + 2) % 3;
      for (var i = 0; i < 3; i++) {
        var el = cards[i];
        if (i === act) {
          var e = eo(seg(fr, 0, 0.42));
          var x = P.lerp(330, 0, e), rot = P.lerp(6.5, -1.4, e), sc = P.lerp(0.86, 1, e), o = seg(fr, 0, 0.1), bl = (1 - e) * 7;
          op(el, o);
          tf(el, 'perspective(1100px) translate3d(' + x.toFixed(1) + 'px,' + (Math.sin(t * 2.2 + i) * 5).toFixed(1) + 'px,0) rotateY(' + P.lerp(-13, 0, e).toFixed(2) + 'deg) rotateZ(' + rot.toFixed(2) + 'deg) scale(' + sc.toFixed(3) + ')');
          flt(el, 'blur(' + bl.toFixed(2) + 'px)');
          el.style.zIndex = 3;
        } else if (i === prev) {
          op(el, 1 - seg(fr, 0.22, 0.86));
          tf(el, 'perspective(1100px) translate3d(' + P.lerp(0, -400, fr).toFixed(1) + 'px,0,0) rotateZ(' + P.lerp(-1.4, -10, fr).toFixed(2) + 'deg) scale(' + P.lerp(1, 0.9, fr).toFixed(3) + ')');
          flt(el, 'blur(' + (fr * 4).toFixed(2) + 'px)');
          el.style.zIndex = 2;
        } else { op(el, 0); }
      }
      altO = 1;
      s1o = Math.exp(-fr * 5.5) * 0.85; s2o = Math.exp(-fr * 4.5) * 0.6;
      s1x = P.lerp(120, 560, fr); s2x = P.lerp(60, 420, fr);
    } else {
      for (var ci = 0; ci < 3; ci++) op(cards[ci], 0);
    }
    op(alt, altO * (1 - stOut));
    tf(alt, 'translate3d(0,' + (-6 * seg(t, 0.9, 1.0)).toFixed(1) + 'px,0) scale(' + (1 + 0.05 * Math.exp(-((t - 0.9) % 0.667) * 7)).toFixed(3) + ')');
    op($('#a0s1'), s1o * (1 - stOut)); tf($('#a0s1'), 'translate3d(' + s1x.toFixed(1) + 'px,0,0)');
    op($('#a0s2'), s2o * (1 - stOut)); tf($('#a0s2'), 'translate3d(' + s2x.toFixed(1) + 'px,0,0)');

    /* group B */
    var B = $('#a0B'), bOut = seg(t, 4.86, 5.34), bIn = eo(seg(t, 3.02, 3.72));
    op(B, seg(t, 3.02, 3.24) * (1 - bOut));
    tf(B, 'translate3d(0,' + (20 * (1 - bIn)).toFixed(1) + 'px,0) scale(' + (1 + 0.07 * bOut).toFixed(4) + ')');
    flt(B, 'blur(' + (9 * bOut).toFixed(2) + 'px)');
    var be = $('#a0Beye');
    op(be, seg(t, 3.08, 3.36)); tf(be, 'translate3d(0,' + (12 * (1 - eo(seg(t, 3.08, 3.6)))).toFixed(1) + 'px,0)');
    slideIn($('#a0B1'), t, 3.14, 0.7, 78);
    slideIn($('#a0B2'), t, 3.36, 0.78, 86);
    var bn = $('#a0Bnote'), bnk = eo(seg(t, 3.95, 4.55));
    op(bn, seg(t, 3.95, 4.28) * (1 - bOut));
    tf(bn, 'translate3d(0,' + (14 * (1 - bnk)).toFixed(1) + 'px,0)');
  }

  /* =====================================================================
     A1 · BRAND + ORB / PANEL
     ===================================================================== */
  function updateA1(t) {
    var brand = $('#a1brand'), bOut = seg(t, 8.42, 9.04), bIn = seg(t, 5.5, 5.92);
    op(brand, bIn * (1 - bOut));
    tf(brand, 'translate3d(0,' + (-46 * bOut + 22 * (1 - eo(bIn))).toFixed(1) + 'px,0) scale(' + (1 - 0.14 * bOut + 0.05 * (1 - eo(bIn))).toFixed(4) + ')');
    flt(brand, 'blur(' + (8 * bOut).toFixed(2) + 'px)');

    var icon = $('#a1bigicon'), kf = spring(seg(t, 5.56, 6.38)), kfc = clamp(kf);
    op(icon, seg(t, 5.55, 5.75));
    tf(icon, 'translate3d(' + (40 * (1 - kfc)).toFixed(1) + 'px,' + (10 * Math.sin(t * 1.6)).toFixed(1) + 'px,0) scale(' + (0.28 + 0.72 * kfc).toFixed(4) + ') rotate(' + (-32 * (1 - kfc)).toFixed(2) + 'deg)');
    flt(icon, 'blur(' + (8 * (1 - kfc)).toFixed(2) + 'px)');
    tf($('#a1bigicon .o1'), 'rotate(' + ((t - 5.5) * 34).toFixed(1) + 'deg)');
    tf($('#a1bigicon .o2'), 'rotate(' + (-(t - 5.5) * 20).toFixed(1) + 'deg)');

    var word = $('#a1word'), wk = eo5(seg(t, 5.68, 6.5));
    op(word, seg(t, 5.68, 5.92));
    tf(word, 'translate3d(' + (56 * (1 - wk)).toFixed(1) + 'px,0,0) scale(' + (0.9 + 0.1 * wk).toFixed(4) + ')');
    flt(word, 'blur(' + (11 * (1 - wk)).toFixed(2) + 'px)');
    var wb = $('#a1word b');
    if (wb) wb.style.backgroundPosition = P.lerp(96, -6, seg(t, 6.7, 8.2)).toFixed(1) + '% 50%';

    var sub = $('#a1sub'), sk = eo(seg(t, 6.38, 7.05));
    op(sub, seg(t, 6.38, 6.72));
    tf(sub, 'translate3d(0,' + (18 * (1 - sk)).toFixed(1) + 'px,0)');

    /* chapter copy + world */
    var copy = $('#a1copy'), cOut = seg(t, 16.72, 17.08);
    op(copy, seg(t, 8.92, 9.08) * (1 - cOut));
    tf(copy, 'translate3d(' + (-54 * cOut).toFixed(1) + 'px,0,0) scale(' + (1 - 0.03 * cOut).toFixed(4) + ')');
    flt(copy, 'blur(' + (10 * cOut).toFixed(2) + 'px)');
    var eye = $('#a1eye');
    op(eye, seg(t, 9.02, 9.32));
    tf(eye, 'translate3d(0,' + (12 * (1 - eo(seg(t, 9.02, 9.56)))).toFixed(1) + 'px,0)');
    slideIn($('#a1h1'), t, 9.14, 0.72, 84);
    slideIn($('#a1h2'), t, 9.32, 0.78, 90);
    [['#a1chip0', 10.02], ['#a1chip1', 10.2], ['#a1chip2', 10.38]].forEach(function (c) {
      pop($(c[0]), t, c[1], 0.55, 22, 0.82);
    });
    [['#a1sp1', 12.92], ['#a1sp2', 13.12], ['#a1sp3', 13.32]].forEach(function (c) {
      var el = $(c[0]), k = eo(seg(t, c[1], c[1] + 0.55));
      op(el, seg(t, c[1], c[1] + 0.25));
      tf(el, 'translate3d(' + (-26 * (1 - k)).toFixed(1) + 'px,0,0)');
    });
    op($('#a1specs'), seg(t, 12.82, 12.96) * (1 - cOut) * seg(t, 8.92, 9.08));

    var world = $('#a1world'), wOut = seg(t, 17.02, 17.3);
    op(world, seg(t, 9.05, 9.3) * (1 - wOut));

    /* backdrop slideshow */
    var wps = $('#a1wps'), wi = eo(seg(t, 9.14, 9.95)), wdim = seg(t, 12.25, 12.75);
    op(wps, seg(t, 9.14, 9.5) * (1 - 0.52 * wdim));
    tf(wps, 'perspective(1500px) translate3d(' + (64 * (1 - wi) + 44 * wdim).toFixed(1) + 'px,' + (10 * Math.sin(t * 0.9)).toFixed(1) + 'px,0) rotateY(' + (-14 + 8 * wi + 5 * wdim).toFixed(2) + 'deg) rotateX(2.2deg) scale(' + (0.92 + 0.08 * wi - 0.04 * wdim + 0.014 * seg(t, 9.4, 17.0)).toFixed(4) + ')');

    var pglow = $('#a1pglow');
    op(pglow, seg(t, 12.32, 12.7) * (1 - wOut));
    tf(pglow, 'scale(' + (1 + 0.04 * Math.sin(t * 1.7)).toFixed(4) + ')');

    /* panel */
    var panel = $('#a1panel');
    var pin = clamp(spring(seg(t, 12.32, 13.18)));
    var zOut = eio(seg(t, 16.92, 17.34));
    var pBaseX = (1 - pin) * 120 + (960 - 1370) * zOut;
    var bobP = Math.sin((t - 12.4) * 0.95) * 5 * pin * (1 - zOut);
    var swayP = Math.sin((t - 12.4) * 0.65) * 1.5 * pin * (1 - zOut);
    var pBaseY = (1 - pin) * -24 + (540 - 516.5) * zOut + bobP;
    var pScale = (0.52 + 0.48 * pin) * (1 + 2.5 * zOut);
    op(panel, seg(t, 12.3, 12.52) * (1 - seg(t, 17.22, 17.36)));
    tf(panel, 'perspective(1600px) translate3d(' + pBaseX.toFixed(1) + 'px,' + pBaseY.toFixed(1) + 'px,0) rotateY(' + (P.lerp(-30, 0, pin) + 5 * zOut + swayP).toFixed(2) + 'deg) rotateX(' + P.lerp(8, 0, pin).toFixed(2) + 'deg) scale(' + pScale.toFixed(4) + ')');
    var sheen = $('#a1sheen'), sh = seg(t, 13.1, 14.15);
    if (sh > 0 && sh < 1) {
      op(sheen, Math.sin(sh * Math.PI) * 0.95);
      tf(sheen, 'translate3d(' + P.lerp(-420, 1060, eio(sh)).toFixed(1) + 'px,0,0)');
    } else op(sheen, 0);

    /* orb */
    var orb = $('#a1orb'), oIn = clamp(spring(seg(t, 9.1, 9.72)));
    var moveK = eio(seg(t, 12.26, 12.72));
    var ox = P.lerp(1652, 1732, moveK), oy = P.lerp(266, 118, moveK) + Math.sin((t - 9) * 2.1) * 4;
    var oscale = (0.35 + 0.65 * oIn) * P.lerp(1, 0.86, moveK);
    op(orb, seg(t, 9.08, 9.26));
    tf(orb, 'translate3d(' + ox.toFixed(1) + 'px,' + oy.toFixed(1) + 'px,0) scale(' + oscale.toFixed(4) + ') rotate(' + (-28 * (1 - oIn)).toFixed(2) + 'deg)');
    tf($('#a1rr1'), 'rotate(' + ((t * 30) % 360).toFixed(1) + 'deg) scale(' + (1 + 0.04 * Math.sin(t * 2.4)).toFixed(3) + ')');
    tf($('#a1rr2'), 'rotate(' + (-(t * 22) % 360).toFixed(1) + 'deg)');
    var otag = $('#a1orbtag');
    op(otag, win(t, 10.0, 12.15, 0.35, 0.25));
    // idle pulse loop + click pulse
    var pulseOp = 0, pulseSc = 1;
    if (t > 9.5 && t < 12.26) {
      var lp = ((t - 9.5) % 1.35) / 1.35;
      pulseOp = Math.pow(1 - lp, 2) * 0.55; pulseSc = 1 + 1.7 * eo(lp);
    }
    var ck = seg(t, 12.24, 12.96);
    if (ck > 0 && ck < 1) { pulseOp = (1 - ck) * 0.95; pulseSc = 1 + 3.2 * eo(ck); }
    op($('#a1pulse'), pulseOp);
    tf($('#a1pulse'), 'scale(' + pulseSc.toFixed(3) + ')');

    /* float tags */
    var tgs = [['#a1t1', 13.02], ['#a1t2', 13.2], ['#a1t3', 13.38], ['#a1t4', 13.56]];
    for (var i = 0; i < tgs.length; i++) {
      var tg = $(tgs[i][0]), tk = clamp(spring(seg(t, tgs[i][1] - 0.1, tgs[i][1] + 0.5)));
      op(tg, seg(t, tgs[i][1] - 0.1, tgs[i][1] + 0.1) * (1 - wOut));
      tf(tg, 'translate3d(0,' + ((1 - tk) * 18).toFixed(1) + 'px,0) scale(' + (0.85 + 0.15 * tk).toFixed(4) + ')');
    }
  }

  /* =====================================================================
     A2 · PEARL STUDIO
     ===================================================================== */
  var a2Dots = null;
  function initA2Dots() {
    var wrap = $('#a2stream');
    if (!wrap) return;
    a2Dots = [];
    var cols = ['#2F6BFF', '#F08A3C', '#19A974', '#6366F1', '#0EA5B7'];
    for (var i = 0; i < 46; i++) {
      var el = document.createElement('i');
      el.style.background = cols[i % 5];
      el.style.boxShadow = '0 0 12px ' + cols[i % 5];
      wrap.appendChild(el);
      a2Dots.push({
        el: el, t0: 20.05 + (i / 46) * 1.95 + hashf(i, 1) * 0.12,
        sx: 430 + hashf(i, 2) * 160, sy: 430 + hashf(i, 3) * 160,
        ex: 1290 + hashf(i, 4) * 230, ey: 430 + hashf(i, 5) * 230,
        lift: 220 + hashf(i, 6) * 160, sc: 0.8 + hashf(i, 7) * 1.3, dur: 0.8 + hashf(i, 8) * 0.25
      });
    }
  }

  function updateA2(t, tr) {
    /* t = global timeline (shifted after the search beat); tr = real film time for the search beat */
    /* ---------- Beat 1 : subject ---------- */
    op($('#a2b4'), 1);
    var b1 = $('#a2b1'), b1o = seg(t, 19.26, 19.46);
    op(b1, seg(t, 17.36, 17.58) * (1 - b1o));
    tf(b1, 'translate3d(0,' + (-46 * b1o).toFixed(1) + 'px,0)');
    flt(b1, 'blur(' + (7 * b1o).toFixed(2) + 'px)');
    var e1 = $('#a2eye1'); op(e1, seg(t, 17.4, 17.68)); tf(e1, 'translate3d(0,' + (12 * (1 - eo(seg(t, 17.4, 17.95)))).toFixed(1) + 'px,0)');
    slideIn($('#a2h1a'), t, 17.46, 0.72, 80);
    slideIn($('#a2h1b'), t, 17.63, 0.78, 88);
    var p1 = $('#a2p1'), p1k = eo(seg(t, 17.92, 18.5));
    op(p1, seg(t, 17.92, 18.24)); tf(p1, 'translate3d(0,' + (16 * (1 - p1k)).toFixed(1) + 'px,0)');

    var selK = eo(seg(t, 18.58, 19.02));
    for (var i = 0; i < 5; i++) {
      var sc = $('#sj' + i), st0 = 17.62 + i * 0.075;
      var k = clamp(spring(seg(t, st0 - 0.1, st0 + 0.62)));
      var o = seg(t, st0 - 0.1, st0 + 0.1);
      var ty = (1 - k) * 76 + Math.sin(t * 1.7 + i) * 5;
      var rot = (i - 2) * -1.1;
      var isSel = i === 2;
      if (isSel) {
        ty -= 26 * selK; tf(sc, 'translate3d(0,' + ty.toFixed(1) + 'px,0) rotateZ(' + rot.toFixed(2) + 'deg) scale(' + ((0.82 + 0.18 * k) * (1 + 0.1 * selK)).toFixed(4) + ')');
        sc.style.boxShadow = selK > 0.01 ? '0 4px 0 rgba(255,255,255,.9) inset, 0 44px 90px rgba(18,150,105,' + (0.2 + 0.22 * selK).toFixed(3) + '), 0 0 0 ' + (3 * selK).toFixed(2) + 'px rgba(24,170,120,' + (0.6 * selK).toFixed(3) + ')' : '';
        op(sc, o);
      } else {
        tf(sc, 'translate3d(0,' + ty.toFixed(1) + 'px,0) rotateZ(' + rot.toFixed(2) + 'deg) scale(' + ((0.82 + 0.18 * k) * (1 - 0.045 * selK)).toFixed(4) + ')');
        op(sc, o * (1 - 0.35 * selK));
      }
    }

    /* ---------- Beat 2 : 106 ---------- */
    var b2 = $('#a2b2'), b2o = seg(t, 22.68, 22.98);
    op(b2, seg(t, 19.48, 19.66) * (1 - b2o));
    tf(b2, 'translate3d(0,' + (-52 * b2o).toFixed(1) + 'px,0)');
    flt(b2, 'blur(' + (7 * b2o).toFixed(2) + 'px)');
    var e2 = $('#a2eye2'); op(e2, seg(t, 19.5, 19.72)); tf(e2, 'translate3d(0,' + (12 * (1 - eo(seg(t, 19.5, 20.04)))).toFixed(1) + 'px,0)');
    var num = $('#a2num');
    var nk = eo(seg(t, 19.58, 20.98));
    setText(num, String(Math.round(106 * nk)));
    op(num, seg(t, 19.58, 19.76));
    var numDone = t > 20.98 ? Math.exp(-(t - 20.98) * 7) : 0;
    tf(num, 'translate3d(0,' + (26 * (1 - eo(seg(t, 19.58, 20.2))) - 10 * numDone).toFixed(1) + 'px,0) scale(' + (1 + 0.035 * numDone).toFixed(4) + ')');
    var nl = $('.numlabel');
    var nlk = clamp(spring(seg(t, 19.88, 20.46)));
    op(nl, seg(t, 19.88, 20.08)); tf(nl, 'translate3d(' + ((1 - nlk) * -22).toFixed(1) + 'px,0,0)');
    var mb = $('#a2mb');
    op(mb, seg(t, 20.04, 20.26));
    var bars = mb.querySelectorAll('em');
    for (var bi = 0; bi < bars.length; bi++) {
      var bEl = bars[bi];
      var target = parseFloat(bEl.style.getPropertyValue('--w') || '50');
      var bp = eo(seg(t, 20.1 + bi * 0.08, 21.04 + bi * 0.07));
      bEl.style.width = (target * bp).toFixed(2) + '%';
    }

    var winEl = $('#a2win');
    var winK = clamp(spring(seg(t, 19.46, 20.24)));
    var winOut = seg(t, 22.68, 22.98);
    op(winEl, seg(t, 19.46, 19.68) * (1 - winOut));
    tf(winEl, 'perspective(1600px) translate3d(' + (86 * (1 - winK) + 70 * winOut).toFixed(1) + 'px,' + (28 * (1 - winK) + Math.sin(t * 1.1) * 7).toFixed(1) + 'px,0) rotateY(' + (P.lerp(-17, -5, winK) + 2 * Math.sin(t * 0.55) + 8 * winOut).toFixed(2) + 'deg) rotateX(' + (3.2 + 0.8 * Math.sin(t * 0.8)).toFixed(2) + 'deg) scale(' + ((0.9 + 0.1 * winK) * (1 + 0.035 * seg(t, 19.8, 22.68))).toFixed(4) + ')');
    flt(winEl, 'blur(' + (7 * winOut).toFixed(2) + 'px)');
    var wSheen = winEl.querySelector('.sheen'), ws = seg(t, 20.25, 21.25);
    if (ws > 0 && ws < 1) { op(wSheen, Math.sin(ws * Math.PI) * 0.85); tf(wSheen, 'translate3d(' + P.lerp(-320, 1000, eio(ws)).toFixed(1) + 'px,0,0)'); }
    else op(wSheen, 0);
    var wc = $('#a2winchip');
    var wck = clamp(spring(seg(t, 20.72, 21.28)));
    op(wc, seg(t, 20.72, 20.92) * (1 - winOut)); tf(wc, 'translate3d(0,' + ((1 - wck) * 16).toFixed(1) + 'px,0) scale(' + (0.86 + 0.14 * wck).toFixed(4) + ')');

    if (a2Dots) {
      for (var d = 0; d < a2Dots.length; d++) {
        var dt = a2Dots[d], pp = seg(t, dt.t0, dt.t0 + dt.dur);
        if (pp <= 0 || pp >= 1) { dt.el.style.opacity = '0'; continue; }
        var q = pp;
        var qx = (1 - q) * (1 - q) * dt.sx + 2 * (1 - q) * q * ((dt.sx + dt.ex) / 2) + q * q * dt.ex;
        var qy = (1 - q) * (1 - q) * dt.sy + 2 * (1 - q) * q * ((dt.sy + dt.ey) / 2 - dt.lift) + q * q * dt.ey;
        var oo = Math.pow(Math.sin(Math.PI * pp), 0.65);
        dt.el.style.opacity = oo.toFixed(3);
        dt.el.style.transform = 'translate3d(' + (qx - 5).toFixed(1) + 'px,' + (qy - 5).toFixed(1) + 'px,0) scale(' + (dt.sc * (0.5 + 0.7 * Math.sin(Math.PI * pp))).toFixed(3) + ')';
      }
    }

    /* ---------- Beat 3 : search (retimed on real time for the 9-char query) ---------- */
    var s = tr;
    var b3 = $('#a2b3'), b3o = seg(s, T_SWITCH, T_SWITCH + 0.34);
    op(b3, seg(s, 22.96, 23.14) * (1 - b3o));
    tf(b3, 'translate3d(0,' + (-56 * b3o).toFixed(1) + 'px,0)');
    flt(b3, 'blur(' + (7 * b3o).toFixed(2) + 'px)');
    var e3 = $('#a2eye3'); op(e3, seg(s, 22.98, 23.24)); tf(e3, 'translate3d(0,' + (10 * (1 - eo(seg(s, 22.98, 23.5)))).toFixed(1) + 'px,0)');

    var sb = $('#a2search'), sk = clamp(spring(seg(s, 22.96, 23.68)));
    var charTimes = [23.5, 23.75, 24.0, 24.25, 24.5, 24.75, 25.0, 25.25, 25.5];
    var rT = 26.05;
    var pulse = 0;
    for (var ci = 0; ci < charTimes.length; ci++) { if (s >= charTimes[ci]) pulse += Math.exp(-(s - charTimes[ci]) * 12); }
    op(sb, seg(s, 22.96, 23.14));
    tf(sb, 'translate3d(0,' + ((1 - sk) * 44).toFixed(1) + 'px,0) scale(' + ((0.8 + 0.2 * sk) + 0.006 * pulse).toFixed(4) + ')');
    var chars = 0;
    for (var cj = 0; cj < charTimes.length; cj++) if (s >= charTimes[cj]) chars++;
    setText($('#a2typed'), '物质的跨膜运输方式'.slice(0, chars));
    op($('#a2ph'), 1 - seg(s, 23.32, 23.46));
    var caretO = seg(s, 23.42, 23.52) * (1 - seg(s, 25.98, 26.12)) * (0.3 + 0.7 * (0.5 + 0.5 * Math.cos((s - 23.4) * 10)));
    op($('#a2caret'), caretO);
    var alias = $('#a2alias'); op(alias, seg(s, 23.0, 23.2));

    var res = $('#a2res'), rk = clamp(spring(seg(s, rT - 0.08, rT + 0.62)));
    var bump = s > 27.1 ? Math.exp(-(s - 27.1) * 7) : 0;
    op(res, seg(s, rT, rT + 0.2));
    tf(res, 'translate3d(0,' + ((1 - rk) * 38 + Math.sin(s * 1.4) * 3).toFixed(1) + 'px,0) scale(' + ((0.84 + 0.16 * rk) + 0.022 * bump).toFixed(4) + ')');
    var rglow = res.querySelector('.r-glow');
    op(rglow, seg(s, rT, rT + 0.4) * (0.75 + 0.25 * Math.sin(s * 3.2)) + 0.35 * bump);

    /* ---------- Beat 4 : PhET + offline ---------- */
    var b4c = $('#a2b4copy'), c4o = seg(t, 30.4, 30.74);
    op(b4c, seg(t, 26.14, 26.36) * (1 - c4o));
    tf(b4c, 'translate3d(' + (-46 * c4o).toFixed(1) + 'px,0,0)');
    flt(b4c, 'blur(' + (7 * c4o).toFixed(2) + 'px)');
    var e4 = $('#a2b4eye'); op(e4, seg(t, 26.2, 26.46)); tf(e4, 'translate3d(0,' + (10 * (1 - eo(seg(t, 26.2, 26.72)))).toFixed(1) + 'px,0)');
    slideIn($('#a2b4h1'), t, 26.32, 0.72, 80);
    slideIn($('#a2b4h2'), t, 26.5, 0.78, 86);
    var p4 = $('#a2b4p'), p4k = eo(seg(t, 26.95, 27.5));
    op(p4, seg(t, 26.95, 27.25)); tf(p4, 'translate3d(0,' + (14 * (1 - p4k)).toFixed(1) + 'px,0)');
    var cp = $('#a2cache'), cpk = clamp(spring(seg(t, 28.68, 29.32)));
    op(cp, seg(t, 28.68, 28.88));
    tf(cp, 'translate3d(0,' + ((1 - cpk) * 24).toFixed(1) + 'px,0) scale(' + (0.86 + 0.14 * cpk).toFixed(4) + ')');

    var stage = $('#a2phet'), stIn = eo(seg(t, 26.02, 26.74)), stOut = seg(t, 30.46, 30.86);
    op(stage, seg(t, 26.02, 26.28) * (1 - stOut));
    tf(stage, 'translate3d(' + (54 * (1 - stIn) + 70 * stOut).toFixed(1) + 'px,' + (22 * (1 - stIn)).toFixed(1) + 'px,0) scale(' + ((0.94 + 0.06 * stIn) + 0.06 * stOut).toFixed(4) + ')');
    flt(stage, 'blur(' + (8 * stOut).toFixed(2) + 'px)');
    var pf = $('#a2phetframe');
    var push = seg(t, 26.3, 30.4);
    tf(pf, 'perspective(1700px) translate3d(0,' + (Math.sin(t * 0.9) * 5).toFixed(1) + 'px,0) rotateY(' + (-4.2 + 2.6 * push).toFixed(2) + 'deg) rotateX(' + (1.3 - 0.6 * push).toFixed(2) + 'deg) scale(' + (1 + 0.032 * push).toFixed(4) + ')');
    op($('#a2piA'), seg(t, 26.1, 26.42) * (1 - seg(t, 26.64, 26.86)));
    op($('#a2piB'), seg(t, 26.64, 26.86) * (1 - seg(t, 27.26, 27.48)));
    op($('#a2piC'), seg(t, 27.26, 27.48) * (1 - seg(t, 28.88, 29.14)));
    op($('#a2piD'), seg(t, 28.88, 29.14));
    var rp1 = $('#a2rip1'), rp2 = $('#a2rip2');
    [['#a2rip1', 26.68, 0.53, 0.42], ['#a2rip2', 27.32, 0.62, 0.35]].forEach(function (rp) {
      var el = $(rp[0]), k = seg(t, rp[1], rp[1] + 0.62);
      el.style.left = (rp[2] * 100).toFixed(1) + '%'; el.style.top = (rp[3] * 100).toFixed(1) + '%';
      if (k > 0 && k < 1) { op(el, (1 - k) * 0.95); tf(el, 'scale(' + (0.5 + 3.4 * eo(k)).toFixed(3) + ')'); }
      else op(el, 0);
    });
    var ptag = $('#a2ptag'), ptk = eo(seg(t, 26.76, 27.2));
    op(ptag, win(t, 26.76, 28.86, 0.35, 0.3)); tf(ptag, 'translate3d(' + (-10 * (1 - ptk)).toFixed(1) + 'px,0,0)');
    var poff = $('#a2poff'), pok = clamp(spring(seg(t, 28.92, 29.55)));
    op(poff, seg(t, 28.92, 29.12)); tf(poff, 'translate3d(0,' + ((1 - pok) * -12).toFixed(1) + 'px,0) scale(' + (0.78 + 0.22 * pok).toFixed(4) + ')');
  }

  /* =====================================================================
     A3 · NEON SPEED
     ===================================================================== */
  function updateA3(t) {
    var grid = $('#a3grid');
    op(grid, seg(t, 30.82, 31.4) * (1 - seg(t, 44.5, 44.85)) * 0.55);
    tf(grid, 'perspective(820px) rotateX(64deg) translateY(' + ((t * 20) % 72).toFixed(1) + 'px)');

    /* ---------- Beat 1 : shortcut ---------- */
    var b1 = $('#a3b1'), b1o = seg(t, 35.96, 36.32);
    op(b1, seg(t, 30.88, 31.1) * (1 - b1o));
    tf(b1, 'translate3d(' + (-80 * b1o).toFixed(1) + 'px,0,0)');
    flt(b1, 'blur(' + (8 * b1o).toFixed(2) + 'px)');
    var e1 = $('#a3eye1'); op(e1, seg(t, 30.96, 31.22)); tf(e1, 'translate3d(0,' + (12 * (1 - eo(seg(t, 30.96, 31.48)))).toFixed(1) + 'px,0)');
    slideIn($('#a3h1a'), t, 31.02, 0.68, 78);
    slideIn($('#a3h1b'), t, 31.18, 0.74, 86);
    var p1 = $('#a3p1'), p1k = eo(seg(t, 31.55, 32.1));
    op(p1, seg(t, 31.55, 31.86)); tf(p1, 'translate3d(0,' + (14 * (1 - p1k)).toFixed(1) + 'px,0)');

    var keys = $('#a3keys');
    op(keys, seg(t, 32.95, 33.2));
    var kdefs = [['#k3a', 32.98], ['#k3p1', 33.17], ['#k3b', 33.24], ['#k3p2', 33.43], ['#k3c', 33.5]];
    var pressK = Math.max(0, Math.sin(Math.PI * seg(t, 34.5, 35.12)));
    for (var ki = 0; ki < kdefs.length; ki++) {
      var kel = $(kdefs[ki][0]), kk = clamp(spring(seg(t, kdefs[ki][1], kdefs[ki][1] + 0.56)));
      if (kdefs[ki][0] === '#k3c') {
        tf(kel, 'translate3d(0,' + ((1 - kk) * 34 + 12 * pressK).toFixed(1) + 'px,0) scale(' + ((0.72 + 0.28 * kk) * (1 - 0.05 * pressK)).toFixed(4) + ')');
        op(kel.querySelector('.kglow'), 0.15 + 0.85 * pressK);
      } else {
        tf(kel, 'translate3d(0,' + ((1 - kk) * 34).toFixed(1) + 'px,0) scale(' + (0.72 + 0.28 * kk).toFixed(4) + ')');
      }
    }
    var w1 = $('#a3win1'), w1i = clamp(spring(seg(t, 30.96, 31.76))), w1o = seg(t, 35.9, 36.3);
    op(w1, seg(t, 30.96, 31.18) * (1 - w1o));
    tf(w1, 'perspective(1600px) translate3d(' + (84 * (1 - w1i) + 130 * w1o).toFixed(1) + 'px,' + (22 * (1 - w1i) + Math.sin(t * 0.9) * 6).toFixed(1) + 'px,0) rotateY(' + (P.lerp(-17, -7, w1i) + 2.2 * Math.sin(t * 0.55) + 9 * w1o).toFixed(2) + 'deg) rotateX(2.6deg) scale(' + ((0.9 + 0.1 * w1i) * (1 + 0.04 * seg(t, 31.3, 35.9))).toFixed(4) + ')');
    flt(w1, 'blur(' + (8 * w1o).toFixed(2) + 'px)');
    var s1 = w1.querySelector('.sheen'), sh1 = seg(t, 32.35, 33.3);
    if (sh1 > 0 && sh1 < 1) { op(s1, Math.sin(sh1 * Math.PI) * 0.8); tf(s1, 'translate3d(' + P.lerp(-320, 980, eio(sh1)).toFixed(1) + 'px,0,0)'); } else op(s1, 0);

    /* ---------- Beat 2 : low spec ---------- */
    var b2 = $('#a3b2'), b2o = seg(t, 40.22, 40.5);
    op(b2, seg(t, 36.16, 36.38) * (1 - b2o));
    tf(b2, 'translate3d(' + (-80 * b2o).toFixed(1) + 'px,0,0)');
    flt(b2, 'blur(' + (8 * b2o).toFixed(2) + 'px)');
    var e2 = $('#a3eye2'); op(e2, seg(t, 36.24, 36.5)); tf(e2, 'translate3d(0,' + (12 * (1 - eo(seg(t, 36.24, 36.76)))).toFixed(1) + 'px,0)');
    var pct = $('#a3pct'), pk = eo(seg(t, 36.42, 37.34));
    setText(pct, ''); // handled below via innerHTML
    var pv = Math.round(53 * pk);
    var pHtml = '\u2212' + pv + '<small>%</small>';
    if (pct.innerHTML !== pHtml) pct.innerHTML = pHtml;
    op(pct, seg(t, 36.26, 36.46));
    var pDone = t > 37.34 ? Math.exp(-(t - 37.34) * 7) : 0;
    tf(pct, 'translate3d(0,' + (28 * (1 - eo(seg(t, 36.26, 36.86))) - 10 * pDone).toFixed(1) + 'px,0) scale(' + (1 + 0.03 * pDone).toFixed(4) + ')');
    var ps = $('.pctsub'), psk = eo(seg(t, 36.9, 37.45));
    op(ps, seg(t, 36.9, 37.2)); tf(ps, 'translate3d(' + (-22 * (1 - psk)).toFixed(1) + 'px,0,0)');
    var cmp = $('#a3cmp');
    op(cmp, seg(t, 37.16, 37.4));
    tf(cmp, 'translate3d(0,' + (16 * (1 - eo(seg(t, 37.16, 37.75)))).toFixed(1) + 'px,0)');
    tf($('#a3barOld'), 'scaleX(' + eio(seg(t, 37.2, 38.05)).toFixed(4) + ')');
    tf($('#a3barNew'), 'scaleX(' + (0.465 * eio(seg(t, 37.5, 38.5))).toFixed(4) + ')');
    var tiny = $('#a3tiny'), tk = eo(seg(t, 38.45, 39.0));
    op(tiny, seg(t, 38.45, 38.75)); tf(tiny, 'translate3d(0,' + (12 * (1 - tk)).toFixed(1) + 'px,0)');

    var w2 = $('#a3win2'), w2i = clamp(spring(seg(t, 36.14, 36.92))), w2o = seg(t, 40.18, 40.54);
    op(w2, seg(t, 36.14, 36.36) * (1 - w2o));
    tf(w2, 'perspective(1600px) translate3d(' + (86 * (1 - w2i) + 120 * w2o).toFixed(1) + 'px,' + (24 * (1 - w2i) + Math.sin(t * 0.9) * 6).toFixed(1) + 'px,0) rotateY(' + (P.lerp(16, 6, w2i) + 2 * Math.sin(t * 0.5) + 9 * w2o).toFixed(2) + 'deg) rotateX(2.4deg) scale(' + ((0.9 + 0.1 * w2i) * (1 + 0.04 * seg(t, 36.6, 40.3))).toFixed(4) + ')');
    flt(w2, 'blur(' + (8 * w2o).toFixed(2) + 'px)');
    var s2 = w2.querySelector('.sheen'), sh2 = seg(t, 37.45, 38.4);
    if (sh2 > 0 && sh2 < 1) { op(s2, Math.sin(sh2 * Math.PI) * 0.75); tf(s2, 'translate3d(' + P.lerp(-320, 980, eio(sh2)).toFixed(1) + 'px,0,0)'); } else op(s2, 0);
    var hl1 = $('#a3hl1');
    op(hl1, win(t, 36.72, 40.18, 0.35, 0.3) * (0.8 + 0.2 * Math.sin((t - 36.72) * 3.4)));

    /* ---------- Beat 3 : touch ---------- */
    var b3 = $('#a3b3'), b3o = seg(t, 44.36, 44.72);
    op(b3, seg(t, 40.48, 40.66) * (1 - b3o));
    tf(b3, 'translate3d(0,' + (-60 * b3o).toFixed(1) + 'px,0)');
    flt(b3, 'blur(' + (8 * b3o).toFixed(2) + 'px)');
    var e3 = $('#a3eye3'); op(e3, seg(t, 40.54, 40.8)); tf(e3, 'translate3d(0,' + (12 * (1 - eo(seg(t, 40.54, 41.06)))).toFixed(1) + 'px,0)');
    slideIn($('#a3h3a'), t, 40.6, 0.68, 78);
    slideIn($('#a3h3b'), t, 40.76, 0.74, 86);
    var p3 = $('#a3p3'), p3k = eo(seg(t, 41.04, 41.58));
    op(p3, seg(t, 41.04, 41.34)); tf(p3, 'translate3d(0,' + (14 * (1 - p3k)).toFixed(1) + 'px,0)');

    var toggles = [['#a3tg1', 40.82, 41.28], ['#a3tg2', 41.0, 41.96]];
    for (var ti = 0; ti < toggles.length; ti++) {
      var tg = $(toggles[ti][0]), tIn = clamp(spring(seg(t, toggles[ti][1] - 0.08, toggles[ti][1] + 0.55)));
      var onK = clamp(spring(seg(t, toggles[ti][2], toggles[ti][2] + 0.5)));
      op(tg, seg(t, toggles[ti][1] - 0.08, toggles[ti][1] + 0.1));
      tf(tg, 'translate3d(' + ((1 - tIn) * -26).toFixed(1) + 'px,0,0) scale(' + (0.9 + 0.1 * tIn).toFixed(4) + ')');
      var sw = tg.querySelector('.switch'), kn = tg.querySelector('.switch em');
      tf(kn, 'translateX(' + (30 * clamp(onK)).toFixed(2) + 'px)');
      sw.style.background = 'linear-gradient(90deg, rgba(18,140,130,' + (0.3 + 0.7 * clamp(onK)).toFixed(3) + '), rgba(52,211,153,' + (0.3 + 0.7 * clamp(onK)).toFixed(3) + '))';
      sw.style.boxShadow = 'inset 0 2px 6px rgba(0,0,0,.25), 0 0 ' + (24 * clamp(onK)).toFixed(1) + 'px rgba(52,211,153,' + (0.55 * clamp(onK)).toFixed(3) + ')';
      tg.style.borderColor = 'rgba(110, 255, 220,' + (0.15 + 0.4 * clamp(onK)).toFixed(3) + ')';
    }

    var w3 = $('#a3win3'), w3i = clamp(spring(seg(t, 40.48, 41.2))), w3o = seg(t, 44.36, 44.72);
    op(w3, seg(t, 40.48, 40.7) * (1 - w3o));
    tf(w3, 'perspective(1600px) translate3d(' + (86 * (1 - w3i) + 110 * w3o).toFixed(1) + 'px,' + (24 * (1 - w3i) + Math.sin(t * 0.9) * 6).toFixed(1) + 'px,0) rotateY(' + (P.lerp(16, 6, w3i) + 2 * Math.sin(t * 0.5) + 9 * w3o).toFixed(2) + 'deg) rotateX(2.4deg) scale(' + ((0.9 + 0.1 * w3i) * (1 + 0.04 * seg(t, 40.9, 44.3))).toFixed(4) + ')');
    flt(w3, 'blur(' + (8 * w3o).toFixed(2) + 'px)');
    var hl2 = $('#a3hl2'), hl3 = $('#a3hl3');
    op(hl2, win(t, 40.98, 44.38, 0.35, 0.3) * (0.8 + 0.2 * Math.sin((t - 40.98) * 3.6)));
    op(hl3, win(t, 41.78, 44.38, 0.35, 0.3) * (0.8 + 0.2 * Math.sin((t - 41.78) * 3.6)));
  }

  /* =====================================================================
     A4 · SUNRISE
     ===================================================================== */
  var A4_CHIPS = null;
  function initA4() {
    A4_CHIPS = [];
    for (var i = 0; i < 4; i++) {
      A4_CHIPS.push({ el: $('#a4fc' + (i + 1)), bx: 800 + i * 215, by: 836, tIn: 45.3 + i * 0.12, tL: 46.2 + i * 0.17 });
    }
  }
  function updateA4(t) {
    var copy = $('#a4copy'), cOut = seg(t, 50.68, 51.04);
    op(copy, 1 - cOut);
    tf(copy, 'translate3d(' + (-56 * cOut).toFixed(1) + 'px,0,0)');
    flt(copy, 'blur(' + (8 * cOut).toFixed(2) + 'px)');
    var eye = $('#a4eye'); op(eye, seg(t, 44.9, 45.14)); tf(eye, 'translate3d(0,' + (12 * (1 - eo(seg(t, 44.9, 45.42)))).toFixed(1) + 'px,0)');
    slideIn($('#a4h1'), t, 44.98, 0.7, 80);
    slideIn($('#a4h2'), t, 45.14, 0.76, 86);
    var p = $('#a4p'), pk = eo(seg(t, 45.6, 46.14));
    op(p, seg(t, 45.6, 45.9)); tf(p, 'translate3d(0,' + (14 * (1 - pk)).toFixed(1) + 'px,0)');
    [['#a4f1', 47.72], ['#a4f2', 47.9], ['#a4f3', 48.08], ['#a4f4', 48.26]].forEach(function (f) {
      pop($(f[0]), t, f[1], 0.52, 22, 0.8);
    });
    var meta = $('#a4meta'), mk = eo(seg(t, 48.68, 49.2));
    op(meta, seg(t, 48.68, 48.98)); tf(meta, 'translate3d(0,' + (12 * (1 - mk)).toFixed(1) + 'px,0)');

    var stage = $('#a4stage'), sOut = seg(t, 50.78, 51.18);
    op(stage, seg(t, 44.8, 45.0) * (1 - sOut));
    var screen = $('#a4screen');
    var kIn = clamp(spring(seg(t, 44.72, 45.5)));
    var zoom = eio(seg(t, 50.78, 51.18));
    var sc = (0.9 + 0.1 * kIn) * (1 + 0.035 * seg(t, 45.3, 50.7)) * (1 + 1.15 * zoom);
    var tx = 74 * (1 - kIn) + (960 - 1300) * zoom;
    var ty = 24 * (1 - kIn) + Math.sin(t * 0.9) * 6 + (540 - 484) * zoom;
    op(screen, seg(t, 44.72, 44.92) * (1 - seg(t, 51.06, 51.18)));
    tf(screen, 'perspective(1700px) translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0) rotateY(' + (P.lerp(-13, -3, kIn) + 2 * Math.sin(t * 0.5) + 8 * zoom).toFixed(2) + 'deg) rotateX(' + (1.6 - 1.2 * zoom).toFixed(2) + 'deg) scale(' + sc.toFixed(4) + ')');
    flt(screen, 'blur(' + (7 * sOut).toFixed(2) + 'px)');
    var sheen = $('#a4sheen'), sh = seg(t, 46.95, 47.85);
    if (sh > 0 && sh < 1) { op(sheen, Math.sin(sh * Math.PI) * 0.85); tf(sheen, 'translate3d(' + P.lerp(-360, 1100, eio(sh)).toFixed(1) + 'px,0,0)'); } else op(sheen, 0);

    var flashSum = 0;
    if (A4_CHIPS) {
      for (var i = 0; i < A4_CHIPS.length; i++) {
        var c = A4_CHIPS[i], el = c.el;
        var kin = clamp(spring(seg(t, c.tIn - 0.08, c.tIn + 0.55)));
        var la = 1310 - 100 + (i - 1.5) * 18, lb = 484 - 56;
        if (t < c.tL) {
          op(el, seg(t, c.tIn - 0.08, c.tIn + 0.1) * (1 - seg(t, 50.72, 50.95)));
          tf(el, 'translate3d(' + c.bx.toFixed(1) + 'px,' + (c.by + (1 - kin) * 58 + Math.sin(t * 1.9 + i) * 4).toFixed(1) + 'px,0) rotate(' + ((i - 1.5) * 1.6 + (1 - kin) * 6).toFixed(2) + 'deg) scale(' + (0.82 + 0.18 * kin).toFixed(4) + ')');
        } else {
          var u = seg(t, c.tL, c.tL + 0.56);
          if (u >= 1) { op(el, 0); }
          else {
            var e = eio(u);
            var x = P.lerp(c.bx, la, e), y = P.lerp(c.by, lb, e) - 130 * Math.sin(Math.PI * e);
            op(el, (1 - seg(u, 0.76, 1)) * 1);
            tf(el, 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + ((i - 1.5) * 1.6 + 220 * e).toFixed(1) + 'deg) scale(' + P.lerp(1, 0.16, e).toFixed(4) + ')');
            var arr = c.tL + 0.52; var kk = (t - arr) / 0.2 + 1;
            if (kk > 0 && kk < 2) flashSum += Math.exp(-kk * kk) * 0.5;
            if (t >= arr) flashSum += Math.max(0, 1 - (t - arr) * 4) * 0.3;
          }
        }
      }
    }
    op($('#a4flash'), Math.min(0.85, flashSum));
    var imp = $('#a4imptag'), imk = clamp(spring(seg(t, 47.14, 47.72)));
    op(imp, seg(t, 47.14, 47.32) * (1 - sOut));
    tf(imp, 'translate3d(0,' + ((1 - imk) * -14).toFixed(1) + 'px,0) scale(' + (0.82 + 0.18 * imk).toFixed(4) + ')');
    for (var wi = 0; wi < 4; wi++) {
      var wp = $('#a4w' + wi), wk = clamp(spring(seg(t, 49.16 + wi * 0.11, 49.74 + wi * 0.11)));
      op(wp, seg(t, 49.16 + wi * 0.11, 49.34 + wi * 0.11) * (1 - sOut));
      tf(wp, 'translate3d(0,' + ((1 - wk) * 20).toFixed(1) + 'px,0) scale(' + (0.86 + 0.14 * wk).toFixed(4) + ')');
    }
  }

  /* =====================================================================
     A5 · COSMIC FINALE
     ===================================================================== */
  function updateA5(t) {
    var gOut = 1 - seg(t, 60.55, 61.3);
    var k2 = eio(seg(t, 55.72, 56.3));
    var aura = $('#a5aura');
    op(aura, seg(t, 51.2, 52.2) * gOut);
    tf(aura, 'scale(' + (1 + 0.07 * Math.sin(t * 0.55) + 0.06 * seg(t, 51.15, 61)).toFixed(4) + ') rotate(' + ((t - 51) * 2.2).toFixed(2) + 'deg)');

    for (var ri = 1; ri <= 3; ri++) {
      var rg = $('#a5r' + ri);
      op(rg, seg(t, 51.15, 52.1) * gOut * (0.95 - ri * 0.18));
      tf(rg, 'scale(' + (1 + 0.025 * Math.sin(t * (0.5 + ri * 0.13) + ri) + 0.05 * seg(t, 51.15, 61)).toFixed(4) + ') rotate(' + ((t - 51) * (ri % 2 ? 2 : -1.6)).toFixed(2) + 'deg)');
    }

    /* fan of UI cards */
    var fanDefs = [
      ['#fan1', 51.3, 'translate3d(%X%, %Y%, 0) rotateY(18deg) rotateZ(-7deg) scale(1)'],
      ['#fan2', 51.4, 'translate3d(%X%, %Y%, 0) rotateY(-20deg) rotateZ(6deg) scale(1)'],
      ['#fan3', 51.5, 'translate3d(%X%, %Y%, 0) rotateY(16deg) rotateZ(5deg) scale(1)'],
      ['#fan4', 51.6, 'translate3d(%X%, %Y%, 0) rotateY(-17deg) rotateZ(-5deg) scale(1)']
    ];
    var fans = [
      { el: $('#fan1'), sx: -140, sy: 14, ry: 18, rz: -7, ph: 0.0 },
      { el: $('#fan2'), sx: 150, sy: -16, ry: -20, rz: 6, ph: 1.2 },
      { el: $('#fan3'), sx: -110, sy: 26, ry: 16, rz: 5, ph: 2.1 },
      { el: $('#fan4'), sx: 120, sy: 20, ry: -17, rz: -5, ph: 3.0 }
    ];
    for (var fi = 0; fi < fans.length; fi++) {
      var f = fans[fi], fk = clamp(spring(seg(t, 51.24 + fi * 0.09, 52.25 + fi * 0.09)));
      var fo = 0.4 * seg(t, 51.24 + fi * 0.09, 52.2) * (1 - 0.6 * seg(t, 55.7, 56.4)) * gOut;
      op(f.el, fo);
      var fx = (1 - fk) * f.sx + Math.sin(t * 0.33 + f.ph) * 14 - (f.sx > 0 ? 1 : -1) * 60 * k2;
      var fy = (1 - fk) * f.sy + Math.cos(t * 0.4 + f.ph) * 12 + Math.sin(t * 0.5 + fi) * 4 * k2;
      tf(f.el, 'translate3d(' + fx.toFixed(1) + 'px,' + fy.toFixed(1) + 'px,0) perspective(1500px) rotateY(' + (f.ry + Math.sin(t * 0.37 + f.ph) * 4 + (fi % 2 ? -5 : 5) * k2).toFixed(2) + 'deg) rotateZ(' + (f.rz + Math.sin(t * 0.3 + f.ph) * 1.2).toFixed(2) + 'deg) scale(' + ((0.86 + 0.14 * fk) * (1 + 0.02 * Math.sin(t * 0.4 + f.ph))).toFixed(4) + ')');
      flt(f.el, 'blur(' + (1.2 + 1.6 * k2).toFixed(2) + 'px)');
    }

    /* brand lockup */
    var lock = $('#a5lock'), lk = clamp(spring(seg(t, 51.24, 51.98)));
    op(lock, seg(t, 51.2, 51.4) * gOut);
    tf(lock, 'translate3d(-50%,' + (P.lerp(34, 0, lk) - 68 * k2).toFixed(1) + 'px,0) scale(' + ((0.28 + 0.72 * lk) * P.lerp(1, 0.72, k2)).toFixed(4) + ')');
    var icon = $('#a5icon');
    tf(icon, 'rotate(' + P.lerp(-34, 0, lk).toFixed(2) + 'deg)');
    tf($('#a5icon .r1'), 'rotate(' + ((t - 51.2) * 36).toFixed(1) + 'deg) scale(' + (1 + 0.05 * Math.sin(t * 1.8)).toFixed(3) + ')');
    tf($('#a5icon .r2'), 'rotate(' + (-(t - 51.2) * 22).toFixed(1) + 'deg)');
    var word = $('#a5word'), wk = eo5(seg(t, 51.34, 52.14));
    op(word, seg(t, 51.34, 51.56));
    tf(word, 'translate3d(0,' + (26 * (1 - wk)).toFixed(1) + 'px,0) scale(' + (0.86 + 0.14 * wk).toFixed(4) + ')');
    flt(word, 'blur(' + (10 * (1 - wk)).toFixed(2) + 'px)');
    var wpos = 100 - 128 * (seg(t, 52.2, 53.4) + seg(t, 56.05, 57.4));
    var wb = $('#a5word b');
    if (wb) wb.style.backgroundPosition = wpos.toFixed(1) + '% 50%';
    var cn = $('#a5cn'), cnk = eo(seg(t, 51.74, 52.2));
    op(cn, seg(t, 51.74, 51.96)); tf(cn, 'translate3d(0,' + (10 * (1 - cnk)).toFixed(1) + 'px,0)');

    var sub = $('#a5sub'), subIn = eo(seg(t, 52.1, 52.66)), subOut = seg(t, 55.62, 55.96);
    op(sub, seg(t, 52.1, 52.38) * (1 - subOut));
    tf(sub, 'translate3d(0,' + (14 * (1 - subIn) - 12 * subOut).toFixed(1) + 'px,0)');

    var urlrow = $('#a5urlrow'), urlOut = seg(t, 55.62, 55.96);
    op(urlrow, seg(t, 52.76, 52.96) * (1 - urlOut));
    var uk = clamp(spring(seg(t, 52.72, 53.36)));
    tf(urlrow, 'translate3d(0,' + ((1 - uk) * 24 - 12 * urlOut).toFixed(1) + 'px,0) scale(' + (0.9 + 0.1 * uk).toFixed(4) + ')');
    for (var bdi = 0; bdi < 3; bdi++) {
      var bd = $('#a5bd' + bdi), bdK = clamp(spring(seg(t, 52.98 + bdi * 0.11, 53.52 + bdi * 0.11)));
      op(bd, seg(t, 52.98 + bdi * 0.11, 53.16 + bdi * 0.11));
      tf(bd, 'translate3d(0,' + ((1 - bdK) * 14).toFixed(1) + 'px,0) scale(' + (0.84 + 0.16 * bdK).toFixed(4) + ')');
    }

    var qr = $('#a5qr'), qk = clamp(spring(seg(t, 54.02, 54.72)));
    op(qr, seg(t, 54.02, 54.22) * gOut);
    tf(qr, 'translate3d(0,' + ((1 - qk) * 44 + 104 * k2).toFixed(1) + 'px,0) rotate(' + (P.lerp(3, 0, qk) + 0.6 * Math.sin(t * 0.7) * k2).toFixed(2) + 'deg) scale(' + ((0.84 + 0.16 * qk) * P.lerp(1, 0.9, k2)).toFixed(4) + ')');

    var tag = $('#a5tag');
    op(tag, seg(t, 55.82, 56.02) * gOut);
    tf(tag, 'translate3d(0,' + (20 * (1 - eo(seg(t, 55.82, 56.3)))).toFixed(1) + 'px,0)');
    var k1 = eo5(seg(t, 55.9, 56.78)), kk2 = eo5(seg(t, 56.56, 57.44));
    tf($('#a5t1'), 'translate3d(0,' + ((1 - k1) * 108).toFixed(2) + '%,0)');
    tf($('#a5t2'), 'translate3d(0,' + ((1 - kk2) * 108).toFixed(2) + '%,0)');
    var tagSweep = 100 - 120 * (seg(t, 57.0, 58.0));
    var t2 = $('#a5t2');
    if (t2) t2.style.backgroundPosition = tagSweep.toFixed(1) + '% 50%';

    var foot = $('#a5foot'), fk = eo(seg(t, 57.0, 57.55));
    op(foot, seg(t, 57.0, 57.3) * gOut);
    tf(foot, 'translate3d(0,' + (10 * (1 - fk)).toFixed(1) + 'px,0)');
    op($('#a5credit'), seg(t, 57.0, 57.3) * gOut);
  }

  /* =====================================================================
     ACT WRAPPERS / OVERLAYS / CHROME / SUBS
     ===================================================================== */
  function updateScenes(t) {
    var defs = [
      { id: 'a0', o: 1 - seg(t, 5.32, 5.72), tf: null, flt: null },
      {
        id: 'a1', o: seg(t, 5.46, 5.84) * (1 - seg(t, 17.04, 17.38)),
        tf: 'scale(' + (1.055 - 0.055 * eo(seg(t, 5.46, 6.35))).toFixed(4) + ')',
        flt: 'blur(' + (5 * (1 - eo(seg(t, 5.46, 6.1)))).toFixed(2) + 'px)'
      },
      {
        id: 'a2', o: seg(t, 17.18, 17.62) * (1 - seg(t, 30.62, 31.0)),
        tf: 'translate3d(' + (-260 * eio(seg(t, 30.58, 30.98))).toFixed(1) + 'px,0,0) scale(' + (1.1 - 0.1 * eo(seg(t, 17.18, 17.9)) + 0.04 * eio(seg(t, 30.58, 30.98))).toFixed(4) + ')',
        flt: 'blur(' + (8 * (1 - eo(seg(t, 17.18, 17.82))) + 10 * eio(seg(t, 30.58, 30.98))).toFixed(2) + 'px)'
      },
      {
        id: 'a3', o: seg(t, 30.76, 31.18) * (1 - seg(t, 44.44, 44.82)),
        tf: 'translate3d(' + (220 * (1 - eo(seg(t, 30.76, 31.3))) + 0).toFixed(1) + 'px,' + (-150 * eio(seg(t, 44.4, 44.78))).toFixed(1) + 'px,0) scale(' + (1 + 0.05 * eio(seg(t, 44.4, 44.78))).toFixed(4) + ')',
        flt: 'blur(' + (12 * (1 - eo(seg(t, 30.76, 31.26))) + 9 * eio(seg(t, 44.4, 44.78))).toFixed(2) + 'px)'
      },
      {
        id: 'a4', o: seg(t, 44.6, 44.96) * (1 - seg(t, 50.8, 51.18)),
        tf: 'scale(' + (1.06 - 0.06 * eo(seg(t, 44.6, 45.32)) + 0.16 * eio(seg(t, 50.78, 51.16))).toFixed(4) + ')',
        flt: 'blur(' + (8 * (1 - eo(seg(t, 44.6, 45.16))) + 7 * eio(seg(t, 50.8, 51.16))).toFixed(2) + 'px)'
      },
      { id: 'a5', o: seg(t, 51.05, 51.45) * (1 - seg(t, 60.55, 61.3)), tf: null, flt: null }
    ];
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i], el = $('#' + d.id);
      if (!el) continue;
      op(el, d.o);
      el.style.visibility = d.o > 0.001 ? 'visible' : 'hidden';
      if (d.tf) tf(el, d.tf);
      if (d.flt) flt(el, d.flt);
      else if (d.id === 'a0' || d.id === 'a5') { el.style.filter = ''; }
    }
  }

  var FLASHES = [
    { t: 5.46, a: 0.94, w: 0.36, fx: '50%', fy: '46%' },
    { t: 17.2, a: 0.9, w: 0.3, fx: '70%', fy: '50%' },
    { t: 30.86, a: 0.45, w: 0.22, fx: '45%', fy: '50%' },
    { t: 44.76, a: 0.52, w: 0.24, fx: '68%', fy: '48%' },
    { t: 51.14, a: 0.92, w: 0.32, fx: '50%', fy: '42%' },
    { t: 55.98, a: 0.24, w: 0.22, fx: '50%', fy: '46%' }
  ];
  var STREAKS = [
    { t: 5.34, a: 0.55 }, { t: 16.98, a: 0.62 }, { t: 30.64, a: 0.85 },
    { t: 44.56, a: 0.68 }, { t: 50.92, a: 0.9 }
  ];
  function updateOverlays(t) {
    var flash = 0, fsel = null;
    for (var i = 0; i < FLASHES.length; i++) {
      var f = FLASHES[i], k = (t - f.t) / f.w;
      if (Math.abs(k) < 1) {
        var v = f.a * Math.exp(-k * k * 4.2);
        if (v > flash) { flash = v; fsel = f; }
      }
    }
    var fl = $('#flash');
    op(fl, flash);
    if (fsel) {
      fl.style.setProperty('--fx', fsel.fx);
      fl.style.setProperty('--fy', fsel.fy);
    }
    var st = $('#streak'), sO = 0, sX = -700;
    for (var j = 0; j < STREAKS.length; j++) {
      var s = STREAKS[j], kk = seg(t, s.t, s.t + 0.56);
      if (kk > 0 && kk < 1) { sO = Math.sin(Math.PI * kk) * s.a; sX = P.lerp(-700, 2150, eio(kk)); break; }
    }
    op(st, sO);
    tf(st, 'translate3d(' + sX.toFixed(1) + 'px,0,0) rotate(9deg)');
    var blk = $('#blackout');
    op(blk, 1 - seg(t, 0.04, 0.56) + seg(t, 60.55, 61.32));
  }

  function updateChrome(t) {
    var idx = 0;
    for (var i = 0; i < CHAPTERS.length; i++) if (t >= CHAPTERS[i].a) idx = i;
    var ch = CHAPTERS[idx];
    if (document.body.getAttribute('data-tone') !== ch.tone) document.body.setAttribute('data-tone', ch.tone);
    setText($('#chNo'), ch.no);
    setText($('#chName'), ch.name);
    var dip = 0;
    for (var j = 1; j < CHAPTERS.length; j++) {
      var d = 1 - Math.min(1, Math.abs(t - CHAPTERS[j].a) / 0.36);
      if (d > dip) dip = d;
    }
    op($('#chrome'), seg(t, 0.35, 0.85) * (1 - seg(t, 60.2, 60.65)) * (1 - 0.92 * dip));
  }

  function updateSubs(t) {
    var el = $('#subs'), active = null;
    for (var i = 0; i < SUBS.length; i++) {
      var s = SUBS[i];
      if (t >= s[0] - 0.12 && t <= s[0] + s[1] + 0.24) { active = s; break; }
    }
    if (!active) { op(el, 0); return; }
    var a = active[0], b = a + active[1];
    var kin = eo(seg(t, a - 0.12, a + 0.12));
    var kout = 1 - seg(t, b + 0.02, b + 0.22);
    setText(el, active[2]);
    op(el, kin * kout);
    tf(el, 'translate3d(0,' + ((1 - kin) * 10 - (1 - kout) * 6).toFixed(1) + 'px,0)');
  }

  var grain = $('#grain');
  function seek(t) {
    if (t < 0) t = 0;
    if (t > DUR) t = DUR;
    var tg = timeline(t);
    drawFX(tg);
    drawFX2(tg);
    updateScenes(tg);
    updateA0(tg); updateA1(tg); updateA2(tg, t); updateA3(tg); updateA4(tg); updateA5(tg);
    updateOverlays(tg);
    updateChrome(tg);
    updateSubs(t);
    var fr = Math.round(t * 30);
    grain.style.backgroundPosition = ((fr * 73) % 280) + 'px ' + ((fr * 131) % 280) + 'px';
  }

  function init() {
    initA2Dots();
    initA4();
    window.__duration = DUR;
    window.__seek = seek;
    seek(0);
  }
  init();
})();

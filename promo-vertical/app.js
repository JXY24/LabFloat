/* LabFloat vertical (Douyin 9:16) — deterministic motion timeline (window.__seek(t)) */
(function () {
  'use strict';
  var P = window.P;
  var $ = P.$;
  var DUR = 59.6;
  var SH = 9.4;             // live-demo chapter inserted before the offline chapter
  var T_REAL = 29.3;        // live-demo chapter start (real film time)
  var T_REAL_END = 38.7;    // live-demo chapter end
  var TAU = Math.PI * 2;
  var seg = P.seg, lerp = P.lerp, clamp = P.clamp, eo = P.easeOut, eos = P.easeOut5, eio = P.easeInOut, spring = P.spring;

  function op(el, v) { el.style.opacity = clamp(v).toFixed(3); }
  function tf(el, s) { el.style.transform = s; }
  function flt(el, s) { el.style.filter = s; }
  function setText(el, s) { if (el.textContent !== s) el.textContent = s; }
  function win(t, a, b, fi, fo) { return seg(t, a, a + fi) * (1 - seg(t, b, b + fo)); }

  var BOUNDS = [0, 6.6, 18.2, 29.3, 38.7, 52.1, 59.6];
  var CHAPTERS = [
    { no: '01', name: '课堂实录', a: 0, b: 6.6 },
    { no: '02', name: '悬浮球 · 一触即开', a: 6.6, b: 18.2 },
    { no: '03', name: '学科 · 106 · 搜索', a: 18.2, b: 29.3 },
    { no: '04', name: '实机录屏 · 点开就讲', a: 29.3, b: 38.7 },
    { no: '05', name: '离线 · 低配 · 导入', a: 38.7, b: 52.1 },
    { no: '06', name: '开源 · 主张', a: 52.1, b: 59.6 }
  ];

  var SUBS = [
    [0.50, 4.57, '讲得正起劲，切出去找实验；<br>再切回来，全班都在等你。', 1],
    [6.80, 3.28, 'LabFloat。把实验室，浮在课件上。'],
    [10.62, 2.69, '一颗悬浮球，常驻所有窗口之上。'],
    [13.85, 4.03, '点一下，展开。缩放、透明，都不挡板书。'],
    [18.55, 1.33, '先选你教的学科。', 1],
    [20.25, 3.40, '一百零六个 PhET 互动模拟，即刻就位。'],
    [24.45, 4.50, '搜「物质的跨膜运输方式」，<br>膜转运虚拟实验台立刻出现。'],
    [31.45, 3.30, '点开结果，<br>真实实验直接在浮窗里加载。'],
    [35.15, 3.59, '点协助扩散，再切慢速，<br>讲解跟着画面走。'],
    [39.05, 3.99, '打开一次，自动缓存。断网，也照常上课。'],
    [43.35, 3.85, '低配电脑？收起就不占用，待机内存减半。'],
    [47.45, 4.27, '自己的实验，拖进来就能用。<br>免安装，免管理员。'],
    [52.45, 3.97, 'LabFloat，开源免费。<br>GitHub 搜索 LabFloat。'],
    [56.70, 2.32, '让每一页课件，都能长出实验。', 1]
  ];

  /* ---------------- canvas background ---------------- */
  var fx = $('#fx'), fxc = fx.getContext('2d');
  var FXW = 540, FXH = 960;
  var fx2 = $('#fx2'), fxc2 = fx2.getContext('2d');

  function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function rgb(a, al) { return 'rgba(' + Math.round(a[0]) + ',' + Math.round(a[1]) + ',' + Math.round(a[2]) + ',' + (al === undefined ? 1 : al) + ')'; }
  function mixc(a, b, k) { return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; }

  var PALS = [
    { base: '#050912', cols: ['#1e3a8a', '#0e7490', '#3b1d6e', '#1d4ed8'], dark: true },
    { base: '#060b18', cols: ['#2563eb', '#06b6d4', '#4f46e5', '#0e7490'], dark: true },
    { base: '#eef3fb', cols: ['#ffffff', '#cfe0ff', '#d8f3ee', '#f6f1ff'], dark: false },
    { base: '#061019', cols: ['#0e7490', '#2563eb', '#4f46e5', '#0b3b5e'], dark: true },
    { base: '#061019', cols: ['#0e7490', '#2563eb', '#4f46e5', '#0b2f55'], dark: true },
    { base: '#070a1c', cols: ['#4f46e5', '#2563eb', '#0ea5e9', '#1e1b4b'], dark: true }
  ];

  function palAt(t) {
    var i = 0;
    for (var k = 1; k < PALS.length; k++) { if (t >= BOUNDS[k]) i = k; }
    var cur = PALS[i];
    var blend = 0, prev = null;
    if (i > 0 && t < BOUNDS[i] + 0.8) { blend = eo(seg(t, BOUNDS[i], BOUNDS[i] + 0.8)); prev = PALS[i - 1]; }
    var out = { base: hex(cur.base), cols: cur.cols.map(hex), dark: cur.dark };
    if (prev) {
      var p = { base: hex(prev.base), cols: prev.cols.map(hex), dark: prev.dark };
      out.base = mixc(p.base, out.base, blend);
      out.cols = out.cols.map(function (c, ci) { return mixc(p.cols[ci], c, blend); });
      out.dark = blend < 0.5 ? p.dark : cur.dark;
    }
    return out;
  }

  var BLOBS = [
    { x: 0.24, y: 0.22, r: 0.60, ph: 0.0, dx: 0.10, dy: 0.07, sp: 0.21 },
    { x: 0.78, y: 0.38, r: 0.54, ph: 1.7, dx: 0.08, dy: 0.10, sp: 0.17 },
    { x: 0.36, y: 0.72, r: 0.62, ph: 3.1, dx: 0.09, dy: 0.06, sp: 0.19 },
    { x: 0.82, y: 0.86, r: 0.50, ph: 4.4, dx: 0.07, dy: 0.08, sp: 0.23 }
  ];

  function drawFX(t) {
    var p = palAt(t);
    var g = fxc.createLinearGradient(0, 0, 0, FXH);
    g.addColorStop(0, rgb(p.base));
    g.addColorStop(1, rgb(p.dark ? mixc(p.base, [0, 0, 0], 0.35) : mixc(p.base, [255, 255, 255], 0.18)));
    fxc.globalCompositeOperation = 'source-over';
    fxc.fillStyle = g;
    fxc.fillRect(0, 0, FXW, FXH);
    fxc.globalCompositeOperation = p.dark ? 'lighter' : 'source-over';
    for (var i = 0; i < BLOBS.length; i++) {
      var b = BLOBS[i];
      var cx = (b.x + b.dx * Math.sin(t * b.sp + b.ph)) * FXW;
      var cy = (b.y + b.dy * Math.cos(t * b.sp * 0.8 + b.ph * 1.3)) * FXH;
      var rad = (b.r + 0.06 * Math.sin(t * 0.31 + b.ph)) * FXH * 0.82;
      var col = p.cols[i % p.cols.length];
      var rg = fxc.createRadialGradient(cx, cy, 0, cx, cy, rad);
      var a0 = p.dark ? (0.46 + 0.10 * Math.sin(t * 0.23 + i)) : 0.95;
      rg.addColorStop(0, rgb(col, a0));
      rg.addColorStop(0.55, rgb(col, a0 * 0.42));
      rg.addColorStop(1, rgb(col, 0));
      fxc.fillStyle = rg;
      fxc.fillRect(0, 0, FXW, FXH);
    }
    fxc.globalCompositeOperation = 'source-over';
    var vg = fxc.createLinearGradient(0, 0, 0, FXH);
    if (p.dark) {
      vg.addColorStop(0, 'rgba(2,4,10,0.42)');
      vg.addColorStop(0.34, 'rgba(2,4,10,0)');
      vg.addColorStop(0.70, 'rgba(2,4,10,0)');
      vg.addColorStop(1, 'rgba(2,4,10,0.62)');
    } else {
      vg.addColorStop(0, 'rgba(255,255,255,0.62)');
      vg.addColorStop(0.36, 'rgba(255,255,255,0)');
      vg.addColorStop(1, 'rgba(206,222,248,0.55)');
    }
    fxc.fillStyle = vg;
    fxc.fillRect(0, 0, FXW, FXH);
  }

  /* ---------------- particles ---------------- */
  var seed = 20261222;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  var DUST = [];
  for (var di = 0; di < 46; di++) {
    DUST.push({ x: rnd() * 1080, y: rnd() * 1920, r: 1.2 + rnd() * 3.0, ph: rnd() * TAU, sp: 0.25 + rnd() * 0.5, dr: 18 + rnd() * 44, a: 0.14 + rnd() * 0.36 });
  }

  var BURSTS = [
    { t: 4.78, x: 540, y: 1060, n: 26, dur: 0.6, sp: 270, size: 2.8, ring: true, cols: [[255, 255, 255], [150, 200, 255], [127, 179, 255]] },
    { t: 5.98, x: 540, y: 860, n: 66, dur: 1.05, sp: 580, size: 4.2, ring: true, cols: [[255, 255, 255], [150, 200, 255], [170, 150, 255]] },
    { t: 12.30, x: 900, y: 668, n: 18, dur: 0.60, sp: 210, size: 2.6, ring: true, cols: [[170, 225, 255], [255, 255, 255]] },
    { t: 18.12, x: 540, y: 800, n: 58, dur: 1.00, sp: 540, size: 4.0, ring: true, cols: [[255, 255, 255], [190, 220, 255], [120, 200, 255]] },
    { t: 27.05, x: 540, y: 700, n: 46, dur: 0.95, sp: 430, size: 3.4, ring: true, cols: [[255, 255, 255], [125, 211, 252], [125, 211, 252]] },
    { t: 29.22, x: 540, y: 780, n: 34, dur: 0.85, sp: 440, size: 3.4, ring: false, cols: [[255, 255, 255], [170, 230, 255]] },
    { t: 29.36, x: 540, y: 880, n: 30, dur: 0.80, sp: 330, size: 3.0, ring: true, cols: [[255, 255, 255], [110, 235, 240]] },
    { t: 32.48, x: 289.5, y: 861.4, n: 22, dur: 0.55, sp: 230, size: 2.6, ring: true, cols: [[255, 255, 255], [125, 211, 252], [125, 211, 252]] },
    { t: 33.78, x: 540, y: 920, n: 16, dur: 0.55, sp: 190, size: 2.4, ring: false, cols: [[255, 255, 255], [125, 211, 252]] },
    { t: 36.56, x: 551, y: 1019, n: 20, dur: 0.55, sp: 220, size: 2.6, ring: true, cols: [[255, 255, 255], [125, 211, 252], [125, 211, 252]] },
    { t: 38.58, x: 540, y: 780, n: 44, dur: 0.90, sp: 460, size: 3.6, ring: false, cols: [[255, 255, 255], [170, 230, 255]] },
    { t: 40.10, x: 860, y: 540, n: 26, dur: 0.80, sp: 300, size: 3.0, ring: true, cols: [[255, 255, 255], [125, 225, 252]] },
    { t: 44.90, x: 540, y: 620, n: 34, dur: 0.85, sp: 380, size: 3.2, ring: true, cols: [[255, 255, 255], [170, 220, 255], [110, 235, 255]] },
    { t: 49.72, x: 126, y: 752, n: 18, dur: 0.5, sp: 190, size: 2.4, ring: true, cols: [[160, 240, 255], [255, 255, 255], [140, 215, 255]] },
    { t: 50.08, x: 540, y: 1220, n: 22, dur: 0.55, sp: 210, size: 2.6, ring: true, cols: [[160, 240, 255], [255, 255, 255], [140, 215, 255]] },
    { t: 52.12, x: 540, y: 820, n: 72, dur: 1.12, sp: 600, size: 4.4, ring: true, cols: [[255, 255, 255], [200, 220, 255], [150, 180, 255]] },
    { t: 52.74, x: 540, y: 922, n: 20, dur: 0.6, sp: 220, size: 2.8, ring: false, cols: [[255, 255, 255], [190, 230, 255]] }
  ];

  function drawFX2(t) {
    fxc2.clearRect(0, 0, 1080, 1920);
    var light = (t >= 18.35 && t < 29.15);
    /* dust */
    for (var i = 0; i < DUST.length; i++) {
      var d = DUST[i];
      var x = (d.x + Math.sin(t * d.sp + d.ph) * d.dr + 1080) % 1080;
      var y = ((d.y - t * (6 + d.sp * 12)) % 1920 + 1920) % 1920;
      var tw = 0.55 + 0.45 * Math.sin(t * 1.3 + d.ph);
      fxc2.fillStyle = light ? 'rgba(40,80,150,' + (d.a * tw * 0.8).toFixed(3) + ')' : 'rgba(210,230,255,' + (d.a * tw).toFixed(3) + ')';
      fxc2.beginPath();
      fxc2.arc(x, y, d.r, 0, TAU);
      fxc2.fill();
    }
    /* bursts */
    for (var b = 0; b < BURSTS.length; b++) {
      var e = BURSTS[b];
      var k = (t - e.t) / e.dur;
      if (k <= 0 || k >= 1.15) continue;
      var kk = clamp(k, 0, 1);
      if (e.ring && kk < 1) {
        var rr = e.sp * 0.72 * eo(kk) + 24;
        var ra = Math.pow(1 - kk, 2) * 0.55;
        fxc2.strokeStyle = 'rgba(255,255,255,' + ra.toFixed(3) + ')';
        fxc2.lineWidth = Math.max(1, 5 * (1 - kk));
        fxc2.beginPath();
        fxc2.arc(e.x, e.y, rr, 0, TAU);
        fxc2.stroke();
      }
      for (var j = 0; j < e.n; j++) {
        if (kk >= 1) continue;
        var ang = (j / e.n) * TAU + b * 1.7;
        var spd = e.sp * (0.42 + 0.58 * ((j * 7 + b * 3) % 10) / 10);
        var dist = spd * eo(kk);
        var px = e.x + Math.cos(ang) * dist;
        var py = e.y + Math.sin(ang) * dist * 0.94 - 26 * kk;
        var al = Math.pow(1 - kk, 1.5) * 0.92;
        var cc = e.cols[j % e.cols.length];
        fxc2.fillStyle = 'rgba(' + cc[0] + ',' + cc[1] + ',' + cc[2] + ',' + al.toFixed(3) + ')';
        fxc2.beginPath();
        fxc2.arc(px, py, e.size * (0.5 + 0.5 * (1 - kk)), 0, TAU);
        fxc2.fill();
      }
    }
  }

  var FLASHES = [
    { t: 5.98, a: 0.9, d: 0.45, x: '50%', y: '40%' },
    { t: 18.12, a: 0.86, d: 0.42, x: '50%', y: '42%' },
    { t: 29.22, a: 0.5, d: 0.3, x: '50%', y: '42%' },
    { t: 38.58, a: 0.86, d: 0.42, x: '50%', y: '42%' },
    { t: 52.12, a: 0.94, d: 0.5, x: '50%', y: '42%' }
  ];
  var STREAKS = [
    { t: 17.80, d: 0.58 }, { t: 38.36, d: 0.58 }, { t: 51.88, d: 0.62 }
  ];
  var flash = $('#flash'), streak = $('#streak'), blackout = $('#blackout');
  function updateOverlays(t) {
    var fo = 0, fx0 = '50%', fy0 = '40%';
    for (var i = 0; i < FLASHES.length; i++) {
      var f = FLASHES[i];
      if (t >= f.t - 0.06 && t <= f.t + f.d) {
        var k = seg(t, f.t - 0.06, f.t + 0.01) * (1 - eo(seg(t, f.t + 0.01, f.t + f.d)));
        if (k > fo) { fo = k * f.a; fx0 = f.x; fy0 = f.y; }
      }
    }
    flash.style.opacity = fo.toFixed(3);
    flash.style.setProperty('--fx', fx0);
    flash.style.setProperty('--fy', fy0);

    var so = 0, sx = 0;
    for (var s = 0; s < STREAKS.length; s++) {
      var st = STREAKS[s];
      var kk = seg(t, st.t, st.t + st.d);
      if (kk > 0 && kk < 1) { so = Math.sin(Math.PI * kk) * 0.85; sx = lerp(-260, 1500, eio(kk)); }
    }
    streak.style.opacity = so.toFixed(3);
    streak.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,0,0) rotate(14deg)';
    if (blackout) op(blackout, (1 - seg(t, 0, 0.38)) + seg(t, 59.08, 59.6));
  }

  function updateChrome(t) {
    document.body.setAttribute('data-tone', (t >= 18.35 && t < 29.15) ? 'light' : 'dark');
  }

  var subs = $('#subs');
  var lastSubHtml = '';
  function updateSubs(t) {
    var shown = false;
    for (var i = 0; i < SUBS.length; i++) {
      var s = SUBS[i], a = s[0] - 0.12, b = s[0] + s[1] + 0.28;
      if (s[3]) continue;
      if (t >= a && t <= b) {
        var o = seg(t, a, a + 0.12) * (1 - seg(t, b - 0.16, b));
        if (s[2] !== lastSubHtml) { subs.innerHTML = s[2]; lastSubHtml = s[2]; }
        subs.style.opacity = o.toFixed(3);
        subs.style.transform = 'translateY(' + ((1 - eo(seg(t, a, a + 0.18))) * 10).toFixed(1) + 'px)';
        shown = true;
        break;
      }
    }
    if (!shown) subs.style.opacity = '0';
  }

  /* =====================================================================
     S0 — 被切碎的课堂 (0.0 – 6.6)
     ===================================================================== */
  var s0 = $('#s0');
  var S0_CARDS = [
    { el: $('#cw1'), x: 64, y: 820, w: 504, h: 314, rot: -6, inAt: 0.40, hot: [2.05, 2.58], z: 2 },
    { el: $('#cw2'), x: 532, y: 870, w: 468, h: 292, rot: 4.5, inAt: 0.62, hot: [2.72, 3.16], z: 3 },
    { el: $('#cw3'), x: 132, y: 1074, w: 504, h: 314, rot: 2.5, inAt: 0.86, hot: [], z: 4 },
    { el: $('#cw4'), x: 602, y: 1148, w: 390, h: 224, rot: -3.5, inAt: 1.08, hot: [3.28, 3.78], z: 5 }
  ];
  var s0Ptr = $('#s0ptr'), s0Orb = $('#s0orb'), s0Ring = $('#s0ring');
  var S0_ORB = { x: 540, y: 1060 };
  var S0_PTS = [
    { t: 0.55, x: 856, y: 1466 },
    { t: 2.14, x: 334, y: 1008 },
    { t: 2.80, x: 742, y: 1014 },
    { t: 3.40, x: 800, y: 1212 }
  ];
  function s0PtrPos(t) {
    var cur = { x: S0_PTS[0].x, y: S0_PTS[0].y };
    for (var i = 0; i < S0_PTS.length; i++) {
      var p = S0_PTS[i];
      if (t >= p.t) { cur = p; continue; }
      var a = p.t - 0.46;
      if (t <= a) return cur;
      var k = eio(seg(t, a, p.t));
      return { x: lerp(cur.x, p.x, k), y: lerp(cur.y, p.y, k) };
    }
    return cur;
  }
  function updateS0(t) {
    var o0 = seg(t, 0, 0.05) * (1 - seg(t, 6.2, 6.6));
    var zo = eo(seg(t, 5.7, 6.3));
    s0.style.visibility = o0 > 0.002 ? 'visible' : 'hidden';
    op(s0, o0 * (1 - 0.35 * zo));
    tf(s0, 'scale(' + (1 + 0.05 * zo).toFixed(4) + ')');
    flt(s0, zo > 0 ? 'blur(' + (7 * zo).toFixed(2) + 'px)' : 'none');

    var bg = $('#s0bg');
    op(bg, 0.4 * seg(t, 0, 0.5) * (1 - seg(t, 5.8, 6.25)));
    tf(bg, 'scale(' + (1.08 - 0.08 * eio(seg(t, 0, 6.6))).toFixed(4) + ') translate3d(0,' + (lerp(-16, 14, seg(t, 0, 6.6))).toFixed(1) + 'px,0)');
    flt(bg, 'saturate(0.42) brightness(0.52) blur(3.4px)');

    var eye = $('#s0eye');
    op(eye, win(t, 0.34, 2.42, 0.28, 0.28));
    tf(eye, 'translate3d(0,' + (12 * (1 - eo(seg(t, 0.34, 0.9)))).toFixed(1) + 'px,0)');

    var hook = $('#s0hook');
    op(hook, 1);
    for (var i = 0; i < 3; i++) {
      var ln = $('#s0h' + (i + 1));
      var inAt = [0.38, 1.10, 2.25][i];
      var inK = eo(seg(t, inAt, inAt + 0.55));
      var outK = seg(t, 3.84 + i * 0.04, 3.84 + i * 0.04 + 0.32);
      op(ln, inK * (1 - outK));
      tf(ln, 'translate3d(0,' + ((1 - inK) * 96 - outK * 110).toFixed(1) + 'px,0)');
      flt(ln, 'blur(' + (inK < 1 ? (1 - inK) * 6 : 0 + outK * 8).toFixed(2) + 'px)');
    }
    var hit = $('#s0hit');
    op(hit, 1);
    for (var j = 0; j < 2; j++) {
      var hl = $('#s0' + (j === 0 ? 'a' : 'b'));
      var hitAt = [4.14, 4.86][j];
      var hi = eo(seg(t, hitAt, hitAt + 0.52));
      var ho = seg(t, 5.86, 6.04);
      op(hl, hi * (1 - ho));
      tf(hl, 'translate3d(0,' + ((1 - hi) * 124 - ho * 120).toFixed(1) + 'px,0)');
      flt(hl, 'blur(' + (ho * 8 + (1 - hi) * 5).toFixed(2) + 'px)');
    }

    /* clutter windows pile up, then collapse into the orb */
    for (var c = 0; c < S0_CARDS.length; c++) {
      var cd = S0_CARDS[c], el = cd.el;
      var kIn = clamp(spring(seg(t, cd.inAt, cd.inAt + 0.62)));
      var fo = seg(t, cd.inAt, cd.inAt + 0.22);
      var exAt = 3.96 + c * 0.045;
      var ex = eio(seg(t, exAt, exAt + 0.30));
      var ty = (1 - kIn) * 56 - 26 * ex;
      var sc = (0.86 + 0.14 * kIn) * (1 - 0.08 * ex);
      var rot = cd.rot + (1 - kIn) * -7 + (c % 2 ? 1 : -1) * 5 * ex;
      op(el, fo * (1 - ex));
      tf(el, 'translate3d(0,' + ty.toFixed(1) + 'px,0) rotate(' + rot.toFixed(2) + 'deg) scale(' + sc.toFixed(4) + ')');
      flt(el, ex > 0 ? 'blur(' + (4 * ex).toFixed(2) + 'px)' : 'none');
      el.style.zIndex = String(cd.z);
      var hotNow = cd.hot.length && t >= cd.hot[0] && t <= cd.hot[1] && t < 3.92;
      el.classList.toggle('is-hot', !!hotNow);
    }

    var pp = s0PtrPos(t);
    var press = 0;
    for (var q = 1; q < S0_PTS.length; q++) {
      var dtp = t - S0_PTS[q].t;
      if (dtp >= 0 && dtp < 0.3) press = Math.max(press, Math.exp(-dtp * 15));
    }
    op(s0Ptr, seg(t, 0.48, 0.68) * (1 - seg(t, 3.86, 4.08)));
    tf(s0Ptr, 'translate3d(' + (pp.x - 4).toFixed(1) + 'px,' + (pp.y - 2).toFixed(1) + 'px,0) scale(' + (1 - 0.13 * press).toFixed(3) + ')');

    /* screen keeps jumping between the deck and the browser lab */
    var s0Alt = $('#s0alt'), s0AltA = $('#s0altA'), s0AltB = $('#s0altB'), s0AltFlash = $('#s0altflash');
    var SW = [4.34, 4.66, 4.98, 5.24, 5.50, 5.76];
    op(s0Orb, 0); op(s0Ring, 0);
    op(s0Alt, seg(t, 4.32, 4.42));
    if (t >= SW[0]) {
      var idx = 0;
      for (var w = 0; w < SW.length; w++) if (t >= SW[w]) idx = w;
      var act = idx % 2, swT = SW[idx];
      var kIn = eo(seg(t, swT, swT + 0.13));
      var fl = 0;
      for (var w2 = 0; w2 <= idx; w2++) { var dtf = t - SW[w2]; if (dtf >= 0 && dtf < 0.24) fl = Math.max(fl, Math.exp(-dtf * 20)); }
      op(s0AltA, 1);
      op(s0AltB, idx >= 1 ? 1 : 0);
      var elAct = act === 0 ? s0AltA : s0AltB;
      var elOld = act === 0 ? s0AltB : s0AltA;
      tf(elAct, 'translate3d(0,' + ((1 - kIn) * 22).toFixed(1) + 'px,0) scale(' + (0.982 + 0.018 * kIn).toFixed(4) + ')');
      elAct.style.zIndex = '3';
      elOld.style.zIndex = '2';
      op(s0AltFlash, clamp(fl * 0.62, 0, 0.86));
    } else {
      op(s0AltA, 0); op(s0AltB, 0); op(s0AltFlash, 0);
    }
  }

  /* =====================================================================
     S1 — 悬浮球 → 展开面板 (6.6 – 18.2)
     ===================================================================== */
  var s1 = $('#s1');
  var s1Specs = [];
  for (var si = 0; si < 4; si++) s1Specs.push($('#sp' + (si + 1)));
  var s1Bg1 = $('#s1bg1'), s1Bg2 = $('#s1bg2'), s1Bg3 = $('#s1bg3'), s1WinLabel = $('#s1winlabel');
  function updateS1(t) {
    var o = seg(t, 6.38, 6.62) * (1 - seg(t, 17.95, 18.24));
    var zo = eio(seg(t, 17.35, 18.1));
    s1.style.visibility = o > 0.002 ? 'visible' : 'hidden';
    op(s1, o);
    tf(s1, 'scale(' + (1 + 0.08 * zo).toFixed(4) + ')');
    flt(s1, zo > 0 ? 'blur(' + (6 * zo).toFixed(2) + 'px)' : 'none');

    /* Beat 1a — brand */
    var brand = $('#s1brand');
    var bOut = eo(seg(t, 9.1, 9.7));
    op(brand, seg(t, 6.42, 6.68) * (1 - seg(t, 9.15, 9.7)));
    tf(brand, 'translate3d(0,' + (-190 * bOut).toFixed(1) + 'px,0) scale(' + (1 - 0.18 * bOut).toFixed(4) + ')');
    flt(brand, bOut > 0 ? 'blur(' + (9 * bOut).toFixed(2) + 'px)' : 'none');

    var orb = $('#s1orb');
    var sp = clamp(spring(seg(t, 6.42, 7.25)));
    tf(orb, 'translate3d(0,' + (Math.sin(t * 1.5) * 6).toFixed(1) + 'px,0) scale(' + (0.3 + 0.7 * sp).toFixed(4) + ') rotate(' + ((1 - sp) * -36).toFixed(1) + 'deg)');
    op(orb, seg(t, 6.42, 6.56));
    for (var r = 0; r < 2; r++) {
      var ring = $('#s1orb .r' + (r + 1));
      var ph = ((t * 0.65 + r * 0.5) % 1);
      op(ring, (1 - ph) * 0.55 * seg(t, 6.6, 7.2));
      tf(ring, 'scale(' + (0.85 + 0.55 * ph).toFixed(3) + ')');
    }
    var nameEl = $('#s1name');
    var nk = eo(seg(t, 6.72, 7.4));
    op(nameEl, seg(t, 6.7, 6.86));
    tf(nameEl, 'translate3d(0,' + ((1 - nk) * 130).toFixed(1) + 'px,0)');
    flt(nameEl, nk < 1 ? 'blur(' + ((1 - nk) * 8).toFixed(2) + 'px)' : 'none');
    var nameSpan = $('#s1name span');
    nameSpan.style.backgroundPosition = (70 - 70 * eio(seg(t, 7.0, 8.15))) + '% 0';
    var dek = $('#s1dek');
    op(dek, win(t, 7.28, 9.1, 0.35, 0.25));
    tf(dek, 'translate3d(0,' + ((1 - eo(seg(t, 7.28, 7.85))) * 18).toFixed(1) + 'px,0)');
    var tags = $('#s1tags').children;
    for (var g = 0; g < tags.length; g++) {
      var tg = clamp(spring(seg(t, 8.2 + g * 0.1, 8.68 + g * 0.1)));
      op(tags[g], seg(t, 8.2 + g * 0.1, 8.42 + g * 0.1) * (1 - seg(t, 9.1, 9.45)));
      tf(tags[g], 'translate3d(0,' + ((1 - tg) * 26).toFixed(1) + 'px,0) scale(' + (0.86 + 0.14 * tg).toFixed(3) + ')');
    }
    var s1line = $('#s1line'), s1foot = $('#s1foot');
    var lfIn = eo(seg(t, 8.5, 9.0)), lfOut = seg(t, 9.1, 9.5);
    op(s1line, seg(t, 8.5, 8.8) * (1 - lfOut));
    tf(s1line, 'scaleX(' + (0.2 + 0.8 * lfIn).toFixed(3) + ')');
    op(s1foot, seg(t, 8.62, 8.95) * (1 - lfOut));
    tf(s1foot, 'translate3d(0,' + ((1 - eo(seg(t, 8.62, 9.05))) * 14).toFixed(1) + 'px,0)');

    /* Beat 1b — the orb stays still while windows swap behind it */
    var wps = $('#s1wps');
    var wIn = clamp(spring(seg(t, 9.55, 10.35)));
    var clickDim = seg(t, 12.2, 12.38) * (1 - seg(t, 12.52, 12.8));
    op(wps, seg(t, 9.55, 9.85) * (1 - seg(t, 12.2, 12.52)));
    tf(wps, 'perspective(1500px) translate3d(0,' + ((1 - wIn) * 74 + Math.sin(t * 0.9) * 4).toFixed(1) + 'px,0) rotateX(' + ((1 - wIn) * 8 - 1.8 * Math.sin(t * 0.75)).toFixed(2) + 'deg) scale(' + (0.9 + 0.1 * wIn).toFixed(4) + ')');
    flt(wps, 'brightness(' + (1 - 0.44 * clickDim).toFixed(3) + ')');

    var b1out = seg(t, 10.66, 10.86);
    op(s1Bg1, seg(t, 9.55, 9.85) * (1 - b1out));
    tf(s1Bg1, 'translate3d(' + (-26 * b1out).toFixed(1) + 'px,0) scale(' + (1 + 0.015 * b1out).toFixed(4) + ')');
    var b2in = seg(t, 10.62, 10.84), b2out = seg(t, 11.46, 11.68);
    op(s1Bg2, b2in * (1 - b2out));
    tf(s1Bg2, 'translate3d(' + ((1 - eo(b2in)) * 26 - 26 * b2out).toFixed(1) + 'px,0)');
    var b3in = seg(t, 11.42, 11.64);
    op(s1Bg3, b3in);
    tf(s1Bg3, 'translate3d(' + ((1 - eo(b3in)) * 26).toFixed(1) + 'px,0)');
    op(s1WinLabel, seg(t, 9.82, 10.02) * (1 - seg(t, 12.18, 12.36)) * seg(t, 10.1, 10.3));
    setText(s1WinLabel, t < 10.68 ? 'WPS 演示' : (t < 11.48 ? 'PDF 课件' : '任意窗口'));

    var floatEl = $('#s1float');
    var fIn = clamp(spring(seg(t, 10.32, 10.86)));
    var clickK = t > 12.2 ? Math.exp(-(t - 12.2) * 9) : 0;
    op(floatEl, seg(t, 10.32, 10.52) * (1 - seg(t, 12.52, 12.82)));
    tf(floatEl, 'translate3d(0,' + ((1 - fIn) * 34 + 4 * clickK).toFixed(1) + 'px,0) scale(' + (0.7 + 0.3 * fIn + 0.06 * clickK).toFixed(4) + ')');
    var fA = $('#s1ringA'), fB = $('#s1ringB');
    var ka = seg(t, 12.2, 12.72), kb = seg(t, 12.29, 12.81);
    op(fA, ka > 0 && ka < 1 ? (1 - ka) * 0.9 * (1 - seg(t, 12.52, 12.8)) : 0);
    tf(fA, 'scale(' + (1 + 2.9 * eo(ka)).toFixed(3) + ')');
    op(fB, kb > 0 && kb < 1 ? (1 - kb) * 0.75 * (1 - seg(t, 12.52, 12.8)) : 0);
    tf(fB, 'scale(' + (1 + 2.2 * eo(kb)).toFixed(3) + ')');

    /* Beat 1c — panel unfolds from the orb position */
    var panel = $('#s1panel');
    var pIn = clamp(spring(seg(t, 12.35, 13.28)));
    var pOut = eio(seg(t, 17.35, 18.12));
    op(panel, seg(t, 12.35, 12.58) * (1 - seg(t, 17.94, 18.2)));
    tf(panel, 'perspective(1600px) translate3d(' + ((1 - pIn) * 210).toFixed(1) + 'px,' + ((1 - pIn) * 92 - pOut * 170 + Math.sin(t * 0.85) * 5).toFixed(1) + 'px,0) rotateY(' + ((1 - pIn) * -24).toFixed(2) + 'deg) rotateX(' + ((1 - pIn) * 6).toFixed(2) + 'deg) scale(' + (0.55 + 0.45 * pIn + 1.05 * pOut).toFixed(4) + ')');
    flt(panel, 'blur(' + (8 * pOut + 6 * (1 - eo(seg(t, 12.5, 13.05)))).toFixed(2) + 'px)');

    for (var s = 0; s < 4; s++) {
      var el = s1Specs[s];
      var t0 = 12.92 + s * 0.16;
      var kin = clamp(spring(seg(t, t0, t0 + 0.52)));
      op(el, seg(t, t0, t0 + 0.2) * (1 - seg(t, 17.1, 17.42)));
      tf(el, 'translate3d(0,' + ((1 - kin) * 30).toFixed(1) + 'px,0) scale(' + (0.86 + 0.14 * kin).toFixed(4) + ')');
    }
  }

  /* =====================================================================
     S2 — 学科 / 106 / 搜索 (18.2 – 29.3, pearl light)
     ===================================================================== */
  var s2 = $('#s2');
  var s2Shell = $('#s2shell'), s2V1 = $('#s2v1'), s2V2 = $('#s2v2');
  var s2Tabs = [];
  (function () { var tt = document.querySelectorAll('#s2tabs .s2-tab'); for (var i = 0; i < tt.length; i++) s2Tabs.push(tt[i]); })();
  var s2Rows1 = [], s2Rows2 = [];
  (function () {
    var r1 = document.querySelectorAll('#s2v1 .s2-srow'); for (var i = 0; i < r1.length; i++) s2Rows1.push(r1[i]);
    var r2 = document.querySelectorAll('#s2v2 .s2-r2'); for (var j = 0; j < r2.length; j++) s2Rows2.push(r2[j]);
  })();
  var s2BioRow = $('#s2biorow'), s2BioGrid = $('#s2biogrid'), s2BioChips = [];
  (function () { var cc = s2BioGrid.children; for (var i = 0; i < cc.length; i++) s2BioChips.push(cc[i]); })();
  var s2Num = $('#s2num'), s2Typed = $('#s2typed'), s2Caret = $('#s2caret'), s2Ph = $('#s2ph'), s2Alias = $('#s2alias');
  var s2Search = $('#s2search'), s2Res = $('#s2res');
  var s2H1a = $('#s2h1a'), s2H1b = $('#s2h1b');
  var s2Chars = [25.0, 25.23, 25.46, 25.69, 25.92, 26.15, 26.38, 26.61, 26.84];

  function updateS2(t) {
    var o = seg(t, 18.0, 18.24) * (1 - seg(t, 28.95, 29.3));
    var zo = eio(seg(t, 28.85, 29.28));
    s2.style.visibility = o > 0.002 ? 'visible' : 'hidden';
    op(s2, o);
    tf(s2, 'scale(' + (1 + 0.06 * zo).toFixed(4) + ')');
    flt(s2, zo > 0 ? 'blur(' + (6 * zo).toFixed(2) + 'px)' : 'none');

    /* Beat 2a / 2b — one fixed library shell (18.2 – 24.0) */
    var b1 = $('#s2b1');
    var b1o = eo(seg(t, 20.0, 20.36));
    op(b1, seg(t, 18.12, 18.3) * (1 - seg(t, 20.2, 20.38)));
    tf(b1, 'translate3d(0,' + (-72 * b1o).toFixed(1) + 'px,0)');
    flt(b1, b1o > 0 ? 'blur(' + (6 * b1o).toFixed(2) + 'px)' : 'none');
    var e1 = $('#s2eye1');
    op(e1, seg(t, 18.22, 18.5));
    tf(e1, 'translate3d(0,' + (10 * (1 - eo(seg(t, 18.22, 18.72)))).toFixed(1) + 'px,0)');
    var k1a = eo(seg(t, 18.32, 18.98)), k1b = eo(seg(t, 18.5, 19.16));
    op(s2H1a, seg(t, 18.32, 18.5)); tf(s2H1a, 'translate3d(0,' + ((1 - k1a) * 90).toFixed(1) + 'px,0)');
    op(s2H1b, seg(t, 18.5, 18.68)); tf(s2H1b, 'translate3d(0,' + ((1 - k1b) * 90).toFixed(1) + 'px,0)');

    /* shell stays put for both beats */
    var shIn = clamp(spring(seg(t, 18.2, 18.92)));
    var shOut = eio(seg(t, 23.86, 24.06));
    op(s2Shell, seg(t, 18.2, 18.42) * (1 - shOut));
    tf(s2Shell, 'translate3d(0,' + ((1 - shIn) * 62 - 26 * shOut).toFixed(1) + 'px,0) scale(' + (0.94 + 0.06 * shIn - 0.02 * shOut).toFixed(4) + ')');
    flt(s2Shell, shOut > 0 ? 'blur(' + (4 * shOut).toFixed(2) + 'px)' : 'none');

    var b2 = $('#s2b2');
    op(b2, seg(t, 20.34, 20.52) * (1 - seg(t, 23.78, 23.96)));

    var sel = eo(seg(t, 19.32, 19.66));
    var activeSub = (t >= 19.3 && t < 20.2) ? 'biology' : 'all';
    for (var ti = 0; ti < s2Tabs.length; ti++) {
      var tab = s2Tabs[ti];
      var on = tab.getAttribute('data-sub') === activeSub;
      tab.classList.toggle('on', on);
      var popT = activeSub === 'biology'
        ? (t >= 19.3 ? Math.exp(-(t - 19.3) * 8) : 0)
        : (t >= 20.2 ? Math.exp(-(t - 20.2) * 8) * 0.45 : 0);
      tf(tab, 'scale(' + (1 + 0.06 * popT).toFixed(4) + ')');
    }

    /* view 1 — subject list + bio expansion (18.34 – 20.34) */
    op(s2V1, seg(t, 18.34, 18.56) * (1 - seg(t, 20.04, 20.34)));
    tf(s2V1, 'translate3d(0,' + (-14 * seg(t, 20.06, 20.34)).toFixed(1) + 'px,0)');
    for (var i = 0; i < s2Rows1.length; i++) {
      var r = s2Rows1[i];
      var isBio = r.getAttribute('data-sub') === 'biology';
      var rIn = clamp(spring(seg(t, 18.46 + i * 0.07, 18.46 + i * 0.07 + 0.56)));
      var rfo = seg(t, 18.46 + i * 0.07, 18.46 + i * 0.07 + 0.2);
      var dim = isBio ? 1 : 1 - 0.62 * sel;
      op(r, rfo * dim);
      tf(r, 'translate3d(0,' + ((1 - rIn) * 26).toFixed(1) + 'px,0)');
      if (isBio) {
        var rk = clamp(spring(seg(t, 19.3, 19.92)));
        r.style.height = (84 + 56 * rk).toFixed(1) + 'px';
        r.classList.toggle('is-sel', t >= 19.3 && t < 20.14);
      } else {
        r.style.height = '84px';
        r.classList.remove('is-sel');
      }
    }
    op(s2BioGrid, seg(t, 19.48, 19.78));
    tf(s2BioGrid, 'translate3d(0,' + ((1 - eo(seg(t, 19.48, 19.86))) * 8).toFixed(1) + 'px,0)');
    for (var bc = 0; bc < s2BioChips.length; bc++) {
      var bch = s2BioChips[bc];
      var bIn = clamp(spring(seg(t, 19.48 + bc * 0.045, 19.48 + bc * 0.045 + 0.44)));
      op(bch, seg(t, 19.48 + bc * 0.045, 19.66 + bc * 0.045));
      tf(bch, 'scale(' + (0.84 + 0.16 * bIn).toFixed(4) + ')');
    }

    /* view 2 — 106 counter + five subject rows (20.24 – 24.0) */
    op(s2V2, seg(t, 20.24, 20.48));
    var e2 = $('#s2eye2');
    op(e2, seg(t, 20.36, 20.62));
    tf(e2, 'translate3d(0,' + (10 * (1 - eo(seg(t, 20.36, 20.86)))).toFixed(1) + 'px,0)');
    var nk = eo(seg(t, 20.38, 21.62));
    setText(s2Num, String(Math.round(106 * nk)));
    var numIn = eo(seg(t, 20.34, 20.98));
    var nDone = t > 21.62 ? Math.exp(-(t - 21.62) * 7) : 0;
    tf(s2Num, 'translate3d(0,' + ((1 - numIn) * 34 - 4 * nDone).toFixed(1) + 'px,0) scale(' + ((0.9 + 0.1 * numIn) * (1 + 0.035 * nDone)).toFixed(4) + ')');
    var nl = $('#s2nl');
    var nlk = clamp(spring(seg(t, 20.5, 20.96)));
    op(nl, seg(t, 20.5, 20.68));
    tf(nl, 'translate3d(' + ((1 - nlk) * -18).toFixed(1) + 'px,0,0)');
    for (var j = 0; j < s2Rows2.length; j++) {
      var rr = s2Rows2[j];
      var t0r = 20.62 + j * 0.08;
      var k2 = clamp(spring(seg(t, t0r, t0r + 0.5)));
      op(rr, seg(t, t0r, t0r + 0.18));
      tf(rr, 'translate3d(0,' + ((1 - k2) * 24).toFixed(1) + 'px,0) scale(' + (0.96 + 0.04 * k2).toFixed(4) + ')');
    }

    /* Beat 2c — search */
    var b3 = $('#s2b3');
    var b3o = eo(seg(t, 28.9, 29.26));
    op(b3, seg(t, 23.94, 24.12) * (1 - seg(t, 29.08, 29.28)));
    tf(b3, 'translate3d(0,' + (-46 * b3o).toFixed(1) + 'px,0)');
    flt(b3, b3o > 0 ? 'blur(' + (7 * b3o).toFixed(2) + 'px)' : 'none');
    var e3 = $('#s2eye3');
    op(e3, seg(t, 24.02, 24.3));
    tf(e3, 'translate3d(0,' + (10 * (1 - eo(seg(t, 24.02, 24.5)))).toFixed(1) + 'px,0)');

    var sk = clamp(spring(seg(t, 23.94, 24.72)));
    var pulse = 0, chars = 0;
    for (var cI = 0; cI < s2Chars.length; cI++) {
      if (t >= s2Chars[cI]) { pulse += Math.exp(-(t - s2Chars[cI]) * 12); chars++; }
    }
    op(s2Search, seg(t, 23.94, 24.14));
    tf(s2Search, 'translate3d(0,' + ((1 - sk) * 58).toFixed(1) + 'px,0) scale(' + (0.86 + 0.14 * sk + 0.006 * pulse).toFixed(4) + ')');
    setText(s2Typed, '物质的跨膜运输方式'.slice(0, chars));
    op(s2Ph, 1 - seg(t, 24.86, 24.99));
    op(s2Caret, seg(t, 24.88, 24.98) * (1 - seg(t, 26.9, 27.04)) * (0.28 + 0.72 * (0.5 + 0.5 * Math.cos((t - 24.9) * 10))));
    op(s2Alias, seg(t, 24.1, 24.3));

    var rT = 27.05;
    var rk = clamp(spring(seg(t, rT - 0.08, rT + 0.6)));
    var bump = t > 27.95 ? Math.exp(-(t - 27.95) * 7) : 0;
    op(s2Res, seg(t, rT, rT + 0.18));
    tf(s2Res, 'translate3d(0,' + ((1 - rk) * 48 + Math.sin(t * 1.4) * 3).toFixed(1) + 'px,0) scale(' + (0.84 + 0.16 * rk + 0.022 * bump).toFixed(4) + ')');
    var rg = s2Res.querySelector('.r-glow');
    op(rg, seg(t, rT, rT + 0.4) * (0.75 + 0.25 * Math.sin(t * 3.2)) + 0.35 * bump);

    var pv = $('#s2prev').children;
    for (var p = 0; p < pv.length; p++) {
      var t0p = 27.72 + p * 0.1;
      var pk = clamp(spring(seg(t, t0p, t0p + 0.5)));
      op(pv[p], seg(t, t0p, t0p + 0.18));
      tf(pv[p], 'translate3d(0,' + ((1 - pk) * 42).toFixed(1) + 'px,0) rotate(' + ((p - 1) * 1.2).toFixed(2) + 'deg) scale(' + (0.9 + 0.1 * pk).toFixed(4) + ')');
    }
  }

  /* =====================================================================
     S3 — 离线 / 低配 / 导入 (29.3 – 42.7, neon graphite)
     ===================================================================== */
  /* =====================================================================
     S2D — 实机录屏：搜到 → 点开 → 协助扩散 → 慢速 (29.3 – 38.7)
     ===================================================================== */
  var s2d = $('#s2d');
  var s2dScreen = $('#s2dscreen'), s2dVideo = $('#s2dvideo');
  var s2dEye = $('#s2deye'), s2dH1 = $('#s2dh1'), s2dH2 = $('#s2dh2');
  var s2dRec = $('#s2drec'), s2dCur = $('#s2dcur'), s2dRing = $('#s2dring');
  var s2dSteps = [$('#stp1'), $('#stp2'), $('#stp3')];
  var S2D_POINTS = [
    { t: 0.52, x: 206.3, y: 128.5 },
    { t: 1.22, x: 323.3, y: 205.0 },
    { t: 3.18, x: 269.5, y: 293.2 },
    { t: 5.13, x: 536.1, y: 367.3 },
    { t: 5.86, x: 536.1, y: 367.3 },
    { t: 7.26, x: 551.7, y: 463.3 }
  ];
  function s2dPos(u) {
    var cur = { x: S2D_POINTS[0].x, y: S2D_POINTS[0].y };
    for (var i = 0; i < S2D_POINTS.length; i++) {
      var p = S2D_POINTS[i];
      if (u >= p.t) { cur = p; continue; }
      var a = p.t - 0.42;
      if (u <= a) return cur;
      var k = eio(seg(u, a, p.t));
      return { x: lerp(cur.x, p.x, k), y: lerp(cur.y, p.y, k) };
    }
    return cur;
  }
  function updateS2D(t) {
    var u = t - T_REAL;
    var o = seg(t, T_REAL - 0.02, T_REAL + 0.2) * (1 - seg(t, T_REAL_END - 0.14, T_REAL_END + 0.08));
    s2d.style.visibility = o > 0.002 ? 'visible' : 'hidden';
    op(s2d, o);
    if (o <= 0.002) return;
    var outK = eo(seg(u, 9.02, 9.36));
    op(s2dEye, seg(u, 0.10, 0.36));
    tf(s2dEye, 'translate3d(0,' + (10 * (1 - eo(seg(u, 0.10, 0.58)))).toFixed(1) + 'px,0)');
    var k1 = eo(seg(u, 0.16, 0.82)), k2 = eo(seg(u, 0.32, 0.98));
    op(s2dH1, seg(u, 0.16, 0.34)); tf(s2dH1, 'translate3d(0,' + ((1 - k1) * 96).toFixed(1) + 'px,0)');
    op(s2dH2, seg(u, 0.32, 0.5)); tf(s2dH2, 'translate3d(0,' + ((1 - k2) * 96).toFixed(1) + 'px,0)');
    var sk = clamp(spring(seg(u, 0.22, 0.96)));
    op(s2dScreen, seg(u, 0.22, 0.4) * (1 - seg(u, 9.12, 9.4)));
    tf(s2dScreen, 'perspective(1600px) translate3d(0,' + ((1 - sk) * 64 - outK * 26).toFixed(1) + 'px,0) rotateX(' + ((1 - sk) * 6).toFixed(2) + 'deg) scale(' + (0.92 + 0.08 * sk - 0.03 * outK).toFixed(4) + ')');
    flt(s2dScreen, outK > 0 ? 'blur(' + (4 * outK).toFixed(2) + 'px)' : 'none');
    op(s2dRec, seg(u, 0.62, 0.86));
    var recDot = s2dRec.querySelector('i');
    if (recDot) recDot.style.opacity = (0.55 + 0.45 * Math.sin(u * 6.2)).toFixed(2);

    var pos = s2dPos(u);
    var sc = 1000 / 1080;
    var cx = pos.x * sc, cy = pos.y * sc;
    var press = 0;
    for (var i = 0; i < S2D_POINTS.length; i++) {
      var dt = u - S2D_POINTS[i].t;
      if (dt >= -0.02 && dt < 0.22) press = Math.max(press, Math.exp(-Math.max(0, dt) * 18));
    }
    op(s2dCur, seg(u, 0.24, 0.44));
    tf(s2dCur, 'translate3d(' + (cx - 4).toFixed(1) + 'px,' + (cy - 2).toFixed(1) + 'px,0) scale(' + (1 - 0.14 * press).toFixed(3) + ')');
    var ringK = 0, rx = 0, ry = 0;
    for (var j = 0; j < S2D_POINTS.length; j++) {
      var p = S2D_POINTS[j], d2 = u - p.t;
      if (d2 >= 0 && d2 < 0.5) { ringK = d2 / 0.5; rx = p.x * sc; ry = p.y * sc; break; }
    }
    if (ringK > 0) {
      op(s2dRing, (1 - ringK) * 0.9);
      tf(s2dRing, 'translate3d(' + rx.toFixed(1) + 'px,' + ry.toFixed(1) + 'px,0) scale(' + (0.5 + 2.4 * eo(ringK)).toFixed(3) + ')');
    } else op(s2dRing, 0);

    var state = [
      u < 1.02 ? 0 : (u < 3.46 ? 1 : 2),
      u < 3.18 ? 0 : (u < 4.74 ? 1 : 2),
      u < 5.13 ? 0 : (u < 7.82 ? 1 : 2)
    ];
    for (var si = 0; si < 3; si++) {
      var el = s2dSteps[si], st = state[si];
      var pin = clamp(spring(seg(u, 0.66 + si * 0.1, 1.14 + si * 0.1)));
      op(el, seg(u, 0.66 + si * 0.1, 0.84 + si * 0.1));
      tf(el, 'translate3d(0,' + ((1 - pin) * 22).toFixed(1) + 'px,0) scale(' + (0.88 + 0.12 * pin).toFixed(4) + ')');
      if (st === 0) {
        el.style.background = 'rgba(255,255,255,0.05)'; el.style.borderColor = 'rgba(255,255,255,0.12)'; el.style.color = 'rgba(245,248,255,0.52)';
        el.firstElementChild.style.background = 'rgba(255,255,255,0.1)'; el.firstElementChild.style.color = 'rgba(245,248,255,0.7)';
      } else if (st === 1) {
        var pulse = 0.5 + 0.5 * Math.sin(u * 5.2);
        el.style.background = 'rgba(255,255,255,0.94)'; el.style.borderColor = 'rgba(147,240,255,' + (0.55 + 0.35 * pulse).toFixed(2) + ')'; el.style.color = '#0b1220';
        el.firstElementChild.style.background = 'linear-gradient(145deg,#1d6fe0,#38bdf8)'; el.firstElementChild.style.color = '#fff';
      } else {
        el.style.background = 'rgba(37,99,235,0.16)'; el.style.borderColor = 'rgba(125,211,252,0.6)'; el.style.color = '#d6ecff';
        el.firstElementChild.style.background = 'rgba(125,211,252,0.24)'; el.firstElementChild.style.color = '#bfe6ff';
      }
    }
  }
  function seekRealVideo(vt) {
    return new Promise(function (resolve) {
      var v = s2dVideo;
      if (!v || v.readyState < 2) { resolve(); return; }
      if (Math.abs(v.currentTime - vt) < 0.012) { resolve(); return; }
      var done = false;
      var fin = function () {
        if (done) return; done = true;
        v.removeEventListener('seeked', fin);
        requestAnimationFrame(function () { requestAnimationFrame(resolve); });
      };
      v.addEventListener('seeked', fin);
      try { if (!v.paused) v.pause(); v.currentTime = vt; } catch (_) { fin(); return; }
      setTimeout(fin, 520);
    });
  }

  var s3 = $('#s3');
  var s3H1a = $('#s3h1a'), s3H1b = $('#s3h1b'), s3H2a = $('#s3h2a'), s3H3a = $('#s3h3a');
  var s3Pct = $('#s3pct'), barA = $('#barA'), barB = $('#barB');
  var s3Chips = $('#s3chips').children;
  var s3Lib = $('#s3lib'), s3Done = $('#s3done'), s3Types = $('#s3types');
  var s3Drop = $('#s3drop'), s3Cur = $('#s3cur'), s3Dropzone = $('#s3dropzone'), s3LibRow = $('#s3librow'), s3LibCount = $('#s3libcount');
  var S3_PTS = [
    { t: 48.00, x: 902, y: 1238 },
    { t: 48.22, x: 842, y: 1104 },
    { t: 49.46, x: 262, y: 800 },
    { t: 49.70, x: 276, y: 816 }
  ];
  function s3CurPos(rt) {
    var cur = { x: S3_PTS[0].x, y: S3_PTS[0].y };
    for (var i = 0; i < S3_PTS.length; i++) {
      var p = S3_PTS[i];
      if (rt >= p.t) { cur = p; continue; }
      var a = p.t - 0.38;
      if (rt <= a) return cur;
      var k = eio(seg(rt, a, p.t));
      return { x: lerp(cur.x, p.x, k), y: lerp(cur.y, p.y, k) };
    }
    return cur;
  }

  function updateS3(t) {
    var o = seg(t, 29.1, 29.34) * (1 - seg(t, 42.45, 42.78));
    var zo = eio(seg(t, 42.35, 42.73));
    s3.style.visibility = o > 0.002 ? 'visible' : 'hidden';
    op(s3, o);
    tf(s3, 'scale(' + (1 + 0.07 * zo).toFixed(4) + ')');
    flt(s3, zo > 0 ? 'blur(' + (5 * zo).toFixed(2) + 'px)' : 'none');

    /* Beat 3a — offline */
    var b1 = $('#s3b1');
    var b1o = eo(seg(t, 33.35, 33.72));
    op(b1, seg(t, 29.12, 29.3) * (1 - seg(t, 33.55, 33.74)));
    tf(b1, 'translate3d(0,' + (-72 * b1o).toFixed(1) + 'px,0)');
    flt(b1, b1o > 0 ? 'blur(' + (6 * b1o).toFixed(2) + 'px)' : 'none');
    var e1 = $('#s3eye1');
    op(e1, seg(t, 29.18, 29.46));
    tf(e1, 'translate3d(0,' + (10 * (1 - eo(seg(t, 29.18, 29.68)))).toFixed(1) + 'px,0)');
    var k1a = eo(seg(t, 29.26, 29.94)), k1b = eo(seg(t, 29.44, 30.12));
    op(s3H1a, seg(t, 29.26, 29.44)); tf(s3H1a, 'translate3d(0,' + ((1 - k1a) * 96).toFixed(1) + 'px,0)');
    op(s3H1b, seg(t, 29.44, 29.62)); tf(s3H1b, 'translate3d(0,' + ((1 - k1b) * 96).toFixed(1) + 'px,0)');
    var card = $('#s3card');
    var ck = clamp(spring(seg(t, 29.55, 30.36)));
    op(card, seg(t, 29.55, 29.75) * (1 - seg(t, 33.25, 33.6)));
    tf(card, 'perspective(1600px) translate3d(0,' + ((1 - ck) * 74 + Math.sin(t * 0.85) * 5).toFixed(1) + 'px,0) rotateX(' + ((1 - ck) * 7 - 1.6 * Math.sin(t * 0.7)).toFixed(2) + 'deg) scale(' + (0.9 + 0.1 * ck).toFixed(4) + ')');
    var off = $('#s3off');
    var ok = clamp(spring(seg(t, 30.58, 31.06)));
    op(off, seg(t, 30.58, 30.76) * (1 - seg(t, 33.25, 33.55)));
    tf(off, 'translate3d(0,' + ((1 - ok) * -22).toFixed(1) + 'px,0) scale(' + (0.72 + 0.28 * ok).toFixed(4) + ')');
    var pill = $('#s3pill');
    var pk = clamp(spring(seg(t, 30.72, 31.24)));
    var pDone = t > 31.24 ? Math.exp(-(t - 31.24) * 7) : 0;
    op(pill, seg(t, 30.72, 30.9) * (1 - seg(t, 33.2, 33.5)));
    tf(pill, 'translate3d(0,' + ((1 - pk) * 28).toFixed(1) + 'px,0) scale(' + (0.82 + 0.18 * pk + 0.03 * pDone).toFixed(4) + ')');

    /* Beat 3b — low spec */
    var b2 = $('#s3b2');
    var b2o = eo(seg(t, 37.42, 37.82));
    op(b2, seg(t, 33.62, 33.8) * (1 - seg(t, 37.62, 37.84)));
    tf(b2, 'translate3d(0,' + (-72 * b2o).toFixed(1) + 'px,0)');
    flt(b2, b2o > 0 ? 'blur(' + (6 * b2o).toFixed(2) + 'px)' : 'none');
    var e2 = $('#s3eye2');
    op(e2, seg(t, 33.7, 33.98));
    tf(e2, 'translate3d(0,' + (10 * (1 - eo(seg(t, 33.7, 34.2)))).toFixed(1) + 'px,0)');
    var k2 = eo(seg(t, 33.76, 34.42));
    op(s3H2a, seg(t, 33.76, 33.94)); tf(s3H2a, 'translate3d(0,' + ((1 - k2) * 96).toFixed(1) + 'px,0)');
    var nkk = eo(seg(t, 33.98, 35.48));
    setText(s3Pct, '−' + Math.round(53 * nkk) + '%');
    op(s3Pct, seg(t, 33.92, 34.1));
    var pdDone = t > 35.48 ? Math.exp(-(t - 35.48) * 7) : 0;
    tf(s3Pct, 'translate3d(0,' + (26 * (1 - eo(seg(t, 33.92, 34.55))) - 8 * pdDone).toFixed(1) + 'px,0) scale(' + (1 + 0.03 * pdDone).toFixed(4) + ')');
    var sub = $('#s3sub');
    op(sub, seg(t, 35.1, 35.4));
    tf(sub, 'translate3d(0,' + ((1 - eo(seg(t, 35.1, 35.62))) * 16).toFixed(1) + 'px,0)');
    var bars = $('#s3bars');
    op(bars, seg(t, 35.35, 35.55));
    barA.style.width = (100 * eo(seg(t, 35.4, 36.05))).toFixed(2) + '%';
    barB.style.width = (46.5 * eo(seg(t, 35.55, 36.25))).toFixed(2) + '%';
    var tiny = $('#s3tiny');
    op(tiny, seg(t, 35.9, 36.2));
    tf(tiny, 'translate3d(0,' + ((1 - eo(seg(t, 35.9, 36.4))) * 12).toFixed(1) + 'px,0)');

    /* Beat 3c — import (real time = oldT + SH) */
    var rt = t + SH;
    var b3 = $('#s3b3');
    var b3o = eo(seg(rt, 51.72, 52.12));
    op(b3, seg(rt, 47.02, 47.2) * (1 - seg(rt, 51.84, 52.08)));
    tf(b3, 'translate3d(0,' + (-56 * b3o).toFixed(1) + 'px,0)');
    flt(b3, b3o > 0 ? 'blur(' + (6 * b3o).toFixed(2) + 'px)' : 'none');
    var e3 = $('#s3eye3');
    op(e3, seg(rt, 47.08, 47.36));
    tf(e3, 'translate3d(0,' + (10 * (1 - eo(seg(rt, 47.08, 47.58)))).toFixed(1) + 'px,0)');
    var k3 = eo(seg(rt, 47.16, 47.82));
    op(s3H3a, seg(rt, 47.16, 47.34)); tf(s3H3a, 'translate3d(0,' + ((1 - k3) * 96).toFixed(1) + 'px,0)');

    for (var c = 0; c < s3Chips.length; c++) {
      var tc = 47.56 + c * 0.075;
      var kc = clamp(spring(seg(rt, tc, tc + 0.5)));
      op(s3Chips[c], seg(rt, tc, tc + 0.18));
      tf(s3Chips[c], 'translate3d(0,' + ((1 - kc) * 22).toFixed(1) + 'px,0) scale(' + (0.84 + 0.16 * kc).toFixed(4) + ')');
    }

    var lk = clamp(spring(seg(rt, 47.14, 47.92)));
    op(s3Lib, seg(rt, 47.14, 47.32));
    tf(s3Lib, 'perspective(1600px) translate3d(0,' + ((1 - lk) * 60).toFixed(1) + 'px,0) rotateY(' + ((1 - lk) * -6).toFixed(2) + 'deg)');
    var growK = eo(seg(rt, 49.52, 50.02));
    s3Lib.style.height = (500 + 106 * growK).toFixed(1) + 'px';

    op(s3Types, seg(rt, 47.74, 48.0) * (1 - seg(rt, 52.02, 52.18)));
    tf(s3Types, 'translate3d(0,' + ((1 - eo(seg(rt, 47.74, 48.18))) * 12).toFixed(1) + 'px,0)');

    var cardIn = clamp(spring(seg(rt, 47.95, 48.32)));
    var dragK = eio(seg(rt, 48.38, 49.46));
    var dropK = eio(seg(rt, 49.52, 49.74));
    op(s3Drop, seg(rt, 47.94, 48.12) * (1 - seg(rt, 49.62, 49.78)));
    tf(s3Drop, 'translate3d(' + (-588 * dragK).toFixed(1) + 'px,' + ((1 - cardIn) * 34 - 292 * dragK).toFixed(1) + 'px,0) rotate(' + (2.2 * dragK).toFixed(2) + 'deg) scale(' + ((0.86 + 0.14 * cardIn) * (1 - 0.86 * dropK)).toFixed(4) + ')');

    var dz = seg(rt, 48.42, 48.68) * (1 - seg(rt, 49.56, 49.82));
    op(s3Dropzone, dz);
    tf(s3Dropzone, 'scale(' + (0.97 + 0.03 * eo(seg(rt, 48.42, 48.76))).toFixed(4) + ')');
    if (dz > 0.01) s3Dropzone.style.boxShadow = 'inset 0 0 34px rgba(125,211,252,0.16), 0 0 ' + (20 + 10 * Math.sin(rt * 8)).toFixed(1) + 'px rgba(125,211,252,0.18)';

    var rowK = clamp(spring(seg(rt, 49.58, 50.02)));
    op(s3LibRow, seg(rt, 49.58, 49.74));
    tf(s3LibRow, 'translate3d(0,' + ((1 - rowK) * 14).toFixed(1) + 'px,0) scale(' + (0.94 + 0.06 * rowK).toFixed(4) + ')');
    op(s3LibCount, seg(rt, 50.16, 50.36));

    var dk = clamp(spring(seg(rt, 50.02, 50.52)));
    op(s3Done, seg(rt, 50.02, 50.2) * (1 - seg(rt, 51.92, 52.16)));
    tf(s3Done, 'translate3d(0,' + ((1 - dk) * 26).toFixed(1) + 'px,0) scale(' + (0.84 + 0.16 * dk).toFixed(4) + ')');

    var cp = s3CurPos(rt);
    var press3 = rt >= 48.22 && rt < 48.5 ? Math.exp(-(rt - 48.22) * 16) : 0;
    op(s3Cur, seg(rt, 47.98, 48.1) * (1 - seg(rt, 49.74, 49.94)));
    tf(s3Cur, 'translate3d(' + (cp.x - 4).toFixed(1) + 'px,' + (cp.y - 2).toFixed(1) + 'px,0) scale(' + (1 - 0.13 * press3).toFixed(3) + ')');
  }

  /* =====================================================================
     S4 — 终幕 (42.7 – 50.2, cosmic)
     ===================================================================== */
  var s4 = $('#s4');
  var s4T1 = $('#s4t1'), s4T2 = $('#s4t2');
  var s4Cards = $('#s4cards'), s4Fans = [], s4Icon = $('#s4iconbox'), s4Name = $('#s4name'), s4Sub = $('#s4sub');
  var s4Cta = $('#s4cta'), s4Meta = $('#s4meta'), s4Tag = $('#s4tag'), s4Foot = $('#s4foot');
  var s4Deep = $('#s4deep'), s4Veil = $('.s4-veil');
  for (var sf = 0; sf < 4; sf++) s4Fans.push(s4Cards.querySelector('.f' + (sf + 1)));
  var S4_FAN_ROT = [-11, 2, 10, -4], S4_FAN_BASE = [0.17, 0.17, 0.17, 0.10];
  var s4NameSpan = $('#s4name span'), s4T2Span = s4T2;
  function updateS4(t) {
    var rt = t + SH;               // real film time (52.1 – 59.6)
    var o = seg(rt, 51.95, 52.22);
    s4.style.visibility = o > 0.002 ? 'visible' : 'hidden';
    op(s4, o);

    /* veil + background fans; fans leave one by one before the lockup lifts */
    op(s4Veil, seg(rt, 52.1, 52.45));
    op(s4Deep, seg(rt, 53.4, 54.4));
    var fIn = eo(seg(rt, 52.12, 53.6));
    op(s4Cards, seg(rt, 52.12, 52.65) * 0.95);
    tf(s4Cards, 'translate3d(0,' + ((1 - fIn) * 70 - 10 * seg(rt, 52.4, 59.6)).toFixed(1) + 'px,0) scale(' + (1.02 + 0.025 * seg(rt, 52.4, 59.6)).toFixed(4) + ')');
    for (var fi = 0; fi < 4; fi++) {
      var fan = s4Fans[fi];
      var fStart = 53.55 + fi * 0.16;
      var fOut = eo(seg(rt, fStart, fStart + 0.32));
      op(fan, S4_FAN_BASE[fi] * (1 - fOut));
      tf(fan, 'translate3d(0,' + (20 * fOut).toFixed(1) + 'px,0) rotate(' + S4_FAN_ROT[fi] + 'deg) scale(' + (1 - 0.06 * fOut).toFixed(3) + ')');
    }

    /* lock group */
    var lockUp = eo(seg(rt, 54.55, 55.25));
    var iconSp = clamp(spring(seg(rt, 52.26, 53.02)));
    op(s4Icon, seg(rt, 52.26, 52.42));
    tf(s4Icon, 'translate3d(0,' + (-128 * lockUp + Math.sin(rt * 1.2) * 3).toFixed(1) + 'px,0) rotate(' + ((1 - iconSp) * -90).toFixed(1) + 'deg) scale(' + ((0.4 + 0.6 * iconSp) * (1 - 0.16 * lockUp)).toFixed(4) + ')');
    var nIn = eo(seg(rt, 52.4, 53.04));
    op(s4Name, seg(rt, 52.4, 52.56));
    tf(s4Name, 'translate3d(0,' + ((1 - nIn) * 96 - 122 * lockUp).toFixed(1) + 'px,0) scale(' + (1 - 0.16 * lockUp).toFixed(4) + ')');
    s4NameSpan.style.backgroundPosition = (70 - 70 * eio(seg(rt, 52.65, 53.7))) + '% 0';
    op(s4Sub, seg(rt, 52.72, 52.98) * (1 - seg(rt, 54.48, 54.74)));
    tf(s4Sub, 'translate3d(0,' + (-122 * lockUp).toFixed(1) + 'px,0)');

    var cIn = clamp(spring(seg(rt, 52.68, 53.26)));
    var cDone = rt > 53.26 ? Math.exp(-(rt - 53.26) * 7) : 0;
    op(s4Cta, seg(rt, 52.68, 52.86));
    tf(s4Cta, 'translate3d(0,' + ((1 - cIn) * 38 - 152 * lockUp).toFixed(1) + 'px,0) scale(' + ((0.86 + 0.14 * cIn + 0.03 * cDone) * (1 - 0.05 * lockUp)).toFixed(4) + ')');
    op(s4Meta, seg(rt, 53.12, 53.36) * (1 - 0.25 * lockUp));
    tf(s4Meta, 'translate3d(0,' + (-152 * lockUp).toFixed(1) + 'px,0)');

    /* tagline */
    op(s4Tag, seg(rt, 54.82, 55.0));
    var t1k = eo(seg(rt, 54.88, 55.56)), t2k = eo(seg(rt, 55.14, 55.82));
    op(s4T1, seg(rt, 54.88, 55.06)); tf(s4T1, 'translate3d(0,' + ((1 - t1k) * 140).toFixed(1) + 'px,0)');
    flt(s4T1, t1k < 1 ? 'blur(' + ((1 - t1k) * 8).toFixed(2) + 'px)' : 'none');
    op(s4T2, seg(rt, 55.14, 55.32)); tf(s4T2, 'translate3d(0,' + ((1 - t2k) * 140).toFixed(1) + 'px,0)');
    flt(s4T2, t2k < 1 ? 'blur(' + ((1 - t2k) * 8).toFixed(2) + 'px)' : 'none');
    s4T2Span.style.backgroundPosition = (70 - 70 * eio(seg(rt, 55.45, 56.6))) + '% 0';

    op(s4Foot, seg(rt, 55.9, 56.35));
    tf(s4Foot, 'translate3d(0,' + ((1 - eo(seg(rt, 55.9, 56.45))) * 12).toFixed(1) + 'px,0)');
  }

  /* =====================================================================
     master seek
     ===================================================================== */
  function seek(t) {
    if (t < 0) t = 0;
    if (t > DUR) t = DUR;
    drawFX(t);
    drawFX2(t);
    updateOverlays(t);
    updateChrome(t);
    updateS0(t);
    updateS1(t);
    updateS2(t);
    updateS2D(t);
    var oldT = t >= T_REAL_END ? t - SH : 0;
    updateS3(oldT);
    updateS4(oldT);
    updateSubs(t);
    var fr = Math.round(t * 30);
    var grain = $('#grain');
    grain.style.backgroundPosition = ((fr * 73) % 280) + 'px ' + ((fr * 131) % 280) + 'px';
    if (t >= T_REAL && t < T_REAL_END) return seekRealVideo(Math.max(0, Math.min(8.96, t - T_REAL)));
    return Promise.resolve();
  }

  window.__seek = seek;
  window.__labfloatMeta = { duration: DUR, fps: 30 };
})();

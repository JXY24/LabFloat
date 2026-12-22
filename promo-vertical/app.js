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
    [0.50, 4.57, '讲得正起劲，切出去找实验；<br>再切回来，全班都在等你。'],
    [6.80, 3.28, 'LabFloat。把实验室，浮在课件上。'],
    [10.62, 2.69, '一颗悬浮球，常驻所有窗口之上。'],
    [13.85, 4.03, '点一下，展开。缩放、透明，都不挡板书。'],
    [18.55, 1.33, '先选你教的学科。'],
    [20.25, 3.40, '一百零六个 PhET 互动模拟，即刻就位。'],
    [24.45, 4.50, '搜「物质的跨膜运输方式」，<br>膜转运虚拟实验台立刻出现。'],
    [31.45, 3.30, '点开结果，<br>真实实验直接在浮窗里加载。'],
    [35.15, 3.59, '点协助扩散，再切慢速，<br>讲解跟着画面走。'],
    [39.05, 3.99, '打开一次，自动缓存。断网，也照常上课。'],
    [43.35, 3.85, '低配电脑？收起就不占用，待机内存减半。'],
    [47.45, 4.27, '自己的实验，拖进来就能用。<br>免安装，免管理员。'],
    [52.45, 3.97, 'LabFloat，开源免费。<br>GitHub 搜索 LabFloat。'],
    [56.70, 2.32, '让每一页课件，都能长出实验。']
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
    { base: '#06090f', cols: ['#0ea5a5', '#22d3a7', '#4338ca', '#134e4a'], dark: true },
    { base: '#070a1c', cols: ['#6d28d9', '#2563eb', '#db2777', '#1e1b4b'], dark: true }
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
    { t: 5.98, x: 540, y: 860, n: 66, dur: 1.05, sp: 580, size: 4.2, ring: true, cols: [[255, 255, 255], [150, 200, 255], [170, 150, 255]] },
    { t: 12.30, x: 900, y: 668, n: 18, dur: 0.60, sp: 210, size: 2.6, ring: true, cols: [[170, 225, 255], [255, 255, 255]] },
    { t: 18.12, x: 540, y: 800, n: 58, dur: 1.00, sp: 540, size: 4.0, ring: true, cols: [[255, 255, 255], [190, 220, 255], [120, 200, 255]] },
    { t: 27.05, x: 540, y: 700, n: 46, dur: 0.95, sp: 430, size: 3.4, ring: true, cols: [[255, 255, 255], [110, 231, 183], [125, 211, 252]] },
    { t: 29.22, x: 540, y: 780, n: 34, dur: 0.85, sp: 440, size: 3.4, ring: false, cols: [[255, 255, 255], [170, 230, 255]] },
    { t: 29.36, x: 540, y: 880, n: 30, dur: 0.80, sp: 330, size: 3.0, ring: true, cols: [[255, 255, 255], [110, 235, 240]] },
    { t: 32.48, x: 289.5, y: 861.4, n: 22, dur: 0.55, sp: 230, size: 2.6, ring: true, cols: [[255, 255, 255], [110, 231, 183], [125, 211, 252]] },
    { t: 33.78, x: 540, y: 920, n: 16, dur: 0.55, sp: 190, size: 2.4, ring: false, cols: [[255, 255, 255], [125, 211, 252]] },
    { t: 36.56, x: 551, y: 1019, n: 20, dur: 0.55, sp: 220, size: 2.6, ring: true, cols: [[255, 255, 255], [110, 231, 183], [125, 211, 252]] },
    { t: 38.58, x: 540, y: 780, n: 44, dur: 0.90, sp: 460, size: 3.6, ring: false, cols: [[255, 255, 255], [170, 230, 255]] },
    { t: 40.10, x: 860, y: 540, n: 26, dur: 0.80, sp: 300, size: 3.0, ring: true, cols: [[255, 255, 255], [110, 240, 200]] },
    { t: 44.90, x: 540, y: 620, n: 34, dur: 0.85, sp: 380, size: 3.2, ring: true, cols: [[255, 255, 255], [180, 255, 180], [110, 235, 255]] },
    { t: 48.87, x: 540, y: 840, n: 12, dur: 0.45, sp: 170, size: 2.4, ring: false, cols: [[160, 240, 255], [255, 255, 255]] },
    { t: 49.09, x: 540, y: 840, n: 12, dur: 0.45, sp: 170, size: 2.4, ring: false, cols: [[160, 240, 255], [255, 255, 255]] },
    { t: 49.31, x: 540, y: 840, n: 12, dur: 0.45, sp: 170, size: 2.4, ring: false, cols: [[160, 240, 255], [255, 255, 255]] },
    { t: 49.53, x: 540, y: 840, n: 12, dur: 0.45, sp: 170, size: 2.4, ring: false, cols: [[160, 240, 255], [255, 255, 255]] },
    { t: 52.12, x: 540, y: 820, n: 72, dur: 1.12, sp: 600, size: 4.4, ring: true, cols: [[255, 255, 255], [200, 220, 255], [180, 160, 255]] },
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
  function updateS0(t) {
    var o0 = seg(t, 0, 0.05) * (1 - seg(t, 6.2, 6.6));
    var zo = eo(seg(t, 5.7, 6.3));
    s0.style.visibility = o0 > 0.002 ? 'visible' : 'hidden';
    op(s0, o0 * (1 - 0.35 * zo));
    tf(s0, 'scale(' + (1 + 0.05 * zo).toFixed(4) + ')');
    flt(s0, zo > 0 ? 'blur(' + (7 * zo).toFixed(2) + 'px)' : 'none');

    var bg = $('#s0bg');
    op(bg, 0.55 * seg(t, 0, 0.5) * (1 - seg(t, 5.8, 6.25)));
    tf(bg, 'scale(' + (1.08 - 0.08 * eio(seg(t, 0, 6.6))).toFixed(4) + ') translate3d(0,' + (lerp(-16, 14, seg(t, 0, 6.6))).toFixed(1) + 'px,0)');
    flt(bg, 'saturate(0.5) brightness(0.62) blur(2.6px)');

    var eye = $('#s0eye');
    op(eye, win(t, 0.34, 2.42, 0.28, 0.28));
    tf(eye, 'translate3d(0,' + (12 * (1 - eo(seg(t, 0.34, 0.9)))).toFixed(1) + 'px,0)');

    var hook = $('#s0hook');
    op(hook, 1);
    for (var i = 0; i < 3; i++) {
      var ln = $('#s0h' + (i + 1));
      var inAt = [0.40, 1.56, 2.96][i];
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
      var hi = eo(seg(t, 3.98 + j * 0.16, 4.58 + j * 0.16));
      var ho = seg(t, 5.42, 5.84);
      op(hl, hi * (1 - ho));
      tf(hl, 'translate3d(0,' + ((1 - hi) * 124 - ho * 120).toFixed(1) + 'px,0)');
      flt(hl, 'blur(' + (ho * 8 + (1 - hi) * 5).toFixed(2) + 'px)');
    }

    /* Alt+Tab style rotating cards */
    var cardsWrap = $('#s0cards');
    op(cardsWrap, 1);
    var cfade = seg(t, 0.42, 0.7) * (1 - seg(t, 5.2, 5.72));
    var local = Math.max(0, (t - 0.42) / 0.7);
    var cyc = Math.floor(local), frac = local - cyc;
    var active = cyc % 3;
    for (var c = 0; c < 3; c++) {
      var el = $('#s0c' + (c + 1));
      if (c === active) {
        var en = eo(seg(frac, 0, 0.34));
        var ex = seg(frac, 0.8, 1);
        op(el, cfade * en * (1 - ex));
        tf(el, 'perspective(1200px) translate3d(' + ((1 - en) * 38).toFixed(1) + 'px,' + ((1 - en) * 14).toFixed(1) + 'px,0) rotateY(' + ((1 - en) * -16 + ex * 12).toFixed(2) + 'deg) scale(' + (0.93 + 0.07 * en).toFixed(4) + ')');
        el.style.zIndex = '3';
      } else if (c === (active + 2) % 3 && cyc > 0) {
        var ox = seg(frac, 0, 0.3);
        op(el, cfade * (1 - ox) * 0.45);
        tf(el, 'perspective(1200px) translate3d(-46px,' + (-14 - 8 * ox).toFixed(1) + 'px,0) rotateY(14deg) scale(' + (0.95 + 0.03 * ox).toFixed(4) + ')');
        el.style.zIndex = '2';
      } else {
        op(el, 0);
        el.style.zIndex = '1';
      }
    }
    var cl = $('#s0cl');
    op(cl, win(t, 0.66, 5.1, 0.35, 0.32));
    tf(cl, 'translate3d(0,' + (8 * (1 - eo(seg(t, 0.66, 1.1)))).toFixed(1) + 'px,0)');
  }

  /* =====================================================================
     S1 — 悬浮球 → 展开面板 (6.6 – 18.2)
     ===================================================================== */
  var s1 = $('#s1');
  var s1Specs = [];
  for (var si = 0; si < 4; si++) s1Specs.push($('#sp' + (si + 1)));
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

    /* Beat 1b — orb over WPS */
    var wps = $('#s1wps');
    var wIn = clamp(spring(seg(t, 9.55, 10.35)));
    op(wps, seg(t, 9.55, 9.85) * (1 - seg(t, 12.2, 12.52)));
    tf(wps, 'perspective(1500px) translate3d(0,' + ((1 - wIn) * 74 + Math.sin(t * 0.9) * 4).toFixed(1) + 'px,0) rotateX(' + ((1 - wIn) * 8 - 1.8 * Math.sin(t * 0.75)).toFixed(2) + 'deg) scale(' + (0.9 + 0.1 * wIn).toFixed(4) + ')');

    var floatEl = $('#s1float');
    var fIn = clamp(spring(seg(t, 10.32, 10.86)));
    op(floatEl, seg(t, 10.32, 10.52) * (1 - seg(t, 12.52, 12.82)));
    tf(floatEl, 'translate3d(0,' + ((1 - fIn) * 34 + Math.sin(t * 1.6) * 5).toFixed(1) + 'px,0) scale(' + (0.7 + 0.3 * fIn + 0.06 * Math.exp(-Math.max(0, t - 12.2) * 9) * (t > 12.2 ? 1 : 0)).toFixed(4) + ')');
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
  var s2Subj = [];
  for (var sj = 0; sj < 5; sj++) s2Subj.push($('#sj' + sj));
  var s2Bars = $('#s2mb').querySelectorAll('em');
  var s2BarsInit = false;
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

    /* Beat 2a — subject */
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
    var sel = eo(seg(t, 19.32, 19.66));
    for (var i = 0; i < 5; i++) {
      var c = s2Subj[i], t0 = 18.5 + i * 0.065;
      var kin = clamp(spring(seg(t, t0, t0 + 0.56)));
      var isBio = (i === 2);
      var sc = isBio ? (1 + 0.06 * sel) * (0.88 + 0.12 * kin) : (1 - 0.025 * sel) * (0.88 + 0.12 * kin);
      op(s2Subj[i], seg(t, t0, t0 + 0.18) * (isBio ? 1 : 1 - 0.62 * sel));
      tf(c, 'translate3d(0,' + ((1 - kin) * 64 - (isBio ? 16 * sel : 0) + Math.sin(t * 1.1 + i) * 2.2).toFixed(1) + 'px,0) scale(' + sc.toFixed(4) + ')');
      if (isBio) c.style.boxShadow = '0 30px 70px rgba(18,163,107,0.36), 0 0 0 ' + (3 * sel).toFixed(2) + 'px rgba(18,163,107,0.86), 0 0 40px rgba(18,163,107,' + (0.35 * sel).toFixed(3) + '), inset 0 2px 0 rgba(255,255,255,0.9)';
      else c.style.boxShadow = '0 26px 60px rgba(24,42,92,0.14), inset 0 2px 0 rgba(255,255,255,0.9)';
    }

    /* Beat 2b — 106 */
    var b2 = $('#s2b2');
    var b2o = eo(seg(t, 23.58, 23.96));
    op(b2, seg(t, 20.2, 20.38) * (1 - seg(t, 23.78, 23.96)));
    tf(b2, 'translate3d(0,' + (-72 * b2o).toFixed(1) + 'px,0)');
    flt(b2, b2o > 0 ? 'blur(' + (6 * b2o).toFixed(2) + 'px)' : 'none');
    var e2 = $('#s2eye2');
    op(e2, seg(t, 20.28, 20.56));
    tf(e2, 'translate3d(0,' + (10 * (1 - eo(seg(t, 20.28, 20.78)))).toFixed(1) + 'px,0)');
    var nk = eo(seg(t, 20.32, 21.62));
    setText(s2Num, String(Math.round(106 * nk)));
    op(s2Num, seg(t, 20.26, 20.46));
    var nDone = t > 21.62 ? Math.exp(-(t - 21.62) * 7) : 0;
    tf(s2Num, 'translate3d(0,' + (30 * (1 - eo(seg(t, 20.26, 20.92))) - 10 * nDone).toFixed(1) + 'px,0) scale(' + (1 + 0.035 * nDone).toFixed(4) + ')');
    var nl = $('#s2nl');
    var nlk = clamp(spring(seg(t, 20.92, 21.45)));
    op(nl, seg(t, 20.92, 21.12));
    tf(nl, 'translate3d(0,' + ((1 - nlk) * 20).toFixed(1) + 'px,0)');
    var mb = $('#s2mb');
    op(mb, seg(t, 21.56, 21.76));
    for (var b = 0; b < s2Bars.length; b++) {
      var el = s2Bars[b];
      var w = parseFloat(el.style.getPropertyValue('--w') || '50');
      var bp = eo(seg(t, 21.64 + b * 0.09, 22.32 + b * 0.085));
      el.style.width = (w * bp).toFixed(2) + '%';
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
        el.firstElementChild.style.background = 'linear-gradient(145deg,#0e8c82,#22c7a0)'; el.firstElementChild.style.color = '#fff';
      } else {
        el.style.background = 'rgba(18,163,107,0.16)'; el.style.borderColor = 'rgba(110,235,190,0.55)'; el.style.color = '#b9ffe8';
        el.firstElementChild.style.background = 'rgba(110,235,190,0.22)'; el.firstElementChild.style.color = '#8cffe0';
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
  var s3Files = [];
  for (var fi = 0; fi < 4; fi++) s3Files.push($('#file' + (fi + 1)));
  var s3Chips = $('#s3chips').children;
  var s3LibFlash = $('#s3libflash');
  var s3FileStart = [38.3, 38.37, 38.44, 38.51];
  var s3Fly = [39.05, 39.27, 39.49, 39.71];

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

    /* Beat 3c — import */
    var b3 = $('#s3b3');
    var b3o = eo(seg(t, 42.2, 42.62));
    op(b3, seg(t, 37.62, 37.8) * (1 - seg(t, 42.42, 42.66)));
    tf(b3, 'translate3d(0,' + (-60 * b3o).toFixed(1) + 'px,0)');
    flt(b3, b3o > 0 ? 'blur(' + (6 * b3o).toFixed(2) + 'px)' : 'none');
    var e3 = $('#s3eye3');
    op(e3, seg(t, 37.7, 37.98));
    tf(e3, 'translate3d(0,' + (10 * (1 - eo(seg(t, 37.7, 38.2)))).toFixed(1) + 'px,0)');
    var k3 = eo(seg(t, 37.76, 38.42));
    op(s3H3a, seg(t, 37.76, 37.94)); tf(s3H3a, 'translate3d(0,' + ((1 - k3) * 96).toFixed(1) + 'px,0)');

    for (var c = 0; c < s3Chips.length; c++) {
      var tc = 38.2 + c * 0.09;
      var kc = clamp(spring(seg(t, tc, tc + 0.5)));
      op(s3Chips[c], seg(t, tc, tc + 0.18));
      tf(s3Chips[c], 'translate3d(0,' + ((1 - kc) * 22).toFixed(1) + 'px,0) scale(' + (0.84 + 0.16 * kc).toFixed(4) + ')');
    }
    var lib = $('#s3lib');
    var lk = clamp(spring(seg(t, 37.74, 38.52)));
    op(lib, seg(t, 37.74, 37.92));
    tf(lib, 'perspective(1600px) translate3d(0,' + ((1 - lk) * 60 + Math.sin(t * 0.8) * 3).toFixed(1) + 'px,0) rotateY(' + ((1 - lk) * -6).toFixed(2) + 'deg)');

    var flashA = 0;
    for (var f = 0; f < 4; f++) {
      var el = s3Files[f];
      var tp = s3FileStart[f], tfly = s3Fly[f];
      var kp = clamp(spring(seg(t, tp, tp + 0.52)));
      var fo = seg(t, tp, tp + 0.18);
      var kf = eio(seg(t, tfly, tfly + 0.42));
      var dx = 540 - (78 + f * 234 + 111);
      var dy = 840 - (1216 + 69);
      var tx = dx * kf;
      var ty = dy * kf - Math.sin(Math.PI * kf) * 130;
      var sc = 1 - 0.58 * kf;
      var rot = ((f % 2 ? 1 : -1) * 7 * kf);
      var flyScale = 1 + 0.1 * Math.sin(Math.PI * kf);
      op(el, fo * (1 - seg(t, tfly + 0.34, tfly + 0.44)));
      tf(el, 'translate3d(' + ((1 - kp) * 0 + tx).toFixed(1) + 'px,' + ((1 - kp) * 46 + ty - 0).toFixed(1) + 'px,0) rotate(' + rot.toFixed(2) + 'deg) scale(' + ((0.82 + 0.18 * kp) * sc * flyScale).toFixed(4) + ')');
      if (t >= tfly + 0.42) flashA += Math.exp(-(t - (tfly + 0.42)) * 7);
    }
    op(s3LibFlash, clamp(flashA * 0.72, 0, 0.95));
    var done = $('#s3done');
    var dk = clamp(spring(seg(t, 39.78, 40.28)));
    op(done, seg(t, 39.78, 39.96) * (1 - seg(t, 42.05, 42.35)));
    tf(done, 'translate3d(0,' + ((1 - dk) * 26).toFixed(1) + 'px,0) scale(' + (0.84 + 0.16 * dk).toFixed(4) + ')');
  }

  /* =====================================================================
     S4 — 终幕 (42.7 – 50.2, cosmic)
     ===================================================================== */
  var s4 = $('#s4');
  var s4T1 = $('#s4t1'), s4T2 = $('#s4t2');
  var s4Cards = $('#s4cards'), s4Icon = $('#s4icon'), s4Name = $('#s4name'), s4Sub = $('#s4sub');
  var s4Cta = $('#s4cta'), s4Meta = $('#s4meta'), s4Tag = $('#s4tag'), s4Foot = $('#s4foot');
  var s4NameSpan = $('#s4name span'), s4T2Span = s4T2;
  function updateS4(t) {
    var o = seg(t, 42.55, 42.82);
    s4.style.visibility = o > 0.002 ? 'visible' : 'hidden';
    op(s4, o);

    op($('.s4-veil'), seg(t, 42.7, 43.05));
    /* background fans */
    var fIn = eo(seg(t, 42.72, 44.2));
    op(s4Cards, seg(t, 42.72, 43.25) * 0.95);
    tf(s4Cards, 'translate3d(0,' + ((1 - fIn) * 70 - 12 * seg(t, 43, 50.2)).toFixed(1) + 'px,0) scale(' + (1.02 + 0.03 * seg(t, 43, 50.2)).toFixed(4) + ')');

    /* lock group */
    var lockUp = eo(seg(t, 45.15, 45.85));
    var iconSp = clamp(spring(seg(t, 42.86, 43.62)));
    op(s4Icon, seg(t, 42.86, 43.02));
    tf(s4Icon, 'translate3d(0,' + (-128 * lockUp + Math.sin(t * 1.2) * 4).toFixed(1) + 'px,0) rotate(' + ((1 - iconSp) * -90).toFixed(1) + 'deg) scale(' + ((0.4 + 0.6 * iconSp) * (1 - 0.16 * lockUp)).toFixed(4) + ')');
    var nIn = eo(seg(t, 43.0, 43.64));
    op(s4Name, seg(t, 43.0, 43.16));
    tf(s4Name, 'translate3d(0,' + ((1 - nIn) * 96 - 122 * lockUp).toFixed(1) + 'px,0) scale(' + (1 - 0.16 * lockUp).toFixed(4) + ')');
    s4NameSpan.style.backgroundPosition = (70 - 70 * eio(seg(t, 43.25, 44.3))) + '% 0';
    op(s4Sub, seg(t, 43.32, 43.58) * (1 - seg(t, 45.08, 45.34)));
    tf(s4Sub, 'translate3d(0,' + (-122 * lockUp).toFixed(1) + 'px,0)');

    var cIn = clamp(spring(seg(t, 43.28, 43.86)));
    var cDone = t > 43.86 ? Math.exp(-(t - 43.86) * 7) : 0;
    op(s4Cta, seg(t, 43.28, 43.46));
    tf(s4Cta, 'translate3d(0,' + ((1 - cIn) * 38 - 152 * lockUp).toFixed(1) + 'px,0) scale(' + ((0.86 + 0.14 * cIn + 0.03 * cDone) * (1 - 0.05 * lockUp)).toFixed(4) + ')');
    op(s4Meta, seg(t, 43.72, 43.96) * (1 - 0.25 * lockUp));
    tf(s4Meta, 'translate3d(0,' + (-152 * lockUp).toFixed(1) + 'px,0)');

    /* tagline */
    op(s4Tag, seg(t, 45.42, 45.6));
    var t1k = eo(seg(t, 45.48, 46.16)), t2k = eo(seg(t, 45.74, 46.42));
    op(s4T1, seg(t, 45.48, 45.66)); tf(s4T1, 'translate3d(0,' + ((1 - t1k) * 140).toFixed(1) + 'px,0)');
    flt(s4T1, t1k < 1 ? 'blur(' + ((1 - t1k) * 8).toFixed(2) + 'px)' : 'none');
    op(s4T2, seg(t, 45.74, 45.92)); tf(s4T2, 'translate3d(0,' + ((1 - t2k) * 140).toFixed(1) + 'px,0)');
    flt(s4T2, t2k < 1 ? 'blur(' + ((1 - t2k) * 8).toFixed(2) + 'px)' : 'none');
    s4T2Span.style.backgroundPosition = (70 - 70 * eio(seg(t, 46.05, 47.2))) + '% 0';

    op(s4Foot, seg(t, 46.5, 46.95));
    tf(s4Foot, 'translate3d(0,' + ((1 - eo(seg(t, 46.5, 47.05))) * 12).toFixed(1) + 'px,0)');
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

/* LabFloat · 数学画板 MathBoard
 * 自研 Canvas 2D 内核：函数 / 数列 / 手绘规整 / 基础动态几何
 */
(function () {
  'use strict';

  /* ============================== helpers ============================== */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var cv = $('#cv'), stage = $('#stage');
  var ctx = cv.getContext('2d');
  var W = 0, H = 0, DPR = 1;
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var dist = function (a, b) { return Math.hypot(a.x - b.x, a.y - b.y); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var eo = function (t) { return 1 - Math.pow(1 - t, 3); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
  function fnum(v) { return String(Math.round(v * 100) / 100); }
  function fs(n) { return Math.round(n * (projectorMode ? 1.35 : 1) * 10) / 10; }
  function lw(n) { return n * (projectorMode ? 1.3 : 1); }
  function rgba(hex, a) {
    var s = String(hex || '#2f6bff').replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function distPointSeg(p, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var L2 = dx * dx + dy * dy;
    if (L2 < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
    var t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / L2, 0, 1);
    return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
  }
  function distPointSegXY(px, py, ax, ay, bx, by) {
    return distPointSeg({ x: px, y: py }, { x: ax, y: ay }, { x: bx, y: by });
  }
  function rrect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }
  function collectFreeRoots(ids) {
    var seen = {}, out = [], stack = (ids || []).slice();
    while (stack.length) {
      var id = stack.pop();
      if (!id || seen[id]) continue;
      seen[id] = true;
      var it = getItem(id);
      if (!it) continue;
      if (it.kind === 'point') {
        if (!it.dep) { if (out.indexOf(it) < 0) out.push(it); }
        else refsOf(it).forEach(function (r) { stack.push(r); });
      } else {
        refsOf(it).forEach(function (r) { stack.push(r); });
      }
    }
    return out;
  }
  function distPointLine(p, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var L = Math.hypot(dx, dy);
    if (L < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
    return Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / L;
  }

  var COLORS = ['#2f6bff', '#e2572b', '#0e9fa6', '#8b5cf6', '#c17f00', '#0e9d58'];
  var ACCENT = '#2f6bff';
  var INK = '#3f4b60';
  var BG = '#fbfcff';
  var LS_KEY = 'labfloat.mathboard.v1';
  var MEASURE_KEY = 'labfloat.mathboard.measures';
  var LABEL_KEY = 'labfloat.mathboard.labels';
  var showMeasures = false;
  try { showMeasures = localStorage.getItem(MEASURE_KEY) === '1'; } catch (_) {}
  var showLabels = true;
  try { if (localStorage.getItem(LABEL_KEY) === '0') showLabels = false; } catch (_) {}
  var PROJ_KEY = 'labfloat.mathboard.projector';
  var projectorMode = false;
  try { if (localStorage.getItem(PROJ_KEY) === '1') projectorMode = true; } catch (_) {}
  var markMode = 'tick';
  var textEdit = null, textDrag = null;
  var DOCK_KEY = 'labfloat.mathboard.dock';
  var fnDockCollapsed = false;
  try { fnDockCollapsed = localStorage.getItem(DOCK_KEY) === '0'; } catch (_) {}
  var dockPreview = null;
  var CURVE_LABEL_KEY = 'labfloat.mathboard.curvelabels';
  var showCurveLabels = true;
  try { if (localStorage.getItem(CURVE_LABEL_KEY) === '0') showCurveLabels = false; } catch (_) {}
  var AUTO_RETURN_KEY = 'labfloat.mathboard.autoreturn';
  var autoReturn = true;
  try { if (localStorage.getItem(AUTO_RETURN_KEY) === '0') autoReturn = false; } catch (_) {}
  var FN_RETAIN_KEY = 'labfloat.mathboard.fnretain';
  var fnRetainParams = true;
  try { if (localStorage.getItem(FN_RETAIN_KEY) === '0') fnRetainParams = false; } catch (_) {}
  var paramAnims = {};
  var paramAnimRaf = 0, paramAnimLast = 0;
  var PS_COLLAPSE_KEY = 'labfloat.mathboard.pscollapsed';
  var psCollapsed = false;
  try { psCollapsed = localStorage.getItem(PS_COLLAPSE_KEY) === '1'; } catch (_) {}
  var objDrag = null;
  var transformDrag = null;
  var paramBindMode = null;
  var vints = null;               /* OPT_B12_DONE */
  var boxMode = false;
  var holdTimer = 0;
  var RECOG_KEY = 'labfloat.mathboard.recog';
  var BOX_KEY = 'labfloat.mathboard.boxmode';
  var RECOG_TOL = { strict: 0.055, standard: 0.065, loose: 0.075 };
  var RECOG_NAMES = { strict: '严格', standard: '标准', loose: '宽松' };
  var recogLevel = 'standard';
  try { var rl0 = localStorage.getItem(RECOG_KEY); if (rl0 === 'strict' || rl0 === 'loose') recogLevel = rl0; } catch (_) {}
  try { boxMode = localStorage.getItem(BOX_KEY) === '1'; } catch (_) {}
  var COORD_KEY = 'labfloat.mathboard.coords';
  var showCoords = false;
  try { showCoords = localStorage.getItem(COORD_KEY) === '1'; } catch (_) {}
  var miniEdit = null;
  var penChain = null;
  var clipboard = null;
  var limitDemo = null;
  var limitPlayTimer = 0;
  var drawCreate = null;
  var boxSel = null;
  var multiSel = [];              /* OPT_B3_DONE */
  var traced = {}, traces = {}, pointAnims = {};
  var pointAnimRaf = 0, pointAnimLast = 0;
  var styleOpen = false;               /* OPT_ANALYSIS_DONE */
  var analysis = null;
  var lastPaletteSig = '';
  var DRAG_CREATE_TOOLS = ['segment', 'line', 'circle', 'ellipse', 'rect'];
  var AUTO_STICKY_TOOLS = ['move', 'point', 'pen', 'eraser', 'text', 'mark', 'midpoint', 'xform'];
  var OBJ_DRAG_KINDS = ['segment', 'line', 'circle', 'ellipse', 'polygon', 'angle', 'conic'];

  /* ============================== state ============================== */
  var scene = { items: [], funcs: [], seqs: [], nextId: 1, map: new Map() };
  var view = { cx: 0, cy: 0, scale: 64 };
  var tool = 'move';
  var selection = null;
  var pending = { points: [], objs: [], xf: null };
  var xfMode = 'translate', xfAngle = 90, xfK = 2;
  var mode3d = false;
  var three = { shape: 'cube', yaw: 0.65, pitch: -0.42, zoom: 1, auto: true };
  var threeDrag = null, threePinch = null;
  var eraserStroke = null;
  var clearArmedUntil = 0, clearTimer = 0;
  var toolMenuOpen = false;
  var toastActFn = null;
  var KEY_TOOLS = { v: 'move', p: 'pen', e: 'eraser', t: 'point', s: 'segment', l: 'line', c: 'circle', g: 'polygon', a: 'angle', k: 'mark', n: 'text', r: 'rect', o: 'ellipse' };
  var TOOL_MENU = [
    { tool: 'midpoint', name: '中点', desc: '点一条线段，或依次点两个点' },
    { tool: 'intersect', name: '交点', desc: '依次点两个对象（线 / 线段 / 圆 / 椭圆）' },
    { tool: 'perp', name: '垂线', desc: '先点一条线，再点一个点' },
    { tool: 'para', name: '平行线', desc: '先点一条线，再点一个点' },
    { tool: 'xform', name: '变换', desc: '平移 / 轴对称 / 旋转 / 位似' },
    { tool: 'conic', name: '圆锥曲线', desc: '焦点 + 准线 + 离心率 e' },
    { tool: 'locus', name: '轨迹', desc: '动点随驱动点滑动留下的轨迹' },
    { tool: 'angle', name: '角度测量', desc: '依次点边点、顶点、边点；90° 自动画直角标记' },
    { tool: 'mark', name: '关系标记', desc: '等长短横 / 平行箭头（点线段或直线循环 1→2→取消）' },
    { tool: 'text', name: '文字批注', desc: '点画布放置文字，Enter 确定；可拖动、改色、删除' },
    { tool: 'rect', name: '矩形', desc: '按住拖拽画矩形；Shift 为正方形' },
    { tool: 'ellipse', name: '椭圆', desc: '按住拖出范围生成椭圆（中心 + 长轴 / 短轴）' }
  ];
  var hist = [], future = [];
  var fx = null;
  var stroke = null;
  var gesture = null;
  var pan = null;
  var drag = null;
  var tap = null;
  var pointers = new Map();
  var ignoreUntilEmpty = false;
  var penActiveUntil = 0;
  var rafId = 0;

  function nid(p) { return p + (scene.nextId++); }
  function getItem(id) { return scene.map.get(id) || null; }
  function rebuildMap() { scene.map = new Map(); for (var i = 0; i < scene.items.length; i++) scene.map.set(scene.items[i].id, scene.items[i]); }
  function ptOf(id) { var it = getItem(id); return it && it.kind === 'point' && isFinite(it.x) && isFinite(it.y) ? it : null; }
  function fnById(id) { for (var i = 0; i < scene.funcs.length; i++) if (scene.funcs[i].id === id) return scene.funcs[i]; return null; }
  function curveValue(f, x) {
    if (!f) return NaN;
    try {
      var sc = evalScope(f);
      sc.x = x;
      var y = f.compiled.evaluate(sc);
      return isFinite(y) && Math.abs(y) <= 1e7 ? y : NaN;
    } catch (_) { return NaN; }
  }
  function curvePointVisible(it) {
    if (!it || it.kind !== 'point' || it.dep !== 'curve') return true;
    var f = fnById(it.fn);
    return !!(f && f.show && isFinite(it.x) && isFinite(it.y));
  }
  function addItem(it) {
    if (!it.id) it.id = nid(it.kind === 'point' ? 'p' : it.kind === 'circle' ? 'c' : it.kind === 'ellipse' ? 'e' : it.kind === 'polygon' ? 'g' : it.kind === 'segment' ? 's' : it.kind === 'line' ? 'l' : it.kind === 'ink' ? 'k' : 'o');
    scene.items.push(it);
    scene.map.set(it.id, it);
    return it;
  }

  /* ============================== expressions ============================== */
  var FN = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan,
    asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10,
    exp: Math.exp, floor: Math.floor, round: Math.round, cbrt: Math.cbrt, sign: Math.sign
  };
  var CONST = { pi: Math.PI, e: Math.E };

  function preprocess(src) {
    return String(src == null ? '' : src)
      .replace(/π/g, 'pi').replace(/×/g, '*').replace(/·/g, '*').replace(/÷/g, '/')
      .replace(/[−–—]/g, '-').replace(/（/g, '(').replace(/）/g, ')').replace(/，/g, ',')
      .replace(/\s+/g, ' ').trim();
  }
  function tokenize(src) {
    var s = src, out = [], i = 0;
    while (i < s.length) {
      var c = s[i];
      if (c === ' ') { i++; continue; }
      if (/[0-9.]/.test(c)) {
        var j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++;
        var txt = s.slice(i, j);
        if ((txt.match(/\./g) || []).length > 1) throw new Error('数字格式有误');
        out.push({ t: 'num', v: parseFloat(txt), raw: txt });
        i = j; continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        var k = i; while (k < s.length && /[A-Za-z0-9_]/.test(s[k])) k++;
        out.push({ t: 'id', v: s.slice(i, k) });
        i = k; continue;
      }
      if (c === '<' || c === '>') {
        if (s[i + 1] === '=') { out.push({ t: c + '=' }); i += 2; } else { out.push({ t: c }); i++; }
        continue;
      }
      if ('+-*/^(),?:'.indexOf(c) >= 0) { out.push({ t: c }); i++; continue; }
      throw new Error('不支持的字符 “' + c + '”');
    }
    return out;
  }
  function compileExpr(expr, varname) {
    var src = preprocess(expr);
    var toks = tokenize(src);
    if (!toks.length) throw new Error('请输入表达式');
    var pos = 0, params = [], usedSeqRef = false;
    function peek() { return toks[pos]; }
    function next() { return toks[pos++]; }
    function expect(t) { if (!peek() || peek().t !== t) throw new Error('括号不匹配'); pos++; }
    function parseExpr() {
      var c = parseCompare();
      if (peek() && peek().t === '?') {
        next();
        var yv = parseExpr();
        if (!peek() || peek().t !== ':') throw new Error('分段函数缺少 “:”（格式：条件 ? 值1 : 值2）');
        next();
        var nv = parseExpr();
        return { t: 'cond', c: c, a: yv, b: nv };
      }
      return c;
    }
    function parseCompare() {
      var n = parseSum();
      while (peek() && (peek().t === '<' || peek().t === '>' || peek().t === '<=' || peek().t === '>=')) {
        var op = next().t;
        n = { t: 'cmp', op: op, a: n, b: parseSum() };
      }
      return n;
    }
    function parseSum() {
      var n = parseTerm();
      while (peek() && (peek().t === '+' || peek().t === '-')) {
        var op = next().t;
        n = { t: 'bin', op: op, a: n, b: parseTerm() };
      }
      return n;
    }
    function startsAtom(tk) { return tk && (tk.t === 'num' || tk.t === 'id' || tk.t === '('); }
    function parseTerm() {
      var n = parseUnary();
      while (peek()) {
        var p = peek();
        if (p.t === '*' || p.t === '/') { next(); n = { t: 'bin', op: p.t, a: n, b: parseUnary() }; }
        else if (startsAtom(p)) { n = { t: 'bin', op: '*', a: n, b: parseUnary() }; }
        else break;
      }
      return n;
    }
    function parseUnary() {
      if (peek() && peek().t === '-') { next(); return { t: 'neg', a: parseUnary() }; }
      if (peek() && peek().t === '+') { next(); return parseUnary(); }
      return parsePow();
    }
    function parsePow() {
      var b = parseAtom();
      if (peek() && peek().t === '^') { next(); return { t: 'bin', op: '^', a: b, b: parseUnary() }; }
      return b;
    }
    function parseAtom() {
      var p = next();
      if (!p) throw new Error('表达式不完整');
      if (p.t === 'num') return { t: 'num', v: p.v };
      if (p.t === '(') { var n = parseExpr(); expect(')'); return n; }
      if (p.t === 'id') {
        var name = p.v;
        if (peek() && peek().t === '(' && Object.prototype.hasOwnProperty.call(FN, name)) {
          next();
          var args = [];
          if (peek() && peek().t !== ')') {
            args.push(parseExpr());
            while (peek() && peek().t === ',') { next(); args.push(parseExpr()); }
          }
          expect(')');
          if (args.length < 1 || args.length > 2 || (args.length === 2 && name !== 'log')) throw new Error(name + '() 的参数个数不对');
          return { t: 'call', name: name, a: args[0], b: args[1] || null };
        }
        // 递推数列：a(n-1)、a(n-2)… 引用前面已算出的项（varname === 'n' 时）。
        if (name === 'a' && varname === 'n' && peek() && peek().t === '(') {
          next();
          var idxAst = parseExpr();
          expect(')');
          usedSeqRef = true;
          return { t: 'seqref', a: idxAst };
        }
        if (name === varname) return { t: 'var', name: name };
        if (Object.prototype.hasOwnProperty.call(CONST, name)) return { t: 'num', v: CONST[name] };
        if (name.length === 1) {
          if (params.indexOf(name) < 0) params.push(name);
          return { t: 'param', name: name };
        }
        throw new Error('未知的名称 “' + name + '”');
      }
      throw new Error('表达式有误');
    }
    var ast = parseExpr();
    if (pos < toks.length) throw new Error('表达式有多余内容');
    function evalAst(n, scope) {
      switch (n.t) {
        case 'num': return n.v;
        case 'var': return scope[n.name];
        case 'param': return scope[n.name];
        case 'neg': return -evalAst(n.a, scope);
        case 'bin': {
          var a = evalAst(n.a, scope);
          if (n.op === '+') return a + evalAst(n.b, scope);
          if (n.op === '-') return a - evalAst(n.b, scope);
          if (n.op === '*') return a * evalAst(n.b, scope);
          if (n.op === '/') return a / evalAst(n.b, scope);
          if (n.op === '^') return Math.pow(a, evalAst(n.b, scope));
          return NaN;
        }
        case 'cmp': {
          var ca = evalAst(n.a, scope), cb = evalAst(n.b, scope);
          if (!isFinite(ca) || !isFinite(cb)) return false;
          if (n.op === '<') return ca < cb;
          if (n.op === '<=') return ca <= cb;
          if (n.op === '>') return ca > cb;
          return ca >= cb;
        }
        case 'cond': return evalAst(n.c, scope) ? evalAst(n.a, scope) : evalAst(n.b, scope);
        case 'call': {
          var x = evalAst(n.a, scope);
          if (n.name === 'log' && n.b) { var base = evalAst(n.b, scope); return Math.log(x) / Math.log(base); }
          return FN[n.name](x);
        }
        case 'seqref': {
          var idx = evalAst(n.a, scope);
          var termsArr = scope && scope._terms;
          if (!termsArr || !isFinite(idx)) return NaN;
          if (Math.abs(idx - Math.round(idx)) > 1e-9) return NaN;
          var ii = Math.round(idx);
          if (ii < 1 || ii >= termsArr.length) return NaN;
          var tv = termsArr[ii];
          return isFinite(tv) ? tv : NaN;
        }
      }
      return NaN;
    }
    return { ast: ast, params: params, src: src, recursive: usedSeqRef, evaluate: function (scope) { return evalAst(ast, scope); } };
  }

  /* ============================== view <-> screen ============================== */
  function toScreen(w) { return { x: (w.x - view.cx) * view.scale + W / 2, y: H / 2 - (w.y - view.cy) * view.scale }; }
  function toScreenX(x) { return (x - view.cx) * view.scale + W / 2; }
  function toScreenY(y) { return H / 2 - (y - view.cy) * view.scale; }
  function toWorld(s) { return { x: (s.x - W / 2) / view.scale + view.cx, y: (H / 2 - s.y) / view.scale + view.cy }; }
  function worldBounds() {
    var hw = W / 2 / view.scale, hh = H / 2 / view.scale;
    return { x0: view.cx - hw, x1: view.cx + hw, y0: view.cy - hh, y1: view.cy + hh };
  }

  /* ============================== geometry helpers ============================== */
  function lineGeom(it) {
    if (!it) return null;
    if (it.kind === 'segment') {
      var a = ptOf(it.p1), b = ptOf(it.p2);
      if (!a || !b) return null;
      var d = { x: b.x - a.x, y: b.y - a.y };
      if (Math.hypot(d.x, d.y) < 1e-9) return null;
      return { a: { x: a.x, y: a.y }, d: d };
    }
    if (it.kind === 'line') {
      var df = it.def || {};
      if (df.type === 'perp' || df.type === 'para') {
        var ref = lineGeom(getItem(df.line)), p = ptOf(df.pt);
        if (!ref || !p) return null;
        var rd = df.type === 'perp' ? { x: -ref.d.y, y: ref.d.x } : { x: ref.d.x, y: ref.d.y };
        if (Math.hypot(rd.x, rd.y) < 1e-9) return null;
        return { a: { x: p.x, y: p.y }, d: rd };
      }
      var pa = ptOf(df.p1), pb = ptOf(df.p2);
      if (!pa || !pb) return null;
      var dd = { x: pb.x - pa.x, y: pb.y - pa.y };
      if (Math.hypot(dd.x, dd.y) < 1e-9) return null;
      return { a: { x: pa.x, y: pa.y }, d: dd };
    }
    return null;
  }
  function circleGeom(it) {
    if (!it || it.kind !== 'circle') return null;
    var c = ptOf(it.p1); if (!c) return null;
    var q = ptOf(it.p2);
    var r = q ? Math.hypot(q.x - c.x, q.y - c.y) : Number(it.r);
    if (!(r > 1e-6) || !isFinite(r)) return null;
    return { c: { x: c.x, y: c.y }, r: r };
  }
  function ellipseGeom(it) {
    if (!it || it.kind !== 'ellipse') return null;
    var c = ptOf(it.p1), a1 = ptOf(it.p2);
    if (!c || !a1) return null;
    var vx = a1.x - c.x, vy = a1.y - c.y;
    var a = Math.hypot(vx, vy);
    if (!(a > 1e-6) || !isFinite(a)) return null;
    var ux = vx / a, uy = vy / a, b = 0;
    var b1 = ptOf(it.p3);
    if (b1) b = Math.abs(-(b1.x - c.x) * uy + (b1.y - c.y) * ux);
    if (!(b > 1e-6) || !isFinite(b)) return null;
    return { c: { x: c.x, y: c.y }, a: a, b: b, ux: ux, uy: uy, angle: Math.atan2(vy, vx) };
  }
  function ellipsePoint(g, t) {
    var ct = Math.cos(t), st = Math.sin(t);
    return { x: g.c.x + g.a * ct * g.ux - g.b * st * g.uy, y: g.c.y + g.a * ct * g.uy + g.b * st * g.ux };
  }
  function tangentGeom(it) {
    if (!it || it.kind !== 'tangent') return null;
    var pt = ptOf(it.point); if (!pt || pt.dep !== 'curve') return null;
    var f = fnById(pt.fn); if (!f || !f.show) return null;
    var y0 = curveValue(f, pt.x); if (!isFinite(y0)) return null;
    var h = Math.max(1e-5, Math.abs(pt.x) * 1e-4 + 1e-4);
    var y1 = curveValue(f, pt.x + h), ym = curveValue(f, pt.x - h);
    if (!isFinite(y1) || !isFinite(ym)) return null;
    var k = (y1 - ym) / (2 * h);
    if (!isFinite(k)) return null;
    return { k: k, x: pt.x, y: y0, point: pt };
  }
  function angleGeom(it) {
    if (!it || it.kind !== 'angle') return null;
    var A = ptOf(it.a), B = ptOf(it.b), C = ptOf(it.c);
    if (!A || !B || !C) return null;
    var v1 = { x: A.x - B.x, y: A.y - B.y }, v2 = { x: C.x - B.x, y: C.y - B.y };
    var l1 = Math.hypot(v1.x, v1.y), l2 = Math.hypot(v2.x, v2.y);
    if (l1 < 1e-9 || l2 < 1e-9) return null;
    var u1 = { x: v1.x / l1, y: v1.y / l1 }, u2 = { x: v2.x / l2, y: v2.y / l2 };
    var ang = Math.acos(clamp(u1.x * u2.x + u1.y * u2.y, -1, 1));
    return { A: A, B: B, C: C, ang: ang, u1: u1, u2: u2 };
  }
  function textFontSize(it) { return (Number(it.size) || 18) * (projectorMode ? 1.2 : 1); }
  function textBox(it) {
    var sp = toScreen({ x: it.x, y: it.y });
    ctx.font = '700 ' + textFontSize(it) + 'px "Microsoft YaHei UI", "Segoe UI", sans-serif';
    var w = ctx.measureText(String(it.text || '')).width;
    return { x: sp.x, y: sp.y, w: w, h: textFontSize(it) * 1.25 };
  }
  function hitText(s) {
    for (var i = scene.items.length - 1; i >= 0; i--) {
      var it = scene.items[i];
      if (it.kind !== 'text') continue;
      var b = textBox(it);
      if (s.x >= b.x - 8 && s.x <= b.x + b.w + 8 && s.y >= b.y - 6 && s.y <= b.y + b.h + 6) return it;
    }
    return null;
  }

  /* ---------- conic: focus + directrix + eccentricity e ---------- */
  function conicKindOf(e) {
    if (Math.abs(e - 1) < 0.015) return 'parabola';
    return e < 1 ? 'ellipse' : 'hyperbola';
  }
  function conicTypeName(e) {
    var k = conicKindOf(e);
    return k === 'parabola' ? '抛物线' : k === 'ellipse' ? '椭圆' : '双曲线';
  }
  function conicGeom(it) {
    if (!it || it.kind !== 'conic') return null;
    var F = ptOf(it.focus), line = getItem(it.dir);
    if (!F || !line) return null;
    var g = lineGeom(line);
    if (!g) return null;
    var dx = g.d.x, dy = g.d.y, L = Math.hypot(dx, dy);
    if (L < 1e-9) return null;
    var ux = dx / L, uy = dy / L;
    var fx = F.x - g.a.x, fy = F.y - g.a.y;
    var along = fx * ux + fy * uy;
    var foot = { x: g.a.x + ux * along, y: g.a.y + uy * along };
    var vx = F.x - foot.x, vy = F.y - foot.y, p = Math.hypot(vx, vy);
    if (!(p > 1e-6) || !isFinite(p)) return null;
    var nx = vx / p, ny = vy / p, tx = -ny, ty = nx;
    var e = Number(it.e);
    if (!isFinite(e)) e = 1;
    e = clamp(e, 0.2, 3);
    return { F: F, foot: foot, p: p, e: e, nx: nx, ny: ny, tx: tx, ty: ty, kind: conicKindOf(e) };
  }
  function conicLocal(g, x, y) {
    return { x: g.foot.x + x * g.nx + y * g.tx, y: g.foot.y + x * g.ny + y * g.ty };
  }
  function conicVertexWorld(g) {
    if (g.kind === 'parabola') return conicLocal(g, g.p / 2, 0);
    return conicLocal(g, g.p / (1 - g.e * g.e), 0);
  }
  function conicBranches(it) {
    var g = conicGeom(it); if (!g) return null;
    var b = worldBounds();
    var corners = [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }];
    var ymax = 0;
    for (var i = 0; i < 4; i++) {
      var lx = corners[i].x - g.foot.x, ly = corners[i].y - g.foot.y;
      var v = Math.abs(lx * g.tx + ly * g.ty);
      if (v > ymax) ymax = v;
    }
    ymax = Math.max(ymax, g.p) + 2;
    var branches = [];
    if (g.kind === 'parabola') {
      var arr = [], n = 132;
      for (var k = 0; k <= n; k++) {
        var y = -ymax + 2 * ymax * k / n;
        arr.push(conicLocal(g, g.p / 2 + y * y / (2 * g.p), y));
      }
      branches.push(arr);
    } else if (g.kind === 'ellipse') {
      var c = g.p / (1 - g.e * g.e), a = g.p * g.e / (1 - g.e * g.e), bb = g.p * g.e / Math.sqrt(1 - g.e * g.e);
      var arr2 = [];
      for (var q = 0; q <= 240; q++) { var t = q / 240 * Math.PI * 2; arr2.push(conicLocal(g, c + a * Math.cos(t), bb * Math.sin(t))); }
      branches.push(arr2);
    } else {
      var e2 = g.e * g.e;
      var c2 = g.p / (1 - e2), a2 = g.p * g.e / (e2 - 1), b2 = g.p * g.e / Math.sqrt(e2 - 1);
      var tm = Math.min(3.6, Math.asinh(Math.max(1, ymax / Math.max(1e-6, b2))));
      for (var sgn = -1; sgn <= 1; sgn += 2) {
        var arr3 = [];
        for (var q2 = 0; q2 <= 96; q2++) {
          var u = -tm + 2 * tm * q2 / 96;
          arr3.push(conicLocal(g, c2 + sgn * a2 * Math.cosh(u), b2 * Math.sinh(u)));
        }
        branches.push(arr3);
      }
    }
    return branches;
  }

  /* ---------- locus: dependent point traced while its driver moves ---------- */
  function linspace(a, b, n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(a + (b - a) * i / (n - 1));
    return out;
  }
  function dependsOn(id, target, seen) {
    if (id === target) return true;
    var it = getItem(id);
    if (!it) return false;
    seen = seen || {};
    if (seen[id]) return false;
    seen[id] = true;
    var refs = refsOf(it);
    for (var i = 0; i < refs.length; i++) {
      if (refs[i] && dependsOn(refs[i], target, seen)) return true;
    }
    return false;
  }
  function driverDomain(d) {
    if (!d) return null;
    if (d.dep === 'glider') {
      var par = getItem(d.on);
      if (!par) return null;
      if (par.kind === 'segment') return { type: 't', vals: linspace(0, 1, 140) };
      if (par.kind === 'circle' || par.kind === 'ellipse') return { type: 't', vals: linspace(0, Math.PI * 2, 220) };
      if (par.kind === 'polygon') { var npd = par.pts.length; if (npd < 3) return null; return { type: 't', vals: linspace(0, npd, 180) }; }
      if (par.kind === 'line') {
        var g = lineGeom(par); if (!g) return null;
        var d2 = g.d.x * g.d.x + g.d.y * g.d.y;
        if (!(d2 > 1e-12)) return null;
        var b = worldBounds();
        var corners = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
        var mn = Infinity, mx = -Infinity;
        for (var i = 0; i < 4; i++) {
          var tv = ((corners[i][0] - g.a.x) * g.d.x + (corners[i][1] - g.a.y) * g.d.y) / d2;
          if (tv < mn) mn = tv; if (tv > mx) mx = tv;
        }
        return { type: 't', vals: linspace(mn, mx, 180) };
      }
      return null;
    }
    if (d.dep === 'curve') {
      if (d.dom && d.dom.length === 2) return { type: 'x', vals: linspace(d.dom[0], d.dom[1], 180) };
      var b2 = worldBounds();
      return { type: 'x', vals: linspace(b2.x0, b2.x1, 180) };
    }
    return null;
  }
  function sampleLocusFor(pointId, driverId) {
    var out = [];
    var d = getItem(driverId), q = getItem(pointId);
    if (!d || !q) return out;
    var dom = driverDomain(d);
    if (!dom) return out;
    var save = { x: d.x, y: d.y, t: d.t };
    for (var i = 0; i < dom.vals.length; i++) {
      if (dom.type === 't') d.t = dom.vals[i]; else d.x = dom.vals[i];
      computeAll(); computeAll();
      var qq = getItem(pointId);
      if (qq && isFinite(qq.x) && isFinite(qq.y)) {
        var last = out[out.length - 1];
        if (!last || Math.abs(last.x - qq.x) > 1e-5 || Math.abs(last.y - qq.y) > 1e-5) {
          out.push({ x: Math.round(qq.x * 1e4) / 1e4, y: Math.round(qq.y * 1e4) / 1e4 });
        }
      }
    }
    d.x = save.x; d.y = save.y;
    if (save.t !== undefined) d.t = save.t;
    computeAll();
    return out;
  }
  /* ---------- transformations: translate / reflect / rotate / dilate ---------- */
  function applyXform(xf, p) {
    if (!xf || xf.kind !== 'xform' || !p) return null;
    if (xf.mode === 'translate') {
      var a = ptOf(xf.a), b = ptOf(xf.b);
      if (!a || !b) return null;
      return { x: p.x + (b.x - a.x), y: p.y + (b.y - a.y) };
    }
    if (xf.mode === 'reflect') {
      var g = lineGeom(getItem(xf.line));
      if (!g) return null;
      var L2 = g.d.x * g.d.x + g.d.y * g.d.y;
      if (L2 < 1e-12) return null;
      var t = ((p.x - g.a.x) * g.d.x + (p.y - g.a.y) * g.d.y) / L2;
      var fx0 = g.a.x + t * g.d.x, fy0 = g.a.y + t * g.d.y;
      return { x: 2 * fx0 - p.x, y: 2 * fy0 - p.y };
    }
    if (xf.mode === 'rotate') {
      var c = ptOf(xf.center);
      if (!c) return null;
      var ang = (Number(xf.angle) || 0) * Math.PI / 180;
      var cs = Math.cos(ang), sn = Math.sin(ang);
      var dx = p.x - c.x, dy = p.y - c.y;
      return { x: c.x + dx * cs - dy * sn, y: c.y + dx * sn + dy * cs };
    }
    if (xf.mode === 'dilate') {
      var c2 = ptOf(xf.center);
      if (!c2) return null;
      var k = Number(xf.k);
      if (!isFinite(k)) k = 1;
      return { x: c2.x + (p.x - c2.x) * k, y: c2.y + (p.y - c2.y) * k };
    }
    return null;
  }
  function addTransformedPoint(srcId, xfId, color) {
    return addItem({ kind: 'point', dep: 'xform', src: srcId, xf: xfId, x: 0, y: 0, color: color || ACCENT });
  }
  function applyTransform(obj, xfId) {
    if (!obj) return null;
    var color = obj.color || ACCENT;
    if (obj.kind === 'point') {
      var p = addTransformedPoint(obj.id, xfId, color);
      computeAll();
      return p.id;
    }
    if (obj.kind === 'segment') {
      var a = addTransformedPoint(obj.p1, xfId, color), b = addTransformedPoint(obj.p2, xfId, color);
      computeAll();
      return addItem({ kind: 'segment', p1: a.id, p2: b.id, color: color }).id;
    }
    if (obj.kind === 'line') {
      if (!obj.def || obj.def.type !== '2p') return null;
      var la = addTransformedPoint(obj.def.p1, xfId, color), lb = addTransformedPoint(obj.def.p2, xfId, color);
      computeAll();
      return addItem({ kind: 'line', def: { type: '2p', p1: la.id, p2: lb.id }, color: color }).id;
    }
    if (obj.kind === 'circle') {
      var cc = addTransformedPoint(obj.p1, xfId, color), cr = addTransformedPoint(obj.p2, xfId, color);
      computeAll();
      return addItem({ kind: 'circle', p1: cc.id, p2: cr.id, color: color }).id;
    }
    if (obj.kind === 'ellipse') {
      var ec = addTransformedPoint(obj.p1, xfId, color), ea = addTransformedPoint(obj.p2, xfId, color), eb = addTransformedPoint(obj.p3, xfId, color);
      computeAll();
      return addItem({ kind: 'ellipse', p1: ec.id, p2: ea.id, p3: eb.id, color: color }).id;
    }
    if (obj.kind === 'polygon') {
      var ids = [];
      for (var i = 0; i < obj.pts.length; i++) ids.push(addTransformedPoint(obj.pts[i], xfId, color).id);
      computeAll();
      return addItem({ kind: 'polygon', pts: ids, color: color }).id;
    }
    return null;
  }
  function xformTitle(xf) {
    if (!xf) return '';
    if (xf.mode === 'translate') return '平移（向量）';
    if (xf.mode === 'reflect') return '轴对称';
    if (xf.mode === 'rotate') return '旋转 · ' + (Number(xf.angle) || 0) + '°';
    return '位似 · k = ' + (Number(xf.k) || 1);
  }
  function xformKindName(xf) {
    if (!xf) return '';
    return xf.mode === 'translate' ? '平移' : xf.mode === 'reflect' ? '轴对称' : xf.mode === 'rotate' ? '旋转' : '位似';
  }
  function xformBarTip() {
    if (xfMode === 'translate') return '先点向量起点、终点';
    if (xfMode === 'reflect') return '先点对称轴（直线 / 线段）';
    if (xfMode === 'rotate') return '先点旋转中心（点或空白处）';
    return '先点位似中心（点或空白处）';
  }
  function refreshLoci() {
    var list = [];
    for (var i = 0; i < scene.items.length; i++) if (scene.items[i].kind === 'locus') list.push(scene.items[i]);
    for (var j = 0; j < list.length; j++) {
      list[j].pts = sampleLocusFor(list[j].point, list[j].driver);
    }
  }
  function refsOf(it) {
    if (it.kind === 'point') {
      if (it.dep === 'glider') return [it.on];
      if (it.dep === 'curve') return [it.fn];
      if (it.dep === 'mid') return [it.a, it.b];
      if (it.dep === 'inter') return [it.a, it.b];
      if (it.dep === 'xform') return [it.src, it.xf];
      return [];
    }
    if (it.kind === 'xform') {
      if (it.mode === 'translate') return [it.a, it.b];
      if (it.mode === 'reflect') return [it.line];
      return [it.center];
    }
    if (it.kind === 'segment') return [it.p1, it.p2];
    if (it.kind === 'line') return it.def && it.def.type === '2p' ? [it.def.p1, it.def.p2] : [it.def.pt, it.def.line];
    if (it.kind === 'circle') return it.p2 ? [it.p1, it.p2] : [it.p1];
    if (it.kind === 'ellipse') return [it.p1, it.p2, it.p3];
    if (it.kind === 'polygon') return it.pts.slice();
    if (it.kind === 'locus') return [it.point, it.driver];
    if (it.kind === 'conic') return [it.focus, it.dir];
    if (it.kind === 'angle') return [it.a, it.b, it.c];
    if (it.kind === 'tangent') return [it.point];
    return [];
  }
  function lineCircle(g, c) {
    var dx = g.d.x, dy = g.d.y, fx0 = g.a.x - c.c.x, fy0 = g.a.y - c.c.y;
    var A = dx * dx + dy * dy, B = 2 * (fx0 * dx + fy0 * dy), C = fx0 * fx0 + fy0 * fy0 - c.r * c.r;
    if (A < 1e-12) return [];
    var disc = B * B - 4 * A * C;
    if (disc < -1e-9) return [];
    if (disc < 0) disc = 0;
    var sq = Math.sqrt(disc), out = [];
    var t1 = (-B - sq) / (2 * A), t2 = (-B + sq) / (2 * A);
    out.push({ x: g.a.x + dx * t1, y: g.a.y + dy * t1 });
    if (sq > 1e-7) out.push({ x: g.a.x + dx * t2, y: g.a.y + dy * t2 });
    return out;
  }
  function circleCircle(a, b) {
    var dx = b.c.x - a.c.x, dy = b.c.y - a.c.y, d = Math.hypot(dx, dy);
    if (d < 1e-9 || d > a.r + b.r + 1e-9 || d < Math.abs(a.r - b.r) - 1e-9) return [];
    var x = (d * d - b.r * b.r + a.r * a.r) / (2 * d);
    var h2 = a.r * a.r - x * x, h = h2 > 0 ? Math.sqrt(h2) : 0;
    var mx = a.c.x + dx * x / d, my = a.c.y + dy * x / d;
    var rx = -dy * h / d, ry = dx * h / d;
    var out = [{ x: mx + rx, y: my + ry }];
    if (h > 1e-7) out.push({ x: mx - rx, y: my - ry });
    return out;
  }
  function intersectObjects(A, B) {
    if (!A || !B || A === B) return [];
    var gA = lineGeom(A), gB = lineGeom(B), cA = circleGeom(A), cB = circleGeom(B);
    if (gA && gB) {
      var d1 = gA.d, d2 = gB.d, cr = d1.x * d2.y - d1.y * d2.x;
      if (Math.abs(cr) < 1e-9) return [];
      var ex = gB.a.x - gA.a.x, ey = gB.a.y - gA.a.y;
      var t = (ex * d2.y - ey * d2.x) / cr;
      return [{ x: gA.a.x + d1.x * t, y: gA.a.y + d1.y * t }];
    }
    if (gA && cB) return lineCircle(gA, cB);
    if (gB && cA) return lineCircle(gB, cA);
    if (cA && cB) return circleCircle(cA, cB);
    return [];
  }
  function computeDerived(it) {
    if (it.dep === 'mid') {
      var a = ptOf(it.a), b = ptOf(it.b);
      if (a && b) { it.x = (a.x + b.x) / 2; it.y = (a.y + b.y) / 2; } else { it.x = NaN; it.y = NaN; }
      return;
    }
    if (it.dep === 'xform') {
      var xf = getItem(it.xf), srcP = ptOf(it.src);
      var q = xf && srcP ? applyXform(xf, srcP) : null;
      if (q && isFinite(q.x) && isFinite(q.y)) { it.x = q.x; it.y = q.y; }
      else { it.x = NaN; it.y = NaN; }
      return;
    }
    if (it.dep === 'curve') {
      if (it.dom && it.dom.length === 2) it.x = clamp(it.x, it.dom[0], it.dom[1]);
      var cf = fnById(it.fn);
      var cy = curveValue(cf, it.x);
      it.y = isFinite(cy) ? cy : NaN;
      return;
    }
    if (it.dep === 'glider') {
      var par = getItem(it.on);
      if (!par) { it.x = NaN; it.y = NaN; return; }
      if (par.kind === 'segment') {
        var pa = ptOf(par.p1), pb = ptOf(par.p2);
        if (!pa || !pb) { it.x = NaN; it.y = NaN; return; }
        var t = clamp(it.t, 0, 1);
        it.x = lerp(pa.x, pb.x, t); it.y = lerp(pa.y, pb.y, t); return;
      }
      if (par.kind === 'line') {
        var g = lineGeom(par);
        if (!g) { it.x = NaN; it.y = NaN; return; }
        it.x = g.a.x + g.d.x * it.t; it.y = g.a.y + g.d.y * it.t; return;
      }
      if (par.kind === 'circle') {
        var cg = circleGeom(par);
        if (!cg) { it.x = NaN; it.y = NaN; return; }
        it.x = cg.c.x + Math.cos(it.t) * cg.r; it.y = cg.c.y + Math.sin(it.t) * cg.r; return;
      }
      if (par.kind === 'ellipse') {
        var eg = ellipseGeom(par);
        if (!eg) { it.x = NaN; it.y = NaN; return; }
        var ep = ellipsePoint(eg, it.t);
        it.x = ep.x; it.y = ep.y; return;
      }
      if (par.kind === 'polygon') {
        var np = par.pts.length; if (np < 3) { it.x = NaN; it.y = NaN; return; }
        var pt0 = ((Number(it.t) || 0) % np + np) % np;
        var ei = Math.floor(pt0), eu = pt0 - ei;
        var ea = ptOf(par.pts[ei]), eb = ptOf(par.pts[(ei + 1) % np]);
        if (!ea || !eb) { it.x = NaN; it.y = NaN; return; }
        it.x = lerp(ea.x, eb.x, eu); it.y = lerp(ea.y, eb.y, eu); return;
      }
      it.x = NaN; it.y = NaN; return;
    }
    if (it.dep === 'inter') {
      var pts = intersectObjects(getItem(it.a), getItem(it.b));
      var p = pts && pts[it.idx];
      if (p) { it.x = p.x; it.y = p.y; } else { it.x = NaN; it.y = NaN; }
    }
  }
  /* ============================== geometric-quantity parameter binding ============================== */
  function boundValue(bind) {
    if (!bind || !bind.itemId) return null;
    var it = getItem(bind.itemId);
    if (!it) return null;
    if (bind.kind === 'dist' && it.kind === 'segment') {
      var a = ptOf(it.p1), b = ptOf(it.p2);
      return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : null;
    }
    if (bind.kind === 'radius' && it.kind === 'circle') {
      var cg = circleGeom(it); return cg ? cg.r : null;
    }
    if (bind.kind === 'px' && it.kind === 'point') return isFinite(it.x) ? it.x : null;
    if (bind.kind === 'py' && it.kind === 'point') return isFinite(it.y) ? it.y : null;
    if (bind.kind === 'slope') {
      var dx = null, dy = null;
      if (it.kind === 'line') { var g = lineGeom(it); if (g) { dx = g.d.x; dy = g.d.y; } }
      else if (it.kind === 'segment') { var sa = ptOf(it.p1), sb = ptOf(it.p2); if (sa && sb) { dx = sb.x - sa.x; dy = sb.y - sa.y; } }
      if (dx === null || Math.abs(dx) < 1e-9) return null;
      return dy / dx;
    }
    return null;
  }
  function bindKindLabel(kind) {
    return kind === 'dist' ? '线段长' : kind === 'radius' ? '半径' : kind === 'px' ? 'x 坐标' : kind === 'py' ? 'y 坐标' : kind === 'slope' ? '斜率' : String(kind || '');
  }
  function hasAnyBind() {
    var all = scene.funcs.concat(scene.seqs);
    for (var i = 0; i < all.length; i++) {
      var ps = all[i].params; if (!ps) continue;
      for (var j = 0; j < ps.length; j++) if (ps[j].bind) return true;
    }
    return false;
  }
  /* Pull bound parameters from the current geometry; returns true when any value changed. */
  function applyParamBinds() {
    if (!hasAnyBind()) return false;
    var all = scene.funcs.concat(scene.seqs), changed = false;
    for (var i = 0; i < all.length; i++) {
      var f = all[i]; if (!f.params) continue;
      for (var j = 0; j < f.params.length; j++) {
        var p = f.params[j]; if (!p.bind) continue;
        var v = boundValue(p.bind);
        if (v === null || !isFinite(v)) continue;
        var nv = Math.round(v * 1e4) / 1e4;
        if (Math.abs(nv - p.value) > 1e-9) {
          p.value = nv; changed = true;
          syncParamUI(f, p);
        }
      }
    }
    return changed;
  }
  function computeAll() {
    rebuildMap();
    vints = null;
    for (var i = 0; i < scene.items.length; i++) {
      var it = scene.items[i];
      if (it.kind === 'point' && it.dep) computeDerived(it);
    }
    if (applyParamBinds()) {
      for (var j = 0; j < scene.items.length; j++) {
        var it2 = scene.items[j];
        if (it2.kind === 'point' && it2.dep) computeDerived(it2);
      }
    }
  }
  function paramOnObject(obj, w) {
    if (obj.kind === 'segment') {
      var a = ptOf(obj.p1), b = ptOf(obj.p2);
      if (!a || !b) return 0.5;
      var dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
      if (L2 < 1e-9) return 0.5;
      return clamp(((w.x - a.x) * dx + (w.y - a.y) * dy) / L2, 0, 1);
    }
    if (obj.kind === 'line') {
      var g = lineGeom(obj);
      if (!g) return 0;
      return ((w.x - g.a.x) * g.d.x + (w.y - g.a.y) * g.d.y) / Math.max(1e-9, g.d.x * g.d.x + g.d.y * g.d.y);
    }
    if (obj.kind === 'circle') {
      var c = circleGeom(obj);
      return c ? Math.atan2(w.y - c.c.y, w.x - c.c.x) : 0;
    }
    if (obj.kind === 'ellipse') {
      var eg = ellipseGeom(obj);
      if (!eg) return 0;
      var dx = w.x - eg.c.x, dy = w.y - eg.c.y;
      var u = dx * eg.ux + dy * eg.uy, v = -dx * eg.uy + dy * eg.ux;
      return Math.atan2(v / eg.b, u / eg.a);
    }
    if (obj.kind === 'polygon') {
      /* perimeter parameter t in [0, n): side index + fraction */
      var best = 0, bd = Infinity;
      for (var pi = 0; pi < obj.pts.length; pi++) {
        var pa = ptOf(obj.pts[pi]), pb = ptOf(obj.pts[(pi + 1) % obj.pts.length]);
        if (!pa || !pb) continue;
        var pdx = pb.x - pa.x, pdy = pb.y - pa.y, pL2 = pdx * pdx + pdy * pdy;
        var pu = pL2 < 1e-12 ? 0 : clamp(((w.x - pa.x) * pdx + (w.y - pa.y) * pdy) / pL2, 0, 1);
        var pd = Math.hypot(w.x - (pa.x + pdx * pu), w.y - (pa.y + pdy * pu));
        if (pd < bd) { bd = pd; best = pi + pu; }
      }
      return best;
    }
    return 0;
  }
  function dragPointTo(it, w) {
    if (!it || it.kind !== 'point') return;
    if (!it.dep) { it.x = w.x; it.y = w.y; }
    else if (it.dep === 'curve') { it.x = (it.dom && it.dom.length === 2) ? clamp(w.x, it.dom[0], it.dom[1]) : w.x; }
    else if (it.dep === 'glider') {
      var par = getItem(it.on);
      if (!par) return;
      if (par.kind === 'segment') {
        var a = ptOf(par.p1), b = ptOf(par.p2);
        if (!a || !b) return;
        var dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
        it.t = L2 < 1e-9 ? 0.5 : clamp(((w.x - a.x) * dx + (w.y - a.y) * dy) / L2, 0, 1);
      } else if (par.kind === 'line') {
        it.t = paramOnObject(par, w);
      } else if (par.kind === 'circle') {
        it.t = paramOnObject(par, w);
      } else if (par.kind === 'ellipse' || par.kind === 'polygon') {
        it.t = paramOnObject(par, w);
      }
    }
    computeAll();
  }

  /* ============================== smart snap & virtual intersections ============================== */
  function pointOnShape(it, p) {
    if (!it) return false;
    if (it.kind === 'segment') {
      var a = ptOf(it.p1), b = ptOf(it.p2);
      if (!a || !b) return false;
      var dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
      if (L2 < 1e-9) return false;
      var t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2;
      return t >= -0.02 && t <= 1.02;
    }
    if (it.kind === 'line') return true;
    if (it.kind === 'circle') {
      var c = circleGeom(it);
      return c ? Math.abs(Math.hypot(p.x - c.c.x, p.y - c.c.y) - c.r) < 1e-3 : false;
    }
    return true;
  }
  function buildVints() {
    var shapes = [];
    for (var i = 0; i < scene.items.length; i++) {
      var it = scene.items[i];
      if (it.kind === 'line' || it.kind === 'segment' || it.kind === 'circle') shapes.push(it);
    }
    var out = [];
    if (shapes.length < 2 || shapes.length > 26) return out;
    for (var a = 0; a < shapes.length && out.length < 80; a++) {
      for (var b = a + 1; b < shapes.length && out.length < 80; b++) {
        var A = shapes[a], B = shapes[b];
        var pts = intersectObjects(A, B);
        for (var k = 0; k < pts.length; k++) {
          var p = pts[k];
          if (!isFinite(p.x) || !isFinite(p.y)) continue;
          if (!pointOnShape(A, p) || !pointOnShape(B, p)) continue;
          var dup = false;
          for (var m = 0; m < scene.items.length; m++) {
            var it2 = scene.items[m];
            if (it2.kind === 'point' && isFinite(it2.x) && Math.hypot(it2.x - p.x, it2.y - p.y) < 0.03) { dup = true; break; }
          }
          if (dup) continue;
          for (var q = 0; q < out.length; q++) if (Math.hypot(out[q].x - p.x, out[q].y - p.y) < 0.03) { dup = true; break; }
          if (dup) continue;
          out.push({ x: p.x, y: p.y, a: A.id, b: B.id, idx: k });
        }
      }
    }
    return out;
  }
  function getVints() { if (!vints) vints = buildVints(); return vints; }
  function hitVirtual(s, r) {
    var list = getVints(), best = null, bd = r;
    for (var i = 0; i < list.length; i++) {
      var sp = toScreen(list[i]);
      var d = Math.hypot(sp.x - s.x, sp.y - s.y);
      if (d <= bd) { bd = d; best = list[i]; }
    }
    return best;
  }
  function acquirePointAt(s, w) {
    var near = hitPoint(s, 24);
    if (near) return near.id;
    var vi = hitVirtual(s, 16);
    if (vi) {
      var ip = addItem({ kind: 'point', dep: 'inter', a: vi.a, b: vi.b, idx: vi.idx, color: ACCENT });
      computeAll();
      return ip.id;
    }
    var obj = hitObject(s, 13, true);
    if (obj) {
      var gp = addItem({ kind: 'point', dep: 'glider', on: obj.id, t: paramOnObject(obj, w), color: ACCENT });
      computeAll();
      return gp.id;
    }
    var cf = hitCurve(s, 11);
    if (cf) {
      var cp = addItem({ kind: 'point', dep: 'curve', fn: cf.fn.id, x: cf.x, y: cf.y, color: ACCENT });
      computeAll();
      return cp.id;
    }
    return addItem({ kind: 'point', x: w.x, y: w.y, dep: null, color: ACCENT }).id;
  }
  function drawVints() {
    var list = getVints();
    for (var i = 0; i < list.length; i++) {
      var sp = toScreen(list[i]);
      if (sp.x < -8 || sp.x > W + 8 || sp.y < -8 || sp.y > H + 8) continue;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(47, 107, 255, 0.72)'; ctx.stroke();
    }
  }

  /* ============================== hit testing ============================== */
  function hitPoint(s, r) {
    var best = null, bd = r;
    for (var i = scene.items.length - 1; i >= 0; i--) {
      var it = scene.items[i];
      if (it.kind !== 'point' || !isFinite(it.x) || !isFinite(it.y)) continue;
      if (!curvePointVisible(it)) continue;
      var p = toScreen(it), d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d <= bd) { bd = d; best = it; }
    }
    return best;
  }
  function distToObjectPx(it, s) {
    if (it.kind === 'segment') {
      var a = ptOf(it.p1), b = ptOf(it.p2);
      if (!a || !b) return Infinity;
      return distPointSeg(s, toScreen(a), toScreen(b));
    }
    if (it.kind === 'line') {
      var g = lineGeom(it);
      if (!g) return Infinity;
      return distPointLine(s, toScreen(g.a), toScreen({ x: g.a.x + g.d.x, y: g.a.y + g.d.y }));
    }
    if (it.kind === 'circle') {
      var c = circleGeom(it);
      if (!c) return Infinity;
      var cs = toScreen(c.c);
      return Math.abs(Math.hypot(s.x - cs.x, s.y - cs.y) - c.r * view.scale);
    }
    if (it.kind === 'ellipse') {
      var eg = ellipseGeom(it);
      if (!eg) return Infinity;
      var ec = toScreen(eg.c);
      var wx = (s.x - ec.x) / view.scale, wy = -(s.y - ec.y) / view.scale;
      var eu = wx * eg.ux + wy * eg.uy, ev = -wx * eg.uy + wy * eg.ux;
      var rr = Math.hypot(eu / eg.a, ev / eg.b);
      if (rr < 1e-9) return Math.min(eg.a, eg.b) * view.scale;
      return Math.abs(rr - 1) * Math.hypot(eu, ev) / rr * view.scale;
    }
    if (it.kind === 'polygon') {
      var best = Infinity;
      for (var i = 0; i < it.pts.length; i++) {
        var p1 = ptOf(it.pts[i]), p2 = ptOf(it.pts[(i + 1) % it.pts.length]);
        if (!p1 || !p2) continue;
        var d = distPointSeg(s, toScreen(p1), toScreen(p2));
        if (d < best) best = d;
      }
      return best;
    }
    if (it.kind === 'locus') {
      if (!it.pts || it.pts.length < 2) return Infinity;
      var bestL = Infinity;
      var prevL = toScreen(it.pts[0]);
      for (var li = 1; li < it.pts.length; li++) {
        var curL = toScreen(it.pts[li]);
        var dl = distPointSeg(s, prevL, curL);
        if (dl < bestL) bestL = dl;
        prevL = curL;
      }
      return bestL;
    }
    if (it.kind === 'conic') {
      var brs = conicBranches(it);
      if (!brs) return Infinity;
      var bestC = Infinity;
      for (var bi = 0; bi < brs.length; bi++) {
        var br = brs[bi];
        if (br.length < 2) continue;
        var prevC = toScreen(br[0]);
        for (var ci = 1; ci < br.length; ci++) {
          var curC = toScreen(br[ci]);
          var dc = distPointSeg(s, prevC, curC);
          if (dc < bestC) bestC = dc;
          prevC = curC;
        }
      }
      return bestC;
    }
    if (it.kind === 'tangent') {
      var tg = tangentGeom(it); if (!tg) return Infinity;
      return distPointLine(s, toScreen({ x: tg.x, y: tg.y }), toScreen({ x: tg.x + 1, y: tg.y + tg.k }));
    }
    if (it.kind === 'angle') {
      var ag = angleGeom(it); if (!ag) return Infinity;
      var sv = toScreen(ag.B), R = lw(30);
      var a1 = Math.atan2(-ag.u1.y, ag.u1.x), a2 = Math.atan2(-ag.u2.y, ag.u2.x);
      var dif = a2 - a1;
      while (dif > Math.PI) dif -= Math.PI * 2;
      while (dif < -Math.PI) dif += Math.PI * 2;
      var bestA = Infinity, prevA = null;
      for (var kk = 0; kk <= 12; kk++) {
        var tt = a1 + dif * kk / 12;
        var pp = { x: sv.x + Math.cos(tt) * R, y: sv.y + Math.sin(tt) * R };
        if (prevA) { var da = distPointSeg(s, prevA, pp); if (da < bestA) bestA = da; }
        prevA = pp;
      }
      return bestA;
    }
    if (it.kind === 'text') {
      var tb = textBox(it);
      var ddx = Math.max(tb.x - s.x, 0, s.x - (tb.x + tb.w));
      var ddy = Math.max(tb.y - s.y, 0, s.y - (tb.y + tb.h));
      return Math.hypot(ddx, ddy);
    }
    if (it.kind === 'ink') {
      var b2 = Infinity;
      for (var k = 1; k < it.pts.length; k++) {
        var d2 = distPointSeg(s, toScreen(it.pts[k - 1]), toScreen(it.pts[k]));
        if (d2 < b2) b2 = d2;
      }
      return b2;
    }
    return Infinity;
  }
  function hitObject(s, r, withPoly) {
    for (var i = scene.items.length - 1; i >= 0; i--) {
      var it = scene.items[i];
      if (it.kind !== 'segment' && it.kind !== 'line' && it.kind !== 'circle' && it.kind !== 'ellipse' && !(withPoly && it.kind === 'polygon')) continue;
      if (distToObjectPx(it, s) <= r) return it;
    }
    return null;
  }
  function hitCurve(s, r) {
    var best = null, bd = r;
    var wx = toWorld(s).x;
    for (var i = 0; i < scene.funcs.length; i++) {
      var f = scene.funcs[i];
      if (!f.show) continue;
      var y = curveValue(f, wx);
      if (!isFinite(y)) continue;
      var d = Math.abs(toScreenY(y) - s.y);
      if (d < bd) { bd = d; best = { fn: f, x: wx, y: y }; }
    }
    return best;
  }
  function hitShape(s, r) {
    var best = null, bd = r;
    for (var i = scene.items.length - 1; i >= 0; i--) {
      var it = scene.items[i];
      if (it.kind === 'point') continue;
      var d = distToObjectPx(it, s);
      if (d <= bd) { bd = d; best = it; }
    }
    return best;
  }
  function hitKind(s, r, kinds) {
    for (var i = scene.items.length - 1; i >= 0; i--) {
      var it = scene.items[i];
      if (kinds.indexOf(it.kind) < 0) continue;
      if (distToObjectPx(it, s) <= r) return it;
    }
    return null;
  }

  /* ============================== history & persistence ============================== */
  function cleanParams(f) {
    return f.params.map(function (p) {
      var o = { name: p.name, value: p.value, min: p.min, max: p.max, step: p.step };
      if (p.bind && p.bind.itemId) o.bind = { itemId: p.bind.itemId, kind: p.bind.kind };
      return o;
    });
  }
  function cleanSeq(f) {
    return {
      id: f.id, expr: f.expr, color: f.color, show: f.show, params: cleanParams(f),
      init: Array.isArray(f.init) ? f.init.slice() : [], lag: f.lag || 0
    };
  }
  function serializable() {
    return {
      items: scene.items,
      funcs: scene.funcs.map(function (f) { return { id: f.id, expr: f.expr, color: f.color, show: f.show, asym: !!f.asym, params: cleanParams(f) }; }),
      seqs: scene.seqs.map(function (f) { return cleanSeq(f); }),
      nextId: scene.nextId,
      view: { cx: view.cx, cy: view.cy, scale: view.scale }
    };
  }
  function snapshotStr() {
    return JSON.stringify({ items: scene.items, funcs: scene.funcs.map(function (f) { return { id: f.id, expr: f.expr, color: f.color, show: f.show, asym: !!f.asym, params: cleanParams(f) }; }), seqs: scene.seqs.map(function (f) { return cleanSeq(f); }), nextId: scene.nextId });
  }
  function pushHistory() {
    hist.push(snapshotStr());
    if (hist.length > 60) hist.shift();
    future = [];
    updateHistBtns();
  }
  function applySerialized(data) {
    scene.items = Array.isArray(data.items) ? data.items : [];
    scene.funcs = [];
    scene.seqs = [];
    scene.nextId = Number.isFinite(data.nextId) ? data.nextId : 1;
    (Array.isArray(data.funcs) ? data.funcs : []).forEach(function (f) {
      try { var c = compileExpr(f.expr, 'x'); scene.funcs.push({ id: f.id, expr: f.expr, color: f.color, show: f.show !== false, asym: !!f.asym, params: Array.isArray(f.params) ? f.params : c.params.map(function (k) { return { name: k, value: 1, min: -5, max: 5, step: 0.1 }; }), compiled: c }); } catch (_) { /* skip broken */ }
    });
    (Array.isArray(data.seqs) ? data.seqs : []).forEach(function (f) {
      try {
        var c = compileExpr(f.expr, 'n');
        var initArr = Array.isArray(f.init) ? f.init.slice() : [];
        var lag = Number.isFinite(f.lag) ? f.lag : 0;
        if (c.recursive) {
          if (!initArr.length) initArr = Array(Math.max(1, lag || maxSeqLag(c))).fill(1);
          if (!lag) lag = Math.max(1, maxSeqLag(c));
        }
        scene.seqs.push({ id: f.id, expr: f.expr, color: f.color, show: f.show !== false, params: Array.isArray(f.params) ? f.params : c.params.map(function (k) { return { name: k, value: 1, min: -5, max: 5, step: 0.1 }; }), compiled: c, init: initArr, lag: lag });
      } catch (_) { /* skip broken */ }
    });
    if (data.view && isFinite(data.view.cx) && isFinite(data.view.cy) && isFinite(data.view.scale)) {
      view.cx = data.view.cx; view.cy = data.view.cy; view.scale = clamp(data.view.scale, 14, 360);
    }
    selection = null; multiSel = []; pending.points = []; pending.objs = []; fx = null; objDrag = null; transformDrag = null; penChain = null; paramBindMode = null; reflectCleanup();
    stopParamAnims(true);
    if (limitDemo) closeSeqLimitDemo();
    computeAll();
    renderFnList(); renderSeqList(); renderConicList(); renderXformList(); renderParamStrip(); updateEmpty(); updateDelBtn(); updateHistBtns();
    if (analysis) refreshAnalysis(true);
    schedule();
  }
  function undo() {
    if (!hist.length) return;
    future.push(snapshotStr());
    applySerialized(JSON.parse(hist.pop()));
    updateHistBtns(); persist();
  }
  function redo() {
    if (!future.length) return;
    hist.push(snapshotStr());
    applySerialized(JSON.parse(future.pop()));
    updateHistBtns(); persist();
  }
  function updateHistBtns() {
    $('#undoBtn').disabled = !hist.length;
    $('#redoBtn').disabled = !future.length;
  }
  var saveTimer = 0;
  var saveTimer = 0;
  var SCENES_KEY = 'labfloat.mathboard.scenes.v1';
  var scenesDoc = { active: 's1', list: [{ id: 's1', name: '场景 1', data: null }] };
  var sceneMenuOpen = false;
  function findScene(id) { for (var i = 0; i < scenesDoc.list.length; i++) if (scenesDoc.list[i].id === id) return scenesDoc.list[i]; return null; }
  function sceneUid() { return 'sc' + Date.now().toString(36) + Math.floor(Math.random() * 900 + 100); }
  function saveActiveSceneData() {
    var sc = findScene(scenesDoc.active);
    if (sc) { try { sc.data = serializable(); } catch (_) {} }
  }
  function syncScenesToHost() {
    if (!(window.parent && window.parent !== window)) return;
    try { window.parent.postMessage({ source: 'mathboard', type: 'scenes-sync', data: JSON.stringify(scenesDoc) }, '*'); } catch (_) {}
  }
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { saveActiveSceneData(); localStorage.setItem(SCENES_KEY, JSON.stringify(scenesDoc)); } catch (_) {}
      syncScenesToHost();
    }, 140);
  }
  function applyBlankScene() {
    scene.items = []; scene.funcs = []; scene.seqs = []; scene.nextId = 1; scene.map = new Map();
    view.cx = 0; view.cy = 0; view.scale = 64;
    selection = null; multiSel = []; pending.points = []; pending.objs = []; pending.xf = null;
    fx = null; stroke = null; drag = null; pan = null; tap = null; textDrag = null; eraserStroke = null; penChain = null; reflectCleanup();
    hist = []; future = [];
    if (textEdit) cancelTextEditor();
    stopParamAnims(true);
    if (limitDemo) closeSeqLimitDemo();
    closeAnalysis();
    renderFnList(); renderSeqList(); renderConicList(); renderXformList(); renderParamStrip();
    updateEmpty(); updateDelBtn(); updateHistBtns();
    schedule();
  }
  function switchScene(id) {
    if (!id || id === scenesDoc.active) return;
    var sc = findScene(id); if (!sc) return;
    saveActiveSceneData();
    scenesDoc.active = id;
    hist = []; future = [];
    if (textEdit) cancelTextEditor();
    if (sc.data) applySerialized(sc.data); else applyBlankScene();
    renderSceneTabs(); updateHint(); updateDelBtn(); schedule(); persist();
  }
  function addScene(data, name) {
    saveActiveSceneData();
    var n = scenesDoc.list.length + 1;
    var sc = { id: sceneUid(), name: String(name || ('场景 ' + n)).slice(0, 12), data: data || null };
    scenesDoc.list.push(sc);
    scenesDoc.active = sc.id;
    hist = []; future = [];
    if (textEdit) cancelTextEditor();
    if (sc.data) applySerialized(sc.data); else applyBlankScene();
    renderSceneTabs(); updateHint(); schedule(); persist();
    return sc;
  }
  function deleteActiveScene() {
    if (scenesDoc.list.length <= 1) { toast('至少保留一个场景', 1300); return; }
    var idx = 0;
    for (var i = 0; i < scenesDoc.list.length; i++) if (scenesDoc.list[i].id === scenesDoc.active) { idx = i; break; }
    scenesDoc.list.splice(idx, 1);
    var next = scenesDoc.list[Math.max(0, idx - 1)];
    scenesDoc.active = next.id;
    hist = []; future = [];
    if (next.data) applySerialized(next.data); else applyBlankScene();
    renderSceneTabs(); updateHint(); schedule(); persist();
    toast('已删除当前场景', 1300);
  }
  function renameActiveScene(name) {
    var v = String(name || '').trim().slice(0, 12);
    var sc = findScene(scenesDoc.active);
    if (sc && v) { sc.name = v; saveActiveSceneData(); persist(); renderSceneTabs(); }
  }
  function renderSceneTabs() {
    var list = $('#sceneList'); if (!list) return;
    list.textContent = '';
    scenesDoc.list.forEach(function (sc) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'scene-tab' + (sc.id === scenesDoc.active ? ' active' : '');
      b.dataset.scene = sc.id; b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', sc.id === scenesDoc.active ? 'true' : 'false');
      b.textContent = sc.name; b.title = sc.name + '（点击切换）';
      b.addEventListener('click', function () { closeSceneMenu(); switchScene(sc.id); });
      list.appendChild(b);
    });
  }
  function closeSceneMenu() { if (!sceneMenuOpen) return; sceneMenuOpen = false; var m = $('#sceneMenu'); if (m) m.hidden = true; }
  function saveSceneFile() {
    saveActiveSceneData();
    var sc = findScene(scenesDoc.active);
    var payload = { format: 'labfloat-mathboard-scene', version: 1, name: (sc ? sc.name : '场景'), scene: serializable() };
    var content = JSON.stringify(payload);
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ source: 'mathboard', type: 'save-scene', name: payload.name, content: content }, '*');
      toast('正在保存场景文件…', 1200);
    } else {
      var blob = new Blob([content], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = payload.name + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      toast('已下载场景文件', 1300);
    }
  }
  function requestOpenSceneFile() {
    if (window.parent && window.parent !== window) window.parent.postMessage({ source: 'mathboard', type: 'open-scene' }, '*');
    else toast('请在 LabFloat 数学画板组件中打开场景文件', 1800);
  }
  function importSceneJson(content, fallbackName) {
    var obj = null;
    try { obj = JSON.parse(content); } catch (_) { toast('场景文件不是有效的 JSON', 1900); return false; }
    var data = null, name = String(fallbackName || '导入场景').replace(/\.json$/i, '');
    if (obj && obj.format === 'labfloat-mathboard-scene' && obj.scene) { data = obj.scene; name = String(obj.name || name).slice(0, 12); }
    else if (obj && (Array.isArray(obj.items) || Array.isArray(obj.funcs) || Array.isArray(obj.seqs))) { data = obj; }
    if (!data) { toast('不是可识别的数学画板场景文件', 1900); return false; }
    var sc = addScene(data, name);
    toast('已打开场景：' + sc.name, 1700);
    return true;
  }
  function mergeImportedScenes(jsonStr) {
    if (!jsonStr) return;
    var doc = null;
    try { doc = JSON.parse(jsonStr); } catch (_) { return; }
    if (!doc || !Array.isArray(doc.list) || !doc.list.length) return;
    var localHasData = false;
    scenesDoc.list.forEach(function (sc) {
      var d = sc.data;
      if (d && ((d.items && d.items.length) || (d.funcs && d.funcs.length) || (d.seqs && d.seqs.length))) localHasData = true;
    });
    var onlyBlank = scenesDoc.list.length === 1 && !localHasData;
    if (onlyBlank) {
      var first = null;
      doc.list.forEach(function (sc) { if (!first && sc && sc.id) first = sc; });
      if (first) {
        scenesDoc.list = doc.list.filter(function (sc) { return sc && sc.id; }).map(function (sc) { return { id: String(sc.id), name: String(sc.name || '场景').slice(0, 12), data: sc.data || null }; });
        scenesDoc.active = scenesDoc.list.some(function (x) { return x.id === doc.active; }) ? doc.active : scenesDoc.list[0].id;
        var cur = findScene(scenesDoc.active);
        hist = []; future = [];
        if (cur && cur.data) applySerialized(cur.data); else applyBlankScene();
        renderSceneTabs(); persist();
        return;
      }
    }
    var added = 0;
    doc.list.forEach(function (sc) {
      if (!sc || !sc.id || findScene(sc.id)) return;
      scenesDoc.list.push({ id: String(sc.id), name: String(sc.name || '场景').slice(0, 12), data: sc.data || null });
      added++;
    });
    if (added) { renderSceneTabs(); persist(); }
  }
  function loadScenes() {
    var doc = null;
    try { var raw = localStorage.getItem(SCENES_KEY); if (raw) doc = JSON.parse(raw); } catch (_) {}
    if (doc && Array.isArray(doc.list) && doc.list.length) {
      scenesDoc = {
        active: String(doc.active || doc.list[0].id),
        list: doc.list.filter(function (sc) { return sc && sc.id; }).map(function (sc) { return { id: String(sc.id), name: String(sc.name || '场景').slice(0, 12), data: sc.data || null }; })
      };
      if (!scenesDoc.list.length) scenesDoc.list = [{ id: 's1', name: '场景 1', data: null }];
      if (!findScene(scenesDoc.active)) scenesDoc.active = scenesDoc.list[0].id;
    } else {
      var legacy = null;
      try { var lr = localStorage.getItem(LS_KEY); if (lr) legacy = JSON.parse(lr); } catch (_) {}
      scenesDoc = { active: 's1', list: [{ id: 's1', name: '场景 1', data: legacy }] };
    }
    var cur = findScene(scenesDoc.active);
    if (cur && cur.data) applySerialized(cur.data); else applyBlankScene();
    renderSceneTabs();
    saveActiveSceneData(); // refresh active data in doc
    if (window.parent && window.parent !== window) {
      try { window.parent.postMessage({ source: 'mathboard', type: 'scenes-query' }, '*'); } catch (_) {}
    }
    syncScenesToHost();
  }

  /* ============================== rendering ============================== */
  function sizeCanvas() {
    var rect = stage.getBoundingClientRect();
    W = Math.max(10, Math.round(rect.width));
    H = Math.max(10, Math.round(rect.height));
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    schedule();
  }
  function schedule() {
    if (rafId) return;
    rafId = requestAnimationFrame(function () { rafId = 0; draw(); if (fx) schedule(); });
  }
  function niceStep(targetPx) {
    var raw = targetPx / view.scale;
    var p = Math.floor(Math.log(raw) / Math.LN10);
    var base = Math.pow(10, p);
    var m = raw / base;
    var f = m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10;
    return f * base;
  }
  function fmtTick(v, step) {
    if (Math.abs(v) < 1e-9) return '0';
    var d = clamp(Math.ceil(-Math.log(step) / Math.LN10), 0, 6);
    var s = v.toFixed(d);
    if (s.indexOf('.') >= 0) s = s.replace(/\.?0+$/, '');
    return s;
  }
  function drawGrid() {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    var b = worldBounds();
    var major = niceStep(72);
    var minor = major / 5;
    var i, k, x, y;
    if (minor * view.scale >= 8) {
      ctx.beginPath();
      for (k = Math.ceil(b.x0 / minor); k <= Math.floor(b.x1 / minor); k++) { x = Math.round(toScreenX(k * minor)) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, H); }
      for (k = Math.ceil(b.y0 / minor); k <= Math.floor(b.y1 / minor); k++) { y = Math.round(toScreenY(k * minor)) + 0.5; ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.strokeStyle = 'rgba(47, 107, 255, 0.055)'; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.beginPath();
    for (k = Math.ceil(b.x0 / major); k <= Math.floor(b.x1 / major); k++) { x = Math.round(toScreenX(k * major)) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (k = Math.ceil(b.y0 / major); k <= Math.floor(b.y1 / major); k++) { y = Math.round(toScreenY(k * major)) + 0.5; ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.strokeStyle = 'rgba(47, 107, 255, 0.10)'; ctx.lineWidth = 1; ctx.stroke();

    var ax = toScreenX(0), ay = toScreenY(0);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.58)'; ctx.lineWidth = lw(1.5);
    ctx.beginPath();
    if (ay > -1 && ay < H + 1) { ctx.moveTo(0, Math.round(ay) + 0.5); ctx.lineTo(W, Math.round(ay) + 0.5); }
    if (ax > -1 && ax < W + 1) { ctx.moveTo(Math.round(ax) + 0.5, 0); ctx.lineTo(Math.round(ax) + 0.5, H); }
    ctx.stroke();

    var lax = clamp(ax, 34, W - 10), lay = clamp(ay, 16, H - 10);
    ctx.font = fs(11) + 'px "Segoe UI", "Microsoft YaHei UI", sans-serif';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (k = Math.ceil(b.x0 / major); k <= Math.floor(b.x1 / major); k++) {
      if (k === 0) continue;
      var sx = toScreenX(k * major);
      if (sx < 14 || sx > W - 14) continue;
      ctx.fillText(fmtTick(k * major, major), sx, Math.min(lay + 5, H - 15));
    }
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (k = Math.ceil(b.y0 / major); k <= Math.floor(b.y1 / major); k++) {
      if (k === 0) continue;
      var sy = toScreenY(k * major);
      if (sy < 10 || sy > H - 10) continue;
      ctx.fillText(fmtTick(k * major, major), Math.max(lax - 6, 26), sy);
    }
    if (ax > 10 && ax < W - 10 && ay > 10 && ay < H - 10) {
      ctx.textAlign = 'right'; ctx.textBaseline = 'top';
      ctx.fillText('0', ax - 6, ay + 4);
    }
  }

  function evalScope(f) {
    var sc = {};
    for (var i = 0; i < f.params.length; i++) sc[f.params[i].name] = f.params[i].value;
    return sc;
  }
  function drawFunctionLine(f) {
    if (!f.show) return;
    var sc = evalScope(f);
    ctx.beginPath();
    var pen = false, prevY = null;
    for (var px = -2; px <= W + 2; px += 1) {
      var wx = (px - W / 2) / view.scale + view.cx;
      sc.x = wx;
      var y = f.compiled.evaluate(sc);
      if (!isFinite(y) || Math.abs(y) > 1e7) { pen = false; prevY = null; continue; }
      var sy = toScreenY(y), sxp = toScreenX(wx);
      var brk = pen && prevY !== null && Math.abs(sy - prevY) > Math.max(H * 1.5, 800);
      if (!pen || brk) { ctx.moveTo(sxp, sy); pen = true; } else { ctx.lineTo(sxp, sy); }
      prevY = sy;
    }
    ctx.strokeStyle = f.color; ctx.lineWidth = lw(2.7); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.stroke();
  }
  function drawPreviewCurve(pv) {
    if (!pv || !pv.compiled) return;
    var sc = {};
    for (var i = 0; i < pv.params.length; i++) sc[pv.params[i].name] = pv.params[i].value;
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(47, 107, 255, 0.55)';
    ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    var pen = false, prevY = null;
    for (var px = 0; px <= W; px += 2) {
      var wx = (px - W / 2) / view.scale + view.cx;
      sc.x = wx;
      var y = pv.compiled.evaluate(sc);
      if (!isFinite(y) || Math.abs(y) > 1e7) { pen = false; prevY = null; continue; }
      var sy = toScreenY(y);
      if (sy < -4000 || sy > H + 4000) { pen = false; prevY = null; continue; }
      var brk = pen && prevY !== null && Math.abs(sy - prevY) > Math.max(H * 1.5, 800);
      if (!pen || brk) ctx.moveTo(px, sy); else ctx.lineTo(px, sy);
      pen = true; prevY = sy;
    }
    ctx.stroke();
    ctx.restore();
  }
  function drawFunctionLabels() {
    if (!showCurveLabels) return;
    for (var i = 0; i < scene.funcs.length; i++) {
      var f = scene.funcs[i];
      if (!f.show) continue;
      var label = 'y = ' + f.expr;
      ctx.font = '700 ' + fs(12) + 'px "Segoe UI", "Microsoft YaHei UI", sans-serif';
      var tw = Math.ceil(ctx.measureText(label).width) + 14, th = Math.round(lw(22));
      var anchor = null;
      var fractions = [0.86, 0.72, 0.58, 0.44, 0.30, 0.16];
      for (var k = 0; k < fractions.length && !anchor; k++) {
        var px = clamp(W * fractions[k], tw + 8, Math.max(tw + 8, W - tw - 8));
        var wx = (px - W / 2) / view.scale + view.cx;
        var wy = curveValue(f, wx);
        if (!isFinite(wy)) continue;
        var sy = toScreenY(wy);
        if (sy > 64 && sy < Math.max(80, H - 150)) anchor = { x: px, y: sy };
      }
      if (!anchor) continue;
      var bx = clamp(anchor.x, 6, Math.max(6, W - tw - 6));
      var by = clamp(anchor.y - th - 8, 56, Math.max(56, H - th - 150));
      rrect(ctx, bx, by, tw, th, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
      ctx.strokeStyle = rgba(f.color, 0.42); ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = f.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + tw / 2, by + th / 2 + 0.5);
      ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    }
  }
  function computeSeqTerms(f, nMax) {
    var out = [NaN];
    var sc = evalScope(f);
    var init = Array.isArray(f.init) ? f.init : [];
    var rec = !!(f.compiled && f.compiled.recursive);
    for (var n = 1; n <= nMax; n++) {
      var y;
      if (n <= init.length) y = Number(init[n - 1]);
      else if (rec) {
        sc.n = n; sc._terms = out;
        try { y = f.compiled.evaluate(sc); } catch (_) { y = NaN; }
      } else {
        sc.n = n;
        try { y = f.compiled.evaluate(sc); } catch (_) { y = NaN; }
      }
      if (!isFinite(y)) y = NaN;
      out.push(y);
    }
    return out;
  }
  function seqLimitFromTerms(terms, N) {
    var t = terms[N], prev = terms[N - 1], b = terms[N / 2], a = terms[N / 4];
    if (!isFinite(t) || !isFinite(prev) || !isFinite(b) || !isFinite(a)) return null;
    var tol = 0.02 * Math.max(1, Math.abs(t));
    if (Math.abs(t - prev) > tol) return null;
    var d1 = t - b, d0 = b - a;
    var L;
    if (Math.abs(d1) <= 1e-12) L = t;
    else if (isFinite(d0) && Math.abs(d0) >= 1e-12 && d1 / d0 > 0.05 && d1 / d0 < 0.97) {
      var rp = d1 / d0;
      L = t + d1 * rp / (1 - rp);
    } else if (isFinite(d0) && Math.abs(d0) >= 1e-12 && d1 / d0 < -0.05 && d1 / d0 > -0.97) L = t;
    else if (Math.abs(d1) <= tol) L = t;
    else return null;
    if (!isFinite(L)) return null;
    if (Math.abs(L - t) > 0.2 * Math.max(1, Math.abs(t))) return null;
    return L;
  }
  function drawSeqLimit(f, L) {
    var sy = toScreenY(L);
    if (sy < -20 || sy > H + 20) return;
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = rgba(f.color, 0.62); ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(W, sy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '600 11.5px "Segoe UI", "Microsoft YaHei UI", sans-serif';
    var label = 'aₙ → ' + fnum(L);
    var tw = Math.ceil(ctx.measureText(label).width) + 14, bh = 20;
    var bx = Math.max(8, W - tw - 12), by = sy - bh - 6;
    if (by < 6) by = sy + 6;
    var rr = 7, x = bx, y = by, w = tw, h = bh;
    ctx.beginPath();
    ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y); ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
    ctx.strokeStyle = rgba(f.color, 0.45); ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = f.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + tw / 2, by + bh / 2 + 0.5);
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }
  function drawSequence(f) {
    if (!f.show) return;
    var b = worldBounds();
    var n0 = Math.max(1, Math.ceil(b.x0)), n1 = Math.min(600, Math.floor(b.x1));
    var terms = computeSeqTerms(f, 600);
    if (n1 >= n0 && n1 - n0 <= 400) {
      for (var n = n0; n <= n1; n++) {
        var y = terms[n];
        if (!isFinite(y) || Math.abs(y) > 1e7) continue;
        var sy = toScreenY(y), sx = toScreenX(n);
        if (sy < -20 || sy > H + 20) continue;
        ctx.beginPath();
        ctx.arc(sx, sy, lw(4.2), 0, Math.PI * 2);
        ctx.fillStyle = f.color; ctx.fill();
        ctx.lineWidth = 1.3; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      }
    }
    var lim = seqLimitFromTerms(terms, 600);
    if (lim !== null) drawSeqLimit(f, lim);
  }

  function traceSeg(a, b) {
    var sa = toScreen(a), sb = toScreen(b);
    ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y);
  }
  function clipLineScreen(g) {
    var p0 = toScreen(g.a);
    var dx = g.d.x * view.scale, dy = -g.d.y * view.scale;
    var tmin = -1e12, tmax = 1e12;
    function clipAxis(p, q, mn, mx) {
      if (Math.abs(q) < 1e-9) return p >= mn && p <= mx;
      var t1 = (mn - p) / q, t2 = (mx - p) / q;
      if (t1 > t2) { var t = t1; t1 = t2; t2 = t; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      return tmin <= tmax;
    }
    if (!clipAxis(p0.x, dx, -2, W + 2)) return null;
    if (!clipAxis(p0.y, dy, -2, H + 2)) return null;
    return [p0.x + tmin * dx, p0.y + tmin * dy, p0.x + tmax * dx, p0.y + tmax * dy];
  }
  function traceLine(g) {
    var c = clipLineScreen(g);
    if (!c) return false;
    ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[2], c[3]);
    return true;
  }
  function traceCircle(c) {
    var cs = toScreen(c.c), rp = c.r * view.scale;
    ctx.beginPath(); ctx.arc(cs.x, cs.y, rp, 0, Math.PI * 2);
  }
  function traceEllipse(g) {
    var cs = toScreen(g.c);
    ctx.beginPath();
    ctx.ellipse(cs.x, cs.y, g.a * view.scale, g.b * view.scale, -g.angle, 0, Math.PI * 2);
  }
  function tracePoly(pts) {
    var sp = [];
    for (var i = 0; i < pts.length; i++) { var p = ptOf(pts[i]); if (!p) return false; sp.push(toScreen(p)); }
    if (sp.length < 3) return false;
    ctx.beginPath(); ctx.moveTo(sp[0].x, sp[0].y);
    for (var k = 1; k < sp.length; k++) ctx.lineTo(sp[k].x, sp[k].y);
    ctx.closePath(); return true;
  }
  function pointLabelMap() {
    var map = {}, idx = 0;                /* OPT_B4_DONE */
    for (var i = 0; i < scene.items.length; i++) {
      var it = scene.items[i];
      if (it.kind !== 'point' || !isFinite(it.x) || !isFinite(it.y)) continue;
      if (!curvePointVisible(it)) continue;
      map[it.id] = it.label ? String(it.label) : (idx < 26 ? String.fromCharCode(65 + idx) : ('P' + (idx + 1)));
      idx++;
    }
    return map;
  }
  function drawPointLabel(sp, name) {
    var fsz = fs(12), off = projectorMode ? 12 : 9;
    ctx.font = '700 ' + fsz + 'px "Segoe UI", "Microsoft YaHei UI", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = lw(3); ctx.strokeStyle = 'rgba(255,255,255,0.94)';
    ctx.strokeText(name, sp.x + off, sp.y - off);
    ctx.fillStyle = '#1e293b';
    ctx.fillText(name, sp.x + off, sp.y - off);
  }
  function drawTextItem(it, sel) {
    var b = textBox(it);
    var color = it.color || ACCENT;
    if (sel) {
      ctx.fillStyle = rgba(color, 0.08); ctx.fillRect(b.x - 6, b.y - 4, b.w + 12, b.h + 8);
      ctx.strokeStyle = rgba(color, 0.35); ctx.lineWidth = lw(1.4); ctx.strokeRect(b.x - 6, b.y - 4, b.w + 12, b.h + 8);
    }
    ctx.font = '700 ' + textFontSize(it) + 'px "Microsoft YaHei UI", "Segoe UI", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
    ctx.lineWidth = lw(3.6); ctx.strokeStyle = 'rgba(255,255,255,0.94)';
    ctx.strokeText(String(it.text || ''), b.x, b.y);
    ctx.fillStyle = color;
    ctx.fillText(String(it.text || ''), b.x, b.y);
  }
  function drawAngleItem(it, sel) {
    var g = angleGeom(it); if (!g) return;
    var color = it.color || ACCENT;
    var sv = toScreen(g.B), R = lw(30);
    var s1 = { x: g.u1.x, y: -g.u1.y }, s2 = { x: g.u2.x, y: -g.u2.y };
    var right = Math.abs(g.ang - Math.PI / 2) < 0.035;
    function traceAngle() {
      ctx.beginPath();
      if (right) {
        var p1 = { x: sv.x + s1.x * R, y: sv.y + s1.y * R };
        var p2 = { x: p1.x + s2.x * R, y: p1.y + s2.y * R };
        var p3 = { x: sv.x + s2.x * R, y: sv.y + s2.y * R };
        ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y);
      } else {
        var a1 = Math.atan2(s1.y, s1.x), a2 = Math.atan2(s2.y, s2.x);
        var dif = a2 - a1;
        while (dif > Math.PI) dif -= Math.PI * 2;
        while (dif < -Math.PI) dif += Math.PI * 2;
        ctx.arc(sv.x, sv.y, R, a1, a1 + dif, dif < 0);
      }
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (sel) { traceAngle(); ctx.strokeStyle = rgba(color, 0.22); ctx.lineWidth = lw(9); ctx.stroke(); }
    traceAngle(); ctx.strokeStyle = color; ctx.lineWidth = lw(2.4); ctx.stroke();
    var deg = Math.round(g.ang * 1800 / Math.PI) / 10;
    var text = right ? '90°' : (deg + '°');
    var bx = s1.x + s2.x, by = s1.y + s2.y, bl = Math.hypot(bx, by);
    if (bl < 0.15) { bx = -s1.y; by = s1.x; bl = 1; }
    bx /= bl; by /= bl;
    var lx = sv.x + bx * (R + 18), ly = sv.y + by * (R + 18);
    drawBadge(text, lx, ly + 11, color, false);
  }
  function drawRelMarks(it, ax, ay, bx, by, color) {
    var mk = it.marks; if (!mk) return;
    var dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
    if (L < 26) return;
    var ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    ctx.strokeStyle = color; ctx.lineWidth = lw(2.2); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (mk.tick > 0) {
      var cnt = Math.min(3, mk.tick), cx = ax + dx * 0.5, cy = ay + dy * 0.5;
      for (var n = 0; n < cnt; n++) {
        var off = (n - (cnt - 1) / 2) * 6.5;
        var px = cx + ux * off, py = cy + uy * off;
        ctx.beginPath(); ctx.moveTo(px - nx * 8, py - ny * 8); ctx.lineTo(px + nx * 8, py + ny * 8); ctx.stroke();
      }
    }
    if (mk.arrow > 0) {
      var cnt2 = Math.min(2, mk.arrow), fr = cnt2 === 1 ? [0.5] : [0.42, 0.58];
      for (var k = 0; k < fr.length; k++) {
        var cx2 = ax + dx * fr[k], cy2 = ay + dy * fr[k];
        ctx.beginPath();
        ctx.moveTo(cx2 - ux * 5 + nx * 5, cy2 - uy * 5 + ny * 5);
        ctx.lineTo(cx2 + ux * 5, cy2 + uy * 5);
        ctx.lineTo(cx2 - ux * 5 - nx * 5, cy2 - uy * 5 - ny * 5);
        ctx.stroke();
      }
    }
  }
  function dashFor(item) {
    if (item && item.dash) ctx.setLineDash([lw(8), lw(6)]);
    else ctx.setLineDash([]);
  }
  function drawItems() {
    var i, it;
    var labelMap = showLabels ? pointLabelMap() : null;
    for (i = 0; i < scene.items.length; i++) {
      it = scene.items[i];
      if (it.kind === 'point' || it.kind === 'ink') continue;
      if (fx && fx.id === it.id) continue;
      var sel = isSelected(it.id);
      var color = it.color || ACCENT;
      if (it.kind === 'text') { drawTextItem(it, sel); continue; }
      if (it.kind === 'angle') { drawAngleItem(it, sel); continue; }
      if (it.kind === 'locus') {
        if (!it.pts || it.pts.length < 2) continue;
        ctx.beginPath();
        var ls0 = toScreen(it.pts[0]);
        ctx.moveTo(ls0.x, ls0.y);
        for (var lk = 1; lk < it.pts.length; lk++) { var lsp = toScreen(it.pts[lk]); ctx.lineTo(lsp.x, lsp.y); }
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        if (sel) { ctx.strokeStyle = rgba(color, 0.2); ctx.lineWidth = 10; ctx.stroke(); }
        ctx.strokeStyle = rgba(color, 0.86); ctx.lineWidth = it.lw ? lw(it.lw) : (sel ? 3.2 : 2.4); ctx.stroke();
        continue;
      }
      if (it.kind === 'conic') {
        var conicBrs = conicBranches(it);
        if (!conicBrs) continue;
        for (var cb = 0; cb < conicBrs.length; cb++) {
          var cbr = conicBrs[cb];
          if (cbr.length < 2) continue;
          ctx.beginPath();
          var cs0 = toScreen(cbr[0]); ctx.moveTo(cs0.x, cs0.y);
          for (var ck = 1; ck < cbr.length; ck++) { var csp = toScreen(cbr[ck]); ctx.lineTo(csp.x, csp.y); }
          ctx.lineJoin = 'round'; ctx.lineCap = 'round';
          if (sel) { ctx.strokeStyle = rgba(color, 0.2); ctx.lineWidth = 10; ctx.stroke(); }
          dashFor(it);
          ctx.strokeStyle = color; ctx.lineWidth = it.lw ? lw(it.lw) : lw(2.8); ctx.stroke();
          ctx.setLineDash([]);
        }
        if (conicKindOf(Number(it.e) || 1) === 'hyperbola') {
          var gA = conicGeom(it);
          if (gA) {
            var eA2 = gA.e * gA.e, cA2 = gA.p / (1 - eA2), mA = Math.sqrt(eA2 - 1);
            var cwA = conicLocal(gA, cA2, 0);
            ctx.save(); ctx.setLineDash([6, 5]); ctx.strokeStyle = rgba(color, 0.5); ctx.lineWidth = lw(1.5);
            for (var sgnA = -1; sgnA <= 1; sgnA += 2) {
              var dA = { a: cwA, d: { x: gA.nx + sgnA * mA * gA.tx, y: gA.ny + sgnA * mA * gA.ty } };
              if (traceLine(dA)) ctx.stroke();
            }
            ctx.restore();
          }
        }
        continue;
      }
      if (it.kind === 'tangent') {
        var tgI = tangentGeom(it); if (!tgI) continue;
        var tgLine = { a: { x: tgI.x, y: tgI.y }, d: { x: 1, y: tgI.k } };
        ctx.save(); ctx.lineDashOffset = 0; ctx.setLineDash([lw(7), lw(5)]);
        if (sel && traceLine(tgLine)) { ctx.strokeStyle = 'rgba(14, 159, 166, 0.22)'; ctx.lineWidth = 10; ctx.stroke(); }
        if (traceLine(tgLine)) { ctx.strokeStyle = it.color || '#0e9fa6'; ctx.lineWidth = lw(2.2); ctx.stroke(); }
        ctx.restore();
        var tgSp = toScreen({ x: tgI.x, y: tgI.y });
        drawBadge('切线 k = ' + fnum(Math.round(tgI.k * 1000) / 1000), clamp(tgSp.x, 70, W - 70), clamp(tgSp.y - 14, 28, H - 8), it.color || '#0e9fa6', false);
        continue;
      }
      if (it.kind === 'circle') {
        var cg = circleGeom(it); if (!cg) continue;
        traceCircle(cg);
        if (it.fill !== 0) { ctx.fillStyle = rgba(color, it.fill === 1 ? 0.14 : 0.035); ctx.fill(); }
        if (sel) { ctx.strokeStyle = rgba(color, 0.22); ctx.lineWidth = 10; ctx.stroke(); }
        dashFor(it);
        ctx.strokeStyle = color; ctx.lineWidth = it.lw ? lw(it.lw) : lw(3); ctx.stroke();
        ctx.setLineDash([]);
      } else if (it.kind === 'ellipse') {
        var eg = ellipseGeom(it); if (!eg) continue;
        traceEllipse(eg);
        if (it.fill !== 0) { ctx.fillStyle = rgba(color, it.fill === 1 ? 0.14 : 0.035); ctx.fill(); }
        if (sel) { ctx.strokeStyle = rgba(color, 0.22); ctx.lineWidth = 10; ctx.stroke(); }
        dashFor(it);
        ctx.strokeStyle = color; ctx.lineWidth = it.lw ? lw(it.lw) : lw(3); ctx.stroke();
        ctx.setLineDash([]);
      } else if (it.kind === 'segment') {
        var a = ptOf(it.p1), b = ptOf(it.p2); if (!a || !b) continue;
        traceSeg(a, b);
        if (sel) { ctx.strokeStyle = rgba(color, 0.22); ctx.lineWidth = 10; ctx.stroke(); }
        dashFor(it);
        ctx.strokeStyle = color; ctx.lineWidth = it.lw ? lw(it.lw) : lw(3); ctx.lineCap = 'round'; ctx.stroke();
        ctx.setLineDash([]);
        var saM = toScreen(a), sbM = toScreen(b);
        drawRelMarks(it, saM.x, saM.y, sbM.x, sbM.y, color);
      } else if (it.kind === 'line') {
        var g = lineGeom(it); if (!g) continue;
        if (sel) { if (traceLine(g)) { ctx.strokeStyle = rgba(color, 0.22); ctx.lineWidth = 10; ctx.stroke(); } }
        dashFor(it);
        if (traceLine(g)) { ctx.strokeStyle = color; ctx.lineWidth = it.lw ? lw(it.lw) : lw(2.8); ctx.stroke(); }
        ctx.setLineDash([]);
        var clM = clipLineScreen(g);
        if (clM) drawRelMarks(it, clM[0], clM[1], clM[2], clM[3], color);
      } else if (it.kind === 'polygon') {
        if (!tracePoly(it.pts)) continue;
        if (it.fill !== 0) { ctx.fillStyle = rgba(color, it.fill === 1 ? 0.18 : 0.075); ctx.fill(); }
        if (sel) { ctx.strokeStyle = rgba(color, 0.22); ctx.lineWidth = 10; ctx.lineJoin = 'round'; ctx.stroke(); }
        dashFor(it);
        ctx.strokeStyle = color; ctx.lineWidth = it.lw ? lw(it.lw) : lw(2.8); ctx.lineJoin = 'round'; ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    for (i = 0; i < scene.items.length; i++) {
      it = scene.items[i];
      if (it.kind !== 'ink') continue;
      if (fx && fx.id === it.id) continue;
      var pts = it.pts; if (!pts || pts.length < 2) continue;
      ctx.beginPath();
      var s0 = toScreen(pts[0]); ctx.moveTo(s0.x, s0.y);
      for (var k = 1; k < pts.length; k++) { var sp = toScreen(pts[k]); ctx.lineTo(sp.x, sp.y); }
      if (isSelected(it.id)) { ctx.strokeStyle = rgba(ACCENT, 0.2); ctx.lineWidth = 9; ctx.stroke(); }
      dashFor(it);
      ctx.strokeStyle = it.color || INK; ctx.lineWidth = lw(it.lw || 2.4); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
      ctx.setLineDash([]);
    }
    for (i = 0; i < scene.items.length; i++) {
      it = scene.items[i];
      if (it.kind !== 'point' || !isFinite(it.x) || !isFinite(it.y)) continue;
      if (!curvePointVisible(it)) continue;
      var sp2 = toScreen(it);
      var color2 = it.color || ACCENT;
      var ps = it.psize || 1;
      if (isSelected(it.id)) {
        ctx.beginPath(); ctx.arc(sp2.x, sp2.y, lw(12) * Math.max(1, ps - 0.3), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(47, 107, 255, 0.18)'; ctx.fill();
      }
      ctx.beginPath(); ctx.arc(sp2.x, sp2.y, (it.dep ? lw(4.8) : lw(5.4)) * ps, 0, Math.PI * 2);
      if (it.dep) {
        ctx.fillStyle = color2; ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff'; ctx.fill();
        ctx.lineWidth = 2.4; ctx.strokeStyle = color2; ctx.stroke();
      }
      if (it.lock) {
        var lr = lw(9) * Math.max(1, ps - 0.2);
        ctx.save(); ctx.strokeStyle = '#c17f00'; ctx.lineWidth = lw(1.6);
        ctx.strokeRect(sp2.x - lr, sp2.y - lr, lr * 2, lr * 2); ctx.restore();
      }
      if (labelMap && labelMap[it.id]) drawPointLabel(sp2, labelMap[it.id]);
    }
  }
  /* ============================== measurement badges ============================== */
  function measureText(it) {
    if (!it) return '';
    if (it.kind === 'point') {
      if (!isFinite(it.x) || !isFinite(it.y)) return '';
      return '(' + fnum(it.x) + ', ' + fnum(it.y) + ')';
    }
    if (it.kind === 'segment') {
      var a = ptOf(it.p1), b = ptOf(it.p2);
      return a && b ? '长度 ' + fnum(dist(a, b)) : '';
    }
    if (it.kind === 'circle') {
      var cg = circleGeom(it);
      return cg ? 'r = ' + fnum(cg.r) : '';
    }
    if (it.kind === 'ellipse') {
      var eg = ellipseGeom(it);
      return eg ? 'a = ' + fnum(eg.a) + ', b = ' + fnum(eg.b) : '';
    }
    if (it.kind === 'conic') {
      var cgx = conicGeom(it);
      return cgx ? conicTypeName(cgx.e) + ' · e = ' + fnum(cgx.e) : '';
    }
    if (it.kind === 'polygon') {
      var n = it.pts.length;
      if (n < 3) return '';
      var area = 0, perim = 0;
      for (var i = 0; i < n; i++) {
        var p1 = ptOf(it.pts[i]), p2 = ptOf(it.pts[(i + 1) % n]);
        if (!p1 || !p2) return '';
        area += p1.x * p2.y - p2.x * p1.y;
        perim += dist(p1, p2);
      }
      return '面积 ' + fnum(Math.abs(area) / 2) + ' · 周长 ' + fnum(perim);
    }
    return '';
  }
  function measureAnchor(it) {
    if (it.kind === 'point') { var sp = toScreen(it); return { x: sp.x + 13, y: sp.y - 24, left: true }; }
    if (it.kind === 'segment') {
      var a = ptOf(it.p1), b = ptOf(it.p2); if (!a || !b) return null;
      var sa = toScreen(a), sb = toScreen(b);
      return { x: (sa.x + sb.x) / 2, y: (sa.y + sb.y) / 2 - 15 };
    }
    if (it.kind === 'circle') {
      var cg = circleGeom(it); if (!cg) return null;
      var sc = toScreen(cg.c);
      return { x: sc.x, y: sc.y - cg.r * view.scale - 12 };
    }
    if (it.kind === 'ellipse') {
      var eg = ellipseGeom(it); if (!eg) return null;
      var esc = toScreen(eg.c);
      var eTop = eg.c.y + Math.hypot(eg.a * eg.uy, eg.b * eg.ux);
      return { x: esc.x, y: toScreenY(eTop) - 12 };
    }
    if (it.kind === 'conic') {
      var cgy = conicGeom(it); if (!cgy) return null;
      var cw = conicVertexWorld(cgy), cws = toScreen(cw);
      return { x: cws.x, y: cws.y - 16 };
    }
    if (it.kind === 'polygon') {
      var sx = 0, sy = 0, n = 0;
      for (var i = 0; i < it.pts.length; i++) { var p = ptOf(it.pts[i]); if (!p) continue; var s = toScreen(p); sx += s.x; sy += s.y; n++; }
      return n ? { x: sx / n, y: sy / n } : null;
    }
    return null;
  }
  function drawBadge(text, ax, ay, color, alignLeft) {
    ctx.font = '600 ' + fs(11.5) + 'px "Segoe UI", "Microsoft YaHei UI", sans-serif';
    var bw = Math.ceil(ctx.measureText(text).width) + 14, bh = Math.round(lw(22));
    var x = alignLeft ? ax : ax - bw / 2;
    var y = ay - bh;
    x = clamp(x, 6, Math.max(6, W - bw - 6));
    y = clamp(y, 6, Math.max(6, H - bh - 6));
    var r = 7;
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + bw - r, y); ctx.quadraticCurveTo(x + bw, y, x + bw, y + r);
    ctx.lineTo(x + bw, y + bh - r); ctx.quadraticCurveTo(x + bw, y + bh, x + bw - r, y + bh);
    ctx.lineTo(x + r, y + bh); ctx.quadraticCurveTo(x, y + bh, x, y + bh - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = rgba(color || ACCENT, 0.42); ctx.stroke();
    ctx.fillStyle = '#1e293b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x + bw / 2, y + bh / 2 + 0.5);
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }
  function drawMeasures() {
    for (var i = 0; i < scene.items.length; i++) {
      var it = scene.items[i];
      if (it.kind === 'ink' || it.kind === 'line') continue;
      var sel = isSelected(it.id);
      if (!sel) {
        if (it.kind === 'point') { if (!showCoords) continue; }
        else if (!showMeasures) continue;
      }
      if (fx && fx.id === it.id) continue;
      if (!curvePointVisible(it)) continue;
      var text = measureText(it);
      if (!text) continue;
      var an = measureAnchor(it);
      if (!an) continue;
      drawBadge(text, an.x, an.y, it.color || ACCENT, !!an.left);
    }
  }
  function collectDriveCandidates(id, out, seen) {
    if (!id || seen[id]) return;
    seen[id] = true;
    var it = getItem(id);
    if (!it) return;
    if (it.kind === 'point' && (it.dep === 'glider' || it.dep === 'curve')) { out.push(it.id); return; }
    var refs = refsOf(it);
    for (var i = 0; i < refs.length; i++) collectDriveCandidates(refs[i], out, seen);
  }
  function locusDriversFor(pointId) {
    var p = getItem(pointId);
    if (!p || p.kind !== 'point' || p.dep === 'glider' || p.dep === 'curve' || !p.dep) return [];
    var out = [], seen = {};
    var refs = refsOf(p);
    for (var i = 0; i < refs.length; i++) collectDriveCandidates(refs[i], out, seen);
    return out;
  }
  function createLocusAuto(pointId, driverId) {
    pushHistory();
    var loc = addItem({ kind: 'locus', point: pointId, driver: driverId, color: ACCENT, pts: [] });
    selection = loc.id; multiSel = [];
    finishTool(loc.id);
    toast('已自动识别驱动点并生成轨迹：拖动驱动点即可查看路径', 1900);
  }
  function polygonAction(poly, mode) {
    var ids = poly.pts.slice();
    var n = ids.length; if (n < 3) return;
    pushHistory();
    if (mode === 'mid' || mode === 'median') {
      var mids = [];
      for (var i = 0; i < n; i++) mids.push(addItem({ kind: 'point', dep: 'mid', a: ids[i], b: ids[(i + 1) % n], color: ACCENT }));
      computeAll();
      if (mode === 'median') {
        for (var j = 0; j < n; j++) addItem({ kind: 'segment', p1: ids[j], p2: mids[(j + 1) % n].id, color: ACCENT });
      }
      afterChange();
      toast(mode === 'mid' ? '已生成 ' + n + ' 个边的中点' : '已生成 ' + n + ' 条中线（顶点 → 对边中点）', 1700);
      return;
    }
    if (mode === 'angles' || mode === 'annotate') {
      for (var k = 0; k < n; k++) addItem({ kind: 'angle', a: ids[(k + n - 1) % n], b: ids[k], c: ids[(k + 1) % n], color: ACCENT });
      if (mode === 'annotate') {
        showMeasures = true;
        var mb = $('#measureBtn'); if (mb) mb.classList.add('on');
        try { localStorage.setItem(MEASURE_KEY, '1'); } catch (_) {}
      }
      afterChange();
      toast(mode === 'annotate' ? '已标注边长、面积与内角（数值随拖动实时更新）' : '已标注 ' + n + ' 个内角', 1800);
    }
  }
  function contextActions(ids) {
    var acts = [];
    var items = ids.map(getItem).filter(Boolean);
    if (!items.length) return acts;
    function addP(label, title, run, on) { acts.push({ label: label, title: title || label, run: run, on: !!on }); }
    var allPoints = items.every(function (it) { return it.kind === 'point'; });
    if (allPoints) {
      if (items.length === 2) {
        var q1 = items[0].id, q2 = items[1].id;
        addP('线段', '连接成线段', function () { pushHistory(); var sg = addItem({ kind: 'segment', p1: q1, p2: q2, color: ACCENT }); selection = sg.id; multiSel = []; afterChange(); });
        addP('直线', '过两点作直线', function () { pushHistory(); var ln = addItem({ kind: 'line', def: { type: '2p', p1: q1, p2: q2 }, color: ACCENT }); selection = ln.id; multiSel = []; afterChange(); });
        addP('中点', '取两点中点', function () { pushHistory(); var md = addItem({ kind: 'point', dep: 'mid', a: q1, b: q2, color: ACCENT }); computeAll(); selection = md.id; multiSel = []; afterChange(); });
      } else if (items.length === 3) {
        var a3 = items[0].id, b3 = items[1].id, c3 = items[2].id;
        addP('角度', '标记三点形成的角（中间为顶点）', function () { pushHistory(); var an = addItem({ kind: 'angle', a: a3, b: b3, c: c3, color: ACCENT }); selection = an.id; multiSel = []; afterChange(); inAutoAngleToast(an); });
      } else if (items.length === 1) {
        var pt = items[0];
        if (pt.dep && pt.dep !== 'glider' && pt.dep !== 'curve') {
          var drv = locusDriversFor(pt.id);
          if (drv.length) addP('轨迹', '自动用依赖树中的可滑动点生成轨迹', function () { createLocusAuto(pt.id, drv[0]); });
        }
        if (!pt.dep || pt.dep === 'glider' || pt.dep === 'curve') {
          addP(traced[pt.id] ? '清除追踪' : '追踪', '拖动该点时留下运动痕迹', function () {
            if (traced[pt.id]) { delete traced[pt.id]; delete traces[pt.id]; toast('已清除追踪痕迹', 1200); }
            else { traced[pt.id] = true; traces[pt.id] = []; toast('已开启追踪：拖动该点留下痕迹', 1500); }
            updatePalette(); schedule();
          }, !!traced[pt.id]);
        }
        if (pt.dep === 'glider' || pt.dep === 'curve') {
          addP(pointAnims[pt.id] ? '停止动画' : '动画', '让点沿所在路径匀速运动', function () { togglePointAnim(pt.id); }, !!pointAnims[pt.id]);
        }
        if (pt.dep === 'curve') {
          var hasTan = false;
          for (var ti2 = 0; ti2 < scene.items.length; ti2++) if (scene.items[ti2].kind === 'tangent' && scene.items[ti2].point === pt.id) { hasTan = true; break; }
          addP(hasTan ? '去切线' : '作切线', '过该曲线点作切线（随点与参数实时更新）', function () {
            pushHistory();
            if (hasTan) { scene.items = scene.items.filter(function (x) { return !(x.kind === 'tangent' && x.point === pt.id); }); rebuildMap(); }
            else addItem({ kind: 'tangent', point: pt.id, color: '#0e9fa6' });
            afterChange();
          }, hasTan);
          addP('限定区间', '把动点限制在 x 区间 [a, b] 内（拖动与动画不越界）', function () {
            var curDom = pt.dom && pt.dom.length === 2 ? (pt.dom[0] + ',' + pt.dom[1]) : '';
            var sp0 = toScreen(pt);
            openMiniInput({ x: sp0.x - 46, y: sp0.y + 24 }, 'x 区间 a,b（如 -2,3；留空取消）', curDom, function (val) {
              var txt = String(val || '').trim();
              pushHistory();
              if (!txt) { delete pt.dom; toast('已取消区间限定', 1300); }
              else {
                var mm = txt.replace(/，/g, ',').replace(/[\[\]（）()]/g, '').split(/[,\s]+/).filter(function (q) { return q !== ''; });
                var da = Number(mm[0]), db = Number(mm[1]);
                if (!isFinite(da) || !isFinite(db) || da === db) { hist.pop(); toast('区间格式：a,b（两个不同数字），如 -2,3', 1900); return; }
                if (da > db) { var sw = da; da = db; db = sw; }
                pt.dom = [da, db];
                pt.x = clamp(pt.x, da, db);
                if (pointAnims[pt.id]) pointAnims[pt.id].range = [da, db];
                toast('已限定动点 x ∈ [' + fnum(da) + ', ' + fnum(db) + ']', 1700);
              }
              afterChange();
            });
          }, !!(pt.dom && pt.dom.length === 2));
        }
        addP(pt.lock ? '解锁' : '锁定', pt.lock ? '解除锁定，可再次拖动' : '锁定后不能拖动（防止误碰），仍可选中与参与联动', function () {
          pushHistory();
          if (pt.lock) delete pt.lock; else pt.lock = true;
          afterChange();
        }, !!pt.lock);
      }
      return acts;
    }
    if (items.length === 1) {
      var it = items[0];
      if (it.kind === 'segment') {
        addP('中点', '取线段中点', function () { pushHistory(); var md = addItem({ kind: 'point', dep: 'mid', a: it.p1, b: it.p2, color: ACCENT }); computeAll(); selection = md.id; multiSel = []; afterChange(); });
        addP('垂线', '已选线段，再点一个点作垂线', function () { setTool('perp'); pending.objs = [it.id]; updateHint(); schedule(); toast('已选线段 · 再点一个点作垂线', 1400); });
        addP('平行线', '已选线段，再点一个点作平行线', function () { setTool('para'); pending.objs = [it.id]; updateHint(); schedule(); toast('已选线段 · 再点一个点作平行线', 1400); });
        addP((it.marks && it.marks.tick) ? '取消等长' : '等长标记', '给线段添加 / 取消等长短横', function () {
          pushHistory(); it.marks = it.marks || {}; var nx = ((it.marks.tick || 0) + 1) % 3;
          if (nx) it.marks.tick = nx; else delete it.marks.tick;
          afterChange();
        }, !!(it.marks && it.marks.tick));
      } else if (it.kind === 'line') {
        addP('垂线', '已选直线，再点一个点作垂线', function () { setTool('perp'); pending.objs = [it.id]; updateHint(); schedule(); toast('已选直线 · 再点一个点作垂线', 1400); });
        addP('平行线', '已选直线，再点一个点作平行线', function () { setTool('para'); pending.objs = [it.id]; updateHint(); schedule(); toast('已选直线 · 再点一个点作平行线', 1400); });
        addP((it.marks && it.marks.arrow) ? '取消平行标记' : '平行标记', '添加 / 取消平行箭头', function () {
          pushHistory(); it.marks = it.marks || {}; var nx = ((it.marks.arrow || 0) + 1) % 3;
          if (nx) it.marks.arrow = nx; else delete it.marks.arrow;
          afterChange();
        }, !!(it.marks && it.marks.arrow));
      } else if (it.kind === 'circle') {
        addP('圆上点', '在圆上创建可拖动点', function () {
          pushHistory(); var gp = addItem({ kind: 'point', dep: 'glider', on: it.id, t: -Math.PI / 2, color: ACCENT }); computeAll();
          selection = gp.id; multiSel = []; afterChange(); toast('已创建圆上的点，可沿圆拖动', 1300);
        });
      } else if (it.kind === 'ellipse') {
        addP('椭圆上点', '在椭圆上创建可拖动点', function () {
          pushHistory(); var gp = addItem({ kind: 'point', dep: 'glider', on: it.id, t: Math.PI / 2, color: ACCENT }); computeAll();
          selection = gp.id; multiSel = []; afterChange(); toast('已创建椭圆上的点，可沿椭圆拖动', 1300);
        });
      } else if (it.kind === 'polygon') {
        addP('三边中点', '为每条边生成中点', function () { polygonAction(it, 'mid'); });
        addP('三中线', '顶点与对边中点相连', function () { polygonAction(it, 'median'); });
        addP('内角', '为每个内角创建角度标记', function () { polygonAction(it, 'angles'); });
        addP('标注边角', '显示边长 / 面积并标出内角', function () { polygonAction(it, 'annotate'); });
        if (it.hand && it.hand.raw) {
          if (it.pts.length !== 3) addP('改判三角形', '把这笔手绘按最接近的三条边规整为三角形', function () { reclassHandPoly(it, 'tri'); });
          else {
            var bpk = basePolygonWorld(it.hand.raw);
            if (bpk && bpk.length > 3) addP('按笔迹还原为' + bpk.length + '边形', '不做三角归整，保留原始弯折顶点', function () { reclassHandPoly(it, 'poly'); });
          }
          addP('还原笔迹', '撤销规整，恢复为手写笔迹', function () { reclassHandPoly(it, 'ink'); });
        }
      } else if (it.kind === 'ink') {
        addP('规整为图形', '按当前灵敏度把手写笔迹重新识别为圆 / 椭圆 / 线段 / 矩形 / 三角形 / 多边形', function () { regularizeInk(it); });
      }
    }
    return acts;
  }
  function inAutoAngleToast(an) {
    var g = angleGeom(an);
    toast(g ? '已标注角度 ' + (Math.round(g.ang * 1800 / Math.PI) / 10) + '°' : '已创建角度', 1600);
  }
  function paletteSig(ids) {
    var parts = [];
    for (var i = 0; i < ids.length; i++) {
      var it = getItem(ids[i]); if (!it) continue;
      var mk = it.marks ? ((it.marks.tick || 0) + '' + (it.marks.arrow || 0)) : '';
      parts.push(it.id + ':' + it.kind + ':' + (it.dep || '') + ':' + (traced[it.id] ? 'T' : '') + ':' + (pointAnims[it.id] ? 'A' : '') + ':' + mk + ':' + (it.lock ? 'L' : '') + ':' + (it.dom ? 'D' + it.dom.join('_') : ''));
    }
    var tanN = 0;
    for (var ti = 0; ti < scene.items.length; ti++) if (scene.items[ti].kind === 'tangent') tanN++;
    parts.push('#' + tanN);
    return parts.join('|');
  }
  function buildPaletteDOM(pal, ids) {
    pal.textContent = '';
    if (!ids.length) { pal.hidden = true; return; }
    for (var ci = 0; ci < COLORS.length; ci++) {
      (function (color) {
        var dot = document.createElement('button');
        dot.type = 'button'; dot.className = 'pdot'; dot.dataset.color = color;
        dot.style.background = color; dot.title = '改为该颜色'; dot.setAttribute('aria-label', '改为颜色 ' + color);
        dot.addEventListener('click', function () { setSelectedColor(color); });
        pal.appendChild(dot);
      })(COLORS[ci]);
    }
    var acts = contextActions(ids.filter(function (id) { return !!getItem(id); }));
    if (acts.length) {
      var sp1 = document.createElement('span'); sp1.className = 'pal-sep'; pal.appendChild(sp1);
      acts.slice(0, 8).forEach(function (act) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'pact' + (act.on ? ' on' : ''); b.textContent = act.label; b.title = act.title || act.label;
        b.addEventListener('click', function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); act.run(); });
        pal.appendChild(b);
      });
    }
    var sp2 = document.createElement('span'); sp2.className = 'pal-sep'; pal.appendChild(sp2);
    var stBtn = document.createElement('button');
    stBtn.type = 'button'; stBtn.className = 'pact'; stBtn.id = 'pstyleBtn'; stBtn.textContent = '样式'; stBtn.title = '线宽 / 实虚线 / 填充 / 点大小 / 标签';
    stBtn.addEventListener('click', function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); toggleStylePop(); });
    pal.appendChild(stBtn);
    var pdel = document.createElement('button');
    pdel.type = 'button'; pdel.className = 'pdel'; pdel.id = 'pdelBtn'; pdel.textContent = '删除'; pdel.title = '删除选中对象（Delete）';
    pdel.addEventListener('click', function () { deleteSelected(); });
    pal.appendChild(pdel);
  }
  function paletteHitsHandles(x, y, bw, bh, h) {
    function hit(p, m) { return p.x - m <= x + bw && p.x + m >= x && p.y - m <= y + bh && p.y + m >= y; }
    return hit(h.rot, 13) || hit(h.nw, 8) || hit(h.ne, 8) || hit(h.se, 8) || hit(h.sw, 8);
  }
  function updatePalette() {
    var pal = $('#palette');
    if (!pal) return;
    var ids = selectedIds();
    var sig = paletteSig(ids) + '|' + (mode3d ? '3' : '');
    if (sig !== lastPaletteSig) { lastPaletteSig = sig; buildPaletteDOM(pal, ids); if (!ids.length) closeStylePop(); }
    var it = selection ? getItem(selection) : null;
    pal.hidden = !it || mode3d;
    if (!it || mode3d) return;
    var cur = it.color || (it.kind === 'ink' ? INK : ACCENT);
    var dots = pal.querySelectorAll('.pdot');
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('cur', !multiSel.length && dots[i].dataset.color === cur);
    var an = selectionAnchorScreen(it);
    if (!an) return;
    var bw = pal.offsetWidth || 300, bh = pal.offsetHeight || 40;
    var topSafe = 56;
    var x = clamp(an.x - bw / 2, 8, Math.max(8, W - bw - 8));
    var y = an.y - bh - 26;
    if (y < topSafe) y = clamp(an.y + 28, topSafe, Math.max(topSafe, H - bh - 74));
    var thP = transformHandleGeom();
    if (thP && paletteHitsHandles(x, y, bw, bh, thP)) {
      /* original spot would cover a rotate / corner handle: move above the handle, else beside / below the box */
      var cxH = (thP.b.x0 + thP.b.x1) / 2;
      var chX = clamp(cxH - bw / 2, 8, Math.max(8, W - bw - 8));
      var chY = clamp((thP.b.y0 + thP.b.y1) / 2 - bh / 2, topSafe, Math.max(topSafe, H - bh - 84));
      var topY2 = Math.min(thP.b.y0, thP.rot.y);
      if (topY2 - 12 - bh >= topSafe) { x = chX; y = topY2 - 12 - bh; }
      else if (thP.b.x1 + 22 + bw <= W - 8) { x = thP.b.x1 + 22; y = chY; }
      else if (thP.b.x0 - 22 - bw >= 8) { x = thP.b.x0 - 22 - bw; y = chY; }
      else if (thP.b.y1 + 22 + bh <= H - 84) { x = chX; y = thP.b.y1 + 22; }
    }
    pal.style.left = Math.round(x) + 'px';
    pal.style.top = Math.round(y) + 'px';
    if (styleOpen) positionStylePop();
  }
  function setSelectedColor(color) {
    var ids = selectedIds();
    if (!ids.length) return;
    pushHistory();
    ids.forEach(function (id) { var it = getItem(id); if (it) it.color = color; });
    afterChange();
  }
  function selectedStyledItems() { return selectedIds().map(getItem).filter(Boolean); }
  function closeStylePop() {
    if (!styleOpen) return;
    styleOpen = false;
    var sp = $('#stylePop'); if (sp) sp.hidden = true;
  }
  function toggleStylePop() {
    styleOpen = !styleOpen;
    var sp = $('#stylePop'); if (!sp) return;
    sp.hidden = !styleOpen;
    if (styleOpen) { syncStylePop(); positionStylePop(); }
    schedule();
  }
  function positionStylePop() {
    var sp = $('#stylePop'), pal = $('#palette'); if (!sp || !pal || sp.hidden) return;
    var pr = pal.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    if (!pr.width) return;
    var h = sp.offsetHeight || 190, sw = sp.offsetWidth || 244;
    var palL = pr.left - sr.left, palT = pr.top - sr.top, palR = pr.right - sr.left, palB = pr.bottom - sr.top;
    var x = clamp(palL, 8, Math.max(8, W - sw - 8));   /* OPT_B3_UI2 */
    var y = palT - h - 6;
    if (y < 48) {
      if (palR + 8 + sw <= W - 8) { x = palR + 8; y = clamp(palT, 8, Math.max(8, H - h - 8)); }
      else if (palL - 8 - sw >= 8) { x = palL - 8 - sw; y = clamp(palT, 8, Math.max(8, H - h - 8)); }
      else y = Math.min(palB + 6, Math.max(8, H - h - 8));
    }
    sp.style.left = Math.round(x) + 'px';
    sp.style.top = Math.round(y) + 'px';
  }
  function syncStylePop() {
    var sp = $('#stylePop'); if (!sp) return;
    var items = selectedStyledItems();
    var first = items[0] || {};
    var btns = sp.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i], on = false;
      if (b.dataset.lw != null) on = Math.abs(Number(b.dataset.lw) - (first.lw || 3)) < 0.01;
      else if (b.dataset.dash != null) on = (b.dataset.dash === '1') === !!first.dash;
      else if (b.dataset.fill != null) on = (b.dataset.fill === '1') === (first.fill === 1);
      else if (b.dataset.pd != null) on = Math.abs(Number(b.dataset.pd) - (first.psize || 1)) < 0.01;
      b.classList.toggle('on', on);
    }
    var row = $('#spLabelRow'), inp = $('#spLabel');
    if (row && inp) {
      var show = items.length === 1 && first.kind === 'point';
      row.hidden = !show;
      if (show && document.activeElement !== inp) inp.value = first.label || '';
    }
    var spEl = $('#stylePop');
    if (spEl) {
      var areaKinds = ['circle', 'ellipse', 'polygon'];
      var fillRow = spEl.querySelector('.sp-row[data-row="fill"]');
      if (fillRow) fillRow.hidden = !(items.length && items.every(function (x) { return areaKinds.indexOf(x.kind) >= 0; }));
      var lwRow = spEl.querySelector('.sp-row[data-row="lw"]');
      if (lwRow) lwRow.hidden = !!(items.length === 1 && (first.kind === 'point' || first.kind === 'text'));
      var pdRow = spEl.querySelector('.sp-row[data-row="pd"]');
      if (pdRow) pdRow.hidden = !items.some(function (x) { return x.kind === 'point'; });
    }
  }
  function applyStyle(key, val) {
    var items = selectedStyledItems(); if (!items.length) return;
    pushHistory();
    items.forEach(function (it) {
      if (key === 'lw') it.lw = val;
      else if (key === 'dash') it.dash = val;
      else if (key === 'fill') it.fill = val;
      else if (key === 'psize') it.psize = val;
    });
    afterChange();
    syncStylePop();
  }

  function drawBoxSelect() {
    if (!boxSel || !boxSel.active) return;
    var x = Math.min(boxSel.x0, boxSel.x1), y = Math.min(boxSel.y0, boxSel.y1);
    var w = Math.abs(boxSel.x1 - boxSel.x0), h = Math.abs(boxSel.y1 - boxSel.y0);
    ctx.save();
    ctx.fillStyle = 'rgba(47, 107, 255, 0.10)'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(47, 107, 255, 0.75)'; ctx.lineWidth = 1.4; ctx.setLineDash([6, 4]); ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }
  function drawFx() {
    if (!fx) return;
    var t = eo(clamp((performance.now() - fx.t0) / 170, 0, 1));
    var n = Math.min(fx.from.length, fx.to.length);
    if (n < 2) return;
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var w = { x: lerp(fx.from[i].x, fx.to[i].x, t), y: lerp(fx.from[i].y, fx.to[i].y, t) };
      var s = toScreen(w);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    }
    ctx.strokeStyle = ACCENT; ctx.lineWidth = 3.2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.globalAlpha = 0.95; ctx.stroke(); ctx.globalAlpha = 1;
  }
  /* ============================== 3D view ============================== */
  function build3D(shape) {
    var V = [], E = [], F = [];
    function av(x, y, z) { V.push([x, y, z]); return V.length - 1; }
    if (shape === 'tetra') {
      var ts = 1.02;
      av(ts, ts, ts); av(ts, -ts, -ts); av(-ts, ts, -ts); av(-ts, -ts, ts);
      E = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
      F = [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]];
    } else if (shape === 'cylinder' || shape === 'cone') {
      var n = 24, r = 0.95, h = 1.15, q, ang;
      if (shape === 'cylinder') {
        for (q = 0; q < n; q++) { ang = q / n * Math.PI * 2; av(Math.cos(ang) * r, -h, Math.sin(ang) * r); }
        for (q = 0; q < n; q++) { ang = q / n * Math.PI * 2; av(Math.cos(ang) * r, h, Math.sin(ang) * r); }
        for (q = 0; q < n; q++) { E.push([q, (q + 1) % n]); E.push([n + q, n + (q + 1) % n]); E.push([q, n + q]); }
      } else {
        av(0, h, 0);
        for (q = 0; q < n; q++) { ang = q / n * Math.PI * 2; av(Math.cos(ang) * r, -h, Math.sin(ang) * r); }
        for (q = 0; q < n; q++) { E.push([0, 1 + q]); E.push([1 + q, 1 + (q + 1) % n]); }
      }
    } else if (shape === 'sphere') {
      var latN = 5, lonN = 16, R = 1.12, li, lj, phi, th;
      for (li = 0; li < latN; li++) {
        phi = -Math.PI / 2 + Math.PI * (li + 1) / (latN + 1);
        for (lj = 0; lj < lonN; lj++) { th = lj / lonN * Math.PI * 2; av(Math.cos(phi) * Math.cos(th) * R, Math.sin(phi) * R, Math.cos(phi) * Math.sin(th) * R); }
      }
      function sid(x, y) { return x * lonN + ((y + lonN) % lonN); }
      for (li = 0; li < latN; li++) for (lj = 0; lj < lonN; lj++) {
        E.push([sid(li, lj), sid(li, lj + 1)]);
        if (li < latN - 1) E.push([sid(li, lj), sid(li + 1, lj)]);
      }
    } else {
      for (var sx = -1; sx <= 1; sx += 2) for (var sy = -1; sy <= 1; sy += 2) for (var sz = -1; sz <= 1; sz += 2) av(sx, sy, sz);
      for (var ix = 0; ix < 2; ix++) for (var iy = 0; iy < 2; iy++) for (var iz = 0; iz < 2; iz++) {
        var ii = ix * 4 + iy * 2 + iz;
        if (ix === 0) E.push([ii, ii + 4]);
        if (iy === 0) E.push([ii, ii + 2]);
        if (iz === 0) E.push([ii, ii + 1]);
      }
      F = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];
    }
    return { V: V, E: E, F: F };
  }
  function project3(p) {
    var cy = Math.cos(three.yaw), sy = Math.sin(three.yaw), cp = Math.cos(three.pitch), sp = Math.sin(three.pitch);
    var x = p[0] * cy + p[2] * sy;
    var z0 = -p[0] * sy + p[2] * cy;
    var y = p[1];
    var y2 = y * cp - z0 * sp;
    var z2 = y * sp + z0 * cp;
    var cam = 6, f = Math.min(W, H) * 1.55 * three.zoom;
    var denom = cam - z2;
    if (denom < 0.6) denom = 0.6;
    var k = f / denom;
    return { x: W / 2 + x * k, y: H / 2 - y2 * k, z: z2 };
  }
  function draw3D() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    var mesh = build3D(three.shape);
    var PJ = mesh.V.map(project3);
    var O = project3([0, 0, 0]);
    var axes = [[[2.5, 0, 0], '#2f6bff', 'x'], [[0, 2.5, 0], '#e2572b', 'y'], [[0, 0, 2.5], '#0e9d58', 'z']];
    ctx.lineWidth = 1.4;
    for (var ai = 0; ai < axes.length; ai++) {
      var ap = project3(axes[ai][0]);
      ctx.beginPath(); ctx.moveTo(O.x, O.y); ctx.lineTo(ap.x, ap.y);
      ctx.strokeStyle = rgba(axes[ai][1], 0.5); ctx.stroke();
      ctx.fillStyle = axes[ai][1]; ctx.font = '700 12px "Segoe UI", "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(axes[ai][2], ap.x + 5, ap.y - 4);
    }
    ctx.lineJoin = 'round';
    var faces = [];
    for (var fi = 0; fi < mesh.F.length; fi++) {
      var ff = mesh.F[fi], zsum = 0;
      for (var vi = 0; vi < ff.length; vi++) zsum += PJ[ff[vi]].z;
      faces.push({ f: ff, z: zsum / ff.length });
    }
    faces.sort(function (a, b) { return a.z - b.z; });
    for (fi = 0; fi < faces.length; fi++) {
      var fa = faces[fi].f;
      ctx.beginPath(); ctx.moveTo(PJ[fa[0]].x, PJ[fa[0]].y);
      for (vi = 1; vi < fa.length; vi++) ctx.lineTo(PJ[fa[vi]].x, PJ[fa[vi]].y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(47, 107, 255, 0.055)'; ctx.fill();
    }
    var nEdges = mesh.E.length;
    for (var ei = 0; ei < nEdges; ei++) {
      var e = mesh.E[ei], p1 = PJ[e[0]], p2 = PJ[e[1]];
      var front = (p1.z + p2.z) / 2 >= -0.05;
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = front ? 'rgba(47, 107, 255, 0.92)' : 'rgba(47, 107, 255, 0.32)';
      ctx.lineWidth = front ? 2.2 : 1.3;
      ctx.stroke();
    }
    if (three.shape === 'cube' || three.shape === 'tetra') {
      for (var di = 0; di < PJ.length; di++) {
        var dp = PJ[di];
        ctx.beginPath(); ctx.arc(dp.x, dp.y, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.fill();
        ctx.lineWidth = 1.8; ctx.strokeStyle = '#2f6bff'; ctx.stroke();
      }
    }
    var names = { cube: '正方体', tetra: '正四面体', cylinder: '圆柱', cone: '圆锥', sphere: '球' };
    ctx.font = '600 12px "Segoe UI", "Microsoft YaHei UI", sans-serif';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('拖动旋转 · 滚轮缩放 · 双击复位 · ' + (names[three.shape] || ''), 14, 60);
    if (three.auto && !threeDrag) { three.yaw += 0.0065; schedule(); }
  }
  function enter3D() {
    if (mode3d) return;
    mode3d = true;
    pending.points = []; pending.objs = []; pending.xf = null;
    var xb = $('#xformBar'); if (xb) xb.hidden = true;
    var tb = $('#threeBar'); if (tb) tb.hidden = false;
    var btn = $('#threeBtn'); if (btn) btn.classList.add('on');
    document.body.classList.add('mode-3d');
    var hint = $('#hint'); if (hint) hint.textContent = '';
    closeToolMenu();
    syncToolButtons();
    schedule();
  }
  function exit3D() {
    if (!mode3d) return;
    mode3d = false; threeDrag = null;
    var tb = $('#threeBar'); if (tb) tb.hidden = true;
    var btn = $('#threeBtn'); if (btn) btn.classList.remove('on');
    document.body.classList.remove('mode-3d');
    syncToolButtons();
    updateHint(); updateEmpty(); schedule();
  }
  function toggle3D() { if (mode3d) exit3D(); else enter3D(); }

  function draw() {
    if (fx && performance.now() - fx.t0 >= 190) fx = null;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (mode3d) { draw3D(); return; }
    drawGrid();
    for (var i = 0; i < scene.funcs.length; i++) drawFunctionLine(scene.funcs[i]);
    for (var ai = 0; ai < scene.funcs.length; ai++) if (scene.funcs[ai].asym) drawAsymptotes(scene.funcs[ai]);
    if (dockPreview) drawPreviewCurve(dockPreview);
    for (var j = 0; j < scene.seqs.length; j++) drawSequence(scene.seqs[j]);
    drawLimitOverlay();
    drawItems();
    drawTraces();
    drawVints();
    drawCreatePreview();
    drawBoxSelect();
    drawMeasures();
    drawFunctionLabels();
    drawAnalysisMarks();
    if (stroke && stroke.pts.length > 1) {
      ctx.beginPath();
      var p0 = stroke.pts[0]; ctx.moveTo(p0.x, p0.y);
      for (var k = 1; k < stroke.pts.length; k++) ctx.lineTo(stroke.pts[k].x, stroke.pts[k].y);
      ctx.strokeStyle = ACCENT; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    }
    drawTransformHandles();
    drawFx();
    updatePalette();
  }

  /* ============================== handwriting recognition ============================== */
  function polyLen(pts) { var L = 0; for (var i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]); return L; }
  function resample(pts, spacing) {
    if (!pts.length) return [];
    if (pts.length === 1) return [pts[0], pts[0]];
    var cum = [0], i;
    for (i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + dist(pts[i - 1], pts[i]);
    var L = cum[cum.length - 1];
    if (L < 1e-6) return [pts[0], pts[0]];
    var n = Math.max(2, Math.round(L / spacing));
    var out = [], j = 0;
    for (var k = 0; k <= n; k++) {
      var d = L * k / n;
      while (j < cum.length - 2 && cum[j + 1] < d) j++;
      var seg = cum[j + 1] - cum[j];
      var u = seg > 1e-9 ? (d - cum[j]) / seg : 0;
      out.push({ x: lerp(pts[j].x, pts[j + 1].x, u), y: lerp(pts[j].y, pts[j + 1].y, u) });
    }
    return out;
  }
  function resampleByCount(pts, n) {
    if (!pts || pts.length < 2) return pts ? pts.slice() : [];
    var cum = [0], i;
    for (i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + dist(pts[i - 1], pts[i]);
    var L = cum[cum.length - 1];
    if (L < 1e-9) { var o = []; for (var q = 0; q < n; q++) o.push(pts[0]); return o; }
    var out = [], j = 0;
    for (var k = 0; k < n; k++) {
      var d = L * k / (n - 1);
      while (j < cum.length - 2 && cum[j + 1] < d) j++;
      var seg = cum[j + 1] - cum[j];
      var u = seg > 1e-9 ? (d - cum[j]) / seg : 0;
      out.push({ x: lerp(pts[j].x, pts[j + 1].x, u), y: lerp(pts[j].y, pts[j + 1].y, u) });
    }
    return out;
  }
  function median(arr) {
    var s = arr.slice().sort(function (a, b) { return a - b; });
    var n = s.length;
    return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  }
  function fitCircle(pts) {
    var n = pts.length; if (n < 5) return null;
    var mx = 0, my = 0, i;
    for (i = 0; i < n; i++) { mx += pts[i].x; my += pts[i].y; }
    mx /= n; my /= n;
    var Suu = 0, Svv = 0, Suv = 0, Suuu = 0, Svvv = 0, Suvv = 0, Suuv = 0;
    for (i = 0; i < n; i++) {
      var u = pts[i].x - mx, v = pts[i].y - my;
      Suu += u * u; Svv += v * v; Suv += u * v;
      Suuu += u * u * u; Svvv += v * v * v; Suvv += u * v * v; Suuv += u * u * v;
    }
    var det = Suu * Svv - Suv * Suv;
    if (Math.abs(det) < 1e-6) return null;
    var b1 = 0.5 * (Suuu + Suvv), b2 = 0.5 * (Svvv + Suuv);
    var uc = (b1 * Svv - b2 * Suv) / det, vc = (b2 * Suu - b1 * Suv) / det;
    var cx = uc + mx, cy = vc + my;
    var ds = [];
    for (i = 0; i < n; i++) ds.push(Math.hypot(pts[i].x - cx, pts[i].y - cy));
    var r = median(ds);
    if (!(r > 6) || !isFinite(r)) return null;
    var sum = 0;
    for (i = 0; i < n; i++) { var e = ds[i] - r; sum += e * e; }
    return { cx: cx, cy: cy, r: r, errRatio: Math.sqrt(sum / n) / r };
  }
  function circleCoverage(pts, c) {
    var ang = pts.map(function (p) { return Math.atan2(p.y - c.cy, p.x - c.cx); }).sort(function (a, b) { return a - b; });
    var maxGap = ang[0] + Math.PI * 2 - ang[ang.length - 1];
    for (var i = 1; i < ang.length; i++) { var g = ang[i] - ang[i - 1]; if (g > maxGap) maxGap = g; }
    return { coverage: Math.PI * 2 - maxGap, maxGap: maxGap };
  }
  function solveLinear(A0, b0) {
    var n = b0.length, A = A0.map(function (row, i) { return row.concat([b0[i]]); });
    for (var i = 0; i < n; i++) {
      var piv = i;
      for (var j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[piv][i])) piv = j;
      if (Math.abs(A[piv][i]) < 1e-12) return null;
      var t = A[i]; A[i] = A[piv]; A[piv] = t;
      for (var r = i + 1; r < n; r++) {
        var f = A[r][i] / A[i][i];
        for (var c = i; c <= n; c++) A[r][c] -= f * A[i][c];
      }
    }
    var x = new Array(n);
    for (var ii = n - 1; ii >= 0; ii--) {
      var s = A[ii][n];
      for (var kk = ii + 1; kk < n; kk++) s -= A[ii][kk] * x[kk];
      x[ii] = s / A[ii][ii];
    }
    return x;
  }
  function fitEllipse(pts) {
    var n = pts.length; if (n < 10) return null;
    var mx = 0, my = 0, i;
    for (i = 0; i < n; i++) { mx += pts[i].x; my += pts[i].y; }
    mx /= n; my /= n;
    var cxx = 0, cyy = 0, cxy = 0;
    for (i = 0; i < n; i++) {
      var dx = pts[i].x - mx, dy = pts[i].y - my;
      cxx += dx * dx; cyy += dy * dy; cxy += dx * dy;
    }
    cxx /= n; cyy /= n; cxy /= n;
    var tr = cxx + cyy, det = cxx * cyy - cxy * cxy;
    var disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    var l1 = tr / 2 + disc, l2 = tr / 2 - disc;
    if (!(l2 > 1e-3) || !(l1 > l2)) return null;
    var P = [mx, my, Math.sqrt(2 * l1), Math.sqrt(2 * l2), 0.5 * Math.atan2(2 * cxy, cxx - cyy)];

    function residuals(par) {
      var cx = par[0], cy = par[1], a = par[2], b = par[3], th = par[4];
      var ct = Math.cos(th), st = Math.sin(th), out = new Array(n);
      for (var q = 0; q < n; q++) {
        var ex = pts[q].x - cx, ey = pts[q].y - cy;
        var u = ex * ct + ey * st, v = -ex * st + ey * ct;
        out[q] = Math.hypot(u / a, v / b) - 1;
      }
      return out;
    }
    function cost(res) { var s = 0; for (var q = 0; q < n; q++) s += res[q] * res[q]; return s / n; }

    // Gauss-Newton refinement on radial residuals so hand strokes keep their real size.
    var res = residuals(P), cur = cost(res);
    for (var it = 0; it < 9; it++) {
      var JtJ = [], Jtr = [], q, j;
      for (j = 0; j < 5; j++) { JtJ.push([0, 0, 0, 0, 0]); Jtr.push(0); }
      var deriv = [];
      for (j = 0; j < 5; j++) {
        var h = j < 2 ? 0.02 : j < 4 ? 0.02 : 2e-4;
        var P2 = P.slice(); P2[j] += h;
        if (!(P2[2] > 2) || !(P2[3] > 2)) { deriv.push(new Array(n).fill(0)); continue; }
        var r2 = residuals(P2), dj = new Array(n);
        for (q = 0; q < n; q++) dj[q] = (r2[q] - res[q]) / h;
        deriv.push(dj);
      }
      for (j = 0; j < 5; j++) {
        for (var k = 0; k <= j; k++) {
          var sjk = 0;
          for (q = 0; q < n; q++) sjk += deriv[j][q] * deriv[k][q];
          JtJ[j][k] = sjk; JtJ[k][j] = sjk;
        }
        var sr = 0;
        for (q = 0; q < n; q++) sr += deriv[j][q] * res[q];
        Jtr[j] = -sr;
      }
      for (j = 0; j < 5; j++) JtJ[j][j] += 1e-6;
      var step = solveLinear(JtJ, Jtr);
      if (!step) break;
      var Pn = P.map(function (v, idx) { return v + step[idx]; });
      if (!(Pn[2] > 2) || !(Pn[3] > 2)) break;
      var rn = residuals(Pn), cn = cost(rn);
      if (!(cn < cur)) break;
      P = Pn; res = rn; cur = cn;
      if (Math.abs(step[2]) + Math.abs(step[3]) + Math.abs(step[0]) + Math.abs(step[1]) < 0.005) break;
    }

    var A = P[2], B = P[3];
    if (B > A) { var sw = A; A = B; B = sw; P[4] += Math.PI / 2; }
    var theta = P[4];
    var ux = Math.cos(theta), uy = Math.sin(theta);
    var err = 0, angs = [];
    for (i = 0; i < n; i++) {
      var fx = pts[i].x - P[0], fy = pts[i].y - P[1];
      var u = fx * ux + fy * uy, v = -fx * uy + fy * ux;
      var rt = Math.hypot(u / A, v / B);
      err += (rt - 1) * (rt - 1);
      angs.push(Math.atan2(v / B, u / A));
    }
    angs.sort(function (a, b) { return a - b; });
    var maxGap = angs[0] + Math.PI * 2 - angs[angs.length - 1];
    for (i = 1; i < angs.length; i++) { var g = angs[i] - angs[i - 1]; if (g > maxGap) maxGap = g; }
    return { cx: P[0], cy: P[1], a: A, b: B, angle: theta, rms: Math.sqrt(err / n), coverage: Math.PI * 2 - maxGap, maxGap: maxGap };
  }
  function fitLine(pts) {
    var n = pts.length; if (n < 3) return null;
    var mx = 0, my = 0, i;
    for (i = 0; i < n; i++) { mx += pts[i].x; my += pts[i].y; }
    mx /= n; my /= n;
    var cxx = 0, cyy = 0, cxy = 0;
    for (i = 0; i < n; i++) { var dx = pts[i].x - mx, dy = pts[i].y - my; cxx += dx * dx; cyy += dy * dy; cxy += dx * dy; }
    var theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
    var ux = Math.cos(theta), uy = Math.sin(theta);
    var ts = [], sum2 = 0;
    for (i = 0; i < n; i++) {
      var dx2 = pts[i].x - mx, dy2 = pts[i].y - my;
      ts.push(dx2 * ux + dy2 * uy);
      var s = -dx2 * uy + dy2 * ux; sum2 += s * s;
    }
    var t0 = ts[0], t1 = ts[n - 1];
    var rms = Math.sqrt(sum2 / n);
    return {
      x1: mx + ux * t0, y1: my + uy * t0, x2: mx + ux * t1, y2: my + uy * t1,
      length: Math.abs(t1 - t0), rms: rms
    };
  }
  function rdp(points, eps) {
    if (points.length < 3) return points.slice();
    var keep = new Array(points.length); keep[0] = keep[points.length - 1] = true;
    var stack = [[0, points.length - 1]];
    while (stack.length) {
      var seg = stack.pop(), a = seg[0], b = seg[1];
      var maxD = -1, idx = -1;
      var ax = points[a].x, ay = points[a].y, bx = points[b].x, by = points[b].y;
      for (var i = a + 1; i < b; i++) {
        var d = distPointSegXY(points[i].x, points[i].y, ax, ay, bx, by);
        if (d > maxD) { maxD = d; idx = i; }
      }
      if (maxD > eps && idx > 0) { keep[idx] = true; stack.push([a, idx]); stack.push([idx, b]); }
    }
    var out = [];
    for (var k = 0; k < points.length; k++) if (keep[k]) out.push(points[k]);
    return out;
  }
  function rdpClosed(pts, eps) {
    var n = pts.length, i;
    var cx = 0, cy = 0;
    for (i = 0; i < n; i++) { cx += pts[i].x; cy += pts[i].y; }
    cx /= n; cy /= n;
    var start = 0, best = -1;
    for (i = 0; i < n; i++) { var d2 = (pts[i].x - cx) * (pts[i].x - cx) + (pts[i].y - cy) * (pts[i].y - cy); if (d2 > best) { best = d2; start = i; } }
    var rot = [];
    for (var k = 0; k < n; k++) rot.push(pts[(start + k) % n]);
    rot.push(pts[start]);
    var simp = rdp(rot, eps);
    if (simp.length > 1 && dist(simp[0], simp[simp.length - 1]) < 1e-6) simp.pop();
    var out = [];
    for (i = 0; i < simp.length; i++) if (!out.length || dist(out[out.length - 1], simp[i]) > 0.8) out.push(simp[i]);
    if (out.length > 1 && dist(out[0], out[out.length - 1]) < 0.8) out.pop();
    // drop collinear seam points
    var tol = Math.max(4, eps * 0.8), changed = true;
    while (changed && out.length > 3) {
      changed = false;
      for (i = 0; i < out.length; i++) {
        var prev = out[(i - 1 + out.length) % out.length], cur = out[i], next = out[(i + 1) % out.length];
        var dd = distPointSeg(cur, prev, next);
        var v1x = prev.x - cur.x, v1y = prev.y - cur.y, v2x = next.x - cur.x, v2y = next.y - cur.y;
        var dot = v1x * v2x + v1y * v2y;
        if (dd < tol && dot < 0) { out.splice(i, 1); changed = true; break; }
      }
    }
    return out;
  }
  function angleAt(prev, cur, next) {
    var ax = prev.x - cur.x, ay = prev.y - cur.y, bx = next.x - cur.x, by = next.y - cur.y;
    var c = (ax * bx + ay * by) / ((Math.hypot(ax, ay) * Math.hypot(bx, by)) || 1);
    return Math.acos(clamp(c, -1, 1)) * 180 / Math.PI;
  }
  function buildRect(verts, pts) {
    var bestLen = -1, ang = 0, i;
    for (i = 0; i < verts.length; i++) {
      var a = verts[i], b = verts[(i + 1) % verts.length];
      var len = dist(a, b);
      if (len > bestLen) { bestLen = len; ang = Math.atan2(b.y - a.y, b.x - a.x); }
    }
    var snaps = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(ang - snaps) < 9 * Math.PI / 180) ang = snaps;
    var ux = Math.cos(ang), uy = Math.sin(ang), vx = -uy, vy = ux;
    var minU = 1e9, maxU = -1e9, minV = 1e9, maxV = -1e9;
    for (i = 0; i < pts.length; i++) {
      var U = pts[i].x * ux + pts[i].y * uy;
      var V = pts[i].x * vx + pts[i].y * vy;
      if (U < minU) minU = U; if (U > maxU) maxU = U;
      if (V < minV) minV = V; if (V > maxV) maxV = V;
    }
    function corner(U, V) { return { x: U * ux + V * vx, y: U * uy + V * vy }; }
    return [corner(minU, minV), corner(maxU, minV), corner(maxU, maxV), corner(minU, maxV)];
  }
  function polyRms(pts, verts) {
    var n = pts.length, k = verts.length, sum = 0;
    for (var i = 0; i < n; i++) {
      var best = Infinity;
      for (var e = 0; e < k; e++) {
        var d = distPointSeg(pts[i], verts[e], verts[(e + 1) % k]);
        if (d < best) best = d;
      }
      sum += best * best;
    }
    return Math.sqrt(sum / n);
  }
  /* ---------- P0-1: adjustable hand-drawn recognition ---------- */
  function arcBulge(pts, a, b) {
    var n = pts.length; if (n < 3) return 0;
    var ia = -1, ib = -1, da = Infinity, db = Infinity;
    for (var i = 0; i < n; i++) {
      var d1 = (pts[i].x - a.x) * (pts[i].x - a.x) + (pts[i].y - a.y) * (pts[i].y - a.y);
      if (d1 < da) { da = d1; ia = i; }
      var d2 = (pts[i].x - b.x) * (pts[i].x - b.x) + (pts[i].y - b.y) * (pts[i].y - b.y);
      if (d2 < db) { db = d2; ib = i; }
    }
    if (ia < 0 || ib < 0) return 0;
    var fwd = (ib - ia + n) % n, bwd = n - fwd, start, len;
    if (fwd <= bwd) { start = ia; len = fwd; } else { start = ib; len = bwd; }
    var maxD = 0;
    for (var k = 1; k < len; k++) {
      var d = distPointSeg(pts[(start + k) % n], a, b);
      if (d > maxD) maxD = d;
    }
    return maxD;
  }
  function cornerTurn(verts, i) {
    var n = verts.length;
    return 180 - angleAt(verts[(i - 1 + n) % n], verts[i], verts[(i + 1) % n]);
  }
  function lineInterXY(p1, p2, p3, p4) {
    var d1x = p2.x - p1.x, d1y = p2.y - p1.y, d2x = p4.x - p3.x, d2y = p4.y - p3.y;
    var den = d1x * d2y - d1y * d2x;
    if (Math.abs(den) < 1e-9) return null;
    var t = ((p3.x - p1.x) * d2y - (p3.y - p1.y) * d2x) / den;
    return { x: p1.x + d1x * t, y: p1.y + d1y * t };
  }
  /* Arc rounding: merge the short-edge vertex pair that RDP split out of one rounded corner. Straight chamfers are NOT merged. */
  function mergeCornerPairs(pts, verts, L, lim) {
    var out = verts.map(function (p) { return { x: p.x, y: p.y }; });
    var arcMin = Math.max(2.5, 0.012 * L), guard = 0;
    while (out.length > 3 && guard++ < 12) {
      var n = out.length, best = -1, bestLen = Infinity;
      for (var i = 0; i < n; i++) {
        var j = (i + 1) % n, e = dist(out[i], out[j]);
        if (e >= lim) continue;
        var ti = cornerTurn(out, i), tj = cornerTurn(out, j);
        if (ti <= 0 || tj <= 0) continue;
        if (ti + tj < 45 || ti + tj > 175) continue;
        if (arcBulge(pts, out[i], out[j]) < arcMin) continue;
        if (e < bestLen) { bestLen = e; best = i; }
      }
      if (best < 0) break;
      var bi = best, bj = (best + 1) % n, prev = out[(bi - 1 + n) % n], a = out[bi], b = out[bj], next = out[(bj + 1) % n];
      var mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      var ip = lineInterXY(prev, a, b, next);
      if (ip) { var reach = Math.max(dist(a, prev), dist(b, next)) + dist(a, b); if (dist(ip, mid) < 0.35 * reach + 8) mid = ip; }
      var nxt = [];
      for (var k = 0; k < n; k++) { if (k === bi) { nxt.push(mid); continue; } if (k === bj) continue; nxt.push(out[k]); }
      out = nxt;
    }
    return out;
  }
  /* Drop "soft" vertices in the middle of a bowed side (tiny exterior turn); keep the two ends of a straight chamfer. */
  function dropSoftCorners(pts, verts, L, lim) {
    var out = verts.map(function (p) { return { x: p.x, y: p.y }; });
    var arcMin = Math.max(2.5, 0.012 * L), guard = 0;
    while (out.length > 3 && guard++ < 12) {
      var n = out.length, idx = -1, minT = 33;
      for (var i = 0; i < n; i++) {
        var t = cornerTurn(out, i);
        if (!(t > 0 && t < minT)) continue;
        var j = (i + 1) % n, k = (i - 1 + n) % n;
        if (dist(out[i], out[j]) < lim && arcBulge(pts, out[i], out[j]) < arcMin) continue;
        if (dist(out[i], out[k]) < lim && arcBulge(pts, out[k], out[i]) < arcMin) continue;
        minT = t; idx = i;
      }
      if (idx < 0) break;
      out.splice(idx, 1);
    }
    return out;
  }
  function simplifiedCorners(pts, verts, L) {
    var lim = Math.max(14, 0.09 * L);
    return dropSoftCorners(pts, mergeCornerPairs(pts, verts, L, lim), L, lim);
  }
  function meanSideLen(v) {
    var s = 0;
    for (var i = 0; i < v.length; i++) s += dist(v[i], v[(i + 1) % v.length]);
    return s / Math.max(1, v.length);
  }
  function recognize(raw, level) {
    if (!raw || raw.length < 4) return null;
    var tol = RECOG_TOL[level] || RECOG_TOL[recogLevel] || 0.065;
    var pts = resample(raw, 2.5);
    var n = pts.length;
    if (n < 5) return null;
    var L = polyLen(pts);
    if (L < 28) return null;
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (var i = 0; i < n; i++) {
      if (pts[i].x < minX) minX = pts[i].x; if (pts[i].x > maxX) maxX = pts[i].x;
      if (pts[i].y < minY) minY = pts[i].y; if (pts[i].y > maxY) maxY = pts[i].y;
    }
    var bw = maxX - minX, bh = maxY - minY;
    var dSE = dist(pts[0], pts[n - 1]);
    var closed = dSE < Math.max(30, 0.17 * L);

    // circle
    var c = fitCircle(pts);
    if (c) {
      var cov = circleCoverage(pts, c);
      if (c.r >= 10 && c.errRatio <= 0.12 && cov.coverage >= 5.0 && cov.maxGap <= 1.4) {
        if (Math.abs(bw - bh) / Math.max(bw, bh, 1) <= 0.3) return { type: 'circle', cx: c.cx, cy: c.cy, r: c.r };
      }
    }
    // straight line
    if (!closed) {
      var ln = fitLine(pts);
      if (ln && ln.length >= 26 && ln.rms / ln.length <= 0.045 && ln.length / Math.max(1, 2 * ln.rms) >= 7) {
        return { type: 'line', x1: ln.x1, y1: ln.y1, x2: ln.x2, y2: ln.y2 };
      }
    }
    // closed shapes: clean polygon corners vs smooth ellipse
    if (closed) {
      var verts = L >= 60 ? rdpClosed(pts, Math.max(6, 0.026 * L)) : null;
      var k = verts ? verts.length : 0;
      var cand = fitEllipse(pts);
      var el = null, elPx = Infinity;
      if (cand && cand.a >= 12 && cand.b >= 8) {
        var ratioBA = cand.b / cand.a;
        if (ratioBA >= 0.2 && ratioBA <= 0.9 && cand.rms <= 0.11 && cand.coverage >= 4.9 && cand.maxGap <= 1.1) {
          el = cand;
          elPx = cand.rms * Math.min(cand.a, cand.b);
        }
      }
      if (k >= 3 && k <= 7) {
        var pErr = polyRms(pts, verts);
        if (el && elPx < pErr * 0.75) return { type: 'ellipse', cx: el.cx, cy: el.cy, a: el.a, b: el.b, angle: el.angle };
        // Try simpler hypotheses first (triangle / rect); accept only when the stroke still fits, otherwise fall back to RDP-count rules.
        var simp = simplifiedCorners(pts, verts, L);
        if (simp.length < k && simp.length === 3) {
          if (polyRms(pts, simp) / Math.max(1, meanSideLen(simp)) <= tol) return { type: 'poly', pts: simp, simplified: true };
        } else if (simp.length < k && simp.length === 4) {
          var okS = true;
          for (var js = 0; js < 4; js++) { var as4 = angleAt(simp[(js + 3) % 4], simp[js], simp[(js + 1) % 4]); if (as4 < 65 || as4 > 115) { okS = false; break; } }
          if (okS && polyRms(pts, simp) / Math.max(1, meanSideLen(simp)) <= 0.05) return { type: 'rect', pts: buildRect(simp, pts) };
        }
        if (k === 3) return { type: 'poly', pts: verts };
        if (k === 4) {
          var ok = true;
          for (var j = 0; j < 4; j++) {
            var a = angleAt(verts[(j + 3) % 4], verts[j], verts[(j + 1) % 4]);
            if (a < 62 || a > 118) { ok = false; break; }
          }
          if (ok) return { type: 'rect', pts: buildRect(verts, pts) };
          return { type: 'poly', pts: verts };
        }
        return { type: 'poly', pts: verts };
      }
      if (el) return { type: 'ellipse', cx: el.cx, cy: el.cy, a: el.a, b: el.b, angle: el.angle };
    }
    return null;
  }

  /* ============================== handwriting -> objects ============================== */
  function outlineOf(it) {
    if (it.kind === 'circle') {
      var c = circleGeom(it); if (!c) return null;
      var out = [];
      for (var k = 0; k <= 64; k++) { var a = k / 64 * Math.PI * 2; out.push({ x: c.c.x + Math.cos(a) * c.r, y: c.c.y + Math.sin(a) * c.r }); }
      return out;
    }
    if (it.kind === 'ellipse') {
      var eg = ellipseGeom(it); if (!eg) return null;
      var eout = [];
      for (var q = 0; q <= 64; q++) eout.push(ellipsePoint(eg, q / 64 * Math.PI * 2));
      return eout;
    }
    if (it.kind === 'polygon') {
      var ps = [];
      for (var i = 0; i < it.pts.length; i++) { var p = ptOf(it.pts[i]); if (p) ps.push({ x: p.x, y: p.y }); }
      if (ps.length < 3) return null;
      ps.push(ps[0]);
      return resampleByCount(ps, 65);
    }
    return null;
  }
  function startFx(item, screenPts) {
    var target = outlineOf(item);
    if (!target || target.length < 3) return;
    var from = resampleByCount(screenPts, 65).map(toWorld);
    fx = { id: item.id, from: from, to: target, t0: performance.now() };
  }
  function rejectStroke(ptsScreen) {
    // keep as ink
    pushHistory();
    var wpts = resample(ptsScreen, 3.2).map(toWorld);
    var ink = addItem({ kind: 'ink', pts: wpts, color: INK, lw: 2.4 });
    selection = ink.id; multiSel = [];
    afterChange();
    updateDelBtn();
    toast('未识别为规则图形，已保留手写笔迹（可调「显示 ▾ → 手绘规整」，再点气泡「规整为图形」）', 2600);
  }
  function polyRecName(rec) {
    if (!rec || !rec.pts) return '';
    if (rec.type === 'rect') {
      var l0 = dist(rec.pts[0], rec.pts[1]), l1 = dist(rec.pts[1], rec.pts[2]);
      var ratio = Math.min(l0, l1) / Math.max(l0, l1, 1);
      return ratio > 0.9 ? '已规整为正方形' : '已规整为矩形';
    }
    if (rec.pts.length === 3) return '已规整为三角形';
    return '已规整为' + rec.pts.length + '边形';
  }
  function addPolyFromWorldPts(worldPts, rawWorld) {
    var ids = [];
    for (var i = 0; i < worldPts.length; i++) ids.push(addItem({ kind: 'point', x: worldPts[i].x, y: worldPts[i].y, dep: null, color: ACCENT }).id);
    return addItem({ kind: 'polygon', pts: ids, color: ACCENT, hand: rawWorld && rawWorld.length ? { raw: rawWorld } : null });
  }
  /* Build any recognized shape from a WORLD-space rec. rawWorld (world pts) is stored on hand polygons for later re-classification. */
  function createShapeFromWorldRec(rec, rawWorld) {
    var created = null, msg = '';
    if (!rec) return { created: null, msg: '' };
    if (rec.type === 'circle') {
      var pc = addItem({ kind: 'point', x: rec.cx, y: rec.cy, dep: null, color: ACCENT });
      var pr = addItem({ kind: 'point', x: rec.cx + rec.r, y: rec.cy, dep: null, color: ACCENT });
      created = addItem({ kind: 'circle', p1: pc.id, p2: pr.id, color: ACCENT });
      msg = '已规整为圆 · r = ' + fnum(rec.r);
    } else if (rec.type === 'ellipse') {
      var ea = rec.angle || 0;
      var epc = addItem({ kind: 'point', x: rec.cx, y: rec.cy, dep: null, color: ACCENT });
      var epa = addItem({ kind: 'point', x: rec.cx + Math.cos(ea) * rec.a, y: rec.cy + Math.sin(ea) * rec.a, dep: null, color: ACCENT });
      var epb = addItem({ kind: 'point', x: rec.cx - Math.sin(ea) * rec.b, y: rec.cy + Math.cos(ea) * rec.b, dep: null, color: ACCENT });
      created = addItem({ kind: 'ellipse', p1: epc.id, p2: epa.id, p3: epb.id, color: ACCENT });
      msg = '已规整为椭圆 · a = ' + fnum(rec.a) + ', b = ' + fnum(rec.b);
    } else if (rec.type === 'line') {
      var la = addItem({ kind: 'point', x: rec.x1, y: rec.y1, dep: null, color: ACCENT });
      var lb = addItem({ kind: 'point', x: rec.x2, y: rec.y2, dep: null, color: ACCENT });
      created = addItem({ kind: 'segment', p1: la.id, p2: lb.id, color: ACCENT });
      msg = '已规整为线段';
    } else if (rec.type === 'rect' || rec.type === 'poly') {
      created = addPolyFromWorldPts(rec.pts, rawWorld);
      msg = polyRecName(rec);
    }
    return { created: created, msg: msg };
  }
  /* rec (screen px) -> rec (world) */
  function recScreenToWorld(rec) {
    var w = { type: rec.type };
    if (rec.type === 'circle') { var c = toWorld({ x: rec.cx, y: rec.cy }); w.cx = c.x; w.cy = c.y; w.r = rec.r / view.scale; }
    else if (rec.type === 'ellipse') { var ce = toWorld({ x: rec.cx, y: rec.cy }); w.cx = ce.x; w.cy = ce.y; w.a = rec.a / view.scale; w.b = rec.b / view.scale; w.angle = -rec.angle; }
    else if (rec.type === 'line') { var p1 = toWorld({ x: rec.x1, y: rec.y1 }), p2 = toWorld({ x: rec.x2, y: rec.y2 }); w.x1 = p1.x; w.y1 = p1.y; w.x2 = p2.x; w.y2 = p2.y; }
    else if (rec.pts) { w.pts = rec.pts.map(function (p) { return toWorld(p); }); if (rec.simplified) w.simplified = true; }
    return w;
  }
  function rawToPx(rawWorld) {
    var sc = view.scale || 64;
    return rawWorld.map(function (p) { return Array.isArray(p) ? { x: p[0] * sc, y: p[1] * sc } : { x: p.x * sc, y: p.y * sc }; });
  }
  /* Re-run recognition on a raw WORLD stroke; returns a WORLD-space rec (used by ink 规整 / 改判). */
  function recognizeWorld(rawWorld, level) {
    if (!rawWorld || rawWorld.length < 4) return null;
    var sc = view.scale || 64;
    var rec = recognize(rawToPx(rawWorld), level);
    if (!rec) return null;
    if (rec.type === 'circle') { rec.cx /= sc; rec.cy /= sc; rec.r /= sc; }
    else if (rec.type === 'ellipse') { rec.cx /= sc; rec.cy /= sc; rec.a /= sc; rec.b /= sc; }
    else if (rec.type === 'line') { rec.x1 /= sc; rec.y1 /= sc; rec.x2 /= sc; rec.y2 /= sc; }
    else if (rec.pts) rec.pts = rec.pts.map(function (p) { return { x: p.x / sc, y: p.y / sc }; });
    return rec;
  }
  function basePolygonWorld(rawWorld) {
    var sc = view.scale || 64, pts = resample(rawToPx(rawWorld), 2.5), L = polyLen(pts);
    if (L < 28) return null;
    var verts = rdpClosed(pts, Math.max(6, 0.026 * L));
    if (verts.length < 3 || verts.length > 8) return null;
    return verts.map(function (p) { return { x: p.x / sc, y: p.y / sc }; });
  }
  function forceTriWorld(rawWorld) {
    var sc = view.scale || 64, pts = resample(rawToPx(rawWorld), 2.5), L = polyLen(pts);
    if (L < 28) return null;
    var v = simplifiedCorners(pts, rdpClosed(pts, Math.max(6, 0.026 * L)), L);
    var guard = 0;
    while (v.length > 3 && guard++ < 8) {
      var mi = -1, mt = Infinity;
      for (var i = 0; i < v.length; i++) { var t = cornerTurn(v, i); if (t > 0 && t < mt) { mt = t; mi = i; } }
      if (mi < 0) break;
      v.splice(mi, 1);
    }
    if (v.length !== 3) return null;
    return v.map(function (p) { return { x: p.x / sc, y: p.y / sc }; });
  }
  function acceptStroke(ptsScreen, opts) {
    var rec = null;
    try { rec = recognize(ptsScreen); } catch (_) { rec = null; }
    if (!rec) { rejectStroke(ptsScreen); return; }
    pushHistory();
    if (opts && opts.inkId) { removeWithDependents(opts.inkId); rebuildMap(); }
    var rawW = resample(ptsScreen, 3.2).map(toWorld);
    var made = { created: null, msg: '' };
    try { made = createShapeFromWorldRec(recScreenToWorld(rec), rawW); } catch (_) { made = { created: null, msg: '' }; }
    var created = made.created;
    if (!created) { hist.pop(); rejectStroke(ptsScreen); return; }
    fx = null;
    startFx(created, ptsScreen);
    selection = created.id; multiSel = [];
    afterChange();
    updateDelBtn();
    toast(((opts && opts.prefix) || '') + made.msg, 2400, '撤销', undo);
  }
  /* Replace a hand-recognized shape by re-classifying its stored raw stroke: 'tri' forced triangle / 'poly' faithful RDP polygon / 'ink' restore pen stroke. */
  function reclassHandPoly(poly, mode) {
    var raw = poly && poly.hand && poly.hand.raw;
    if (!raw || raw.length < 6) { toast('缺少原始笔迹，无法改判', 1400); return; }
    if (mode === 'ink') {
      pushHistory();
      removeWithDependents(poly.id); rebuildMap();
      var ink = addItem({ kind: 'ink', pts: raw.map(function (p) { return Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }; }), color: INK, lw: 2.4 });
      selection = ink.id; multiSel = []; fx = null;
      afterChange(); updateDelBtn();
      toast('已还原为手写笔迹', 2000, '撤销', undo);
      return;
    }
    var target = mode === 'tri' ? forceTriWorld(raw) : basePolygonWorld(raw);
    if (!target || target.length < 3) { toast('这笔笔迹无法改判（顶点不足）', 1500); return; }
    if (mode === 'poly' && target.length === 3) { toast('笔迹顶点本身就是 3 个，保持三角形', 1500); return; }
    var scr = rawToPx(raw);
    pushHistory();
    removeWithDependents(poly.id); rebuildMap();
    var created = addPolyFromWorldPts(target, raw);
    selection = created.id; multiSel = []; fx = null;
    startFx(created, scr);
    afterChange(); updateDelBtn();
    toast((mode === 'tri' ? '已改判为三角形' : '已按笔迹改判为 ' + target.length + ' 边形'), 2000, '撤销', undo);
  }
  function regularizeInk(ink) {
    if (!ink || ink.kind !== 'ink') return;
    var rec = recognizeWorld(ink.pts, recogLevel);
    if (!rec) { toast('当前灵敏度（' + RECOG_NAMES[recogLevel] + '）下未识别为规则图形；可在「显示 ▾ → 手绘规整」调宽松后再试', 2400); return; }
    var rawW = ink.pts.map(function (p) { return [Math.round(p.x * 1e4) / 1e4, Math.round(p.y * 1e4) / 1e4]; });
    var scrPts = ink.pts.map(function (p) { return toScreen(p); });
    pushHistory();
    removeWithDependents(ink.id); rebuildMap();
    var made = { created: null, msg: '' };
    try { made = createShapeFromWorldRec(rec, rawW); } catch (_) { made = { created: null, msg: '' }; }
    if (!made.created) { hist.pop(); addItem({ kind: 'ink', pts: ink.pts, color: INK, lw: 2.4 }); rebuildMap(); afterChange(); return; }
    selection = made.created.id; multiSel = []; fx = null;
    startFx(made.created, scrPts);
    afterChange(); updateDelBtn();
    toast(made.msg + '（由笔迹规整）', 2200, '撤销', undo);
  }
  function finishStroke(pts) {
    if (!pts || pts.length < 3) { schedule(); return; }
    var L = 0;
    for (var i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]);
    if (L < 18) { schedule(); return; }
    var now = performance.now();
    /* multi-stroke: continue from the previous rejected stroke's end (<=14px, <=1.6s) → merge then recognize */
    if (penChain && now - penChain.t <= 1600 && dist(pts[0], penChain.pts[penChain.pts.length - 1]) <= 14) {
      var ch = penChain; penChain = null;
      var comb = ch.pts.concat(pts);
      var rec = null;
      try { rec = recognize(comb); } catch (_) { rec = null; }
      if (rec) { acceptStroke(comb, { inkId: ch.inkId, prefix: '两笔拼接 · ' }); return; }
      if (ch.inkId && getItem(ch.inkId)) {
        pushHistory();
        getItem(ch.inkId).pts = resample(comb, 3.2).map(toWorld);
        penChain = { pts: comb, inkId: ch.inkId, t: now };
        selection = ch.inkId; multiSel = []; fx = null;
        afterChange(); updateDelBtn();
        toast('两笔已连成一条笔迹：继续从收笔处落笔可拼成封闭图形', 1900);
      } else {
        rejectStroke(pts);
        if (selection && getItem(selection) && getItem(selection).kind === 'ink') penChain = { pts: pts, inkId: selection, t: now };
      }
      return;
    }
    penChain = null;
    acceptStroke(pts);
    var sel = selection ? getItem(selection) : null;
    if (sel && sel.kind === 'ink') penChain = { pts: pts, inkId: sel.id, t: performance.now() };
  }

  /* ============================== selection model ============================== */
  function selectedIds() {
    var out = [];
    if (selection && getItem(selection)) out.push(selection);
    for (var i = 0; i < multiSel.length; i++) {
      var id = multiSel[i];
      if (id !== selection && getItem(id) && out.indexOf(id) < 0) out.push(id);
    }
    return out;
  }
  function setSelectionIds(ids) {
    var clean = [];
    (ids || []).forEach(function (id) { if (id && getItem(id) && clean.indexOf(id) < 0) clean.push(id); });
    selection = clean.length ? clean[clean.length - 1] : null;
    multiSel = clean.slice(0, -1);
    closeStylePop();
    updateDelBtn();
    updateHint();
    schedule();
  }
  function selectOnTap(id, shift) {
    if (shift) {
      var ids = selectedIds();
      var i = ids.indexOf(id);
      if (i >= 0) ids.splice(i, 1); else ids.push(id);
      setSelectionIds(ids);
    } else setSelectionIds([id]);
  }
  function isSelected(id) { return id === selection || multiSel.indexOf(id) >= 0; }
  function pruneSelection() {
    multiSel = multiSel.filter(function (id) { return !!getItem(id); });
    if (selection && !getItem(selection)) selection = multiSel.length ? multiSel.pop() : null;
    for (var k in traced) if (!getItem(k)) { delete traced[k]; delete traces[k]; }
    for (var a in pointAnims) if (!getItem(a)) delete pointAnims[a];
  }
  function rectPtIn(p, r) { return p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1; }
  /* Liang-Barsky: does segment ab intersect rect r? */
  function segRectHit(a, b, r) {
    var dx = b.x - a.x, dy = b.y - a.y, t0 = 0, t1 = 1;
    var pp = [-dx, dx, -dy, dy], qq = [a.x - r.x0, r.x1 - a.x, a.y - r.y0, r.y1 - a.y];
    for (var i = 0; i < 4; i++) {
      if (Math.abs(pp[i]) < 1e-12) { if (qq[i] < 0) return false; }
      else {
        var t = qq[i] / pp[i];
        if (pp[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
        else { if (t < t0) return false; if (t < t1) t1 = t; }
      }
    }
    return t0 <= t1;
  }
  function pointInPolyScreen(s, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
      if (((yi > s.y) !== (yj > s.y)) && (s.x < (xj - xi) * (s.y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function ringSamples(it, n) {
    var out = [], i;
    if (it.kind === 'circle') {
      var cg = circleGeom(it); if (!cg) return null;
      var cs = toScreen(cg.c), R = cg.r * view.scale;
      for (i = 0; i < n; i++) { var an = i / n * Math.PI * 2; out.push({ x: cs.x + Math.cos(an) * R, y: cs.y + Math.sin(an) * R }); }
      return out;
    }
    if (it.kind === 'ellipse') {
      var eg = ellipseGeom(it); if (!eg) return null;
      for (i = 0; i < n; i++) out.push(toScreen(ellipsePoint(eg, i / n * Math.PI * 2)));
      return out;
    }
    return null;
  }
  function insideShape(s, it) {
    if (!it) return false;
    if (it.kind === 'polygon') {
      var sp = [];
      for (var i = 0; i < it.pts.length; i++) { var p = ptOf(it.pts[i]); if (!p) return false; sp.push(toScreen(p)); }
      return sp.length >= 3 && pointInPolyScreen(s, sp);
    }
    if (it.kind === 'circle') {
      var cg = circleGeom(it); if (!cg) return false;
      var cs = toScreen(cg.c);
      return Math.hypot(s.x - cs.x, s.y - cs.y) <= cg.r * view.scale - 2;
    }
    if (it.kind === 'ellipse') {
      var eg = ellipseGeom(it); if (!eg) return false;
      var ec = toScreen(eg.c), dx = (s.x - ec.x) / view.scale, dy = -(s.y - ec.y) / view.scale;
      var u = dx * eg.ux + dy * eg.uy, v = -dx * eg.uy + dy * eg.ux;
      return (u * u) / (eg.a * eg.a) + (v * v) / (eg.b * eg.b) < 0.97;
    }
    return false;
  }
  function pickInterior(s) {
    for (var i = scene.items.length - 1; i >= 0; i--) {
      var it = scene.items[i];
      if (OBJ_DRAG_KINDS.indexOf(it.kind) < 0) continue;
      if (insideShape(s, it)) return it;
    }
    return null;
  }
  function cornerInClosedShape(c, it) {
    if (it.kind === 'polygon') {
      var sp = [];
      for (var i = 0; i < it.pts.length; i++) { var p = ptOf(it.pts[i]); if (!p) return false; sp.push(toScreen(p)); }
      return sp.length >= 3 && pointInPolyScreen(c, sp);
    }
    if (it.kind === 'circle') { var cg = circleGeom(it); if (!cg) return false; var cs = toScreen(cg.c); return Math.hypot(c.x - cs.x, c.y - cs.y) < cg.r * view.scale; }
    if (it.kind === 'ellipse') {
      var eg = ellipseGeom(it); if (!eg) return false;
      var ec = toScreen(eg.c), dx = (c.x - ec.x) / view.scale, dy = -(c.y - ec.y) / view.scale;
      var u = dx * eg.ux + dy * eg.uy, v = -dx * eg.uy + dy * eg.ux;
      return (u * u) / (eg.a * eg.a) + (v * v) / (eg.b * eg.b) < 1;
    }
    return false;
  }
  /* marquee hit = geometry intersects the box (not "anchor point inside box") */
  function boxHitItem(it, r) {
    var i, a, b, sp, cs = [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }];
    if (it.kind === 'point') { if (!isFinite(it.x) || !isFinite(it.y)) return false; return rectPtIn(toScreen(it), r); }
    if (it.kind === 'text') { var tb = textBox(it); return tb.x <= r.x1 && tb.x + tb.w >= r.x0 && tb.y <= r.y1 && tb.y + tb.h >= r.y0; }
    if (it.kind === 'segment') { a = ptOf(it.p1); b = ptOf(it.p2); return !!(a && b && segRectHit(toScreen(a), toScreen(b), r)); }
    if (it.kind === 'line') {
      var g = lineGeom(it); if (!g) return false;
      var cl = clipLineScreen(g); if (!cl) return false;
      return segRectHit({ x: cl[0], y: cl[1] }, { x: cl[2], y: cl[3] }, r);
    }
    if (it.kind === 'circle' || it.kind === 'ellipse') {
      var sm = ringSamples(it, 40); if (!sm) return false;
      for (i = 0; i < sm.length; i++) if (rectPtIn(sm[i], r)) return true;
      for (i = 0; i < 4; i++) if (cornerInClosedShape(cs[i], it)) return true;
      return false;
    }
    if (it.kind === 'polygon') {
      sp = [];
      for (i = 0; i < it.pts.length; i++) { var p = ptOf(it.pts[i]); if (!p) return false; sp.push(toScreen(p)); }
      for (i = 0; i < sp.length; i++) { if (rectPtIn(sp[i], r)) return true; if (segRectHit(sp[i], sp[(i + 1) % sp.length], r)) return true; }
      for (i = 0; i < 4; i++) if (cornerInClosedShape(cs[i], it)) return true;
      return false;
    }
    if (it.kind === 'conic') {
      var brs = conicBranches(it); if (!brs) return false;
      for (var bi = 0; bi < brs.length; bi++) for (i = 0; i < brs[bi].length; i++) if (rectPtIn(toScreen(brs[bi][i]), r)) return true;
      return false;
    }
    if (it.kind === 'locus' || it.kind === 'ink') {
      var pts = it.pts || [];
      for (i = 0; i < pts.length; i++) if (rectPtIn(toScreen(pts[i]), r)) return true;
      return false;
    }
    if (it.kind === 'angle') {
      var A = ptOf(it.a), B = ptOf(it.b), C = ptOf(it.c);
      return !!(A && B && C && (rectPtIn(toScreen(A), r) || rectPtIn(toScreen(B), r) || rectPtIn(toScreen(C), r)));
    }
    if (it.kind === 'tangent') {
      var tgT = tangentGeom(it); if (!tgT) return false;
      var clT = clipLineScreen({ a: { x: tgT.x, y: tgT.y }, d: { x: 1, y: tgT.k } });
      if (!clT) return false;
      return segRectHit({ x: clT[0], y: clT[1] }, { x: clT[2], y: clT[3] }, r);
    }
    return false;
  }
  /* group drag: union of free roots of all selected objects; locked points stay put */
  function startGroupDrag(ids, e, s) {
    var seen = {}, roots = [];
    (ids || []).forEach(function (id) {
      collectFreeRoots([id]).forEach(function (r) { if (r.lock || seen[r.id]) return; seen[r.id] = 1; roots.push({ it: r, x: r.x, y: r.y }); });
    });
    if (!roots.length) return false;
    objDrag = { ids: (ids || []).slice(), pointerId: e.pointerId, x0: s.x, y0: s.y, shiftKey: !!e.shiftKey, roots: roots, moved: false, pushed: false };
    return true;
  }
  function applyBoxSelect(bs) {
    var x0 = Math.min(bs.x0, bs.x1), x1 = Math.max(bs.x0, bs.x1), y0 = Math.min(bs.y0, bs.y1), y1 = Math.max(bs.y0, bs.y1);
    var rect = { x0: x0, y0: y0, x1: x1, y1: y1 };
    var picked = bs.additive ? selectedIds() : [];
    for (var i = 0; i < scene.items.length; i++) {
      var it = scene.items[i];
      if (it.kind === 'xform') continue;
      if (boxHitItem(it, rect) && picked.indexOf(it.id) < 0) picked.push(it.id);
    }
    if (!picked.length) { if (!bs.additive) setSelectionIds([]); return; }
    setSelectionIds(picked);
    if (picked.length > 1) toast('已选 ' + picked.length + ' 个对象（拖动任一选中对象整体移动 / 改色 / 删除）', 1800);
  }
  function clearHoldTimer() { if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; } }
  function setBoxMode(on) {
    boxMode = !!on;
    try { localStorage.setItem(BOX_KEY, boxMode ? '1' : '0'); } catch (_) {}
    var b = $('#boxModeBtn'); if (b) b.classList.toggle('on', boxMode);
    boxSel = null; clearHoldTimer();
    updateHint(); schedule();
  }
  function syncRecogBtn() {
    var b = $('#recogBtn'); if (!b) return;
    b.textContent = '手绘规整：' + RECOG_NAMES[recogLevel];
  }
  function setRecogLevel(l) {
    if (!RECOG_TOL[l]) return false;
    recogLevel = l;
    try { localStorage.setItem(RECOG_KEY, l); } catch (_) {}
    syncRecogBtn();
    return true;
  }
  function cycleRecogLevel() {
    var order = ['standard', 'loose', 'strict'];
    var i = order.indexOf(recogLevel);
    setRecogLevel(order[(i + 1) % order.length]);
    toast('手绘规整：' + RECOG_NAMES[recogLevel] + (recogLevel === 'loose' ? '（弧边三角形更容易判为三角形）' : recogLevel === 'strict' ? '（更贴合笔迹，少规整）' : '（默认）'), 1900);
  }
  function copySelection(silent) {
    var ids = selectedIds();
    if (!ids.length) { if (!silent) toast('先选中要复制的对象，再按 Ctrl+C', 1400); return false; }
    var set = {}, stack = ids.slice();
    while (stack.length) {
      var id = stack.pop();
      if (!id || set[id]) continue;
      var it = getItem(id);
      if (!it) continue;
      set[id] = true;
      var rs = refsOf(it);
      for (var i = 0; i < rs.length; i++) if (rs[i] && getItem(rs[i]) && !set[rs[i]]) stack.push(rs[i]);
    }
    var items = scene.items.filter(function (it) { return set[it.id]; });
    clipboard = { items: JSON.parse(JSON.stringify(items)), top: ids.slice(), n: 0 };
    if (!silent) toast('已复制 ' + ids.length + ' 个选中对象（含依赖共 ' + items.length + ' 个元素）· Ctrl+V 粘贴', 1700);
    return true;
  }
  function remapIds(obj, map) {
    if (Array.isArray(obj)) {
      for (var i = 0; i < obj.length; i++) {
        if (typeof obj[i] === 'string') { if (map[obj[i]]) obj[i] = map[obj[i]]; }
        else if (obj[i] && typeof obj[i] === 'object') remapIds(obj[i], map);
      }
      return;
    }
    if (!obj || typeof obj !== 'object') return;
    for (var k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      if (k === 'text' || k === 'label' || k === 'expr' || k === 'color' || k === 'id') continue;
      var v = obj[k];
      if (typeof v === 'string') { if (map[v]) obj[k] = map[v]; }
      else if (v && typeof v === 'object') remapIds(v, map);
    }
  }
  function pasteClipboard() {
    if (!clipboard || !clipboard.items || !clipboard.items.length) { toast('剪贴板为空：先选中对象按 Ctrl+C 复制', 1400); return false; }
    pushHistory();
    clipboard.n += 1;
    var off = 0.6 * clipboard.n;
    var map = {}, created = [];
    clipboard.items.forEach(function (src) {
      var c = JSON.parse(JSON.stringify(src));
      delete c.id;
      var added = addItem(c);
      map[src.id] = added.id;
      created.push(added);
    });
    created.forEach(function (c) { remapIds(c, map); });
    created.forEach(function (c) {
      if (c.kind === 'point' && isFinite(c.x) && isFinite(c.y)) { c.x += off; c.y -= off; }
      else if (c.kind === 'text') { c.x += off; c.y -= off; }
      if (c.pts && Array.isArray(c.pts) && c.pts.length && typeof c.pts[0] === 'object') {
        c.pts = c.pts.map(function (p) { return { x: p.x + off, y: p.y - off }; });
      }
    });
    computeAll();
    var selNew = clipboard.top.map(function (id) { return map[id]; }).filter(Boolean);
    if (selNew.length) setSelectionIds(selNew);
    afterChange();
    toast('已粘贴 ' + selNew.length + ' 个对象（偏移 ' + off.toFixed(1) + '；可继续 Ctrl+V）', 1600);
    return true;
  }
  function openMiniInput(sp, placeholder, initial, onOk) {
    var inp = $('#miniInput'); if (!inp) return;
    miniEdit = { onOk: onOk };
    inp.value = initial || '';
    inp.placeholder = placeholder || '';
    inp.hidden = false;
    inp.style.left = Math.round(clamp(sp.x, 8, Math.max(8, W - 260))) + 'px';
    inp.style.top = Math.round(clamp(sp.y, 58, Math.max(58, H - 44))) + 'px';
    inp.focus(); inp.select();
    schedule();
  }
  function closeMiniInput(commit) {
    var inp = $('#miniInput'); var me = miniEdit; miniEdit = null;
    if (inp) inp.hidden = true;
    if (commit && me && me.onOk) me.onOk(inp ? inp.value : '');
  }
  function selectAllItems() {
    var ids = [];
    for (var i = 0; i < scene.items.length; i++) {
      var it = scene.items[i];
      if (it.kind === 'xform') continue;
      if (it.kind === 'point' && (!isFinite(it.x) || !isFinite(it.y))) continue;
      ids.push(it.id);
    }
    if (!ids.length) { toast('画布上还没有可选对象', 1200); return; }
    setSelectionIds(ids);
    toast('已全选 ' + ids.length + ' 个对象（拖动任一选中对象整体移动）', 1600);
  }
  function nudgeSelection(key, px) {
    var ids = selectedIds(); if (!ids.length) return;
    var seen = {}, roots = [];
    ids.forEach(function (id) { collectFreeRoots([id]).forEach(function (r) { if (r.lock || seen[r.id]) return; seen[r.id] = 1; roots.push(r); }); });
    if (!roots.length) { toast('选中对象没有可移动的自由点', 1300); return; }
    pushHistory();
    var d = (px || 1) / view.scale;
    var dx = key === 'arrowleft' ? -d : key === 'arrowright' ? d : 0;
    var dy = key === 'arrowup' ? d : key === 'arrowdown' ? -d : 0;
    roots.forEach(function (r) { r.x += dx; r.y += dy; });
    computeAll(); refreshLoci(); persist(); schedule();
  }

  /* ============================== mutations / UI sync ============================== */
  function updateEmpty() {
    var has = scene.items.length + scene.funcs.length + scene.seqs.length > 0;
    document.body.classList.toggle('has-content', has);
  }
  function updateDelBtn() { $('#delBtn').disabled = !selectedIds().length; }
  function afterChange() {
    computeAll();
    refreshLoci();
    pruneSelection();
    updateEmpty(); updateDelBtn(); updateHistBtns();
    renderConicList(); renderXformList(); renderParamStrip();
    if (analysis) refreshAnalysis();
    persist();
    schedule();
  }
  function reflectCleanup() {
    traces = {}; traced = {}; pointAnims = {};
    if (pointAnimRaf) { cancelAnimationFrame(pointAnimRaf); pointAnimRaf = 0; }
    closeStylePop();
  }
  function removeWithDependents(id) {
    var kill = {}; kill[id] = true;
    var changed = true;
    while (changed) {
      changed = false;
      for (var i = 0; i < scene.items.length; i++) {
        var it = scene.items[i];
        if (kill[it.id]) continue;
        var refs = refsOf(it);
        for (var j = 0; j < refs.length; j++) {
          if (kill[refs[j]]) { kill[it.id] = true; changed = true; break; }
        }
      }
    }
    scene.items = scene.items.filter(function (it) { return !kill[it.id]; });
    rebuildMap();
  }
  function deleteSelected() {
    var ids = selectedIds();
    if (!ids.length) return;
    pushHistory();
    for (var i = 0; i < ids.length; i++) removeWithDependents(ids[i]);
    selection = null; multiSel = [];
    fx = null;
    afterChange();
  }
  function clearAll() {
    if (!scene.items.length && !scene.funcs.length && !scene.seqs.length) return;
    pushHistory();
    scene.items = []; scene.funcs = []; scene.seqs = []; scene.map = new Map();
    selection = null; multiSel = []; pending.points = []; pending.objs = []; fx = null; penChain = null; reflectCleanup();
    stopParamAnims(true);
    if (limitDemo) closeSeqLimitDemo();
    renderFnList(); renderSeqList();
    afterChange();
    toast('已清空画板', 4500, '撤销', function () { undo(); });
  }
  function requestClear() {
    var btn = $('#clearBtn'); if (!btn) { clearAll(); return; }
    var now = Date.now();
    if (clearArmedUntil && now < clearArmedUntil) {
      clearTimeout(clearTimer); clearArmedUntil = 0;
      btn.classList.remove('armed'); btn.textContent = '清空';
      clearAll();
      return;
    }
    clearArmedUntil = now + 2600;
    btn.classList.add('armed'); btn.textContent = '再点确认';
    toast('再点一次「清空」确认；清空后 4 秒内可点撤销', 2200);
    clearTimeout(clearTimer);
    clearTimer = setTimeout(function () {
      clearArmedUntil = 0;
      btn.classList.remove('armed'); btn.textContent = '清空';
    }, 2600);
  }
  function pickOrCreatePoint(s, w) {
    return acquirePointAt(s, w);
  }
  function finishPolygon() {
    var ids = pending.points.slice();
    pending.points = [];
    if (ids.length < 3) return;
    pushHistory();
    var madePoly = addItem({ kind: 'polygon', pts: ids, color: ACCENT });
    finishTool(madePoly.id);
  }

  var HINTS = {
    move: '拖动空白平移 · 双指缩放 · 拖动点改变图形',
    pen: '手绘：圆 / 椭圆 / 线段 / 矩形 / 三角形（抬笔自动规整）',
    point: '点空白处加点；点在线 / 圆上吸附为可拖动点；点在函数曲线上可沿曲线滑动',
    segment: '依次点两个点（空白处会自动新建点）',
    line: '依次点两个点，生成一条直线',
    circle: '先点圆心，再点圆上一点',
    polygon: '依次点选顶点，点回起点闭合（至少 3 个点）',
    midpoint: '点一条线段，或依次点两个点',
    intersect: '依次点两个对象（线、线段或圆）',
    perp: '先点一条线，再点一个点',
    para: '先点一条线，再点一个点',
    conic: '先点焦点（空白处会新建点），再点一条直线或线段作为准线',
    locus: '先点轨迹上的动点，再点驱动它的可滑动点',
    xform: '先定义变换：平移向量 / 对称轴 / 中心',
    eraser: '橡皮擦：按住拖动，整笔擦除笔迹 / 图形 / 点（可选色块与删除按钮改单个）',
    angle: '角度：依次点角的边点、顶点、另一边点（空白处自动新建点）',
    mark: '关系标记：选上方「等长 / 平行」，再点线段或直线；再点循环 1→2→取消',
    text: '文字批注：点画布输入文字，Enter 确定；点已有文字可修改',
    rect: '矩形：按住拖拽画矩形（Shift 正方形）；单击两点也可',
    ellipse: '椭圆：按住拖出矩形范围生成椭圆（中心 + 长轴 / 短轴）'
  };
  function updateXformBar() {
    var bar = $('#xformBar'); if (!bar) return;
    var btns = bar.querySelectorAll('.xm[data-xmode]');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].dataset.xmode === xfMode);
    var pa = $('#xparamAngle'), pk = $('#xparamK'), tip = $('#xftip');
    if (pa) pa.hidden = xfMode !== 'rotate';
    if (pk) pk.hidden = xfMode !== 'dilate';
    if (tip) tip.textContent = pending.xf ? '再点要变换的图形' : xformBarTip();
    var ai = $('#xfAngle'); if (ai && document.activeElement !== ai) ai.value = String(xfAngle);
    var ki = $('#xfK'); if (ki && document.activeElement !== ki) ki.value = String(xfK);
    if (tool === 'xform') updateHint();
  }
  function syncToolButtons() {
    var btns = document.querySelectorAll('.tbtn[data-tool]');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('active', !mode3d && btns[i].dataset.tool === tool);
    var activeName = '';
    for (var k = 0; k < TOOL_MENU.length; k++) if (TOOL_MENU[k].tool === tool) activeName = TOOL_MENU[k].name;
    var more = $('#moreToolsBtn');
    if (more) {
      more.classList.toggle('active', toolMenuOpen || !!activeName);
      more.textContent = activeName ? ('更多：' + activeName + ' ▾') : '更多 ▾';
      more.setAttribute('aria-expanded', toolMenuOpen ? 'true' : 'false');
    }
    var items = document.querySelectorAll('#toolMenu .tmenu-item');
    for (var j = 0; j < items.length; j++) items[j].classList.toggle('on', items[j].dataset.tool === tool);
  }
  function closeToolMenu() {
    if (!toolMenuOpen) return;
    toolMenuOpen = false;
    var tm = $('#toolMenu'); if (tm) tm.hidden = true;
    document.body.classList.remove('tool-menu-open');
    syncToolButtons();
  }
  function openToolMenu() {
    var tm = $('#toolMenu'); if (!tm) return;
    closePopoverMenusFor(tm);
    toolMenuOpen = true; tm.hidden = false;
    document.body.classList.add('tool-menu-open');
    syncToolButtons();
  }
  function closePopoverMenusFor(except) { if (except) return; }
  function closeDisplayMenu() {
    var m = $('#displayMenu'), b = $('#displayBtn');
    if (m) m.hidden = true;
    if (b) { b.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); }
  }
  function resetView2D() {
    view.cx = 0; view.cy = 0; view.scale = 64;
    schedule();
    toast('视图已复位到原点（100%）', 1200);
  }
  function eraseAt(s, r) {
    var target = hitPoint(s, r + 4) || hitShape(s, r);
    if (!target || target.kind === 'xform') return false;
    pushHistory();
    removeWithDependents(target.id);
    rebuildMap();
    if (selection && !scene.map.get(selection)) selection = null;
    afterChange();
    return true;
  }
  function selectionAnchorScreen(it) {
    if (!it) return null;
    if (it.kind === 'point') return isFinite(it.x) && isFinite(it.y) ? toScreen(it) : null;
    if (it.kind === 'segment') {
      var a = ptOf(it.p1), b = ptOf(it.p2); if (!a || !b) return null;
      var sa = toScreen(a), sb = toScreen(b);
      return { x: (sa.x + sb.x) / 2, y: (sa.y + sb.y) / 2 };
    }
    if (it.kind === 'circle') { var cg = circleGeom(it); return cg ? toScreen(cg.c) : null; }
    if (it.kind === 'ellipse') { var eg = ellipseGeom(it); return eg ? toScreen(eg.c) : null; }
    if (it.kind === 'line') {
      var g = lineGeom(it); if (!g) return null;
      var L2 = g.d.x * g.d.x + g.d.y * g.d.y; if (L2 < 1e-12) return null;
      var t = ((view.cx - g.a.x) * g.d.x + (view.cy - g.a.y) * g.d.y) / L2;
      return toScreen({ x: g.a.x + t * g.d.x, y: g.a.y + t * g.d.y });
    }
    if (it.kind === 'polygon') {
      var sx = 0, sy = 0, n = 0;
      for (var i = 0; i < it.pts.length; i++) { var p = ptOf(it.pts[i]); if (!p) continue; var sp = toScreen(p); sx += sp.x; sy += sp.y; n++; }
      return n ? { x: sx / n, y: sy / n } : null;
    }
    if (it.kind === 'conic') { var cg2 = conicGeom(it); return cg2 ? toScreen(conicVertexWorld(cg2)) : null; }
    if (it.kind === 'locus') return it.pts && it.pts.length ? toScreen(it.pts[Math.floor(it.pts.length / 2)]) : null;
    if (it.kind === 'ink') return it.pts && it.pts.length ? toScreen(it.pts[Math.floor(it.pts.length / 2)]) : null;
    if (it.kind === 'text') { var tb = textBox(it); return { x: tb.x + tb.w / 2, y: tb.y + tb.h / 2 }; }
    if (it.kind === 'angle') { var ag2 = angleGeom(it); return ag2 ? toScreen(ag2.B) : null; }
    return null;
  }
  /* ============================== selection transform handles (scale / rotate) ============================== */
  /* movable free roots owned by the selected objects themselves (derived points do not add handles) */
  function transformRoots(ids) {
    var seen = {}, out = [];
    function push(p) { if (p && p.kind === 'point' && !p.dep && !p.lock && !seen[p.id]) { seen[p.id] = 1; out.push(p); } }
    (ids || []).forEach(function (id) {
      var it = getItem(id); if (!it) return;
      if (it.kind === 'point') { push(it); }
      else if (it.kind === 'segment') { push(getItem(it.p1)); push(getItem(it.p2)); }
      else if (it.kind === 'line' && it.def && it.def.type === '2p') { push(getItem(it.def.p1)); push(getItem(it.def.p2)); }
      else if (it.kind === 'circle' || it.kind === 'ellipse') {
        push(getItem(it.p1)); push(getItem(it.p2)); if (it.p3) push(getItem(it.p3));
      } else if (it.kind === 'polygon') {
        for (var i = 0; i < it.pts.length; i++) push(getItem(it.pts[i]));
      }
    });
    return out;
  }
  function selectionVisualBounds(ids) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, has = false;
    function add(sp) {
      if (!sp || !isFinite(sp.x) || !isFinite(sp.y)) return;
      has = true;
      if (sp.x < x0) x0 = sp.x; if (sp.x > x1) x1 = sp.x;
      if (sp.y < y0) y0 = sp.y; if (sp.y > y1) y1 = sp.y;
    }
    (ids || []).forEach(function (id) {
      var it = getItem(id); if (!it) return;
      if (it.kind === 'point') add(toScreen(it));
      else if (it.kind === 'segment') { var a = ptOf(it.p1), b = ptOf(it.p2); if (a) add(toScreen(a)); if (b) add(toScreen(b)); }
      else if (it.kind === 'polygon') { for (var i = 0; i < it.pts.length; i++) { var p = ptOf(it.pts[i]); if (p) add(toScreen(p)); } }
      else if (it.kind === 'circle') {
        var cg = circleGeom(it);
        if (cg) { var sc = toScreen(cg.c), rr = cg.r * view.scale; add({ x: sc.x - rr, y: sc.y - rr }); add({ x: sc.x + rr, y: sc.y + rr }); }
      } else if (it.kind === 'ellipse') {
        var eg = ellipseGeom(it);
        if (eg) for (var k = 0; k < 24; k++) add(toScreen(ellipsePoint(eg, k / 24 * Math.PI * 2)));
      }
    });
    if (!has) return null;
    var pad = 6;
    return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
  }
  function transformHandleGeom() {
    if (mode3d || tool !== 'move' || paramBindMode) return null;
    var ids = selectedIds(); if (!ids.length) return null;
    var roots = transformRoots(ids); if (roots.length < 2) return null;
    var b = selectionVisualBounds(ids); if (!b) return null;
    if (b.x1 - b.x0 < 18 && b.y1 - b.y0 < 18) return null;
    var cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    var off = 10 / Math.SQRT2;
    var nw = { x: b.x0 - off, y: b.y0 - off }, ne = { x: b.x1 + off, y: b.y0 - off };
    var se = { x: b.x1 + off, y: b.y1 + off }, sw = { x: b.x0 - off, y: b.y1 + off };
    var rot = { x: cx, y: b.y0 - 26 };
    if (rot.y < 58) rot = { x: cx, y: b.y1 + 26 };
    return { b: b, center: { x: cx, y: cy }, nw: nw, ne: ne, se: se, sw: sw, rot: rot };
  }
  function hitTransformHandle(s) {
    var h = transformHandleGeom(); if (!h) return null;
    var touch = document.body.classList.contains('touch-board');
    var R = touch ? 17 : 10;
    if (Math.hypot(s.x - h.rot.x, s.y - h.rot.y) <= R + 2) return { type: 'rotate', point: h.rot, geom: h };
    var cs = [['nw', h.nw], ['ne', h.ne], ['se', h.se], ['sw', h.sw]];
    for (var i = 0; i < 4; i++) if (Math.hypot(s.x - cs[i][1].x, s.y - cs[i][1].y) <= R) return { type: 'scale', corner: cs[i][0], point: cs[i][1], geom: h };
    return null;
  }
  function drawTransformHandles() {
    var h = transformHandleGeom(); if (!h) return;
    var b = h.b, touch = document.body.classList.contains('touch-board');
    ctx.save();
    ctx.setLineDash([5, 4]); ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(47, 107, 255, 0.55)';
    ctx.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(h.center.x, b.y1); ctx.lineTo(h.rot.x, h.rot.y + 9);
    ctx.strokeStyle = 'rgba(47, 107, 255, 0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
    var hs = touch ? 14 : 9;
    [h.nw, h.ne, h.se, h.sw].forEach(function (c) {
      ctx.beginPath(); ctx.rect(c.x - hs / 2, c.y - hs / 2, hs, hs);
      ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.8; ctx.strokeStyle = '#2f6bff'; ctx.stroke();
    });
    var rr = touch ? 12 : 10;
    ctx.beginPath(); ctx.arc(h.rot.x, h.rot.y, rr, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.8; ctx.strokeStyle = '#2f6bff'; ctx.stroke();
    ctx.beginPath(); ctx.arc(h.rot.x, h.rot.y, rr * 0.5, -Math.PI * 0.85, Math.PI * 0.5);
    ctx.strokeStyle = '#2f6bff'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(h.rot.x - 0.5, h.rot.y - rr * 0.5); ctx.lineTo(h.rot.x + 2.4, h.rot.y - rr * 0.5 + 0.4);
    ctx.stroke();
    ctx.restore();
  }
  function startTransformDrag(hit, e, s) {
    var ids = selectedIds().slice();
    var roots = transformRoots(ids);
    var h = hit && hit.geom ? hit.geom : transformHandleGeom();
    if (!h || roots.length < 2) return false;
    var center = h.center;
    transformDrag = {
      pointerId: e.pointerId, type: hit.type, corner: hit.corner || null,
      pivotS: { x: center.x, y: center.y }, pivotW: toWorld(center),
      sx: s.x, sy: s.y,
      startAng: Math.atan2(s.y - center.y, s.x - center.x),
      startDist: Math.max(4, Math.hypot(s.x - center.x, s.y - center.y)),
      roots: roots.map(function (r) { return { it: r, x: r.x, y: r.y }; }),
      moved: false, pushed: false
    };
    updateHint(); schedule();
    return true;
  }

  function setTool(t) {
    tool = t; pending.points = []; pending.objs = []; pending.xf = null; objDrag = null; transformDrag = null; drawCreate = null; boxSel = null; clearHoldTimer(); penChain = null;
    if (textEdit) cancelTextEditor();
    if (mode3d) exit3D();
    closeToolMenu();
    var cls = 'tool-' + t + (scene.items.length + scene.funcs.length + scene.seqs.length ? ' has-content' : '');
    if (document.body.classList.contains('touch-board')) cls += ' touch-board';
    if (projectorMode) cls += ' projector';
    document.body.className = cls;
    var xb = $('#xformBar'); if (xb) xb.hidden = t !== 'xform';
    var mkb = $('#markBar'); if (mkb) mkb.hidden = t !== 'mark';
    if (t === 'xform') updateXformBar();
    if (t === 'mark') updateMarkBar();
    syncToolButtons();
    updateHint();
    schedule();
  }
  function updateHint() {
    if (mode3d) return;
    if (paramBindMode) {
      var bh = '绑定参数 ' + (paramBindMode.pname || '') + '：点击画布上的 线段(长度) / 圆(半径) / 直线(斜率) / 点(x；Shift = y 坐标) · Esc 取消';
      var elhb = $('#hint'); if (elhb && elhb.textContent !== bh) elhb.textContent = bh;
      return;
    }
    var h = HINTS[tool] || '';
    if (tool === 'move') {
      var selN = selectedIds().length;
      h = boxMode ? '框选模式：拖空白画框，碰到即选中 · 再按 B 或 Esc 退出（双指仍可缩放平移）' : (HINTS.move + ' · 点图形内部可选中');
      if (selN > 1) h += ' · 已选 ' + selN + ' 项，拖任一选中对象整体移动';
      if (transformHandleGeom() || transformDrag) h += ' · 拖框角缩放 / 拖圆点旋转（Shift 吸附）';
    } else if (tool === 'conic' && pending.objs.length) h = '已选焦点 · 再点一条直线或线段作为准线';
    else if (tool === 'locus' && pending.points.length) h = '已选轨迹点 · 再点驱动它的可滑动点';
    else if (tool === 'xform') {
      var xfNow = pending.xf ? getItem(pending.xf) : null;
      if (xfNow) h = '已定义' + xformKindName(xfNow) + ' · 再点要变换的图形（按 Esc 结束）';
      else if (xfMode === 'translate' && pending.objs.length) h = '已选向量起点 · 再点向量终点';
      else h = xformBarTip();
    } else {
      if (pending.points.length) h += ' · 已选 ' + pending.points.length + ' 个点';
      if (pending.objs.length) h += ' · 已选 1 个对象';
    }
    var elh = $('#hint');
    if (elh.textContent !== h) elh.textContent = h;
  }

  function handleTap(w, s, shift) {
    if (paramBindMode) { bindParamAt(s, w, shift); return; }
    if (tool === 'move') {
      var p = hitPoint(s, 20);
      if (p) { selectOnTap(p.id, shift); return; }
      var o = hitShape(s, 16);
      if (!o) o = pickInterior(s);
      if (o) { selectOnTap(o.id, shift); return; }
      if (!shift) setSelectionIds([]);
      return;
    }
    if (tool === 'point') {
      if (hitPoint(s, 18)) return;
      var vp = hitVirtual(s, 16);
      if (vp) {
        pushHistory();
        addItem({ kind: 'point', dep: 'inter', a: vp.a, b: vp.b, idx: vp.idx, color: ACCENT });
        computeAll(); afterChange();
        toast('已创建交点（可随图形拖动）', 1300);
        return;
      }
      var obj = hitObject(s, 12, true);
      if (obj) {
        pushHistory();
        addItem({ kind: 'point', dep: 'glider', on: obj.id, t: paramOnObject(obj, w), color: ACCENT });
        computeAll(); afterChange();
        toast('已创建可拖动的点（点在对象上）', 1200);
      } else {
        var cf = hitCurve(s, 11);
        pushHistory();
        if (cf) {
          addItem({ kind: 'point', dep: 'curve', fn: cf.fn.id, x: cf.x, y: cf.y, color: ACCENT });
          computeAll(); afterChange();
          toast('已创建函数曲线上的点，可沿曲线拖动', 1300);
        } else {
          addItem({ kind: 'point', x: w.x, y: w.y, dep: null, color: ACCENT });
          afterChange();
        }
      }
      return;
    }
    if (tool === 'segment' || tool === 'line' || tool === 'circle') {
      if (!pending.points.length) pushHistory();
      var pid = pickOrCreatePoint(s, w);
      pending.points.push(pid);
      if (pending.points.length === 2) {
        var a = pending.points[0], b = pending.points[1];
        pending.points = [];
        if (a === b) { toast('需要两个不同的点'); updateHint(); schedule(); return; }
        var madeSL = null;
        if (tool === 'segment') madeSL = addItem({ kind: 'segment', p1: a, p2: b, color: ACCENT });
        else if (tool === 'line') madeSL = addItem({ kind: 'line', def: { type: '2p', p1: a, p2: b }, color: ACCENT });
        else madeSL = addItem({ kind: 'circle', p1: a, p2: b, color: ACCENT });
        finishTool(madeSL.id);
      } else { updateHint(); afterChange(); }
      return;
    }
    if (tool === 'polygon') {
      if (pending.points.length >= 3) {
        var first = getItem(pending.points[0]);
        if (first) {
          var fs = toScreen(first);
          if (Math.hypot(s.x - fs.x, s.y - fs.y) < 28) { finishPolygon(); return; }
        }
      }
      var near = hitPoint(s, 22);
      if (near) {
        if (pending.points.indexOf(near.id) >= 0) return;
        pending.points.push(near.id);
      } else {
        pushHistory();
        var np = addItem({ kind: 'point', x: w.x, y: w.y, dep: null, color: ACCENT });
        pending.points.push(np.id);
      }
      updateHint(); afterChange();
      return;
    }
    if (tool === 'midpoint') {
      var segHit = hitKind(s, 12, ['segment']);
      if (segHit) {
        pushHistory();
        addItem({ kind: 'point', dep: 'mid', a: segHit.p1, b: segHit.p2, color: ACCENT });
        pending.points = []; computeAll(); afterChange(); return;
      }
      var ph = hitPoint(s, 22);
      if (ph) {
        pending.points.push(ph.id);
        if (pending.points.length === 2) {
          var a2 = pending.points[0], b2 = pending.points[1];
          pending.points = [];
          if (a2 !== b2) { pushHistory(); addItem({ kind: 'point', dep: 'mid', a: a2, b: b2, color: ACCENT }); computeAll(); afterChange(); return; }
        }
        updateHint(); schedule();
      }
      return;
    }
    if (tool === 'intersect') {
      var oh = hitObject(s, 14);
      if (!oh) { toast('请点在线、线段或圆上', 1100); return; }
      pending.objs.push(oh.id);
      if (pending.objs.length === 2) {
        var A = getItem(pending.objs[0]), B = getItem(pending.objs[1]);
        pending.objs = [];
        if (!A || !B || A.id === B.id) { toast('请点两个不同的对象', 1100); return; }
        var pts = intersectObjects(A, B);
        if (!pts.length) { toast('这两个对象没有交点', 1200); updateHint(); return; }
        var bi = 0, bd = Infinity;
        for (var i = 0; i < pts.length; i++) { var sp = toScreen(pts[i]); var dd = Math.hypot(sp.x - s.x, sp.y - s.y); if (dd < bd) { bd = dd; bi = i; } }
        pushHistory();
        var ipNew = addItem({ kind: 'point', dep: 'inter', a: A.id, b: B.id, idx: bi, color: ACCENT });
        finishTool(ipNew.id);
      } else { updateHint(); schedule(); }
      return;
    }
    if (tool === 'perp' || tool === 'para') {
      if (!pending.objs.length) {
        var lh = hitKind(s, 14, ['segment', 'line']);
        if (!lh) { toast('先点一条线或线段', 1100); return; }
        pushHistory();
        pending.objs.push(lh.id); updateHint(); return;
      }
      var lineId = pending.objs[0]; pending.objs = [];
      var pid3 = pickOrCreatePoint(s, w);
      var lineNew = addItem({ kind: 'line', def: { type: tool === 'perp' ? 'perp' : 'para', pt: pid3, line: lineId }, color: ACCENT });
      finishTool(lineNew.id);
      return;
    }
    if (tool === 'conic') {
      if (!pending.objs.length) {
        var fpt = hitPoint(s, 22);
        pushHistory();
        if (fpt) pending.objs.push(fpt.id);
        else {
          var fpNew = addItem({ kind: 'point', x: w.x, y: w.y, dep: null, color: ACCENT });
          pending.objs.push(fpNew.id);
          afterChange();
        }
        updateHint(); schedule();
        toast('已选焦点 · 再点一条直线或线段作为准线', 1500);
        return;
      }
      var focusId = pending.objs[0];
      var dirHit = hitKind(s, 16, ['line', 'segment']);
      if (!dirHit) { toast('请点一条直线或线段作为准线', 1500); return; }
      pending.objs = [];
      var conicNew = addItem({ kind: 'conic', focus: focusId, dir: dirHit.id, e: 1, color: ACCENT });
      finishTool(conicNew.id);
      toast('已创建圆锥曲线（e = 1 抛物线）；在右侧面板拖动 e 可变为椭圆 / 双曲线', 2500);
      return;
    }
    if (tool === 'xform') {
      var xfPending = pending.xf ? getItem(pending.xf) : null;
      if (!xfPending) {
        if (xfMode === 'translate') {
          if (!pending.objs.length) {
            var vs = hitPoint(s, 22);
            if (!vs) {
              pushHistory();
              var vpNew = addItem({ kind: 'point', x: w.x, y: w.y, dep: null, color: ACCENT });
              vs = vpNew;
              afterChange();
            }
            pending.objs = [vs.id];
            updateHint(); updateXformBar(); schedule();
            toast('已选向量起点 · 再点向量终点', 1400);
            return;
          }
          var va = pending.objs[0];
          pushHistory();
          var vb = hitPoint(s, 22);
          if (!vb) vb = addItem({ kind: 'point', x: w.x, y: w.y, dep: null, color: ACCENT });
          if (vb.id === va) { hist.pop(); toast('起点与终点不能是同一个点', 1400); return; }
          var xfT = addItem({ kind: 'xform', mode: 'translate', a: va, b: vb.id, color: ACCENT });
          pending.objs = [];
          pending.xf = xfT.id;
          afterChange(); updateHint(); updateXformBar();
          toast('已定义平移向量 · 再点要变换的图形', 1800);
          return;
        }
        if (xfMode === 'reflect') {
          var axHit = hitKind(s, 16, ['line', 'segment']);
          if (!axHit) { toast('请点一条直线或线段作为对称轴（可先用直线 / 线段工具画好）', 2000); return; }
          pushHistory();
          var xfR = addItem({ kind: 'xform', mode: 'reflect', line: axHit.id, color: ACCENT });
          pending.xf = xfR.id;
          afterChange(); updateHint(); updateXformBar();
          toast('已定义对称轴 · 再点要变换的图形', 1800);
          return;
        }
        // rotate / dilate: center point (existing or new)
        var cp = hitPoint(s, 22);
        pushHistory();
        var cId;
        if (cp) cId = cp.id;
        else cId = addItem({ kind: 'point', x: w.x, y: w.y, dep: null, color: ACCENT }).id;
        var xfC = xfMode === 'rotate'
          ? addItem({ kind: 'xform', mode: 'rotate', center: cId, angle: xfAngle, color: ACCENT })
          : addItem({ kind: 'xform', mode: 'dilate', center: cId, k: xfK, color: ACCENT });
        pending.xf = xfC.id;
        afterChange(); updateHint(); updateXformBar();
        toast((xfMode === 'rotate' ? '已定义旋转中心（' + xfAngle + '°）' : '已定义位似中心（k = ' + xfK + '）') + ' · 再点要变换的图形', 1900);
        return;
      }
      // a transform is defined: pick target object
      var tp = hitPoint(s, 20) || hitShape(s, 16);
      if (!tp) { toast('请点要变换的图形：点 / 线段 / 直线 / 圆 / 椭圆 / 多边形', 1500); return; }
      if (tp.kind === 'ink' || tp.kind === 'locus' || tp.kind === 'conic' || tp.kind === 'xform') {
        toast('该类型暂不支持变换（支持点、线段、直线、圆、椭圆、多边形）', 1900);
        return;
      }
      pushHistory();
      var madeId = applyTransform(tp, pending.xf);
      if (!madeId) { hist.pop(); toast('该对象暂不支持变换', 1700); return; }
      selection = madeId; updateDelBtn();
      afterChange(); updateHint(); updateXformBar();
      toast('已生成变换后的图形 · 可继续点其他图形，按 Esc 结束', 1700);
      return;
    }
    if (tool === 'text') {
      var hitTx = hitText(s);
      if (hitTx) { openTextEditor(s, { x: hitTx.x, y: hitTx.y }, hitTx.id); return; }
      openTextEditor(s, w, null);
      return;
    }
    if (tool === 'angle') {
      if (!pending.points.length) pushHistory();
      var ap = pickOrCreatePoint(s, w);
      if (pending.points.indexOf(ap) >= 0) { toast('请选择不同的点', 1200); return; }
      pending.points.push(ap);
      if (pending.points.length === 3) {
        var idsA = pending.points.slice(); pending.points = [];
        var angNew = addItem({ kind: 'angle', a: idsA[0], b: idsA[1], c: idsA[2], color: ACCENT });
        finishTool(angNew.id);
        var agT = angleGeom(angNew);
        toast(agT ? '已标注角度 ' + (Math.round(agT.ang * 1800 / Math.PI) / 10) + '°' : '已创建角度', 1700);
      } else { afterChange(); updateHint(); }
      return;
    }
    if (tool === 'mark') {
      var mh = hitKind(s, 14, ['segment', 'line']);
      if (!mh) { toast('请点一条线段或直线', 1400); return; }
      if (mh.kind === 'line' && (!mh.def || mh.def.type !== '2p')) { toast('请点线段或两点式直线', 1400); return; }
      pushHistory();
      mh.marks = mh.marks || {};
      var curM = mh.marks[markMode] || 0;
      var nextM = (curM + 1) % 3;
      if (nextM) mh.marks[markMode] = nextM; else delete mh.marks[markMode];
      afterChange();
      toast(nextM ? (markMode === 'tick' ? '等长标记 ×' + nextM : '平行标记 ×' + nextM) : '已取消该标记', 1300);
      return;
    }
    if (tool === 'locus') {
      var lp = hitPoint(s, 22);
      if (!lp) { toast('请点轨迹上的动点（由其他点或对象派生的点）', 1600); return; }
      if (!pending.points.length) {
        pending.points = [lp.id];
        updateHint(); schedule();
        toast('已选动点 · 再点驱动它的可滑动点', 1600);
        return;
      }
      var qid = pending.points[0];
      pending.points = [];
      if (qid === lp.id) { updateHint(); schedule(); return; }
      if (!driverDomain(lp)) {
        toast('驱动点需是对象上的点、曲线上的点或直线上的点', 1900);
        updateHint(); schedule();
        return;
      }
      if (!dependsOn(qid, lp.id)) {
        toast('所选动点并不依赖这个驱动点，无法生成轨迹', 1900);
        updateHint(); schedule();
        return;
      }
      pushHistory();
      var locNew = addItem({ kind: 'locus', point: qid, driver: lp.id, color: ACCENT, pts: [] });
      finishTool(locNew.id);
      toast('已生成轨迹：拖动驱动点即可看到动点经过的路径', 1700);
      return;
    }
  }

  /* ============================== function template builder (keypad) ============================== */
  function fbNum(v) {
    if (!isFinite(v)) v = 0;
    var r = Math.round(v * 1e6) / 1e6;
    return String(r === 0 ? 0 : r);
  }
  function fbAdd(expr, v) {
    v = Math.round(v * 1e6) / 1e6;
    if (v === 0) return expr;
    return expr + (v > 0 ? ' + ' + fbNum(v) : ' - ' + fbNum(-v));
  }
  function fbCoef(v, body) {
    v = Math.round(v * 1e6) / 1e6;
    if (v === 1) return body;
    if (v === -1) return '-' + body;
    return fbNum(v) + body;
  }
  function fbAddCoef(expr, v, body) {
    v = Math.round(v * 1e6) / 1e6;
    if (v === 0) return expr;
    return expr + (v > 0 ? ' + ' : ' - ') + fbCoef(Math.abs(v), body);
  }
  function fbShift(h) {
    h = Math.round(h * 1e6) / 1e6;
    if (h === 0) return 'x';
    return h > 0 ? 'x - ' + fbNum(h) : 'x + ' + fbNum(-h);
  }
  var FN_TEMPLATES = [
    {
      id: 'linear', name: '一次函数', form: 'y = kx + b',
      paramExpr: 'k*x + b',
      defaults: { k: 2, b: 1 },
      parts: ['y = ', { s: 'k', sign: 'coef', label: 'k' }, 'x', { s: 'b', sign: 'plus', label: 'b' }],
      build: function (v) { return fbAdd(fbCoef(v.k, 'x'), v.b); },
      check: function (v) { return v.k === 0 ? '一次函数要求 k ≠ 0' : null; }
    },
    {
      id: 'quadv', name: '二次函数（顶点式）', form: 'y = a(x−h)² + k',
      paramExpr: 'a*(x - h)^2 + k',
      defaults: { a: 1, h: 1, k: -2 },
      parts: ['y = ', { s: 'a', sign: 'coef', label: 'a' }, '(x', { s: 'h', sign: 'minus', label: 'h' }, ')²', { s: 'k', sign: 'plus', label: 'k' }],
      build: function (v) { return fbAdd(fbCoef(v.a, '(' + fbShift(v.h) + ')^2'), v.k); },
      check: function (v) { return v.a === 0 ? '二次函数要求 a ≠ 0' : null; }
    },
    {
      id: 'quadg', name: '二次函数（一般式）', form: 'y = ax² + bx + c',
      paramExpr: 'a*x^2 + b*x + c',
      defaults: { a: 1, b: -2, c: -3 },
      parts: ['y = ', { s: 'a', sign: 'coef', label: 'a' }, 'x²', { s: 'b', sign: 'plus', label: 'b' }, 'x', { s: 'c', sign: 'plus', label: 'c' }],
      build: function (v) { return fbAdd(fbAddCoef(fbCoef(v.a, 'x^2'), v.b, 'x'), v.c); },
      check: function (v) { return v.a === 0 ? '二次函数要求 a ≠ 0' : null; }
    },
    {
      id: 'inverse', name: '反比例函数', form: 'y = k / x',
      paramExpr: 'k/x',
      defaults: { k: 2 },
      parts: ['y = ', { s: 'k', sign: 'coef', label: 'k' }, ' / x'],
      build: function (v) {
        var k = Math.round(v.k * 1e6) / 1e6;
        if (k === 1) return '1/x';
        if (k === -1) return '-1/x';
        return fbNum(k) + '/x';
      },
      check: function (v) { return v.k === 0 ? '反比例函数要求 k ≠ 0' : null; }
    },
    {
      id: 'power', name: '幂函数', form: 'y = x^a',
      paramExpr: 'x^(a)',
      defaults: { a: 3 },
      parts: ['y = x', { s: 'a', sign: 'coef', label: '指数 a', cls: 'sup' }],
      build: function (v) { return 'x^(' + fbNum(v.a) + ')'; },
      check: function (v) { return v.a === 0 ? '幂函数要求指数 a ≠ 0' : null; }
    },
    {
      id: 'exp', name: '指数函数', form: 'y = aˣ',
      paramExpr: 'a^x',
      defaults: { a: 2 },
      parts: ['y = ', { s: 'a', sign: 'coef', label: '底数 a' }, { sup: 'x' }],
      build: function (v) { return fbNum(v.a) + '^x'; },
      check: function (v) {
        if (v.a <= 0) return '指数函数要求底数 a > 0';
        if (v.a === 1) return '指数函数要求底数 a ≠ 1';
        return null;
      }
    },
    {
      id: 'log', name: '对数函数', form: 'y = logₐ x',
      paramExpr: 'log(x, a)',
      defaults: { a: 2 },
      parts: ['y = log', { s: 'a', sign: 'coef', label: '底数 a', cls: 'sub' }, ' x'],
      build: function (v) { return 'log(x, ' + fbNum(v.a) + ')'; },
      check: function (v) {
        if (v.a <= 0) return '对数函数要求底数 a > 0';
        if (v.a === 1) return '对数函数要求底数 a ≠ 1';
        return null;
      }
    },
    {
      id: 'sine', name: '正弦型函数', form: 'y = A sin(ωx + φπ)',
      paramExpr: 'A*sin(w*x + p*pi)',
      defaults: { A: 2, w: 1, p: 0 },
      parts: ['y = ', { s: 'A', sign: 'coef', label: '振幅 A' }, ' sin(', { s: 'w', sign: 'coef', label: 'ω' }, 'x', { s: 'p', sign: 'plus', label: 'φ（×π）' }, 'π)'],
      build: function (v) { var inner = fbAddCoef(fbCoef(v.w, 'x'), v.p, 'pi'); return fbCoef(v.A, 'sin(' + inner + ')'); },
      check: function (v) {
        if (v.A === 0) return '正弦型函数要求 A ≠ 0';
        if (v.w === 0) return '正弦型函数要求 ω ≠ 0';
        return null;
      },
      note: 'φ 以 π 为单位：填 0.5 表示 π/2，填 −1 表示 −π'
    },
    {
      id: 'cosine', name: '余弦型函数', form: 'y = A cos(ωx + φπ)',
      paramExpr: 'A*cos(w*x + p*pi)',
      defaults: { A: 1, w: 2, p: 0 },
      parts: ['y = ', { s: 'A', sign: 'coef', label: '振幅 A' }, ' cos(', { s: 'w', sign: 'coef', label: 'ω' }, 'x', { s: 'p', sign: 'plus', label: 'φ（×π）' }, 'π)'],
      build: function (v) { var inner = fbAddCoef(fbCoef(v.w, 'x'), v.p, 'pi'); return fbCoef(v.A, 'cos(' + inner + ')'); },
      check: function (v) {
        if (v.A === 0) return '余弦型函数要求 A ≠ 0';
        if (v.w === 0) return '余弦型函数要求 ω ≠ 0';
        return null;
      },
      note: 'φ 以 π 为单位：填 0.5 表示 π/2，填 −1 表示 −π'
    },
    {
      id: 'abs', name: '绝对值函数', form: 'y = a|x − h| + k',
      paramExpr: 'a*abs(x - h) + k',
      defaults: { a: 1, h: 0, k: 0 },
      parts: ['y = ', { s: 'a', sign: 'coef', label: 'a' }, '|x', { s: 'h', sign: 'minus', label: 'h' }, '|', { s: 'k', sign: 'plus', label: 'k' }],
      build: function (v) { return fbAdd(fbCoef(v.a, 'abs(' + fbShift(v.h) + ')'), v.k); },
      check: function (v) { return v.a === 0 ? '绝对值函数要求 a ≠ 0' : null; }
    },
    {
      id: 'sqrt', name: '根式函数', form: 'y = a√(x − h) + k',
      paramExpr: 'a*sqrt(x - h) + k',
      defaults: { a: 1, h: 0, k: 0 },
      parts: ['y = ', { s: 'a', sign: 'coef', label: 'a' }, '√(x', { s: 'h', sign: 'minus', label: 'h' }, ')', { s: 'k', sign: 'plus', label: 'k' }],
      build: function (v) { return fbAdd(fbCoef(v.a, 'sqrt(' + fbShift(v.h) + ')'), v.k); },
      check: function (v) { return v.a === 0 ? '根式函数要求 a ≠ 0' : null; }
    },
    {
      id: 'tan', name: '正切函数', form: 'y = tan(x)',
      defaults: {},
      parts: ['y = tan(x)'],
      build: function () { return 'tan(x)'; },
      check: function () { return null; },
      note: '此模板没有可调参数，直接点「生成函数」'
    }
  ];
  var fnBuild = null;
  var FN_BUILD_HINT = '点公式中的数值选中参数，用九宫格输入；± 切换正负';
  function fnTplById(id) {
    for (var i = 0; i < FN_TEMPLATES.length; i++) if (FN_TEMPLATES[i].id === id) return FN_TEMPLATES[i];
    return null;
  }
  function fnTplKeys(tpl) {
    var keys = [], seen = {};
    tpl.parts.forEach(function (p) {
      if (!p || typeof p !== 'object' || !p.s || seen[p.s]) return;
      seen[p.s] = true;
      keys.push({ key: p.s, label: p.label || p.s });
    });
    return keys;
  }
  function fnDraftValues() {
    var vals = {};
    if (!fnBuild) return vals;
    fnBuild.keys.forEach(function (k) {
      var d = fnBuild.draft[k.key] || { mag: '0', neg: false };
      var n = parseFloat(d.mag === '' ? '0' : d.mag);
      if (!isFinite(n)) n = 0;
      if (d.neg && n !== 0) n = -n;
      vals[k.key] = n;
    });
    return vals;
  }
  function fnSlotMeta(key) {
    if (!fnBuild) return null;
    for (var i = 0; i < fnBuild.keys.length; i++) if (fnBuild.keys[i].key === key) return fnBuild.keys[i];
    return null;
  }
  function setFnNote(text, isErr) {
    var n = $('#fbNote'); if (!n) return;
    n.textContent = text || '';
    n.classList.toggle('err', !!isErr);
  }
  function renderFnFormula() {
    var box = $('#fbFormula'); if (!box || !fnBuild || !fnBuild.tpl) return;
    box.textContent = '';
    var draft = fnBuild.draft;
    fnBuild.tpl.parts.forEach(function (part) {
      if (typeof part === 'string') { box.appendChild(el('span', 'fb-lit', part)); return; }
      if (!part || typeof part !== 'object') return;
      if (part.sup != null) { box.appendChild(el('span', 'fb-sup', String(part.sup))); return; }
      if (!part.s) return;
      var d = draft[part.s]; if (!d) return;
      var mag = d.mag === '' ? '0' : d.mag;
      var num = parseFloat(mag); if (!isFinite(num)) num = 0;
      var negEff = d.neg && num !== 0;
      var mode = part.sign || 'coef';
      if (mode === 'plus') box.appendChild(el('span', 'fb-sign', negEff ? '−' : '+'));
      else if (mode === 'minus') box.appendChild(el('span', 'fb-sign', negEff ? '+' : '−'));
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fb-slot' + (part.cls ? ' ' + part.cls : '') + (fnBuild.active === part.s ? ' active' : '');
      b.dataset.slot = part.s;
      b.title = '点此参数后用九宫格输入数字';
      b.textContent = (mode === 'plus' || mode === 'minus') ? mag : ((negEff ? '−' : '') + mag);
      b.addEventListener('click', function () { activateFnSlot(part.s); });
      box.appendChild(b);
    });
  }
  function renderFnLcd() {
    var lcd = $('#fbLcd'), pad = $('#fbPad'); if (!lcd || !pad || !fnBuild) return;
    var d = fnBuild.active ? fnBuild.draft[fnBuild.active] : null;
    if (!d) { lcd.hidden = true; pad.hidden = true; return; }
    lcd.hidden = false; pad.hidden = false;
    var meta = fnSlotMeta(fnBuild.active) || { label: fnBuild.active };
    var mag = d.mag === '' ? '0' : d.mag;
    var num = parseFloat(mag); if (!isFinite(num)) num = 0;
    $('#fbLcdLabel').textContent = meta.label + ' =';
    $('#fbLcdVal').textContent = (d.neg && num !== 0 ? '−' : '') + mag;
  }
  function renderFnBuilder() {
    if (!fnBuild) return;
    var list = $('#fbTemplates'), edit = $('#fbEdit'), gen = $('#fbGenerate');
    if (!list || !edit) return;
    var tpl = fnBuild.tpl;
    if (fnBuild.view === 'list' || !tpl) {
      list.hidden = false; edit.hidden = true; gen.hidden = true;
      $('#fbSub').textContent = '选择模板 → 点公式中的数值 → 九宫格填数';
      return;
    }
    list.hidden = true; edit.hidden = false; gen.hidden = false;
    $('#fbSub').textContent = tpl.name + ' · ' + tpl.form;
    renderFnFormula();
    renderFnLcd();
    setFnNote(tpl.note || FN_BUILD_HINT, false);
  }
  function activateFnSlot(key) {
    if (!fnBuild || !fnBuild.draft[key]) return;
    fnBuild.active = key;
    fnBuild.draft[key].fresh = true;
    renderFnFormula(); renderFnLcd();
    setFnNote((fnBuild.tpl && fnBuild.tpl.note) || FN_BUILD_HINT, false);
  }
  function fnEditChanged() {
    renderFnFormula(); renderFnLcd();
    setFnNote((fnBuild.tpl && fnBuild.tpl.note) || FN_BUILD_HINT, false);
  }
  function fnInputChar(ch) {
    if (!fnBuild || !fnBuild.active) return;
    var d = fnBuild.draft[fnBuild.active]; if (!d) return;
    if (ch === '.') {
      if (d.mag.indexOf('.') >= 0) return;
      if (d.fresh) { d.mag = '0.'; d.fresh = false; }
      else if (d.mag === '') d.mag = '0.';
      else if (d.mag.length < 8) d.mag += '.';
    } else {
      if (d.fresh) { d.mag = ch; d.fresh = false; }
      else if (d.mag === '' || d.mag === '0') d.mag = ch;
      else if (d.mag.length < 8) d.mag += ch;
    }
    fnEditChanged();
  }
  function fnToggleSign() {
    if (!fnBuild || !fnBuild.active) return;
    var d = fnBuild.draft[fnBuild.active]; if (!d) return;
    d.neg = !d.neg;
    fnEditChanged();
  }
  function fnBackspace() {
    if (!fnBuild || !fnBuild.active) return;
    var d = fnBuild.draft[fnBuild.active]; if (!d) return;
    if (d.fresh) { d.mag = ''; d.neg = false; d.fresh = false; }
    else { d.mag = d.mag.slice(0, -1); if (d.mag === '') d.neg = false; }
    fnEditChanged();
  }
  function fnClearSlot() {
    if (!fnBuild || !fnBuild.active) return;
    var d = fnBuild.draft[fnBuild.active]; if (!d) return;
    d.mag = ''; d.neg = false; d.fresh = false;
    fnEditChanged();
  }
  function cycleFnSlot(dir) {
    if (!fnBuild || !fnBuild.keys.length) return;
    var idx = 0;
    for (var i = 0; i < fnBuild.keys.length; i++) if (fnBuild.keys[i].key === fnBuild.active) idx = i;
    var next = (idx + (dir || 1) + fnBuild.keys.length) % fnBuild.keys.length;
    activateFnSlot(fnBuild.keys[next].key);
  }
  function openFnBuilder() {
    if (textEdit) cancelTextEditor();
    if (hwOpen) closeHwPad();
    closeToolMenu(); closeSceneMenu();
    fnBuild = { tpl: null, draft: {}, keys: [], active: null, view: 'list' };
    var modal = $('#fnBuilder'); if (!modal) return;
    modal.hidden = false;
    document.body.classList.add('fn-open');
    renderFnBuilder();
  }
  function closeFnBuilder() {
    fnBuild = null;
    var modal = $('#fnBuilder'); if (modal) modal.hidden = true;
    document.body.classList.remove('fn-open');
  }
  function showFnTemplateList() {
    if (!fnBuild) return;
    fnBuild.tpl = null; fnBuild.draft = {}; fnBuild.keys = []; fnBuild.active = null; fnBuild.view = 'list';
    renderFnBuilder();
  }
  function pickFnTemplate(id) {
    var tpl = fnTplById(id); if (!tpl || !fnBuild) return;
    var draft = {};
    fnBuild.keys = fnTplKeys(tpl);
    fnBuild.keys.forEach(function (k) {
      var n = tpl.defaults && tpl.defaults[k.key] != null ? Number(tpl.defaults[k.key]) : 0;
      draft[k.key] = { mag: String(Math.abs(n)), neg: n < 0, fresh: true };
    });
    fnBuild.tpl = tpl; fnBuild.draft = draft;
    fnBuild.active = fnBuild.keys.length ? fnBuild.keys[0].key : null;
    fnBuild.view = 'edit';
    renderFnBuilder();
  }
  function fnGenerate() {
    if (!fnBuild || fnBuild.view !== 'edit' || !fnBuild.tpl) return;
    var tpl = fnBuild.tpl, vals = fnDraftValues();
    var retain = fnRetainParams && !!tpl.paramExpr;
    if (!retain) {
      var err = tpl.check ? tpl.check(vals) : null;
      if (err) { setFnNote(err, true); return; }
    }
    var expr = retain ? tpl.paramExpr : tpl.build(vals);
    try { compileExpr(expr, 'x'); } catch (e) { setFnNote('表达式有误：' + e.message, true); return; }
    var f = addFunction(expr, retain ? { params: vals } : null);
    if (!f) { setFnNote('生成失败，请检查参数', true); return; }
    closeFnBuilder();
    if (retain) toast('已添加带参数的 ' + f.expr + '，可在左侧参数条拖动 / 播放（再点一次生成可改回具体数值）', 2400);
    else toast('已添加 y = ' + f.expr, 1600);
  }
  function handleFnBuilderKey(e) {
    if (!fnBuild) return false;
    if (e.key === 'Escape') { closeFnBuilder(); return true; }
    if (fnBuild.view !== 'edit') return true;
    var k = e.key;
    if (/^[0-9]$/.test(k)) { fnInputChar(k); return true; }
    if (k === '.') { fnInputChar('.'); return true; }
    if (k === '-' || k === '_') { fnToggleSign(); return true; }
    if (k === 'Backspace') { fnBackspace(); return true; }
    if (k === 'Delete') { fnClearSlot(); return true; }
    if (k === 'Enter') { fnGenerate(); return true; }
    if (k === 'ArrowRight' || k === 'Tab') { cycleFnSlot(e.shiftKey ? -1 : 1); return true; }
    if (k === 'ArrowLeft') { cycleFnSlot(-1); return true; }
    return true;
  }
  function buildFnBuilderUI() {
    var list = $('#fbTemplates');
    if (list) {
      list.textContent = '';
      FN_TEMPLATES.forEach(function (tpl) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'fb-tpl'; b.dataset.tpl = tpl.id;
        b.appendChild(el('b', null, tpl.name));
        b.appendChild(el('span', null, tpl.form));
        b.addEventListener('click', function () { pickFnTemplate(tpl.id); });
        list.appendChild(b);
      });
    }
    var pad = $('#fbPad');
    if (pad) {
      pad.textContent = '';
      ['1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach(function (ch) {
        var b = document.createElement('button');
        b.type = 'button'; b.dataset.d = ch; b.textContent = ch;
        pad.appendChild(b);
      });
      var sign = document.createElement('button');
      sign.type = 'button'; sign.dataset.act = 'sign'; sign.textContent = '±'; sign.title = '切换正负';
      pad.appendChild(sign);
      var zero = document.createElement('button');
      zero.type = 'button'; zero.dataset.d = '0'; zero.textContent = '0';
      pad.appendChild(zero);
      var dot = document.createElement('button');
      dot.type = 'button'; dot.dataset.d = '.'; dot.textContent = '.';
      pad.appendChild(dot);
      pad.addEventListener('click', function (ev) {
        var t = ev.target;
        while (t && t !== pad && t.tagName !== 'BUTTON') t = t.parentNode;
        if (!t || t === pad) return;
        if (t.dataset.d != null) fnInputChar(t.dataset.d);
        else if (t.dataset.act === 'sign') fnToggleSign();
      });
    }
    var bs = $('#fbBackspace'); if (bs) bs.addEventListener('click', fnBackspace);
    var clr = $('#fbClearVal'); if (clr) clr.addEventListener('click', fnClearSlot);
    var gen = $('#fbGenerate'); if (gen) gen.addEventListener('click', fnGenerate);
    var cancel = $('#fbCancel'); if (cancel) cancel.addEventListener('click', closeFnBuilder);
    var close = $('#fbClose'); if (close) close.addEventListener('click', closeFnBuilder);
    var back = $('#fbBack'); if (back) back.addEventListener('click', showFnTemplateList);
    var modal = $('#fnBuilder');
    if (modal) modal.addEventListener('click', function (ev) { if (ev.target === modal) closeFnBuilder(); });
    var rt = $('#fbRetain');
    if (rt) {
      rt.classList.toggle('on', fnRetainParams);
      rt.textContent = fnRetainParams ? '✓ 保留参数（生成后可用滑块 / 播放调参）' : '○ 保留参数（当前：直接代入数字）';
      rt.addEventListener('click', function () {
        fnRetainParams = !fnRetainParams;
        rt.classList.toggle('on', fnRetainParams);
        rt.textContent = fnRetainParams ? '✓ 保留参数（生成后可用滑块 / 播放调参）' : '○ 保留参数（当前：直接代入数字）';
        try { localStorage.setItem(FN_RETAIN_KEY, fnRetainParams ? '1' : '0'); } catch (_) {}
        setFnNote(fnRetainParams ? '生成后带参数滑块（a / h / k 可拖动、可播放动画）' : '将把填写的数值直接代入表达式', false);
      });
    }
  }

  /* ============================== handwriting pad (ink -> LaTeX -> expression) ============================== */
  var LATEX_WORDS = { sin: '\\sin', cos: '\\cos', tan: '\\tan', log: '\\log', ln: '\\ln', exp: '\\exp', sqrt: '\\sqrt', abs: '\\abs', pi: '\\pi' };
  function latexTokens(src) {
    var s = String(src == null ? '' : src).trim();
    s = s.replace(/\$\$?/g, ' ').replace(/\\left\b/g, ' ').replace(/\\right\b/g, ' ');
    var out = [], m;
    var re = /\\[A-Za-z]+|\\[{}|,;!]|[0-9]+(?:\.[0-9]+)?|\.[0-9]+|[A-Za-z]|[{}^_()\[\]|+\-*/=,.]/g;
    while ((m = re.exec(s))) out.push(m[0]);
    return out;
  }
  function mergeLatexWords(tokens) {
    var out = [], i = 0;
    while (i < tokens.length) {
      if (/^[a-z]$/.test(tokens[i])) {
        var j = i, run = '';
        while (j < tokens.length && /^[a-z]$/.test(tokens[j])) { run += tokens[j]; j++; }
        if (run.length > 1) {
          var k = i;
          while (k < j) {
            var matched = null;
            for (var len = Math.min(5, j - k); len >= 2; len--) {
              var sub = '';
              for (var q = 0; q < len; q++) sub += tokens[k + q];
              if (LATEX_WORDS[sub]) { matched = { cmd: LATEX_WORDS[sub], len: len }; break; }
            }
            if (matched) { out.push(matched.cmd); k += matched.len; }
            else { out.push(tokens[k]); k++; }
          }
          i = j;
          continue;
        }
      }
      out.push(tokens[i]); i++;
    }
    return out;
  }
  function latexToExpr(latex) {
    try {
      var tokens = mergeLatexWords(latexTokens(latex));
      if (!tokens.length) return { ok: false, error: '没有识别到内容' };
      var eqIdx = tokens.indexOf('=');
      if (eqIdx >= 0) {
        var lhs = tokens.slice(0, eqIdx).join('').replace(/\s+/g, '');
        if (!/^(y|Y|[fFgGhH]\([a-zA-Z]\))$/.test(lhs)) return { ok: false, error: '只支持 y = f(x) 形式的函数' };
        tokens = tokens.slice(eqIdx + 1);
      }
      if (tokens.indexOf('=') >= 0) return { ok: false, error: '只支持 y = f(x) 形式的函数' };
      var pos = 0;
      function peek() { return tokens[pos]; }
      function fail(msg) { throw new Error(msg); }
      function parseGroup(close) { pos++; var inner = parseSeq([close]); if (peek() !== close) fail('括号不匹配'); pos++; return inner; }
      function absGroup() { pos++; var inner = parseSeq(['|']); if (peek() !== '|') fail('绝对值符号不配对'); pos++; return 'abs(' + inner + ')'; }
      function parseArg() {
        var t = peek();
        if (t == null) fail('表达式不完整');
        if (t === '{') return parseGroup('}');
        if (t === '(') return parseGroup(')');
        if (t === '[') return parseGroup(']');
        if (t === '|') return absGroup();
        if (t === '-') { pos++; return '-' + parseArg(); }
        if (t === '+') { pos++; return parseArg(); }
        return parsePrimary();
      }
      function parseFnArg() {
        var t = peek();
        if (t == null) fail('函数缺少自变量');
        if (t === '{' || t === '(' || t === '[') return parseArg();
        var out = '';
        if (t === '-') { pos++; out += '-'; }
        out += parsePrimary();
        while (peek() != null) {
          var n = peek();
          if (n === '^') { pos++; out += '^(' + parseArg() + ')'; continue; }
          if (/^[0-9]/.test(n) || /^[A-Za-z]$/.test(n) || n === '\\pi') { out += parsePrimary(); continue; }
          if (n === '\\cdot' || n === '\\times') { pos++; out += '*'; continue; }
          break;
        }
        return out;
      }
      function parseFunction(cmd) {
        var name = cmd.slice(1);
        var pow = null, base = null;
        if (peek() === '^' && name !== 'abs') { pos++; pow = parseArg(); }
        if (name === 'log' && peek() === '_') { pos++; base = parseArg(); }
        var arg = parseFnArg();
        var e;
        if (name === 'abs') e = 'abs(' + arg + ')';
        else if (name === 'log' && base != null) e = 'log(' + arg + ', ' + base + ')';
        else e = name + '(' + arg + ')';
        if (pow != null) e = '(' + e + ')^(' + pow + ')';
        return e;
      }
      function parsePrimary() {
        var t = peek();
        if (t == null) fail('表达式不完整');
        if (t === '{') return '(' + parseGroup('}') + ')';
        if (t === '(') return '(' + parseGroup(')') + ')';
        if (t === '[') return '(' + parseGroup(']') + ')';
        if (t === '|') return absGroup();
        if (t === '\\frac') {
          pos++;
          var num = parseArg(), den = parseArg();
          return '((' + num + ')/(' + den + '))';
        }
        if (t === '\\sqrt') {
          pos++;
          var root = null;
          if (peek() === '[') root = parseGroup(']');
          var arg = parseArg();
          if (root != null) return '((' + arg + ')^(1/(' + root + ')))';
          return 'sqrt(' + arg + ')';
        }
        if (t === '\\sin' || t === '\\cos' || t === '\\tan' || t === '\\log' || t === '\\ln' || t === '\\exp' || t === '\\abs') { pos++; return parseFunction(t); }
        if (t === '\\pi') { pos++; return 'pi'; }
        if (t === '\\cdot' || t === '\\times') { pos++; return '*'; }
        if (t === '\\div') { pos++; return '/'; }
        if (t === '\\pm' || t === '\\mp') fail('暂不支持 ± 号');
        if (t === '\\int' || t === '\\sum' || t === '\\lim' || t === '\\infty') fail('暂不支持积分 / 求和 / 极限等符号');
        if (t[0] === '\\') fail('暂不支持的符号 ' + t);
        if (t === '+' || t === '-' || t === '*' || t === '/' || t === ',' || t === '.') { pos++; return t; }
        if (/^[0-9]/.test(t) || /^[A-Za-z]$/.test(t)) { pos++; return t; }
        if (t === ')' || t === ']' || t === '}') fail('括号不匹配');
        fail('暂不支持的字符 ' + t);
      }
      function parseSeq(stop) {
        var out = '';
        while (pos < tokens.length) {
          var t = tokens[pos];
          if (stop && stop.indexOf(t) >= 0) break;
          if (t === '^') { pos++; out += '^(' + parseArg() + ')'; continue; }
          if (t === '_') { pos++; parseArg(); fail('暂不支持下标写法'); }
          out += parsePrimary();
          if (out.length > 400) fail('表达式过长');
        }
        return out;
      }
      var expr = parseSeq(null);
      if (pos < tokens.length) fail('存在多余的符号');
      if (!expr || !expr.trim()) return { ok: false, error: '没有识别到函数表达式' };
      expr = expr.replace(/\s+/g, ' ').trim();
      compileExpr(expr, 'x');
      return { ok: true, expr: expr };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : '无法转换识别结果' };
    }
  }
  function normalizeHwExpr(raw) {
    var s = String(raw == null ? '' : raw).trim();
    s = s.replace(/^\s*(?:y|[fF]\s*\(\s*x\s*\))\s*=\s*/i, '');
    s = s.replace(/π/g, 'pi').replace(/[−–—]/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
    return s.trim();
  }

  var hwOpen = false;
  var hwStrokes = [];
  var hwDrawing = null;
  var hwRev = 0;
  var hwTimer = 0;
  var hwBusy = false;
  var hwPending = false;
  var hwLoading = false;
  var hwEngine = null;
  var hwInk = null;
  var hwVocab = null;
  var hwEnginePromise = null;
  var hwLastLatex = '';
  var hwLastMs = 0;
  var HW_IDLE_MS = 1100;

  function setHwStatus(text, isErr) {
    var el = $('#hwStatus'); if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('err', !!isErr);
  }
  function ensureHwEngine() {
    if (hwEngine && hwVocab && hwInk) return Promise.resolve(true);
    if (hwEnginePromise) return hwEnginePromise;
    hwLoading = true;
    setHwStatus('识别引擎加载中…', false);
    hwEnginePromise = (async function () {
      var ort = await import('onnxruntime-web');
      var ink = await import('ink-on/core');
      var vendorBase = new URL('./vendor/', location.href).href;
      ort.env.wasm.wasmPaths = new URL('./vendor/ort/', location.href).href;
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.simd = true;
      var engine = new ink.InferenceEngine({
        encoderUrl: vendorBase + 'models/encoder_int8.onnx',
        decoderUrl: vendorBase + 'models/decoder_int8.onnx',
        beamWidth: 3,
        executionProvider: 'wasm'
      });
      await engine.init();
      var vocab = await ink.loadVocab(vendorBase + 'models/vocab.json');
      hwInk = ink; hwEngine = engine; hwVocab = vocab; hwLoading = false;
      return true;
    })();
    hwEnginePromise.catch(function (err) {
      hwLoading = false; hwEnginePromise = null; hwEngine = null; hwVocab = null; hwInk = null;
      setHwStatus('识别引擎加载失败：' + (err && err.message ? err.message : err), true);
    });
    return hwEnginePromise;
  }
  function sizeHwCanvas() {
    var cv = $('#hwCanvas'); if (!cv) return;
    var w = cv.clientWidth || 560, h = cv.clientHeight || 190;
    if (w < 2 || h < 2) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var oldW = cv._cssW || w, oldH = cv._cssH || h;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    if (cv._cssW && (oldW !== w || oldH !== h)) {
      var sx = w / oldW, sy = h / oldH;
      hwStrokes.forEach(function (s) { s.points.forEach(function (p) { p.x *= sx; p.y *= sy; }); });
    }
    cv._cssW = w; cv._cssH = h; cv._dpr = dpr;
    redrawHw();
  }
  function drawHwStroke(ctx, pts) {
    if (!pts || !pts.length) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 1) ctx.lineTo(pts[0].x + 0.01, pts[0].y + 0.01);
    else for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }
  function redrawHw() {
    var cv = $('#hwCanvas'); if (!cv) return;
    var ctx = cv.getContext('2d'); if (!ctx) return;
    var dpr = cv._dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv._cssW || cv.width, cv._cssH || cv.height);
    ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0f172a';
    hwStrokes.forEach(function (s) { drawHwStroke(ctx, s.points); });
    if (hwDrawing) drawHwStroke(ctx, hwDrawing.points);
    var ph = $('#hwPlaceholder');
    if (ph) ph.hidden = hwStrokes.length > 0 || !!hwDrawing;
  }
  function bindHwCanvas() {
    var cv = $('#hwCanvas'); if (!cv) return;
    function pos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    cv.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (hwDrawing) return;
      var p = pos(e);
      hwDrawing = { id: e.pointerId, points: [p] };
      try { cv.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      clearTimeout(hwTimer);
      setHwStatus(hwLoading && !hwEngine ? '识别引擎加载中…' : '书写中…', false);
      redrawHw();
    });
    cv.addEventListener('pointermove', function (e) {
      if (!hwDrawing || e.pointerId !== hwDrawing.id) return;
      var p = pos(e);
      var last = hwDrawing.points[hwDrawing.points.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 1.2) { hwDrawing.points.push(p); redrawHw(); }
    });
    function endStroke(e) {
      if (!hwDrawing || e.pointerId !== hwDrawing.id) return;
      var pts = hwDrawing.points.slice();
      hwDrawing = null;
      if (pts.length > 1) {
        hwStrokes.push({ points: pts });
        hwRev++;
        clearTimeout(hwTimer);
        setHwStatus(hwEngine ? '停笔后将自动识别…' : '识别引擎加载中…', false);
        hwTimer = setTimeout(function () { runHwRecognition(false); }, HW_IDLE_MS);
      }
      redrawHw();
    }
    cv.addEventListener('pointerup', endStroke);
    cv.addEventListener('pointercancel', endStroke);
  }
  function scheduleHwRecognition(ms) {
    clearTimeout(hwTimer);
    hwTimer = setTimeout(function () { runHwRecognition(false); }, ms == null ? HW_IDLE_MS : ms);
  }
  function runHwRecognition(manual) {
    if (!hwOpen) return;
    if (!hwStrokes.length) {
      if (manual) { toast('请先在画布上书写函数', 1500); setHwStatus('请先在画布上书写函数', true); }
      return;
    }
    if (!hwEngine) {
      setHwStatus('识别引擎加载中…', false);
      ensureHwEngine().then(function () {
        if (!hwOpen) return;
        if (hwStrokes.length) runHwRecognition(false);
      }).catch(function () {});
      return;
    }
    if (hwBusy) { hwPending = true; return; }
    var strokes = hwStrokes.map(function (s) { return { points: s.points.map(function (p) { return { x: p.x, y: p.y }; }) }; });
    var inkStrokes = strokes.map(function (s) { return { points: s.points, lineWidth: 2.6 }; });
    if (!hwInk.isStrokeMeaningful(inkStrokes)) { setHwStatus('笔迹太小，请写得大一些', true); return; }
    var rev = hwRev;
    hwBusy = true;
    hwPending = false;
    setHwStatus('正在识别…', false);
    var t0 = performance.now();
    var input;
    try { input = hwInk.preprocessStrokes(inkStrokes); }
    catch (err) { hwBusy = false; setHwStatus('笔迹处理失败：' + (err && err.message ? err.message : err), true); return; }
    hwEngine.recognize(input, hwVocab, 'auto').then(function (res) {
      hwBusy = false;
      hwLastMs = Math.round(performance.now() - t0);
      var latex = res && res.latex ? String(res.latex).trim() : '';
      hwLastLatex = latex;
      if (!hwOpen) return;
      if (rev !== hwRev) { scheduleHwRecognition(260); return; }
      if (!latex) {
        setHwStatus('没有识别出内容，请写得大一些、清晰一些', true);
        if (hwPending) { hwPending = false; scheduleHwRecognition(150); }
        return;
      }
      var lx = $('#hwLatex');
      if (lx) { lx.hidden = false; lx.textContent = '识别 LaTeX：' + latex; }
      var conv = latexToExpr(latex);
      if (conv.ok) {
        var inp = $('#hwExpr'); if (inp) inp.value = conv.expr;
        setHwStatus('识别完成（' + (res.totalMs || hwLastMs) + ' ms）', false);
      } else {
        setHwStatus('已识别，但无法转换为函数：' + conv.error, true);
      }
      if (hwPending) { hwPending = false; scheduleHwRecognition(150); }
    }).catch(function (err) {
      hwBusy = false;
      if (hwOpen) setHwStatus('识别失败：' + (err && err.message ? err.message : err), true);
      if (hwPending) { hwPending = false; scheduleHwRecognition(200); }
    });
  }
  function openHwPad() {
    if (textEdit) cancelTextEditor();
    closeToolMenu(); closeSceneMenu(); closeFnBuilder();
    hwOpen = true; hwStrokes = []; hwDrawing = null; hwRev++; hwBusy = false; hwPending = false;
    clearTimeout(hwTimer);
    hwLastLatex = ''; hwLastMs = 0;
    var modal = $('#hwPad'); if (!modal) return;
    modal.hidden = false;
    document.body.classList.add('hw-open');
    var inp = $('#hwExpr'); if (inp) inp.value = '';
    var lx = $('#hwLatex'); if (lx) { lx.hidden = true; lx.textContent = ''; }
    setHwStatus(hwEngine ? '写完后自动识别' : '识别引擎加载中…', false);
    sizeHwCanvas();
    setTimeout(function () { if (hwOpen) sizeHwCanvas(); }, 40);
    ensureHwEngine().then(function () {
      if (!hwOpen) return;
      if (hwBusy) return;
      if (hwStrokes.length) { setHwStatus('正在识别…', false); runHwRecognition(false); }
      else setHwStatus('写完后自动识别', false);
    }).catch(function () {});
  }
  function closeHwPad() {
    if (!hwOpen) return;
    clearTimeout(hwTimer);
    hwOpen = false; hwDrawing = null; hwBusy = false; hwPending = false;
    var modal = $('#hwPad'); if (modal) modal.hidden = true;
    document.body.classList.remove('hw-open');
  }
  function hwUndoStroke() {
    if (!hwOpen) return;
    if (!hwStrokes.length) { toast('没有可撤销的笔迹', 1200); return; }
    hwStrokes.pop();
    hwRev++;
    clearTimeout(hwTimer);
    setHwStatus(hwStrokes.length ? (hwEngine ? '停笔后将自动识别…' : '识别引擎加载中…') : (hwEngine ? '写完后自动识别' : '识别引擎加载中…'), false);
    if (hwStrokes.length) scheduleHwRecognition(450);
    redrawHw();
  }
  function hwClearAll() {
    if (!hwOpen) return;
    hwStrokes = []; hwDrawing = null; hwRev++;
    clearTimeout(hwTimer);
    var inp = $('#hwExpr'); if (inp) inp.value = '';
    var lx = $('#hwLatex'); if (lx) { lx.hidden = true; lx.textContent = ''; }
    hwLastLatex = '';
    setHwStatus(hwEngine ? '写完后自动识别' : '识别引擎加载中…', false);
    redrawHw();
  }
  function hwGenerate() {
    if (!hwOpen) return;
    var inp = $('#hwExpr');
    var raw = inp ? String(inp.value || '').trim() : '';
    if (!raw) {
      setHwStatus('还没有识别出函数，请先手写并等待识别，或直接输入表达式', true);
      toast('请先手写函数并等待识别', 1800);
      return;
    }
    var expr = normalizeHwExpr(raw);
    if (!expr) { setHwStatus('请输入函数表达式', true); return; }
    var f = addFunction(expr);
    if (!f) { setHwStatus('表达式无法识别，请修改后再生成', true); return; }
    closeHwPad();
    toast('已添加 y = ' + f.expr, 1600);
  }

  /* ============================== panel & lists ============================== */
  function findParamOwner(fid) {
    for (var i = 0; i < scene.funcs.length; i++) if (scene.funcs[i].id === fid) return scene.funcs[i];
    for (var j = 0; j < scene.seqs.length; j++) if (scene.seqs[j].id === fid) return scene.seqs[j];
    return null;
  }
  function syncParamUI(f, p) {
    if (!f || !p) return;
    var fid = f.id, name = p.name, txt = Number(p.value).toFixed(p.bind ? 2 : 1);
    var inputs = document.querySelectorAll('[data-fid="' + fid + '"][data-pname="' + name + '"]');
    for (var i = 0; i < inputs.length; i++) {
      var node = inputs[i];
      if (node.tagName === 'INPUT') { if (document.activeElement !== node) node.value = String(p.value); }
      else if (node.dataset.role === 'pval') node.textContent = txt;
    }
    var psr = document.querySelector('.ps-row[data-fid="' + fid + '"][data-pname="' + name + '"]');
    if (psr) {
      var rng = psr.querySelector('input[type="range"]');
      if (rng && document.activeElement !== rng) rng.value = String(p.value);
      var pv = psr.querySelector('.ps-val'); if (pv) pv.textContent = txt;
    }
  }
  function anyParamAnim() {
    for (var k in paramAnims) if (Object.prototype.hasOwnProperty.call(paramAnims, k)) return true;
    return false;
  }
  function stopParamAnims(skipRender) {
    paramAnims = {};
    if (paramAnimRaf) { cancelAnimationFrame(paramAnimRaf); paramAnimRaf = 0; }
    if (!skipRender) renderParamStrip();
  }
  function startParamAnimLoop() {
    if (paramAnimRaf) return;
    paramAnimLast = 0;
    var step = function (ts) {
      paramAnimRaf = 0;
      if (!anyParamAnim()) { schedule(); return; }
      var dt = paramAnimLast ? Math.min(0.06, Math.max(0.004, (ts - paramAnimLast) / 1000)) : 0.016;
      paramAnimLast = ts;
      var dirty = false;
      var keys = Object.keys(paramAnims);
      for (var ki = 0; ki < keys.length; ki++) {
        var key = keys[ki];
        var cut = key.lastIndexOf('|');
        if (cut < 0) { delete paramAnims[key]; continue; }
        var f = findParamOwner(key.slice(0, cut));
        var pname = key.slice(cut + 1);
        var p = null;
        if (f) { for (var pi = 0; pi < f.params.length; pi++) if (f.params[pi].name === pname) { p = f.params[pi]; break; } }
        var st = paramAnims[key];
        if (!f || !p || !st) { delete paramAnims[key]; continue; }
        var span = Math.max(1e-6, p.max - p.min);
        var delta = span * dt / 2.6 * (st.dir || 1);
        var nv = Number(p.value) + delta;
        if (nv >= p.max) { nv = p.max; st.dir = -1; }
        else if (nv <= p.min) { nv = p.min; st.dir = 1; }
        p.value = Math.round(nv * 1e4) / 1e4;
        syncParamUI(f, p);
        if (f.kind === 'seq') updateSeqMeta(f);
        dirty = true;
      }
      if (dirty) {
        computeAll();
        refreshAnalysis();
        schedule();
        paramAnimRaf = requestAnimationFrame(step);
      } else {
        renderParamStrip();
      }
    };
    paramAnimRaf = requestAnimationFrame(step);
  }
  function renderParamStrip() {
    var strip = $('#paramStrip'); if (!strip) return;
    var body = $('#psBody'); if (!body) return;
    var all = [];
    scene.funcs.forEach(function (f) { if (f.params && f.params.length) all.push(f); });
    scene.seqs.forEach(function (f) { if (f.params && f.params.length) all.push(f); });
    strip.hidden = !all.length || mode3d;
    strip.classList.toggle('collapsed', psCollapsed);
    var colBtn = $('#psCollapse'); if (colBtn) colBtn.textContent = psCollapsed ? '展开' : '收起';
    body.textContent = '';
    all.forEach(function (f) {
      var blk = el('div', 'ps-fn');
      var head = el('div', 'ps-fnhead');
      var dot = el('span', 'dot'); dot.style.background = f.color || ACCENT;
      head.appendChild(dot);
      head.appendChild(el('span', null, (f.kind === 'seq' ? 'aₙ = ' : 'y = ') + f.expr));
      blk.appendChild(head);
      f.params.forEach(function (p) {
        var row = el('div', 'ps-row');
        row.dataset.fid = f.id; row.dataset.pname = p.name;
        row.appendChild(el('span', 'ps-name', p.name));
        var minus = el('button', null, '−'); minus.type = 'button'; minus.title = '减小 ' + p.name;
        var rng = document.createElement('input'); rng.type = 'range'; rng.min = p.min; rng.max = p.max; rng.step = p.step; rng.value = p.value;
        var plus = el('button', null, '＋'); plus.type = 'button'; plus.title = '增大 ' + p.name;
        var val = el('span', 'ps-val', Number(p.value).toFixed(p.bind ? 2 : 1));
        var play = el('button', 'play', '▶'); play.type = 'button';
        play.title = '播放：让 ' + p.name + ' 在 [' + p.min + ', ' + p.max + '] 之间往返变化，再点暂停';
        var key = f.id + '|' + p.name;
        if (paramAnims[key]) play.classList.add('on');
        var link = el('button', 'plink' + (p.bind ? ' on' : '') + (paramBindMode && paramBindMode.fid === f.id && paramBindMode.pname === p.name ? ' armed' : ''), '链');
        link.type = 'button';
        link.title = p.bind ? ('已绑定几何量「' + bindKindLabel(p.bind.kind) + '」（= ' + Number(p.value).toFixed(2) + '）· 点击解除绑定')
          : '绑定几何量：点线段 = 长度 / 圆 = 半径 / 直线 = 斜率 / 点 = x 坐标（按住 Shift 为 y 坐标）';
        if (p.bind) {
          row.classList.add('bound');
          rng.disabled = true; play.disabled = true;
          rng.title = '由几何量「' + bindKindLabel(p.bind.kind) + '」驱动（点「链」解除绑定）';
          play.title = '已绑定几何量，解除绑定后可播放';
        }
        link.addEventListener('click', function () {
          if (p.bind) { unbindParam(f, p); return; }
          startParamBind(f, p);
        });
        var busy = false;
        var startEdit = function () { if (!busy) { pushHistory(); busy = true; } };
        var commit = function (v) {
          p.value = clamp(Math.round(v * 1e4) / 1e4, p.min, p.max);
          if (f.kind === 'seq') updateSeqMeta(f);
          syncParamUI(f, p);
          computeAll();
          refreshLoci();
          refreshAnalysis();
          schedule();
        };
        rng.addEventListener('pointerdown', startEdit);
        rng.addEventListener('keydown', startEdit);
        rng.addEventListener('input', function () { startEdit(); var v = parseFloat(rng.value); if (isFinite(v)) commit(v); });
        rng.addEventListener('change', function () { busy = false; refreshLoci(); persist(); });
        minus.addEventListener('click', function () { startEdit(); busy = false; delete paramAnims[key]; commit(Number(p.value) - p.step); persist(); });
        plus.addEventListener('click', function () { startEdit(); busy = false; delete paramAnims[key]; commit(Number(p.value) + p.step); persist(); });
        play.addEventListener('click', function () {
          if (paramAnims[key]) {
            delete paramAnims[key]; play.classList.remove('on');
            persist();
            if (!anyParamAnim()) { schedule(); }
            return;
          }
          pushHistory();
          paramAnims[key] = { dir: 1 };
          play.classList.add('on');
          startParamAnimLoop();
          toast('▶ ' + p.name + ' 开始变化（再点 ▶ 暂停）', 1300);
        });
        row.appendChild(minus); row.appendChild(rng); row.appendChild(plus); row.appendChild(val); row.appendChild(play); row.appendChild(link);
        blk.appendChild(row);
      });
      body.appendChild(blk);
    });
  }
  function startParamBind(f, p) {
    if (!f || !p) return;
    if (paramBindMode && paramBindMode.fid === f.id && paramBindMode.pname === p.name) {
      paramBindMode = null; renderParamStrip(); updateHint(); schedule(); toast('已取消绑定', 1100); return;
    }
    paramBindMode = { fid: f.id, pname: p.name };
    if (tool !== 'move') setTool('move');
    renderParamStrip(); updateHint(); schedule();
    toast('给参数 ' + p.name + ' 绑定几何量：点击画布上的 线段(长度) / 圆(半径) / 直线(斜率) / 点(x；Shift = y 坐标) · Esc 取消', 3600);
  }
  function bindParamObject(f, p, obj, kind) {
    pushHistory();
    p.bind = { itemId: obj.id, kind: kind };
    delete paramAnims[f.id + '|' + p.name];
    paramBindMode = null;
    updateHint();
    applyParamBinds();
    if (f.kind === 'seq') updateSeqMeta(f);
    renderParamStrip(); renderFnList(); renderSeqList();
    computeAll(); refreshLoci(); refreshAnalysis(); schedule(); persist();
    toast('参数 ' + p.name + ' ← ' + bindKindLabel(kind) + '（当前 ' + Number(p.value).toFixed(2) + '）：拖动该对象即可实时驱动参数', 3200, '解除', function () { unbindParam(f, p); });
  }
  function bindParamAt(s, w, shift) {
    if (!paramBindMode) return false;
    var all = scene.funcs.concat(scene.seqs), f = null, p = null;
    for (var i = 0; i < all.length; i++) if (all[i].id === paramBindMode.fid) { f = all[i]; break; }
    for (var k = 0; f && k < f.params.length; k++) if (f.params[k].name === paramBindMode.pname) { p = f.params[k]; break; }
    if (!f || !p) { paramBindMode = null; updateHint(); return false; }
    var pt = hitPoint(s, 20), obj = pt || hitShape(s, 20) || hitObject(s, 18, true);
    if (!obj) { toast('请点击 线段 / 圆 / 直线 / 点（Esc 取消绑定）', 1700); return true; }
    var kind = null;
    if (obj.kind === 'point') kind = shift ? 'py' : 'px';
    else if (obj.kind === 'segment') kind = shift ? 'slope' : 'dist';
    else if (obj.kind === 'line') kind = 'slope';
    else if (obj.kind === 'circle') kind = 'radius';
    else { toast('该对象不支持绑定：可选 线段 / 圆 / 直线 / 点', 1800); return true; }
    bindParamObject(f, p, obj, kind);
    return true;
  }
  function unbindParam(f, p) {
    if (!f || !p || !p.bind) return;
    pushHistory();
    delete p.bind;
    paramBindMode = null;
    updateHint();
    p.value = clamp(p.value, p.min, p.max);
    if (f.kind === 'seq') updateSeqMeta(f);
    renderParamStrip(); renderFnList(); renderSeqList();
    computeAll(); refreshLoci(); refreshAnalysis(); schedule(); persist();
    toast('已解除参数 ' + p.name + ' 的几何绑定，可手动调整', 1700);
  }
  function paramRow(p, owner) {
    var row = el('div', 'prow');
    row.appendChild(el('label', null, p.name));
    var inp = document.createElement('input');
    inp.type = 'range'; inp.min = p.min; inp.max = p.max; inp.step = p.step; inp.value = p.value;
    if (p.bind) { inp.disabled = true; row.classList.add('bound'); inp.title = '由几何量「' + bindKindLabel(p.bind.kind) + '」驱动；在画布参数条点「链」解除绑定'; }
    if (owner && owner.id) { inp.dataset.fid = owner.id; inp.dataset.pname = p.name; }
    var val = el('b', null, Number(p.value).toFixed(p.bind ? 2 : 1));
    if (owner && owner.id) { val.dataset.fid = owner.id; val.dataset.pname = p.name; val.dataset.role = 'pval'; }
    var busy = false;
    inp.addEventListener('pointerdown', function () { if (!busy) { pushHistory(); busy = true; } });
    inp.addEventListener('keydown', function () { if (!busy) { pushHistory(); busy = true; } });
    inp.addEventListener('input', function () {
      p.value = parseFloat(inp.value); val.textContent = Number(p.value).toFixed(1);
      if (owner && owner.kind === 'seq') updateSeqMeta(owner);
      if (owner) syncParamUI(owner, p);
      computeAll(); refreshAnalysis(); schedule();
    });
    inp.addEventListener('change', function () { busy = false; refreshLoci(); persist(); });
    row.appendChild(inp); row.appendChild(val);
    return row;
  }
  function evalTerms(f, count) {
    var terms = computeSeqTerms(f, Math.max(count, 5));
    var out = [];
    for (var n = 1; n <= count; n++) {
      var y = terms[n];
      out.push('a' + n + '=' + (isFinite(y) ? (Math.round(y * 1000) / 1000) : '—'));
    }
    return out.join('   ');
  }
  function updateSeqMeta(f) {
    if (!f._metaEl) return;
    try { f._metaEl.textContent = evalTerms(f, 5); } catch (_) {}
  }
  function bisectRoot(fnEval, a, b) {
    var fa = fnEval(a), fb = fnEval(b);
    if (!isFinite(fa) || !isFinite(fb)) return null;
    for (var i = 0; i < 40; i++) {
      var m = (a + b) / 2, fm = fnEval(m);
      if (!isFinite(fm)) return null;
      if (Math.abs(fm) < 1e-9) return m;
      if ((fa < 0) === (fm < 0)) { a = m; fa = fm; } else { b = m; fb = fm; }
    }
    return (a + b) / 2;
  }
  function analyzeFunction(f) {
    var items = [];
    var ev = function (x) { return curveValue(f, x); };
    var cx = view.cx || 0;
    var x0 = cx - 12, x1 = cx + 12, N = 1200, dx = (x1 - x0) / N;
    var pts = [];
    for (var i = 0; i <= N; i++) { var x = x0 + i * dx; pts.push({ x: x, y: ev(x) }); }
    var zeros = [];
    for (var zi = 1; zi < pts.length && zeros.length < 8; zi++) {
      var a = pts[zi - 1], b = pts[zi];
      if (!isFinite(a.y) || !isFinite(b.y)) continue;
      if (Math.abs(a.y) < 1e-9) { zeros.push(a.x); continue; }
      if ((a.y < 0) !== (b.y < 0) && Math.abs(a.y - b.y) < 60) {
        var r = bisectRoot(ev, a.x, b.x);
        if (r !== null && isFinite(r)) zeros.push(r);
      }
    }
    var uniq = [];
    zeros.forEach(function (z) { for (var k = 0; k < uniq.length; k++) if (Math.abs(uniq[k] - z) < 0.02) return; uniq.push(z); });
    uniq.forEach(function (z) {
      var zr = Math.round(z * 1000) / 1000;
      items.push({ x: zr, y: 0, kind: 'zero', text: '零点 (' + fnum(zr) + ', 0)' });
    });
    var y0 = ev(0);
    if (isFinite(y0) && Math.abs(y0) < 1e6 && !uniq.some(function (z) { return Math.abs(z) < 1e-3; })) {
      var y0r = Math.round(y0 * 1000) / 1000;
      items.push({ x: 0, y: y0r, kind: 'yint', text: '与 y 轴交于 (0, ' + fnum(y0r) + ')' });
    }
    var ext = [];
    var h = Math.max(1e-4, dx * 0.1);
    var deriv = function (x) { var yp = ev(x + h), ym = ev(x - h); if (!isFinite(yp) || !isFinite(ym)) return NaN; return (yp - ym) / (2 * h); };
    var prevD = deriv(pts[1].x);
    for (var j = 2; j < pts.length - 1 && ext.length < 4; j++) {
      var xj = pts[j].x;
      var dj = deriv(xj);
      if (!isFinite(prevD) || !isFinite(dj)) { prevD = dj; continue; }
      if ((prevD > 0) !== (dj > 0) && Math.abs(prevD) < 1e4 && Math.abs(dj) < 1e4) {
        var lo = xj - dx, hi = xj + dx;
        var isMax = prevD > 0 && dj < 0;
        for (var it = 0; it < 28; it++) {
          var m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
          var v1 = ev(m1), v2 = ev(m2);
          if (!isFinite(v1) || !isFinite(v2)) break;
          if (isMax ? (v1 < v2) : (v1 > v2)) lo = m1; else hi = m2;
        }
        var xv = (lo + hi) / 2, yv = ev(xv);
        if (isFinite(yv) && Math.abs(yv) < 1e5) ext.push({ x: xv, y: yv, isMax: isMax });
      }
      prevD = dj;
    }
    var extU = [];
    ext.forEach(function (e) { for (var k = 0; k < extU.length; k++) if (Math.abs(extU[k].x - e.x) < 0.05) return; extU.push(e); });
    var axis = null;
    extU.forEach(function (e) {
      var xr = Math.round(e.x * 1000) / 1000, yr = Math.round(e.y * 1000) / 1000;
      var isVertex = extU.length === 1;
      if (isVertex) axis = xr;
      items.push({ x: xr, y: yr, kind: 'vertex', text: (isVertex ? '顶点' : (e.isMax ? '极大值' : '极小值')) + ' (' + fnum(xr) + ', ' + fnum(yr) + ')' });
    });
    for (var gi = 0; gi < scene.funcs.length && items.length < 14; gi++) {
      var g = scene.funcs[gi];
      if (g === f || !g.show) continue;
      var prevX = x0, prevDiff = ev(x0) - curveValue(g, x0), found = 0;
      for (var xi = 1; xi <= N && found < 4; xi++) {
        var xx = x0 + xi * dx;
        var curDiff = ev(xx) - curveValue(g, xx);
        if (isFinite(prevDiff) && isFinite(curDiff) && (prevDiff < 0) !== (curDiff < 0) && Math.abs(prevDiff - curDiff) < 60) {
          var rr = bisectRoot(function (t) { var yv2 = curveValue(f, t), gv = curveValue(g, t); return isFinite(yv2) && isFinite(gv) ? yv2 - gv : NaN; }, prevX, xx);
          if (rr !== null && isFinite(rr)) {
            found++;
            var xr2 = Math.round(rr * 1000) / 1000, yr2 = Math.round(curveValue(f, xr2) * 1000) / 1000;
            items.push({ x: xr2, y: yr2, kind: 'inter', text: '与 y = ' + g.expr + ' 交点 (' + fnum(xr2) + ', ' + fnum(yr2) + ')' });
          }
        }
        prevX = xx; prevDiff = curDiff;
      }
    }
    return { items: items, axis: axis };
  }
  function closeAnalysis() {
    analysis = null;
    var box = $('#analysisBox'); if (box) box.hidden = true;
    schedule();
  }
  function renderAnalysis() {
    var box = $('#analysisBox'); if (!box) return;
    if (!analysis || !analysis.result) { box.hidden = true; return; }
    var f = fnById(analysis.fnId); if (!f) { closeAnalysis(); return; }
    box.hidden = false;
    positionAnalysisBox();
    var title = $('#anTitle'); if (title) title.textContent = 'y = ' + f.expr;
    var body = $('#anBody'); if (!body) return;
    body.textContent = '';
    var items = analysis.result.items;
    if (analysis.result.axis !== null && analysis.result.axis !== undefined) {
      var axRow = el('div', 'an-item');
      var axDot = el('span', 'an-dot'); axDot.style.background = '#c17f00';
      axRow.appendChild(axDot); axRow.appendChild(el('span', null, '对称轴 x = ' + fnum(analysis.result.axis)));
      body.appendChild(axRow);
    }
    if (!items.length) {
      body.appendChild(el('div', 'an-note', '当前范围内没有找到零点 / 顶点 / 交点，可移动视图或调整参数再看。'));
      return;
    }
    var order = { zero: 0, vertex: 1, yint: 2, inter: 3 };
    items.slice().sort(function (a, b) { return (order[a.kind] - order[b.kind]) || (a.x - b.x); }).forEach(function (it) {
      var row = el('div', 'an-item');
      var dot = el('span', 'an-dot');
      dot.style.background = it.kind === 'vertex' ? '#c17f00' : it.kind === 'inter' ? '#8b5cf6' : it.kind === 'yint' ? '#0e9fa6' : (f.color || ACCENT);
      row.appendChild(dot);
      row.appendChild(el('span', null, it.text));
      body.appendChild(row);
    });
    body.appendChild(el('div', 'an-note', '数值求根（视图左右 ±12）；参数变化时实时更新。'));
  }
  function refreshAnalysis(force) {
    if (!analysis) return;
    var f = fnById(analysis.fnId);
    if (!f) { closeAnalysis(); return; }
    var now = performance.now();
    if (!force && now - (analysis._t || 0) < 120) return;
    analysis._t = now;
    analysis.result = analyzeFunction(f);
    renderAnalysis();
    schedule();
  }
  function toggleAnalysis(fid) {
    if (analysis && analysis.fnId === fid) { closeAnalysis(); return; }
    var f = fnById(fid); if (!f) return;
    analysis = { fnId: fid, _t: 0, result: null };
    refreshAnalysis(true);
    toast('已分析 y = ' + f.expr + '：结果见右侧清单与图中标记', 1900);
  }
  function drawAnalysisMarks() {
    if (!analysis || !analysis.result) return;
    var f = fnById(analysis.fnId); if (!f) return;
    var items = analysis.result.items;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var sp = toScreen({ x: it.x, y: it.y });
      if (sp.x < -20 || sp.x > W + 20 || sp.y < -20 || sp.y > H + 20) continue;
      var col = it.kind === 'vertex' ? '#c17f00' : it.kind === 'inter' ? '#8b5cf6' : it.kind === 'yint' ? '#0e9fa6' : (f.color || ACCENT);
      ctx.beginPath(); ctx.arc(sp.x, sp.y, lw(5.2), 0, Math.PI * 2);
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.lineWidth = 2.2; ctx.strokeStyle = col; ctx.stroke();
      drawBadge(it.text, sp.x, sp.y - 12, col, true);
    }
  }
  function itemCard(kindOwner) {
    var f = kindOwner;
    var card = el('div', 'fcard');
    var row = el('div', 'frow');
    var dot = el('span', 'dot'); dot.style.background = f.color;
    var ex = el('span', 'fexpr', (f.kind === 'seq' ? 'aₙ = ' : 'y = ') + f.expr);
    var eye = el('button', f.show ? '' : 'off', f.show ? '◉' : '○');
    eye.type = 'button'; eye.title = '显示 / 隐藏';
    eye.addEventListener('click', function () {
      f.show = !f.show; eye.textContent = f.show ? '◉' : '○'; eye.className = f.show ? '' : 'off';
      persist(); schedule();
    });
    var del = el('button', null, '✕'); del.type = 'button'; del.title = '删除';
    del.addEventListener('click', function () {
      pushHistory();
      var arr = f.kind === 'seq' ? scene.seqs : scene.funcs;
      var i = arr.indexOf(f); if (i >= 0) arr.splice(i, 1);
      if (f.kind === 'func') {
        // Points sitting on this curve go away with it.
        scene.items = scene.items.filter(function (it) { return !(it.kind === 'point' && it.dep === 'curve' && it.fn === f.id); });
        rebuildMap();
        if (selection && !scene.map.get(selection)) selection = null;
      }
      if (f.kind === 'seq' && limitDemo && limitDemo.seqId === f.id) closeSeqLimitDemo();
      if (f.kind === 'seq') renderSeqList(); else renderFnList();
      afterChange();
    });
    row.appendChild(dot); row.appendChild(ex); row.appendChild(eye); row.appendChild(del);
    card.appendChild(row);
    for (var i = 0; i < f.params.length; i++) {
      card.appendChild(paramRow(f.params[i], f));
    }
    if (f.kind === 'seq' && f.compiled && f.compiled.recursive && Array.isArray(f.init) && f.init.length) {
      var irow = el('div', 'initrow');
      for (var k = 0; k < f.init.length; k++) {
        (function (kk) {
          irow.appendChild(el('label', null, 'a' + (kk + 1) + '='));
          var inp = document.createElement('input');
          inp.type = 'number'; inp.step = 'any'; inp.value = f.init[kk];
          inp.title = '第 ' + (kk + 1) + ' 项初值';
          var initBusy = false;
          inp.addEventListener('pointerdown', function () { if (!initBusy) { pushHistory(); initBusy = true; } });
          inp.addEventListener('keydown', function () { if (!initBusy) { pushHistory(); initBusy = true; } });
          inp.addEventListener('input', function () {
            var v = parseFloat(inp.value);
            if (isFinite(v)) { f.init[kk] = v; updateSeqMeta(f); schedule(); }
          });
          inp.addEventListener('change', function () { initBusy = false; persist(); });
          irow.appendChild(inp);
        })(k);
      }
      card.appendChild(irow);
    }
    if (f.kind === 'seq') {
      var meta = el('div', 'smeta', '');
      f._metaEl = meta;
      card.appendChild(meta);
      updateSeqMeta(f);
    }
    if (f.kind === 'func') {
      var tools = el('div', 'fcard-tools');
      var anBtn = el('button', 'fanalyze', '分析：零点 · 顶点 · 交点');
      anBtn.type = 'button';
      anBtn.addEventListener('click', function () { toggleAnalysis(f.id); });
      tools.appendChild(anBtn);
      var asymBtn = el('button', 'fcard-btn' + (f.asym ? ' on' : ''), f.asym ? '渐近线 ✓' : '渐近线');
      asymBtn.type = 'button'; asymBtn.title = '检测并绘制水平 / 垂直 / 斜渐近线（数值估计，随参数更新）';
      asymBtn.addEventListener('click', function () { toggleAsym(f); renderFnList(); });
      tools.appendChild(asymBtn);
      var flOn = !!(limitDemo && limitDemo.kind === 'func' && limitDemo.fnId === f.id);
      var flBtn = el('button', 'fcard-btn' + (flOn ? ' on' : ''), flOn ? '极限演示中 ✓' : '极限演示');
      flBtn.type = 'button'; flBtn.title = 'δ 滑块 + ε 带 + 左右逼近 / x→+∞（数值估计）';
      flBtn.addEventListener('click', function () { toggleFuncLimitDemo(f); });
      tools.appendChild(flBtn);
      card.appendChild(tools);
    }
    if (f.kind === 'seq') {
      var stool = el('div', 'fcard-tools');
      var limOn = !!(limitDemo && limitDemo.seqId === f.id);
      var limBtn = el('button', 'fcard-btn' + (limOn ? ' on' : ''), limOn ? '极限演示中 ✓' : '极限演示（n · ε）');
      limBtn.type = 'button'; limBtn.title = 'n 滑块 + ε 带 + |aₙ − L| 读数';
      limBtn.addEventListener('click', function () { toggleSeqLimitDemo(f); });
      stool.appendChild(limBtn);
      card.appendChild(stool);
    }
    return card;
  }
  function renderFnList() {
    var box = $('#fnList'); box.textContent = '';
    if (!scene.funcs.length) { box.appendChild(el('div', 'emptyList', '还没有函数，输入后点“添加”')); return; }
    for (var i = 0; i < scene.funcs.length; i++) { scene.funcs[i].kind = 'func'; box.appendChild(itemCard(scene.funcs[i])); }
  }
  function renderSeqList() {
    var box = $('#seqList'); box.textContent = '';
    if (!scene.seqs.length) { box.appendChild(el('div', 'emptyList', '还没有数列，输入后点“添加”')); return; }
    for (var i = 0; i < scene.seqs.length; i++) { scene.seqs[i].kind = 'seq'; box.appendChild(itemCard(scene.seqs[i])); }
  }
  function renderConicList() {
    var box = $('#conicList'); if (!box) return;
    box.textContent = '';
    var list = [];
    for (var i = 0; i < scene.items.length; i++) if (scene.items[i].kind === 'conic') list.push(scene.items[i]);
    if (!list.length) { box.appendChild(el('div', 'emptyList', '还没有圆锥曲线：用下方「圆锥曲线」工具先点焦点、再点准线')); return; }
    list.forEach(function (f) {
      var card = el('div', 'fcard coniccard');
      var row = el('div', 'frow');
      var dot = el('span', 'dot'); dot.style.background = f.color || ACCENT;
      row.appendChild(dot);
      row.appendChild(el('span', 'fexpr', '焦点 + 准线'));
      var chip = el('span', 'typechip', conicTypeName(Number(f.e) || 1));
      row.appendChild(chip);
      var del = el('button', null, '✕'); del.type = 'button'; del.title = '删除圆锥曲线';
      del.addEventListener('click', function () {
        pushHistory();
        scene.items = scene.items.filter(function (it) { return it !== f; });
        rebuildMap();
        if (selection === f.id) selection = null;
        afterChange();
      });
      row.appendChild(del);
      card.appendChild(row);
      var prow = el('div', 'prow');
      prow.appendChild(el('label', null, 'e'));
      var inp = document.createElement('input');
      inp.type = 'range'; inp.min = '0.3'; inp.max = '2.2'; inp.step = '0.05'; inp.value = String(Number(f.e) || 1);
      var val = el('b', null, (Number(f.e) || 1).toFixed(2));
      var busy = false;
      inp.addEventListener('pointerdown', function () { if (!busy) { pushHistory(); busy = true; } });
      inp.addEventListener('keydown', function () { if (!busy) { pushHistory(); busy = true; } });
      inp.addEventListener('input', function () {
        var v = parseFloat(inp.value);
        if (!isFinite(v)) return;
        f.e = v;
        val.textContent = v.toFixed(2);
        chip.textContent = conicTypeName(v);
        refreshLoci();
        schedule();
      });
      inp.addEventListener('change', function () { busy = false; persist(); });
      prow.appendChild(inp); prow.appendChild(val);
      card.appendChild(prow);
      box.appendChild(card);
    });
  }
  function renderXformList() {
    var box = $('#xformList'); if (!box) return;
    box.textContent = '';
    var list = [];
    for (var i = 0; i < scene.items.length; i++) if (scene.items[i].kind === 'xform') list.push(scene.items[i]);
    if (!list.length) {
      box.appendChild(el('div', 'emptyList', '还没有变换：用下方「变换」工具先定义平移向量 / 对称轴 / 中心'));
      return;
    }
    list.forEach(function (xf) {
      var card = el('div', 'fcard xformcard');
      var row = el('div', 'frow');
      var dot = el('span', 'dot'); dot.style.background = xf.color || ACCENT;
      row.appendChild(dot);
      row.appendChild(el('span', 'fexpr', xformKindName(xf)));
      var del = el('button', null, '✕'); del.type = 'button'; del.title = '删除变换（同时移除由它生成的图形）';
      del.addEventListener('click', function () {
        pushHistory();
        removeWithDependents(xf.id);
        rebuildMap();
        if (selection && !scene.map.get(selection)) selection = null;
        afterChange();
      });
      row.appendChild(del);
      card.appendChild(row);
      if (xf.mode === 'rotate' || xf.mode === 'dilate') {
        var isRot = xf.mode === 'rotate';
        var prow = el('div', 'prow');
        prow.appendChild(el('label', null, isRot ? 'θ' : 'k'));
        var inp = document.createElement('input');
        inp.type = 'range';
        if (isRot) { inp.min = '-180'; inp.max = '180'; inp.step = '15'; inp.value = String(Number(xf.angle) || 0); }
        else { inp.min = '0.1'; inp.max = '4'; inp.step = '0.1'; inp.value = String(Number(xf.k) || 1); }
        var val = el('b', null, isRot ? String(Number(xf.angle) || 0) + '°' : (Number(xf.k) || 1).toFixed(1));
        var busy = false;
        inp.addEventListener('pointerdown', function () { if (!busy) { pushHistory(); busy = true; } });
        inp.addEventListener('keydown', function () { if (!busy) { pushHistory(); busy = true; } });
        inp.addEventListener('input', function () {
          var v = parseFloat(inp.value);
          if (!isFinite(v)) return;
          if (isRot) { xf.angle = v; val.textContent = v + '°'; }
          else { xf.k = v; val.textContent = v.toFixed(1); }
          computeAll(); refreshLoci(); schedule();
          if (tool === 'xform') updateHint();
        });
        inp.addEventListener('change', function () { busy = false; persist(); });
        prow.appendChild(inp); prow.appendChild(val);
        card.appendChild(prow);
      } else {
        card.appendChild(el('div', 'smeta', xf.mode === 'translate' ? '向量 = 终点 − 起点' : '关于所选直线 / 线段的轴对称'));
      }
      box.appendChild(card);
    });
  }
  function addFunction(expr, opts) {
    var c;
    try { c = compileExpr(expr, 'x'); } catch (err) { toast('表达式有误：' + err.message, 2200); return null; }
    pushHistory();
    var o = opts && typeof opts === 'object' ? opts : {};
    var initP = o.params && typeof o.params === 'object' ? o.params : null;
    var f = {
      id: nid('f'), kind: 'func', expr: preprocess(expr), color: o.color || COLORS[scene.funcs.length % COLORS.length], show: true,
      params: c.params.map(function (k) {
        var dv = initP && initP[k] !== undefined && isFinite(Number(initP[k])) ? Number(initP[k]) : 1;
        return { name: k, value: clamp(dv, -5, 5), min: -5, max: 5, step: 0.1 };
      }),
      compiled: c
    };
    scene.funcs.push(f);
    renderFnList(); afterChange();
    return f;
  }
  function parseSeqInput(raw) {
    var src = preprocess(raw);
    var init = [], formula = src;
    var semi = src.indexOf(';');
    if (semi > 0) {
      var head = src.slice(0, semi), tail = src.slice(semi + 1).trim();
      if (/a\s*\d+\s*=/.test(head)) {
        var re = /a\s*(\d+)\s*=\s*(-?\d+(?:\.\d+)?)/g, m;
        while ((m = re.exec(head))) {
          var idx = parseInt(m[1], 10);
          if (idx >= 1 && idx <= 6) init[idx - 1] = parseFloat(m[2]);
        }
        for (var i = 0; i < init.length; i++) if (init[i] === undefined) init[i] = 1;
        formula = tail;
      }
    }
    return { formula: formula, init: init };
  }
  function maxSeqLag(compiled) {
    var lag = 0;
    function walk(node) {
      if (!node || typeof node !== 'object') return;
      if (node.t === 'seqref') {
        var arg = node.a, d = 0;
        if (arg && arg.t === 'bin' && arg.op === '-' && arg.a && arg.a.t === 'var') d = (arg.b && arg.b.t === 'num') ? arg.b.v : 0;
        if (d > lag) lag = d;
        walk(node.a);
        return;
      }
      if (node.a) walk(node.a);
      if (node.b) walk(node.b);
    }
    walk(compiled.ast);
    return lag;
  }
  function addSequence(expr) {
    var parsed = parseSeqInput(expr);
    var c;
    try { c = compileExpr(parsed.formula, 'n'); } catch (err) { toast('表达式有误：' + err.message, 2200); return null; }
    var init = parsed.init.slice();
    var lag = c.recursive ? Math.max(1, maxSeqLag(c)) : 0;
    if (c.recursive) { while (init.length < lag) init.push(1); }
    pushHistory();
    var f = {
      id: nid('s'), kind: 'seq', expr: preprocess(parsed.formula), color: COLORS[(scene.seqs.length + 3) % COLORS.length], show: true,
      params: c.params.map(function (k) { return { name: k, value: 1, min: -5, max: 5, step: 0.1 }; }),
      compiled: c, init: c.recursive ? init : [], lag: lag
    };
    scene.seqs.push(f);
    renderSeqList(); afterChange();
    return f;
  }

  var toastTimer = 0;
  function toast(msg, ms, actLabel, actFn) {
    var t = $('#toast'), tx = $('#toastText'), act = $('#toastAct');
    if (tx) tx.textContent = msg; else t.textContent = msg;
    if (act) {
      if (actLabel) { act.hidden = false; act.textContent = actLabel; toastActFn = actFn || null; }
      else { act.hidden = true; act.textContent = ''; toastActFn = null; }
    }
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 1500);
  }
  function positionAnalysisBox() {
    var box = $('#analysisBox'); if (!box) return;
    var panelOpen = document.body.classList.contains('panel-open');
    box.style.right = (panelOpen && W >= 680) ? '340px' : '12px';
  }
  function openPanel(open) {
    var p = $('#panel');
    var now = arguments.length ? !!open : !p.classList.contains('open');
    p.classList.toggle('open', now);
    document.body.classList.toggle('panel-open', now);
    $('#panelBtn').classList.toggle('on', now);
    positionAnalysisBox();
  }
  function openTextEditor(sp, worldPt, editId) {
    var inp = $('#textEditor'); if (!inp) return;
    var ex = editId ? getItem(editId) : null;
    textEdit = { world: { x: worldPt.x, y: worldPt.y }, id: editId || null };
    inp.value = ex ? ex.text : '';
    inp.hidden = false;
    inp.style.left = Math.round(clamp(sp.x, 8, Math.max(8, W - 300))) + 'px';
    inp.style.top = Math.round(clamp(sp.y - 18, 58, Math.max(58, H - 46))) + 'px';
    setTimeout(function () { try { inp.focus(); var n = inp.value.length; inp.setSelectionRange(n, n); } catch (_) {} }, 20);
    schedule();
  }
  function cancelTextEditor() {
    var inp = $('#textEditor');
    textEdit = null;
    if (inp) { inp.hidden = true; try { inp.blur(); } catch (_) {} }
  }
  function commitTextEditor() {
    if (!textEdit) return;
    var inp = $('#textEditor');
    var val = inp ? String(inp.value || '').trim() : '';
    var te = textEdit;
    textEdit = null;
    if (inp) inp.hidden = true;
    if (!val) {
      if (te.id && getItem(te.id)) {
        pushHistory();
        removeWithDependents(te.id);
        rebuildMap();
        if (selection === te.id) selection = null;
        afterChange();
      }
      schedule();
      return;
    }
    pushHistory();
    if (te.id) {
      var it = getItem(te.id);
      if (it) it.text = val;
    } else {
      addItem({ kind: 'text', x: te.world.x, y: te.world.y, text: val, size: 18, color: ACCENT });
    }
    afterChange();
  }
  function updateMarkBar() {
    var bar = $('#markBar'); if (!bar) return;
    var btns = bar.querySelectorAll('.xm[data-mark]');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].dataset.mark === markMode);
    if (tool === 'mark') updateHint();
  }
  function exportPng() {
    var keepSel = selection, keepMulti = multiSel.slice(), keepFx = fx;
    selection = null; multiSel = []; fx = null;
    draw();
    var dataUrl;
    try { dataUrl = cv.toDataURL('image/png'); } catch (_) { dataUrl = ''; }
    selection = keepSel; multiSel = keepMulti; fx = keepFx;
    schedule();
    if (!dataUrl) { toast('无法生成图片', 1600); return; }
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ source: 'mathboard', type: 'export-png', dataUrl: dataUrl }, '*');
      toast('正在导出 PNG 图片…', 1200);
    } else {
      var a = document.createElement('a');
      a.href = dataUrl; a.download = '数学画板.png';
      document.body.appendChild(a); a.click(); a.remove();
      toast('已导出 PNG 图片', 1400);
    }
  }

  function constrainCreate(dc) {
    var w0 = toWorld({ x: dc.x0, y: dc.y0 }), w1 = toWorld({ x: dc.x1, y: dc.y1 });
    if (dc.shiftKey) {
      if (dc.tool === 'segment' || dc.tool === 'line') {
        var dx = w1.x - w0.x, dy = w1.y - w0.y, L = Math.hypot(dx, dy);
        if (L > 1e-6) {
          var ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
          w1 = { x: w0.x + Math.cos(ang) * L, y: w0.y + Math.sin(ang) * L };
        }
      } else if (dc.tool === 'rect') {
        var side = Math.max(Math.abs(w1.x - w0.x), Math.abs(w1.y - w0.y));
        w1 = { x: w0.x + (w1.x - w0.x < 0 ? -side : side), y: w0.y + (w1.y - w0.y < 0 ? -side : side) };
      }
    }
    return { w0: w0, w1: w1 };
  }
  function drawCreatePreview() {
    if (!drawCreate || !drawCreate.active) return;
    var g = constrainCreate(drawCreate), w0 = g.w0, w1 = g.w1;
    var s0 = toScreen(w0), s1 = toScreen(w1);
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = 'rgba(47, 107, 255, 0.78)';
    ctx.fillStyle = 'rgba(47, 107, 255, 0.07)';
    ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var label = '';
    if (drawCreate.tool === 'segment' || drawCreate.tool === 'line') {
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke();
      label = '长 ' + fnum(Math.hypot(w1.x - w0.x, w1.y - w0.y));
    } else if (drawCreate.tool === 'circle') {
      var rr = Math.hypot(w1.x - w0.x, w1.y - w0.y) * view.scale;
      ctx.beginPath(); ctx.arc(s0.x, s0.y, Math.max(1, rr), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke();
      label = 'r = ' + fnum(rr / view.scale);
    } else if (drawCreate.tool === 'ellipse') {
      var ecx = (s0.x + s1.x) / 2, ecy = (s0.y + s1.y) / 2;
      var erx = Math.abs(s1.x - s0.x) / 2, ery = Math.abs(s1.y - s0.y) / 2;
      ctx.beginPath(); ctx.ellipse(ecx, ecy, Math.max(1, erx), Math.max(1, ery), 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      label = 'a = ' + fnum(erx / view.scale) + ', b = ' + fnum(ery / view.scale);
    } else if (drawCreate.tool === 'rect') {
      ctx.beginPath(); ctx.rect(Math.min(s0.x, s1.x), Math.min(s0.y, s1.y), Math.abs(s1.x - s0.x), Math.abs(s1.y - s0.y)); ctx.fill(); ctx.stroke();
      label = fnum(Math.abs(w1.x - w0.x)) + ' × ' + fnum(Math.abs(w1.y - w0.y));
    }
    ctx.restore();
    if (label) {
      drawBadge(label, clamp(s1.x, 60, W - 60), Math.max(64, s1.y - 14), ACCENT, false);
    }
  }
  function finishDrawCreate(dc, endScreen) {
    if (endScreen) { dc.x1 = endScreen.x; dc.y1 = endScreen.y; }
    var g = constrainCreate(dc), w0 = g.w0, w1 = g.w1;
    var startS = { x: dc.x0, y: dc.y0 }, endS = toScreen(w1);
    pushHistory();
    var made = null;
    if (dc.tool === 'segment' || dc.tool === 'line') {
      var aId = acquirePointAt(startS, w0);
      var bId = acquirePointAt(endS, w1);
      if (aId === bId) { hist.pop(); toast('起点和终点太近', 1200); return; }
      made = dc.tool === 'segment'
        ? addItem({ kind: 'segment', p1: aId, p2: bId, color: ACCENT })
        : addItem({ kind: 'line', def: { type: '2p', p1: aId, p2: bId }, color: ACCENT });
    } else if (dc.tool === 'circle') {
      var cId = acquirePointAt(startS, w0);
      var rId = acquirePointAt(endS, w1);
      if (cId === rId) { hist.pop(); toast('半径太小', 1200); return; }
      made = addItem({ kind: 'circle', p1: cId, p2: rId, color: ACCENT });
    } else if (dc.tool === 'ellipse') {
      var cx = (w0.x + w1.x) / 2, cy = (w0.y + w1.y) / 2;
      var rx = Math.abs(w1.x - w0.x) / 2, ry = Math.abs(w1.y - w0.y) / 2;
      if (rx < 0.08 || ry < 0.08) { hist.pop(); toast('按住拖出一个范围生成椭圆', 1400); return; }
      var pc = addItem({ kind: 'point', x: cx, y: cy, dep: null, color: ACCENT });
      var pa = addItem({ kind: 'point', x: cx + rx, y: cy, dep: null, color: ACCENT });
      var pb = addItem({ kind: 'point', x: cx, y: cy + ry, dep: null, color: ACCENT });
      made = addItem({ kind: 'ellipse', p1: pc.id, p2: pa.id, p3: pb.id, color: ACCENT });
    } else if (dc.tool === 'rect') {
      if (Math.abs(w1.x - w0.x) < 0.08 || Math.abs(w1.y - w0.y) < 0.08) { hist.pop(); toast('按住拖拽生成矩形', 1400); return; }
      var corners = [[w0.x, w0.y], [w1.x, w0.y], [w1.x, w1.y], [w0.x, w1.y]];
      var pids = corners.map(function (c) { return addItem({ kind: 'point', x: c[0], y: c[1], dep: null, color: ACCENT }).id; });
      made = addItem({ kind: 'polygon', pts: pids, color: ACCENT });
    }
    if (!made) { hist.pop(); return; }
    finishTool(made.id);
  }

  /* ============================== bottom function dock & finish tool ============================== */
  function updateDockUI() {
    var dock = $('#fnDock'), show = $('#fdShow');
    if (!dock) return;
    dock.classList.toggle('collapsed', fnDockCollapsed);
    if (show) show.hidden = !fnDockCollapsed;
  }
  function updateDockPreview() {
    var inp = $('#fdInput'), errEl = $('#fdErr'), dock = $('#fnDock');
    if (!inp) return;
    var raw = inp.value.trim();
    dockPreview = null;
    if (!raw) { if (errEl) errEl.textContent = ''; if (dock) dock.classList.remove('bad'); schedule(); return; }
    var c;
    try { c = compileExpr(raw, 'x'); }
    catch (err) {
      if (errEl) errEl.textContent = '✗ ' + (err && err.message ? err.message : '有误');
      if (dock) dock.classList.add('bad');
      schedule(); return;
    }
    if (errEl) errEl.textContent = '';
    if (dock) dock.classList.remove('bad');
    dockPreview = { expr: preprocess(raw), compiled: c, params: c.params.map(function (k) { return { name: k, value: 1 }; }) };
    schedule();
  }
  function commitFnDock() {
    var inp = $('#fdInput'); if (!inp) return;
    var v = inp.value.trim();
    if (!v) { toast('请输入函数表达式，如 2x + 1', 1400); return; }
    var f = addFunction(v);
    if (!f) return;
    inp.value = '';
    dockPreview = null;
    var errEl = $('#fdErr'); if (errEl) errEl.textContent = '';
    var dock = $('#fnDock'); if (dock) dock.classList.remove('bad');
    schedule();
  }
  function finishTool(madeId) {
    if (madeId) { selection = madeId; multiSel = []; updateDelBtn(); }
    afterChange();
    if (autoReturn && AUTO_STICKY_TOOLS.indexOf(tool) < 0) setTool('move');
    schedule();
  }
  function updateAutoReturnUI() {
    var btn = $('#autoReturnToggle');
    if (!btn) return;
    btn.classList.toggle('on', autoReturn);
    var b = btn.querySelector('b'); if (b) b.textContent = (autoReturn ? '✓ ' : '○ ') + '完成后自动回到选择';
  }

  /* ============================== trace & point animation ============================== */
  function recordTracePoint(it) {
    if (!it || !isFinite(it.x) || !isFinite(it.y)) return;
    var arr = traces[it.id] || (traces[it.id] = []);
    var last = arr[arr.length - 1];
    if (!last || Math.hypot(last.x - it.x, last.y - it.y) > 0.02) arr.push({ x: it.x, y: it.y });
    if (arr.length > 420) arr.shift();
  }
  function drawTraces() {
    for (var id in traces) {
      if (!Object.prototype.hasOwnProperty.call(traces, id)) continue;
      var arr = traces[id]; if (!arr || !arr.length) continue;
      var it = getItem(id); if (!it) continue;
      var col = it.color || ACCENT;
      for (var i = 0; i < arr.length; i++) {
        var sp = toScreen(arr[i]);
        if (sp.x < -6 || sp.x > W + 6 || sp.y < -6 || sp.y > H + 6) continue;
        var al = 0.16 + 0.62 * (i / Math.max(1, arr.length - 1));
        ctx.beginPath(); ctx.arc(sp.x, sp.y, lw(2.2), 0, Math.PI * 2);
        ctx.fillStyle = rgba(col, al); ctx.fill();
      }
    }
  }
  function anyPointAnim() {
    for (var k in pointAnims) if (Object.prototype.hasOwnProperty.call(pointAnims, k)) return true;
    return false;
  }
  function stopPointAnims(skip) {
    pointAnims = {};
    if (pointAnimRaf) { cancelAnimationFrame(pointAnimRaf); pointAnimRaf = 0; }
    if (!skip) updatePalette();
  }
  function startPointAnimLoop() {
    if (pointAnimRaf) return;
    pointAnimLast = 0;
    var step = function (ts) {
      pointAnimRaf = 0;
      if (!anyPointAnim()) { schedule(); return; }
      var dt = pointAnimLast ? Math.min(0.06, Math.max(0.004, (ts - pointAnimLast) / 1000)) : 0.016;
      pointAnimLast = ts;
      var keys = Object.keys(pointAnims);
      for (var ki = 0; ki < keys.length; ki++) {
        var id = keys[ki];
        var it = getItem(id), st = pointAnims[id];
        if (!it || !st || (it.dep !== 'glider' && it.dep !== 'curve')) { delete pointAnims[id]; continue; }
        var dom = driverDomain(it);
        if (!dom || !dom.vals || dom.vals.length < 2) { delete pointAnims[id]; continue; }
        var mn = dom.vals[0], mx = dom.vals[dom.vals.length - 1];
        if (dom.type === 't') {
          var tv = Number(isFinite(it.t) ? it.t : mn) + (st.dir || 1) * (mx - mn) * dt / 4.2;
          if (tv >= mx) { tv = mx; st.dir = -1; } else if (tv <= mn) { tv = mn; st.dir = 1; }
          it.t = tv;
        } else {
          if (!st.range) st.range = [view.cx - (W / 2) / view.scale, view.cx + (W / 2) / view.scale];
          var r0 = st.range[0], r1 = st.range[1];
          var xv = Number(isFinite(it.x) ? it.x : r0) + (st.dir || 1) * (r1 - r0) * dt / 5.5;
          if (xv >= r1) { xv = r1; st.dir = -1; } else if (xv <= r0) { xv = r0; st.dir = 1; }
          it.x = xv;
        }
        if (traced[id]) recordTracePoint(it);
      }
      computeAll();
      schedule();
      pointAnimRaf = requestAnimationFrame(step);
    };
    pointAnimRaf = requestAnimationFrame(step);
  }
  function togglePointAnim(id) {
    var it = getItem(id); if (!it) return;
    if (pointAnims[id]) {
      delete pointAnims[id]; persist(); updatePalette();
      toast('已暂停该点动画', 1200); schedule(); return;
    }
    if (it.dep !== 'glider' && it.dep !== 'curve') { toast('只有对象上 / 曲线上的点可以播放动画', 1500); return; }
    pushHistory();
    var dom = driverDomain(it);
    var stt = { dir: 1 };
    if (dom && dom.type === 'x') {
      stt.range = (it.dom && it.dom.length === 2) ? [it.dom[0], it.dom[1]] : [view.cx - (W / 2) / view.scale, view.cx + (W / 2) / view.scale];
      if (it.x < stt.range[0] || it.x > stt.range[1]) it.x = clamp(it.x, stt.range[0], stt.range[1]);
    }
    pointAnims[id] = stt;
    startPointAnimLoop();
    updatePalette();
    toast('▶ 动点开始沿路径运动（再点「停止动画」暂停）', 1500);
  }

  /* ============================== P1-2: asymptotes (numeric) ============================== */
  function detectAsymptotes(f) {
    var out = { v: [], h: [], o: [] };
    function ev(x) { return curveValue(f, x); }
    var b = worldBounds();
    var xa = b.x0 - 1, xb = b.x1 + 1, N = 260;
    var lastX = null, lastG = null;
    for (var i = 0; i <= N; i++) {
      var x = xa + (xb - xa) * i / N;
      var y = ev(x);
      var g = (isFinite(y) && Math.abs(y) > 1e-9) ? 1 / y : null;
      if (lastG !== null && (g === null || ((g < 0) !== (lastG < 0)))) {
        var lo = lastX, hi = x, glo = lastG, gh = g;
        var shave = 0;
        while (gh === null && hi - lo > 1e-9 && shave++ < 40) {
          hi = (lo + hi) / 2;
          var yh = ev(hi);
          gh = (isFinite(yh) && Math.abs(yh) > 1e-9) ? 1 / yh : null;
        }
        if (gh !== null && ((gh < 0) !== (glo < 0))) {
          for (var it = 0; it < 36 && hi - lo > 1e-7; it++) {
            var mid = (lo + hi) / 2, ymid = ev(mid);
            var gm = (isFinite(ymid) && Math.abs(ymid) > 1e-9) ? 1 / ymid : null;
            if (gm === null) { hi = mid; continue; }
            if ((gm < 0) === (glo < 0)) { lo = mid; glo = gm; } else hi = mid;
          }
          var xr = (lo + hi) / 2;
          var yl = ev(xr - 1e-4), yr = ev(xr + 1e-4);
          var bigL = !isFinite(yl) || Math.abs(yl) > 1e3, bigR = !isFinite(yr) || Math.abs(yr) > 1e3;
          if (bigL && bigR) {
            var dup = false;
            for (var d = 0; d < out.v.length; d++) if (Math.abs(out.v[d] - xr) < 1e-3) { dup = true; break; }
            if (!dup) out.v.push(Math.round(xr * 1e4) / 1e4);
          }
        }
      }
      if (g !== null) { lastX = x; lastG = g; }
    }
    function tail(sign) {
      var X = [2e4, 6e4, 1.8e5];
      var ys = X.map(function (t) { return ev(sign * t); });
      if (!isFinite(ys[0]) || !isFinite(ys[1]) || !isFinite(ys[2])) return null;
      var tolH = 0.02 * Math.max(1, Math.abs(ys[2]));
      if (Math.abs(ys[2] - ys[1]) < tolH && Math.abs(ys[1] - ys[0]) < tolH) return { h: Math.round(ys[2] * 1e4) / 1e4 };
      var k1 = (ys[1] - ys[0]) / (X[1] - X[0]), k2 = (ys[2] - ys[1]) / (X[2] - X[1]);
      if (Math.abs(k2 - k1) > 0.01 * Math.max(1, Math.abs(k2))) return null;
      var k = Math.round(k2 * sign * 1e4) / 1e4;
      var b0 = ys[2] - k * (sign * X[2]), b1 = ys[1] - k * (sign * X[1]);
      if (Math.abs(b0 - b1) > 0.05 * Math.max(1, Math.abs(b0))) return null;
      if (Math.abs(k) < 1e-6) return { h: Math.round(b0 * 1e4) / 1e4 };
      return { o: { k: k, b: Math.round(b0 * 1e4) / 1e4 } };
    }
    var tp = tail(1), tn = tail(-1);
    [tp, tn].forEach(function (r) {
      if (!r) return;
      if (r.h !== undefined) {
        if (Math.abs(r.h) > 1e5) return;
        for (var q = 0; q < out.h.length; q++) if (Math.abs(out.h[q] - r.h) < 1e-3) return;
        out.h.push(r.h);
      } else if (r.o) {
        if (Math.abs(r.o.b) > 1e5) return;
        for (var q2 = 0; q2 < out.o.length; q2++) if (Math.abs(out.o[q2].k - r.o.k) < 3e-3 && Math.abs(out.o[q2].b - r.o.b) < 3e-3) return;
        out.o.push(r.o);
      }
    });
    return out;
  }
  function asymptoteLabelH(y) { return '渐近线 y = ' + fnum(y); }
  function asymptoteLabelO(o) {
    var ks = Math.abs(o.k - 1) < 1e-6 ? '' : (Math.abs(o.k + 1) < 1e-6 ? '−' : fnum(o.k));
    return '渐近线 y = ' + ks + 'x' + (o.b >= 0 ? ' + ' : ' − ') + fnum(Math.abs(o.b));
  }
  function drawAsymptotes(f) {
    if (!f || !f.show || !f.asym) return;
    var as = null;
    try { as = detectAsymptotes(f); } catch (_) { as = null; }
    if (!as) return;
    var col = f.color || ACCENT, i;
    ctx.save();
    ctx.setLineDash([lw(7), lw(6)]); ctx.lineWidth = lw(1.6); ctx.strokeStyle = rgba(col, 0.55);
    for (i = 0; i < as.h.length; i++) {
      var syh = toScreenY(as.h[i]); if (syh < -8 || syh > H + 8) continue;
      ctx.beginPath(); ctx.moveTo(0, syh); ctx.lineTo(W, syh); ctx.stroke();
      drawBadge(asymptoteLabelH(as.h[i]), W - 94, syh - 4, col, true);
    }
    for (i = 0; i < as.v.length; i++) {
      var sxv = toScreenX(as.v[i]); if (sxv < -8 || sxv > W + 8) continue;
      ctx.beginPath(); ctx.moveTo(sxv, 0); ctx.lineTo(sxv, H); ctx.stroke();
      drawBadge('渐近线 x = ' + fnum(as.v[i]), clamp(sxv + 8, 64, W - 96), 60, col, true);
    }
    for (i = 0; i < as.o.length; i++) {
      var o = as.o[i];
      if (traceLine({ a: { x: 0, y: o.b }, d: { x: 1, y: o.k } })) ctx.stroke();
      var wx = (W - 122 - W / 2) / view.scale + view.cx;
      var ly = toScreenY(o.k * wx + o.b);
      drawBadge(asymptoteLabelO(o), W - 94, clamp(ly - 4, 66, H - 10), col, true);
    }
    ctx.restore();
  }
  function toggleAsym(f) {
    if (!f) return;
    pushHistory();
    f.asym = !f.asym;
    persist(); schedule();
    if (f.asym) {
      var det = null;
      try { det = detectAsymptotes(f); } catch (_) {}
      var n = det ? (det.h.length + det.v.length + det.o.length) : 0;
      toast(n ? '已绘制 ' + n + ' 条渐近线（数值估计，随参数更新）' : '未检测到水平 / 垂直 / 斜渐近线（当前视图与参数下）', 2000);
    } else toast('已关闭该函数的渐近线', 1300);
  }

  /* ============================== P1-2: sequence / function limit demo ============================== */
  function findSeqById(id) {
    for (var i = 0; i < scene.seqs.length; i++) if (scene.seqs[i].id === id) return scene.seqs[i];
    return null;
  }
  function findFnById(id) {
    for (var i = 0; i < scene.funcs.length; i++) if (scene.funcs[i].id === id) return scene.funcs[i];
    return null;
  }
  function toggleSeqLimitDemo(f) {
    if (!f) return;
    if (limitDemo && limitDemo.kind === 'seq' && limitDemo.seqId === f.id) { closeSeqLimitDemo(); return; }
    if (limitDemo) closeSeqLimitDemo();
    if (limitPlayTimer) { clearInterval(limitPlayTimer); limitPlayTimer = 0; }
    limitDemo = { kind: 'seq', seqId: f.id, n: 20, eps: 0.05, playing: false };
    renderSeqList(); renderFnList(); syncLimitBar(); schedule();
    toast('已开启数列极限演示：拖 n 或点「▶ 逐项」，看 aₙ 落入 ε 带', 2200);
  }
  function toggleFuncLimitDemo(f) {
    if (!f) return;
    if (limitDemo && limitDemo.kind === 'func' && limitDemo.fnId === f.id) { closeSeqLimitDemo(); return; }
    if (limitDemo) closeSeqLimitDemo();
    var v = { cx: view.cx, cy: view.cy, scale: view.scale };
    limitDemo = { kind: 'func', fnId: f.id, mode: 'x0', x0: 1, delta: 0.1, X: 10, eps: 0.05, savedView: v };
    applyFuncLimitView();
    renderFnList(); renderSeqList(); syncLimitBar(); schedule();
    toast('已开启函数极限演示：调 δ（或 X）与 ε，看 f(x) 是否落入 L ± ε', 2300);
  }
  function closeSeqLimitDemo() {
    if (limitPlayTimer) { clearInterval(limitPlayTimer); limitPlayTimer = 0; }
    var had = limitDemo;
    limitDemo = null;
    var bar = $('#limitBar'); if (bar) bar.hidden = true;
    if (had) {
      if (had.kind === 'func' && had.savedView) { view.cx = had.savedView.cx; view.cy = had.savedView.cy; view.scale = had.savedView.scale; }
      renderSeqList(); renderFnList(); schedule();
    }
  }
  function toggleLimitPlay() {
    if (!limitDemo || limitDemo.kind !== 'seq') return;
    if (limitDemo.playing) {
      limitDemo.playing = false;
      if (limitPlayTimer) { clearInterval(limitPlayTimer); limitPlayTimer = 0; }
      syncLimitBar(); schedule();
      return;
    }
    if (limitDemo.n >= 300) limitDemo.n = 1;
    limitDemo.playing = true;
    limitPlayTimer = setInterval(function () {
      if (!limitDemo || limitDemo.kind !== 'seq') { clearInterval(limitPlayTimer); limitPlayTimer = 0; return; }
      limitDemo.n = Math.min(300, limitDemo.n + Math.max(1, Math.round(limitDemo.n * 0.08)));
      if (limitDemo.n >= 300) {
        limitDemo.playing = false;
        clearInterval(limitPlayTimer); limitPlayTimer = 0;
      }
      syncLimitBar(); schedule();
    }, 110);
    syncLimitBar(); schedule();
  }
  function seqLimitInfo(f) {
    var terms = computeSeqTerms(f, 600);
    var L = seqLimitFromTerms(terms, 600);
    return { terms: terms, L: L };
  }
  /* numeric finite limit at x0 (two-sided) — null when the sides disagree or diverge */
  function estLimitAtX0(f, x0) {
    var h = 1e-5 * Math.max(1, Math.abs(x0));
    var yl = curveValue(f, x0 - h), yr = curveValue(f, x0 + h);
    var okL = isFinite(yl) && Math.abs(yl) < 1e3, okR = isFinite(yr) && Math.abs(yr) < 1e3;
    if (!okL && !okR) return { L: null, yl: yl, yr: yr };
    if (okL && okR) {
      if (Math.abs(yl - yr) > 0.02 * Math.max(1, Math.abs(yl), Math.abs(yr))) return { L: null, yl: yl, yr: yr };
      return { L: (yl + yr) / 2, yl: yl, yr: yr };
    }
    return { L: okL ? yl : yr, yl: yl, yr: yr };
  }
  /* finite limit at +inf (tail extrapolation) */
  function tailLimitOf(f, sign) {
    var X = [2e4, 6e4, 1.8e5];
    var ys = X.map(function (t) { return curveValue(f, sign * t); });
    if (!isFinite(ys[0]) || !isFinite(ys[1]) || !isFinite(ys[2])) return null;
    var tol = 0.02 * Math.max(1, Math.abs(ys[2]));
    if (Math.abs(ys[2] - ys[1]) < tol && Math.abs(ys[1] - ys[0]) < tol && Math.abs(ys[2]) < 1e5) return ys[2];
    return null;
  }
  function deltaToSlider(d) { return clamp(Math.round(-Math.log(Math.max(1e-4, d)) / Math.LN10 * 20), 0, 80); }
  function sliderToDelta(v) { return Math.pow(10, -Number(v) / 20); }
  function XFromSlider(v) { return 2 * Math.pow(10, Number(v) / 100 * 1.9); }
  function sliderFromX(X) { return clamp(Math.round(Math.log(Math.max(2, X) / 2) / Math.LN10 / 1.9 * 100), 0, 100); }
  function fitViewForX(X) {
    var xmin = -Math.max(1, X * 0.06);
    var sc = Math.min(W / ((X - xmin) * 1.12), 140);
    view.scale = clamp(sc, 3, 140);
    view.cx = (xmin + X) / 2 + (X - xmin) * 0.03;
    view.cy = 0;
  }
  /* keep the demo visible: x→x0 shows x0; x→+∞ fits [~0, X] */
  function applyFuncLimitView() {
    if (!limitDemo || limitDemo.kind !== 'func') return;
    var sv = limitDemo.savedView || { cx: 0, cy: 0, scale: 64 };
    view.cx = sv.cx; view.cy = sv.cy; view.scale = sv.scale;
    if (limitDemo.mode === 'inf') { fitViewForX(limitDemo.X); return; }
    var b = worldBounds();
    if (limitDemo.x0 < b.x0 + 0.4 || limitDemo.x0 > b.x1 - 0.4) view.cx = limitDemo.x0 - 0.6;
  }
  function syncLimitBar() {
    var bar = $('#limitBar'); if (!bar) return;
    if (!limitDemo) { bar.hidden = true; return; }
    var isSeq = limitDemo.kind === 'seq';
    var f = isSeq ? findSeqById(limitDemo.seqId) : findFnById(limitDemo.fnId);
    if (!f) { closeSeqLimitDemo(); return; }
    bar.hidden = false;
    var seqCtl = $('#lbSeqCtl'), funcCtl = $('#lbFuncCtl');
    if (seqCtl) seqCtl.hidden = !isSeq;
    if (funcCtl) funcCtl.hidden = isSeq;
    var title = $('#lbTitle'), tTxt = (isSeq ? 'aₙ = ' : 'y = ') + f.expr;
    if (title && title.textContent !== tTxt) title.textContent = tTxt;
    var info = $('#lbInfo'), txt = '', eps = limitDemo.eps;
    if (isSeq) {
      var li = seqLimitInfo(f), n = clamp(Math.round(limitDemo.n), 1, 300), an = li.terms[n], L = li.L;
      if (!isFinite(an)) txt = 'n = ' + n + ' · aₙ 无定义';
      else if (L === null) txt = 'n = ' + n + ' · aₙ = ' + fnum(Math.round(an * 1e4) / 1e4) + ' · 未检测到极限';
      else {
        var err = Math.abs(an - L);
        txt = 'n = ' + n + ' · aₙ = ' + fnum(Math.round(an * 1e4) / 1e4) + ' · L ≈ ' + fnum(Math.round(L * 1e4) / 1e4) + ' · |aₙ − L| = ' + (err > 0 && err < 1e-4 ? err.toExponential(1) : fnum(Math.round(err * 1e4) / 1e4)) + (err <= eps ? ' ✓ < ε' : ' ✗ > ε');
      }
      var sl = $('#lbN'); if (sl && Number(sl.value) !== n) sl.value = String(n);
      var pb = $('#lbPlay');
      if (pb) { pb.classList.toggle('on', !!limitDemo.playing); var pt2 = limitDemo.playing ? '⏸ 暂停' : '▶ 逐项'; if (pb.textContent !== pt2) pb.textContent = pt2; }
    } else {
      var mode = limitDemo.mode;
      function fmt4(v) { return isFinite(v) ? fnum(Math.round(v * 1e4) / 1e4) : '无定义'; }
      if (mode === 'x0') {
        var r0 = estLimitAtX0(f, limitDemo.x0), L0 = r0.L;
        var ya = curveValue(f, limitDemo.x0 - limitDemo.delta), yb = curveValue(f, limitDemo.x0 + limitDemo.delta);
        limitDemo._L = L0;
        txt = 'x₀ = ' + fnum(limitDemo.x0) + ' · δ = ' + fnum(limitDemo.delta) + ' · 左 f = ' + fmt4(ya) + ' · 右 f = ' + fmt4(yb);
        if (L0 === null) txt += ' · 未检测到有限极限（左右不一致或发散）';
        else if (!isFinite(ya) || !isFinite(yb)) txt += ' · L ≈ ' + fmt4(L0) + ' · 最大误差 无定义';
        else {
          var me = Math.max(Math.abs(ya - L0), Math.abs(yb - L0));
          txt += ' · L ≈ ' + fmt4(L0) + ' · 最大误差 ' + fmt4(me) + (me <= eps + 1e-9 ? ' ✓ < ε' : ' ✗ > ε');
        }
      } else {
        var LX = tailLimitOf(f, 1), fX = curveValue(f, limitDemo.X);
        limitDemo._L = LX;
        txt = 'X = ' + fnum(Math.round(limitDemo.X * 10) / 10) + ' · f(X) = ' + fmt4(fX);
        if (LX === null) txt += ' · 未检测到有限极限（x → +∞）';
        else {
          var errX = Math.abs(fX - LX);
          txt += ' · L ≈ ' + fmt4(LX) + ' · |f − L| = ' + fmt4(errX) + (errX <= eps ? ' ✓ < ε' : ' ✗ > ε');
        }
      }
      var md = $('#lbMode'); if (md && md.value !== mode) md.value = mode;
      var x0w = $('#lbX0Wrap'); if (x0w) x0w.hidden = mode !== 'x0';
      var x0i = $('#lbX0'); if (x0i && document.activeElement !== x0i && Number(x0i.value) !== limitDemo.x0) x0i.value = String(limitDemo.x0);
      var dw = $('#lbDeltaWrap'); if (dw) dw.hidden = mode !== 'x0';
      var dsl = $('#lbDelta'); if (dsl) { var dvv = String(deltaToSlider(limitDemo.delta)); if (dsl.value !== dvv) dsl.value = dvv; }
      var dlab = $('#lbDeltaVal'); if (dlab) { var dt = fnum(limitDemo.delta); if (dlab.textContent !== dt) dlab.textContent = dt; }
      var iw = $('#lbInfWrap'); if (iw) iw.hidden = mode !== 'inf';
      var isl = $('#lbXInf'); if (isl) { var ivv = String(sliderFromX(limitDemo.X)); if (isl.value !== ivv) isl.value = ivv; }
      var ilab = $('#lbXInfVal'); if (ilab) { var xt = fnum(Math.round(limitDemo.X * 10) / 10); if (ilab.textContent !== xt) ilab.textContent = xt; }
    }
    if (info && info.textContent !== txt) info.textContent = txt;
    var es = $('#lbEps'); if (es && Number(es.value) !== eps) es.value = String(eps);
  }
  function drawLimitBand(col, L, eps, label) {
    if (L === null || !isFinite(L)) return;
    var yA = toScreenY(L + eps), yB = toScreenY(L - eps);
    ctx.fillStyle = rgba(col, 0.10);
    ctx.fillRect(0, Math.min(yA, yB), W, Math.abs(yB - yA));
    ctx.setLineDash([5, 5]); ctx.strokeStyle = rgba(col, 0.55); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, yA); ctx.lineTo(W, yA); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, yB); ctx.lineTo(W, yB); ctx.stroke();
    ctx.setLineDash([]);
    drawBadge(label, W - 110, toScreenY(L) + 24, col, true);
  }
  function drawLimitOverlay() {
    if (!limitDemo) return;
    ctx.save();
    if (limitDemo.kind === 'seq') {
      var f = findSeqById(limitDemo.seqId);
      if (!f || !f.show) { ctx.restore(); syncLimitBar(); return; }
      var li = seqLimitInfo(f), L = li.L, terms = li.terms;
      var n = clamp(Math.round(limitDemo.n), 1, 300);
      drawLimitBand(f.color, L, limitDemo.eps, 'L ≈ ' + (L === null ? '—' : fnum(Math.round(L * 1e4) / 1e4)) + ' · ε = ' + limitDemo.eps);
      var an = terms[n];
      if (isFinite(an)) {
        var sp = { x: toScreenX(n), y: toScreenY(an) };
        if (sp.x >= -20 && sp.x <= W + 20 && sp.y > -20 && sp.y < H + 20) {
          ctx.setLineDash([3, 4]); ctx.strokeStyle = rgba(f.color, 0.45); ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(sp.x, 54); ctx.lineTo(sp.x, H); ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(sp.x, sp.y, lw(8), 0, Math.PI * 2); ctx.fillStyle = rgba(f.color, 0.2); ctx.fill();
          ctx.beginPath(); ctx.arc(sp.x, sp.y, lw(5), 0, Math.PI * 2); ctx.fillStyle = f.color; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
        }
      }
    } else {
      var ff = findFnById(limitDemo.fnId);
      if (!ff || !ff.show) { ctx.restore(); syncLimitBar(); return; }
      var colF = ff.color || ACCENT, eps = limitDemo.eps, Lf = limitDemo._L;
      if (limitDemo.mode === 'x0') {
        Lf = estLimitAtX0(ff, limitDemo.x0).L;
        drawLimitBand(colF, Lf, eps, 'L ≈ ' + (Lf === null ? '—' : fnum(Math.round(Lf * 1e4) / 1e4)) + ' · ε = ' + eps);
        var sx0 = toScreenX(limitDemo.x0);
        ctx.setLineDash([4, 4]); ctx.strokeStyle = rgba(colF, 0.5); ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(sx0, 50); ctx.lineTo(sx0, H); ctx.stroke(); ctx.setLineDash([]);
        drawBadge('x₀ = ' + fnum(limitDemo.x0), clamp(sx0, 60, W - 46), 68, colF, false);
        var dv = limitDemo.delta;
        [limitDemo.x0 - dv, limitDemo.x0 + dv].forEach(function (xx, k) {
          var yy = curveValue(ff, xx); if (!isFinite(yy)) return;
          var sp = toScreen({ x: xx, y: yy });
          if (sp.y < -30 || sp.y > H + 30) return;
          ctx.setLineDash([3, 3]); ctx.strokeStyle = rgba(colF, 0.32); ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.moveTo(sp.x, sp.y); ctx.lineTo(sx0, sp.y); ctx.stroke(); ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(sp.x, sp.y, lw(7), 0, Math.PI * 2); ctx.fillStyle = rgba(colF, 0.2); ctx.fill();
          ctx.beginPath(); ctx.arc(sp.x, sp.y, lw(4.4), 0, Math.PI * 2); ctx.fillStyle = k ? '#fff' : colF; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = colF; if (k) ctx.stroke();
        });
      } else {
        Lf = tailLimitOf(ff, 1);
        drawLimitBand(colF, Lf, eps, 'L ≈ ' + (Lf === null ? '—' : fnum(Math.round(Lf * 1e4) / 1e4)) + ' · ε = ' + eps);
        var fy = curveValue(ff, limitDemo.X);
        if (isFinite(fy)) {
          var sp2 = toScreen({ x: limitDemo.X, y: fy });
          if (sp2.x >= -30 && sp2.x <= W + 30 && sp2.y > -30 && sp2.y < H + 30) {
            ctx.setLineDash([3, 4]); ctx.strokeStyle = rgba(colF, 0.45); ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.moveTo(sp2.x, 50); ctx.lineTo(sp2.x, H); ctx.stroke(); ctx.setLineDash([]);
            ctx.beginPath(); ctx.arc(sp2.x, sp2.y, lw(7), 0, Math.PI * 2); ctx.fillStyle = rgba(colF, 0.22); ctx.fill();
            ctx.beginPath(); ctx.arc(sp2.x, sp2.y, lw(4.6), 0, Math.PI * 2); ctx.fillStyle = colF; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
          }
        }
      }
    }
    ctx.restore();
    syncLimitBar();
  }

  /* pointerdown helper: edge hit (draggable kinds) wins; otherwise interior of a closed shape */
  function orientedShapeHit(edgeHit, p, s, shift) {
    if (p) return null;
    if (edgeHit) return OBJ_DRAG_KINDS.indexOf(edgeHit.kind) >= 0 ? edgeHit : null;
    /* interior drag only for already-selected shapes (or Shift+click to add to selection); plain unselected interior drag pans the canvas (tap still selects) */
    var inner = pickInterior(s);
    return inner && (isSelected(inner.id) || shift) ? inner : null;
  }
  /* ============================== pointer input ============================== */
  function evPos(e) {
    var r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function beginGesture(a, b) {
    var mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    gesture = { d0: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), world: toWorld(mid), scale0: view.scale };
  }
  function updateGesture() {
    var arr = Array.from(pointers.values());
    if (arr.length < 2) return;
    var a = arr[0], b = arr[1];
    var mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    var d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    var sc = clamp(gesture.scale0 * d / gesture.d0, 14, 360);
    view.scale = sc;
    view.cx = gesture.world.x - (mid.x - W / 2) / sc;
    view.cy = gesture.world.y + (mid.y - H / 2) / sc;
    schedule();
  }
  function startStroke(e, s) {
    if (stroke) return;
    stroke = { pointerId: e.pointerId, pts: [{ x: s.x, y: s.y }] };
    fx = null; selection = null; updateDelBtn();
    schedule();
  }

  cv.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var s = evPos(e);
    if (toolMenuOpen) closeToolMenu();
    closeDisplayMenu();
    closeStylePop();
    closeSceneMenu();
    if (mode3d) {
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      pointers.set(e.pointerId, { x: s.x, y: s.y, type: e.pointerType });
      if (pointers.size === 2) {
        var arrP = Array.from(pointers.values());
        threePinch = { d0: Math.max(1, Math.hypot(arrP[0].x - arrP[1].x, arrP[0].y - arrP[1].y)), zoom0: three.zoom };
        threeDrag = null;
      } else if (pointers.size === 1) {
        threeDrag = { id: e.pointerId, x: s.x, y: s.y };
      }
      schedule();
      return;
    }
    if (e.pointerType === 'pen') { penActiveUntil = performance.now() + 1500; }
    else if (e.pointerType === 'touch' && performance.now() < penActiveUntil) { e.preventDefault(); return; }
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    pointers.set(e.pointerId, { x: s.x, y: s.y, type: e.pointerType });
    if (pointers.size === 2) {
      stroke = null; drag = null; pan = null; tap = null; objDrag = null; transformDrag = null; textDrag = null; drawCreate = null; boxSel = null; clearHoldTimer();
      var arr = Array.from(pointers.values());
      beginGesture(arr[0], arr[1]);
      schedule();
      return;
    }
    if (pointers.size > 2) return;
    if (tool === 'eraser') {
      eraserStroke = { id: e.pointerId };
      eraseAt(s, e.pointerType === 'touch' ? 26 : 18);
      return;
    }
    if (tool === 'pen') { startStroke(e, s); return; }
    if (tool === 'move') {
      var isTouch = e.pointerType === 'touch';
      if (paramBindMode) { bindParamAt(s, toWorld(s), !!e.shiftKey); return; }
      var th = hitTransformHandle(s);
      if (th) {
        var hP = hitPoint(s, isTouch ? 26 : 18);
        var dToP = hP ? Math.hypot(s.x - toScreen(hP).x, s.y - toScreen(hP).y) : Infinity;
        var dToH = Math.hypot(s.x - th.point.x, s.y - th.point.y);
        if (!hP || dToH + 2 < dToP) { startTransformDrag(th, e, s); return; }
      }
      var p = hitPoint(s, isTouch ? 26 : 18);
      console.log('PDMOVE', s.x.toFixed(1), s.y.toFixed(1), 'hitP=', p ? (p.id + ':' + p.dep + ':lock' + p.lock) : 'null', 'bindMode=', !!paramBindMode);
      if (p && (!p.dep || p.dep === 'glider' || p.dep === 'curve')) {
        if (!p.lock) { drag = { id: p.id, pointerId: e.pointerId, x0: s.x, y0: s.y, moved: false, pushed: false, shiftKey: !!e.shiftKey }; return; }
      }
      var tHit = hitText(s);
      if (tHit) { textDrag = { id: tHit.id, pointerId: e.pointerId, x0: s.x, y0: s.y, wx0: tHit.x, wy0: tHit.y, moved: false, pushed: false, shiftKey: !!e.shiftKey }; return; }
      var edgeHit = p ? null : hitShape(s, isTouch ? 26 : 14);
      var shapeHit = orientedShapeHit(edgeHit, p, s, !!e.shiftKey);
      if (shapeHit) {
        var hitId = shapeHit.id, wasSel = isSelected(hitId), multiNow = selectedIds().length, addedAtDown = false;
        if (!e.shiftKey && !wasSel) { selection = hitId; multiSel = []; updateDelBtn(); }
        else if (e.shiftKey && !wasSel) { selectOnTap(hitId, true); addedAtDown = true; }
        var gids = selectedIds().slice();
        if (gids.indexOf(hitId) < 0) gids = [hitId];
        if (startGroupDrag(gids, e, s)) {
          objDrag.tapId = hitId; objDrag.addedAtDown = addedAtDown; objDrag.multiNow = multiNow; objDrag.wasSel = wasSel;
          updateHint(); schedule();
          return;
        }
      }
      if (p) { selectOnTap(p.id, e.shiftKey); return; }
      if (e.shiftKey || boxMode) { boxSel = { pointerId: e.pointerId, x0: s.x, y0: s.y, x1: s.x, y1: s.y, active: false, additive: !!e.shiftKey }; return; }
      tap = { sx: s.x, sy: s.y, pointerId: e.pointerId, moved: false, shiftKey: !!e.shiftKey };
      if (e.pointerType === 'touch') {
        clearHoldTimer();
        holdTimer = setTimeout(function () {
          holdTimer = 0;
          if (tap && tap.pointerId === e.pointerId && pointers.size === 1 && !tap.moved) {
            boxSel = { pointerId: e.pointerId, x0: s.x, y0: s.y, x1: s.x, y1: s.y, active: false, additive: true };
            tap = null; updateHint(); schedule();
          }
        }, 350);
      }
      return;
    }
    if (DRAG_CREATE_TOOLS.indexOf(tool) >= 0 && !pending.points.length) {
      drawCreate = { tool: tool, pointerId: e.pointerId, x0: s.x, y0: s.y, x1: s.x, y1: s.y, active: false, shiftKey: !!e.shiftKey };
      return;
    }
    tap = { sx: s.x, sy: s.y, pointerId: e.pointerId, moved: false, construct: true, shiftKey: !!e.shiftKey };
  });

  cv.addEventListener('pointermove', function (e) {
    var s = evPos(e);
    if (pointers.has(e.pointerId)) { var pp = pointers.get(e.pointerId); pp.x = s.x; pp.y = s.y; }
    if (mode3d) {
      if (pointers.size >= 2 && threePinch) {
        var arr3 = Array.from(pointers.values());
        var d3 = Math.max(1, Math.hypot(arr3[0].x - arr3[1].x, arr3[0].y - arr3[1].y));
        three.zoom = clamp(threePinch.zoom0 * d3 / threePinch.d0, 0.5, 2.6);
        schedule();
        return;
      }
      if (!threeDrag || threeDrag.id !== e.pointerId) return;
      var dx3 = s.x - threeDrag.x, dy3 = s.y - threeDrag.y;
      threeDrag.x = s.x; threeDrag.y = s.y;
      three.yaw += dx3 * 0.011;
      three.pitch = clamp(three.pitch + dy3 * 0.009, -1.45, 1.45);
      schedule();
      return;
    }
    if (gesture) { if (pointers.size >= 2) updateGesture(); return; }
    if (!pointers.has(e.pointerId)) return;
    if (eraserStroke && eraserStroke.id === e.pointerId) {
      eraseAt(s, e.pointerType === 'touch' || e.pointerType === 'pen' ? 24 : 18);
      return;
    }
    if (ignoreUntilEmpty) return;
    if (stroke && stroke.pointerId === e.pointerId) {
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      if (evs && evs.length) { for (var i = 0; i < evs.length; i++) stroke.pts.push(evPos(evs[i])); }
      else stroke.pts.push(s);
      schedule();
      return;
    }
    if (transformDrag && transformDrag.pointerId === e.pointerId) {
      var td = transformDrag;
      if (!td.moved && Math.hypot(s.x - td.sx, s.y - td.sy) > 3) td.moved = true;
      if (td.moved) {
        if (!td.pushed) { pushHistory(); td.pushed = true; }
        var pw = td.pivotW;
        if (td.type === 'rotate') {
          /* screen angle grows clockwise while world angle grows counter-clockwise: negate */
          var dAng = -(Math.atan2(s.y - td.pivotS.y, s.x - td.pivotS.x) - td.startAng);
          if (e.shiftKey) { var stA = Math.PI / 12; dAng = Math.round(dAng / stA) * stA; }
          var ca = Math.cos(dAng), sa = Math.sin(dAng);
          for (var tri = 0; tri < td.roots.length; tri++) {
            var rr = td.roots[tri], ddx = rr.x - pw.x, ddy = rr.y - pw.y;
            rr.it.x = pw.x + ddx * ca - ddy * sa; rr.it.y = pw.y + ddx * sa + ddy * ca;
          }
        } else {
          var k = Math.hypot(s.x - td.pivotS.x, s.y - td.pivotS.y) / td.startDist;
          if (e.shiftKey) k = Math.max(0.1, Math.round(k * 10) / 10);
          k = clamp(k, 0.05, 20);
          for (var si = 0; si < td.roots.length; si++) {
            var r2 = td.roots[si];
            r2.it.x = pw.x + (r2.x - pw.x) * k; r2.it.y = pw.y + (r2.y - pw.y) * k;
          }
        }
        computeAll(); refreshLoci(); schedule();
      }
      return;
    }
    if (drag) {
      if (Math.hypot(s.x - drag.x0, s.y - drag.y0) > 3) drag.moved = true;
      if (drag.moved) console.log('DRAGMOVE', drag.id, s.x.toFixed(1), s.y.toFixed(1));
      if (drag.moved) {
        if (!drag.pushed) { pushHistory(); drag.pushed = true; }
        var targetDrag = getItem(drag.id);
        var wNow = toWorld(s);
        if (targetDrag && targetDrag.kind === 'point' && !targetDrag.dep) {
          var snapP = null, snapD = e.pointerType === 'touch' ? 16 : 9;
          for (var qi = 0; qi < scene.items.length; qi++) {
            var qit = scene.items[qi];
            if (qit === targetDrag || qit.kind !== 'point' || !isFinite(qit.x) || !isFinite(qit.y)) continue;
            if (!curvePointVisible(qit)) continue;
            var qsp = toScreen(qit), qd = Math.hypot(qsp.x - s.x, qsp.y - s.y);
            if (qd < snapD) { snapD = qd; snapP = qit; }
          }
          if (snapP) wNow = { x: snapP.x, y: snapP.y };
        }
        dragPointTo(targetDrag, wNow);
        if (traced[drag.id]) recordTracePoint(getItem(drag.id));
        schedule();
      }
      return;
    }
    if (objDrag) {
      if (objDrag.pointerId !== e.pointerId) return;
      if (!objDrag.moved && Math.hypot(s.x - objDrag.x0, s.y - objDrag.y0) > 3) objDrag.moved = true;
      if (objDrag.moved) {
        if (!objDrag.pushed) { pushHistory(); objDrag.pushed = true; }
        var odx = (s.x - objDrag.x0) / view.scale, ody = -(s.y - objDrag.y0) / view.scale;
        for (var orr = 0; orr < objDrag.roots.length; orr++) {
          var rootI = objDrag.roots[orr];
          rootI.it.x = rootI.x + odx; rootI.it.y = rootI.y + ody;
        }
        computeAll();
        schedule();
      }
      return;
    }
    if (textDrag) {
      if (textDrag.pointerId !== e.pointerId) return;
      if (Math.hypot(s.x - textDrag.x0, s.y - textDrag.y0) > 3) textDrag.moved = true;
      if (textDrag.moved) {
        if (!textDrag.pushed) { pushHistory(); textDrag.pushed = true; }
        var tit = getItem(textDrag.id);
        if (tit) { tit.x = textDrag.wx0 + (s.x - textDrag.x0) / view.scale; tit.y = textDrag.wy0 - (s.y - textDrag.y0) / view.scale; }
        schedule();
      }
      return;
    }
    if (boxSel) {
      if (boxSel.pointerId !== e.pointerId) return;
      boxSel.x1 = s.x; boxSel.y1 = s.y;
      if (!boxSel.active && Math.hypot(boxSel.x1 - boxSel.x0, boxSel.y1 - boxSel.y0) > 5) boxSel.active = true;
      schedule();
      return;
    }
    if (drawCreate) {
      if (drawCreate.pointerId !== e.pointerId) return;
      drawCreate.x1 = s.x; drawCreate.y1 = s.y; drawCreate.shiftKey = !!e.shiftKey;
      if (!drawCreate.active && Math.hypot(s.x - drawCreate.x0, s.y - drawCreate.y0) > 8) drawCreate.active = true;
      if (drawCreate.active) schedule();
      return;
    }
    if (tap) {
      if (Math.hypot(s.x - tap.sx, s.y - tap.sy) > 7) { tap.moved = true; clearHoldTimer(); }
      if (tap.moved && tool === 'move') {
        if (!pan) pan = { x0: tap.sx, y0: tap.sy, cx0: view.cx, cy0: view.cy, pointerId: e.pointerId };
        view.cx = pan.cx0 - (s.x - pan.x0) / view.scale;
        view.cy = pan.cy0 + (s.y - pan.y0) / view.scale;
        schedule();
      }
      return;
    }
  });

  function endPointer(e) {
    var wasCancel = e.type === 'pointercancel';
    clearHoldTimer();
    if (mode3d) {
      if (threeDrag && threeDrag.id === e.pointerId) threeDrag = null;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) threePinch = null;
      if (pointers.size === 1 && !threeDrag) {
        var left = Array.from(pointers.entries())[0];
        if (left) threeDrag = { id: Number(left[0]), x: left[1].x, y: left[1].y };
      }
      schedule();
      return;
    }
    pointers.delete(e.pointerId);
    if (eraserStroke && eraserStroke.id === e.pointerId) { eraserStroke = null; persist(); schedule(); return; }
    if (gesture) {
      if (pointers.size < 2) {
        gesture = null;
        if (pointers.size > 0) ignoreUntilEmpty = true;
      }
      return;
    }
    if (pointers.size === 0) ignoreUntilEmpty = false;
    if (stroke && stroke.pointerId === e.pointerId) {
      var st = stroke; stroke = null;
      if (!wasCancel) finishStroke(st.pts); else schedule();
      return;
    }
    if (transformDrag && transformDrag.pointerId === e.pointerId) {
      var td0 = transformDrag; transformDrag = null;
      if (td0.moved) { refreshLoci(); refreshAnalysis(); persist(); updateHint(); }
      schedule();
      return;
    }
    if (drag && drag.pointerId === e.pointerId) {
      var d = drag; drag = null;
      if (!d.moved) { selectOnTap(d.id, d.shiftKey); }
      else { refreshLoci(); persist(); }
      schedule();
      return;
    }
    if (textDrag && textDrag.pointerId === e.pointerId) {
      var td = textDrag; textDrag = null;
      if (td.shiftKey) selectOnTap(td.id, true); else { selection = td.id; multiSel = []; updateDelBtn(); }
      persist(); schedule(); return;
    }
    if (objDrag && objDrag.pointerId === e.pointerId) {
      var od = objDrag; objDrag = null; transformDrag = null;
      if (od.moved) { refreshLoci(); persist(); updateHint(); }
      else if (od.shiftKey) { if (!od.addedAtDown) selectOnTap(od.tapId, true); }
      else if (od.multiNow > 1 && od.wasSel) setSelectionIds([od.tapId]);
      else setSelectionIds([od.tapId]);
      schedule(); return;
    }
    if (pan && pan.pointerId === e.pointerId) { pan = null; persist(); return; }
    if (boxSel && boxSel.pointerId === e.pointerId) {
      var bs = boxSel; boxSel = null;
      if (!wasCancel && bs.active) applyBoxSelect(bs);
      schedule(); return;
    }
    if (drawCreate && drawCreate.pointerId === e.pointerId) {
      var dc = drawCreate; drawCreate = null;
      if (!wasCancel) {
        if (dc.active) { var ec = evPos(e); dc.x1 = ec.x; dc.y1 = ec.y; dc.shiftKey = !!e.shiftKey; finishDrawCreate(dc); }
        else handleTap(toWorld({ x: dc.x0, y: dc.y0 }), { x: dc.x0, y: dc.y0 }, !!e.shiftKey);
      }
      schedule(); return;
    }
    if (tap && tap.pointerId === e.pointerId) {
      var tp = tap; tap = null;
      if (!tp.moved && !wasCancel) handleTap(toWorld({ x: tp.sx, y: tp.sy }), { x: tp.sx, y: tp.sy }, !!tp.shiftKey);
      return;
    }
  }
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', endPointer);
  cv.addEventListener('wheel', function (e) {
    e.preventDefault();
    if (mode3d) {
      three.zoom = clamp(three.zoom * Math.exp(-e.deltaY * 0.0012), 0.5, 2.6);
      schedule();
      return;
    }
    var s = evPos(e), w = toWorld(s);
    var sc = clamp(view.scale * Math.exp(-e.deltaY * 0.0012), 14, 360);
    view.scale = sc;
    view.cx = w.x - (s.x - W / 2) / sc;
    view.cy = w.y + (s.y - H / 2) / sc;
    schedule();
  }, { passive: false });

  /* ============================== UI bindings ============================== */
  function bindUI() {
    var tb = document.querySelectorAll('.tbtn[data-tool]');
    for (var i = 0; i < tb.length; i++) {
      tb[i].addEventListener('click', function () { setTool(this.dataset.tool); });
    }
    var xms = document.querySelectorAll('#xformBar .xm[data-xmode]');
    for (var xi = 0; xi < xms.length; xi++) {
      xms[xi].addEventListener('click', function () {
        xfMode = this.dataset.xmode;
        pending.objs = []; pending.xf = null;
        if (tool !== 'xform') setTool('xform');
        updateXformBar(); updateHint(); schedule();
      });
    }
    var fai = $('#xfAngle');
    if (fai) fai.addEventListener('change', function () {
      var v = parseFloat(fai.value);
      if (isFinite(v)) xfAngle = clamp(v, -180, 180);
      fai.value = String(xfAngle);
      toast('旋转角度设为 ' + xfAngle + '°（下次创建旋转变换时生效）', 1500);
    });
    var fki = $('#xfK');
    if (fki) fki.addEventListener('change', function () {
      var v = parseFloat(fki.value);
      if (isFinite(v)) xfK = clamp(v, 0.1, 4);
      fki.value = String(xfK);
      toast('位似比设为 ' + xfK + '（下次创建位似变换时生效）', 1500);
    });
    var threeBtn = $('#threeBtn');
    if (threeBtn) threeBtn.addEventListener('click', function () { toggle3D(); });
    var sbs = document.querySelectorAll('#threeBar .xm[data-shape]');
    for (var si = 0; si < sbs.length; si++) {
      sbs[si].addEventListener('click', function () {
        three.shape = this.dataset.shape;
        for (var sj = 0; sj < sbs.length; sj++) sbs[sj].classList.toggle('active', sbs[sj] === this);
        schedule();
      });
    }
    var tAuto = $('#threeAuto');
    if (tAuto) tAuto.addEventListener('click', function () {
      three.auto = !three.auto;
      tAuto.classList.toggle('on', three.auto);
      schedule();
    });
    cv.addEventListener('dblclick', function (e) {
      if (mode3d) { three.yaw = 0.65; three.pitch = -0.42; three.zoom = 1; schedule(); return; }
      var ds = evPos(e);
      var dtx = hitText(ds);
      if (dtx) { openTextEditor(ds, { x: dtx.x, y: dtx.y }, dtx.id); return; }
      if (tool !== 'move') return;
      if (!hitPoint(ds, 20) && !hitShape(ds, 16)) resetView2D();
    });
    $('#undoBtn').addEventListener('click', undo);
    $('#redoBtn').addEventListener('click', redo);
    $('#delBtn').addEventListener('click', deleteSelected);
    $('#clearBtn').addEventListener('click', requestClear);
    var tAct = $('#toastAct');
    if (tAct) tAct.addEventListener('click', function () {
      var fn = toastActFn; toastActFn = null; tAct.hidden = true;
      var tt = $('#toast'); if (tt) tt.classList.remove('show');
      if (fn) fn();
    });
    $('#panelBtn').addEventListener('click', function () { openPanel(); });
    $('#panelClose').addEventListener('click', function () { openPanel(false); });
    var displayBtn = $('#displayBtn'), displayMenu = $('#displayMenu');
    if (displayBtn && displayMenu) {
      displayBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var open = displayMenu.hidden;
        displayMenu.hidden = !open;
        displayBtn.classList.toggle('open', open);
        displayBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      displayMenu.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      displayMenu.addEventListener('click', function (ev) {
        var t = ev.target; while (t && t !== displayMenu && t.tagName !== 'BUTTON') t = t.parentNode;
        if (t && t.id === 'exportBtn') closeDisplayMenu();
      });
      document.addEventListener('pointerdown', function (ev) {
        if (displayMenu.hidden) return;
        if (displayBtn.contains(ev.target) || displayMenu.contains(ev.target)) return;
        closeDisplayMenu();
      });
    }
    var clBtn = $('#curveLabelBtn');
    if (clBtn) {
      clBtn.classList.toggle('on', showCurveLabels);
      clBtn.addEventListener('click', function () {
        showCurveLabels = !showCurveLabels;
        clBtn.classList.toggle('on', showCurveLabels);
        try { localStorage.setItem(CURVE_LABEL_KEY, showCurveLabels ? '1' : '0'); } catch (_) {}
        toast(showCurveLabels ? '已显示曲线标签 y = f(x)' : '已隐藏曲线标签', 1300);
        schedule();
      });
    }
    var fdIn = $('#fdInput');
    if (fdIn) {
      fdIn.addEventListener('input', updateDockPreview);
      fdIn.addEventListener('keydown', function (ev) {
        ev.stopPropagation();
        if (ev.key === 'Enter') { ev.preventDefault(); commitFnDock(); }
        else if (ev.key === 'Escape') { ev.preventDefault(); fdIn.value = ''; updateDockPreview(); fdIn.blur(); }
      });
    }
    var fdAddBtn = $('#fdAdd'); if (fdAddBtn) fdAddBtn.addEventListener('click', commitFnDock);
    var fdTplBtn = $('#fdTpl'); if (fdTplBtn) fdTplBtn.addEventListener('click', function () { openFnBuilder(); });
    var fdHwBtn = $('#fdHw'); if (fdHwBtn) fdHwBtn.addEventListener('click', openHwPad);
    var fdHideBtn = $('#fdHide');
    if (fdHideBtn) fdHideBtn.addEventListener('click', function () {
      fnDockCollapsed = true; try { localStorage.setItem(DOCK_KEY, '0'); } catch (_) {}
      updateDockUI();
    });
    var fdShowBtn = $('#fdShow');
    if (fdShowBtn) fdShowBtn.addEventListener('click', function () {
      fnDockCollapsed = false; try { localStorage.setItem(DOCK_KEY, '1'); } catch (_) {}
      updateDockUI();
      var fi = $('#fdInput'); if (fi) fi.focus();
    });
    var psCol = $('#psCollapse');
    if (psCol) psCol.addEventListener('click', function () {
      psCollapsed = !psCollapsed;
      try { localStorage.setItem(PS_COLLAPSE_KEY, psCollapsed ? '1' : '0'); } catch (_) {}
      renderParamStrip();
    });
    var mBtn = $('#measureBtn');
    if (mBtn) {
      mBtn.classList.toggle('on', showMeasures);
      mBtn.addEventListener('click', function () {
        showMeasures = !showMeasures;
        mBtn.classList.toggle('on', showMeasures);
        try { localStorage.setItem(MEASURE_KEY, showMeasures ? '1' : '0'); } catch (_) {}
        toast(showMeasures ? '已开启自动标注：所有图形显示长度 / 半径 / 面积' : '已关闭自动标注（选中对象仍显示数值）', 1500);
        schedule();
      });
    }
    var cBtn = $('#coordBtn');
    if (cBtn) {
      cBtn.classList.toggle('on', showCoords);
      cBtn.addEventListener('click', function () {
        showCoords = !showCoords;
        cBtn.classList.toggle('on', showCoords);
        try { localStorage.setItem(COORD_KEY, showCoords ? '1' : '0'); } catch (_) {}
        toast(showCoords ? '已开启点坐标读数：所有点显示 (x, y)' : '已关闭点坐标读数（选中点仍显示坐标）', 1500);
        schedule();
      });
    }
    var miInp = $('#miniInput');
    if (miInp) {
      miInp.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      miInp.addEventListener('keydown', function (ev) {
        ev.stopPropagation();
        if (ev.key === 'Enter') { ev.preventDefault(); closeMiniInput(true); }
        else if (ev.key === 'Escape') { ev.preventDefault(); closeMiniInput(false); }
      });
      miInp.addEventListener('blur', function () { if (miniEdit) closeMiniInput(true); });
    }
    var bmb = $('#boxModeBtn');
    if (bmb) {
      bmb.classList.toggle('on', boxMode);
      bmb.addEventListener('click', function () {
        setBoxMode(!boxMode);
        toast(boxMode ? '框选模式已开启：拖空白画框（B 或 Esc 退出）' : '框选模式已关闭', 1500);
      });
    }
    var rcb = $('#recogBtn');
    if (rcb) { syncRecogBtn(); rcb.addEventListener('click', cycleRecogLevel); }
    var eBtn = $('#exportBtn');
    if (eBtn) eBtn.addEventListener('click', exportPng);
    var lBtn = $('#labelBtn');
    if (lBtn) {
      lBtn.classList.toggle('on', showLabels);
      lBtn.addEventListener('click', function () {
        showLabels = !showLabels;
        lBtn.classList.toggle('on', showLabels);
        try { localStorage.setItem(LABEL_KEY, showLabels ? '1' : '0'); } catch (_) {}
        toast(showLabels ? '已显示点的字母标签（A、B、C…）' : '已隐藏点的字母标签', 1400);
        schedule();
      });
    }
    var lbN = $('#lbN');
    if (lbN) lbN.addEventListener('input', function () { if (limitDemo) { limitDemo.n = clamp(Number(lbN.value) || 1, 1, 300); syncLimitBar(); schedule(); } });
    var lbEps = $('#lbEps');
    if (lbEps) lbEps.addEventListener('change', function () { if (limitDemo) { limitDemo.eps = Number(lbEps.value) || 0.05; syncLimitBar(); schedule(); } });
    var lbMode = $('#lbMode');
    if (lbMode) lbMode.addEventListener('change', function () { if (limitDemo && limitDemo.kind === 'func') { limitDemo.mode = lbMode.value === 'inf' ? 'inf' : 'x0'; applyFuncLimitView(); syncLimitBar(); schedule(); } });
    var lbX0 = $('#lbX0');
    if (lbX0) lbX0.addEventListener('change', function () { if (limitDemo && limitDemo.kind === 'func') { var vx = parseFloat(lbX0.value); if (isFinite(vx)) { limitDemo.x0 = vx; if (limitDemo.mode === 'x0') applyFuncLimitView(); } else lbX0.value = String(limitDemo.x0); syncLimitBar(); schedule(); } });
    var lbDelta = $('#lbDelta');
    if (lbDelta) lbDelta.addEventListener('input', function () { if (limitDemo && limitDemo.kind === 'func') { limitDemo.delta = sliderToDelta(lbDelta.value); syncLimitBar(); schedule(); } });
    var lbXInf = $('#lbXInf');
    if (lbXInf) lbXInf.addEventListener('input', function () { if (limitDemo && limitDemo.kind === 'func') { limitDemo.X = XFromSlider(lbXInf.value); if (limitDemo.mode === 'inf') applyFuncLimitView(); syncLimitBar(); schedule(); } });
    var lbPlay = $('#lbPlay'); if (lbPlay) lbPlay.addEventListener('click', toggleLimitPlay);
    var lbClose = $('#lbClose'); if (lbClose) lbClose.addEventListener('click', closeSeqLimitDemo);
    var lbBar = $('#limitBar'); if (lbBar) lbBar.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
    var vr = $('#viewReset');
    if (vr) vr.addEventListener('click', resetView2D);
    var scAdd = $('#sceneAdd');
    if (scAdd) scAdd.addEventListener('click', function () { closeSceneMenu(); var sc = addScene(null); toast('已新建 ' + sc.name, 1200); });
    var scRen = $('#sceneRename');
    if (scRen) scRen.addEventListener('click', function () {
      var inp = $('#sceneNameInput'); if (!inp) return;
      var cur = findScene(scenesDoc.active);
      inp.value = cur ? cur.name : '';
      inp.hidden = false; inp.focus(); inp.select();
    });
    var scName = $('#sceneNameInput');
    if (scName) {
      scName.addEventListener('keydown', function (ev) {
        ev.stopPropagation();
        if (ev.key === 'Enter') { ev.preventDefault(); renameActiveScene(scName.value); scName.hidden = true; }
        else if (ev.key === 'Escape') { ev.preventDefault(); scName.hidden = true; }
      });
      scName.addEventListener('blur', function () { if (!scName.hidden) { renameActiveScene(scName.value); scName.hidden = true; } });
      scName.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
    }
    var scFile = $('#sceneFile');
    if (scFile) scFile.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var m = $('#sceneMenu'); if (!m) return;
      sceneMenuOpen = !sceneMenuOpen; m.hidden = !sceneMenuOpen;
    });
    var scSave = $('#sceneSave');
    if (scSave) scSave.addEventListener('click', function () { closeSceneMenu(); saveSceneFile(); });
    var scOpen = $('#sceneOpen');
    if (scOpen) scOpen.addEventListener('click', function () { closeSceneMenu(); requestOpenSceneFile(); });
    var scDel = $('#sceneDel');
    if (scDel) scDel.addEventListener('click', function () { closeSceneMenu(); deleteActiveScene(); });
    var scTpl = $('#sceneTpl');
    if (scTpl) scTpl.addEventListener('click', function () { closeSceneMenu(); openTplLib(); });
    var tlClose = $('#tlClose');
    if (tlClose) tlClose.addEventListener('click', closeTplLib);
    var tlModal = $('#tplLib');
    if (tlModal) tlModal.addEventListener('click', function (ev) { if (ev.target === tlModal) closeTplLib(); });
    var pj = $('#projBtn');
    if (pj) {
      pj.classList.toggle('on', projectorMode);
      document.body.classList.toggle('projector', projectorMode);
      pj.addEventListener('click', function () {
        projectorMode = !projectorMode;
        pj.classList.toggle('on', projectorMode);
        document.body.classList.toggle('projector', projectorMode);
        try { localStorage.setItem(PROJ_KEY, projectorMode ? '1' : '0'); } catch (_) {}
        toast(projectorMode ? '已开启投影大字号：刻度、点、线宽与标注同步放大' : '已关闭投影大字号', 1500);
        schedule();
      });
    }
    var teInp = $('#textEditor');
    if (teInp) {
      teInp.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      teInp.addEventListener('keydown', function (ev) {
        ev.stopPropagation();
        if (ev.key === 'Enter') { ev.preventDefault(); commitTextEditor(); }
        else if (ev.key === 'Escape') { ev.preventDefault(); cancelTextEditor(); }
      });
      teInp.addEventListener('blur', function () { if (textEdit) commitTextEditor(); });
    }
    var mks = document.querySelectorAll('#markBar .xm[data-mark]');
    for (var mi = 0; mi < mks.length; mi++) {
      mks[mi].addEventListener('click', function () {
        markMode = this.dataset.mark;
        updateMarkBar();
        if (tool !== 'mark') setTool('mark'); else { updateHint(); schedule(); }
      });
    }
    var tBk = $('#threeBack');
    if (tBk) tBk.addEventListener('click', function () { exit3D(); });
    var moreBtn = $('#moreToolsBtn'), tm = $('#toolMenu');
    if (tm) {
      tm.textContent = '';
      TOOL_MENU.forEach(function (def) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'tmenu-item'; b.dataset.tool = def.tool; b.setAttribute('role', 'menuitem');
        b.appendChild(el('b', null, def.name));
        b.appendChild(el('span', null, def.desc));
        b.addEventListener('click', function () { closeToolMenu(); setTool(def.tool); });
        tm.appendChild(b);
      });
      var optBtn = document.createElement('button');
      optBtn.type = 'button'; optBtn.id = 'autoReturnToggle'; optBtn.className = 'tmenu-opt';
      optBtn.appendChild(el('b', null, '✓ 完成后自动回到选择'));
      optBtn.appendChild(el('span', null, '关闭后保持当前工具，适合连续画多个图形（点 / 中点 / 文字等始终连续）'));
      optBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        autoReturn = !autoReturn;
        try { localStorage.setItem(AUTO_RETURN_KEY, autoReturn ? '1' : '0'); } catch (_) {}
        updateAutoReturnUI();
        toast(autoReturn ? '完成后自动回到选择' : '已关闭自动返回：保持当前工具连续构造', 1500);
      });
      tm.appendChild(optBtn);
      tm.appendChild(el('div', 'tmenu-foot', '快捷键：V 移动 · P 手绘 · E 橡皮 · T 点 · S 线段 · L 直线 · C 圆 · G 多边形 · A 角度 · K 标记 · N 文字 · Esc 取消 · Ctrl+Z 撤销 · Ctrl+C/V 复制粘贴 · Ctrl+D 再制'));
    }
    if (moreBtn) moreBtn.addEventListener('click', function (ev) {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      if (toolMenuOpen) closeToolMenu(); else openToolMenu();
    });
    var anClose = $('#anClose');
    if (anClose) anClose.addEventListener('click', closeAnalysis);
    var sp = $('#stylePop');
    if (sp) {
      sp.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      sp.addEventListener('click', function (ev) {
        var t = ev.target; while (t && t !== sp && t.tagName !== 'BUTTON') t = t.parentNode;
        if (!t || t === sp) return;
        if (t.dataset.lw != null) applyStyle('lw', Number(t.dataset.lw));
        else if (t.dataset.dash != null) applyStyle('dash', Number(t.dataset.dash));
        else if (t.dataset.fill != null) applyStyle('fill', Number(t.dataset.fill));
        else if (t.dataset.pd != null) applyStyle('psize', Number(t.dataset.pd));
        ev.stopPropagation();
      });
      var sl = $('#spLabel');
      if (sl) {
        sl.addEventListener('keydown', function (ev) {
          ev.stopPropagation();
          if (ev.key === 'Enter') { ev.preventDefault(); sl.blur(); }
          else if (ev.key === 'Escape') { ev.preventDefault(); closeStylePop(); }
        });
        sl.addEventListener('change', function () {
          var items = selectedStyledItems();
          if (items.length !== 1 || items[0].kind !== 'point') return;
          pushHistory(); items[0].label = String(sl.value || '').trim().slice(0, 4); afterChange();
        });
      }
    }
    var fnTplBtn = $('#fnTemplateBtn');
    if (fnTplBtn) fnTplBtn.addEventListener('click', openFnBuilder);
    buildFnBuilderUI();
    var fnHwBtn = $('#fnHwBtn');
    if (fnHwBtn) fnHwBtn.addEventListener('click', openHwPad);
    bindHwCanvas();
    var hwUndoBtn = $('#hwUndo'); if (hwUndoBtn) hwUndoBtn.addEventListener('click', hwUndoStroke);
    var hwClearBtn = $('#hwClear'); if (hwClearBtn) hwClearBtn.addEventListener('click', hwClearAll);
    var hwRecogBtn = $('#hwRecogBtn'); if (hwRecogBtn) hwRecogBtn.addEventListener('click', function () { runHwRecognition(true); });
    var hwGenBtn = $('#hwGenerate'); if (hwGenBtn) hwGenBtn.addEventListener('click', hwGenerate);
    var hwCancelBtn = $('#hwCancel'); if (hwCancelBtn) hwCancelBtn.addEventListener('click', closeHwPad);
    var hwCloseBtn = $('#hwClose'); if (hwCloseBtn) hwCloseBtn.addEventListener('click', closeHwPad);
    var hwExprInp = $('#hwExpr');
    if (hwExprInp) hwExprInp.addEventListener('keydown', function (ev) {
      ev.stopPropagation();
      if (ev.key === 'Enter') { ev.preventDefault(); hwGenerate(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); closeHwPad(); }
    });
    var hwModal = $('#hwPad');
    if (hwModal) hwModal.addEventListener('click', function (ev) { if (ev.target === hwModal) closeHwPad(); });
    if (typeof ResizeObserver !== 'undefined') {
      try {
        var hwCvEl = $('#hwCanvas');
        if (hwCvEl) new ResizeObserver(function () { if (hwOpen) sizeHwCanvas(); }).observe(hwCvEl);
      } catch (_) { /* ignore */ }
    }
    $('#fnAdd').addEventListener('click', function () {
      var inp = $('#fnInput'); var v = inp.value.trim();
      if (!v) { toast('请输入函数表达式，如 x^2 - 2x - 3', 1500); return; }
      var f = addFunction(v); if (f) { inp.value = ''; toast('已添加 y = ' + f.expr, 1300); }
    });
    $('#seqAdd').addEventListener('click', function () {
      var inp = $('#seqInput'); var v = inp.value.trim();
      if (!v) { toast('请输入数列通项，如 1/n', 1500); return; }
      var f = addSequence(v); if (f) { inp.value = ''; toast('已添加 aₙ = ' + f.expr, 1300); }
    });
    $('#fnInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#fnAdd').click(); });
    $('#seqInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#seqAdd').click(); });
    var fc = document.querySelectorAll('#fnChips .chip');
    for (var a = 0; a < fc.length; a++) fc[a].addEventListener('click', function () { $('#fnInput').value = this.dataset.fn; $('#fnInput').focus(); });
    var sc = document.querySelectorAll('#seqChips .chip');
    for (var b = 0; b < sc.length; b++) sc[b].addEventListener('click', function () { $('#seqInput').value = this.dataset.seq; $('#seqInput').focus(); });

    window.addEventListener('keydown', function (e) {
      if (fnBuild) { if (handleFnBuilderKey(e)) e.preventDefault(); return; }
      if (hwOpen) {
        var tagHw = (e.target && e.target.tagName) || '';
        if (tagHw === 'INPUT' || tagHw === 'TEXTAREA') { if (e.key === 'Escape') { e.preventDefault(); closeHwPad(); } return; }
        if (e.key === 'Escape') { e.preventDefault(); closeHwPad(); }
        return;
      }
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      var key = (e.key || '').toLowerCase();
      var tlEl = $('#tplLib');
      if (tlEl && !tlEl.hidden) { if (key === 'escape') { e.preventDefault(); closeTplLib(); } return; }
      if (key === 'escape' && toolMenuOpen) { e.preventDefault(); closeToolMenu(); return; }
      if (key === 'escape' && sceneMenuOpen) { e.preventDefault(); closeSceneMenu(); return; }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === 'c') { if (selectedIds().length) { e.preventDefault(); copySelection(); } return; }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === 'v') { e.preventDefault(); pasteClipboard(); return; }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === 'd') { e.preventDefault(); if (selectedIds().length) { copySelection(true); pasteClipboard(); } return; }
      if (!mode3d && !e.ctrlKey && !e.metaKey && !e.altKey && key === 'b') {
        e.preventDefault(); setBoxMode(!boxMode);
        toast(boxMode ? '框选模式已开启：拖空白画框（B 或 Esc 退出）' : '框选模式已关闭', 1500);
        return;
      }
      if (!mode3d && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === 'a' && tool === 'move') { e.preventDefault(); selectAllItems(); return; }
      if (!mode3d && tool === 'move' && selectedIds().length && !e.ctrlKey && !e.metaKey && !e.altKey && (key === 'arrowleft' || key === 'arrowright' || key === 'arrowup' || key === 'arrowdown')) {
        e.preventDefault(); nudgeSelection(key, e.shiftKey ? 10 : 1); return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !mode3d && KEY_TOOLS[key]) { e.preventDefault(); setTool(KEY_TOOLS[key]); return; }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && key === 'z') { e.preventDefault(); undo(); }
      else if ((e.ctrlKey || e.metaKey) && ((e.shiftKey && key === 'z') || key === 'y')) { e.preventDefault(); redo(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
      else if (e.key === 'Escape') {
        if (mode3d) { exit3D(); return; }
        clearHoldTimer(); transformDrag = null;
        if (paramBindMode) { paramBindMode = null; renderParamStrip(); updateHint(); schedule(); toast('已取消绑定', 1100); return; }
        if (boxMode) { setBoxMode(false); toast('已退出框选模式', 1100); return; }
        closeDisplayMenu(); if (textEdit) cancelTextEditor(); pending.points = []; pending.objs = []; pending.xf = null; selection = null; multiSel = []; boxSel = null; closeStylePop(); updateXformBar(); updateHint(); updateDelBtn(); schedule();
      }
    });
    if (typeof ResizeObserver !== 'undefined') {
      try { new ResizeObserver(function () { sizeCanvas(); }).observe(stage); } catch (_) {}
    }
    window.addEventListener('resize', function () { sizeCanvas(); if (hwOpen) sizeHwCanvas(); });
  }

  /* ============================== lesson templates ============================== */
  function tplPoint(x, y, color) { return addItem({ kind: 'point', x: x, y: y, dep: null, color: color || ACCENT }); }   /* OPT_TPL_DONE */
  function tplSeg(a, b, color) { return addItem({ kind: 'segment', p1: a.id, p2: b.id, color: color || ACCENT }); }
  function tplPoly(points, color) { return addItem({ kind: 'polygon', pts: points.map(function (p) { return p.id; }), color: color || ACCENT }); }
  function tplMid(a, b, color) { var m = addItem({ kind: 'point', dep: 'mid', a: a.id, b: b.id, color: color || '#e2572b' }); computeAll(); return m; }
  function tplGlider(onObj, t, color) { var g = addItem({ kind: 'point', dep: 'glider', on: onObj.id, t: t, color: color || '#c17f00' }); computeAll(); return g; }
  function tplText(x, y, text, color, size) { return addItem({ kind: 'text', x: x, y: y, text: text, size: size || 15, color: color || '#475569' }); }
  function tplAngle(a, b, c, color) { return addItem({ kind: 'angle', a: a.id, b: b.id, c: c.id, color: color || '#0e9fa6' }); }
  function tplFn(expr, params, color) { return addFunction(expr, { params: params || null, color: color || null }); }
  var LESSON_TEMPLATES = [
    {
      id: 'unit-circle', name: '单位圆与三角函数', tag: '必修一',
      desc: '单位圆、圆上动点与角；拖动橙点观察角与坐标实时变化',
      build: function () {
        view.scale = 68; view.cx = 0; view.cy = 0;
        var O = tplPoint(0, 0, '#94a3b8');
        var P = tplPoint(1, 0, '#94a3b8');
        var c = addItem({ kind: 'circle', p1: O.id, p2: P.id, color: ACCENT });
        var G = tplGlider(c, Math.PI / 4, '#e2572b');
        tplSeg(O, P, '#94a3b8');
        tplSeg(O, G, '#c17f00');
        tplAngle(P, O, G, '#0e9fa6');
      }
    },
    {
      id: 'quad-family', name: '二次函数族', tag: '必修一',
      desc: 'y = a(x−h)²+k：左侧参数条直接拖动 / 播放，观察顶点与零点',
      build: function () { view.scale = 54; tplFn('a*(x - h)^2 + k', { a: 1, h: 0, k: -1 }, '#2f6bff'); }
    },
    {
      id: 'quad-zeros', name: '二次函数零点探究', tag: '必修一',
      desc: 'y = ax²+bx+c；配合卡片「分析」查看零点、顶点与对称轴',
      build: function () { view.scale = 50; tplFn('a*x^2 + b*x + c', { a: 1, b: -2, c: -3 }, '#2f6bff'); }
    },
    {
      id: 'exp-log', name: '指数与对数', tag: '必修一',
      desc: 'y = aˣ、y = logₐx 与 y = x：拖动底数观察互为反函数',
      build: function () {
        view.scale = 50;
        tplFn('a^x', { a: 2 }, '#2f6bff');
        tplFn('log(x, a)', { a: 2 }, '#e2572b');
        tplFn('x', null, '#94a3b8');
      }
    },
    {
      id: 'sine-family', name: '正弦型函数', tag: '必修四',
      desc: 'y = A sin(ωx + φπ)：拖动 A / ω / φ 观察振幅、周期与相位',
      build: function () { view.scale = 48; tplFn('A*sin(w*x + p*pi)', { A: 2, w: 1, p: 0 }, '#2f6bff'); }
    },
    {
      id: 'pythagoras', name: '勾股定理', tag: '必修二',
      desc: '3-4-5 直角三角形；拖动顶点观察边长与直角标记',
      build: function () {
        view.scale = 64; view.cx = 0; view.cy = -0.2;
        var A = tplPoint(-2, -1.8), B = tplPoint(1, -1.8), C = tplPoint(-2, 2.2);
        var poly = tplPoly([A, B, C], ACCENT); poly.fill = 1;
        tplAngle(B, A, C, '#0e9fa6');
        tplText(0.4, 2.4, 'AB = 3，AC = 4，BC = 5', '#475569', 14);
        tplText(0.4, 1.8, 'AB² + AC² = BC²', '#2f6bff', 15);
      }
    },
    {
      id: 'median', name: '三角形中线', tag: '必修二',
      desc: '三边中点与三条中线交于重心；拖动顶点观察',
      build: function () {
        var A = tplPoint(-3, -2), B = tplPoint(3, -2), C = tplPoint(0, 2.4);
        tplPoly([A, B, C], ACCENT);
        var M1 = tplMid(B, C), M2 = tplMid(C, A), M3 = tplMid(A, B);
        tplSeg(A, M1, '#e2572b'); tplSeg(B, M2, '#e2572b'); tplSeg(C, M3, '#e2572b');
        tplText(-3, 2.9, '三条中线交于重心；拖动顶点观察', '#64748b', 13);
      }
    },
    {
      id: 'midline', name: '三角形中位线', tag: '必修二',
      desc: '两边中点连线 ∥ 第三边且等于其一半（箭头为平行标记）',
      build: function () {
        var A = tplPoint(-3, -1.8), B = tplPoint(3, -1.8), C = tplPoint(-0.8, 2.4);
        tplPoly([A, B, C], ACCENT);
        var M1 = tplMid(A, B), M2 = tplMid(A, C);
        var segBC = tplSeg(B, C, '#2f6bff'); segBC.marks = { arrow: 1 };
        var segM = tplSeg(M1, M2, '#e2572b'); segM.marks = { arrow: 1 };
        tplText(-3, 2.9, '中位线 ∥ BC 且 = ½ BC；拖动顶点观察', '#64748b', 13);
      }
    },
    {
      id: 'inscribed', name: '圆周角定理', tag: '必修二',
      desc: '同弧所对圆周角是圆心角的一半；拖动蓝点 B 观察',
      build: function () {
        view.scale = 64; view.cx = 0; view.cy = 0;
        var O = tplPoint(0, 0, '#94a3b8');
        var P = tplPoint(2, 0, '#94a3b8');
        var c = addItem({ kind: 'circle', p1: O.id, p2: P.id, color: ACCENT });
        var A = tplGlider(c, Math.PI, '#e2572b');
        var C = tplGlider(c, 0.5, '#e2572b');
        var B = tplGlider(c, 4.4, '#2f6bff');
        tplSeg(A, B, '#94a3b8'); tplSeg(C, B, '#94a3b8');
        tplSeg(A, O, '#94a3b8'); tplSeg(C, O, '#94a3b8');
        tplAngle(A, B, C, '#c17f00');
        tplAngle(A, O, C, '#0e9fa6');
      }
    },
    {
      id: 'ellipse-def', name: '椭圆的定义', tag: '选择性必修',
      desc: '焦点 F₁、F₂ 与椭圆上动点 P：PF₁ + PF₂ = 2a',
      build: function () {
        view.scale = 58; view.cx = 0; view.cy = 0;
        var C = tplPoint(0, 0, '#94a3b8');
        var PA = tplPoint(3, 0, '#94a3b8');
        var PB = tplPoint(0, 2, '#94a3b8');
        var el = addItem({ kind: 'ellipse', p1: C.id, p2: PA.id, p3: PB.id, color: '#2f6bff' });
        var cc = Math.sqrt(3 * 3 - 2 * 2);
        var F1 = tplPoint(-cc, 0, '#e2572b');
        var F2 = tplPoint(cc, 0, '#e2572b');
        var P = tplGlider(el, 0.9, '#c17f00');
        tplSeg(F1, P, '#e2572b'); tplSeg(F2, P, '#e2572b');
        tplText(-2.6, 2.2, 'PF₁ + PF₂ = 2a；拖动橙点 P 观察', '#64748b', 13);
      }
    },
    {
      id: 'hyperbola', name: '双曲线（焦点 + 准线）', tag: '选择性必修',
      desc: 'e > 1 的双曲线；在「函数 / 曲线」面板拖动 e 观察圆锥曲线变化',
      build: function () {
        view.scale = 44; view.cx = 0; view.cy = 0;
        var F = tplPoint(2.4, 0, '#e2572b');
        var D1 = tplPoint(1.2, -3.2, '#94a3b8'), D2 = tplPoint(1.2, 3.2, '#94a3b8');
        var dir = tplSeg(D1, D2, '#94a3b8');
        addItem({ kind: 'conic', focus: F.id, dir: dir.id, e: 1.5, color: '#2f6bff' });
        tplText(-4.2, 2.8, 'e > 1：双曲线（焦点 + 准线）', '#64748b', 13);
      }
    },
    {
      id: 'parabola', name: '抛物线（焦点与准线）', tag: '选择性必修',
      desc: 'e = 1 的抛物线；在面板拖动 e 实时变为椭圆 / 双曲线',
      build: function () {
        view.scale = 52; view.cx = 0; view.cy = 0;
        var F = tplPoint(0.5, 1.4, '#e2572b');
        var D1 = tplPoint(-3.2, -1, '#94a3b8'), D2 = tplPoint(3.2, -1, '#94a3b8');
        var dir = tplSeg(D1, D2, '#94a3b8');
        addItem({ kind: 'conic', focus: F.id, dir: dir.id, e: 1, color: '#2f6bff' });
        tplText(-3.2, 2.7, 'e = 1：抛物线；在面板拖动 e 可变为椭圆 / 双曲线', '#64748b', 12);
      }
    },
    {
      id: 'poly-glider', name: '多边形周界动点', tag: '必修二',
      desc: '动点 P 沿 △ABC 周界运动；点选 P 后按「动画」或直接拖动，连接定点 Q 观察线段与最值',
      build: function () {
        view.scale = 62; view.cx = 0; view.cy = 0;
        var A = tplPoint(-2.6, -1.4, '#94a3b8'), B = tplPoint(2.4, -1.4, '#94a3b8'), C = tplPoint(0.2, 1.9, '#94a3b8');
        var poly = tplPoly([A, B, C], '#2f6bff');
        var P = tplGlider(poly, 0.55, '#e2572b');
        var Q = tplPoint(-3.4, 1.6, '#0e9fa6');
        tplSeg(Q, P, '#0e9fa6');
        tplText(-4.6, -2.3, '动点 P 沿 △ABC 周界运动：点 P 后按「动画」或拖动', '#64748b', 13);
      }
    },
    {
      id: 'hook-asym', name: '对勾函数与渐近线', tag: '必修一',
      desc: 'y = x + a/x：拖动参数 a 或播放；已开启「渐近线」叠加层（y = x 与 x = 0）',
      build: function () {
        view.scale = 44; view.cx = 0; view.cy = 0;
        var f = tplFn('x + a/x', { a: 1 }, '#2f6bff');
        if (f) f.asym = true;
        tplFn('x', null, '#94a3b8');
        tplText(-5.2, 4.0, 'y = x + a/x（a > 0）：渐近线 y = x 与 x = 0', '#64748b', 13);
      }
    },
    {
      id: 'piecewise', name: '分段函数', tag: '必修一',
      desc: 'y = x<0 ? -x : x 与 x<1 ? x^2 : 2x-1：条件 ? 值1 : 值2 语法，可在曲线上放点拖动',
      build: function () {
        view.scale = 54; view.cx = 0; view.cy = 0;
        tplFn('x < 0 ? -x : x', null, '#2f6bff');
        tplFn('x < 1 ? x^2 : 2x - 1', null, '#e2572b');
        tplText(-5.0, 3.6, '分段函数：<条件> ? <值1> : <值2>', '#64748b', 13);
      }
    }
  ];
  function renderTplLib() {
    var list = $('#tlList'); if (!list) return;
    list.textContent = '';
    LESSON_TEMPLATES.forEach(function (tpl) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'tl-item'; b.dataset.tpl = tpl.id;
      b.appendChild(el('i', null, tpl.tag));
      b.appendChild(el('b', null, tpl.name));
      b.appendChild(el('span', null, tpl.desc));
      b.addEventListener('click', function () { insertTemplate(tpl); });
      list.appendChild(b);
    });
  }
  function openTplLib() {
    closeToolMenu(); closeSceneMenu(); closeDisplayMenu(); closeStylePop();
    renderTplLib();
    var m = $('#tplLib'); if (m) m.hidden = false;
  }
  function closeTplLib() { var m = $('#tplLib'); if (m) m.hidden = true; }
  function insertTemplate(tpl) {
    saveActiveSceneData();
    var sc = addScene(null, tpl.name);
    view.cx = 0; view.cy = 0; view.scale = 60;
    try { tpl.build(); } catch (err) { toast('模板生成出错：' + (err && err.message || err), 2400); }
    computeAll(); refreshLoci();
    hist = []; future = [];
    renderFnList(); renderSeqList(); renderConicList(); renderXformList(); renderParamStrip();
    updateEmpty(); updateDelBtn(); updateHistBtns();
    saveActiveSceneData(); persist(); schedule();
    closeTplLib();
    toast('已按模板新建场景「' + sc.name + '」', 1900);
  }

  /* ============================== init & API ============================== */
  function init() {
    try {
      if (/[?&]__touch=1/.test(location.search) || (window.matchMedia && window.matchMedia('(any-pointer: coarse)').matches)) {
        document.body.classList.add('touch-board');
      }
    } catch (_) {}
    window.addEventListener('message', function (ev) {
      var d = ev.data;
      if (!d || d.source !== 'labfloat-host') return;
      if (d.type === 'touch') document.body.classList.toggle('touch-board', !!d.on);
      else if (d.type === 'scene-file' && typeof d.content === 'string') importSceneJson(d.content, d.name || '导入场景');
      else if ((d.type === 'scenes-mirror' || d.type === 'scenes-restore') && typeof d.data === 'string') mergeImportedScenes(d.data);
    });
    bindUI();
    sizeCanvas();
    setTool('move');
    loadScenes();
    updateDockUI();
    updateAutoReturnUI();
    renderParamStrip();
  }
  init();

  window.__mathboard = {
    state: function () {
      return {
        items: scene.items.length,
        kinds: scene.items.map(function (i) { return i.kind + (i.dep ? ':' + i.dep : ''); }),
        funcs: scene.funcs.map(function (f) { return f.expr; }),
        seqs: scene.seqs.map(function (f) { return f.expr; }),
        limits: scene.seqs.map(function (f) { return seqLimitFromTerms(computeSeqTerms(f, 600), 600); }),
        view: { cx: view.cx, cy: view.cy, scale: view.scale },
        selection: selection,
        multiSel: multiSel.slice(),
        selected: selectedIds(),
        traced: Object.keys(traced),
        traces: Object.keys(traces).map(function (k) { return { id: k, n: (traces[k] || []).length }; }),
        pointAnims: Object.keys(pointAnims),
        itemsDump: null,
        tool: tool,
        recog: recogLevel,
        boxMode: boxMode,
        handle: (function () { var h = transformHandleGeom(); return h ? { center: h.center, rot: h.rot, nw: h.nw, ne: h.ne, se: h.se, sw: h.sw } : null; })(),
        coords: showCoords,
        hand: scene.items.filter(function (i) { return !!i.hand; }).length,
        locks: scene.items.filter(function (i) { return !!i.lock; }).length,
        measures: showMeasures,
        labels: showLabels,
        projector: projectorMode,
        scenes: scenesDoc.list.map(function (sc) { return { id: sc.id, name: sc.name, active: sc.id === scenesDoc.active, hasData: !!(sc.data && ((sc.data.items && sc.data.items.length) || (sc.data.funcs && sc.data.funcs.length) || (sc.data.seqs && sc.data.seqs.length))) }; }),
        activeScene: scenesDoc.active,
        texts: scene.items.filter(function (i) { return i.kind === 'text'; }).map(function (i) { return { id: i.id, text: i.text, x: i.x, y: i.y }; }),
        angles: scene.items.filter(function (i) { return i.kind === 'angle'; }).map(function (i) { var g = angleGeom(i); return { id: i.id, deg: g ? Math.round(g.ang * 1800 / Math.PI) / 10 : null }; }),
        marks: scene.items.filter(function (i) { return i.marks && (i.marks.tick || i.marks.arrow); }).map(function (i) { return { id: i.id, kind: i.kind, tick: i.marks.tick || 0, arrow: i.marks.arrow || 0 }; }),
        curvePoints: scene.items.filter(function (i) { return i.kind === 'point' && i.dep === 'curve'; }).map(function (i) { return { id: i.id, fn: i.fn, x: i.x, y: i.y, dom: i.dom || null, lock: !!i.lock }; }),
        tans: scene.items.filter(function (i) { return i.kind === 'tangent'; }).map(function (i) { var g = tangentGeom(i); return { id: i.id, point: i.point, k: g ? g.k : null }; }),
        conics: scene.items.filter(function (i) { return i.kind === 'conic'; }).map(function (i) { var g = conicGeom(i); return { id: i.id, e: Number(i.e) || 1, type: g ? g.kind : null, focus: i.focus, dir: i.dir }; }),
        loci: scene.items.filter(function (i) { return i.kind === 'locus'; }).map(function (i) { return { id: i.id, point: i.point, driver: i.driver, count: (i.pts || []).length }; }),
        xforms: scene.items.filter(function (i) { return i.kind === 'xform'; }).map(function (i) { return { id: i.id, mode: i.mode, angle: i.angle, k: i.k, a: i.a, b: i.b, line: i.line, center: i.center }; }),
        three: mode3d ? { shape: three.shape, yaw: three.yaw, pitch: three.pitch, zoom: three.zoom, auto: three.auto } : null,
        fnDock: { preview: dockPreview ? dockPreview.expr : null, collapsed: fnDockCollapsed },
        autoReturn: autoReturn,
        curveLabels: showCurveLabels,
        paramAnims: Object.keys(paramAnims),
        params: scene.funcs.map(function (f) { return { id: f.id, expr: f.expr, params: f.params.map(function (p) { return { name: p.name, value: p.value, min: p.min, max: p.max }; }) }; }),
        asym: scene.funcs.filter(function (f) { return !!f.asym; }).map(function (f) { return f.expr; }),
        clipboard: clipboard ? { count: clipboard.items.length, top: clipboard.top.length } : null,
        paramBindMode: paramBindMode ? { fid: paramBindMode.fid, pname: paramBindMode.pname } : null,
        paramBinds: (function () {
          var out = [], all = scene.funcs.concat(scene.seqs);
          for (var bi = 0; bi < all.length; bi++) for (var bj = 0; bj < all[bi].params.length; bj++) {
            var pb = all[bi].params[bj];
            if (pb.bind) out.push({ expr: all[bi].expr, param: pb.name, value: pb.value, kind: pb.bind.kind, label: bindKindLabel(pb.bind.kind), itemId: pb.bind.itemId, valid: boundValue(pb.bind) !== null });
          }
          return out;
        })(),
        templates: LESSON_TEMPLATES.length,
        limitDemo: limitDemo ? (limitDemo.kind === 'seq' ? { kind: 'seq', expr: (findSeqById(limitDemo.seqId) || {}).expr || null, n: limitDemo.n, eps: limitDemo.eps, playing: !!limitDemo.playing } : { kind: 'func', expr: (findFnById(limitDemo.fnId) || {}).expr || null, mode: limitDemo.mode, x0: limitDemo.x0, delta: limitDemo.delta, X: limitDemo.X, eps: limitDemo.eps }) : null,
        analysis: analysis && analysis.result ? { fnId: analysis.fnId, items: analysis.result.items.slice(), axis: analysis.result.axis } : null,
        fnBuilder: fnBuild ? {
          view: fnBuild.view,
          template: fnBuild.tpl ? fnBuild.tpl.id : null,
          active: fnBuild.active,
          values: fnBuild.view === 'edit' ? fnDraftValues() : null,
          expr: fnBuild.view === 'edit' && fnBuild.tpl ? fnBuild.tpl.build(fnDraftValues()) : null
        } : null,
        hwPad: hwOpen ? {
          open: true,
          strokes: hwStrokes.length,
          busy: hwBusy,
          loading: hwLoading,
          engineReady: !!hwEngine,
          latex: hwLastLatex,
          ms: hwLastMs,
          expr: ($('#hwExpr') ? $('#hwExpr').value : ''),
          status: ($('#hwStatus') ? $('#hwStatus').textContent : '')
        } : null
      };
    },
    set3D: function (on) { if (on) enter3D(); else exit3D(); },
    setAutoReturn: function (on) { autoReturn = !!on; updateAutoReturnUI(); },
    setFnRetain: function (on) { fnRetainParams = !!on; var rt = $('#fbRetain'); if (rt) rt.classList.toggle('on', fnRetainParams); },
    addFunction: addFunction,
    addSequence: addSequence,
    openTemplates: openTplLib,
    insertTemplate: function (id) { for (var i = 0; i < LESSON_TEMPLATES.length; i++) if (LESSON_TEMPLATES[i].id === id) { insertTemplate(LESSON_TEMPLATES[i]); return true; } return false; },
    openFnTemplates: openFnBuilder,
    analyze: function (expr) { var f = null; for (var i = 0; i < scene.funcs.length; i++) if (scene.funcs[i].expr === expr) { f = scene.funcs[i]; break; } if (f) toggleAnalysis(f.id); return !!f; },
    openHwPad: openHwPad,
    hwLatexToExpr: latexToExpr,
    setTool: setTool,
    setMeasure: function (on) { showMeasures = !!on; var b = $('#measureBtn'); if (b) b.classList.toggle('on', showMeasures); schedule(); },
    exportDataUrl: function () { return cv.toDataURL('image/png'); },
    seqFirst: function (idx, count) { var f = scene.seqs[idx]; if (!f) return []; var n = Math.max(1, count || 5); return computeSeqTerms(f, n).slice(1, n + 1); },
    measureSelected: function () { var it = selection ? getItem(selection) : null; return { text: it ? measureText(it) : '', anchor: it ? measureAnchor(it) : null }; },
    undo: undo,
    redo: redo,
    clear: clearAll,
    recognize: recognize,
    recognizeWorld: recognizeWorld,
    setRecogLevel: setRecogLevel,
    setBoxMode: setBoxMode,
    asymInfo: function (expr) { for (var i = 0; i < scene.funcs.length; i++) if (scene.funcs[i].expr === expr) { try { return detectAsymptotes(scene.funcs[i]); } catch (_) { return null; } } return null; },
    regularizeInk: regularizeInk,
    handles: function () { return transformHandleGeom(); },
    copy: function () { return copySelection(); },
    evalFn: function (expr, x) { for (var i = 0; i < scene.funcs.length; i++) if (scene.funcs[i].expr === expr) return curveValue(scene.funcs[i], x); return null; },
    evalSeq: function (expr, n) { for (var i = 0; i < scene.seqs.length; i++) if (scene.seqs[i].expr === expr) { var t = computeSeqTerms(scene.seqs[i], Math.max(2, n || 2)); return t[n || 1]; } return null; },
    paste: function () { return pasteClipboard(); },
    asymToggle: function (expr) { for (var i = 0; i < scene.funcs.length; i++) if (scene.funcs[i].expr === expr) { toggleAsym(scene.funcs[i]); return !!scene.funcs[i].asym; } return null; },
    seqLimitDemo: function (expr) { for (var i = 0; i < scene.seqs.length; i++) if (scene.seqs[i].expr === expr) { toggleSeqLimitDemo(scene.seqs[i]); return true; } return false; },
    setLimitDemo: function (n, eps) { if (!limitDemo || limitDemo.kind !== 'seq') return; if (n != null) limitDemo.n = clamp(Math.round(n), 1, 300); if (eps != null) limitDemo.eps = Number(eps) || 0.05; syncLimitBar(); schedule(); },
    funcLimitDemo: function (expr) { for (var i = 0; i < scene.funcs.length; i++) if (scene.funcs[i].expr === expr) { toggleFuncLimitDemo(scene.funcs[i]); return true; } return false; },
    setFuncLimit: function (o) { if (!limitDemo || limitDemo.kind !== 'func' || !o) return; if (o.mode) limitDemo.mode = o.mode === 'inf' ? 'inf' : 'x0'; if (o.x0 != null) limitDemo.x0 = Number(o.x0); if (o.delta != null) limitDemo.delta = clamp(Number(o.delta), 1e-4, 2); if (o.X != null) limitDemo.X = clamp(Number(o.X), 2, 200); if (o.eps != null) limitDemo.eps = Number(o.eps) || 0.05; applyFuncLimitView(); syncLimitBar(); schedule(); },
    openPanel: function () { openPanel(true); },
    closePanel: function () { openPanel(false); },
    setView: function (cx, cy, scale) { view.cx = cx; view.cy = cy; if (scale) view.scale = scale; schedule(); },
    toScreen: toScreen,
    toWorld: toWorld,
    dump: function () { return JSON.parse(JSON.stringify(scene.items)); },
    setParam: function (expr, name, val) { var all = scene.funcs.concat(scene.seqs); for (var i = 0; i < all.length; i++) { if (all[i].expr === expr) { for (var k = 0; k < all[i].params.length; k++) { if (all[i].params[k].name === name) { all[i].params[k].value = val; syncParamUI(all[i], all[i].params[k]); } } if (all[i].kind === 'seq') updateSeqMeta(all[i]); computeAll(); refreshLoci(); refreshAnalysis(); schedule(); return true; } } return false; }
  };
})();

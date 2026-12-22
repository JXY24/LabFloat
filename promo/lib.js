/* Shared helpers for the LabFloat promo timeline. */
(function () {
  'use strict';
  var P = window.P = { updates: [] };
  P.$ = function (s) { return document.querySelector(s); };
  P.clamp = function (x, a, b) {
    if (a === undefined) a = 0;
    if (b === undefined) b = 1;
    return x < a ? a : (x > b ? b : x);
  };
  P.seg = function (t, a, b) {
    var x = (t - a) / (b - a);
    return P.clamp(x);
  };
  P.lerp = function (a, b, k) { return a + (b - a) * k; };
  P.easeOut = function (k) { return 1 - Math.pow(1 - k, 3); };
  P.easeOut5 = function (k) { return 1 - Math.pow(1 - k, 5); };
  P.easeInOut = function (k) {
    return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  };
  P.spring = function (k) {
    if (k <= 0) return 0;
    if (k >= 1) return 1;
    return 1 - Math.exp(-7.2 * k) * Math.cos(k * Math.PI * 2.05);
  };
  P.lineReveal = function (el, t, t0, dur) {
    if (!dur) dur = 0.55;
    var k = P.easeOut5(P.seg(t, t0, t0 + dur));
    el.style.transform = 'translate3d(0,' + ((1 - k) * 108).toFixed(2) + '%,0)';
  };
  P.cursor = function (el, o, x, y, s) {
    if (s === undefined) s = 1;
    el.style.opacity = o.toFixed(3);
    el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale(' + s + ')';
  };
  P.ripple = function (el, t, t0, x, y) {
    var k = P.seg(t, t0, t0 + 0.5);
    if (k <= 0 || k >= 1) { el.style.opacity = '0'; return; }
    el.style.opacity = (1 - k).toFixed(3);
    el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + P.lerp(0.6, 3.6, P.easeOut(k)).toFixed(3) + ')';
  };
  P.pop = function (el, o, dy, s, rot) {
    el.style.opacity = o.toFixed(3);
    el.style.transform = 'translate3d(0,' + dy.toFixed(1) + 'px,0) rotate(' + rot + 'deg) scale(' + s.toFixed(4) + ')';
  };
})();

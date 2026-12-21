'use strict';

const PAD = 10;
const ICON = 56;
const MIN_W = 560;
const MIN_H = 380;
const SNAP = 14;
const PEEK = 10;

const PRESETS = [
  { id: 'compact', name: '小窗', width: 720, height: 480, hint: '随堂快速演示' },
  { id: 'standard', name: '标准', width: 960, height: 640, hint: '常规虚拟实验操作' },
  { id: 'wide', name: '宽屏', width: 1120, height: 630, hint: '16:9 大屏演示' },
  { id: 'large', name: '大屏', width: 1440, height: 810, hint: '1080P 希沃一体机' },
];

const EDGES = new Set(['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']);

function clampNum(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** Fit a panel size into a work area while preserving aspect ratio (used when a preset exceeds the screen). */
function fitSize(w, h, wa) {
  let nw = Math.max(1, Math.round(w));
  let nh = Math.max(1, Math.round(h));
  if (nw > wa.width || nh > wa.height) {
    const s = Math.min(wa.width / w, wa.height / h);
    // Round (not floor) so "fit to work area" reaches the limiting edge without float dust losing a pixel.
    nw = Math.min(wa.width, Math.max(1, Math.round(w * s)));
    nh = Math.min(wa.height, Math.max(1, Math.round(h * s)));
  }
  return { width: nw, height: nh };
}

/** Fit size then clamp position so the visible panel stays inside the work area. */
function clampRectToWA(rect, wa) {
  const size = fitSize(rect.width, rect.height, wa);
  const w = size.width;
  const h = size.height;
  const x = Math.min(Math.max(Math.round(rect.x), wa.x), wa.x + Math.max(0, wa.width - w));
  const y = Math.min(Math.max(Math.round(rect.y), wa.y), wa.y + Math.max(0, wa.height - h));
  return { x, y, width: w, height: h };
}

/** Clamp an origin while dragging without shrinking the window mid-drag. */
function clampVisibleOrigin(origin, size, wa) {
  const maxX = Math.max(wa.x, wa.x + wa.width - size.width);
  const maxY = Math.max(wa.y, wa.y + wa.height - size.height);
  return {
    x: Math.min(Math.max(Math.round(origin.x), wa.x), maxX),
    y: Math.min(Math.max(Math.round(origin.y), wa.y), maxY),
  };
}

/** Clamp the 56px floating ball into the work area and optionally snap it to nearby edges. */
function clampIconToWA(pos, wa, snap) {
  let x = Math.min(Math.max(Math.round(pos.x), wa.x), wa.x + Math.max(0, wa.width - ICON));
  let y = Math.min(Math.max(Math.round(pos.y), wa.y), wa.y + Math.max(0, wa.height - ICON));
  if (snap) {
    if (Math.abs(x - wa.x) <= SNAP) x = wa.x;
    else if (Math.abs(x + ICON - (wa.x + wa.width)) <= SNAP) x = wa.x + wa.width - ICON;
    if (Math.abs(y - wa.y) <= SNAP) y = wa.y;
    else if (Math.abs(y + ICON - (wa.y + wa.height)) <= SNAP) y = wa.y + wa.height - ICON;
    x = Math.min(Math.max(x, wa.x), wa.x + Math.max(0, wa.width - ICON));
    y = Math.min(Math.max(y, wa.y), wa.y + Math.max(0, wa.height - ICON));
  }
  return { x, y };
}

function panelOuter(rect) {
  return {
    x: Math.round(rect.x - PAD),
    y: Math.round(rect.y - PAD),
    width: Math.round(rect.width + PAD * 2),
    height: Math.round(rect.height + PAD * 2),
  };
}

function iconOuter(pos) {
  return { x: Math.round(pos.x - PAD), y: Math.round(pos.y - PAD), width: ICON + PAD * 2, height: ICON + PAD * 2 };
}

/** Return which work-area edge the icon is docked to (snapped pixel-exact), or null when floating. */
function dockSide(iconPos, wa) {
  const eps = 1;
  if (Math.abs(iconPos.x + ICON - (wa.x + wa.width)) <= eps) return 'right';
  if (Math.abs(iconPos.x - wa.x) <= eps) return 'left';
  if (Math.abs(iconPos.y + ICON - (wa.y + wa.height)) <= eps) return 'bottom';
  if (Math.abs(iconPos.y - wa.y) <= eps) return 'top';
  return null;
}

/** Shift the icon origin so only `peek` pixels stay inside the work area along the docked edge. */
function peekIconPos(iconPos, side, peek) {
  const shift = ICON - (Number.isFinite(peek) ? peek : PEEK);
  if (side === 'right') return { x: iconPos.x + shift, y: iconPos.y };
  if (side === 'left') return { x: iconPos.x - shift, y: iconPos.y };
  if (side === 'bottom') return { x: iconPos.x, y: iconPos.y + shift };
  if (side === 'top') return { x: iconPos.x, y: iconPos.y - shift };
  return { x: iconPos.x, y: iconPos.y };
}

function isPointInRect(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height;
}

/** Collapsing puts the ball at the panel's top-right corner; expanding grows the same window back. */
function iconPosFromPanel(rect) {
  return { x: Math.round(rect.x + rect.width - ICON), y: Math.round(rect.y) };
}

/** Compute the panel rectangle when expanding from an icon position (right edge aligned to icon right, top aligned). */
function panelFromIcon(iconPos, lastSize, wa) {
  const fit = fitSize(lastSize.width, lastSize.height, wa);
  return clampRectToWA({
    x: iconPos.x + ICON - fit.width,
    y: iconPos.y,
    width: fit.width,
    height: fit.height,
  }, wa);
}

/** Compute a preset rectangle anchored at the panel's current top-left, clamped and aspect-fitted to the work area. */
function presetRect(preset, current, wa) {
  const fit = fitSize(preset.width, preset.height, wa);
  return clampRectToWA({ x: current.x, y: current.y, width: fit.width, height: fit.height }, wa);
}

/** Pure resize calculation for a given edge/corner and cursor delta. */
function resizeRect(start, edge, dx, dy, wa) {
  if (!EDGES.has(edge)) return { x: start.x, y: start.y, width: start.width, height: start.height };
  const minW = Math.min(MIN_W, wa.width);
  const minH = Math.min(MIN_H, wa.height);
  const left = start.x;
  const top = start.y;
  const right = start.x + start.width;
  const bottom = start.y + start.height;
  const waRight = wa.x + wa.width;
  const waBottom = wa.y + wa.height;

  let x = left;
  let y = top;
  let w = start.width;
  let h = start.height;

  if (edge.includes('e')) {
    w = clampNum(start.width + dx, minW, Math.max(minW, waRight - left));
  }
  if (edge.includes('s')) {
    h = clampNum(start.height + dy, minH, Math.max(minH, waBottom - top));
  }
  if (edge.includes('w')) {
    const rightFixed = Math.min(right, waRight);
    const nx = clampNum(left + dx, wa.x, Math.max(wa.x, rightFixed - minW));
    x = nx;
    w = rightFixed - nx;
  }
  if (edge.includes('n')) {
    const bottomFixed = Math.min(bottom, waBottom);
    const ny = clampNum(top + dy, wa.y, Math.max(wa.y, bottomFixed - minH));
    y = ny;
    h = bottomFixed - ny;
  }
  if (!edge.includes('e') && !edge.includes('w')) x = clampNum(x, wa.x, Math.max(wa.x, waRight - w));
  if (!edge.includes('n') && !edge.includes('s')) y = clampNum(y, wa.y, Math.max(wa.y, waBottom - h));
  return { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) };
}

/** Map a rect from one work area to another, preserving its relative position and fitting the target screen. */
function mapRectToWA(rect, fromWA, toWA) {
  const from = fromWA || toWA;
  const fit = fitSize(rect.width, rect.height, toWA);
  const spanX = from.width - rect.width;
  const spanY = from.height - rect.height;
  const rx = spanX > 0 ? clampNum((rect.x - from.x) / spanX, 0, 1) : 0.5;
  const ry = spanY > 0 ? clampNum((rect.y - from.y) / spanY, 0, 1) : 0.5;
  const x = toWA.x + Math.round(rx * Math.max(0, toWA.width - fit.width));
  const y = toWA.y + Math.round(ry * Math.max(0, toWA.height - fit.height));
  return clampRectToWA({ x, y, width: fit.width, height: fit.height }, toWA);
}

function closestPresetId(rect, presets) {
  const list = presets || PRESETS;
  const hit = list.find((p) => p.width === rect.width && p.height === rect.height);
  return hit ? hit.id : 'custom';
}

module.exports = {
  PAD, ICON, MIN_W, MIN_H, SNAP, PEEK, PRESETS, EDGES,
  clampNum, fitSize, clampRectToWA, clampVisibleOrigin, clampIconToWA,
  panelOuter, iconOuter, iconPosFromPanel, panelFromIcon, presetRect, resizeRect, closestPresetId,
  dockSide, peekIconPos, isPointInRect, mapRectToWA,
};

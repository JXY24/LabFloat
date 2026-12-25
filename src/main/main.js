'use strict';

const {
  app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage,
  globalShortcut, dialog, shell, protocol, session, net,
} = require('electron');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { pathToFileURL } = require('url');

const { Store } = require('./store');
const { Library, normalizeLabUrl, phetSlugFromUrl, SUBJECT_KEYS, PHET_BUILTIN, analyzeHtml } = require('./library');
const {
  PAD, ICON, MIN_W, MIN_H, SNAP, PEEK, PRESETS, EDGES,
  clampNum, fitSize, clampRectToWA, clampVisibleOrigin, clampIconToWA,
  panelOuter, iconOuter, iconPosFromPanel, panelFromIcon, presetRect, resizeRect, closestPresetId,
  dockSide, peekIconPos, isPointInRect, mapRectToWA,
} = require('./geometry');

const APP_NAME = 'LabFloat';
const HOTKEY = 'Alt+Shift+Q';

const MIME_TYPES = {
  '.html': 'text/html', '.htm': 'text/html',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.bmp': 'image/bmp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webm': 'video/webm', '.ogv': 'video/ogg',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.pdf': 'application/pdf', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.map': 'application/json; charset=utf-8',
};

app.setName(APP_NAME);

function resolveDataDir() {
  const arg = process.argv.find((a) => a.startsWith('--data-dir='));
  if (arg) return path.resolve(arg.slice('--data-dir='.length));
  if (process.env.LABFLOAT_DATA_DIR) return path.resolve(process.env.LABFLOAT_DATA_DIR);
  if (app.isPackaged) {
    const portable = path.join(path.dirname(app.getPath('exe')), 'data');
    try {
      if (fs.existsSync(portable) && fs.statSync(portable).isDirectory()) return portable;
    } catch (_) { /* ignore */ }
  }
  return path.join(app.getPath('appData'), APP_NAME);
}

const DATA_DIR = resolveDataDir();
fs.mkdirSync(DATA_DIR, { recursive: true });
app.setPath('userData', path.join(DATA_DIR, 'runtime'));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  bootstrap();
}

function defaults() {
  return {
    version: 1,
    currentLabId: null,
    component: 'lab',
    presetId: 'standard',
    panelBounds: { x: null, y: null, width: 960, height: 640 },
    iconPos: { x: null, y: null },
    iconOpacity: 0.38,
    panelOpacity: 0.94,
    zoom: 1,
    topmost: true,
    hotkeyEnabled: true,
    autoHide: false,
    autoStart: false,
    touchMode: false,
    lockPosition: false,
    lowMemory: false,
    displayId: null,
    favorites: [],
    subject: '',
    phetImportedSubjects: [],
    seededDemo: false,
    welcomePending: true,
  };
}

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function sanitizeState(raw) {
  const d = defaults();
  const s = raw && typeof raw === 'object' ? raw : {};
  const pb = s.panelBounds && typeof s.panelBounds === 'object' ? s.panelBounds : {};
  const ip = s.iconPos && typeof s.iconPos === 'object' ? s.iconPos : {};
  return {
    version: 1,
    currentLabId: typeof s.currentLabId === 'string' ? s.currentLabId : null,
    component: s.component === 'math-board' ? 'math-board' : 'lab',
    presetId: PRESETS.some((p) => p.id === s.presetId) ? s.presetId : 'standard',
    panelBounds: {
      x: Number.isFinite(pb.x) ? Math.round(pb.x) : null,
      y: Number.isFinite(pb.y) ? Math.round(pb.y) : null,
      width: Math.round(clampNum(finiteOr(pb.width, d.panelBounds.width), MIN_W, 7680)),
      height: Math.round(clampNum(finiteOr(pb.height, d.panelBounds.height), MIN_H, 4320)),
    },
    iconPos: {
      x: Number.isFinite(ip.x) ? Math.round(ip.x) : null,
      y: Number.isFinite(ip.y) ? Math.round(ip.y) : null,
    },
    iconOpacity: clampNum(finiteOr(s.iconOpacity, d.iconOpacity), 0.25, 0.7),
    panelOpacity: clampNum(finiteOr(s.panelOpacity, d.panelOpacity), 0.8, 1),
    zoom: Math.round(clampNum(finiteOr(s.zoom, d.zoom), 0.5, 2) * 10) / 10,
    topmost: s.topmost !== false,
    hotkeyEnabled: s.hotkeyEnabled !== false,
    autoHide: s.autoHide === true,
    autoStart: s.autoStart === true,
    touchMode: s.touchMode === true,
    lockPosition: s.lockPosition === true,
    lowMemory: s.lowMemory === true,
    displayId: Number.isFinite(s.displayId) ? s.displayId : null,
    favorites: Array.isArray(s.favorites)
      ? Array.from(new Set(s.favorites.filter((id) => typeof id === 'string' && /^[a-z0-9-]+$/.test(id)))).slice(0, 9)
      : [],
    subject: SUBJECT_KEYS.includes(s.subject) ? s.subject : '',
    phetImportedSubjects: Array.isArray(s.phetImportedSubjects)
      ? Array.from(new Set(s.phetImportedSubjects.filter((k) => SUBJECT_KEYS.includes(k))))
      : [],
    seededDemo: s.seededDemo === true,
    welcomePending: s.welcomePending !== false,
  };
}

let store = null;
let library = null;
let win = null;
let tray = null;
let trayImage = null;
let mode = 'icon';
let isQuitting = false;
let hotkeyRegistered = false;
let dragSession = null;
let resizeSession = null;
let reloadTick = 0;
let peeking = false;
let peekTimer = null;
let peekHoldUntil = 0;
let phetCatalog = null;
const phetCacheJobs = new Map();
const PHET_CACHE_MIN = 80 * 1024;
const PHET_CACHE_MAX = 60 * 1024 * 1024;
const FAVORITE_HOTKEY_COUNT = 9;

function resourcePath(name) {
  if (app.isPackaged) return path.join(process.resourcesPath, name);
  return path.join(__dirname, '..', '..', 'assets', name);
}

/* 数学画板：数学学科内置组件，与「实验库」同级，不进入实验库列表。 */
const MATH_BOARD_HOST = 'math-board';
const MATH_BOARD_SUBJECT = 'math-and-statistics';

function mathBoardDir() {
  return path.resolve(resourcePath(MATH_BOARD_HOST));
}

function mathBoardAvailable() {
  return fs.existsSync(path.join(mathBoardDir(), 'index.html'));
}

/** 当前生效的顶层组件：仅数学学科且资源存在时可为 'math-board'，否则为 'lab'。 */
function activeComponent() {
  if (store.state.component !== 'math-board') return 'lab';
  if (store.state.subject !== MATH_BOARD_SUBJECT || !mathBoardAvailable()) return 'lab';
  return 'math-board';
}
function boardScenesFile() { return path.join(DATA_DIR, 'math-board-scenes.json'); }
function readBoardScenesMirror() {
  try {
    const f = boardScenesFile();
    if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  } catch (_) { /* ignore */ }
  return '';
}
function writeBoardScenesMirror(json) {
  try {
    if (typeof json !== 'string' || !json || json.length > 8 * 1024 * 1024) return false;
    fs.writeFileSync(boardScenesFile(), json, 'utf8');
    return true;
  } catch (err) {
    console.error('[LabFloat] Failed to save math board scenes mirror:', err.message);
    return false;
  }
}

function runtimeIconPath() {
  const p = resourcePath('icon.ico');
  return fs.existsSync(p) ? p : resourcePath('icon.png');
}

function runtimeTrayPath() {
  const p = resourcePath('tray.png');
  if (fs.existsSync(p)) return p;
  return resourcePath('icon.png');
}

/* ------------------------------- geometry ------------------------------- */

function workAreaForPoint(x, y) {
  return screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) }).workArea;
}

function workAreaForRect(rect) {
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  return screen.getDisplayMatching({ x: Math.round(rect.x), y: Math.round(rect.y), width: w, height: h }).workArea;
}

function normalizePanel(rect) {
  const wa = workAreaForRect(rect);
  return clampRectToWA(rect, wa);
}

function clampIcon(pos, snap) {
  const wa = workAreaForPoint(pos.x + ICON / 2, pos.y + ICON / 2);
  return clampIconToWA(pos, wa, snap);
}

function displayInfoList() {
  const primaryId = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, index) => ({
    id: d.id,
    label: `屏幕 ${index + 1}${d.id === primaryId ? '（主屏）' : '（扩展屏）'}`,
    isPrimary: d.id === primaryId,
    width: d.workArea.width,
    height: d.workArea.height,
  }));
}

function displayById(id) {
  return screen.getAllDisplays().find((d) => d.id === id) || null;
}

function ensureGeometry() {
  const primary = screen.getPrimaryDisplay();
  const st = store.state;
  const wanted = st.displayId != null ? displayById(st.displayId) : null;
  if (st.displayId != null && !wanted) st.displayId = null;
  const baseWA = wanted ? wanted.workArea : primary.workArea;

  let p = Object.assign({}, st.panelBounds);
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
    p.x = baseWA.x + Math.round((baseWA.width - p.width) / 2);
    p.y = baseWA.y + Math.round((baseWA.height - p.height) / 2);
  }
  // An explicitly chosen display wins even if a monitor was unplugged since the last run.
  p = wanted ? clampRectToWA(p, baseWA) : normalizePanel(p);
  st.panelBounds = p;

  let ic = Object.assign({}, st.iconPos);
  if (!Number.isFinite(ic.x) || !Number.isFinite(ic.y)) {
    ic.x = baseWA.x + baseWA.width - ICON - 24;
    ic.y = baseWA.y + Math.round(baseWA.height * 0.32);
  }
  st.iconPos = wanted ? clampIconToWA(ic, baseWA, false) : clampIcon(ic, false);
  store.touch();
}

function matchPreset(rect) {
  return closestPresetId(rect, PRESETS);
}

/* ------------------------------- state sync ------------------------------- */

function publicSnapshot(extra) {
  const labs = library ? library.list() : [];
  const cur = library ? library.get(store.state.currentLabId) : null;
  const snap = {
    mode,
    hidden: !win || win.isDestroyed() || !win.isVisible(),
    labs,
    currentLabId: cur ? cur.id : null,
    component: activeComponent(),
    mathBoardAvailable: mathBoardAvailable(),
    currentLab: cur ? library.publicLab(cur) : null,
    panelBounds: Object.assign({}, store.state.panelBounds),
    iconPos: Object.assign({}, store.state.iconPos),
    displays: displayInfoList(),
    displayId: store.state.displayId,
    favorites: store.state.favorites.slice(),
    touchMode: store.state.touchMode,
    lockPosition: store.state.lockPosition,
    lowMemory: store.state.lowMemory,
    presetId: store.state.presetId,
    presets: PRESETS.map((p) => Object.assign({}, p)),
    zoom: store.state.zoom,
    iconOpacity: store.state.iconOpacity,
    panelOpacity: store.state.panelOpacity,
    topmost: store.state.topmost,
    hotkeyEnabled: store.state.hotkeyEnabled,
    hotkeyRegistered,
    hotkey: HOTKEY,
    autoHide: store.state.autoHide,
    peeking,
    autoStart: store.state.autoStart,
    autoStartSupported: autoStartSupported(),
    subject: store.state.subject,
    needsSubject: !store.state.subject,
    phetImportedSubjects: store.state.phetImportedSubjects.slice(),
    subjectLabels: phetCatalog ? phetCatalog.subjects.map((item) => Object.assign({}, item)) : [],
    subjectCatalogCounts: phetCatalog ? Object.assign({}, phetCatalog.subjectCounts || {}) : {},
    phetCatalogCount: phetCatalog ? phetCatalog.simulations.length : 0,
    reloadTick,
    zoomLimits: { min: 0.5, max: 2, step: 0.1 },
    libraryDir: library ? library.dir : '',
    welcome: false,
  };
  return Object.assign(snap, extra || {});
}

function broadcast(extra) {
  if (win && !win.isDestroyed()) {
    win.webContents.send('state:sync', publicSnapshot(extra));
  }
  rebuildTray();
}

function reconcileCurrentLab() {
  const labs = library.sorted();
  const curId = store.state.currentLabId;
  if (curId && library.get(curId)) return;
  store.state.currentLabId = labs.length ? labs[0].id : null;
  store.touch();
}

/* -------------------------------- auto hide ------------------------------- */

function syncPeekTimer() {
  const want = !!(store && store.state.autoHide && win && !win.isDestroyed() && win.isVisible() && mode === 'icon');
  if (want && !peekTimer) peekTimer = setInterval(pollPeek, 120);
  if (!want && peekTimer) {
    clearInterval(peekTimer);
    peekTimer = null;
  }
  if (!want && peeking) clearPeek(false);
}

function clearPeek(restoreBounds) {
  const was = peeking;
  peeking = false;
  if (was && restoreBounds && mode === 'icon' && win && !win.isDestroyed()) {
    win.setBounds(iconOuter(store.state.iconPos));
  }
}

function revealPeek() {
  if (!peeking) return;
  clearPeek(true);
  broadcast();
}

function pollPeek() {
  if (!store.state.autoHide || mode !== 'icon' || dragSession || resizeSession || !win || win.isDestroyed() || !win.isVisible()) return;
  const icon = store.state.iconPos;
  const wa = workAreaForPoint(icon.x + ICON / 2, icon.y + ICON / 2);
  const side = dockSide(icon, wa);
  if (!side) {
    if (peeking) revealPeek();
    return;
  }
  const cur = screen.getCursorScreenPoint();
  const hoverRect = { x: icon.x - 4, y: icon.y - 4, width: ICON + 8, height: ICON + 8 };
  if (isPointInRect(cur, hoverRect)) {
    if (peeking) revealPeek();
    return;
  }
  if (!peeking && Date.now() >= peekHoldUntil) {
    peeking = true;
    win.setBounds(iconOuter(peekIconPos(icon, side, PEEK)));
    broadcast();
  }
}

function setAutoHide(flag) {
  store.state.autoHide = !!flag;
  peekHoldUntil = Date.now() + 200;
  if (!store.state.autoHide) clearPeek(true);
  store.touch();
  syncPeekTimer();
  broadcast();
  return { ok: true, autoHide: store.state.autoHide };
}

/* ------------------------------- window ops ------------------------------- */

function ensureTopmost() {
  if (!win || win.isDestroyed()) return;
  if (store.state.topmost) {
    win.setAlwaysOnTop(true, 'screen-saver');
  } else {
    win.setAlwaysOnTop(false);
  }
}

function expandPanel() {
  if (!win || win.isDestroyed()) return;
  stopDrag();
  stopResize();
  clearPeek(false);

  const icon = clampIcon(store.state.iconPos, false);
  const wa = workAreaForPoint(icon.x + ICON / 2, icon.y + ICON / 2);
  const desired = panelFromIcon(icon, store.state.panelBounds, wa);

  mode = 'panel';
  store.state.panelBounds = desired;
  store.state.iconPos = iconPosFromPanel(desired);
  const welcomeNow = !!store.state.welcomePending && !!store.state.subject;
  if (welcomeNow) store.state.welcomePending = false;
  store.touch();

  win.setBounds(panelOuter(desired));
  if (!win.isVisible()) win.show();
  ensureTopmost();
  win.focus();
  syncPeekTimer();
  broadcast({ welcome: welcomeNow });
}

function collapsePanel() {
  if (!win || win.isDestroyed()) return;
  stopDrag();
  stopResize();
  clearPeek(false);

  const p = normalizePanel(store.state.panelBounds);
  const icon = iconPosFromPanel(p);
  mode = 'icon';
  store.state.panelBounds = p;
  store.state.iconPos = icon;
  store.state.presetId = matchPreset(p);
  store.touch();

  win.setBounds(iconOuter(icon));
  peekHoldUntil = Date.now() + 650;
  syncPeekTimer();
  broadcast();
  win.blur();
}

function showAndExpand() {
  if (!win || win.isDestroyed()) return;
  if (!win.isVisible()) win.show();
  ensureTopmost();
  if (mode === 'icon') {
    expandPanel();
  } else {
    win.focus();
    broadcast();
  }
}

function toggleHidden() {
  if (!win || win.isDestroyed()) return;
  stopDrag();
  stopResize();
  if (win.isVisible()) {
    win.hide();
    store.flush();
    broadcast();
  } else {
    win.show();
    if (mode === 'icon') expandPanel();
    else {
      ensureTopmost();
      win.focus();
      broadcast();
    }
  }
}

function moveToDisplay(which) {
  if (!win || win.isDestroyed()) return { ok: false, error: '窗口不可用' };
  let target = null;
  if (which === 'mouse') {
    target = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  } else {
    target = screen.getAllDisplays().find((d) => String(d.id) === String(which)) || null;
  }
  if (!target) return { ok: false, error: '未找到该显示器' };
  stopDrag();
  stopResize();
  clearPeek(false);
  const wa = target.workArea;
  if (mode === 'icon') {
    const cur = store.state.iconPos;
    const from = workAreaForPoint(cur.x + ICON / 2, cur.y + ICON / 2);
    const mapped = mapRectToWA({ x: cur.x, y: cur.y, width: ICON, height: ICON }, from, wa);
    store.state.iconPos = { x: mapped.x, y: mapped.y };
    store.state.displayId = target.id;
    win.setBounds(iconOuter(store.state.iconPos));
    peekHoldUntil = Date.now() + 650;
    syncPeekTimer();
  } else {
    const from = workAreaForRect(store.state.panelBounds);
    const mapped = mapRectToWA(store.state.panelBounds, from, wa);
    store.state.panelBounds = mapped;
    store.state.iconPos = iconPosFromPanel(mapped);
    store.state.presetId = matchPreset(mapped);
    store.state.displayId = target.id;
    win.setBounds(panelOuter(mapped));
    ensureTopmost();
  }
  store.touch();
  broadcast();
  return { ok: true, displayId: target.id };
}

/* --------------------------------- drag ---------------------------------- */

function rememberDisplayAtPoint(x, y) {
  try {
    store.state.displayId = screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) }).id;
  } catch (_) { /* ignore */ }
}

function rememberDisplayAtRect(rect) {
  try {
    store.state.displayId = screen.getDisplayMatching({
      x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height),
    }).id;
  } catch (_) { /* ignore */ }
}

function stopDrag() {
  if (dragSession) {
    if (dragSession.timer) clearInterval(dragSession.timer);
    dragSession = null;
  }
}

function applyDragPoint(cursorX, cursorY) {
  const s = dragSession;
  if (!s || !win || win.isDestroyed()) return;
  const w = s.kind === 'icon' ? ICON : store.state.panelBounds.width;
  const h = s.kind === 'icon' ? ICON : store.state.panelBounds.height;
  const wa = screen.getDisplayNearestPoint({ x: Math.round(cursorX), y: Math.round(cursorY) }).workArea;
  const next = clampVisibleOrigin({ x: cursorX - s.offX, y: cursorY - s.offY }, { width: w, height: h }, wa);
  if (next.x === s.lastX && next.y === s.lastY) return;
  s.lastX = next.x;
  s.lastY = next.y;

  if (s.kind === 'icon') {
    store.state.iconPos = { x: next.x, y: next.y };
    win.setBounds(iconOuter(store.state.iconPos));
  } else {
    const rect = { x: next.x, y: next.y, width: w, height: h };
    store.state.panelBounds = rect;
    store.state.iconPos = iconPosFromPanel(rect);
    win.setBounds(panelOuter(rect));
  }
}

function tickDrag() {
  if (!dragSession || dragSession.eventDriven) return;
  const cur = screen.getCursorScreenPoint();
  applyDragPoint(cur.x, cur.y);
}

function startDrag(kind, offset, pointerType) {
  if (!win || win.isDestroyed()) return;
  if (store.state.lockPosition) return;
  if (kind !== 'icon' && kind !== 'panel') return;
  if (kind === 'icon' && mode !== 'icon') return;
  if (kind === 'panel' && mode !== 'panel') return;
  stopDrag();
  stopResize();
  if (peeking) {
    peeking = false;
    if (kind === 'panel') win.setBounds(panelOuter(store.state.panelBounds));
  }

  const cur = screen.getCursorScreenPoint();
  const visible = kind === 'icon'
    ? { x: store.state.iconPos.x, y: store.state.iconPos.y, width: ICON, height: ICON }
    : store.state.panelBounds;
  // Prefer the grab offset captured at pointerdown so the window never jumps
  // when the pointer has already crossed the drag threshold before IPC arrives.
  const hasOffset = offset && Number.isFinite(offset.offsetX) && Number.isFinite(offset.offsetY);
  // Touch and pen cannot rely on the system mouse cursor, so their pointermove screen coordinates drive movement.
  const eventDriven = pointerType === 'touch' || pointerType === 'pen';
  dragSession = {
    kind,
    offX: hasOffset ? offset.offsetX : cur.x - visible.x,
    offY: hasOffset ? offset.offsetY : cur.y - visible.y,
    lastX: NaN,
    lastY: NaN,
    eventDriven,
    timer: eventDriven ? null : setInterval(tickDrag, 16),
  };
  if (!eventDriven) tickDrag();
}

function moveDrag(point) {
  if (!dragSession || !dragSession.eventDriven) return;
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
  applyDragPoint(point.x, point.y);
}

function endDrag() {
  if (!dragSession) return;
  const kind = dragSession.kind;
  if (dragSession.timer) clearInterval(dragSession.timer);
  dragSession = null;
  if (!win || win.isDestroyed()) return;

  if (kind === 'icon') {
    const snapped = clampIcon(store.state.iconPos, true);
    store.state.iconPos = snapped;
    rememberDisplayAtPoint(snapped.x + ICON / 2, snapped.y + ICON / 2);
    win.setBounds(iconOuter(snapped));
  } else {
    const p = normalizePanel(store.state.panelBounds);
    store.state.panelBounds = p;
    store.state.iconPos = iconPosFromPanel(p);
    store.state.presetId = matchPreset(p);
    rememberDisplayAtRect(p);
    win.setBounds(panelOuter(p));
  }
  if (kind === 'icon') {
    peekHoldUntil = Date.now() + 650;
    syncPeekTimer();
  }
  store.touch();
  broadcast();
}

/* -------------------------------- resize --------------------------------- */

function stopResize() {
  if (resizeSession) {
    if (resizeSession.timer) clearInterval(resizeSession.timer);
    resizeSession = null;
  }
}

function applyResizePoint(cursorX, cursorY) {
  const s = resizeSession;
  if (!s || !win || win.isDestroyed()) return;
  const dx = cursorX - s.startCursor.x;
  const dy = cursorY - s.startCursor.y;
  const rect = resizeRect(s.startRect, s.edge, dx, dy, s.wa);
  if (s.last && s.last.x === rect.x && s.last.y === rect.y && s.last.width === rect.width && s.last.height === rect.height) return;
  s.last = rect;
  store.state.panelBounds = rect;
  store.state.iconPos = iconPosFromPanel(rect);
  win.setBounds(panelOuter(rect));
}

function tickResize() {
  if (!resizeSession || resizeSession.eventDriven) return;
  const cur = screen.getCursorScreenPoint();
  applyResizePoint(cur.x, cur.y);
}

function startResize(edge, pointerType, origin) {
  if (!win || win.isDestroyed() || mode !== 'panel' || !EDGES.has(edge)) return;
  if (store.state.lockPosition) return;
  stopDrag();
  stopResize();
  const start = Object.assign({}, store.state.panelBounds);
  const wa = workAreaForPoint(start.x + start.width / 2, start.y + start.height / 2);
  const eventDriven = pointerType === 'touch' || pointerType === 'pen';
  const hasOrigin = origin && Number.isFinite(origin.x) && Number.isFinite(origin.y);
  resizeSession = {
    edge,
    startRect: start,
    startCursor: eventDriven && hasOrigin ? { x: origin.x, y: origin.y } : screen.getCursorScreenPoint(),
    wa,
    last: null,
    eventDriven,
    timer: eventDriven ? null : setInterval(tickResize, 16),
  };
}

function moveResize(point) {
  if (!resizeSession || !resizeSession.eventDriven) return;
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
  applyResizePoint(point.x, point.y);
}

function endResize() {
  if (!resizeSession) return;
  const wa = resizeSession.wa;
  if (resizeSession.timer) clearInterval(resizeSession.timer);
  resizeSession = null;
  if (!win || win.isDestroyed()) return;
  let p = store.state.panelBounds;
  // Keep within the display it was resized on.
  p = clampRectToWA(p, wa);
  store.state.panelBounds = p;
  store.state.iconPos = iconPosFromPanel(p);
  store.state.presetId = matchPreset(p);
  rememberDisplayAtRect(p);
  win.setBounds(panelOuter(p));
  store.touch();
  broadcast();
}

function setPreset(id) {
  if (!win || win.isDestroyed() || mode !== 'panel') return;
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) return;
  stopDrag();
  stopResize();
  const cur = store.state.panelBounds;
  const wa = workAreaForRect(cur);
  const rect = presetRect(preset, cur, wa);
  store.state.panelBounds = rect;
  store.state.presetId = preset.id;
  store.state.iconPos = iconPosFromPanel(rect);
  rememberDisplayAtRect(rect);
  win.setBounds(panelOuter(rect));
  store.touch();
  broadcast();
}

function setTopmost(flag) {
  store.state.topmost = !!flag;
  ensureTopmost();
  store.touch();
  broadcast();
  return { ok: true, topmost: store.state.topmost };
}

/* -------------------------------- hotkey --------------------------------- */

function registerFavoriteHotkeys() {
  for (let i = 1; i <= FAVORITE_HOTKEY_COUNT; i += 1) {
    try { globalShortcut.unregister(`Alt+Shift+${i}`); } catch (_) { /* ignore */ }
  }
  const favs = store && store.state.favorites ? store.state.favorites.filter((id) => library && library.get(id)) : [];
  favs.slice(0, FAVORITE_HOTKEY_COUNT).forEach((id, index) => {
    try {
      globalShortcut.register(`Alt+Shift+${index + 1}`, () => openFavoriteByIndex(index));
    } catch (_) { /* shortcut taken by another program; favorites still work from the UI */ }
  });
}

function openFavoriteByIndex(index) {
  if (!store || !library) return;
  const id = store.state.favorites[index];
  const lab = id ? library.get(id) : null;
  if (!lab) return;
  if (store.state.currentLabId !== id) {
    store.state.currentLabId = id;
    store.state.zoom = 1;
    store.touch();
  }
  showAndExpand();
  broadcast();
}

function registerHotkey() {
  globalShortcut.unregisterAll();
  hotkeyRegistered = false;
  if (store.state.hotkeyEnabled) {
    try {
      hotkeyRegistered = globalShortcut.register(HOTKEY, toggleHidden);
    } catch (_) {
      hotkeyRegistered = false;
    }
  }
  registerFavoriteHotkeys();
  return hotkeyRegistered;
}

function pruneFavorites() {
  if (!store || !library) return false;
  const before = store.state.favorites || [];
  const valid = before.filter((id, index) => library.get(id) && before.indexOf(id) === index).slice(0, FAVORITE_HOTKEY_COUNT);
  if (valid.length === before.length && valid.every((id, index) => id === before[index])) return false;
  store.state.favorites = valid;
  store.touch();
  return true;
}

function toggleFavorite(id) {
  if (typeof id !== 'string' || !library.get(id)) return { ok: false, error: '实验不存在' };
  const favs = store.state.favorites.slice();
  const index = favs.indexOf(id);
  if (index >= 0) {
    favs.splice(index, 1);
  } else {
    if (favs.length >= FAVORITE_HOTKEY_COUNT) return { ok: false, error: `课堂清单最多添加 ${FAVORITE_HOTKEY_COUNT} 个实验` };
    favs.push(id);
  }
  store.state.favorites = favs;
  store.touch();
  registerFavoriteHotkeys();
  broadcast();
  return { ok: true, favorites: favs.slice(), favorite: index < 0 };
}

function setHotkeyEnabled(flag) {
  if (flag) {
    store.state.hotkeyEnabled = true;
    const ok = registerHotkey();
    if (!ok) {
      store.state.hotkeyEnabled = false;
      registerHotkey();
    }
    store.touch();
    broadcast();
    return { enabled: store.state.hotkeyEnabled, registered: hotkeyRegistered };
  }
  store.state.hotkeyEnabled = false;
  registerHotkey();
  store.touch();
  broadcast();
  return { enabled: false, registered: false };
}

/* ------------------------------- auto start ------------------------------ */

function autoStartSupported() {
  return app.isPackaged;
}

const LOGIN_ITEM_NAME = 'LabFloat';

function autoStartTarget() {
  if (!app.isPackaged) return null;
  const portable = process.env.PORTABLE_EXECUTABLE_FILE;
  if (portable && fs.existsSync(portable)) return { path: portable, args: ['--autostart'] };
  return { path: process.execPath, args: ['--autostart'] };
}

function sameFsPath(a, b) {
  const norm = (value) => String(value || '').trim().replace(/^"+|"+$/g, '').replace(/\//g, '\\').toLowerCase();
  return norm(a) === norm(b);
}

function autoStartEntry(target) {
  try {
    // Pass the registration path explicitly: without it Electron compares against
    // process.execPath, which for the Portable build is the temporary extracted exe.
    const info = app.getLoginItemSettings({ path: target.path, args: [] });
    const items = Array.isArray(info.launchItems) ? info.launchItems : [];
    return items.find((it) => it.name === LOGIN_ITEM_NAME && sameFsPath(it.path, target.path)) || null;
  } catch (_) {
    return null;
  }
}

function applyAutoStart(flag) {
  const target = autoStartTarget();
  if (!target) return false;
  try {
    app.setLoginItemSettings({
      openAtLogin: !!flag,
      path: target.path,
      args: flag ? target.args : [],
      name: LOGIN_ITEM_NAME,
    });
    // Verify against the actual Run entry (launchItems reflects the registry, including our custom value name).
    const entry = autoStartEntry(target);
    return flag ? !!entry && entry.enabled !== false : !entry;
  } catch (err) {
    console.error('[LabFloat] auto start failed:', err.message);
    return false;
  }
}

function syncAutoStartOnLaunch() {
  if (!autoStartSupported()) return;
  const target = autoStartTarget();
  if (!target) return;
  if (store.state.autoStart) {
    // Keep enabled; refreshes the registered path after the app folder was moved or upgraded.
    if (!applyAutoStart(true)) {
      store.state.autoStart = false;
      store.touch();
    }
    return;
  }
  // Repair state saved by older builds: the Portable build registered the Run entry correctly
  // but verified it against the temporary extracted exe, so it flipped autoStart back to false.
  const existing = autoStartEntry(target);
  if (existing && existing.enabled !== false && applyAutoStart(true)) {
    store.state.autoStart = true;
    store.touch();
  }
}

function setAutoStart(flag) {
  const want = !!flag;
  if (!autoStartSupported()) {
    return { ok: false, supported: false, enabled: false, error: '开机自动启动仅在打包版本中可用' };
  }
  const ok = applyAutoStart(want);
  if (ok) {
    store.state.autoStart = want;
    store.touch();
  }
  broadcast();
  return { ok, supported: true, enabled: !!store.state.autoStart, error: ok ? '' : '无法写入系统启动项' };
}

/* ----------------------------- simple settings --------------------------- */

function setTouchMode(flag) {
  store.state.touchMode = !!flag;
  store.touch();
  broadcast();
  return { ok: true, touchMode: store.state.touchMode };
}

function setLowMemory(flag) {
  store.state.lowMemory = !!flag;
  store.touch();
  broadcast();
  return { ok: true, lowMemory: store.state.lowMemory };
}

function setLockPosition(flag) {
  store.state.lockPosition = !!flag;
  if (store.state.lockPosition) {
    stopDrag();
    stopResize();
  }
  store.touch();
  broadcast();
  return { ok: true, lockPosition: store.state.lockPosition };
}

/* --------------------------- PhET offline cache -------------------------- */

function cachePhetLab(id, force) {
  const lab = library.get(id);
  if (!lab) return Promise.resolve({ ok: false, error: '实验不存在' });
  if (lab.builtin !== PHET_BUILTIN) return Promise.resolve({ ok: false, error: '仅支持为 PhET 内置在线实验保存离线副本' });
  if (!force && library.hasPhetCache(lab)) return Promise.resolve({ ok: true, cached: true, already: true });
  if (phetCacheJobs.has(id)) return phetCacheJobs.get(id);
  const job = (async () => {
    try {
      const res = await net.fetch(lab.url, { redirect: 'follow', signal: AbortSignal.timeout(45000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const declared = Number(res.headers.get('content-length') || 0);
      if (declared > PHET_CACHE_MAX) throw new Error('离线副本超过 60 MB 上限');
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < PHET_CACHE_MIN) throw new Error('下载内容异常（文件过小）');
      if (buf.length > PHET_CACHE_MAX) throw new Error('离线副本超过 60 MB 上限');
      const head = buf.slice(0, 4096).toString('utf8').toLowerCase();
      if (!head.includes('<html') && !head.includes('<!doctype')) throw new Error('返回内容不是网页，无法缓存');
      library.savePhetCache(id, buf);
      broadcast();
      return { ok: true, cached: true, bytes: buf.length };
    } catch (err) {
      const msg = String((err && (err.message || err.name)) || err || '下载失败');
      console.warn(`[LabFloat] PhET cache failed for ${id}: ${msg}`);
      return { ok: false, error: msg === 'TimeoutError' ? '下载超时，请检查网络后重试' : msg };
    } finally {
      phetCacheJobs.delete(id);
    }
  })();
  phetCacheJobs.set(id, job);
  return job;
}

/* ------------------------------ subject / Phet ---------------------------- */

function loadPhetCatalog() {
  try {
    const file = resourcePath('phet-sims.json');
    if (!fs.existsSync(file)) return null;
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!raw || !Array.isArray(raw.simulations) || !Array.isArray(raw.subjects)) return null;
    return raw;
  } catch (err) {
    console.error('[LabFloat] Failed to load PhET catalog:', err.message);
    return null;
  }
}

function subjectLabel(key) {
  if (!phetCatalog) return key;
  const hit = phetCatalog.subjects.find((s) => s.key === key);
  return hit ? hit.label : key;
}

function phetSimsForSubject(subject) {
  if (!phetCatalog || !SUBJECT_KEYS.includes(subject)) return [];
  return phetCatalog.simulations.filter((sim) => Array.isArray(sim.subjects) && sim.subjects.includes(subject));
}

function importPhetForSubject(subject) {
  return library.importPhetCatalog(phetSimsForSubject(subject));
}

function setSubject(raw) {
  const subject = String(raw || '');
  if (!SUBJECT_KEYS.includes(subject)) return { ok: false, error: '请选择一个学科' };
  const firstTime = !store.state.subject;
  const switched = !!store.state.subject && store.state.subject !== subject;
  store.state.subject = subject;
  if (subject !== MATH_BOARD_SUBJECT && store.state.component === 'math-board') store.state.component = 'lab';
  let added = 0;
  if (phetCatalog && !store.state.phetImportedSubjects.includes(subject)) {
    added = importPhetForSubject(subject).length;
    store.state.phetImportedSubjects.push(subject);
  }
  if (firstTime) store.state.welcomePending = false;
  store.touch();
  broadcast();
  return { ok: true, subject, added, firstTime, switched, label: subjectLabel(subject) };
}

function importPhetMissing() {
  if (!store.state.subject) return { ok: false, error: '请先选择学科' };
  if (!phetCatalog) return { ok: false, error: '内置 PhET 目录缺失，无法补全' };
  const newly = importPhetForSubject(store.state.subject);
  if (!store.state.phetImportedSubjects.includes(store.state.subject)) {
    store.state.phetImportedSubjects.push(store.state.subject);
    store.touch();
  }
  broadcast();
  return {
    ok: true,
    added: newly.length,
    subject: store.state.subject,
    label: subjectLabel(store.state.subject),
    available: phetSimsForSubject(store.state.subject).length,
  };
}

/* --------------------------------- tray ---------------------------------- */

function rebuildTray() {
  if (!tray || tray.isDestroyed()) return;
  const visible = win && !win.isDestroyed() && win.isVisible();
  const menu = Menu.buildFromTemplate([
    { label: mode === 'panel' ? '聚焦实验窗' : '展开实验窗', click: () => showAndExpand() },
    { label: visible ? `隐藏悬浮球（${HOTKEY}）` : `显示悬浮球（${HOTKEY}）`, click: () => toggleHidden() },
    { type: 'separator' },
    { label: '始终置顶', type: 'checkbox', checked: !!store.state.topmost, click: (item) => setTopmost(item.checked) },
    { label: '打开实验库文件夹', click: () => { shell.openPath(library.dir).catch(() => {}); } },
    { type: 'separator' },
    { label: '退出 LabFloat', click: () => quitApp() },
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(mode === 'panel' && visible ? 'LabFloat 实验浮窗 — 点击聚焦' : 'LabFloat 实验浮窗 — 点击展开');
}

function createTray() {
  const iconPath = runtimeTrayPath();
  let img = nativeImage.createFromPath(iconPath);
  if (img.isEmpty()) {
    img = nativeImage.createEmpty();
  } else {
    img = img.resize({ width: 16, height: 16, quality: 'best' });
  }
  trayImage = img;
  tray = new Tray(trayImage);
  tray.on('click', () => showAndExpand());
  rebuildTray();
}

/* ----------------------------- lab protocol ------------------------------ */

function entryUrlFor(lab, tick) {
  const encoded = lab.entry.split('/').map((seg) => encodeURIComponent(seg)).join('/');
  let url = `lab://${lab.id}/${encoded}`;
  if (tick) url += `?__lf=${tick}`;
  return url;
}

function textResponse(status, body) {
  return new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

function htmlContentType(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(4096);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    const head = buf.toString('latin1', 0, n);
    if (/<meta[^>]+charset\s*=/i.test(head)) return 'text/html';
  } catch (_) { /* ignore */ }
  return 'text/html; charset=utf-8';
}

function registerLabProtocol() {
  protocol.handle('lab', async (request) => {
    try {
      if (!library) return textResponse(503, 'Library not ready');
      const url = new URL(request.url);
      const host = url.hostname.toLowerCase();
      let root;
      let defaultEntry = 'index.html';
      if (host === MATH_BOARD_HOST) {
        // Built-in math board component: serves resources/math-board directly, independent of the library.
        if (!mathBoardAvailable()) return textResponse(404, 'Not found');
        root = mathBoardDir();
      } else {
        if (!/^[a-z0-9-]+$/.test(host)) return textResponse(404, 'Not found');
        const lab = library.get(host);
        if (!lab) return textResponse(404, 'Lab not found');
        root = path.resolve(library.labDir(lab.id));
        defaultEntry = lab.entry;
      }
      let rel;
      try {
        rel = decodeURIComponent(url.pathname);
      } catch (_) {
        return textResponse(400, 'Bad path');
      }
      rel = rel.replace(/^\/+/, '');
      let target = path.resolve(root, rel || defaultEntry);
      const prefix = root.endsWith(path.sep) ? root : root + path.sep;
      if (target !== root && !target.startsWith(prefix)) return textResponse(403, 'Forbidden');

      let stat;
      try { stat = fs.statSync(target); } catch (_) { return textResponse(404, 'Not found'); }
      if (stat.isDirectory()) {
        target = path.join(target, 'index.html');
        if (!target.startsWith(prefix)) return textResponse(403, 'Forbidden');
        try { stat = fs.statSync(target); } catch (_) { return textResponse(404, 'Not found'); }
      }
      if (!stat.isFile()) return textResponse(404, 'Not found');

      const ext = path.extname(target).toLowerCase();
      let type = MIME_TYPES[ext] || 'application/octet-stream';
      if (ext === '.html' || ext === '.htm') type = htmlContentType(target);
      const headers = {
        'content-type': type,
        'content-length': String(stat.size),
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
      };
      const stream = fs.createReadStream(target);
      return new Response(Readable.toWeb(stream), { status: 200, headers });
    } catch (err) {
      console.error('[LabFloat] Protocol error:', err);
      return textResponse(500, 'Internal error');
    }
  });
}

/* -------------------------------- import --------------------------------- */

function friendlyImportError(err) {
  const msg = String((err && err.message) || err || '未知错误');
  if (/EACCES|EPERM/.test(msg)) return '没有访问权限，无法读取或写入该文件';
  if (/ENOENT/.test(msg)) return '文件或文件夹不存在';
  if (/ENOSPC/.test(msg)) return '磁盘空间不足';
  if (/需要|超过|拒绝|未找到|缺少|无法|仅支持|不是有效|非法|路径/.test(msg)) return msg;
  return `导入失败：${msg}`;
}

async function performImport(rawPaths, rawOptions) {
  const paths = Array.isArray(rawPaths) ? rawPaths.filter((p) => typeof p === 'string' && p.trim()).slice(0, 40) : [];
  const options = rawOptions && typeof rawOptions === 'object' ? rawOptions : {};
  const result = { imported: [], errors: [] };
  if (!paths.length) return result;

  for (const p of paths) {
    try {
      const abs = path.resolve(p);
      let metas = [];
      if (!fs.existsSync(abs)) throw new Error('文件或文件夹不存在');
      const stat = fs.statSync(abs);
      if (stat.isDirectory()) {
        metas = [library.importFolder(abs)];
      } else {
        const ext = path.extname(abs).toLowerCase();
        if (ext === '.html' || ext === '.htm') {
          if (!options.forceHtml) {
            let warnings = null;
            try { warnings = analyzeHtml(abs, { checkRelative: true }); } catch (_) { /* ignore */ }
            if (warnings && warnings.relativeAssets) {
              result.errors.push({
                path: path.basename(p),
                fullPath: abs,
                code: 'needs-folder',
                message: '检测到同目录资源（JS / CSS / 图片等），单独导入 HTML 可能显示不全，建议连同所在文件夹一起导入。',
              });
              continue;
            }
          }
          metas = [library.importHtmlFile(abs)];
        } else if (ext === '.zip') metas = [library.importZip(abs)];
        else if (ext === '.labpack') metas = [library.importLabPack(abs)];
        else throw new Error('仅支持 .html、.htm、.zip 或 .labpack 文件（文件夹请使用“导入文件夹”）');
      }
      result.imported.push(...metas);
    } catch (err) {
      result.errors.push({ path: path.basename(p), message: friendlyImportError(err) });
    }
  }

  if (result.imported.length) {
    store.state.currentLabId = result.imported[0].id;
    store.state.component = 'lab';
    store.state.zoom = 1;
    store.touch();
  }
  broadcast();
  return result;
}

async function importDialog(kind) {
  if (!win || win.isDestroyed()) return { canceled: true };
  let options;
  if (kind === 'folder') {
    options = { title: '导入实验文件夹（根目录需包含 index.html）', properties: ['openDirectory'] };
  } else if (kind === 'zip') {
    options = {
      title: '导入实验 ZIP 压缩包或 .labpack 实验包',
      properties: ['openFile'],
      filters: [
        { name: '实验压缩包 / 实验包', extensions: ['zip', 'labpack'] },
        { name: 'ZIP 压缩包', extensions: ['zip'] },
        { name: 'LabFloat 实验包', extensions: ['labpack'] },
      ],
    };
  } else {
    kind = 'file';
    options = {
      title: '导入 HTML 实验文件',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'HTML 网页', extensions: ['html', 'htm'] }],
    };
  }
  let res;
  try {
    res = await dialog.showOpenDialog(win, options);
  } catch (err) {
    return { canceled: true, errors: [{ path: '', message: `无法打开文件选择窗口：${err.message}` }] };
  }
  if (res.canceled || !res.filePaths.length) return { canceled: true };
  return performImport(res.filePaths);
}

/* --------------------------------- IPC ----------------------------------- */

function trusted(event) {
  return !!(win && !win.isDestroyed() && event.sender === win.webContents);
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!trusted(event)) throw new Error('Unauthorized IPC sender');
    return fn(...args);
  });
}

function on(channel, fn) {
  ipcMain.on(channel, (event, ...args) => {
    if (!trusted(event)) return;
    fn(...args);
  });
}

function setupIpc() {
  handle('app:getSnapshot', () => publicSnapshot());

  handle('window:expand', () => { showAndExpand(); return publicSnapshot(); });
  handle('window:collapse', () => { collapsePanel(); return publicSnapshot(); });
  handle('window:setPreset', (id) => { setPreset(id); return publicSnapshot(); });
  handle('window:moveToDisplay', (which) => moveToDisplay(which));
  handle('window:raise', () => {
    if (!win || win.isDestroyed()) return { ok: false };
    if (!win.isVisible()) win.show();
    if (mode === 'icon') expandPanel();
    win.setAlwaysOnTop(false);
    ensureTopmost();
    win.moveTop();
    win.focus();
    broadcast();
    return { ok: true, mode };
  });
  handle('window:setZoom', (value) => {
    const z = Number(value);
    if (Number.isFinite(z)) {
      store.state.zoom = Math.round(clampNum(z, 0.5, 2) * 10) / 10;
      store.touch();
      broadcast();
    }
    return publicSnapshot();
  });
  handle('window:stepZoom', (delta) => {
    const d = Number(delta) || 0;
    store.state.zoom = Math.round(clampNum(store.state.zoom + d, 0.5, 2) * 10) / 10;
    store.touch();
    broadcast();
    return publicSnapshot();
  });

  on('window:setOpacity', (patch) => {
    if (!patch || typeof patch !== 'object') return;
    let changed = false;
    if (Number.isFinite(patch.iconOpacity)) {
      const v = clampNum(patch.iconOpacity, 0.25, 0.7);
      if (v !== store.state.iconOpacity) { store.state.iconOpacity = v; changed = true; }
    }
    if (Number.isFinite(patch.panelOpacity)) {
      const v = clampNum(patch.panelOpacity, 0.8, 1);
      if (v !== store.state.panelOpacity) { store.state.panelOpacity = v; changed = true; }
    }
    if (changed) {
      store.touch();
      broadcast();
    }
  });

  on('drag:start', (kind, offset, pointerType) => startDrag(kind, offset, pointerType));
  on('drag:move', (point) => moveDrag(point));
  on('drag:end', () => endDrag());
  on('resize:start', (edge, pointerType, origin) => startResize(edge, pointerType, origin));
  on('resize:move', (point) => moveResize(point));
  on('resize:end', () => endResize());

  handle('lab:open', (id) => {
    if (typeof id !== 'string' || !library.get(id)) return { ok: false, error: '实验不存在' };
    const changedView = store.state.component !== 'lab';
    if (store.state.currentLabId !== id || changedView) {
      store.state.currentLabId = id;
      store.state.component = 'lab';
      store.state.zoom = 1;
      store.touch();
      broadcast();
    }
    return { ok: true };
  });

  handle('board:open', () => {
    if (store.state.subject !== MATH_BOARD_SUBJECT) return { ok: false, error: '数学画板仅在数学学科下可用' };
    if (!mathBoardAvailable()) return { ok: false, error: '数学画板组件文件缺失' };
    if (store.state.component !== 'math-board') {
      store.state.component = 'math-board';
      store.state.zoom = 1;
      store.touch();
      broadcast();
    }
    return { ok: true };
  });

  handle('board:check', () => {
    if (store.state.subject !== MATH_BOARD_SUBJECT || !mathBoardAvailable()) return { ok: false, error: '数学画板组件文件缺失' };
    return { ok: true, board: true, url: `lab://${MATH_BOARD_HOST}/index.html` };
  });

  handle('lab:check', (id) => {
    if (typeof id !== 'string') return { ok: false };
    const lab = library.get(id);
    if (!lab) return { ok: false };
    if (lab.sourceType === 'url') {
      const isPhet = lab.builtin === PHET_BUILTIN;
      if (isPhet && library.hasPhetCache(lab)) {
        return { ok: true, url: entryUrlFor({ id: lab.id, entry: 'index.html' }, reloadTick), cached: true, phet: true };
      }
      if (isPhet && !phetCacheJobs.has(lab.id)) {
        // First successful open schedules a self-contained offline copy for later lessons.
        cachePhetLab(lab.id, false).then((res) => {
          if (res && res.ok) console.log(`[LabFloat] PhET offline copy saved: ${lab.id} (${res.bytes} bytes)`);
        }).catch(() => {});
      }
      return { ok: true, url: lab.url, remote: true, phet: isPhet, cached: false };
    }
    const entry = library.entryPath(lab);
    if (!fs.existsSync(entry)) return { ok: false, error: '入口文件不存在' };
    return { ok: true, url: entryUrlFor(lab, reloadTick) };
  });

  handle('lab:cachePhet', (id, force) => cachePhetLab(typeof id === 'string' ? id : store.state.currentLabId, force === true));

  handle('lab:toggleFavorite', (id) => toggleFavorite(id));

  handle('backup:export', async () => {
    if (!win || win.isDestroyed()) return { ok: false, error: '窗口不可用' };
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    let res;
    try {
      res = await dialog.showSaveDialog(win, {
        title: '导出 LabFloat 整库备份',
        defaultPath: path.join(app.getPath('documents'), `LabFloat整库备份-${stamp}.labbackup`),
        filters: [{ name: 'LabFloat 整库备份', extensions: ['labbackup'] }],
      });
    } catch (err) {
      return { ok: false, error: `无法打开保存窗口：${err.message}` };
    }
    if (res.canceled || !res.filePath) return { canceled: true };
    let dest = res.filePath;
    if (path.extname(dest).toLowerCase() !== '.labbackup') dest += '.labbackup';
    try {
      const mirror = readBoardScenesMirror();
      const out = library.exportBackup(dest, {
        subject: store.state.subject,
        phetImportedSubjects: store.state.phetImportedSubjects.slice(),
        favorites: store.state.favorites.slice(),
        autoHide: store.state.autoHide,
        touchMode: store.state.touchMode,
        lowMemory: store.state.lowMemory,
        iconOpacity: store.state.iconOpacity,
        panelOpacity: store.state.panelOpacity,
      }, mirror ? { 'math-board.json': Buffer.from(mirror, 'utf8') } : null);
      return { ok: true, path: out.path, count: out.count, bytes: out.bytes, boardScenes: !!mirror };
    } catch (err) {
      return { ok: false, error: friendlyImportError(err) };
    }
  });

  handle('backup:import', async () => {
    if (!win || win.isDestroyed()) return { ok: false, error: '窗口不可用' };
    let res;
    try {
      res = await dialog.showOpenDialog(win, {
        title: '导入 LabFloat 整库备份（合并到当前实验库）',
        properties: ['openFile'],
        filters: [{ name: 'LabFloat 整库备份', extensions: ['labbackup'] }],
      });
    } catch (err) {
      return { ok: false, error: `无法打开文件选择窗口：${err.message}` };
    }
    if (res.canceled || !res.filePaths.length) return { canceled: true };
    try {
      const out = library.importBackup(res.filePaths[0]);
      let boardRestored = false;
      if (out && typeof out.boardScenes === 'string' && out.boardScenes) {
        writeBoardScenesMirror(out.boardScenes);
        boardRestored = true;
        if (win && !win.isDestroyed()) win.webContents.send('board:scenes-restored', out.boardScenes);
      }
      const settings = out.settings && typeof out.settings === 'object' ? out.settings : {};
      const importedSubjects = Array.isArray(settings.phetImportedSubjects)
        ? settings.phetImportedSubjects.filter((k) => SUBJECT_KEYS.includes(k))
        : [];
      const subjects = Array.from(new Set(store.state.phetImportedSubjects.concat(importedSubjects)));
      if (SUBJECT_KEYS.includes(settings.subject) && !store.state.subject) store.state.subject = settings.subject;
      if (SUBJECT_KEYS.includes(settings.subject) && !subjects.includes(settings.subject)) subjects.push(settings.subject);
      store.state.phetImportedSubjects = subjects.filter((k) => SUBJECT_KEYS.includes(k));
      if (Array.isArray(settings.favorites)) {
        const merged = store.state.favorites.concat(settings.favorites);
        store.state.favorites = Array.from(new Set(merged.filter((id) => typeof id === 'string' && library.get(id)))).slice(0, FAVORITE_HOTKEY_COUNT);
      }
      pruneFavorites();
      reconcileCurrentLab();
      store.touch();
      registerFavoriteHotkeys();
      broadcast();
      return { ok: true, added: out.added, skipped: out.skipped, boardScenes: boardRestored };
    } catch (err) {
      return { ok: false, error: friendlyImportError(err) };
    }
  });

  handle('lab:reload', () => {
    reloadTick += 1;
    broadcast();
    return { ok: true };
  });

  handle('lab:importDialog', (kind) => importDialog(typeof kind === 'string' ? kind : 'file'));
  handle('lab:importPaths', (paths, options) => performImport(paths, options));
  handle('lab:importFolderOfHtml', (filePath) => {
    if (typeof filePath !== 'string' || !filePath) return { ok: false, imported: [], errors: [{ path: '', message: '缺少 HTML 文件路径' }] };
    try {
      const abs = path.resolve(filePath);
      const meta = library.importFolder(path.dirname(abs), path.basename(abs));
      store.state.currentLabId = meta.id;
      store.state.component = 'lab';
      store.state.zoom = 1;
      store.touch();
      broadcast();
      return { ok: true, imported: [meta], errors: [] };
    } catch (err) {
      return { ok: false, imported: [], errors: [{ path: path.basename(filePath), message: friendlyImportError(err) }] };
    }
  });

  handle('lab:addUrl', (payload) => {
    try {
      const p = payload && typeof payload === 'object' ? payload : {};
      const normalized = normalizeLabUrl(p.url);
      const slug = phetSlugFromUrl(normalized);
      const sim = slug && phetCatalog ? phetCatalog.simulations.find((item) => item.slug === slug) : null;
      let meta;
      let existing = false;
      if (sim) {
        const existingId = `phet-${sim.slug}`;
        const hit = library.get(existingId);
        if (hit) {
          // Built-in PhET simulation: reuse its classified library entry instead of duplicating.
          existing = true;
          meta = library.publicLab(hit);
          if (p.name && String(p.name).trim()) {
            const renamed = library.rename(existingId, p.name);
            if (renamed.ok) meta = renamed.lab;
          }
        } else {
          const added = library.importPhetCatalog([sim]);
          if (!added.length) throw new Error('无法导入该 PhET 实验');
          meta = added[0];
          if (p.name && String(p.name).trim()) {
            const renamed = library.rename(meta.id, p.name);
            if (renamed.ok) meta = renamed.lab;
          }
        }
      } else {
        meta = library.addUrlLab(p.url, p.name);
      }
      store.state.currentLabId = meta.id;
      store.state.component = 'lab';
      store.state.zoom = 1;
      store.touch();
      broadcast();
      return { ok: true, lab: meta, existing, phet: !!sim };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || '无法添加在线实验') };
    }
  });

  handle('lab:exportPack', async () => {
    const lab = library.get(store.state.currentLabId);
    if (!lab) return { ok: false, error: '当前没有实验' };
    if (!win || win.isDestroyed()) return { ok: false, error: '窗口不可用' };
    const safeName = String(lab.name).replace(/[\\/:*?"<>|]/g, '_').trim().slice(0, 60) || '实验';
    let res;
    try {
      res = await dialog.showSaveDialog(win, {
        title: '导出 LabFloat 实验包',
        defaultPath: path.join(app.getPath('documents'), `${safeName}.labpack`),
        filters: [{ name: 'LabFloat 实验包', extensions: ['labpack'] }],
      });
    } catch (err) {
      return { ok: false, error: `无法打开保存窗口：${err.message}` };
    }
    if (res.canceled || !res.filePath) return { canceled: true };
    let dest = res.filePath;
    if (path.extname(dest).toLowerCase() !== '.labpack') dest += '.labpack';
    try {
      const out = library.exportLabPack(lab.id, dest);
      return { ok: true, path: out.path, name: out.name };
    } catch (err) {
      return { ok: false, error: friendlyImportError(err) };
    }
  });

  handle('lab:rename', (payload) => {
    if (!payload || typeof payload !== 'object') return { ok: false, error: '参数错误' };
    const res = library.rename(payload.id, payload.name);
    if (res.ok) {
      store.touch();
      broadcast();
    }
    return res;
  });

  handle('lab:remove', (id) => {
    if (typeof id !== 'string') return { ok: false, error: '参数错误' };
    const res = library.remove(id);
    if (res.ok) {
      if (store.state.currentLabId === id) {
        reconcileCurrentLab();
        store.state.zoom = 1;
      }
      if (pruneFavorites()) registerFavoriteHotkeys();
      store.touch();
      broadcast();
    }
    return res;
  });

  handle('lab:openInBrowser', async () => {
    const lab = library.get(store.state.currentLabId);
    if (!lab) return { ok: false, error: '当前没有实验' };
    if (lab.sourceType === 'url') {
      try {
        await shell.openExternal(lab.url);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }
    const entry = library.entryPath(lab);
    if (!fs.existsSync(entry)) return { ok: false, error: '入口文件不存在' };
    try {
      await shell.openExternal(pathToFileURL(entry).href);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  handle('app:openLibraryDir', async () => {
    const err = await shell.openPath(library.dir);
    return { ok: !err, error: err || '' };
  });

  handle('app:savePng', async (dataUrl) => {
    if (!win || win.isDestroyed()) return { ok: false, error: '窗口不可用' };
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) return { ok: false, error: '图片数据无效' };
    const buf = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
    if (!buf.length) return { ok: false, error: '图片数据无效' };
    if (buf.length > 40 * 1024 * 1024) return { ok: false, error: '图片数据过大' };
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
    let res;
    try {
      res = await dialog.showSaveDialog(win, {
        title: '导出数学画板图片',
        defaultPath: path.join(app.getPath('documents'), `数学画板-${stamp}.png`),
        filters: [{ name: 'PNG 图片', extensions: ['png'] }],
      });
    } catch (err) {
      return { ok: false, error: `无法打开保存窗口：${err.message}` };
    }
    if (res.canceled || !res.filePath) return { canceled: true };
    let dest = res.filePath;
    if (path.extname(dest).toLowerCase() !== '.png') dest += '.png';
    try {
      fs.writeFileSync(dest, buf);
      return { ok: true, path: dest, name: path.basename(dest), bytes: buf.length };
    } catch (err) {
      return { ok: false, error: `无法保存图片：${err.message}` };
    }
  });

  handle('app:setBoardScenes', (json) => ({ ok: writeBoardScenesMirror(json) }));
  handle('app:getBoardScenes', () => ({ ok: true, data: readBoardScenesMirror() }));
  handle('app:saveSceneFile', async (payload) => {
    if (!win || win.isDestroyed()) return { ok: false, error: '窗口不可用' };
    const p = payload && typeof payload === 'object' ? payload : {};
    const name = String(p.name || '数学画板场景').replace(/[\\/:*?"<>|]/g, '_').trim().slice(0, 40) || '数学画板场景';
    if (typeof p.content !== 'string' || !p.content) return { ok: false, error: '场景内容为空' };
    if (p.content.length > 6 * 1024 * 1024) return { ok: false, error: '场景文件过大' };
    let res;
    try {
      res = await dialog.showSaveDialog(win, {
        title: '保存数学画板场景文件',
        defaultPath: path.join(app.getPath('documents'), `数学画板-${name}.json`),
        filters: [{ name: '数学画板场景', extensions: ['json'] }],
      });
    } catch (err) { return { ok: false, error: `无法打开保存窗口：${err.message}` }; }
    if (res.canceled || !res.filePath) return { canceled: true };
    let dest = res.filePath;
    if (path.extname(dest).toLowerCase() !== '.json') dest += '.json';
    try {
      fs.writeFileSync(dest, p.content, 'utf8');
      return { ok: true, path: dest, name: path.basename(dest) };
    } catch (err) { return { ok: false, error: `无法保存场景：${err.message}` }; }
  });
  handle('app:openSceneFile', async () => {
    if (!win || win.isDestroyed()) return { ok: false, error: '窗口不可用' };
    let res;
    try {
      res = await dialog.showOpenDialog(win, {
        title: '打开数学画板场景文件',
        properties: ['openFile'],
        filters: [{ name: '数学画板场景', extensions: ['json'] }],
      });
    } catch (err) { return { ok: false, error: `无法打开选择窗口：${err.message}` }; }
    if (res.canceled || !res.filePaths.length) return { canceled: true };
    try {
      const fp = res.filePaths[0];
      const st = fs.statSync(fp);
      if (!st.isFile() || st.size > 6 * 1024 * 1024) return { ok: false, error: '场景文件过大或不可读' };
      return { ok: true, content: fs.readFileSync(fp, 'utf8'), name: path.basename(fp) };
    } catch (err) { return { ok: false, error: `无法读取场景：${err.message}` }; }
  });

  handle('settings:setTopmost', (flag) => setTopmost(flag));
  handle('settings:setHotkey', (flag) => setHotkeyEnabled(!!flag));
  handle('settings:setAutoHide', (flag) => setAutoHide(flag));
  handle('settings:setAutoStart', (flag) => setAutoStart(flag));
  handle('settings:setTouchMode', (flag) => setTouchMode(flag));
  handle('settings:setLowMemory', (flag) => setLowMemory(flag));
  handle('settings:setLockPosition', (flag) => setLockPosition(flag));
  handle('settings:setSubject', (subject) => setSubject(subject));
  handle('settings:importPhet', () => importPhetMissing());

  on('app:quit', () => quitApp());
}

/* ------------------------------- lifecycle ------------------------------- */

function openExternalSafe(rawUrl) {
  try {
    const u = new URL(String(rawUrl));
    if (u.protocol === 'http:' || u.protocol === 'https:' || u.protocol === 'mailto:') {
      shell.openExternal(u.toString()).catch(() => {});
    }
  } catch (_) { /* ignore */ }
}

function setupSecurity() {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on('will-download', (event) => { event.preventDefault(); });
}

function createWindow() {
  ensureGeometry();
  const st = store.state;
  win = new BrowserWindow({
    ...iconOuter(st.iconPos),
    show: false,
    title: APP_NAME,
    icon: runtimeIconPath(),
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: st.topmost,
    hasShadow: false,
    acceptFirstMouse: true,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
      webviewTag: false,
      devTools: !app.isPackaged || process.argv.includes('--dev'),
    },
  });
  win.setMenuBarVisibility(false);
  ensureTopmost();

  win.webContents.on('will-attach-webview', (event) => event.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-frame-navigate', (details) => {
    const u = details.url || '';
    if (u === win.webContents.getURL()) return;
    if (!details.isMainFrame) {
      if (u.startsWith('lab://') || u === 'about:blank') return;
      // Only the currently selected online lab may load http(s) inside its sandboxed frame.
      if (/^https?:/i.test(u)) {
        const cur = library.get(store.state.currentLabId);
        if (cur && cur.sourceType === 'url') return;
      }
    }
    details.preventDefault();
    if (/^(https?:|mailto:)/i.test(u)) openExternalSafe(u);
  });

  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (isMainFrame) return;
    if (errorCode === -3) return; // ERR_ABORTED when switching labs / reloading
    const cur = library && library.get(store.state.currentLabId);
    if (!cur || cur.sourceType !== 'url') return;
    const url = String(validatedURL || '');
    if (url !== cur.url && !url.startsWith(`${cur.url}?`) && !url.startsWith(`${cur.url}#`)) return;
    if (win && !win.isDestroyed()) {
      win.webContents.send('lab:frame-fail', { labId: cur.id, url, code: errorCode, description: String(errorDescription || '') });
    }
  });

  win.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      collapsePanel();
    }
  });
  win.on('closed', () => {
    win = null;
    if (!isQuitting) app.quit();
  });
  win.on('blur', () => {
    stopDrag();
    if (win && !win.isDestroyed()) win.webContents.send('window:blurred');
  });
  win.on('focus', () => ensureTopmost());
  win.on('show', () => {
    ensureTopmost();
    syncPeekTimer();
    broadcast();
  });
  win.on('hide', () => {
    stopDrag();
    stopResize();
    clearPeek(false);
    syncPeekTimer();
    broadcast();
  });

  win.once('ready-to-show', () => {
    win.setBounds(iconOuter(store.state.iconPos));
    win.showInactive();
    peekHoldUntil = Date.now() + 800;
    syncPeekTimer();
    broadcast();
    // First launch: subject must be chosen before using the app, so open the panel straight away.
    if (!store.state.subject) {
      expandPanel();
    } else if (process.argv.includes('--open-panel') || process.env.LABFLOAT_OPEN_PANEL === '1') {
      expandPanel();
    }
  });

  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

function handleDisplayChange() {
  if (!win || win.isDestroyed()) return;
  stopDrag();
  stopResize();
  clearPeek(false);
  if (store.state.displayId != null && !displayById(store.state.displayId)) store.state.displayId = null;
  if (mode === 'icon') {
    const icon = clampIcon(store.state.iconPos, false);
    store.state.iconPos = icon;
    rememberDisplayAtPoint(icon.x + ICON / 2, icon.y + ICON / 2);
    win.setBounds(iconOuter(icon));
    peekHoldUntil = Date.now() + 500;
    syncPeekTimer();
  } else {
    const p = normalizePanel(store.state.panelBounds);
    store.state.panelBounds = p;
    store.state.iconPos = iconPosFromPanel(p);
    rememberDisplayAtRect(p);
    win.setBounds(panelOuter(p));
    ensureTopmost();
  }
  store.touch();
  broadcast();
}

function quitApp() {
  isQuitting = true;
  stopDrag();
  stopResize();
  if (peekTimer) {
    clearInterval(peekTimer);
    peekTimer = null;
  }
  if (store) {
    if (mode === 'panel' && win && !win.isDestroyed()) {
      store.state.iconPos = iconPosFromPanel(normalizePanel(store.state.panelBounds));
    }
    store.flush();
  }
  globalShortcut.unregisterAll();
  if (tray && !tray.isDestroyed()) {
    tray.destroy();
    tray = null;
  }
  app.quit();
}

function seedDemoIfNeeded() {
  if (store.state.seededDemo) return;
  const demoDir = resourcePath('demo-lab');
  if (!fs.existsSync(path.join(demoDir, 'index.html'))) {
    store.state.seededDemo = true;
    store.touch();
    return;
  }
  try {
    library.importDemo(demoDir);
    store.state.seededDemo = true;
    store.touch();
  } catch (err) {
    console.error('[LabFloat] Failed to seed demo lab:', err.message);
  }
}

/** Older builds seeded the math board into the library as a demo lab; it now lives beside the library as a built-in component. */
function pruneLegacyMathBoard() {
  if (!library) return;
  let removed = false;
  for (const lab of library.list()) {
    if (lab.sourceName !== '内置数学画板') continue;
    const res = library.remove(lab.id);
    if (res && res.ok) removed = true;
    else console.error('[LabFloat] Failed to remove legacy math board lab:', res && res.error);
  }
  if (!removed) return;
  pruneFavorites();
  reconcileCurrentLab();
  store.touch();
}

async function init() {
  store = new Store(path.join(DATA_DIR, 'state.json'), defaults(), sanitizeState);
  library = new Library(path.join(DATA_DIR, 'library'));
  phetCatalog = loadPhetCatalog();
  if (phetCatalog) library.syncPhetKeywords(phetCatalog.simulations);
  seedDemoIfNeeded();
  pruneLegacyMathBoard();
  // Upgrade / preset-state path: a chosen subject whose built-ins were never imported yet.
  if (store.state.subject && !store.state.phetImportedSubjects.includes(store.state.subject)) {
    if (phetCatalog) {
      const added = importPhetForSubject(store.state.subject);
      store.state.phetImportedSubjects.push(store.state.subject);
      store.touch();
      console.log(`[LabFloat] Imported ${added.length} built-in PhET labs for subject ${store.state.subject}`);
    }
  }
  reconcileCurrentLab();
  pruneFavorites();

  syncAutoStartOnLaunch();

  registerLabProtocol();
  setupSecurity();
  setupIpc();
  createWindow();
  createTray();
  registerHotkey();
  syncPeekTimer();

  screen.on('display-metrics-changed', () => setTimeout(handleDisplayChange, 80));
  screen.on('display-added', () => setTimeout(handleDisplayChange, 80));
  screen.on('display-removed', () => setTimeout(handleDisplayChange, 80));
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'lab',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      codeCache: true,
    },
  },
]);

function bootstrap() {
  app.on('second-instance', () => {
    if (app.isReady()) showAndExpand();
  });

  app.whenReady().then(init).catch((err) => {
    console.error('[LabFloat] Fatal init error:', err);
    dialog.showErrorBox('LabFloat 启动失败', String((err && err.stack) || err));
    app.quit();
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    if (isQuitting) app.quit();
  });
}

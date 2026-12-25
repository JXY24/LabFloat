'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);
const send = (channel, ...args) => ipcRenderer.send(channel, ...args);

contextBridge.exposeInMainWorld('labfloat', {
  getSnapshot: () => invoke('app:getSnapshot'),

  expand: () => invoke('window:expand'),
  collapse: () => invoke('window:collapse'),
  // Mouse drag/resize is driven by main-process cursor polling; touch/pen sends explicit coordinates.
  dragStart: (kind, offset, pointerType) => send('drag:start', kind, offset, pointerType),
  dragMove: (point) => send('drag:move', point),
  dragEnd: () => send('drag:end'),
  resizeStart: (edge, pointerType, origin) => send('resize:start', edge, pointerType, origin),
  resizeMove: (point) => send('resize:move', point),
  resizeEnd: () => send('resize:end'),
  setPreset: (id) => invoke('window:setPreset', id),
  moveToDisplay: (which) => invoke('window:moveToDisplay', which),
  raiseWindow: () => invoke('window:raise'),
  setOpacity: (patch) => send('window:setOpacity', patch),
  setZoom: (value) => invoke('window:setZoom', value),
  stepZoom: (delta) => invoke('window:stepZoom', delta),

  openLab: (id) => invoke('lab:open', id),
  openMathBoard: () => invoke('board:open'),
  checkMathBoard: () => invoke('board:check'),
  checkLab: (id) => invoke('lab:check', id),
  reloadLab: () => invoke('lab:reload'),
  importDialog: (kind) => invoke('lab:importDialog', kind),
  importPaths: (paths, options) => invoke('lab:importPaths', paths, options),
  importFolderOfHtml: (filePath) => invoke('lab:importFolderOfHtml', filePath),
  addUrlLab: (url, name) => invoke('lab:addUrl', { url, name }),
  exportPack: () => invoke('lab:exportPack'),
  cachePhet: (id, force) => invoke('lab:cachePhet', id, force),
  toggleFavorite: (id) => invoke('lab:toggleFavorite', id),
  exportBackup: () => invoke('backup:export'),
  importBackup: () => invoke('backup:import'),
  renameLab: (id, name) => invoke('lab:rename', { id, name }),
  removeLab: (id) => invoke('lab:remove', id),
  openInBrowser: () => invoke('lab:openInBrowser'),

  openLibraryDir: () => invoke('app:openLibraryDir'),
  savePng: (dataUrl) => invoke('app:savePng', dataUrl),
  setBoardScenes: (json) => invoke('app:setBoardScenes', json),
  getBoardScenes: () => invoke('app:getBoardScenes'),
  saveSceneFile: (payload) => invoke('app:saveSceneFile', payload),
  openSceneFile: () => invoke('app:openSceneFile'),
  onBoardScenesRestored: (callback) => {
    const listener = (_event, json) => callback(json);
    ipcRenderer.on('board:scenes-restored', listener);
    return () => ipcRenderer.removeListener('board:scenes-restored', listener);
  },
  setTopmost: (flag) => invoke('settings:setTopmost', flag),
  setHotkeyEnabled: (flag) => invoke('settings:setHotkey', flag),
  setAutoHide: (flag) => invoke('settings:setAutoHide', flag),
  setAutoStart: (flag) => invoke('settings:setAutoStart', flag),
  setTouchMode: (flag) => invoke('settings:setTouchMode', flag),
  setLowMemory: (flag) => invoke('settings:setLowMemory', flag),
  setLockPosition: (flag) => invoke('settings:setLockPosition', flag),
  setSubject: (subject) => invoke('settings:setSubject', subject),
  importPhet: () => invoke('settings:importPhet'),
  quit: () => send('app:quit'),

  getPathForFile: (file) => {
    try {
      if (webUtils && typeof webUtils.getPathForFile === 'function') {
        return webUtils.getPathForFile(file);
      }
    } catch (_) { /* ignore */ }
    return '';
  },

  onSnapshot: (callback) => {
    const listener = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('state:sync', listener);
    return () => ipcRenderer.removeListener('state:sync', listener);
  },

  onBlur: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('window:blurred', listener);
    return () => ipcRenderer.removeListener('window:blurred', listener);
  },

  onFrameFail: (callback) => {
    const listener = (_event, info) => callback(info);
    ipcRenderer.on('lab:frame-fail', listener);
    return () => ipcRenderer.removeListener('lab:frame-fail', listener);
  },
});

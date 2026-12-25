'use strict';

(() => {
  const api = window.labfloat;
  const PAD = 10;
  const SOURCE_LABEL = { file: 'HTML', folder: '文件夹', zip: 'ZIP', demo: '示例', pack: '实验包', url: '在线' };
  const SUBJECTS = [
    { key: 'physics', label: '物理', glyph: '物', tint: ['#E8F1FF', '#0A66D8'] },
    { key: 'chemistry', label: '化学', glyph: '化', tint: ['#FFF3E3', '#B25E00'] },
    { key: 'biology', label: '生物', glyph: '生', tint: ['#E9F8EC', '#1B8A3A'] },
    { key: 'math-and-statistics', label: '数学', glyph: '数', tint: ['#EEEBFF', '#5847C8'] },
    { key: 'earth-and-space', label: '地球科学', glyph: '地', tint: ['#E6F7F8', '#0B7A8A'] },
  ];
  const SUBJECT_MAP = Object.fromEntries(SUBJECTS.map((item) => [item.key, item]));
  const TINTS = [
    ['#EAF2FF', '#2F6BFF'],
    ['#E7F6F2', '#0E8F7E'],
    ['#FFF2E3', '#C56A14'],
    ['#F0ECFF', '#6552D9'],
    ['#FFECEF', '#C94058'],
    ['#EDF1F6', '#4B6178'],
  ];
  const ICON = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.3 4.3L19 7"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m13.8 7.2 3 3"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 7h15"/><path d="M9.5 7V4.8h5V7"/><path d="m6.5 7 .8 12.2h9.4L17.5 7"/><path d="M10.2 11v4.5M13.8 11v4.5"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>',
    flask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6"/><path d="M10 3v6.2L5.6 17a2 2 0 0 0 1.8 3h9.2a2 2 0 0 0 1.8-3L14 9.2V3"/><path d="M7.2 15h9.6"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 4 2.5 5 5.5.8-4 3.9.9 5.5L12 16.6 7.1 19.2 8 13.7 4 9.8l5.5-.8L12 4Z"/></svg>',
    starFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="m12 4 2.5 5 5.5.8-4 3.9.9 5.5L12 16.6 7.1 19.2 8 13.7 4 9.8l5.5-.8L12 4Z"/></svg>',
  };
  const POP_TRIGGERS = { popSize: 'btnSize', popOpacity: 'btnOpacity', popMore: 'btnMore', popSwitch: 'btnLabSwitch' };

  const state = {
    snap: null,
    popover: null,
    drawerOpen: false,
    modal: null,
    labsSig: '',
    searchQuery: '',
    importing: false,
    drag: null,
    resize: null,
    loadSeq: 0,
    loadedLabId: null,
    loadedReloadTick: null,
    pendingLoad: false,
    loadingTimer: null,
    dismissedNotices: new Set(),
    subjectFilter: 'all',
    subjectInitDone: false,
    displaysSig: '',
  };

  let dom = {};
  let toastTimer = null;
  let toastGen = 0;
  let drawerHideTimer = null;
  let dragDepth = 0;
  let opacityTimer = null;
  let pendingOpacity = null;

  /* ------------------------------- small utils ------------------------------ */

  function $(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function svgIcon(name) {
    const holder = document.createElement('span');
    holder.innerHTML = ICON[name];
    return holder.firstElementChild;
  }

  function formatSize(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    const mb = n / (1024 * 1024);
    return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  }

  function tintFor(lab) {
    const src = String(lab.id || lab.name || '');
    let sum = 0;
    for (let i = 0; i < src.length; i += 1) sum = (sum * 33 + src.charCodeAt(i)) >>> 0;
    return TINTS[sum % TINTS.length];
  }

  function firstChar(name) {
    const chars = Array.from(String(name || '').trim());
    return chars.length ? chars[0].toUpperCase() : '?';
  }

  /** Primary subject for display: inside a subject filter, a matching cross-listed sim shows that subject. */
  function displaySubject(lab) {
    if (lab.builtin !== 'phet') return null;
    const filter = state.subjectFilter;
    if (filter !== 'all' && (lab.subject === filter || (lab.subjects || []).includes(filter)) && SUBJECT_MAP[filter]) {
      return SUBJECT_MAP[filter];
    }
    return SUBJECT_MAP[lab.subject] || null;
  }

  function makeTile(lab) {
    const subject = displaySubject(lab);
    const tint = subject ? subject.tint : tintFor(lab);
    const tile = el('span', 'lab-tile' + (subject ? ' is-subject' : ''), subject ? subject.glyph : firstChar(lab.name));
    tile.style.setProperty('--tint-bg', tint[0]);
    tile.style.setProperty('--tint-fg', tint[1]);
    if (subject) tile.title = `${subject.label} · PhET`;
    return tile;
  }

  function findLab(id) {
    if (!state.snap) return null;
    return state.snap.labs.find((lab) => lab.id === id) || null;
  }

  /** Math board is a built-in component beside the library (math subject only), never a library lab. */
  function mathBoardReady(s) {
    return !!(s && s.subject === 'math-and-statistics' && s.mathBoardAvailable);
  }

  function boardActive(s) {
    return !!(s && s.component === 'math-board' && mathBoardReady(s));
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /* --------------------------------- toasts --------------------------------- */

  function showToast(message, type, duration) {
    // Latest feedback wins: never let a stale hint or an older error delay what just happened.
    toastGen += 1;
    clearTimeout(toastTimer);
    dom.toast.textContent = message;
    dom.toast.dataset.type = type || 'info';
    dom.toast.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      dom.toast.classList.remove('is-visible');
    }, duration || 3200);
  }

  function clearToastQueue() {
    toastGen += 1;
    clearTimeout(toastTimer);
    if (dom.toast) dom.toast.classList.remove('is-visible');
  }

  /* -------------------------------- popovers -------------------------------- */

  function openPopover(id) {
    if (!POP_TRIGGERS[id] || !dom[id]) return;
    closePopovers();
    const pop = dom[id];
    const trigger = dom[POP_TRIGGERS[id]];
    pop.hidden = false;
    const pr = dom.panel.getBoundingClientRect();
    const tr = trigger.getBoundingClientRect();
    const pw = pop.offsetWidth;
    const ph = pop.offsetHeight;
    let left;
    if (id === 'popSwitch') left = tr.left - pr.left;
    else if (id === 'popMore') left = tr.left - pr.left - 4;
    else left = tr.right - pr.left - pw;
    left = clamp(left, 8, Math.max(8, pr.width - pw - 8));
    let top = Math.max(54, Math.round(tr.bottom - pr.top + 8));
    if (top + ph > pr.height - 6) top = Math.max(54, pr.height - ph - 6);
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${top}px`;
    pop.dataset.open = 'true';
    state.popover = id;
    trigger.classList.add('is-active');
    trigger.setAttribute('aria-expanded', 'true');
  }

  function closePopovers(restoreFocus) {
    if (!state.popover) return;
    const id = state.popover;
    state.popover = null;
    const pop = dom[id];
    if (pop) {
      pop.hidden = true;
      delete pop.dataset.open;
    }
    const trigger = dom[POP_TRIGGERS[id]];
    if (trigger) {
      trigger.classList.remove('is-active');
      trigger.setAttribute('aria-expanded', 'false');
      if (restoreFocus && dom.panel.contains(trigger) && state.snap && state.snap.mode === 'panel') {
        try { trigger.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
      }
    }
  }

  function togglePopover(id) {
    if (state.popover === id) closePopovers();
    else openPopover(id);
  }

  /* --------------------------------- drawer --------------------------------- */

  function openDrawer() {
    if (state.drawerOpen) return;
    clearTimeout(drawerHideTimer);
    closePopovers();
    clearToastQueue();
    state.drawerOpen = true;
    dom.panel.classList.add('drawer-open');
    dom.drawer.hidden = false;
    dom.drawerScrim.hidden = false;
    void dom.drawer.offsetWidth;
    dom.drawer.classList.add('is-open');
    dom.drawerScrim.classList.add('is-open');
    dom.drawer.setAttribute('aria-hidden', 'false');
    dom.btnLibrary.classList.add('is-active');
    dom.btnLibrary.setAttribute('aria-expanded', 'true');
    renderSubjectBar(state.snap);
    renderLabList();
    setTimeout(() => {
      if (state.drawerOpen) {
        try { dom.searchInput.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
      }
    }, 90);
  }

  function closeDrawer(opts) {
    const restoreFocus = !!(opts && opts.restoreFocus);
    if (!state.drawerOpen) return;
    state.drawerOpen = false;
    dom.panel.classList.remove('drawer-open');
    dom.drawer.classList.remove('is-open');
    dom.drawerScrim.classList.remove('is-open');
    dom.drawer.setAttribute('aria-hidden', 'true');
    dom.btnLibrary.classList.remove('is-active');
    dom.btnLibrary.setAttribute('aria-expanded', 'false');
    clearTimeout(drawerHideTimer);
    drawerHideTimer = setTimeout(() => {
      if (!state.drawerOpen) {
        dom.drawer.hidden = true;
        dom.drawerScrim.hidden = true;
      }
    }, 240);
    if (restoreFocus) {
      try { dom.btnLibrary.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
    }
  }

  function renderSubjectBar(s) {
    const wrap = dom.subjectBar;
    if (!wrap) return;
    wrap.textContent = '';
    if (!s) { wrap.hidden = true; return; }
    const phetLabs = s.labs.filter((lab) => lab.builtin === 'phet');
    if (!phetLabs.length) { wrap.hidden = true; return; }
    const imported = Array.isArray(s.phetImportedSubjects) ? s.phetImportedSubjects : [];
    const chips = [{ key: 'all', label: '全部内置', count: phetLabs.length }];
    for (const sub of SUBJECTS) {
      if (!imported.includes(sub.key)) continue;
      const count = phetLabs.filter((lab) => lab.subject === sub.key || (lab.subjects || []).includes(sub.key)).length;
      if (count > 0) chips.push({ key: sub.key, label: sub.label, count });
    }
    if (state.subjectFilter !== 'all' && !chips.some((c) => c.key === state.subjectFilter)) state.subjectFilter = 'all';
    wrap.hidden = false;
    for (const chip of chips) {
      const btn = el('button', 'subject-chip' + (state.subjectFilter === chip.key ? ' is-active' : ''));
      btn.type = 'button';
      btn.dataset.subject = chip.key;
      btn.setAttribute('aria-pressed', state.subjectFilter === chip.key ? 'true' : 'false');
      btn.appendChild(el('span', null, chip.label));
      btn.appendChild(el('span', 'subject-chip-count', String(chip.count)));
      btn.addEventListener('click', () => {
        if (state.subjectFilter === chip.key) return;
        state.subjectFilter = chip.key;
        renderSubjectBar(state.snap);
        renderLabList();
      });
      wrap.appendChild(btn);
    }
  }

  function labItemNode(lab, s) {
    const item = el('div', 'lab-item' + (lab.id === s.currentLabId ? ' is-current' : ''));
    item.dataset.id = lab.id;
    item.setAttribute('role', 'listitem');
    item.tabIndex = 0;
    item.appendChild(makeTile(lab));

    const info = el('div', 'lab-info');
    const name = el('span', 'lab-name', lab.name);
    name.title = lab.name;
    info.appendChild(name);

    const meta = el('span', 'lab-meta');
    if (lab.sourceType === 'url') {
      if (lab.builtin === 'phet') {
        const sub = displaySubject(lab);
        const labels = (lab.subjects || []).map((k) => (SUBJECT_MAP[k] ? SUBJECT_MAP[k].label : k));
        meta.appendChild(document.createTextNode(`PhET 内置 · ${sub ? sub.label : '在线'}`));
        meta.appendChild(el('span', lab.cached ? 'ok' : 'dim', lab.cached ? ' · 离线可用' : ' · 联网'));
        meta.title = `PhET 互动模拟（${labels.join('、')}）· ${lab.cached ? '已保存离线副本，断网可用' : '首次联网打开后会自动缓存离线副本'}`;
      } else {
        meta.appendChild(document.createTextNode(`在线 · ${lab.host || '网址'}`));
        meta.title = lab.url || '在线实验';
      }
    } else {
      const srcLabel = SOURCE_LABEL[lab.sourceType] || 'HTML';
      meta.appendChild(document.createTextNode(`${srcLabel} · ${formatSize(lab.sizeBytes)}`));
      const w = lab.warnings || {};
      if (w.externalCount > 0) {
        const warn = el('span', 'warn', ` · 含外链 ${w.externalCount}`);
        warn.title = w.externalHosts && w.externalHosts.length ? `外链来源：${w.externalHosts.join('、')}` : '包含外部网络资源';
        meta.appendChild(warn);
      } else if (w.relativeAssets) {
        const warn = el('span', 'warn', ' · 含相对资源');
        warn.title = '检测到相对路径资源，若显示缺失请改用“导入文件夹”';
        meta.appendChild(warn);
      }
    }
    info.appendChild(meta);
    item.appendChild(info);

    const actions = el('div', 'lab-actions');
    const fav = !!(s.favorites || []).includes(lab.id);
    const favBtn = el('button', 'mini-btn fav' + (fav ? ' is-active' : ''));
    favBtn.type = 'button';
    favBtn.dataset.action = 'favorite';
    favBtn.title = fav ? '移出课堂清单' : '加入课堂清单（收藏）';
    favBtn.setAttribute('aria-label', `${fav ? '移出' : '加入'}课堂清单：${lab.name}`);
    favBtn.setAttribute('aria-pressed', fav ? 'true' : 'false');
    favBtn.appendChild(svgIcon(fav ? 'starFill' : 'star'));
    const renameBtn = el('button', 'mini-btn');
    renameBtn.type = 'button';
    renameBtn.dataset.action = 'rename';
    renameBtn.title = '重命名';
    renameBtn.setAttribute('aria-label', `重命名 ${lab.name}`);
    renameBtn.appendChild(svgIcon('pencil'));
    const removeBtn = el('button', 'mini-btn danger');
    removeBtn.type = 'button';
    removeBtn.dataset.action = 'remove';
    removeBtn.title = '移除';
    removeBtn.setAttribute('aria-label', `移除 ${lab.name}`);
    removeBtn.appendChild(svgIcon('trash'));
    actions.appendChild(favBtn);
    actions.appendChild(renameBtn);
    actions.appendChild(removeBtn);
    item.appendChild(actions);
    return item;
  }

  function groupHeader(key, label, countText) {
    const header = el('div', 'lab-group');
    header.dataset.subject = key;
    header.appendChild(el('span', 'lab-group-name', label));
    header.appendChild(el('span', 'lab-group-count', countText));
    return header;
  }

  function labSearchText(lab) {
    const subjects = [lab.subject].concat(lab.subjects || []).map((k) => (SUBJECT_MAP[k] ? SUBJECT_MAP[k].label : ''));
    return `${lab.name} ${(lab.keywords || []).join(' ')} ${subjects.join(' ')}`.toLowerCase();
  }

  function renderLabList() {
    const s = state.snap;
    if (!s) return;
    const query = state.searchQuery.toLowerCase();
    const labs = s.labs;
    const phetLabs = labs.filter((lab) => lab.builtin === 'phet');
    const localLabs = labs.filter((lab) => lab.builtin !== 'phet');
    const matches = (lab) => !query || labSearchText(lab).includes(query);
    const favIds = (s.favorites || []).filter((id) => labs.some((lab) => lab.id === id));
    const favSet = new Set(favIds);
    const visibleFavs = favIds.map((id) => labs.find((lab) => lab.id === id)).filter(Boolean).filter(matches);
    const visibleLocals = localLabs.filter(matches).filter((lab) => !favSet.has(lab.id));
    const inScope = phetLabs.filter((lab) => state.subjectFilter === 'all' || lab.subject === state.subjectFilter || (lab.subjects || []).includes(state.subjectFilter));
    const visiblePhet = inScope.filter(matches).filter((lab) => !favSet.has(lab.id)).slice().sort((a, b) => (a.phetOrder || 0) - (b.phetOrder || 0));
    const totalVisible = visibleFavs.length + visibleLocals.length + visiblePhet.length;
    const narrowed = !!query || (state.subjectFilter !== 'all' && totalVisible !== labs.length);
    dom.labCount.textContent = narrowed ? `${totalVisible} / ${labs.length}` : `${labs.length} 个`;
    dom.labList.textContent = '';

    if (!labs.length) {
      const empty = el('div', 'drawer-empty');
      empty.appendChild(svgIcon('flask'));
      empty.appendChild(el('strong', null, '还没有导入实验'));
      empty.appendChild(el('span', null, '支持单个 HTML、文件夹和 ZIP 压缩包，导入后仅保存在本机。'));
      const btn = el('button', 'btn primary sm', '导入 HTML 文件');
      btn.type = 'button';
      btn.addEventListener('click', () => startImport('file'));
      empty.appendChild(btn);
      dom.labList.appendChild(empty);
      return;
    }

    if (!totalVisible) {
      const empty = el('div', 'drawer-empty');
      empty.appendChild(el('strong', null, '没有匹配的实验'));
      empty.appendChild(el('span', null, '换个关键词试试，或清空搜索查看全部实验。'));
      const btn = el('button', 'btn sm', '清空搜索');
      btn.type = 'button';
      btn.addEventListener('click', () => {
        state.searchQuery = '';
        state.subjectFilter = 'all';
        dom.searchInput.value = '';
        renderSubjectBar(state.snap);
        renderLabList();
        dom.searchInput.focus();
      });
      empty.appendChild(btn);
      dom.labList.appendChild(empty);
      return;
    }

    if (visibleFavs.length) {
      dom.labList.appendChild(groupHeader('favorites', '课堂清单', `${visibleFavs.length}/${favIds.length} · Alt+Shift+1~${favIds.length}`));
      for (const lab of visibleFavs) dom.labList.appendChild(labItemNode(lab, s));
    }
    for (const lab of visibleLocals) dom.labList.appendChild(labItemNode(lab, s));

    if (visiblePhet.length) {
      if (state.subjectFilter === 'all') {
        for (const sub of SUBJECTS) {
          const group = visiblePhet.filter((lab) => lab.subject === sub.key);
          if (!group.length) continue;
          dom.labList.appendChild(groupHeader(sub.key, sub.label, `${group.length} 个内置`));
          for (const lab of group) dom.labList.appendChild(labItemNode(lab, s));
        }
      } else {
        const sub = SUBJECT_MAP[state.subjectFilter];
        dom.labList.appendChild(groupHeader(state.subjectFilter, `PhET · ${sub ? sub.label : state.subjectFilter}`, `${visiblePhet.length} 个内置`));
        for (const lab of visiblePhet) dom.labList.appendChild(labItemNode(lab, s));
      }
    }
  }

  function renderSwitchList() {
    const s = state.snap;
    if (!s) return;
    dom.switchList.textContent = '';
    if (mathBoardReady(s)) {
      const boardOn = boardActive(s);
      const item = el('button', 'switch-item switch-board' + (boardOn ? ' is-current' : ''));
      item.type = 'button';
      item.dataset.id = '__math-board';
      item.title = '数学画板：数学学科内置组件（与实验库同级）';
      const tile = el('span', 'lab-tile is-subject', '数');
      tile.style.setProperty('--tint-bg', '#EEEBFF');
      tile.style.setProperty('--tint-fg', '#5847C8');
      item.appendChild(tile);
      item.appendChild(el('span', 'nm', '数学画板'));
      item.appendChild(el('span', 'switch-tag', '组件'));
      const ck = svgIcon('check');
      ck.classList.add('ck');
      item.appendChild(ck);
      item.addEventListener('click', () => selectMathBoard());
      dom.switchList.appendChild(item);
      dom.switchList.appendChild(el('div', 'switch-sep'));
    }
    if (!s.labs.length) {
      const empty = el('div', 'switch-empty');
      empty.appendChild(document.createTextNode('实验库还是空的，导入一个 HTML 实验开始使用。'));
      empty.appendChild(document.createElement('br'));
      const btn = el('button', 'btn primary sm', '导入 HTML 文件');
      btn.type = 'button';
      btn.addEventListener('click', () => startImport('file'));
      empty.appendChild(btn);
      dom.switchList.appendChild(empty);
      return;
    }
    for (const lab of s.labs) {
      const isCur = !boardActive(s) && lab.id === s.currentLabId;
      const item = el('button', 'switch-item' + (isCur ? ' is-current' : ''));
      item.type = 'button';
      item.dataset.id = lab.id;
      item.appendChild(makeTile(lab));
      const nm = el('span', 'nm', lab.name);
      nm.title = lab.name;
      item.appendChild(nm);
      item.appendChild(svgIcon('check'));
      item.lastElementChild.classList.add('ck');
      item.addEventListener('click', () => selectLab(lab.id));
      dom.switchList.appendChild(item);
    }
  }

  function labsSignature(s) {
    return JSON.stringify([
      s.currentLabId,
      s.component,
      s.mathBoardAvailable,
      state.searchQuery,
      state.subjectFilter,
      s.subject,
      s.phetImportedSubjects,
      s.favorites,
      s.labs.map((l) => [
        l.id, l.name, l.sourceType, l.sizeBytes, l.importedAt, l.url, l.host, l.warnings && l.warnings.externalCount,
        l.warnings && l.warnings.relativeAssets, l.builtin, l.subject, l.subjects, l.phetOrder, l.cached,
      ]),
    ]);
  }

  function renderLabs() {
    renderSubjectBar(state.snap);
    renderLabList();
    renderSwitchList();
  }

  async function selectLab(id) {
    closePopovers();
    const res = await api.openLab(id);
    if (res && res.ok) closeDrawer();
    else showToast((res && res.error) || '无法打开实验', 'error', 3600);
  }

  async function selectMathBoard() {
    closePopovers();
    let res;
    try { res = await api.openMathBoard(); } catch (err) { res = { ok: false, error: '无法打开数学画板' }; }
    if (res && res.ok) closeDrawer();
    else showToast((res && res.error) || '无法打开数学画板', 'error', 3600);
  }

  async function toggleFavorite(lab) {
    let res;
    try {
      res = await api.toggleFavorite(lab.id);
    } catch (err) {
      res = { ok: false, error: '无法修改课堂清单' };
    }
    if (!res || !res.ok) {
      showToast((res && res.error) || '无法修改课堂清单', 'error', 3600);
      return;
    }
    if (res.favorite) {
      const index = (res.favorites || []).indexOf(lab.id) + 1;
      showToast(`已加入课堂清单，快捷键 Alt+Shift+${index} 可随时切换`, 'success', 3200);
    } else {
      showToast('已移出课堂清单', 'info', 2200);
    }
  }

  /* -------------------------------- popover UI ------------------------------- */

  function renderSizeList() {
    const s = state.snap;
    if (!s) return;
    dom.sizeList.textContent = '';
    for (const p of s.presets) {
      const active = p.id === s.presetId;
      const btn = el('button', 'size-item' + (active ? ' is-active' : ''));
      btn.type = 'button';
      btn.dataset.preset = p.id;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      const glyph = el('span', 'size-glyph');
      const box = el('i');
      const scale = Math.min(28 / p.width, 22 / p.height);
      box.style.width = `${Math.max(11, Math.round(p.width * scale))}px`;
      box.style.height = `${Math.max(8, Math.round(p.height * scale))}px`;
      glyph.appendChild(box);
      const info = el('span', 'size-info');
      info.appendChild(el('span', 'size-name', p.name));
      info.appendChild(el('span', 'size-hint', p.hint));
      const dims = el('span', 'size-dims');
      dims.appendChild(document.createTextNode(`${p.width}×${p.height}`));
      dims.appendChild(svgIcon('check'));
      btn.append(glyph, info, dims);
      btn.addEventListener('click', () => {
        closePopovers();
        api.setPreset(p.id);
      });
      dom.sizeList.appendChild(btn);
    }
    const activePreset = s.presets.find((p) => p.id === s.presetId);
    const clamped = !!(activePreset && s.mode === 'panel' && (activePreset.width !== s.panelBounds.width || activePreset.height !== s.panelBounds.height));
    dom.sizeFitNote.hidden = !clamped;
    dom.sizeDefaultNote.hidden = clamped;
    if (clamped) {
      dom.sizeFitNote.textContent = `当前屏幕较小，已将「${activePreset.name}」等比适配为 ${s.panelBounds.width}×${s.panelBounds.height}。`;
    }
  }

  function updateOpacityUI() {
    const s = state.snap;
    if (!s) return;
    const iconPct = Math.round(s.iconOpacity * 100);
    const panelPct = Math.round(s.panelOpacity * 100);
    if (document.activeElement !== dom.iconOpacity) {
      dom.iconOpacity.value = String(iconPct);
      dom.iconOpacityVal.textContent = `${iconPct}%`;
    }
    if (document.activeElement !== dom.panelOpacity) {
      dom.panelOpacity.value = String(panelPct);
      dom.panelOpacityVal.textContent = `${panelPct}%`;
    }
  }

  function onOpacityInput() {
    const iconPct = Number(dom.iconOpacity.value);
    const panelPct = Number(dom.panelOpacity.value);
    dom.iconOpacityVal.textContent = `${iconPct}%`;
    dom.panelOpacityVal.textContent = `${panelPct}%`;
    document.documentElement.style.setProperty('--icon-idle', String(iconPct / 100));
    document.documentElement.style.setProperty('--panel-alpha', String(panelPct / 100));
    pendingOpacity = { iconOpacity: iconPct / 100, panelOpacity: panelPct / 100 };
    clearTimeout(opacityTimer);
    opacityTimer = setTimeout(() => {
      if (pendingOpacity) {
        api.setOpacity(pendingOpacity);
        pendingOpacity = null;
      }
    }, 45);
  }

  function updateMoreUI() {
    const s = state.snap;
    if (!s) return;
    const board = boardActive(s);
    const cur = s.currentLab;
    const hasLab = !!cur;
    const hasView = hasLab || board;
    dom.zoomRow.classList.toggle('is-disabled', !hasView);
    const pct = Math.round(s.zoom * 100);
    dom.zoomValue.textContent = `${pct}%`;
    dom.zoomOut.disabled = !hasView || s.zoom <= s.zoomLimits.min + 0.001;
    dom.zoomIn.disabled = !hasView || s.zoom >= s.zoomLimits.max - 0.001;
    dom.miReload.disabled = !hasView;
    if (dom.miReloadLabel) dom.miReloadLabel.textContent = board ? '重新加载数学画板' : '重新加载实验';
    if (dom.menuCurrentLabel) dom.menuCurrentLabel.textContent = board ? '当前组件' : '当前实验';
    dom.miBrowser.disabled = !hasLab || board;
    dom.miBrowser.hidden = board;
    dom.toggleTopmost.checked = !!s.topmost;
    dom.toggleHotkey.checked = !!s.hotkeyEnabled;
    dom.hotkeyKbd.textContent = s.hotkey;
    dom.hotkeyNote.hidden = !(s.hotkeyEnabled && !s.hotkeyRegistered);
    dom.miExport.disabled = !hasLab || board;
    dom.miExport.hidden = board;
    dom.toggleAutoHide.checked = !!s.autoHide;
    dom.toggleAutoStart.checked = !!s.autoStart;
    const autoStartOk = !!s.autoStartSupported;
    dom.toggleAutoStart.disabled = !autoStartOk;
    dom.autoStartRow.classList.toggle('is-disabled', !autoStartOk);
    dom.autoStartNote.hidden = autoStartOk;
    const subMeta = SUBJECT_MAP[s.subject];
    dom.miSubjectLabel.textContent = subMeta ? subMeta.label : '未选择';
    dom.miImportPhetLabel.textContent = subMeta ? `补全「${subMeta.label}」PhET 内置实验` : '补全内置 PhET 在线实验';
    dom.miImportPhet.disabled = !s.subject;
    dom.toggleTouch.checked = !!s.touchMode;
    dom.toggleLock.checked = !!s.lockPosition;
    dom.toggleLowMemory.checked = !!s.lowMemory;
    const isPhetCur = !board && !!(cur && cur.builtin === 'phet');
    dom.miCachePhet.hidden = !isPhetCur;
    dom.miCachePhet.disabled = !isPhetCur;
    dom.miCachePhetLabel.textContent = isPhetCur && cur.cached ? '更新 PhET 离线副本（已缓存，离线可用）' : '下载 PhET 离线副本（离线可用）';
    renderDisplayBar(s);
  }

  function renderDisplayBar(s) {
    if (!dom.displaySection || !dom.displayBar) return;
    const displays = Array.isArray(s.displays) ? s.displays : [];
    const show = displays.length > 1;
    dom.displaySection.hidden = !show;
    if (!show) {
      dom.displayBar.textContent = '';
      state.displaysSig = '';
      return;
    }
    const sig = displays.map((d) => `${d.id}:${d.width}x${d.height}`).join(',') + `|${s.displayId}`;
    if (sig === state.displaysSig) return;
    state.displaysSig = sig;
    dom.displayBar.textContent = '';
    const addChip = (key, label, active, title) => {
      const btn = el('button', 'display-chip' + (active ? ' is-active' : ''));
      btn.type = 'button';
      btn.textContent = label;
      btn.dataset.display = String(key);
      btn.title = title || label;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.addEventListener('click', async () => {
        closePopovers();
        let res;
        try { res = await api.moveToDisplay(key); } catch (err) { res = { ok: false, error: '移动失败' }; }
        if (!res || !res.ok) showToast((res && res.error) || '无法移动到该屏幕', 'error', 3600);
        else showToast(key === 'mouse' ? '已把悬浮窗移到鼠标所在屏幕' : `已把悬浮窗移到${label}`, 'success', 2400);
      });
      dom.displayBar.appendChild(btn);
    };
    for (const d of displays) {
      addChip(d.id, d.label, s.displayId === d.id, `${d.label} · ${d.width}×${d.height}`);
    }
    addChip('mouse', '鼠标所在屏', false, '把悬浮球/悬浮窗移动到鼠标当前所在的屏幕（也可用于召回跑丢的窗口）');
  }

  /* ---------------------------------- frame --------------------------------- */

  function attachFrameLoad(frame) {
    frame.addEventListener('load', () => {
      if (!state.pendingLoad || frame !== dom.frame) return;
      state.pendingLoad = false;
      clearTimeout(state.loadingTimer);
      state.loadingTimer = null;
      dom.loadingLayer.hidden = true;
      dom.errorState.hidden = true;
      dom.frame.classList.add('is-ready');
      applyFrameLayout();
    });
  }

  function recreateFrame() {
    const old = dom.frame;
    const fresh = document.createElement('iframe');
    fresh.id = 'labFrame';
    fresh.className = 'lab-frame';
    fresh.title = '当前虚拟实验室';
    fresh.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups');
    fresh.setAttribute('referrerpolicy', 'no-referrer');
    attachFrameLoad(fresh);
    old.replaceWith(fresh);
    dom.frame = fresh;
  }

  function applyFrameLayout() {
    if (!dom.frame || !dom.frameWrap || !state.snap) return;
    const w = dom.frameWrap.clientWidth;
    const h = dom.frameWrap.clientHeight;
    if (w <= 0 || h <= 0) return;
    const z = state.snap.zoom || 1;
    dom.frame.style.width = `${w / z}px`;
    dom.frame.style.height = `${h / z}px`;
    dom.frame.style.transform = `scale(${z})`;
  }

  function cancelLoad() {
    state.loadSeq += 1;
    state.pendingLoad = false;
    clearTimeout(state.loadingTimer);
    state.loadingTimer = null;
  }

  function showLoadError(message, title) {
    state.pendingLoad = false;
    clearTimeout(state.loadingTimer);
    state.loadingTimer = null;
    dom.loadingLayer.hidden = true;
    if (dom.frame) dom.frame.classList.remove('is-ready');
    dom.errorTitle.textContent = title || '实验暂时打不开';
    dom.errorMsg.textContent = message || '入口文件可能已被移动或删除。';
    dom.errorState.hidden = false;
  }

  async function startLoadLab(lab) {
    cancelLoad();
    const seq = state.loadSeq;
    recreateFrame();
    dom.errorState.hidden = true;
    dom.loadingLayer.hidden = false;
    applyFrameLayout();

    let res;
    try {
      res = await api.checkLab(lab.id);
    } catch (err) {
      res = { ok: false, error: '无法读取实验文件' };
    }
    if (seq !== state.loadSeq) return;
    if (!res || !res.ok) {
      showLoadError((res && res.error) || '入口文件不存在或已被移动。');
      return;
    }
    state.pendingLoad = true;
    if (res.remote) {
      dom.frame.src = res.url;
    } else {
      const sep = res.url.includes('?') ? '&' : '?';
      dom.frame.src = `${res.url}${sep}__lf=${Date.now()}`;
    }
    state.loadingTimer = setTimeout(() => {
      if (seq !== state.loadSeq || !state.pendingLoad) return;
      if (res.cached) {
        showLoadError('离线副本载入超时，请点击“重新加载”重试；也可以在「⋯」中更新 PhET 离线副本。');
      } else if (res.phet) {
        showLoadError('载入超时。PhET 在线实验需要连接互联网（单文件约数 MB），请检查网络后点击“重新加载”。');
      } else if (res.remote) {
        showLoadError('载入超时。在线实验需要联网；若页面仍为空白，可能是该网站不允许被嵌入，可在「⋯ → 在默认浏览器打开」查看。');
      } else {
        showLoadError('载入超时。实验文件可能过大，请点击“重新加载”重试。');
      }
    }, res.phet ? 60000 : (res.remote ? 40000 : 30000));
  }

  async function startLoadBoard() {
    cancelLoad();
    const seq = state.loadSeq;
    recreateFrame();
    dom.errorState.hidden = true;
    dom.loadingLayer.hidden = false;
    applyFrameLayout();

    let res;
    try {
      res = await api.checkMathBoard();
    } catch (err) {
      res = { ok: false, error: '无法读取数学画板组件' };
    }
    if (seq !== state.loadSeq) return;
    if (!res || !res.ok) {
      showLoadError((res && res.error) || '数学画板组件文件缺失。', '数学画板暂时打不开');
      return;
    }
    state.pendingLoad = true;
    const touchParam = state.snap && state.snap.touchMode ? 1 : 0;
    dom.frame.src = `${res.url}${res.url.includes('?') ? '&' : '?'}__lf=${Date.now()}&__touch=${touchParam}`;
    state.loadingTimer = setTimeout(() => {
      if (seq !== state.loadSeq || !state.pendingLoad) return;
      showLoadError('数学画板载入超时，请点击“重新加载”重试。', '数学画板暂时打不开');
    }, 30000);
  }

  function hideNotice() {
    dom.noticeBar.hidden = true;
    dom.viewport.classList.remove('has-online-notice');
  }

  function updateNotice(s) {
    if (boardActive(s)) {
      hideNotice();
      return;
    }
    const lab = s.currentLab;
    const bar = dom.noticeBar;
    const onlineOffset = (on) => dom.viewport.classList.toggle('has-online-notice', on);
    if (!lab || state.dismissedNotices.has(lab.id)) {
      bar.hidden = true;
      onlineOffset(false);
      return;
    }
    if (lab.sourceType === 'url') {
      const isPhet = lab.builtin === 'phet';
      if (isPhet && lab.cached) {
        const text = 'PhET 离线副本已缓存到本机：断网也可打开；在「⋯ → 更新 PhET 离线副本」可重新下载最新版。';
        dom.noticeText.textContent = text;
        bar.title = text;
        bar.hidden = false;
        onlineOffset(true);
        return;
      }
      const text = isPhet
        ? 'PhET 在线实验：需要联网（首次打开约需数秒，加载后会自动保存离线副本，之后断网也能用）。若页面空白，请检查网络后重新加载。'
        : '在线实验：需要联网。若页面空白，可能是该网站不允许被嵌入，可在「⋯」中选择“在默认浏览器打开”。';
      dom.noticeText.textContent = text;
      bar.title = text;
      bar.hidden = false;
      onlineOffset(true);
      return;
    }
    onlineOffset(false);
    const w = lab.warnings || {};
    const parts = [];
    if (w.externalCount > 0) {
      const hosts = (w.externalHosts || []).slice(0, 2);
      const hostText = hosts.length ? `（${hosts.join('、')}${(w.externalHosts || []).length > 2 ? ' 等' : ''}）` : '';
      parts.push(`含 ${w.externalCount} 个外链资源${hostText}，断网时可能无法显示`);
    } else if (w.relativeAssets) {
      parts.push('检测到相对路径资源，若显示缺失请改用“导入文件夹”');
    }
    if (!parts.length) {
      bar.hidden = true;
      return;
    }
    const text = parts.join('；');
    dom.noticeText.textContent = text;
    bar.title = text;
    bar.hidden = false;
  }

  function refreshLabFrame(s) {
    const board = boardActive(s);
    const cur = s.currentLab;
    if (!cur && !board) {
      if (state.loadedLabId !== null || dom.frame.getAttribute('src')) {
        cancelLoad();
        recreateFrame();
      }
      state.loadedLabId = null;
      state.loadedReloadTick = s.reloadTick;
      dom.loadingLayer.hidden = true;
      dom.errorState.hidden = true;
      dom.emptyState.hidden = false;
      dom.noticeBar.hidden = true;
      dom.viewport.classList.remove('has-online-notice');
      dom.frame.classList.remove('is-ready');
      return;
    }
    dom.emptyState.hidden = true;
    // While collapsed to the floating ball, keep low-config classroom PCs light: never start
    // loading a lab in the background. Already-loaded labs stay alive unless 省内存 is enabled.
    if (s.mode === 'icon') {
      if (s.lowMemory && state.loadedLabId !== null) {
        cancelLoad();
        recreateFrame();
        state.loadedLabId = null;
        state.loadedReloadTick = null;
        dom.frame.classList.remove('is-ready');
        dom.loadingLayer.hidden = true;
        dom.errorState.hidden = true;
      }
      if (board) hideNotice();
      else updateNotice(s);
      return;
    }
    const viewKey = board ? '__math-board' : cur.id;
    if (state.loadedLabId !== viewKey || state.loadedReloadTick !== s.reloadTick) {
      state.loadedLabId = viewKey;
      state.loadedReloadTick = s.reloadTick;
      if (board) startLoadBoard();
      else startLoadLab(cur);
    }
    if (board) hideNotice();
    else updateNotice(s);
  }

  /* -------------------------------- snapshot -------------------------------- */

  function setPanelSize(w, h) {
    dom.panel.style.width = `${Math.max(1, Math.round(w))}px`;
    dom.panel.style.height = `${Math.max(1, Math.round(h))}px`;
  }

  function applySnapshot(s) {
    const prev = state.snap;
    state.snap = s;
    if (!state.subjectInitDone && s.subject) {
      state.subjectInitDone = true;
      state.subjectFilter = s.subject;
    }
    dom.app.dataset.mode = s.mode;
    dom.app.dataset.peeking = s.peeking ? 'true' : 'false';
    dom.app.dataset.autoHide = s.autoHide ? 'true' : 'false';
    dom.app.dataset.lock = s.lockPosition ? 'true' : 'false';
    document.body.classList.toggle('touch-mode', !!s.touchMode);
    dom.panel.setAttribute('aria-hidden', s.mode === 'panel' ? 'false' : 'true');
    document.documentElement.style.setProperty('--icon-idle', String(s.iconOpacity));
    document.documentElement.style.setProperty('--panel-alpha', String(s.panelOpacity));
    setPanelSize(s.panelBounds.width, s.panelBounds.height);

    const cur = s.currentLab;
    const board = boardActive(s);
    const viewName = board ? '数学画板' : (cur ? cur.name : '');
    dom.labTitle.textContent = viewName || (s.labs.length ? '选择实验' : '实验库为空');
    dom.btnLabSwitch.hidden = board;
    dom.btnLabSwitch.classList.toggle('is-muted', !viewName);
    dom.btnLabSwitch.title = board ? '当前组件：数学画板（点击切换）' : (cur ? `当前实验：${cur.name}（点击切换）` : '切换实验');
    dom.ball.setAttribute('aria-label', viewName ? `展开实验浮窗：${viewName}` : '展开 LabFloat 实验浮窗');
    dom.ball.title = viewName ? `拖动移动 · 单击展开「${viewName}」` : '拖动移动 · 单击展开';
    dom.zoomChip.hidden = !(viewName && Math.abs(s.zoom - 1) > 0.001);
    dom.zoomChip.textContent = `${Math.round(s.zoom * 100)}%`;
    if (dom.btnMathBoard) {
      const showBoard = mathBoardReady(s);
      dom.btnMathBoard.hidden = !showBoard;
      dom.btnMathBoard.classList.toggle('is-active', board);
      dom.btnMathBoard.setAttribute('aria-pressed', board ? 'true' : 'false');
    }
    if (board && dom.frame && dom.frame.contentWindow) {
      try { dom.frame.contentWindow.postMessage({ source: 'labfloat-host', type: 'touch', on: !!s.touchMode }, '*'); } catch (_) { /* ignore */ }
    }

    if (s.mode === 'icon') {
      closePopovers();
      if (state.modal) closeModal();
      if (state.drawerOpen) closeDrawer();
      dragDepth = 0;
      dom.dropOverlay.hidden = true;
      clearToastQueue();
    }

    const sig = labsSignature(s);
    if (sig !== state.labsSig) {
      state.labsSig = sig;
      renderLabs();
    }

    renderSizeList();
    updateOpacityUI();
    updateMoreUI();
    refreshLabFrame(s);
    applyFrameLayout();

    if (s.mode === 'panel' && s.needsSubject && !state.modal) {
      openSubjectModal({ locked: true, current: '' });
    }

    if (s.welcome && s.mode === 'panel' && (!prev || prev.mode !== 'panel')) {
      showToast('示例实验已载入。悬浮球可拖动、单击展开；在「实验库」导入自己的 HTML，右上角「收起」回到悬浮球。', 'info', 5600);
    }
  }

  /* ---------------------------------- modal --------------------------------- */

  function onModalKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      // The first-run subject chooser is mandatory: Esc must not dismiss it.
      if (state.modal && state.modal.locked) return;
      closeModal();
      return;
    }
    if (event.key === 'Tab' && state.modal) {
      const m = state.modal.modal;
      const focusables = Array.from(m.querySelectorAll('button:not(:disabled), input:not(:disabled), [tabindex="0"]'))
        .filter((node) => node.offsetParent !== null);
      if (!focusables.length) { event.preventDefault(); return; }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && (document.activeElement === first || !m.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function closeModal(force) {
    if (!state.modal) return;
    if (state.modal.locked && force !== true) return;
    const current = state.modal;
    state.modal = null;
    current.layer.remove();
    if (current.previous && current.previous.isConnected) {
      try { current.previous.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
    }
  }

  function openModal(build, options) {
    const opts = options || {};
    closeModal();
    closePopovers();
    const previous = document.activeElement;
    const layer = el('div', 'modal-layer');
    layer.addEventListener('pointerdown', (event) => {
      if (event.target === layer) closeModal();
    });
    layer.addEventListener('keydown', onModalKeydown);
    const modal = el('div', 'modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    layer.appendChild(modal);
    dom.modalRoot.appendChild(layer);
    state.modal = { layer, modal, previous, locked: !!opts.locked };
    const close = (force) => {
      if (state.modal && state.modal.layer === layer) closeModal(force === true);
    };
    build(modal, close);
    const focusTarget = modal.querySelector('input[type="text"], [data-autofocus]') || modal.querySelector('button');
    if (focusTarget) {
      setTimeout(() => {
        if (!state.modal || state.modal.layer !== layer) return;
        try {
          focusTarget.focus({ preventScroll: true });
          if (typeof focusTarget.select === 'function') focusTarget.select();
        } catch (_) { /* ignore */ }
      }, 20);
    }
  }

  function openRenameModal(lab) {
    openModal((modal, close) => {
      modal.setAttribute('aria-label', '重命名实验');
      modal.appendChild(el('h3', null, '重命名实验'));
      modal.appendChild(el('p', null, '只修改 LabFloat 实验库中显示的名称，不会改动入口 HTML 文件。'));
      const form = el('form');
      form.setAttribute('novalidate', '');
      const input = el('input');
      input.type = 'text';
      input.maxLength = 80;
      input.value = lab.name;
      input.placeholder = '输入实验名称';
      input.setAttribute('aria-label', '实验名称');
      input.autocomplete = 'off';
      const err = el('div', 'modal-err');
      err.setAttribute('role', 'alert');
      const actions = el('div', 'modal-actions');
      const cancel = el('button', 'btn', '取消');
      cancel.type = 'button';
      cancel.addEventListener('click', close);
      const save = el('button', 'btn primary', '保存');
      save.type = 'submit';
      actions.append(cancel, save);
      form.append(input, err, actions);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const name = input.value.trim();
        if (!name) {
          err.textContent = '请输入实验名称。';
          input.focus();
          return;
        }
        if (name === lab.name) { close(); return; }
        err.textContent = '';
        save.disabled = true;
        try {
          const res = await api.renameLab(lab.id, name);
          if (!res || !res.ok) {
            err.textContent = (res && res.error) || '重命名失败，请重试。';
            save.disabled = false;
            return;
          }
          close();
          showToast('已重命名', 'success', 2200);
        } catch (e) {
          err.textContent = '重命名失败，请重试。';
          save.disabled = false;
        }
      });
      modal.appendChild(form);
    });
  }

  function openRemoveModal(lab) {
    openModal((modal, close) => {
      modal.setAttribute('aria-label', '移除实验');
      modal.appendChild(el('h3', null, `移除“${lab.name}”？`));
      modal.appendChild(el('p', null, '只会删除 LabFloat 实验库内的副本，不会影响你电脑上的原始 HTML 文件或文件夹。移除后如需使用，可重新导入。'));
      const err = el('div', 'modal-err');
      err.setAttribute('role', 'alert');
      const actions = el('div', 'modal-actions');
      const cancel = el('button', 'btn', '取消');
      cancel.type = 'button';
      cancel.setAttribute('data-autofocus', '');
      cancel.addEventListener('click', close);
      const remove = el('button', 'btn danger', '移除实验');
      remove.type = 'button';
      remove.addEventListener('click', async () => {
        err.textContent = '';
        remove.disabled = true;
        try {
          const res = await api.removeLab(lab.id);
          if (!res || !res.ok) {
            err.textContent = (res && res.error) || '移除失败，请重试。';
            remove.disabled = false;
            return;
          }
          close();
          showToast('已移除实验', 'success', 2400);
          if (state.snap && state.snap.labs.length === 0) closeDrawer();
        } catch (e) {
          err.textContent = '移除失败，请重试。';
          remove.disabled = false;
        }
      });
      actions.append(cancel, remove);
      modal.append(err, actions);
    });
  }

  function openAddUrlModal() {
    openModal((modal, close) => {
      modal.setAttribute('aria-label', '添加在线实验');
      modal.appendChild(el('h3', null, '添加在线实验'));
      modal.appendChild(el('p', null, '输入在线虚拟实验室的网址（https:// 或 http://）。PhET 的模拟页面链接会自动转换为可嵌入直链并归入对应学科；其他在线实验需要联网，部分网站可能不允许被嵌入。'));
      const form = el('form');
      form.setAttribute('novalidate', '');
      const input = el('input');
      input.type = 'text';
      input.inputMode = 'url';
      input.maxLength = 2000;
      input.placeholder = 'https://example.com/lab.html';
      input.setAttribute('aria-label', '在线实验网址');
      input.autocomplete = 'off';
      input.spellcheck = false;
      const err = el('div', 'modal-err');
      err.setAttribute('role', 'alert');
      const actions = el('div', 'modal-actions');
      const cancel = el('button', 'btn', '取消');
      cancel.type = 'button';
      cancel.addEventListener('click', close);
      const add = el('button', 'btn primary', '添加');
      add.type = 'submit';
      actions.append(cancel, add);
      form.append(input, err, actions);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const raw = input.value.trim();
        if (!raw) {
          err.textContent = '请输入实验网址。';
          input.focus();
          return;
        }
        err.textContent = '';
        add.disabled = true;
        try {
          const res = await api.addUrlLab(raw);
          if (!res || !res.ok) {
            err.textContent = (res && res.error) || '添加失败，请检查网址后重试。';
            add.disabled = false;
            return;
          }
          close();
          closeDrawer();
          if (res.existing) {
            showToast(`「${res.lab.name}」已在实验库中，已切换到该实验`, 'info', 3200);
          } else if (res.phet) {
            const sub = SUBJECT_MAP[res.lab.subject];
            showToast(`已添加${sub ? `「${sub.label}」学科的 ` : ''}PhET 内置实验「${res.lab.name}」，需要联网`, 'success', 3800);
          } else {
            showToast(`已添加在线实验「${res.lab.name}」，需要联网`, 'success', 3200);
          }
        } catch (e) {
          err.textContent = '添加失败，请重试。';
          add.disabled = false;
        }
      });
      modal.appendChild(form);
    });
  }

  /** Subject chooser: mandatory on first run (locked), later reused from More → 任教学科. */
  function openSubjectModal(opts) {
    const options = opts || {};
    const locked = !!options.locked;
    const currentSubject = options.current || (state.snap && state.snap.subject) || '';
    let selected = currentSubject;
    openModal((modal, close) => {
      modal.classList.add('subject-modal');
      modal.setAttribute('aria-label', locked ? '选择任教学科' : '切换任教学科');
      if (locked) {
        const hero = el('div', 'subject-hero');
        hero.innerHTML = ICON.flask;
        modal.appendChild(hero);
      }
      modal.appendChild(el('h3', null, locked ? '先选择你的任教学科' : '切换任教学科'));
      modal.appendChild(el('p', null, locked
        ? 'LabFloat 会把该学科的 PhET 互动模拟直接导入为内置在线实验，并按学科归类；之后可随时在「⋯ → 任教学科」中更换。'
        : '选择后会补全该学科的 PhET 内置在线实验（需要联网），不会删除你已有的实验。'));
      const form = el('form');
      form.setAttribute('novalidate', '');
      const list = el('div', 'subject-options');
      list.setAttribute('role', 'radiogroup');
      list.setAttribute('aria-label', '任教学科');
      const err = el('div', 'modal-err');
      err.setAttribute('role', 'alert');
      const actions = el('div', 'modal-actions');
      const confirm = el('button', 'btn primary', '开始使用');
      confirm.type = 'submit';
      const update = () => {
        for (const btn of list.querySelectorAll('.subject-option')) {
          const on = btn.dataset.subject === selected;
          btn.classList.toggle('is-selected', on);
          btn.setAttribute('aria-checked', on ? 'true' : 'false');
          btn.tabIndex = on ? 0 : -1;
        }
        const meta = SUBJECT_MAP[selected];
        confirm.disabled = !meta || (!locked && selected === currentSubject);
        confirm.textContent = locked ? (meta ? `开始使用「${meta.label}」` : '请选择学科') : '确认切换';
      };
      for (const sub of SUBJECTS) {
        const btn = el('button', 'subject-option');
        btn.type = 'button';
        btn.dataset.subject = sub.key;
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');
        const tile = el('span', 'subject-option-tile', sub.glyph);
        tile.style.setProperty('--tint-bg', sub.tint[0]);
        tile.style.setProperty('--tint-fg', sub.tint[1]);
        btn.appendChild(tile);
        const text = el('span', 'subject-option-text');
        text.appendChild(el('strong', null, sub.label));
        const counts = (state.snap && state.snap.subjectCatalogCounts) || {};
        const countBase = `${Number(counts[sub.key]) || 0} 个 PhET 互动实验`;
        text.appendChild(el('span', 'subject-option-count', sub.key === 'math-and-statistics' ? `${countBase} · 含数学画板` : countBase));
        btn.appendChild(text);
        const check = el('span', 'subject-option-check');
        check.innerHTML = ICON.check;
        btn.appendChild(check);
        btn.addEventListener('click', () => {
          selected = sub.key;
          err.textContent = '';
          update();
        });
        btn.addEventListener('keydown', (event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          const all = Array.from(list.querySelectorAll('.subject-option'));
          const idx = all.indexOf(btn);
          const next = all[(idx + (event.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length];
          if (next) next.focus();
        });
        list.appendChild(btn);
      }
      if (!locked) {
        const cancel = el('button', 'btn', '取消');
        cancel.type = 'button';
        cancel.addEventListener('click', () => close());
        actions.appendChild(cancel);
      }
      actions.appendChild(confirm);
      form.append(list, err, actions);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!selected) {
          err.textContent = '请选择一个任教学科。';
          return;
        }
        if (!locked && selected === currentSubject) return;
        const meta = SUBJECT_MAP[selected];
        confirm.disabled = true;
        err.textContent = '';
        try {
          const res = await api.setSubject(selected);
          if (!res || !res.ok) {
            err.textContent = (res && res.error) || '保存学科失败，请重试。';
            update();
            return;
          }
          state.subjectFilter = res.subject;
          state.subjectInitDone = true;
          state.labsSig = '';
          close(true);
          const label = meta ? meta.label : (res.label || '');
          if (res.added > 0) {
            showToast(`已选择「${label}」学科，并导入 ${res.added} 个 PhET 内置在线实验`, 'success', 4200);
          } else {
            showToast(`已${res.firstTime ? '选择' : '切换为'}「${label}」学科`, 'success', 2800);
          }
          if (res.firstTime) openDrawer();
          else if (state.drawerOpen) {
            renderSubjectBar(state.snap);
            renderLabList();
          }
        } catch (e) {
          err.textContent = '保存学科失败，请重试。';
          update();
        }
      });
      modal.appendChild(form);
      update();
      const focusTarget = list.querySelector('.subject-option.is-selected') || list.querySelector('.subject-option');
      if (focusTarget) setTimeout(() => { try { focusTarget.focus({ preventScroll: true }); } catch (_) { /* ignore */ } }, 30);
    }, { locked });
  }

  /* --------------------------------- import --------------------------------- */

  function setImporting(flag) {
    state.importing = flag;
    dom.panel.classList.toggle('is-importing', flag);
    dom.panel.setAttribute('aria-busy', flag ? 'true' : 'false');
  }

  function handleImportResult(res) {
    if (!res) return;
    const imported = Array.isArray(res.imported) ? res.imported : [];
    const errors = Array.isArray(res.errors) ? res.errors : [];

    const folderErr = errors.find((e) => e && e.code === 'needs-folder' && e.fullPath);
    if (!imported.length && folderErr) {
      openNeedsFolderModal(folderErr);
      return;
    }

    if (imported.length) {
      closeDrawer();
      const first = imported[0];
      let message = imported.length > 1 ? `已导入 ${imported.length} 个实验` : `已导入「${first.name}」`;
      const warnLab = imported.find((lab) => lab.warnings && (lab.warnings.externalCount > 0 || lab.warnings.relativeAssets));
      let warn = false;
      if (warnLab) {
        const parts = [];
        if (warnLab.warnings.relativeAssets) parts.push('检测到相对路径资源，若缺少图片或脚本，请改用「导入文件夹」重新导入');
        if (warnLab.warnings.externalCount > 0) {
          const hosts = (warnLab.warnings.externalHosts || []).slice(0, 2);
          const hostText = hosts.length ? `（${hosts.join('、')}${(warnLab.warnings.externalHosts || []).length > 2 ? ' 等' : ''}）` : '';
          parts.push(`检测到 ${warnLab.warnings.externalCount} 个外链资源${hostText}，断网时可能无法加载`);
        }
        message += `；${parts.join('；')}`;
        warn = true;
      }
      if (errors.length) {
        const firstErr = errors[0];
        warn = true;
        message += `；另有 ${errors.length} 个未导入：${firstErr.path ? `${firstErr.path} — ` : ''}${firstErr.message}`;
      }
      showToast(message, warn ? 'warn' : 'success', warn ? 7600 : 2600);
      return;
    }

    if (errors.length) {
      const first = errors[0];
      const extra = errors.length > 1 ? `（另有 ${errors.length - 1} 个同样未导入）` : '';
      showToast(`导入失败：${first.path ? `${first.path} — ` : ''}${first.message}${extra}`, 'error', 6800);
      return;
    }
    showToast('没有可导入的文件。', 'info', 2800);
  }

  function openNeedsFolderModal(err) {
    openModal((modal, close) => {
      modal.setAttribute('aria-label', '检测到同目录资源');
      modal.appendChild(el('h3', null, '检测到同目录资源'));
      modal.appendChild(el('p', null, `“${err.path}”引用了同目录的脚本、样式或图片，单独导入 HTML 可能会缺少资源。推荐连同所在文件夹一起导入；只会在本机复制实验文件，不会上传网络。`));
      const actions = el('div', 'modal-actions');
      const onlyHtml = el('button', 'btn', '仅导入此 HTML');
      onlyHtml.type = 'button';
      onlyHtml.addEventListener('click', async () => {
        close();
        await importPathsWithUI([err.fullPath], { forceHtml: true });
      });
      const asFolder = el('button', 'btn primary', '导入整个文件夹（推荐）');
      asFolder.type = 'button';
      asFolder.setAttribute('data-autofocus', '');
      asFolder.addEventListener('click', async () => {
        close();
        if (state.importing) return;
        setImporting(true);
        try {
          const res = await api.importFolderOfHtml(err.fullPath);
          handleImportResult(res);
        } catch (e2) {
          showToast('导入文件夹失败，请改用“实验库 → 导入文件夹”。', 'error', 4600);
        } finally {
          setImporting(false);
        }
      });
      actions.append(onlyHtml, asFolder);
      modal.appendChild(actions);
    });
  }

  async function startImport(kind) {
    if (state.importing) return;
    closePopovers();
    setImporting(true);
    try {
      const res = await api.importDialog(kind);
      if (!res || res.canceled) return;
      handleImportResult(res);
    } catch (err) {
      showToast(`导入失败：${(err && err.message) || '未知错误'}`, 'error', 5200);
    } finally {
      setImporting(false);
    }
  }

  async function importPathsWithUI(paths, options) {
    if (state.importing) return;
    closePopovers();
    setImporting(true);
    try {
      const res = await api.importPaths(paths, options);
      handleImportResult(res);
      return res;
    } catch (err) {
      showToast(`导入失败：${(err && err.message) || '未知错误'}`, 'error', 5200);
      return null;
    } finally {
      setImporting(false);
    }
  }

  /* ------------------------------ drag / resize ----------------------------- */

  function bindDragSurface(surfaceEl, which) {
    surfaceEl.addEventListener('pointerdown', (event) => {
      if (state.drag) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (!event.isPrimary) return;
      if (!state.snap) return;
      if (which === 'bar') {
        if (state.snap.mode !== 'panel') return;
        if (event.target.closest('button, input, label, a, select, textarea')) return;
      } else {
        if (state.snap.mode !== 'icon') return;
      }
      state.drag = {
        id: event.pointerId,
        surface: which,
        el: surfaceEl,
        startX: event.clientX,
        startY: event.clientY,
        grabX: event.clientX - PAD,
        grabY: event.clientY - PAD,
        pointerType: event.pointerType || 'mouse',
        moved: false,
      };
      try { surfaceEl.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
    });

    surfaceEl.addEventListener('pointermove', (event) => {
      const d = state.drag;
      if (!d || d.id !== event.pointerId || d.el !== surfaceEl) return;
      if (!d.moved) {
        const dx = event.clientX - d.startX;
        const dy = event.clientY - d.startY;
        if (Math.hypot(dx, dy) <= 4) return;
        d.moved = true;
        if (state.snap && state.snap.lockPosition) return;
        document.body.classList.add(which === 'ball' ? 'dragging-icon' : 'dragging-panel');
        closePopovers();
        api.dragStart(which === 'ball' ? 'icon' : 'panel', { offsetX: d.grabX, offsetY: d.grabY }, d.pointerType);
        if (d.pointerType !== 'mouse') api.dragMove({ x: event.screenX, y: event.screenY });
      } else if (d.pointerType !== 'mouse') {
        api.dragMove({ x: event.screenX, y: event.screenY });
      }
    });

    const finish = (event) => {
      const d = state.drag;
      if (!d || d.id !== event.pointerId || d.el !== surfaceEl) return;
      state.drag = null;
      try { surfaceEl.releasePointerCapture(event.pointerId); } catch (_) { /* ignore */ }
      document.body.classList.remove('dragging-icon', 'dragging-panel');
      if (d.moved) {
        api.dragEnd();
      } else if (event.type === 'pointerup' && which === 'ball') {
        api.expand();
      }
    };
    surfaceEl.addEventListener('pointerup', finish);
    surfaceEl.addEventListener('pointercancel', finish);
    surfaceEl.addEventListener('lostpointercapture', (event) => {
      const d = state.drag;
      if (!d || d.id !== event.pointerId || d.el !== surfaceEl) return;
      state.drag = null;
      document.body.classList.remove('dragging-icon', 'dragging-panel');
      if (d.moved) api.dragEnd();
    });
  }

  function bindResizeGrip(grip) {
    grip.addEventListener('pointerdown', (event) => {
      if (state.resize) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (!event.isPrimary) return;
      if (!state.snap || state.snap.mode !== 'panel') return;
      if (state.snap.lockPosition) return;
      event.preventDefault();
      event.stopPropagation();
      const edge = grip.dataset.edge;
      const pointerType = event.pointerType || 'mouse';
      state.resize = { id: event.pointerId, el: grip, edge, pointerType };
      try { grip.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
      document.body.classList.add('resizing');
      closePopovers();
      api.resizeStart(edge, pointerType, { x: event.screenX, y: event.screenY });
    });

    grip.addEventListener('pointermove', (event) => {
      const r = state.resize;
      if (!r || r.id !== event.pointerId || r.el !== grip) return;
      if (r.pointerType !== 'mouse') api.resizeMove({ x: event.screenX, y: event.screenY });
    });

    const finish = (event) => {
      const r = state.resize;
      if (!r || r.id !== event.pointerId || r.el !== grip) return;
      state.resize = null;
      try { grip.releasePointerCapture(event.pointerId); } catch (_) { /* ignore */ }
      document.body.classList.remove('resizing');
      api.resizeEnd();
    };
    grip.addEventListener('pointerup', finish);
    grip.addEventListener('pointercancel', finish);
    grip.addEventListener('lostpointercapture', (event) => {
      const r = state.resize;
      if (!r || r.id !== event.pointerId || r.el !== grip) return;
      state.resize = null;
      document.body.classList.remove('resizing');
      api.resizeEnd();
    });
  }

  /* --------------------------------- events --------------------------------- */

  function bindEvents() {
    bindDragSurface(dom.ball, 'ball');
    bindDragSurface(dom.topbar, 'bar');
    dom.ball.addEventListener('click', (event) => {
      // Keyboard activation (Enter / Space) has detail === 0; pointer clicks are handled on pointerup.
      if (event.detail === 0) api.expand();
    });

    for (const grip of Array.from(document.querySelectorAll('.rz'))) bindResizeGrip(grip);

    // topbar actions
    dom.btnLibrary.addEventListener('click', () => {
      if (state.drawerOpen) closeDrawer({ restoreFocus: true });
      else openDrawer();
    });
    dom.btnMathBoard.addEventListener('click', () => {
      closePopovers();
      if (state.drawerOpen) closeDrawer();
      if (state.snap && state.snap.component !== 'math-board') selectMathBoard();
    });
    dom.btnDrawerClose.addEventListener('click', () => closeDrawer({ restoreFocus: true }));
    dom.drawerScrim.addEventListener('click', () => closeDrawer({ restoreFocus: true }));
    dom.btnCollapse.addEventListener('click', () => { closePopovers(); closeDrawer(); api.collapse(); });
    dom.btnSize.addEventListener('click', () => togglePopover('popSize'));
    dom.btnOpacity.addEventListener('click', () => togglePopover('popOpacity'));
    dom.btnMore.addEventListener('click', () => togglePopover('popMore'));
    dom.btnLabSwitch.addEventListener('click', () => togglePopover('popSwitch'));
    dom.switchManage.addEventListener('click', () => {
      closePopovers();
      openDrawer();
    });
    dom.btnAddUrl.addEventListener('click', () => {
      closePopovers();
      openAddUrlModal();
    });

    // outside clicks close popovers
    document.addEventListener('pointerdown', (event) => {
      if (!state.popover) return;
      const pop = dom[state.popover];
      if (pop && pop.contains(event.target)) return;
      if (event.target.closest && event.target.closest('[data-pop-trigger]')) return;
      closePopovers();
    }, true);

    // import buttons (static + dynamic)
    document.addEventListener('click', (event) => {
      const target = event.target.closest ? event.target.closest('[data-import]') : null;
      if (target) {
        event.preventDefault();
        startImport(target.dataset.import);
      }
    });

    // drawer list
    dom.searchInput.addEventListener('input', () => {
      state.searchQuery = dom.searchInput.value.trim();
      renderLabList();
    });
    dom.labList.addEventListener('click', (event) => {
      const item = event.target.closest('.lab-item');
      if (!item) return;
      const lab = findLab(item.dataset.id);
      if (!lab) return;
      const action = event.target.closest('[data-action]');
      if (action) {
        event.stopPropagation();
        if (action.dataset.action === 'favorite') toggleFavorite(lab);
        else if (action.dataset.action === 'rename') openRenameModal(lab);
        else if (action.dataset.action === 'remove') openRemoveModal(lab);
        return;
      }
      selectLab(lab.id);
    });
    dom.labList.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (event.target.closest('button')) return;
      const item = event.target.closest('.lab-item');
      if (!item) return;
      event.preventDefault();
      selectLab(item.dataset.id);
    });

    // opacity sliders
    dom.iconOpacity.addEventListener('input', onOpacityInput);
    dom.panelOpacity.addEventListener('input', onOpacityInput);

    // more menu
    dom.zoomOut.addEventListener('click', () => api.stepZoom(-(state.snap ? state.snap.zoomLimits.step : 0.1)));
    dom.zoomIn.addEventListener('click', () => api.stepZoom(state.snap ? state.snap.zoomLimits.step : 0.1));
    dom.miReload.addEventListener('click', () => {
      closePopovers();
      api.reloadLab();
    });
    dom.miBrowser.addEventListener('click', async () => {
      closePopovers();
      const res = await api.openInBrowser();
      if (!res || !res.ok) showToast(`无法打开浏览器：${(res && res.error) || '未知错误'}`, 'error', 4600);
    });
    dom.miExport.addEventListener('click', async () => {
      closePopovers();
      try {
        const res = await api.exportPack();
        if (!res || res.canceled) return;
        if (!res.ok) {
          showToast(`导出失败：${(res && res.error) || '未知错误'}`, 'error', 5200);
          return;
        }
        const fileName = String(res.path || '').split(/[\\/]/).pop() || '实验包.labpack';
        showToast(`已导出实验包：${fileName}`, 'success', 3400);
      } catch (err) {
        showToast(`导出失败：${(err && err.message) || '未知错误'}`, 'error', 5200);
      }
    });
    dom.miRaise.addEventListener('click', async () => {
      closePopovers();
      try { await api.raiseWindow(); } catch (err) { /* ignore */ }
      showToast('已重新置顶并展开窗口', 'success', 2200);
    });
    dom.miCachePhet.addEventListener('click', async () => {
      closePopovers();
      const cur = state.snap && state.snap.currentLab;
      if (!cur || cur.builtin !== 'phet') return;
      showToast('正在下载 PhET 离线副本（约 3 MB）…', 'info', 3000);
      let res;
      try { res = await api.cachePhet(cur.id, true); } catch (err) { res = { ok: false, error: (err && err.message) || '下载失败' }; }
      if (!res || !res.ok) showToast(`离线副本保存失败：${(res && res.error) || '请检查网络后重试'}`, 'error', 5200);
      else showToast(`PhET 离线副本已保存（${formatSize(res.bytes)}），断网也可打开`, 'success', 3600);
    });
    dom.miExportBackup.addEventListener('click', async () => {
      closePopovers();
      try {
        const res = await api.exportBackup();
        if (!res || res.canceled) return;
        if (!res.ok) {
          showToast(`导出整库备份失败：${(res && res.error) || '未知错误'}`, 'error', 5200);
          return;
        }
        const fileName = String(res.path || '').split(/[\\/]/).pop() || 'LabFloat整库备份.labbackup';
        showToast(`已导出整库备份（${res.count} 个实验）：${fileName}`, 'success', 3600);
      } catch (err) {
        showToast(`导出整库备份失败：${(err && err.message) || '未知错误'}`, 'error', 5200);
      }
    });
    dom.miImportBackup.addEventListener('click', async () => {
      closePopovers();
      try {
        const res = await api.importBackup();
        if (!res || res.canceled) return;
        if (!res.ok) {
          showToast(`导入整库备份失败：${(res && res.error) || '未知错误'}`, 'error', 5600);
          return;
        }
        const skipped = res.skipped ? `，跳过 ${res.skipped} 个已有实验` : '';
        const boardNote = res.boardScenes ? '，并恢复数学画板场景' : '';
        showToast((res.added ? `已从整库备份恢复 ${res.added} 个实验${skipped}` : `没有新增实验（${res.skipped} 个已在库中）`) + boardNote, 'success', 4600);
      } catch (err) {
        showToast('导入整库备份失败，请检查文件是否完整。', 'error', 4600);
      }
    });
    dom.toggleTouch.addEventListener('change', async () => {
      const want = dom.toggleTouch.checked;
      try {
        const res = await api.setTouchMode(want);
        if (!res || !res.ok) {
          dom.toggleTouch.checked = !want;
          showToast('无法修改触控友好模式', 'error', 3600);
        } else {
          showToast(want ? '已开启触控友好模式：按钮和列表点击区域更大' : '已关闭触控友好模式', 'info', 2600);
        }
      } catch (err) {
        dom.toggleTouch.checked = !want;
        showToast('无法修改触控友好模式', 'error', 3600);
      }
    });
    dom.toggleLock.addEventListener('change', async () => {
      const want = dom.toggleLock.checked;
      try {
        const res = await api.setLockPosition(want);
        if (!res || !res.ok) {
          dom.toggleLock.checked = !want;
          showToast('无法修改位置锁定', 'error', 3600);
        } else {
          showToast(want ? '已锁定位置：悬浮球和面板不会被误拖动，可随时在「⋯」中解锁' : '已解锁位置，可以拖动悬浮球和面板', want ? 'success' : 'info', 3600);
        }
      } catch (err) {
        dom.toggleLock.checked = !want;
        showToast('无法修改位置锁定', 'error', 3600);
      }
    });
    dom.toggleLowMemory.addEventListener('change', async () => {
      const want = dom.toggleLowMemory.checked;
      try {
        const res = await api.setLowMemory(want);
        if (!res || !res.ok) {
          dom.toggleLowMemory.checked = !want;
          showToast('无法修改省内存模式', 'error', 3600);
        } else {
          showToast(want ? '已开启省内存模式：收起后释放实验页面，展开时重新载入' : '已关闭省内存模式：收起后仍保留实验进度', 'info', 3200);
        }
      } catch (err) {
        dom.toggleLowMemory.checked = !want;
        showToast('无法修改省内存模式', 'error', 3600);
      }
    });
    dom.miSubject.addEventListener('click', () => {
      closePopovers();
      openSubjectModal({ locked: false, current: state.snap ? state.snap.subject : '' });
    });
    dom.miImportPhet.addEventListener('click', async () => {
      closePopovers();
      try {
        const res = await api.importPhet();
        if (!res || !res.ok) {
          showToast(`补全失败：${(res && res.error) || '未知错误'}`, 'error', 4200);
        } else if (res.added > 0) {
          showToast(`已为「${res.label}」补全 ${res.added} 个 PhET 内置在线实验`, 'success', 3400);
        } else {
          showToast(`「${res.label}」的 PhET 内置在线实验已全部在库中`, 'info', 2800);
        }
      } catch (err) {
        showToast('补全内置实验失败，请重试。', 'error', 4200);
      }
    });
    dom.miOpenDir.addEventListener('click', async () => {
      closePopovers();
      const res = await api.openLibraryDir();
      if (!res || !res.ok) showToast(`无法打开实验库文件夹：${(res && res.error) || '未知错误'}`, 'error', 4600);
    });
    dom.miQuit.addEventListener('click', () => api.quit());
    dom.toggleTopmost.addEventListener('change', () => api.setTopmost(dom.toggleTopmost.checked));
    dom.toggleHotkey.addEventListener('change', async () => {
      const want = dom.toggleHotkey.checked;
      const res = await api.setHotkeyEnabled(want);
      if (want && (!res || !res.enabled || !res.registered)) {
        showToast(`快捷键 ${state.snap ? state.snap.hotkey : ''} 被其他程序占用，未能启用。`, 'warn', 4600);
      }
    });
    dom.toggleAutoHide.addEventListener('change', async () => {
      const want = dom.toggleAutoHide.checked;
      try {
        const res = await api.setAutoHide(want);
        if (!res || !res.ok) {
          dom.toggleAutoHide.checked = !want;
          showToast('无法修改贴边自动隐藏设置', 'error', 3600);
        } else if (want) {
          showToast('已开启贴边自动隐藏：把悬浮球拖到屏幕边缘，它会收成细条，鼠标靠近边缘时再滑出。', 'info', 4800);
        }
      } catch (err) {
        dom.toggleAutoHide.checked = !want;
        showToast('无法修改贴边自动隐藏设置', 'error', 3600);
      }
    });
    dom.toggleAutoStart.addEventListener('change', async () => {
      const want = dom.toggleAutoStart.checked;
      try {
        const res = await api.setAutoStart(want);
        if (!res || !res.ok) {
          dom.toggleAutoStart.checked = !want;
          showToast((res && res.error) || '无法修改开机自动启动设置', 'error', 4200);
        } else {
          showToast(want ? '已开启开机自动启动' : '已关闭开机自动启动', want ? 'success' : 'info', 2400);
        }
      } catch (err) {
        dom.toggleAutoStart.checked = !want;
        showToast('无法修改开机自动启动设置', 'error', 4200);
      }
    });

    // notice & error
    dom.noticeClose.addEventListener('click', () => {
      if (state.snap && state.snap.currentLab) state.dismissedNotices.add(state.snap.currentLab.id);
      dom.noticeBar.hidden = true;
      dom.viewport.classList.remove('has-online-notice');
    });
    dom.errorRetry.addEventListener('click', () => api.reloadLab());
    dom.errorLibrary.addEventListener('click', () => openDrawer());

    // keyboard
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (state.modal) return;
      if (state.popover) {
        event.preventDefault();
        closePopovers(true);
        return;
      }
      if (state.drawerOpen) {
        event.preventDefault();
        closeDrawer({ restoreFocus: true });
        return;
      }
      if (state.snap && state.snap.mode === 'panel') {
        event.preventDefault();
        api.collapse();
      }
    });

    // window resize while dragging/resizing changes panel size live
    window.addEventListener('resize', () => {
      if (!state.snap) return;
      if (state.snap.mode === 'panel' && window.innerWidth >= 400 && window.innerHeight >= 300) {
        setPanelSize(window.innerWidth - PAD * 2, window.innerHeight - PAD * 2);
        applyFrameLayout();
      }
    });

    // drop HTML / ZIP onto panel
    dom.panel.addEventListener('dragenter', (event) => {
      if (!hasFiles(event) || !state.snap || state.snap.mode !== 'panel') return;
      event.preventDefault();
      dragDepth += 1;
      dom.dropOverlay.hidden = false;
    });
    dom.panel.addEventListener('dragover', (event) => {
      if (!hasFiles(event) || !state.snap || state.snap.mode !== 'panel') return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    });
    dom.panel.addEventListener('dragleave', (event) => {
      if (!hasFiles(event)) return;
      if (!event.relatedTarget) {
        dragDepth = 0;
        dom.dropOverlay.hidden = true;
        return;
      }
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) dom.dropOverlay.hidden = true;
    });
    dom.panel.addEventListener('drop', async (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth = 0;
      dom.dropOverlay.hidden = true;
      if (state.importing || !state.snap || state.snap.mode !== 'panel') return;
      const files = Array.from((event.dataTransfer && event.dataTransfer.files) || []);
      const paths = files.map((file) => api.getPathForFile(file)).filter(Boolean);
      if (!paths.length) {
        showToast('无法读取拖入的文件路径，请改用「实验库」导入。', 'error', 4600);
        return;
      }
      await importPathsWithUI(paths);
    });
  }

  function hasFiles(event) {
    const dt = event.dataTransfer;
    if (!dt) return false;
    const types = Array.from(dt.types || []);
    return types.includes('Files');
  }

  function init() {
    dom = {
      app: $('app'), ball: $('ball'), panel: $('panel'), topbar: $('topbar'),
      btnLibrary: $('btnLibrary'), btnMathBoard: $('btnMathBoard'), btnLabSwitch: $('btnLabSwitch'), labTitle: $('labTitle'), zoomChip: $('zoomChip'),
      btnSize: $('btnSize'), btnOpacity: $('btnOpacity'), btnMore: $('btnMore'), btnCollapse: $('btnCollapse'),
      viewport: $('viewport'), frameWrap: $('frameWrap'), frame: $('labFrame'),
      loadingLayer: $('loadingLayer'), noticeBar: $('noticeBar'), noticeText: $('noticeText'), noticeClose: $('noticeClose'),
      errorState: $('errorState'), errorTitle: $('errorTitle'), errorMsg: $('errorMsg'), errorRetry: $('errorRetry'), errorLibrary: $('errorLibrary'),
      emptyState: $('emptyState'), dropOverlay: $('dropOverlay'),
      drawerScrim: $('drawerScrim'), drawer: $('drawer'), btnDrawerClose: $('btnDrawerClose'), labCount: $('labCount'), searchInput: $('searchInput'), subjectBar: $('subjectBar'), labList: $('labList'),
      popSize: $('popSize'), sizeList: $('sizeList'), sizeFitNote: $('sizeFitNote'), sizeDefaultNote: $('sizeDefaultNote'),
      popOpacity: $('popOpacity'), iconOpacity: $('iconOpacity'), iconOpacityVal: $('iconOpacityVal'), panelOpacity: $('panelOpacity'), panelOpacityVal: $('panelOpacityVal'),
      popMore: $('popMore'), menuCurrentLabel: $('menuCurrentLabel'), displaySection: $('displaySection'), displayBar: $('displayBar'), zoomRow: $('zoomRow'), zoomOut: $('zoomOut'), zoomIn: $('zoomIn'), zoomValue: $('zoomValue'),
      miReload: $('miReload'), miReloadLabel: $('miReloadLabel'), miBrowser: $('miBrowser'), miRaise: $('miRaise'), miExport: $('miExport'), miCachePhet: $('miCachePhet'), miCachePhetLabel: $('miCachePhetLabel'),
      toggleTouch: $('toggleTouch'), toggleLock: $('toggleLock'), toggleLowMemory: $('toggleLowMemory'),
      miExportBackup: $('miExportBackup'), miImportBackup: $('miImportBackup'),
      toggleTopmost: $('toggleTopmost'), toggleAutoHide: $('toggleAutoHide'), toggleHotkey: $('toggleHotkey'), hotkeyKbd: $('hotkeyKbd'), hotkeyNote: $('hotkeyNote'),
      autoStartRow: $('autoStartRow'), toggleAutoStart: $('toggleAutoStart'), autoStartNote: $('autoStartNote'),
      miSubject: $('miSubject'), miSubjectLabel: $('miSubjectLabel'), miImportPhet: $('miImportPhet'), miImportPhetLabel: $('miImportPhetLabel'),
      miOpenDir: $('miOpenDir'), miQuit: $('miQuit'),
      popSwitch: $('popSwitch'), switchList: $('switchList'), switchManage: $('switchManage'), btnAddUrl: $('btnAddUrl'),
      modalRoot: $('modalRoot'), toast: $('toast'),
    };

    attachFrameLoad(dom.frame);
    bindEvents();
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => applyFrameLayout()).observe(dom.frameWrap);
    }

    api.onSnapshot((snapshot) => { try { applySnapshot(snapshot); } catch (err) { console.error(err); } });
    api.onBlur(() => closePopovers());
    api.onFrameFail((info) => {
      if (!state.snap || !state.pendingLoad) return;
      const cur = state.snap.currentLab;
      if (!cur || cur.sourceType !== 'url') return;
      if (info && info.labId && info.labId !== cur.id) return;
      showLoadError('在线实验加载失败，请检查网络连接后点击“重新加载”重试。');
    });

    // 数学画板消息桥：PNG 导出、场景文件保存/打开、场景数据镜像到主进程（供整库备份）。
    const postToBoard = (payload) => {
      try {
        if (dom.frame && dom.frame.contentWindow) dom.frame.contentWindow.postMessage(payload, '*');
      } catch (_) { /* ignore */ }
    };
    api.onBoardScenesRestored?.((json) => {
      if (typeof json === 'string' && json) postToBoard({ source: 'labfloat-host', type: 'scenes-restore', data: json });
    });
    window.addEventListener('message', (event) => {
      if (!state.snap || state.snap.component !== 'math-board') return;
      if (!dom.frame || event.source !== dom.frame.contentWindow) return;
      const msg = event.data;
      if (!msg || msg.source !== 'mathboard') return;
      if (msg.type === 'export-png' && typeof msg.dataUrl === 'string') {
        api.savePng(msg.dataUrl).then((res) => {
          if (!res || res.canceled) return;
          if (res.ok) showToast(`已导出数学画板图片：${res.name || '数学画板.png'}`, 'success', 3400);
          else showToast(`导出图片失败：${(res && res.error) || '未知错误'}`, 'error', 4600);
        }).catch(() => showToast('导出图片失败', 'error', 4600));
        return;
      }
      if (msg.type === 'scenes-sync' && typeof msg.data === 'string') {
        api.setBoardScenes(msg.data).catch(() => {});
        return;
      }
      if (msg.type === 'scenes-query') {
        api.getBoardScenes().then((res) => {
          if (res && res.ok && res.data) postToBoard({ source: 'labfloat-host', type: 'scenes-mirror', data: res.data });
        }).catch(() => {});
        return;
      }
      if (msg.type === 'save-scene') {
        api.saveSceneFile({ name: msg.name || '场景', content: msg.content }).then((res) => {
          if (!res || res.canceled) return;
          if (res.ok) showToast(`已保存场景文件：${res.name || '数学画板场景.json'}`, 'success', 3400);
          else showToast(`保存场景失败：${(res && res.error) || '未知错误'}`, 'error', 4600);
        }).catch(() => showToast('保存场景失败', 'error', 4600));
        return;
      }
      if (msg.type === 'open-scene') {
        api.openSceneFile().then((res) => {
          if (!res || res.canceled) return;
          if (res.ok && typeof res.content === 'string') postToBoard({ source: 'labfloat-host', type: 'scene-file', content: res.content, name: res.name || '导入场景' });
          else showToast(`打开场景失败：${(res && res.error) || '未知错误'}`, 'error', 4600);
        }).catch(() => showToast('打开场景失败', 'error', 4600));
        return;
      }
    });

    api.getSnapshot().then((snapshot) => {
      applySnapshot(snapshot);
    }).catch((err) => {
      console.error('Failed to load initial state', err);
      dom.labTitle.textContent = '初始化失败';
      dom.emptyState.hidden = false;
    });

    // Small diagnostic hooks for automated verification (the drop/dialog UI calls the same pipelines).
    window.__labfloatImportPaths = importPathsWithUI;
    window.__labfloatState = () => ({
      mode: state.snap ? state.snap.mode : null,
      popover: state.popover,
      drawerOpen: state.drawerOpen,
      modalOpen: !!state.modal,
      currentLabId: state.snap ? state.snap.currentLabId : null,
      presetId: state.snap ? state.snap.presetId : null,
      panelBounds: state.snap ? state.snap.panelBounds : null,
      iconPos: state.snap ? state.snap.iconPos : null,
      zoom: state.snap ? state.snap.zoom : null,
      autoHide: state.snap ? state.snap.autoHide : null,
      peeking: state.snap ? state.snap.peeking : false,
      autoStart: state.snap ? state.snap.autoStart : null,
      autoStartSupported: state.snap ? state.snap.autoStartSupported : null,
      touchMode: state.snap ? state.snap.touchMode : null,
      lockPosition: state.snap ? state.snap.lockPosition : null,
      lowMemory: state.snap ? state.snap.lowMemory : null,
      displayId: state.snap ? state.snap.displayId : null,
      displays: state.snap ? state.snap.displays : [],
      favorites: state.snap ? state.snap.favorites : [],
      subject: state.snap ? state.snap.subject : '',
      needsSubject: state.snap ? state.snap.needsSubject : null,
      subjectFilter: state.subjectFilter,
      phetImportedSubjects: state.snap ? state.snap.phetImportedSubjects : [],
      modalLocked: !!(state.modal && state.modal.locked),
      component: state.snap ? state.snap.component : 'lab',
      mathBoardAvailable: !!(state.snap && state.snap.mathBoardAvailable),
      frameReady: !!(state.snap && (state.snap.component === 'math-board' || state.snap.currentLab) && dom.frame.classList.contains('is-ready')),
      frameSrc: dom.frame ? dom.frame.getAttribute('src') : null,
      searchQuery: state.searchQuery,
      labs: state.snap ? state.snap.labs.map((l) => ({
        id: l.id, name: l.name, sourceType: l.sourceType, url: l.url, host: l.host,
        builtin: l.builtin || '', subject: l.subject || '', subjects: l.subjects || [], phetOrder: l.phetOrder,
        keywords: l.keywords || [], cached: !!l.cached,
      })) : [],
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

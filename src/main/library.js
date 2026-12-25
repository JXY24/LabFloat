'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const AdmZip = require('adm-zip');

const LIMITS = {
  maxHtmlFile: 200 * 1024 * 1024,
  maxZipFile: 300 * 1024 * 1024,
  maxSingleFile: 200 * 1024 * 1024,
  maxTotalBytes: 800 * 1024 * 1024,
  maxFiles: 5000,
  maxNameLength: 80,
  scanBytes: 2 * 1024 * 1024,
  maxPackBytes: 400 * 1024 * 1024,
  maxPackManifest: 64 * 1024,
};

const SOURCE_TYPES = ['file', 'folder', 'zip', 'demo', 'pack', 'url'];
const PACK_KIND = 'labfloat-labpack';
const BACKUP_KIND = 'labfloat-backup';
const BACKUP_LIMITS = {
  maxManifest: 4 * 1024 * 1024,
  maxFiles: 20000,
  maxSingleFile: 200 * 1024 * 1024,
  maxTotalBytes: 1200 * 1024 * 1024,
};
const SUBJECT_KEYS = ['physics', 'chemistry', 'biology', 'math-and-statistics', 'earth-and-space'];
const PHET_BUILTIN = 'phet';

const INDEX_NAMES = ['index.html', 'index.htm'];

function decodeEntities(input) {
  return String(input)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try { return String.fromCodePoint(parseInt(hex, 16)); } catch (_) { return ''; }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try { return String.fromCodePoint(parseInt(dec, 10)); } catch (_) { return ''; }
    });
}

function cleanName(name) {
  return String(name || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LIMITS.maxNameLength);
}

function emptyWarnings() {
  return { externalCount: 0, externalHosts: [], relativeAssets: false };
}

/** Validate an online lab URL: http/https only, no embedded credentials, bounded length. */
function normalizeLabUrl(raw) {
  const s = String(raw === undefined || raw === null ? '' : raw).trim();
  if (!s) throw new Error('请输入实验网址');
  if (s.length > 2000) throw new Error('网址过长（最多 2000 个字符）');
  let u;
  try { u = new URL(s); } catch (_) { throw new Error('网址格式不正确，请以 https:// 或 http:// 开头'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('仅支持 http:// 或 https:// 网址');
  if (u.username || u.password) throw new Error('网址不能包含用户名或密码');
  if (!u.hostname) throw new Error('网址缺少域名');
  // PhET simulation pages (X-Frame-Options: SAMEORIGIN) are not embeddable; rewrite them to the
  // direct HTML5 simulation URL which PhET serves without frame blocking.
  const host = u.hostname.toLowerCase();
  if (host === 'phet.colorado.edu' || host === 'www.phet.colorado.edu') {
    const m = u.pathname.match(/^\/(?:[^/]+\/)?simulations\/([a-z0-9-]+)\/?$/);
    if (m) return `https://phet.colorado.edu/sims/html/${m[1]}/latest/${m[1]}_zh_CN.html`;
  }
  return u.toString();
}

/** Return the PhET HTML5 slug of a normalized sim URL, or '' when it is not a PhET sim URL. */
function phetSlugFromUrl(url) {
  try {
    const u = new URL(String(url));
    if (u.hostname.toLowerCase() !== 'phet.colorado.edu') return '';
    const m = u.pathname.match(/^\/sims\/html\/([a-z0-9-]+)\//);
    return m ? m[1] : '';
  } catch (_) {
    return '';
  }
}

function titleFromHtml(entryPath, fallback) {
  try {
    const fd = fs.openSync(entryPath, 'r');
    const buf = Buffer.alloc(256 * 1024);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    const head = buf.toString('utf8', 0, n);
    const m = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (m) {
      const title = cleanName(decodeEntities(m[1].replace(/<[^>]*>/g, ' ')));
      if (title) return title;
    }
  } catch (_) { /* fall back to filename */ }
  const base = cleanName(path.basename(fallback, path.extname(fallback)));
  return base || '未命名实验';
}

function readHead(entryPath) {
  try {
    const fd = fs.openSync(entryPath, 'r');
    const buf = Buffer.alloc(LIMITS.scanBytes);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    return buf.toString('utf8', 0, n);
  } catch (_) {
    return '';
  }
}

function analyzeHtml(entryPath, opts) {
  const options = opts || {};
  const text = readHead(entryPath);
  const hosts = new Set();
  let externalCount = 0;

  const addUrl = (raw) => {
    let u = String(raw || '').trim();
    if (u.startsWith('//')) u = `https:${u}`;
    try {
      const host = new URL(u).host;
      if (host) hosts.add(host);
    } catch (_) { /* ignore malformed url */ }
    externalCount += 1;
  };

  const patterns = [
    /(?:src|href|poster|data|action)\s*=\s*["'](https?:\/\/[^"'\s>]+|\/\/[^"'\s>]+)/gi,
    /url\(\s*["']?(https?:\/\/[^"')\s]+|\/\/[^"')\s]+)/gi,
    /@import\s+(?:url\(\s*)?["'](https?:\/\/[^"']+|\/\/[^"']+)/gi,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(text)) !== null) addUrl(m[1]);
  }

  let relativeAssets = false;
  if (options.checkRelative) {
    const assetRe = [/\bsrc\s*=\s*["']([^"']+)["']/gi];
    let m;
    while ((m = assetRe[0].exec(text)) !== null) {
      const val = m[1].trim();
      if (!val || val.startsWith('#') || val.startsWith('{{')) continue;
      if (/^(?:https?:|\/\/|data:|blob:|about:|javascript:|lab:)/i.test(val)) continue;
      relativeAssets = true;
      break;
    }
    if (!relativeAssets) {
      const linkRe = /<link\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi;
      while ((m = linkRe.exec(text)) !== null) {
        const val = m[1].trim();
        if (!val || val.startsWith('#') || val.startsWith('{{')) continue;
        if (/^(?:https?:|\/\/|data:|blob:|about:|javascript:|lab:)/i.test(val)) continue;
        relativeAssets = true;
        break;
      }
    }
  }

  return {
    externalCount,
    externalHosts: Array.from(hosts).slice(0, 6),
    relativeAssets,
  };
}

function isInside(root, target) {
  const rootResolved = path.resolve(root);
  const targetResolved = path.resolve(target);
  const prefix = rootResolved.endsWith(path.sep) ? rootResolved : rootResolved + path.sep;
  return targetResolved === rootResolved || targetResolved.startsWith(prefix);
}

function safeZipName(rawName) {
  let name = String(rawName || '').replace(/\\/g, '/');
  if (name.startsWith('/')) throw new Error('ZIP 包含绝对路径，已拒绝导入');
  if (/^[a-zA-Z]:/.test(name)) throw new Error('ZIP 包含盘符路径，已拒绝导入');
  const parts = [];
  for (const seg of name.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') throw new Error('ZIP 包含路径穿越（..），已拒绝导入');
    parts.push(seg);
  }
  return parts.join('/');
}

class Library {
  constructor(dir, opts) {
    this.dir = path.resolve(dir);
    this.metaFile = path.join(this.dir, 'library.json');
    this.labs = [];
    fs.mkdirSync(this.dir, { recursive: true });
    this.load();
  }

  load() {
    let meta = null;
    try {
      if (fs.existsSync(this.metaFile)) {
        meta = JSON.parse(fs.readFileSync(this.metaFile, 'utf8'));
      }
    } catch (err) {
      try {
        fs.renameSync(this.metaFile, `${this.metaFile}.corrupt-${Date.now()}`);
      } catch (_) { /* ignore */ }
      meta = null;
    }
    const rawLabs = meta && Array.isArray(meta.labs) ? meta.labs : [];
    const valid = [];
    for (const item of rawLabs) {
      if (!item || typeof item.id !== 'string' || !/^[a-z0-9-]+$/.test(item.id)) continue;
      const sourceType = SOURCE_TYPES.includes(item.sourceType) ? item.sourceType : 'file';
      if (sourceType === 'url') {
        let url;
        try { url = normalizeLabUrl(item.url); } catch (_) { continue; }
        const subjects = Array.isArray(item.subjects) ? item.subjects.filter((k) => SUBJECT_KEYS.includes(k)) : [];
        let subject = SUBJECT_KEYS.includes(item.subject) ? item.subject : (subjects[0] || '');
        if (!subjects.length && subject) subjects.push(subject);
        const keywords = Array.isArray(item.keywords)
          ? item.keywords.filter((k) => typeof k === 'string' && k.trim()).map((k) => k.trim()).slice(0, 24)
          : [];
        let cacheOk = false;
        if (item.builtin === PHET_BUILTIN) {
          try {
            const st = fs.statSync(path.join(this.dir, item.id, 'index.html'));
            cacheOk = st.isFile() && st.size > 0;
          } catch (_) { /* no offline copy yet */ }
        }
        valid.push({
          id: item.id,
          name: cleanName(item.name) || new URL(url).host,
          sourceType: 'url',
          sourceName: new URL(url).host,
          url,
          importedAt: Number.isFinite(item.importedAt) ? item.importedAt : Date.now(),
          entry: '',
          sizeBytes: 0,
          warnings: emptyWarnings(),
          builtin: item.builtin === PHET_BUILTIN ? PHET_BUILTIN : '',
          subject,
          subjects,
          phetOrder: Number.isFinite(item.phetOrder) ? item.phetOrder : -1,
          keywords,
          phetCachedAt: cacheOk && Number.isFinite(item.phetCachedAt) ? item.phetCachedAt : 0,
          phetCacheBytes: cacheOk && Number.isFinite(item.phetCacheBytes) ? item.phetCacheBytes : 0,
        });
        continue;
      }
      const dir = path.join(this.dir, item.id);
      const entry = typeof item.entry === 'string' && item.entry ? item.entry : 'index.html';
      if (!fs.existsSync(dir) || !fs.existsSync(path.join(dir, entry))) continue;
      valid.push({
        id: item.id,
        name: cleanName(item.name) || '未命名实验',
        sourceType,
        sourceName: typeof item.sourceName === 'string' ? item.sourceName : '',
        importedAt: Number.isFinite(item.importedAt) ? item.importedAt : Date.now(),
        entry,
        sizeBytes: Number.isFinite(item.sizeBytes) ? item.sizeBytes : 0,
        warnings: {
          externalCount: Number.isFinite(item.warnings && item.warnings.externalCount) ? item.warnings.externalCount : 0,
          externalHosts: Array.isArray(item.warnings && item.warnings.externalHosts) ? item.warnings.externalHosts.slice(0, 6) : [],
          relativeAssets: !!(item.warnings && item.warnings.relativeAssets),
        },
      });
    }
    const changed = valid.length !== rawLabs.length;
    this.labs = valid;
    if (changed || !meta) this.saveMeta();
  }

  saveMeta() {
    const payload = { version: 1, labs: this.labs };
    const tmp = `${this.metaFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    try {
      fs.renameSync(tmp, this.metaFile);
    } catch (_) {
      fs.copyFileSync(tmp, this.metaFile);
      try { fs.unlinkSync(tmp); } catch (__) { /* ignore */ }
    }
  }

  sorted() {
    return this.labs.slice().sort((a, b) => b.importedAt - a.importedAt);
  }

  list() {
    return this.sorted().map((lab) => this.publicLab(lab));
  }

  publicLab(lab) {
    const isUrl = lab.sourceType === 'url';
    return {
      id: lab.id,
      name: lab.name,
      sourceType: lab.sourceType,
      sourceName: lab.sourceName,
      importedAt: lab.importedAt,
      entry: lab.entry,
      url: isUrl ? lab.url : '',
      host: isUrl ? (lab.sourceName || '') : '',
      sizeBytes: lab.sizeBytes,
      warnings: Object.assign({}, lab.warnings),
      builtin: isUrl && lab.builtin === PHET_BUILTIN ? PHET_BUILTIN : '',
      subject: isUrl && SUBJECT_KEYS.includes(lab.subject) ? lab.subject : '',
      subjects: isUrl && Array.isArray(lab.subjects) ? lab.subjects.filter((k) => SUBJECT_KEYS.includes(k)) : [],
      phetOrder: isUrl && Number.isFinite(lab.phetOrder) ? lab.phetOrder : -1,
      keywords: Array.isArray(lab.keywords) ? lab.keywords.slice() : [],
      cached: isUrl && lab.builtin === PHET_BUILTIN && lab.phetCachedAt > 0,
      cacheBytes: isUrl && Number.isFinite(lab.phetCacheBytes) ? lab.phetCacheBytes : 0,
    };
  }

  get(id) {
    return this.labs.find((lab) => lab.id === id) || null;
  }

  labDir(id) {
    return path.join(this.dir, id);
  }

  entryPath(lab) {
    return path.join(this.dir, lab.id, lab.entry);
  }

  /* --------------------------- PhET offline cache --------------------------- */

  hasPhetCache(lab) {
    if (!lab || lab.sourceType !== 'url' || lab.builtin !== PHET_BUILTIN) return false;
    if (!(lab.phetCachedAt > 0)) return false;
    try {
      const st = fs.statSync(path.join(this.labDir(lab.id), 'index.html'));
      return st.isFile() && st.size > 0;
    } catch (_) {
      return false;
    }
  }

  savePhetCache(id, buffer) {
    const lab = this.get(id);
    if (!lab || lab.builtin !== PHET_BUILTIN) throw new Error('仅支持缓存 PhET 内置在线实验');
    if (!Buffer.isBuffer(buffer) || buffer.length < 80 * 1024) throw new Error('下载的离线副本内容异常');
    const dir = this.labDir(id);
    if (!isInside(this.dir, dir)) throw new Error('非法路径');
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, 'index.html');
    const tmp = `${dest}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(tmp, buffer);
      try { fs.renameSync(tmp, dest); } catch (_) {
        fs.copyFileSync(tmp, dest);
        try { fs.unlinkSync(tmp); } catch (__) { /* ignore */ }
      }
    } catch (err) {
      try { fs.unlinkSync(tmp); } catch (__) { /* ignore */ }
      throw err;
    }
    lab.phetCachedAt = Date.now();
    lab.phetCacheBytes = buffer.length;
    this.saveMeta();
    return { ok: true, bytes: buffer.length, cachedAt: lab.phetCachedAt };
  }

  clearPhetCache(id) {
    const lab = this.get(id);
    if (!lab) return false;
    const dir = this.labDir(id);
    if (isInside(this.dir, dir)) {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* ignore */ }
    }
    lab.phetCachedAt = 0;
    lab.phetCacheBytes = 0;
    this.saveMeta();
    return true;
  }

  makeStaging(id) {
    const staging = path.join(this.dir, `.tmp-${id}`);
    fs.rmSync(staging, { recursive: true, force: true });
    fs.mkdirSync(staging, { recursive: true });
    return staging;
  }

  commitStaging(id, staging) {
    const finalDir = this.labDir(id);
    fs.rmSync(finalDir, { recursive: true, force: true });
    fs.renameSync(staging, finalDir);
  }

  addLab(meta) {
    this.labs.push(meta);
    this.saveMeta();
    return this.publicLab(meta);
  }

  addUrlLab(rawUrl, rawName, extra) {
    const url = normalizeLabUrl(rawUrl);
    const host = new URL(url).host;
    const name = cleanName(rawName) || cleanName(host) || '在线实验';
    const ex = extra && typeof extra === 'object' ? extra : {};
    const meta = {
      id: typeof ex.id === 'string' && /^[a-z0-9-]+$/.test(ex.id) ? ex.id : crypto.randomUUID(),
      name,
      sourceType: 'url',
      sourceName: host,
      url,
      importedAt: Date.now(),
      entry: '',
      sizeBytes: 0,
      warnings: emptyWarnings(),
    };
    if (ex.builtin === PHET_BUILTIN) {
      const subjects = Array.isArray(ex.subjects) ? ex.subjects.filter((k) => SUBJECT_KEYS.includes(k)) : [];
      const subject = SUBJECT_KEYS.includes(ex.subject) ? ex.subject : (subjects[0] || '');
      if (!subject || !subjects.length) throw new Error('内置实验学科信息不完整');
      meta.sourceName = 'phet.colorado.edu';
      meta.builtin = PHET_BUILTIN;
      meta.subject = subject;
      meta.subjects = subjects;
      meta.phetOrder = Number.isFinite(ex.phetOrder) ? ex.phetOrder : -1;
      meta.keywords = Array.isArray(ex.keywords) ? ex.keywords.slice(0, 24) : [];
      meta.phetCachedAt = 0;
      meta.phetCacheBytes = 0;
    }
    return this.addLab(meta);
  }

  /** Refresh knowledge-point keywords on already imported PhET entries after a catalog update. */
  syncPhetKeywords(sims) {
    const bySlug = new Map((sims || []).map((s) => [s.slug, s]));
    let changed = false;
    for (const lab of this.labs) {
      if (lab.builtin !== PHET_BUILTIN) continue;
      const slug = lab.id.replace(/^phet-/, '');
      const sim = bySlug.get(slug);
      if (!sim) continue;
      const keywords = Array.isArray(sim.keywords) ? sim.keywords.slice(0, 24) : [];
      if (JSON.stringify(lab.keywords || []) !== JSON.stringify(keywords)) {
        lab.keywords = keywords;
        changed = true;
      }
    }
    if (changed) this.saveMeta();
    return changed;
  }

  /** Batch-import PhET built-in URLs (idempotent by deterministic id phet-<slug>). */
  importPhetCatalog(sims) {
    const added = [];
    let changed = false;
    for (const sim of sims || []) {
      if (!sim || typeof sim !== 'object') continue;
      const slug = String(sim.slug || '');
      if (!/^[a-z0-9-]+$/.test(slug)) continue;
      const id = `phet-${slug}`;
      if (this.get(id)) continue;
      const subject = SUBJECT_KEYS.includes(sim.subject) ? sim.subject : '';
      const subjects = Array.isArray(sim.subjects) ? sim.subjects.filter((k) => SUBJECT_KEYS.includes(k)) : [];
      if (!subject || !subjects.length) continue;
      let url;
      try { url = normalizeLabUrl(sim.url); } catch (_) { continue; }
      const order = Number.isFinite(sim.order) ? sim.order : 0;
      const meta = {
        id,
        name: cleanName(sim.title || sim.name) || 'PhET 在线实验',
        sourceType: 'url',
        sourceName: 'phet.colorado.edu',
        url,
        importedAt: 1500000000000 + order,
        entry: '',
        sizeBytes: 0,
        warnings: emptyWarnings(),
        builtin: PHET_BUILTIN,
        subject,
        subjects,
        phetOrder: order,
        keywords: Array.isArray(sim.keywords) ? sim.keywords.slice(0, 24) : [],
        phetCachedAt: 0,
        phetCacheBytes: 0,
      };
      this.labs.push(meta);
      added.push(this.publicLab(meta));
      changed = true;
    }
    if (changed) this.saveMeta();
    return added;
  }

  rename(id, rawName) {
    const lab = this.get(id);
    if (!lab) return { ok: false, error: '实验不存在' };
    const name = cleanName(rawName);
    if (!name) return { ok: false, error: '名称不能为空' };
    lab.name = name;
    this.saveMeta();
    return { ok: true, lab: this.publicLab(lab) };
  }

  remove(id) {
    const lab = this.get(id);
    if (!lab) return { ok: false, error: '实验不存在' };
    const dir = this.labDir(id);
    if (isInside(this.dir, dir) && fs.existsSync(dir)) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch (err) {
        return { ok: false, error: `无法删除实验副本：${err.message}` };
      }
    }
    this.labs = this.labs.filter((item) => item.id !== id);
    this.saveMeta();
    return { ok: true };
  }

  importHtmlFile(filePath) {
    const src = path.resolve(filePath);
    const ext = path.extname(src).toLowerCase();
    if (ext !== '.html' && ext !== '.htm') throw new Error('仅支持 .html 或 .htm 文件');
    const stat = fs.statSync(src);
    if (!stat.isFile()) throw new Error('不是有效的 HTML 文件');
    if (stat.size > LIMITS.maxHtmlFile) throw new Error('HTML 文件超过 200 MB 上限');

    const id = crypto.randomUUID();
    const staging = this.makeStaging(id);
    try {
      const dest = path.join(staging, 'index.html');
      fs.copyFileSync(src, dest);
      const warnings = analyzeHtml(dest, { checkRelative: true });
      const meta = {
        id,
        name: titleFromHtml(dest, src),
        sourceType: 'file',
        sourceName: path.basename(src),
        importedAt: Date.now(),
        entry: 'index.html',
        sizeBytes: stat.size,
        warnings,
      };
      this.commitStaging(id, staging);
      return this.addLab(meta);
    } catch (err) {
      fs.rmSync(staging, { recursive: true, force: true });
      throw err;
    }
  }

  copyTreeSafe(srcRoot, destRoot, counter) {
    const entries = fs.readdirSync(srcRoot, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.join(srcRoot, entry.name);
      const destPath = path.join(destRoot, entry.name);
      const rel = path.relative(srcRoot, srcPath).replace(/\\/g, '/');
      if (!isInside(srcRoot, srcPath)) throw new Error('检测到非法路径');
      if (entry.isSymbolicLink()) continue; // never follow links outside the selected folder
      if (entry.isDirectory()) {
        fs.mkdirSync(destPath, { recursive: true });
        this.copyTreeSafe(srcPath, destPath, counter);
      } else if (entry.isFile()) {
        const st = fs.statSync(srcPath);
        counter.files += 1;
        counter.bytes += st.size;
        if (counter.files > LIMITS.maxFiles) throw new Error('文件夹内文件数量超过 5000 个上限');
        if (st.size > LIMITS.maxSingleFile) throw new Error(`文件过大（超过 200 MB）：${rel}`);
        if (counter.bytes > LIMITS.maxTotalBytes) throw new Error('文件夹总大小超过 800 MB 上限');
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }

  findEntryName(dir) {
    let names = [];
    try { names = fs.readdirSync(dir); } catch (_) { return null; }
    for (const want of INDEX_NAMES) {
      const hit = names.find((n) => n.toLowerCase() === want && fs.statSync(path.join(dir, n)).isFile());
      if (hit) return hit;
    }
    return null;
  }

  importFolder(folderPath, preferredEntry) {
    const src = path.resolve(folderPath);
    if (!fs.existsSync(src) || !fs.statSync(src).isDirectory()) throw new Error('所选路径不是文件夹');
    let entry = this.findEntryName(src);
    if (typeof preferredEntry === 'string' && preferredEntry) {
      const base = path.basename(preferredEntry);
      if (/\.html?$/i.test(base) && fs.existsSync(path.join(src, base)) && fs.statSync(path.join(src, base)).isFile()) {
        entry = base;
      }
    }
    if (!entry) throw new Error('所选文件夹根目录缺少 index.html 入口文件。请选择直接包含 index.html 的文件夹。');

    const id = crypto.randomUUID();
    const staging = this.makeStaging(id);
    try {
      const counter = { files: 0, bytes: 0 };
      this.copyTreeSafe(src, staging, counter);
      if (!fs.existsSync(path.join(staging, entry))) throw new Error('入口文件复制失败');
      const destEntry = path.join(staging, entry);
      const warnings = analyzeHtml(destEntry, { checkRelative: false });
      const meta = {
        id,
        name: titleFromHtml(destEntry, path.basename(src)),
        sourceType: 'folder',
        sourceName: path.basename(src),
        importedAt: Date.now(),
        entry,
        sizeBytes: counter.bytes,
        warnings,
      };
      this.commitStaging(id, staging);
      return this.addLab(meta);
    } catch (err) {
      fs.rmSync(staging, { recursive: true, force: true });
      throw err;
    }
  }

  importZip(zipPath) {
    const src = path.resolve(zipPath);
    if (path.extname(src).toLowerCase() !== '.zip') throw new Error('仅支持 .zip 压缩包');
    const st = fs.statSync(src);
    if (!st.isFile()) throw new Error('不是有效的 ZIP 文件');
    if (st.size > LIMITS.maxZipFile) throw new Error('ZIP 文件超过 300 MB 上限');

    let zip;
    try { zip = new AdmZip(src); } catch (err) { throw new Error('无法读取 ZIP 压缩包，文件可能已损坏'); }
    const entries = zip.getEntries();
    if (!entries.length) throw new Error('ZIP 压缩包为空');

    // Validate every entry path before extracting anything.
    const normalized = [];
    for (const entry of entries) {
      const safeName = safeZipName(entry.entryName);
      if (!safeName) continue;
      if (safeName.startsWith('__MACOSX/') || path.basename(safeName) === '.DS_Store' || path.basename(safeName) === 'Thumbs.db') continue;
      normalized.push({ entry, name: safeName });
    }

    const candidates = normalized
      .filter(({ name }) => {
        const base = name.split('/').pop().toLowerCase();
        return base === 'index.html' || base === 'index.htm';
      })
      .sort((a, b) => {
        const da = a.name.split('/').length;
        const db = b.name.split('/').length;
        if (da !== db) return da - db;
        const aHtml = a.name.toLowerCase().endsWith('index.html') ? 0 : 1;
        const bHtml = b.name.toLowerCase().endsWith('index.html') ? 0 : 1;
        if (aHtml !== bHtml) return aHtml - bHtml;
        return a.name.length - b.name.length;
      });

    if (!candidates.length) throw new Error('ZIP 内未找到 index.html 入口文件（需位于根目录或子文件夹内）');
    const chosen = candidates[0].name;
    const prefix = chosen.includes('/') ? chosen.slice(0, chosen.lastIndexOf('/') + 1) : '';
    const entryRel = chosen.slice(prefix.length);

    let declaredTotal = 0;
    let fileCount = 0;
    for (const { entry, name } of normalized) {
      if (!name.startsWith(prefix)) continue;
      const rel = name.slice(prefix.length);
      if (!rel) continue;
      if (entry.isDirectory) continue;
      fileCount += 1;
      if (fileCount > LIMITS.maxFiles) throw new Error('ZIP 内文件数量超过 5000 个上限');
      const declared = Number(entry.header && entry.header.size) || 0;
      if (declared > LIMITS.maxSingleFile) throw new Error(`ZIP 内单个文件过大（超过 200 MB）：${rel}`);
      declaredTotal += declared;
      if (declaredTotal > LIMITS.maxTotalBytes) throw new Error('ZIP 解压后总大小超过 800 MB 上限');
    }

    const id = crypto.randomUUID();
    const staging = this.makeStaging(id);
    let written = 0;
    try {
      for (const { entry, name } of normalized) {
        if (!name.startsWith(prefix)) continue;
        const rel = name.slice(prefix.length);
        if (!rel) continue;
        const dest = path.resolve(staging, rel);
        if (!isInside(staging, dest)) throw new Error('ZIP 包含非法路径，已拒绝导入');
        if (entry.isDirectory) {
          fs.mkdirSync(dest, { recursive: true });
          continue;
        }
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        const data = entry.getData();
        if (data.length > LIMITS.maxSingleFile) throw new Error(`ZIP 内单个文件解压后过大（超过 200 MB）：${rel}`);
        written += data.length;
        if (written > LIMITS.maxTotalBytes) throw new Error('ZIP 解压后总大小超过 800 MB 上限');
        fs.writeFileSync(dest, data);
      }
      const destEntry = path.join(staging, entryRel);
      if (!fs.existsSync(destEntry)) throw new Error('入口文件解压失败');
      const warnings = analyzeHtml(destEntry, { checkRelative: false });
      const meta = {
        id,
        name: titleFromHtml(destEntry, path.basename(src, '.zip')),
        sourceType: 'zip',
        sourceName: path.basename(src),
        importedAt: Date.now(),
        entry: entryRel,
        sizeBytes: written,
        warnings,
      };
      this.commitStaging(id, staging);
      return this.addLab(meta);
    } catch (err) {
      fs.rmSync(staging, { recursive: true, force: true });
      throw err;
    }
  }

  exportLabPack(labId, rawDest) {
    const lab = this.get(labId);
    if (!lab) throw new Error('实验不存在');
    const dest = path.resolve(rawDest);
    const manifest = {
      kind: PACK_KIND,
      version: 1,
      app: 'LabFloat',
      exportedAt: Date.now(),
      name: lab.name,
      sourceType: lab.sourceType,
    };
    const zip = new AdmZip();
    if (lab.sourceType === 'url') {
      manifest.url = lab.url;
      manifest.entry = '';
    } else {
      const root = path.resolve(this.labDir(lab.id));
      const entry = String(lab.entry || '').replace(/\\/g, '/');
      if (!entry || !fs.existsSync(path.join(root, entry))) throw new Error('入口文件不存在，无法导出');
      manifest.entry = entry;
      let files = 0;
      let bytes = 0;
      const walk = (absDir, relDir) => {
        for (const ent of fs.readdirSync(absDir, { withFileTypes: true })) {
          const abs = path.join(absDir, ent.name);
          if (!isInside(root, abs)) throw new Error('检测到非法路径');
          if (ent.isSymbolicLink()) continue;
          const rel = relDir ? `${relDir}/${ent.name}` : ent.name;
          if (ent.isDirectory()) {
            walk(abs, rel);
          } else if (ent.isFile()) {
            const st = fs.statSync(abs);
            files += 1;
            bytes += st.size;
            if (files > LIMITS.maxFiles) throw new Error('实验文件数量超过上限，无法导出');
            if (bytes > LIMITS.maxPackBytes) throw new Error('实验超过 400 MB 上限，无法导出为实验包');
            zip.addFile(`content/${rel}`, fs.readFileSync(abs));
          }
        }
      };
      walk(root, '');
    }
    zip.addFile('labpack.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'));
    const tmp = `${dest}.${process.pid}.tmp`;
    try {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      zip.writeZip(tmp);
      try {
        fs.renameSync(tmp, dest);
      } catch (_) {
        fs.copyFileSync(tmp, dest);
        try { fs.unlinkSync(tmp); } catch (__) { /* ignore */ }
      }
    } catch (err) {
      try { fs.unlinkSync(tmp); } catch (_) { /* ignore */ }
      throw err;
    }
    return { ok: true, path: dest, name: lab.name };
  }

  importLabPack(zipPath) {
    const src = path.resolve(zipPath);
    if (path.extname(src).toLowerCase() !== '.labpack') throw new Error('仅支持 .labpack 实验包');
    const st = fs.statSync(src);
    if (!st.isFile()) throw new Error('不是有效的实验包文件');
    if (st.size > LIMITS.maxZipFile) throw new Error('实验包超过 300 MB 上限');

    let zip;
    try { zip = new AdmZip(src); } catch (err) { throw new Error('无法读取实验包，文件可能已损坏'); }
    const entries = zip.getEntries();
    if (!entries.length) throw new Error('实验包为空');
    const manifestEntry = entries.find((e) => !e.isDirectory && e.entryName === 'labpack.json');
    if (!manifestEntry) throw new Error('不是有效的 LabFloat 实验包（缺少 labpack.json）');

    let manifest;
    try {
      const raw = manifestEntry.getData();
      if (raw.length > LIMITS.maxPackManifest) throw new Error('too large');
      manifest = JSON.parse(raw.toString('utf8'));
    } catch (_) {
      throw new Error('实验包清单损坏，无法读取');
    }
    if (!manifest || manifest.kind !== PACK_KIND) throw new Error('不是有效的 LabFloat 实验包');
    if (manifest.version !== 1) throw new Error('不支持的实验包版本');
    const name = cleanName(manifest.name) || '导入的实验';

    if (manifest.url !== undefined) {
      return this.addUrlLab(manifest.url, name);
    }

    let entry;
    try {
      entry = safeZipName(manifest.entry);
    } catch (_) {
      throw new Error('实验包入口路径非法，已拒绝导入');
    }
    if (!entry || entry.endsWith('/')) throw new Error('实验包缺少有效的入口文件信息');

    const normalized = [];
    for (const item of entries) {
      const safeName = safeZipName(item.entryName);
      if (!safeName || !safeName.startsWith('content/')) continue;
      if (safeName.startsWith('__MACOSX/') || path.basename(safeName) === '.DS_Store' || path.basename(safeName) === 'Thumbs.db') continue;
      normalized.push({ entry: item, name: safeName });
    }

    let declaredTotal = 0;
    let fileCount = 0;
    for (const { entry: item, name: entryName } of normalized) {
      const rel = entryName.slice('content/'.length);
      if (!rel || item.isDirectory) continue;
      fileCount += 1;
      if (fileCount > LIMITS.maxFiles) throw new Error('实验包内文件数量超过 5000 个上限');
      const declared = Number(item.header && item.header.size) || 0;
      if (declared > LIMITS.maxSingleFile) throw new Error(`实验包内单个文件过大（超过 200 MB）：${rel}`);
      declaredTotal += declared;
      if (declaredTotal > LIMITS.maxTotalBytes) throw new Error('实验包解压后总大小超过 800 MB 上限');
    }

    const id = crypto.randomUUID();
    const staging = this.makeStaging(id);
    let written = 0;
    try {
      for (const { entry: item, name: entryName } of normalized) {
        const rel = entryName.slice('content/'.length);
        if (!rel) continue;
        const dest = path.resolve(staging, rel);
        if (!isInside(staging, dest)) throw new Error('实验包包含非法路径，已拒绝导入');
        if (item.isDirectory) {
          fs.mkdirSync(dest, { recursive: true });
          continue;
        }
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        const data = item.getData();
        if (data.length > LIMITS.maxSingleFile) throw new Error(`实验包内单个文件解压后过大（超过 200 MB）：${rel}`);
        written += data.length;
        if (written > LIMITS.maxTotalBytes) throw new Error('实验包解压后总大小超过 800 MB 上限');
        fs.writeFileSync(dest, data);
      }
      const destEntry = path.resolve(staging, entry);
      if (!isInside(staging, destEntry) || !fs.existsSync(destEntry) || !fs.statSync(destEntry).isFile()) {
        throw new Error('实验包缺少入口文件，无法导入');
      }
      const warnings = analyzeHtml(destEntry, { checkRelative: false });
      const meta = {
        id,
        name: name || titleFromHtml(destEntry, '导入的实验'),
        sourceType: 'pack',
        sourceName: '实验包',
        importedAt: Date.now(),
        entry,
        sizeBytes: written,
        warnings,
      };
      this.commitStaging(id, staging);
      return this.addLab(meta);
    } catch (err) {
      fs.rmSync(staging, { recursive: true, force: true });
      throw err;
    }
  }

  /** Export every lab copy plus settings into one .labbackup zip (PhET offline caches are re-downloaded on demand). */
  exportBackup(rawDest, settings, extras) {
    const dest = path.resolve(rawDest);
    const manifest = {
      kind: BACKUP_KIND,
      version: 1,
      app: 'LabFloat',
      exportedAt: Date.now(),
      settings: settings && typeof settings === 'object' ? settings : {},
      labs: [],
    };
    const zip = new AdmZip();
    let files = 0;
    let bytes = 0;
    for (const lab of this.labs) {
      const copy = Object.assign({}, lab);
      copy.phetCachedAt = 0;
      copy.phetCacheBytes = 0;
      manifest.labs.push(copy);
      if (lab.sourceType === 'url' || lab.builtin === PHET_BUILTIN) continue;
      const root = path.resolve(this.labDir(lab.id));
      if (!isInside(this.dir, root) || !fs.existsSync(root)) continue;
      const walk = (absDir, relDir) => {
        for (const ent of fs.readdirSync(absDir, { withFileTypes: true })) {
          const abs = path.join(absDir, ent.name);
          if (!isInside(root, abs)) throw new Error('检测到非法路径');
          if (ent.isSymbolicLink()) continue;
          const rel = relDir ? `${relDir}/${ent.name}` : ent.name;
          if (ent.isDirectory()) {
            walk(abs, rel);
          } else if (ent.isFile()) {
            const st = fs.statSync(abs);
            files += 1;
            bytes += st.size;
            if (files > BACKUP_LIMITS.maxFiles) throw new Error('实验文件数量超过整库备份上限（20000 个）');
            if (bytes > BACKUP_LIMITS.maxTotalBytes) throw new Error('整库备份总大小超过 1200 MB 上限');
            zip.addFile(`content/${lab.id}/${rel}`, fs.readFileSync(abs));
          }
        }
      };
      walk(root, '');
    }
    if (extras && typeof extras === 'object') {
      for (const key of Object.keys(extras)) {
        if (!/^[a-z0-9._-]+$/i.test(key)) continue;
        const val = extras[key];
        const buf = Buffer.isBuffer(val) ? val : Buffer.from(String(val), 'utf8');
        if (buf.length > 8 * 1024 * 1024) continue;
        zip.addFile(key, buf);
      }
    }
    zip.addFile('backup.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'));
    const tmp = `${dest}.${process.pid}.tmp`;
    try {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      zip.writeZip(tmp);
      try {
        fs.renameSync(tmp, dest);
      } catch (_) {
        fs.copyFileSync(tmp, dest);
        try { fs.unlinkSync(tmp); } catch (__) { /* ignore */ }
      }
    } catch (err) {
      try { fs.unlinkSync(tmp); } catch (_) { /* ignore */ }
      throw err;
    }
    return { ok: true, path: dest, count: manifest.labs.length, files, bytes };
  }

  /** Merge a .labbackup into the current library: existing lab ids are kept, missing labs are added. */
  importBackup(zipPath) {
    const src = path.resolve(zipPath);
    if (path.extname(src).toLowerCase() !== '.labbackup') throw new Error('仅支持 .labbackup 整库备份文件');
    const st = fs.statSync(src);
    if (!st.isFile()) throw new Error('不是有效的整库备份文件');
    if (st.size > BACKUP_LIMITS.maxTotalBytes) throw new Error('整库备份超过 1200 MB 上限');
    let zip;
    try { zip = new AdmZip(src); } catch (err) { throw new Error('无法读取整库备份，文件可能已损坏'); }
    const entries = zip.getEntries();
    if (!entries.length) throw new Error('整库备份为空');

    const normalized = [];
    for (const item of entries) {
      const safeName = safeZipName(item.entryName);
      if (!safeName) continue;
      if (safeName.startsWith('__MACOSX/') || path.basename(safeName) === '.DS_Store' || path.basename(safeName) === 'Thumbs.db') continue;
      normalized.push({ item, name: safeName });
    }
    const manifestEntry = normalized.find((x) => !x.item.isDirectory && x.name === 'backup.json');
    if (!manifestEntry) throw new Error('不是有效的 LabFloat 整库备份（缺少 backup.json）');
    let manifest;
    try {
      const raw = manifestEntry.item.getData();
      if (raw.length > BACKUP_LIMITS.maxManifest) throw new Error('too large');
      manifest = JSON.parse(raw.toString('utf8'));
    } catch (_) {
      throw new Error('整库备份清单损坏，无法读取');
    }
    if (!manifest || manifest.kind !== BACKUP_KIND) throw new Error('不是有效的 LabFloat 整库备份');
    if (manifest.version !== 1) throw new Error('不支持的整库备份版本');
    if (!Array.isArray(manifest.labs) || manifest.labs.length > 5000) throw new Error('整库备份的实验清单无效或过大');
    for (const raw of manifest.labs) {
      if (!raw || typeof raw !== 'object') continue;
      if (raw.sourceType === 'url') continue;
      try { safeZipName(raw.entry); } catch (_) { throw new Error('整库备份包含非法入口路径，已拒绝导入'); }
    }

    const filesById = new Map();
    let boardScenes = '';
    let fileCount = 0;
    let declaredTotal = 0;
    for (const { item, name } of normalized) {
      if (name === 'math-board.json' && !item.isDirectory) {
        const raw = item.getData();
        if (raw.length <= 8 * 1024 * 1024) boardScenes = raw.toString('utf8');
        continue;
      }
      if (name === 'backup.json' || !name.startsWith('content/')) continue;
      const rest = name.slice('content/'.length);
      const slash = rest.indexOf('/');
      if (slash <= 0) continue;
      const id = rest.slice(0, slash);
      let rel;
      try { rel = safeZipName(rest.slice(slash + 1)); } catch (_) { throw new Error('整库备份包含非法路径，已拒绝导入'); }
      if (!/^[a-z0-9-]+$/.test(id) || !rel || item.isDirectory) continue;
      fileCount += 1;
      if (fileCount > BACKUP_LIMITS.maxFiles) throw new Error('整库备份内文件数量超过上限');
      const declared = Number(item.header && item.header.size) || 0;
      if (declared > BACKUP_LIMITS.maxSingleFile) throw new Error(`整库备份内单个文件过大：${rel}`);
      declaredTotal += declared;
      if (declaredTotal > BACKUP_LIMITS.maxTotalBytes) throw new Error('整库备份解压后总大小超过 1200 MB 上限');
      if (!filesById.has(id)) filesById.set(id, []);
      filesById.get(id).push({ entry: item, rel });
    }

    let added = 0;
    let skipped = 0;
    const addedLabs = [];
    for (const raw of manifest.labs) {
      if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !/^[a-z0-9-]+$/.test(raw.id)) { skipped += 1; continue; }
      if (this.get(raw.id)) { skipped += 1; continue; }
      if (raw.sourceType === 'url') {
        let url;
        try { url = normalizeLabUrl(raw.url); } catch (_) { skipped += 1; continue; }
        const host = new URL(url).host;
        const subjects = Array.isArray(raw.subjects) ? raw.subjects.filter((k) => SUBJECT_KEYS.includes(k)) : [];
        let subject = SUBJECT_KEYS.includes(raw.subject) ? raw.subject : (subjects[0] || '');
        if (!subjects.length && subject) subjects.push(subject);
        const keywords = Array.isArray(raw.keywords)
          ? raw.keywords.filter((k) => typeof k === 'string' && k.trim()).map((k) => k.trim()).slice(0, 24)
          : [];
        const meta = {
          id: raw.id,
          name: cleanName(raw.name) || host,
          sourceType: 'url',
          sourceName: host,
          url,
          importedAt: Number.isFinite(raw.importedAt) ? raw.importedAt : Date.now(),
          entry: '',
          sizeBytes: 0,
          warnings: emptyWarnings(),
          builtin: raw.builtin === PHET_BUILTIN ? PHET_BUILTIN : '',
          subject,
          subjects,
          phetOrder: Number.isFinite(raw.phetOrder) ? raw.phetOrder : -1,
          keywords,
          phetCachedAt: 0,
          phetCacheBytes: 0,
        };
        this.labs.push(meta);
        addedLabs.push(this.publicLab(meta));
        added += 1;
        continue;
      }
      const labFiles = filesById.get(raw.id) || [];
      let entry;
      try { entry = safeZipName(raw.entry); } catch (_) { throw new Error('整库备份包含非法入口路径，已拒绝导入'); }
      if (!entry || entry.endsWith('/') || !labFiles.length) { skipped += 1; continue; }
      const id = raw.id;
      const staging = this.makeStaging(id);
      let written = 0;
      try {
        for (const f of labFiles) {
          const destPath = path.resolve(staging, f.rel);
          if (!isInside(staging, destPath)) throw new Error('整库备份包含非法路径，已拒绝导入');
          fs.mkdirSync(path.dirname(destPath), { recursive: true });
          const data = f.entry.getData();
          if (data.length > BACKUP_LIMITS.maxSingleFile) throw new Error(`整库备份内单个文件解压后过大：${f.rel}`);
          written += data.length;
          if (written > BACKUP_LIMITS.maxTotalBytes) throw new Error('整库备份解压后总大小超过 1200 MB 上限');
          fs.writeFileSync(destPath, data);
        }
        const destEntry = path.resolve(staging, entry);
        if (!isInside(staging, destEntry) || !fs.existsSync(destEntry) || !fs.statSync(destEntry).isFile()) {
          fs.rmSync(staging, { recursive: true, force: true });
          skipped += 1;
          continue;
        }
        const warnings = analyzeHtml(destEntry, { checkRelative: false });
        const sourceType = ['file', 'folder', 'zip', 'demo', 'pack'].includes(raw.sourceType) ? raw.sourceType : 'file';
        const meta = {
          id,
          name: cleanName(raw.name) || titleFromHtml(destEntry, '导入的实验'),
          sourceType,
          sourceName: typeof raw.sourceName === 'string' ? raw.sourceName : '',
          importedAt: Number.isFinite(raw.importedAt) ? raw.importedAt : Date.now(),
          entry,
          sizeBytes: written,
          warnings,
        };
        this.commitStaging(id, staging);
        this.labs.push(meta);
        addedLabs.push(this.publicLab(meta));
        added += 1;
      } catch (err) {
        fs.rmSync(staging, { recursive: true, force: true });
        throw err;
      }
    }
    if (added > 0) this.saveMeta();
    const settings = manifest.settings && typeof manifest.settings === 'object' ? manifest.settings : {};
    return { ok: true, added, skipped, settings, addedIds: addedLabs.map((l) => l.id), boardScenes };
  }

  importDemo(demoDir, opts) {
    opts = opts || {};
    const src = path.resolve(demoDir);
    const entry = this.findEntryName(src);
    if (!entry) return null;
    const id = crypto.randomUUID();
    const staging = this.makeStaging(id);
    try {
      const counter = { files: 0, bytes: 0 };
      this.copyTreeSafe(src, staging, counter);
      const destEntry = path.join(staging, entry);
      const warnings = analyzeHtml(destEntry, { checkRelative: false });
      const meta = {
        id,
        name: titleFromHtml(destEntry, opts.name || '示例实验'),
        sourceType: 'demo',
        sourceName: opts.sourceName || '内置示例',
        importedAt: Date.now(),
        entry,
        sizeBytes: counter.bytes,
        warnings,
      };
      this.commitStaging(id, staging);
      return this.addLab(meta);
    } catch (err) {
      fs.rmSync(staging, { recursive: true, force: true });
      throw err;
    }
  }
}

module.exports = {
  Library, analyzeHtml, titleFromHtml, cleanName, safeZipName, isInside, normalizeLabUrl, phetSlugFromUrl,
  emptyWarnings, LIMITS, PACK_KIND, BACKUP_KIND, SUBJECT_KEYS, PHET_BUILTIN,
};

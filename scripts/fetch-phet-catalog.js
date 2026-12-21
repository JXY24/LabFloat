'use strict';

// Regenerates assets/phet-sims.json from the official PhET metadata (zh_CN).
// Usage: node scripts/fetch-phet-catalog.js [--source=<local-metadata.json>]

const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'phet-sims.json');
const KEYWORDS = require('./phet-keywords');
const META_URL = 'https://phet.colorado.edu/services/metadata/1.3/simulations?locale=zh_CN';

const SUBJECTS = [
  { key: 'physics', label: '物理' },
  { key: 'chemistry', label: '化学' },
  { key: 'biology', label: '生物' },
  { key: 'math-and-statistics', label: '数学' },
  { key: 'earth-and-space', label: '地球科学' },
];
const SUBJECT_KEYS = SUBJECTS.map((s) => s.key);

// PhET tags many HTML5 sims with several official subjects; its first tag is not always the
// best fit for a single "任教学科" bucket, so a few cross-listed sims get a curated primary.
const PRIMARY_OVERRIDES = {
  'atomic-interactions': 'chemistry',
  'build-an-atom': 'chemistry',
  'curve-fitting': 'math-and-statistics',
  'diffusion': 'chemistry',
  'gas-properties': 'chemistry',
  'gases-intro': 'chemistry',
  'molecule-polarity': 'chemistry',
  'molecules-and-light': 'chemistry',
  'my-solar-system': 'earth-and-space',
  'ph-scale': 'chemistry',
  'plinko-probability': 'math-and-statistics',
  'states-of-matter': 'chemistry',
  'states-of-matter-basics': 'chemistry',
};

function loadSource(arg) {
  const hit = arg.find((a) => a.startsWith('--source='));
  if (hit) return Promise.resolve(JSON.parse(fs.readFileSync(path.resolve(hit.slice('--source='.length)), 'utf8')));
  return new Promise((resolve, reject) => {
    https.get(META_URL, { headers: { 'user-agent': 'LabFloat-catalog-builder' } }, (res) => {
      if (res.statusCode !== 200) { reject(new Error(`PhET metadata HTTP ${res.statusCode}`)); res.resume(); return; }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (err) { reject(err); }
      });
    }).on('error', reject);
  });
}

async function main() {
  const meta = await loadSource(process.argv.slice(2));
  const cats = meta.categories || {};
  const topOf = (id) => {
    let c = cats[String(id)];
    const seen = new Set();
    while (c && c.parent !== '' && Number(c.parent) !== 1 && !seen.has(c.id)) {
      seen.add(c.id);
      c = cats[String(c.parent)];
    }
    return c && SUBJECT_KEYS.includes(c.name) ? c.name : '';
  };

  const sims = [];
  for (const project of Object.values(meta.projects || {})) {
    if (!project || project.type !== 2) continue; // type 2 = HTML5 simulation project
    const sim = project.simulations && project.simulations[0];
    if (!sim) continue;
    const loc = sim.localizedSimulations && sim.localizedSimulations.zh_CN;
    const rawSlug = String(project.name || '').replace(/^html\//, '');
    if (!loc || !/^[a-z0-9-]+$/.test(rawSlug)) continue;
    const title = String(loc.title || '').replace(/\s+/g, ' ').trim();
    if (!title) continue;
    const subjects = [];
    for (const id of sim.subjects || []) {
      const key = topOf(id);
      if (key && !subjects.includes(key)) subjects.push(key);
    }
    if (!subjects.length) continue;
    const primary = PRIMARY_OVERRIDES[rawSlug] && subjects.includes(PRIMARY_OVERRIDES[rawSlug]) ? PRIMARY_OVERRIDES[rawSlug] : subjects[0];
    sims.push({
      slug: rawSlug,
      title,
      subject: primary,
      subjects,
      url: `https://phet.colorado.edu/sims/html/${rawSlug}/latest/${rawSlug}_zh_CN.html`,
      keywords: Array.isArray(KEYWORDS[rawSlug]) ? KEYWORDS[rawSlug].slice() : [],
    });
  }

  const subjectRank = new Map(SUBJECT_KEYS.map((k, i) => [k, i]));
  sims.sort((a, b) => (subjectRank.get(a.subject) - subjectRank.get(b.subject)) || a.title.localeCompare(b.title, 'zh-Hans-CN'));
  sims.forEach((sim, index) => { sim.order = index; });

  const counts = {};
  for (const key of SUBJECT_KEYS) counts[key] = sims.filter((s) => s.subjects.includes(key)).length;
  const catalog = {
    source: 'PhET Interactive Simulations, University of Colorado Boulder',
    sourceUrl: 'https://phet.colorado.edu/zh_CN/simulations/filter?type=html',
    license: 'CC BY-NC 4.0 (https://phet.colorado.edu/en/licensing)',
    locale: 'zh_CN',
    generatedAt: new Date().toISOString().slice(0, 10),
    subjects: SUBJECTS,
    subjectCounts: counts,
    simulations: sims,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(catalog, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ file: OUT, sims: sims.length, subjectCounts: counts, primaryCounts: Object.fromEntries(SUBJECT_KEYS.map((k) => [k, sims.filter((s) => s.subject === k).length])) }, null, 2));
}

main().catch((err) => { console.error(err); process.exit(1); });

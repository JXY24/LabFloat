'use strict';

const assert = require('assert');
const {
  PAD, ICON, PEEK, PRESETS, fitSize, clampRectToWA, clampVisibleOrigin, clampIconToWA,
  panelOuter, iconOuter, iconPosFromPanel, panelFromIcon, presetRect, resizeRect, closestPresetId,
  dockSide, peekIconPos, isPointInRect, mapRectToWA,
} = require('../src/main/geometry');
const { safeZipName, isInside, normalizeLabUrl, phetSlugFromUrl, SUBJECT_KEYS } = require('../src/main/library');
const phetCatalog = require('../assets/phet-sims.json');

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed += 1; console.log(`PASS  ${name}`); }
  catch (err) { failures.push({ name, error: err.message }); console.log(`FAIL  ${name}: ${err.message}`); }
}
function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg); }

const WA_1080P = { x: 0, y: 0, width: 1920, height: 1032 };   // 1920x1080, 48px taskbar
const WA_768P = { x: 0, y: 0, width: 1366, height: 728 };     // 1366x768 classroom laptop
const WA_4K = { x: 0, y: 0, width: 2560, height: 1400 };      // 4K @150% scaling (DIP)
const WA_SECOND = { x: -1920, y: -160, width: 1920, height: 1040 }; // left-side secondary display
const WA_TINY = { x: 0, y: 0, width: 480, height: 300 };

test('constants: geometry and presets match the product spec', () => {
  eq(PAD, 10, 'shadow pad');
  eq(ICON, 56, 'icon visual size');
  eq(PRESETS.map((p) => [p.id, p.width, p.height]), [
    ['compact', 720, 480], ['standard', 960, 640], ['wide', 1120, 630], ['large', 1440, 810],
  ]);
});

test('outer bounds add symmetric 10px transparent shadow padding', () => {
  eq(panelOuter({ x: 100, y: 200, width: 960, height: 640 }), { x: 90, y: 190, width: 980, height: 660 });
  eq(iconOuter({ x: 1840, y: 330 }), { x: 1830, y: 320, width: 76, height: 76 });
});

test('anchored expansion: panel right/top align with icon, round-trip collapse returns same icon', () => {
  const icon = { x: 1840, y: 330 };
  const rect = panelFromIcon(icon, { width: 960, height: 640 }, WA_1080P);
  eq(rect, { x: 936, y: 330, width: 960, height: 640 });
  eq(rect.x + rect.width, icon.x + ICON, 'right edge aligned');
  eq(rect.y, icon.y, 'top aligned');
  eq(iconPosFromPanel(rect), icon, 'collapse round-trip');
  // window morph is a pure crop: panel outer top-right 76x76 region == icon outer window
  const po = panelOuter(rect);
  const io = iconOuter(icon);
  eq(po.x + po.width, io.x + io.width, 'outer right aligned');
  eq(po.y, io.y, 'outer top aligned');
  eq(po.width - (ICON + PAD * 2), rect.width - ICON, 'crop matches panel width delta');
});

test('anchored expansion clamps to the work area near screen edges', () => {
  const nearLeft = panelFromIcon({ x: 24, y: 330 }, { width: 960, height: 640 }, WA_1080P);
  eq(nearLeft, { x: 0, y: 330, width: 960, height: 640 });
  const nearBottom = panelFromIcon({ x: 1840, y: 950 }, { width: 960, height: 640 }, WA_1080P);
  eq(nearBottom, { x: 936, y: 392, width: 960, height: 640 });
  const onSecond = panelFromIcon({ x: -1650, y: -100 }, { width: 960, height: 640 }, WA_SECOND);
  assert(onSecond.x >= WA_SECOND.x && onSecond.x + onSecond.width <= WA_SECOND.x + WA_SECOND.width);
  assert(onSecond.y >= WA_SECOND.y && onSecond.y + onSecond.height <= WA_SECOND.y + WA_SECOND.height);
  eq(onSecond, { x: -1920, y: -100, width: 960, height: 640 }, 'clamped inside negative-origin display when icon is too far left');
  const onSecondRight = panelFromIcon({ x: -1000, y: -100 }, { width: 960, height: 640 }, WA_SECOND);
  eq(onSecondRight.x + onSecondRight.width, -1000 + ICON, 'right aligned when it fits left of the icon');
});

test('preset sizes: 1080p fits all four presets anchored to current top-left', () => {
  const cur = { x: 800, y: 300, width: 960, height: 640 };
  eq(presetRect(PRESETS[0], cur, WA_1080P), { x: 800, y: 300, width: 720, height: 480 });
  eq(presetRect(PRESETS[1], cur, WA_1080P), { x: 800, y: 300, width: 960, height: 640 });
  eq(presetRect(PRESETS[2], cur, WA_1080P), { x: 800, y: 300, width: 1120, height: 630 });
  eq(presetRect(PRESETS[3], cur, WA_1080P), { x: 480, y: 222, width: 1440, height: 810 });
});

test('preset sizes: 1366x768 clamps and aspect-fits the 1440x810 preset', () => {
  const cur = { x: 200, y: 60, width: 960, height: 640 };
  const r = presetRect(PRESETS[3], cur, WA_768P);
  assert(r.width <= WA_768P.width && r.height <= WA_768P.height, 'fits work area');
  eq(r.height, 728, 'limited by work area height');
  eq(r.width, 1294, 'aspect-preserving width');
  assert(Math.abs(r.width / r.height - 1440 / 810) < 0.01, `aspect preserved, got ${r.width}x${r.height}`);
  assert(r.x >= 0 && r.x + r.width <= WA_768P.width && r.y >= 0 && r.y + r.height <= WA_768P.height);
  // compact and wide fit unchanged on 768p
  eq(presetRect(PRESETS[0], cur, WA_768P), { x: 200, y: 60, width: 720, height: 480 });
  eq(presetRect(PRESETS[2], cur, WA_768P), { x: 200, y: 60, width: 1120, height: 630 });
});

test('preset sizes: 4K DIP work area leaves all presets intact', () => {
  const cur = { x: 400, y: 200, width: 960, height: 640 };
  eq(presetRect(PRESETS[3], cur, WA_4K), { x: 400, y: 200, width: 1440, height: 810 });
});

test('preset sizes: tiny work area degrades gracefully to the available rectangle', () => {
  const r = presetRect(PRESETS[1], { x: 50, y: 50, width: 960, height: 640 }, WA_TINY);
  eq(r, { x: 30, y: 0, width: 450, height: 300 }, 'aspect-fitted and horizontally centered in tiny work area');
  eq(fitSize(960, 640, WA_TINY), { width: 450, height: 300 });
});

test('icon clamping and edge snapping', () => {
  const wa = WA_768P;
  eq(clampIconToWA({ x: -100, y: -100 }, wa, false), { x: 0, y: 0 });
  eq(clampIconToWA({ x: 9999, y: 9999 }, wa, false), { x: wa.width - ICON, y: wa.height - ICON });
  eq(clampIconToWA({ x: 10, y: 300 }, wa, true), { x: 0, y: 300 }, 'snap left');
  eq(clampIconToWA({ x: wa.width - ICON - 10, y: 300 }, wa, true), { x: wa.width - ICON, y: 300 }, 'snap right');
  eq(clampIconToWA({ x: 500, y: 8 }, wa, true), { x: 500, y: 0 }, 'snap top');
  eq(clampIconToWA({ x: 500, y: wa.height - ICON - 9 }, wa, true), { x: 500, y: wa.height - ICON }, 'snap bottom');
  eq(clampIconToWA({ x: 500, y: 300 }, wa, true), { x: 500, y: 300 }, 'no snap away from edges');
  eq(clampIconToWA({ x: -1800, y: -100 }, WA_SECOND, false), { x: -1800, y: -100 }, 'negative-origin monitor supported');
});

test('drag origin clamp keeps icon/panel inside work area without resizing oversize panels', () => {
  eq(clampVisibleOrigin({ x: -50, y: 500 }, { width: 56, height: 56 }, WA_1080P), { x: 0, y: 500 });
  eq(clampVisibleOrigin({ x: 5000, y: 5000 }, { width: 56, height: 56 }, WA_1080P), { x: 1864, y: 976 });
  // panel wider than a small display: x pins to wa.x, width stays (shrinks on drop via normalizePanel)
  eq(clampVisibleOrigin({ x: 30, y: 20 }, { width: 1440, height: 810 }, WA_768P), { x: 0, y: 0 });
});

test('resize: east/south edges grow and respect work-area max', () => {
  const start = { x: 100, y: 100, width: 960, height: 640 };
  eq(resizeRect(start, 'se', 100, 50, WA_1080P), { x: 100, y: 100, width: 1060, height: 690 });
  eq(resizeRect(start, 'e', 5000, 0, WA_1080P), { x: 100, y: 100, width: 1820, height: 640 });
  eq(resizeRect(start, 's', 0, 5000, WA_1080P), { x: 100, y: 100, width: 960, height: 932 });
  eq(resizeRect(start, 'ne', 100, 50, WA_1080P), { x: 100, y: 150, width: 1060, height: 590 });
  eq(resizeRect(start, 'sw', -50, 60, WA_1080P), { x: 50, y: 100, width: 1010, height: 700 });
});

test('resize: west/north edges move origin, keep opposite edge fixed, respect work-area min and max', () => {
  const start = { x: 100, y: 100, width: 960, height: 640 };
  eq(resizeRect(start, 'nw', 50, 30, WA_1080P), { x: 150, y: 130, width: 910, height: 610 });
  eq(resizeRect(start, 'w', -5000, 0, WA_1080P), { x: 0, y: 100, width: 1060, height: 640 });
  eq(resizeRect(start, 'w', 5000, 0, WA_1080P), { x: 500, y: 100, width: 560, height: 640 }, 'cannot cross right edge');
  eq(resizeRect(start, 'n', 0, 5000, WA_1080P), { x: 100, y: 360, width: 960, height: 380 }, 'cannot cross bottom edge');
  eq(resizeRect(start, 'nw', 5000, 5000, WA_1080P), { x: 500, y: 360, width: 560, height: 380 });
});

test('resize: minimum 560x380 and tiny-screen degradation', () => {
  const start = { x: 100, y: 100, width: 960, height: 640 };
  eq(resizeRect(start, 'se', -5000, -5000, WA_1080P), { x: 100, y: 100, width: 560, height: 380 });
  const tiny = resizeRect({ x: 0, y: 0, width: 480, height: 300 }, 'se', -100, -100, WA_TINY);
  eq(tiny, { x: 0, y: 0, width: 480, height: 300 }, 'cannot go below work area size');
});

test('resize: 1366x768 maximum stays within work area', () => {
  const start = { x: 100, y: 60, width: 960, height: 640 };
  const r = resizeRect(start, 'se', 5000, 5000, WA_768P);
  eq(r, { x: 100, y: 60, width: 1266, height: 668 });
  assert(r.x + r.width === WA_768P.width && r.y + r.height === WA_768P.height);
});

test('preset matching returns id only for exact sizes', () => {
  eq(closestPresetId({ width: 960, height: 640 }), 'standard');
  eq(closestPresetId({ width: 561, height: 380 }), 'custom');
  eq(closestPresetId({ width: 1294, height: 727 }), 'custom');
});

test('ZIP path safety: traversal, absolute, drive-letter and backslash paths are rejected', () => {
  assert.throws(() => safeZipName('../evil.txt'), /路径穿越/);
  assert.throws(() => safeZipName('a/../../evil.txt'), /路径穿越/);
  assert.throws(() => safeZipName('a\\..\\evil.txt'), /路径穿越/);
  assert.throws(() => safeZipName('/etc/passwd'), /绝对路径/);
  assert.throws(() => safeZipName('C:/Windows/win.ini'), /盘符/);
  eq(safeZipName('my zip/assets/./a.txt'), 'my zip/assets/a.txt');
  eq(safeZipName('a//b\\c.txt'), 'a/b/c.txt');
  eq(isInside('C:\\data\\library\\abc', 'C:\\data\\library\\abc\\index.html'), true);
  eq(isInside('C:\\data\\library\\abc', 'C:\\data\\library\\abc2\\x.html'), false);
  eq(isInside('C:\\data\\library\\abc', 'C:\\data\\library\\abc\\..\\state.json'), false);
});

test('peek geometry: docked icon keeps only a 10px sliver inside the work area', () => {
  eq(PEEK, 10, 'peek width');
  const right = { x: 1920 - 56, y: 400 };
  eq(dockSide(right, WA_1080P), 'right');
  eq(peekIconPos(right, 'right', PEEK), { x: 1920 - 10, y: 400 });
  eq(iconOuter(peekIconPos(right, 'right', PEEK)), { x: 1920 - 20, y: 390, width: 76, height: 76 });
  eq(dockSide({ x: 0, y: 400 }, WA_1080P), 'left');
  eq(peekIconPos({ x: 0, y: 400 }, 'left', PEEK), { x: -46, y: 400 });
  eq(dockSide({ x: 700, y: 1032 - 56 }, WA_1080P), 'bottom');
  eq(peekIconPos({ x: 700, y: 1032 - 56 }, 'bottom', PEEK), { x: 700, y: 1032 - 10 });
  eq(dockSide({ x: 700, y: 0 }, WA_1080P), 'top');
  eq(peekIconPos({ x: 700, y: 0 }, 'top', PEEK), { x: 700, y: -46 });
});

test('dockSide: floating icon is null, 1px tolerance, corner priority right/left/bottom/top', () => {
  eq(dockSide({ x: 700, y: 400 }, WA_1080P), null);
  eq(dockSide({ x: 3, y: 400 }, WA_1080P), null, '3px from edge is not docked');
  eq(dockSide({ x: 1, y: 400 }, WA_1080P), 'left', '1px off still counts as docked');
  eq(dockSide({ x: 0, y: 0 }, WA_1080P), 'left', 'left beats top at top-left corner');
  eq(dockSide({ x: 1920 - 56, y: 1032 - 56 }, WA_1080P), 'right', 'right beats bottom at bottom-right corner');
  eq(isPointInRect({ x: 10, y: 10 }, { x: 10, y: 10, width: 5, height: 5 }), true);
  eq(isPointInRect({ x: 16, y: 10 }, { x: 10, y: 10, width: 5, height: 5 }), false);
});

test('online lab URL validation: http/https only, trimmed, no credentials', () => {
  eq(normalizeLabUrl('  https://phet.colorado.edu/sims/html/foo/latest/foo_zh_CN.html '), 'https://phet.colorado.edu/sims/html/foo/latest/foo_zh_CN.html');
  eq(normalizeLabUrl('http://127.0.0.1:8080/lab.html'), 'http://127.0.0.1:8080/lab.html');
  assert.throws(() => normalizeLabUrl(''), /请输入/);
  assert.throws(() => normalizeLabUrl('   '), /请输入/);
  assert.throws(() => normalizeLabUrl('javascript:alert(1)'), /仅支持/);
  assert.throws(() => normalizeLabUrl('file:///C:/x.html'), /仅支持/);
  assert.throws(() => normalizeLabUrl('ftp://example.com/a'), /仅支持/);
  assert.throws(() => normalizeLabUrl('not a url'), /格式不正确/);
  assert.throws(() => normalizeLabUrl('https://user:pass@example.com/'), /用户名或密码/);
});

test('PhET catalog: 106 HTML5 zh_CN simulations classified by subject with direct embed URLs', () => {
  eq(phetCatalog.simulations.length, 106, 'HTML5 simulation count');
  eq(SUBJECT_KEYS, ['physics', 'chemistry', 'biology', 'math-and-statistics', 'earth-and-space'], 'subject keys');
  eq(phetCatalog.subjects.map((s) => s.key), SUBJECT_KEYS, 'catalog subject order');
  const seen = new Set();
  const expectedCounts = Object.fromEntries(SUBJECT_KEYS.map((k) => [k, 0]));
  for (const sim of phetCatalog.simulations) {
    assert(/^[a-z0-9-]+$/.test(sim.slug), `slug format ${sim.slug}`);
    assert(!seen.has(sim.slug), `duplicate slug ${sim.slug}`);
    seen.add(sim.slug);
    assert(typeof sim.title === 'string' && sim.title.trim().length >= 2, `title for ${sim.slug}`);
    assert(SUBJECT_KEYS.includes(sim.subject), `primary subject for ${sim.slug}`);
    assert(Array.isArray(sim.subjects) && sim.subjects.includes(sim.subject), `subjects include primary for ${sim.slug}`);
    assert(sim.subjects.every((k) => SUBJECT_KEYS.includes(k)), `subject keys valid for ${sim.slug}`);
    assert(Number.isInteger(sim.order) && sim.order >= 0, `order for ${sim.slug}`);
    eq(sim.url, `https://phet.colorado.edu/sims/html/${sim.slug}/latest/${sim.slug}_zh_CN.html`, `direct url for ${sim.slug}`);
    for (const k of sim.subjects) expectedCounts[k] += 1;
  }
  eq(phetCatalog.subjectCounts, expectedCounts, 'subjectCounts match tagged memberships');
  const biology = phetCatalog.simulations.filter((s) => s.subjects.includes('biology'));
  eq(biology.length, 8, 'biology-tagged sims');
  for (const slug of ['membrane-transport', 'gene-expression-essentials', 'natural-selection', 'neuron']) {
    assert(biology.some((s) => s.slug === slug), `biology includes ${slug}`);
  }
  const membrane = phetCatalog.simulations.find((s) => s.slug === 'membrane-transport');
  eq(membrane.title, '膜转运', 'membrane-transport zh title');
  eq(membrane.subject, 'biology', 'membrane-transport primary subject');
});

test('PhET simulation page URLs rewrite to direct embeddable URLs; slugs parse', () => {
  eq(normalizeLabUrl('https://phet.colorado.edu/zh_CN/simulations/membrane-transport'), 'https://phet.colorado.edu/sims/html/membrane-transport/latest/membrane-transport_zh_CN.html');
  eq(normalizeLabUrl('https://phet.colorado.edu/zh_CN/simulations/natural-selection/'), 'https://phet.colorado.edu/sims/html/natural-selection/latest/natural-selection_zh_CN.html');
  eq(normalizeLabUrl('https://phet.colorado.edu/en/simulations/circuit-construction-kit-dc'), 'https://phet.colorado.edu/sims/html/circuit-construction-kit-dc/latest/circuit-construction-kit-dc_zh_CN.html');
  eq(normalizeLabUrl('https://phet.colorado.edu/sims/html/friction/latest/friction_zh_CN.html'), 'https://phet.colorado.edu/sims/html/friction/latest/friction_zh_CN.html');
  eq(phetSlugFromUrl('https://phet.colorado.edu/sims/html/friction/latest/friction_zh_CN.html'), 'friction');
  eq(phetSlugFromUrl('https://phet.colorado.edu/zh_CN/simulations/friction'), '', 'page url is not a sim url before normalization');
  eq(phetSlugFromUrl('https://example.com/sims/html/friction/latest/x.html'), '');
});

test('dual display geometry: mapRectToWA keeps relative position and fits smaller screens', () => {
  const second = { x: 1920, y: 0, width: 1280, height: 984 };
  // ball at right-middle of primary maps near right-middle of the extended screen
  const icon = { x: 1920 - 56 - 44, y: Math.round((1032 - 56) * 0.62), width: 56, height: 56 };
  const mapped = mapRectToWA(icon, WA_1080P, second);
  assert(mapped.x >= second.x && mapped.x + mapped.width <= second.x + second.width);
  assert(mapped.y >= second.y && mapped.y + mapped.height <= second.y + second.height);
  eq(mapped.width, 56, 'icon size kept');
  assert(Math.abs((mapped.x - second.x) / (second.width - 56) - (icon.x) / (WA_1080P.width - 56)) < 0.02, 'relative x preserved');
  // panel bigger than target work area scales down keeping aspect ratio
  const big = { x: 0, y: 0, width: 1440, height: 810 };
  const small = { x: 0, y: 0, width: 1024, height: 700 };
  const fitted = mapRectToWA(big, WA_1080P, small);
  eq(fitted.x, 0, 'fits x');
  eq(fitted.y, 0, 'fits y');
  eq(fitted.width, 1024, 'width limited by screen');
  eq(fitted.height, 576, 'aspect preserved');
  // moved panel lands completely inside the target work area
  const panel = { x: 960, y: 392, width: 960, height: 640 };
  const map2 = mapRectToWA(panel, WA_1080P, second);
  assert(map2.x >= second.x && map2.x + map2.width <= second.x + second.width, 'panel inside target x');
  assert(map2.y >= second.y && map2.y + map2.height <= second.y + second.height, 'panel inside target y');
  eq(map2.width, 960, 'panel width kept when it fits');
  eq(map2.height, 640, 'panel height kept when it fits');
});

test('PhET catalog: knowledge-point keywords include search aliases (e.g. 质壁分离 → 膜转运)', () => {
  const membrane = phetCatalog.simulations.find((s) => s.slug === 'membrane-transport');
  assert(Array.isArray(membrane.keywords) && membrane.keywords.includes('质壁分离') && membrane.keywords.includes('主动运输'));
  const withKeywords = phetCatalog.simulations.filter((s) => Array.isArray(s.keywords) && s.keywords.length > 0);
  assert(withKeywords.length >= 90, `expected rich keyword coverage, got ${withKeywords.length}`);
  for (const sim of withKeywords) {
    assert(sim.keywords.every((k) => typeof k === 'string' && k.trim().length > 0), `keywords valid for ${sim.slug}`);
  }
});

console.log(`\nSUMMARY: ${passed}/${passed + failures.length} passed`);
if (failures.length) {
  console.log('FAILED: ' + failures.map((f) => `${f.name} -> ${f.error}`).join('\n        '));
  process.exit(1);
}

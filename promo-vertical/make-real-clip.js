'use strict';
// Builds the 9.0s live-demo clip from the real captured app frames:
//  - retimes the real capture timeline into a 9.0s window (270 frames @ 30fps)
//  - composites the transparent app window over a dimmed WPS slideshow backdrop (1080x720)
//  - emits real/f_000..269.jpg + real9.mp4 + real/actions.json (new-time click map for cursor FX)

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const sharp = require('sharp');

const ROOT = __dirname;
const REC = path.join(ROOT, '.rec');
const OUT = path.join(ROOT, 'real');
const FR = path.join(OUT, 'frames');
const W = 1080, H = 720, FPS = 30, DUR = 9.0;
const P = { left: 158, top: 102, w: 764, h: 515, gw: 980, gh: 660 };

(async () => {
  const A = JSON.parse(fs.readFileSync(path.join(REC, 'actions.json'), 'utf8'));
  const frames = A.frames;
  const act = {};
  for (const a of A.actions) act[a.action] = a;

  const KEY = [
    [300, 0.00],
    [act.clickLibrary.t, 0.52],
    [act.clickSearch.t, 1.22],
    [act.typeStart.t, 1.62],
    [act.typeEnd.t, 2.72],
    [act.clickResult.t, 3.18],
    [act.simReady.t, 4.48],
    [act.clickAssist1.t, 5.13],
    [act.clickAssist2.t, 5.86],
    [act.clickSlow.t, 7.26],
    [A.durationMs, 9.00],
  ].sort((a, b) => a[1] - b[1]);

  function toMs(u) {
    if (u <= KEY[0][1]) return KEY[0][0];
    for (let i = 1; i < KEY.length; i++) {
      if (u <= KEY[i][1]) {
        const a = KEY[i - 1], b = KEY[i];
        return a[0] + (b[0] - a[0]) * ((u - a[1]) / (b[1] - a[1]));
      }
    }
    return KEY[KEY.length - 1][0];
  }
  function toU(ms) {
    if (ms <= KEY[0][0]) return KEY[0][1];
    for (let i = 1; i < KEY.length; i++) {
      if (ms <= KEY[i][0]) {
        const a = KEY[i - 1], b = KEY[i];
        return a[1] + (b[1] - a[1]) * ((ms - a[0]) / (b[0] - a[0]));
      }
    }
    return KEY[KEY.length - 1][1];
  }
  console.log('KEY', KEY.map((k) => [Math.round(k[0]), k[1]]));

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(FR, { recursive: true });

  // dimmed, softly blurred WPS backdrop (keeps the panel the focus)
  const bgBase = await sharp(path.join(ROOT, '..', 'docs', 'screenshots', 'wps-01-slide1-baseline.png'))
    .resize(W, H, { fit: 'cover', position: 'centre' })
    .modulate({ brightness: 0.36, saturation: 0.6 })
    .blur(3.0)
    .png()
    .toBuffer();
  // soft shadow plate behind the floating panel
  const shadowSvg = Buffer.from(`<svg width="${P.w + 160}" height="${P.h + 160}" xmlns="http://www.w3.org/2000/svg"><defs><filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="26"/></filter></defs><rect x="80" y="94" width="${P.w}" height="${P.h}" rx="26" fill="rgba(0,0,0,0.62)" filter="url(#b)"/></svg>`);
  const shadow = await sharp(shadowSvg).png().toBuffer();
  const bg = await sharp(bgBase).composite([{ input: shadow, left: P.left - 80, top: P.top - 80 }]).png().toBuffer();
  // subtle vignette overlay
  const vig = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="v" cx="50%" cy="46%" r="72%"><stop offset="0.55" stop-color="rgba(0,0,0,0)"/><stop offset="1" stop-color="rgba(0,0,0,0.55)"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#v)"/></svg>`);
  const cool = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><rect width="${W}" height="${H}" fill="rgba(6,12,28,0.4)"/></svg>`);
  const bgFinal = await sharp(bg).composite([{ input: cool }, { input: vig }]).png().toBuffer();

  const total = Math.round(DUR * FPS);
  let lastIdx = -1;
  for (let i = 0; i < total; i++) {
    const u = i / FPS;
    const ms = toMs(u);
    let best = frames[0], bi = 0;
    for (let k = 1; k < frames.length; k++) {
      if (Math.abs(frames[k].t - ms) < Math.abs(best.t - ms)) { best = frames[k]; bi = k; }
    }
    if (bi !== lastIdx) {
      const src = path.join(REC, 'frames', 'r_' + String(best.i).padStart(5, '0') + '.png');
      const resized = await sharp(src).resize(P.w, P.h).png().toBuffer();
      const comp = await sharp(bgFinal).composite([{ input: resized, left: P.left, top: P.top }]).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer();
      fs.writeFileSync(path.join(FR, 'f_' + String(i).padStart(3, '0') + '.jpg'), comp);
      lastIdx = bi;
    } else {
      // reuse previous output frame bytes (held frame for exact retiming)
      fs.copyFileSync(path.join(FR, 'f_' + String(i - 1).padStart(3, '0') + '.jpg'), path.join(FR, 'f_' + String(i).padStart(3, '0') + '.jpg'));
    }
    if (i % 60 === 0) console.log('frame', i, 'u=' + u.toFixed(2), '-> ms=' + Math.round(ms), 'srci=' + bi);
  }
  console.log('FRAMES_DONE', total);

  // encode clip (no audio; the page mixer plays VO/SFX/music live during render)
  execFileSync('ffmpeg', [
    '-y', '-v', 'error', '-framerate', String(FPS), '-i', path.join(FR, 'f_%03d.jpg'),
    '-vf', 'scale=1080:720:flags=lanczos,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-profile:v', 'high', '-level', '4.1',
    '-pix_fmt', 'yuv420p', '-g', '15', '-bf', '2', '-movflags', '+faststart', path.join(OUT, 'real9.mp4'),
  ], { stdio: 'inherit' });

  const mapXY = (x, y) => ({
    x: +(P.left + (x * P.w) / P.gw).toFixed(1),
    y: +(P.top + (y * P.h) / P.gh).toFixed(1),
  });
  const actionsOut = [
    { name: 'clickLibrary', t: toU(act.clickLibrary.t) },
    { name: 'clickSearch', t: toU(act.clickSearch.t) },
    { name: 'typeStart', t: toU(act.typeStart.t) },
    { name: 'typeEnd', t: toU(act.typeEnd.t) },
    { name: 'clickResult', t: toU(act.clickResult.t) },
    { name: 'simReady', t: toU(act.simReady.t) },
    { name: 'clickAssist1', t: toU(act.clickAssist1.t) },
    { name: 'clickAssist2', t: toU(act.clickAssist2.t) },
    { name: 'clickSlow', t: toU(act.clickSlow.t) },
  ].map((a, i) => {
    const src = [act.clickLibrary, act.clickSearch, null, null, act.clickResult, null, act.clickAssist1, act.clickAssist2, act.clickSlow][i];
    const p = src && src.x != null ? mapXY(src.x, src.y) : null;
    return Object.assign({}, a, { t: +a.t.toFixed(2) }, p ? { x: p.x, y: p.y } : {});
  });
  const meta = {
    duration: DUR, fps: FPS, frames: total, video: { w: W, h: H }, panel: P, backdrop: 'wps-01-slide1-baseline (dim/blur)',
    source: 'Electron packaged app 1.3.1 real capture (283 frames, 25.3 fps, 980x660, capturePage)',
    timeMap: KEY.map((k) => [Math.round(k[0]), k[1]]), actions: actionsOut,
  };
  fs.writeFileSync(path.join(OUT, 'actions.json'), JSON.stringify(meta, null, 1), 'utf8');
  console.log('ACTIONS_NEW', JSON.stringify(actionsOut));
  console.log('CLIP_OK', fs.statSync(path.join(OUT, 'real9.mp4')).size);
})().catch((e) => { console.error('CLIP_FAIL', e); process.exit(1); });

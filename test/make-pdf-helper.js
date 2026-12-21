'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('fs');

const out = process.argv[2];
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
@page { size: A4; margin: 24mm 20mm; }
body { font-family: "Microsoft YaHei UI", "Microsoft YaHei", sans-serif; color: #1c1c1e; line-height: 1.8; }
.kicker { color: #007aff; font-size: 13px; font-weight: 600; letter-spacing: .06em; }
h1 { font-size: 28px; margin: 10px 0 6px; letter-spacing: -0.02em; }
.sub { color: #6c6c70; font-size: 14px; margin-bottom: 26px; }
h2 { font-size: 18px; margin: 22px 0 8px; }
p, li { font-size: 14px; }
.box { margin-top: 20px; padding: 14px 16px; border-radius: 14px; background: #f2f7ff; border: 1px solid #dbe9ff; }
</style></head><body>
<div class="kicker">WPS PDF 实测文档</div>
<h1>细胞呼吸 · 课堂讲义</h1>
<div class="sub">用于验证 LabFloat 实验浮窗在 WPS PDF 阅读器上层悬浮显示</div>
<h2>一、细胞呼吸的概念</h2>
<p>细胞呼吸是指有机物在细胞内经过一系列的氧化分解，生成二氧化碳或其他产物，释放出能量并生成 ATP 的过程。</p>
<h2>二、有氧呼吸</h2>
<ul><li>第一阶段：细胞质基质，葡萄糖分解为丙酮酸和 [H]，释放少量能量。</li><li>第二阶段：线粒体基质，丙酮酸和水彻底分解为 CO₂ 和 [H]，释放少量能量。</li><li>第三阶段：线粒体内膜，[H] 与 O₂ 结合生成水，释放大量能量。</li></ul>
<div class="box">课堂活动：打开 LabFloat 浮窗，切换“有氧呼吸 / 无氧呼吸”，观察澄清石灰水浑浊程度的变化。</div>
</body></html>`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 900, height: 1200 });
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  const data = await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4' });
  fs.writeFileSync(out, data);
  app.quit();
}).catch((err) => { console.error(err); app.exit(1); });

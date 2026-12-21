'use strict';

const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const AdmZip = require('adm-zip');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'test', 'fixtures', 'wps');
fs.mkdirSync(OUT, { recursive: true });

// --- Minimal valid DOCX with Chinese classroom text ---
const zip = new AdmZip();
zip.addFile('[Content_Types].xml', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`, 'utf8'));
zip.addFile('_rels/.rels', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`, 'utf8'));
const p = (text, opts) => {
  const o = opts || {};
  const sz = o.size || 24; // half-points
  const bold = o.bold ? '<w:b/>' : '';
  const color = o.color ? `<w:color w:val="${o.color}"/>` : '';
  return `<w:p><w:pPr><w:spacing w:before="${o.before || 120}" w:after="${o.after || 120}" w:line="360" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Microsoft YaHei" w:hAnsi="Microsoft YaHei" w:eastAsia="Microsoft YaHei"/>${bold}<w:color w:val="${o.color || '1C1C1E'}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
};
const body = [
  p('WPS 文字实测文档', { size: 20, color: '007AFF', bold: true, before: 0 }),
  p('细胞呼吸 · 课堂学案', { size: 44, bold: true, after: 160 }),
  p('用于验证 LabFloat 实验浮窗在 WPS 文字窗口上层的置顶显示与操作。', { size: 22, color: '6C6C70', after: 260 }),
  p('一、细胞呼吸的概念', { size: 30, bold: true, before: 240, after: 100 }),
  p('细胞呼吸是指有机物在细胞内经过一系列的氧化分解，生成二氧化碳或其他产物，释放能量并生成 ATP 的过程。', { size: 24 }),
  p('二、有氧呼吸三个阶段', { size: 30, bold: true, before: 240, after: 100 }),
  p('1. 第一阶段：细胞质基质。葡萄糖分解为丙酮酸和 [H]，释放少量能量。', { size: 24 }),
  p('2. 第二阶段：线粒体基质。丙酮酸和水彻底分解为 CO₂ 和 [H]，释放少量能量。', { size: 24 }),
  p('3. 第三阶段：线粒体内膜。[H] 与 O₂ 结合生成水，释放大量能量。', { size: 24 }),
  p('三、课堂活动', { size: 30, bold: true, before: 240, after: 100 }),
  p('打开 LabFloat 实验浮窗，在有氧呼吸与无氧呼吸之间切换，比较 CO₂ 产生速率与澄清石灰水浑浊程度。', { size: 24 }),
].join('');
const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
zip.addFile('word/document.xml', Buffer.from(docXml, 'utf8'));
zip.writeZip(path.join(OUT, '细胞呼吸课堂学案_WPS文字实测.docx'));

// --- PDF via Electron printToPDF ---
const pdfPath = path.join(OUT, '细胞呼吸课堂讲义_WPS_PDF实测.pdf');
const electron = require('electron');
const env = Object.assign({}, process.env);
delete env.ELECTRON_RUN_AS_NODE;
execFileSync(electron, [path.join(__dirname, 'make-pdf-helper.js'), pdfPath], { timeout: 60000, stdio: 'inherit', env });
console.log('fixtures written:', fs.readdirSync(OUT).join(' | '));

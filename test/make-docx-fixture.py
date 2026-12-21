# -*- coding: utf-8 -*-
"""Generate a standards-compliant DOCX fixture for WPS Writer overlay testing."""
from docx import Document
from docx.shared import Pt, RGBColor
from docx.oxml.ns import qn

path = r"F:\项目\WPS网页html演示插件\test\fixtures\wps\细胞呼吸课堂学案_WPS文字实测.docx"
doc = Document()

style = doc.styles["Normal"]
style.font.name = "Microsoft YaHei"
style.font.size = Pt(12)
style._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")

def para(text, size=12, bold=False, color=None, space_before=4, space_after=4):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.space_after = Pt(space_after)
    run = p.add_run(text)
    run.font.size = Pt(size)
    run.bold = bold
    run.font.name = "Microsoft YaHei"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    if color:
        run.font.color.rgb = RGBColor.from_string(color)
    return p

para("WPS 文字实测文档", 11, True, "007AFF", 0, 2)
para("细胞呼吸 · 课堂学案", 24, True, "1C1C1E", 2, 6)
para("用于验证 LabFloat 实验浮窗在 WPS 文字窗口上层的置顶显示与操作。", 11, False, "6C6C70", 2, 12)
para("一、细胞呼吸的概念", 16, True, "1C1C1E", 10, 4)
para("细胞呼吸是指有机物在细胞内经过一系列的氧化分解，生成二氧化碳或其他产物，释放能量并生成 ATP 的过程。")
para("二、有氧呼吸三个阶段", 16, True, "1C1C1E", 10, 4)
para("1. 第一阶段：细胞质基质。葡萄糖分解为丙酮酸和 [H]，释放少量能量。")
para("2. 第二阶段：线粒体基质。丙酮酸和水彻底分解为 CO₂ 和 [H]，释放少量能量。")
para("3. 第三阶段：线粒体内膜。[H] 与 O₂ 结合生成水，释放大量能量。")
para("三、课堂活动", 16, True, "1C1C1E", 10, 4)
para("打开 LabFloat 实验浮窗，在有氧呼吸与无氧呼吸之间切换，比较 CO₂ 产生速率与澄清石灰水浑浊程度。")
doc.save(path)
print("docx fixture written:", path)

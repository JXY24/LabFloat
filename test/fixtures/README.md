# 本地测试夹具（不纳入 Git）

部分真机测试会读取此目录中的测试文档。出于版权与隐私考虑，仓库**不包含**以下文件；请在使用对应测试前自行放置到本目录：

| 文件名 | 用途 | 准备方式 |
| --- | --- | --- |
| `wps/细胞呼吸学案的模板PPT.pptx` | WPS 演示放映回归（`test/wps-presentation-e2e.js`、`test/phet-wps-overlay.js`，约 17 页、16:9） | 使用你有权使用的任意 16:9 教学演示 PPTX，复制并重命名为该文件名。脚本只用它验证“悬浮层位于真实 WPS 放映之上”，不依赖具体课件内容 |
| `wps/细胞呼吸课堂学案_WPS文字实测.docx` | WPS 文字测试（本机组件异常时跳过） | 运行 `node test/make-office-fixtures.js` 自动生成（合成内容，不含个人资料） |
| `wps/细胞呼吸课堂讲义_WPS_PDF实测.pdf` | Edge PDF 上层回归（`test/pdf-edge-overlay.js`） | 同上，运行 `node test/make-office-fixtures.js` 生成 |

说明：

- `node test/make-office-fixtures.js` 会调用 `test/make-docx-fixture.py`（需要 Python 与 `python-docx`：`pip install python-docx`）和 `test/make-pdf-helper.js`（使用 Electron 生成 PDF）。
- 运行 OS 鼠标 / WPS / PDF 等真实桌面测试时，请确保桌面已解锁、没有全屏独占程序，也没有第三方托盘弹层占用鼠标捕获。

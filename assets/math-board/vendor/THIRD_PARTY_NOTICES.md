# 数学画板手写识别 · 第三方组件与许可说明

数学画板的「手写输入」在本地离线运行，随 `assets/math-board/vendor/` 分发以下第三方组件与模型文件。运行时**不访问网络**，也不会上传任何笔迹。

## 1. ink-on v0.1.0（手写数学表达式识别核心）

- 用途：笔迹预处理（`preprocessStrokes`）、CoMER ONNX 推理封装（`InferenceEngine`）、词表加载与 LaTeX 后处理。
- 许可：Apache License 2.0，Copyright 2025 kimseungdae。
- 来源：<https://github.com/kimseungdae/ink-on>；npm `ink-on@0.1.0`。
- 随附文件：`vendor/ink-on/core.js`、`vendor/ink-on/chunks/inference-4T2UM6yg.js`（原样复制自 npm 包 `dist-lib/`）、`vendor/ink-on/LICENSE`。
- 本地改动：无（通过页面 `importmap` 将裸模块名 `onnxruntime-web` 指向本地 `vendor/ort/`，未修改该包源码）。

## 2. ONNX Runtime Web v1.29.0

- 用途：在浏览器 / Electron 渲染进程内以 WebAssembly 推理 ONNX 模型。
- 许可：MIT License，Copyright (c) Microsoft Corporation。
- 来源：<https://github.com/microsoft/onnxruntime>；npm `onnxruntime-web@1.29.0`。
- 随附文件：`vendor/ort/ort.wasm.min.mjs`、`vendor/ort/ort-wasm-simd-threaded.mjs`、`vendor/ort/ort-wasm-simd-threaded.wasm`（取自该包 `dist/`）。
- MIT 许可要点：允许使用、复制、修改、合并、发布、分发、再许可及销售，但须保留上述版权声明与许可声明；软件按“原样”提供，不附带担保。

## 3. CoMER 手写数学识别模型权重（INT8 量化 ONNX）

- 随附文件：`vendor/models/encoder_int8.onnx`（3,460,779 B）、`vendor/models/decoder_int8.onnx`（4,118,047 B）、`vendor/models/vocab.json`（3,697 B）。
- 来源：从 `ink-on` v0.1.0 的公开模型分发地址（`cdn.jsdelivr.net/gh/kimseungdae/ink-on@v0.1.0/public/models/comer/`，对应 GitHub Release `v0.1.0`）原样下载。
- 模型结构：CoMER（Coverage-guided Multi-scale Encoder-decoder Transformer，ECCV 2022，作者 Wenqi Zhao / Green-Wood，<https://github.com/Green-Wood/CoMER>），在 CROHME 手写数学表达式数据集上训练。
- **许可提示**：CoMER 上游仓库未附明确的开源许可证文件；`ink-on` 库代码为 Apache-2.0，但模型权重的许可状态未在上游明确声明。本项目为离线教学场景原样随附（未修改权重），若需商业再分发，请先向模型作者确认授权，或替换为明确许可的模型。

## 4. 数学画板侧的适配代码

`assets/math-board/board.js` 中的 `ensureHwEngine`、手写板画布交互、`latexToExpr`（LaTeX → 画板表达式语法转换）为本项目原创代码，遵循本项目 MIT 许可。

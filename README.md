# Paper DOI Downloader 📄⚡

> 一款专为科研学者、研究生与学术爱好者打造的 Chrome / Edge 扩展插件。输入文献 DOI 或在任意网页划选 DOI，后台全自动检索并一键高速下载论文 PDF 到本地。

[![Version](https://img.shields.io/badge/version-1.3.0-blue.svg)](https://github.com/zentnertrench-design/Paper-DOI-Downloader/releases)
[![Chrome Manifest](https://img.shields.io/badge/Manifest-V3-success.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

---

## ✨ 核心特性

- 🚀 **极致极简，一键全自动**：告别繁琐的找文献流程。粘贴 DOI 按回车，后台全自动静默检索、穿透防盗链并落盘。
- 🌐 **多通道智能回退集群**：
  - **优先**：官方开放获取库（Unpaywall / OpenAlex / PubMed Central）秒级合法直链下载。
  - **备选**：内置纯净官方与国际 Sci-Hub 镜像集群（`sci-hub.ru`, `sci-hub.su`, `sci-hub.st`, `sci-hub.se` 等），自动轮询与穿透重定向。
- 🛡️ **内存级直拉流（In-Memory Stream）**：
  - 由 Service Worker 在内存中直接拉取二进制文件流，**100% 免疫 Referer 防盗链、403 拦截与 DDoS-Guard 校验**。
  - 纯净无广告，零页面跳转，杜绝任何第三方弹窗。
- 🏷️ **学术规范智能重命名**：
  - 自动获取论文第一作者、发表年份与完整标题。
  - 自动规范保存至：`Papers/[年份] 第一作者 - 论文标题.pdf`。
- 🖱️ **全网划词右键下载**：在 Google Scholar、知网、PubMed、Nature、Science 等任意网页，鼠标选中文献 DOI 即可右键一键静默下载。
- 📋 **剪贴板智能预填**：打开插件弹窗自动识别剪贴板中的 DOI，省去粘贴步骤。

---

## 💡 日常使用小技巧

1. **全网划词右键极速下载**：
   - 在浏览任何学术期刊网站、文献检索平台或社交媒体时，**直接鼠标划选 DOI 文本 ➔ 鼠标右键 ➔ 点击「⏬ 一键下载论文 PDF」**。无需切换标签页，后台静默自动下载完成！
2. **剪贴板自动识别预填**：
   - 复制 DOI 后点击右上角插件图标，插件会自动检测剪贴板中的有效 DOI 并填入输入框，直接敲击键盘 **Enter 回车** 即可开始下载。
3. **自动分类到 Papers 目录**：
   - 下载的 PDF 都会井井有条地保存在浏览器默认下载目录下的 **`Papers/`** 子文件夹中，格式如：`Papers/[2026] Luo - Genetically targeted photocatalytic organic dyes...pdf`，便于文献管理工具（如 Zotero、EndNote）直接识别。
4. **自定义备用节点**：
   - 点击插件右上角的 **⚙️ 小齿轮**，可以随时添加或修改你习惯使用的私有镜像或校园网代理节点。

---

## 📥 安装使用指南

### 方法一：从 Release 下载安装（推荐普通用户）

1. 前往本仓库的 [Releases 页面](https://github.com/zentnertrench-design/Paper-DOI-Downloader/releases) 下载最新的 `Paper-DOI-Downloader.zip`。
2. 解压下载的压缩包到你电脑上的任意文件夹（解压后请保留该文件夹勿删除）。
3. 打开 Chrome / Edge 浏览器，在地址栏输入：
   - Chrome: `chrome://extensions/`
   - Edge: `edge://extensions/`
4. 打开页面右上角的 **「开发者模式」(Developer mode)** 开关。
5. 点击左上角的 **「加载已解压的扩展程序」(Load unpacked)**，选中刚才解压出的文件夹。
6. 点击浏览器工具栏的拼图图标（🧩），将 **Paper DOI Downloader** 固定在工具栏即可！

### 方法二：通过 Git Clone 安装（开发者）

```bash
git clone https://github.com/zentnertrench-design/Paper-DOI-Downloader.git
```
克隆完成后，按上述步骤 3~6 加载克隆下来的文件夹即可。

---

## 🛠️ 支持的浏览器

- Google Chrome (版本 88+)
- Microsoft Edge
- Brave Browser
- Arc Browser
- Opera / Vivaldi
- 以及所有基于 Chromium 内核的现代浏览器

---

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源。

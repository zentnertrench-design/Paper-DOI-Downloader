// ==========================================
// Paper DOI Downloader - 后台自动化服务 (内存直下与重定向修复版)
// ==========================================

const BUILTIN_SCI_HUB_MIRRORS = [
  "https://www.sci-hub.ru",
  "https://www.sci-hub.su",
  "https://www.sci-hub.st",
  "https://sci-hub.se"
];

// 初始化右键菜单
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "download_by_doi_selection",
    title: "⏬ 一键下载论文 PDF (DOI: %s)",
    contexts: ["selection"]
  });
});

// 监听右键菜单点击：全自动静默下载
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "download_by_doi_selection" && info.selectionText) {
    const rawText = info.selectionText.trim();
    const doi = extractDOI(rawText);
    if (!doi) {
      notify("DOI 格式错误", `未能从选中文本中识别出有效 DOI：${rawText}`);
      return;
    }

    notify("开始检索文献", `正在为 DOI: ${doi} 全自动解析并下载 PDF...`);
    try {
      const result = await autoResolveAndDownload(doi);
      notify("下载成功！", `《${result.title}》已自动保存到 Papers/ 文件夹！`);
    } catch (err) {
      notify("下载提示", err.message || "未能成功下载该文献。");
    }
  }
});

// 监听来自 Popup 弹窗的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "download_doi") {
    (async () => {
      try {
        const doi = extractDOI(request.doi);
        if (!doi) {
          throw new Error("请输入有效的 DOI 编号（例如 10.1038/s41557-026-02195-6）");
        }

        sendProgress("🔍 正在检索文献基本信息...");
        const result = await autoResolveAndDownload(doi, (msg) => {
          sendProgress(msg);
        });

        sendResponse({ success: true, data: result });
      } catch (error) {
        sendResponse({ success: false, error: error.message });
      }
    })();
    return true;
  }

  if (request.action === "get_history") {
    chrome.storage.local.get(["download_history", "custom_mirror"], (res) => {
      sendResponse({
        history: res.download_history || [],
        customMirror: res.custom_mirror || ""
      });
    });
    return true;
  }

  if (request.action === "save_settings") {
    chrome.storage.local.set(
      {
        custom_mirror: (request.mirror || "").trim()
      },
      () => {
        sendResponse({ success: true });
      }
    );
    return true;
  }
});

function sendProgress(message) {
  chrome.runtime.sendMessage({ action: "progress_update", message }).catch(() => {});
}

// ----------------------------------------------------
// 核心逻辑：从文本中清洗提取 DOI
// ----------------------------------------------------
function extractDOI(text) {
  if (!text) return null;
  const cleaned = decodeURIComponent(text.trim());
  const match = cleaned.match(/10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/);
  return match ? match[0].replace(/[\.,;)]+$/, "") : null;
}

// ----------------------------------------------------
// 全自动智能下载总调度器 (Zero-Click Flow)
// ----------------------------------------------------
async function autoResolveAndDownload(doi, onProgress = () => {}) {
  // 1. 获取文献元数据 (CrossRef / OpenAlex)
  onProgress("🔍 正在获取文献元数据...");
  let metadata = await fetchMetadata(doi);

  // 2. 检索官方开放获取 (Open Access) 库
  onProgress("🌐 正在检索官方开放获取 (Open Access) 资源...");
  let directDataUrl = null;
  const oaPdfUrl = await fetchOpenAccessPDF(doi);
  if (oaPdfUrl) {
    onProgress("⏬ 正在直接拉取官方开放获取 PDF 数据流...");
    directDataUrl = await fetchPdfDataUrl(oaPdfUrl, "");
  }

  // 3. 若无官方开源直链，走内置 Sci-Hub 镜像集群深度检索
  if (!directDataUrl) {
    onProgress("⚡ 正在从 Sci-Hub 镜像节点解析并拉取 PDF 数据流...");
    const mirrorResult = await fetchViaSciHubMirrors(doi, onProgress);
    if (mirrorResult && mirrorResult.dataUrl) {
      directDataUrl = mirrorResult.dataUrl;
      // 补充元数据
      if (mirrorResult.title && (!metadata.title || metadata.title.startsWith("Paper_"))) {
        metadata.title = mirrorResult.title;
      }
      if (mirrorResult.year && !metadata.year) {
        metadata.year = mirrorResult.year;
      }
    }
  }

  if (!directDataUrl) {
    throw new Error(
      `未能成功拉取到文献《${metadata.title}》的 PDF 数据流。请核对 DOI 是否正确。`
    );
  }

  // 4. 触发浏览器原生下载，自动规范命名
  onProgress("⏬ 正在保存文件至本地 Papers/ 文件夹...");
  const downloadId = await startBrowserDownload(metadata, directDataUrl);

  // 5. 保存历史
  await saveToHistory({
    doi,
    title: metadata.title,
    author: metadata.author,
    year: metadata.year,
    source: "Sci-Hub / 学术库直链",
    time: new Date().toLocaleString()
  });

  return { ...metadata, downloadId };
}

// ----------------------------------------------------
// 步骤 1：获取文献元数据 (标题、作者、年份)
// ----------------------------------------------------
async function fetchMetadata(doi) {
  let meta = {
    doi,
    title: `Paper_${doi.replace("/", "_")}`,
    author: "Unknown",
    year: new Date().getFullYear(),
    journal: ""
  };

  try {
    const crRes = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
      signal: AbortSignal.timeout(4000)
    });
    if (crRes.ok) {
      const data = await crRes.json();
      const msg = data.message;
      if (msg.title?.length > 0) meta.title = msg.title[0];
      if (msg.author?.length > 0) meta.author = msg.author[0].family || msg.author[0].name || "Author";
      if (msg["container-title"]?.length > 0) meta.journal = msg["container-title"][0];
      if (msg.published?.["date-parts"]?.[0]?.[0]) meta.year = msg.published["date-parts"][0][0];
      return meta;
    }
  } catch (e) {}

  try {
    const oaRes = await fetch(`https://api.openalex.org/works/doi:${encodeURIComponent(doi)}`, {
      signal: AbortSignal.timeout(4000)
    });
    if (oaRes.ok) {
      const oa = await oaRes.json();
      if (oa.display_name) meta.title = oa.display_name;
      if (oa.publication_year) meta.year = oa.publication_year;
      if (oa.authorships?.length > 0) meta.author = oa.authorships[0].author.display_name.split(" ").pop();
      if (oa.primary_location?.source?.display_name) meta.journal = oa.primary_location.source.display_name;
    }
  } catch (e) {}

  return meta;
}

// ----------------------------------------------------
// 步骤 2：检索官方 OA 资源 (Unpaywall, OpenAlex, PMC)
// ----------------------------------------------------
async function fetchOpenAccessPDF(doi) {
  // 1. Unpaywall
  try {
    const upRes = await fetch(
      `https://api.unpaywall.org/v2/${encodeURIComponent(doi)}?email=oa_paper_downloader_${Math.floor(Math.random()*10000)}@gmail.com`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (upRes.ok) {
      const up = await upRes.json();
      if (up.best_oa_location?.url_for_pdf) return up.best_oa_location.url_for_pdf;
      if (up.oa_locations?.length > 0) {
        for (const loc of up.oa_locations) {
          if (loc.url_for_pdf) return loc.url_for_pdf;
        }
      }
    }
  } catch (e) {}

  // 2. OpenAlex
  try {
    const oaRes = await fetch(`https://api.openalex.org/works/doi:${encodeURIComponent(doi)}`, {
      signal: AbortSignal.timeout(4000)
    });
    if (oaRes.ok) {
      const oa = await oaRes.json();
      const directPdf = oa.primary_location?.pdf_url || oa.open_access?.oa_url || oa.best_oa_location?.pdf_url;
      if (directPdf && (directPdf.endsWith(".pdf") || directPdf.includes("pdf"))) {
        return directPdf;
      }
    }
  } catch (e) {}

  // 3. PubMed Central (PMC)
  try {
    const epmcRes = await fetch(
      `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:${encodeURIComponent(doi)}&format=json`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (epmcRes.ok) {
      const d = await epmcRes.json();
      if (d.resultList?.result?.length > 0 && d.resultList.result[0].pmcid) {
        return `https://www.ncbi.nlm.nih.gov/pmc/articles/${d.resultList.result[0].pmcid}/pdf/`;
      }
    }
  } catch (e) {}

  return null;
}

// ----------------------------------------------------
// 步骤 3：Sci-Hub 镜像集群自动检索并拉取二进制流 (解决防盗链与重定向)
// ----------------------------------------------------
async function fetchViaSciHubMirrors(doi, onProgress = () => {}) {
  const store = await chrome.storage.local.get(["custom_mirror"]);
  const mirrorList = store.custom_mirror
    ? [store.custom_mirror, ...BUILTIN_SCI_HUB_MIRRORS]
    : BUILTIN_SCI_HUB_MIRRORS;

  for (const mirror of mirrorList) {
    const cleanBase = mirror.replace(/\/+$/, "");
    try {
      onProgress(`⚡ 正在尝试节点: ${new URL(cleanBase).hostname}...`);
      
      const resp = await fetch(`${cleanBase}/${doi}`, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
        },
        signal: AbortSignal.timeout(7500)
      });

      if (resp.ok) {
        const finalOrigin = new URL(resp.url).origin;
        const html = await resp.text();
        const parsed = parseSciHubHtml(html, finalOrigin);
        
        if (parsed && parsed.pdfUrl) {
          onProgress(`⏬ 正在从 ${new URL(parsed.pdfUrl).hostname} 极速拉取 PDF 文件流...`);
          const dataUrl = await fetchPdfDataUrl(parsed.pdfUrl, resp.url);
          if (dataUrl) {
            return {
              dataUrl,
              title: parsed.title,
              year: parsed.year
            };
          }
        }
      }
    } catch (e) {
      // 节点失败，自动轮询下一镜像
    }
  }
  return null;
}

// 从 HTML 中深度解析 PDF 直链与页面元数据
function parseSciHubHtml(html, origin) {
  let pdfUrl = null;

  // 1. 匹配 <iframe src = "..."> / <embed src = "..."> / <object data = "...">
  let match = html.match(/<iframe[^>]+src\s*=\s*["']([^"']+)["']/i);
  if (!match) match = html.match(/<embed[^>]+src\s*=\s*["']([^"']+)["']/i);
  if (!match) match = html.match(/<object[^>]+data\s*=\s*["']([^"']+)["']/i);

  // 2. 匹配 meta citation_pdf_url
  if (!match) match = html.match(/name\s*=\s*["']citation_pdf_url["']\s+content\s*=\s*["']([^"']+)["']/i);
  if (!match) match = html.match(/content\s*=\s*["']([^"']+)["']\s+name\s*=\s*["']citation_pdf_url["']/i);

  // 3. 匹配 download 容器 / direct href / onclick
  if (!match) match = html.match(/class\s*=\s*["']download["'][^>]*><a[^>]+href\s*=\s*["']([^"']+)["']/i);
  if (!match) match = html.match(/onclick\s*=\s*["']location\.href\s*=\s*['"]([^'"]+)['"]/i);
  if (!match) match = html.match(/href\s*=\s*["']([^"']*(?:\.pdf|\/storage\/)[^"']*)["']/i);

  // 4. 兜底匹配任意 /storage/ 或 /tree/ 路径
  if (!match) match = html.match(/\/(?:storage|tree|pdf)\/[a-zA-Z0-9\/_.-]+\.pdf/i);

  if (match) {
    let rawUrl = (match[1] || match[0]).split("#")[0].trim();
    if (rawUrl.startsWith("//")) pdfUrl = `https:${rawUrl}`;
    else if (rawUrl.startsWith("/")) pdfUrl = `${origin}${rawUrl}`;
    else if (!rawUrl.startsWith("http")) pdfUrl = `${origin}/${rawUrl}`;
    else pdfUrl = rawUrl;
  }

  // 提取标题
  let title = null;
  const titleMatch = html.match(/<div class\s*=\s*["']title["']>([^<]+)<\/div>/i) ||
                     html.match(/<title>(?:Sci-(?:Hub|Net):\s*)?([^<]+)<\/title>/i);
  if (titleMatch) title = titleMatch[1].trim();

  let year = null;
  const yearMatch = html.match(/<span class\s*=\s*["']year["']>([^<]+)<\/span>/i);
  if (yearMatch) year = yearMatch[1].trim();

  return pdfUrl ? { pdfUrl, title, year } : null;
}

// 核心增强：在扩展内部直接拉取 PDF 二进制并转为 Data URL（免疫 Referer 防盗链与 403 拦截）
async function fetchPdfDataUrl(targetUrl, refererUrl) {
  try {
    const headers = {
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    };
    if (refererUrl) headers["Referer"] = refererUrl;

    const res = await fetch(targetUrl, {
      headers: headers,
      signal: AbortSignal.timeout(15000)
    });

    if (res.ok) {
      const buffer = await res.arrayBuffer();
      return bufferToDataUrl(buffer);
    }
  } catch (e) {
    console.warn("fetchPdfDataUrl failed:", e);
  }
  return null;
}

function bufferToDataUrl(buffer) {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  const chunkSize = 16384;
  for (let i = 0; i < len; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunkSize, len)));
  }
  return "data:application/pdf;base64," + btoa(binary);
}

// ----------------------------------------------------
// 步骤 4：调用 Chrome 原生下载管理器保存文件 (内存 Data URL 瞬间落盘)
// ----------------------------------------------------
function startBrowserDownload(paper, dataUrl) {
  return new Promise((resolve, reject) => {
    const cleanTitle = (paper.title || "Paper")
      .replace(/[\/\\:*?"<>|]/g, "_")
      .replace(/\s+/g, " ")
      .trim()
      .substring(0, 80);

    const cleanAuthor = (paper.author || "Author")
      .replace(/[\/\\:*?"<>|]/g, "_")
      .trim();

    const yearStr = paper.year ? `[${paper.year}] ` : "";
    const filename = `Papers/${yearStr}${cleanAuthor} - ${cleanTitle}.pdf`;

    chrome.downloads.download(
      {
        url: dataUrl,
        filename: filename,
        conflictAction: "uniquify",
        saveAs: false
      },
      (downloadId) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(downloadId);
        }
      }
    );
  });
}

// ----------------------------------------------------
// 工具函数：保存历史记录 & 桌面系统通知
// ----------------------------------------------------
async function saveToHistory(item) {
  const data = await chrome.storage.local.get(["download_history"]);
  let list = data.download_history || [];
  list.unshift(item);
  if (list.length > 20) list = list.slice(0, 20);
  await chrome.storage.local.set({ download_history: list });
}

function notify(title, message) {
  chrome.notifications.create({
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: title,
    message: message
  });
}

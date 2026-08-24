// ==========================================
// Paper DOI Downloader - Popup 前端交互 (纯净极速版)
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
  const doiInput = document.getElementById("doiInput");
  const pasteBtn = document.getElementById("pasteBtn");
  const downloadBtn = document.getElementById("downloadBtn");
  const loadingSpinner = document.getElementById("loadingSpinner");
  const btnText = downloadBtn.querySelector(".btn-text");
  const statusBox = document.getElementById("statusBox");
  const statusIcon = document.getElementById("statusIcon");
  const statusTitle = document.getElementById("statusTitle");
  const statusDesc = document.getElementById("statusDesc");
  const historyList = document.getElementById("historyList");
  const clearHistoryBtn = document.getElementById("clearHistoryBtn");

  const toggleSettingsBtn = document.getElementById("toggleSettingsBtn");
  const settingsPanel = document.getElementById("settingsPanel");
  const customMirrorInput = document.getElementById("customMirrorInput");
  const saveSettingsBtn = document.getElementById("saveSettingsBtn");

  // 1. 初始化：加载历史记录与设置
  renderHistory();
  chrome.runtime.sendMessage({ action: "get_history" }, (res) => {
    if (res && res.customMirror) {
      customMirrorInput.value = res.customMirror;
    }
  });

  // 设置面板切换
  toggleSettingsBtn.addEventListener("click", () => {
    settingsPanel.classList.toggle("hidden");
  });

  saveSettingsBtn.addEventListener("click", () => {
    const mirror = customMirrorInput.value.trim();
    chrome.runtime.sendMessage(
      { action: "save_settings", mirror },
      () => {
        settingsPanel.classList.add("hidden");
        showStatus("success", "设置已保存", "已更新自定义镜像节点。");
      }
    );
  });

  // 2. 自动聚焦输入框，尝试从剪贴板预填 DOI
  doiInput.focus();
  navigator.clipboard.readText().then((text) => {
    if (text && /10\.\d{4,9}\//.test(text)) {
      doiInput.value = text.trim();
    }
  }).catch(() => {});

  // 3. 点击一键粘贴
  pasteBtn.addEventListener("click", async () => {
    try {
      const text = await navigator.clipboard.readText();
      doiInput.value = text.trim();
      doiInput.focus();
    } catch (e) {
      showStatus("error", "读取剪贴板失败", "请手动按 Ctrl+V / Cmd+V 粘贴。");
    }
  });

  // 4. 回车触发下载
  doiInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      downloadBtn.click();
    }
  });

  // 5. 点击全自动下载按钮
  downloadBtn.addEventListener("click", () => {
    const rawDoi = doiInput.value.trim();
    if (!rawDoi) {
      showStatus("error", "请输入 DOI", "例如：10.1038/nature12373");
      return;
    }

    setLoading(true);
    showStatus("info", "全自动检索与下载中...", "正在后台检索学术官方库与 Sci-Hub 节点直链...");

    chrome.runtime.sendMessage(
      { action: "download_doi", doi: rawDoi },
      (response) => {
        setLoading(false);

        if (!response) {
          showStatus("error", "通信失败", "后台服务无响应，请在扩展管理页刷新扩展后重试。");
          return;
        }

        if (response.success) {
          const item = response.data;
          showStatus(
            "success",
            "🎉 下载已启动！",
            `《${item.title || item.doi}》\n已自动保存至浏览器的 Papers/ 文件夹！`
          );
          renderHistory();
        } else {
          showStatus("error", "未能成功下载", response.error || "未能获取到该文献的有效下载流。");
        }
      }
    );
  });

  // 6. 实时接收后台多步执行进度
  chrome.runtime.onMessage.addListener((request) => {
    if (request.action === "progress_update") {
      statusDesc.textContent = request.message;
    }
  });

  // 7. 清空历史
  clearHistoryBtn.addEventListener("click", () => {
    chrome.storage.local.set({ download_history: [] }, () => {
      renderHistory();
    });
  });

  // 辅助函数：设置按钮加载状态
  function setLoading(loading) {
    downloadBtn.disabled = loading;
    if (loading) {
      loadingSpinner.classList.remove("hidden");
      btnText.textContent = "正在全自动下载中...";
    } else {
      loadingSpinner.classList.add("hidden");
      btnText.textContent = "⏬ 立即全自动下载";
    }
  }

  // 辅助函数：状态提示
  function showStatus(type, title, desc) {
    statusBox.className = `status-box ${type}`;
    statusBox.classList.remove("hidden");

    if (type === "info") statusIcon.textContent = "⏳";
    else if (type === "success") statusIcon.textContent = "✅";
    else if (type === "error") statusIcon.textContent = "❌";

    statusTitle.textContent = title;
    statusDesc.textContent = desc;
  }

  // 辅助函数：渲染下载历史
  function renderHistory() {
    chrome.storage.local.get(["download_history"], (res) => {
      const list = res.download_history || [];
      if (list.length === 0) {
        historyList.innerHTML = '<div class="empty-state">暂无下载记录</div>';
        return;
      }

      historyList.innerHTML = list
        .map(
          (item) => `
          <div class="history-item" data-doi="${escapeHtml(item.doi)}" title="${escapeHtml(item.title)}">
            <div class="history-item-title">${escapeHtml(item.title || item.doi)}</div>
            <div class="history-item-meta">
              <span>👤 ${escapeHtml(item.author || "Unknown")} · ${item.year || ""}</span>
              <span>🏷️ ${escapeHtml(item.source || "已保存")}</span>
            </div>
          </div>
        `
        )
        .join("");

      // 点击历史项自动填入并重新下载
      historyList.querySelectorAll(".history-item").forEach((el) => {
        el.addEventListener("click", () => {
          doiInput.value = el.getAttribute("data-doi");
          downloadBtn.click();
        });
      });
    });
  }

  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
});

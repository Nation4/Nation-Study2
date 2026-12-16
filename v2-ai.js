/**
 * Nation Study V.2.7 — Sistem AI Terhubung, Anti-Hilang Folder & Parser PDF Akurat (v2-ai.js)
 * - Proteksi Folder Anti-Hilang saat Refresh (Backup & Merge otomatis terhadap overwrite sinkronisasi)
 * - Kuota Harian Standar (8B FP8): 15x Tanya Tutor / 10x Buat Materi | VIP (70B): 60x Tanya / 30x Materi
 * - Dual Parser (JSON + Teks Bernomor) agar 4-5 soal kuis AI selalu terbaca dari isi PDF
 */

(function () {
  const FOLDERS_KEY = "nationStudy_folders";
  const FOLDERS_BACKUP_KEY = "nationStudy_folders_backup";
  const PROFILE_KEY = "nationStudy_profile";
  const CF_KEY = "nationStudy_cfSettings";
  const QUOTA_KEY = "nationStudy_aiQuota";
  const QUOTA_SCHEMA_VER = "2.7";

  const MODEL_8B_ACTIVE = "@cf/meta/llama-3.1-8b-instruct-fp8";
  const MODEL_70B_ACTIVE = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

  const aiState = {
    busy: false,
    waitTimerId: null,
    waitSeconds: 0,
    lastAudioFile: null,
  };

  function esc(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toast(msg) {
    let el = document.getElementById("ns-v2-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "ns-v2-toast";
      el.className = "fixed top-20 right-4 z-[10000] px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-bold text-white transition-opacity duration-300";
      el.style.backgroundColor = "#1B4332";
      el.style.borderLeft = "4px solid #D97706";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3400);
  }

  // =========================================================================
  // 0. PROTEKSI PENYIMPANAN FOLDER (ANTI HILANG SAAT REFRESH / CLOUD SYNC)
  // =========================================================================
  function compactFoldersForStorage(list) {
    if (!Array.isArray(list)) return [];
    return list.map(f => ({
      ...f,
      updatedAt: f.updatedAt || Date.now(),
      materials: Array.isArray(f.materials)
        ? f.materials.map(m => ({
            ...m,
            // Batasi maksimal 22.000 karakter per materi agar localStorage tidak penuh (QuotaExceeded)
            text: typeof m.text === "string" ? m.text.slice(0, 22000) : "",
          }))
        : [],
    }));
  }

  function mergeFolderLists(primaryList, backupList) {
    const map = new Map();
    [...(Array.isArray(backupList) ? backupList : []), ...(Array.isArray(primaryList) ? primaryList : [])].forEach(f => {
      if (!f || !f.id) return;
      const key = String(f.id);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, f);
      } else {
        const tNew = Number(f.updatedAt) || 0;
        const tOld = Number(existing.updatedAt) || 0;
        const matNew = Array.isArray(f.materials) ? f.materials.length : 0;
        const matOld = Array.isArray(existing.materials) ? existing.materials.length : 0;
        if (tNew >= tOld || matNew > matOld) {
          map.set(key, {
            ...existing,
            ...f,
            materials: matNew >= matOld ? f.materials : existing.materials,
            learningData: { ...(existing.learningData || {}), ...(f.learningData || {}) },
          });
        }
      }
    });
    return Array.from(map.values());
  }

  function getFolders() {
    try {
      const main = JSON.parse(localStorage.getItem(FOLDERS_KEY) || "[]");
      const backup = JSON.parse(localStorage.getItem(FOLDERS_BACKUP_KEY) || "[]");
      if (backup.length > main.length) {
        const merged = mergeFolderLists(main, backup);
        saveFolders(merged);
        return merged;
      }
      return Array.isArray(main) ? main : [];
    } catch (_) {
      return [];
    }
  }

  function saveFolders(list) {
    const compacted = compactFoldersForStorage(list);
    const json = JSON.stringify(compacted);
    try {
      localStorage.setItem(FOLDERS_KEY, json);
      localStorage.setItem(FOLDERS_BACKUP_KEY, json);
    } catch (e) {
      // Jika masih penuh, pangkas teks lebih ketat agar folder tetap tersimpan
      const ultraCompact = compacted.map(f => ({
        ...f,
        materials: (f.materials || []).map(m => ({ ...m, text: (m.text || "").slice(0, 8000) })),
      }));
      const fallbackJson = JSON.stringify(ultraCompact);
      try {
        localStorage.setItem(FOLDERS_KEY, fallbackJson);
        localStorage.setItem(FOLDERS_BACKUP_KEY, fallbackJson);
      } catch (_) {}
    }
  }

  // Pantau & pulihkan folder jika Firebase/Cloud menimpa localStorage dengan data lama saat refresh
  (function installFolderPersistenceGuard() {
    const origSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function (key, value) {
      if (key === FOLDERS_KEY) {
        try {
          const incoming = JSON.parse(value || "[]");
          const backup = JSON.parse(localStorage.getItem(FOLDERS_BACKUP_KEY) || "[]");
          // Jika incoming lebih sedikit dari backup (tanda overwrite data lama saat refresh), gabungkan!
          const isExplicitDelete = Boolean(window.__NS_ALLOW_FOLDER_DELETE__);
          if (!isExplicitDelete && Array.isArray(backup) && backup.length > incoming.length) {
            const merged = compactFoldersForStorage(mergeFolderLists(incoming, backup));
            const mergedStr = JSON.stringify(merged);
            origSetItem(FOLDERS_KEY, mergedStr);
            origSetItem(FOLDERS_BACKUP_KEY, mergedStr);
            return;
          }
          const compactedStr = JSON.stringify(compactFoldersForStorage(incoming));
          origSetItem(FOLDERS_KEY, compactedStr);
          origSetItem(FOLDERS_BACKUP_KEY, compactedStr);
          return;
        } catch (_) {}
      }
      return origSetItem(key, value);
    };

    // Tandai jika pengguna sengaja menekan tombol hapus folder
    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-delete-folder], .delete-folder-btn, [title*='Hapus Folder']")) {
        window.__NS_ALLOW_FOLDER_DELETE__ = true;
        setTimeout(() => { window.__NS_ALLOW_FOLDER_DELETE__ = false; }, 1500);
      }
    }, true);

    // Pastikan saat halaman selesai dimuat, backup dan main selalu sinkron
    window.addEventListener("DOMContentLoaded", () => {
      getFolders();
    });
  })();

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getProfileSafe() {
    try {
      return JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    } catch (_) {
      return {};
    }
  }

  function isVipUser() {
    if (window.NationStudyRewards?.isVip) {
      return Boolean(window.NationStudyRewards.isVip());
    }
    const p = getProfileSafe();
    return Boolean(p.vipUntil && new Date(p.vipUntil).getTime() > Date.now());
  }

  function getActiveModelId() {
    return isVipUser() ? MODEL_70B_ACTIVE : MODEL_8B_ACTIVE;
  }

  function getUserId() {
    const fbUid = window.firebase?.auth?.()?.currentUser?.uid;
    if (fbUid) return fbUid;
    const p = getProfileSafe();
    return p.uid || p.email || p.certSerial || "guest_local";
  }

  function getDailyLimits() {
    return isVipUser()
      ? { tutor: 60, generate: 30 }
      : { tutor: 15, generate: 10 };
  }

  function getLocalQuota() {
    const today = getTodayISO();
    try {
      const raw = JSON.parse(localStorage.getItem(QUOTA_KEY) || "{}");
      // Otomatis pulihkan kuota lama yang sempat terpotong akibat bug versi sebelumnya
      if (raw.date === today && raw.ver === QUOTA_SCHEMA_VER) {
        return {
          ver: QUOTA_SCHEMA_VER,
          date: today,
          tutor: Number(raw.tutor) || 0,
          generate: Number(raw.generate) || 0,
          rewardedChats: Number(raw.rewardedChats) || 0,
        };
      }
    } catch (_) {}
    const fresh = { ver: QUOTA_SCHEMA_VER, date: today, tutor: 0, generate: 0, rewardedChats: 0 };
    localStorage.setItem(QUOTA_KEY, JSON.stringify(fresh));
    return fresh;
  }

  function saveLocalQuota(q) {
    localStorage.setItem(QUOTA_KEY, JSON.stringify({ ...q, ver: QUOTA_SCHEMA_VER }));
  }

  function giveStudyRewards(xpAmount, coinAmount, reason) {
    if (window.NationStudyRewards?.addRewards) {
      window.NationStudyRewards.addRewards(xpAmount, coinAmount, reason);
      return;
    }
    try {
      const p = getProfileSafe();
      p.xp = (p.xp || 0) + xpAmount;
      p.coins = (p.coins || 0) + coinAmount;
      localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
      const hx = document.getElementById("home-xp");
      const hl = document.getElementById("home-level");
      if (hx) hx.textContent = `${p.xp} XP`;
      if (hl) hl.textContent = `Lv. ${Math.floor(p.xp / 100) + 1}`;
      if (reason) toast(`+${xpAmount} XP & +${coinAmount} Koin: ${reason}`);
    } catch (_) {}
  }

  function getCFSettings() {
    try {
      const raw = localStorage.getItem(CF_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        mode: parsed.mode || "server",
        accountId: parsed.accountId || "",
        apiToken: parsed.apiToken || "",
        model: getActiveModelId(),
      };
    } catch (_) {
      return {
        mode: "server",
        accountId: "",
        apiToken: "",
        model: getActiveModelId(),
      };
    }
  }

  function saveCFSettings(cfg) {
    localStorage.setItem(CF_KEY, JSON.stringify({
      mode: cfg.mode || "server",
      accountId: cfg.accountId || "",
      apiToken: cfg.apiToken || "",
      model: getActiveModelId(),
    }));
  }

  function getActiveFolder() {
    if (window.NS_V2?.getActiveFolder) {
      const f = window.NS_V2.getActiveFolder();
      if (f) return f;
    }
    const folders = getFolders();
    return folders[0] || null;
  }

  function collectFolderContext(folder) {
    if (!folder || !Array.isArray(folder.materials) || !folder.materials.length) {
      return "";
    }
    return folder.materials
      .map((m, i) => `=== SUMBER ${i + 1}: ${m.title} ===\n${(m.text || "").trim().slice(0, 3200)}`)
      .join("\n\n")
      .slice(0, 6500);
  }

  // =========================================================================
  // 1. INISIALISASI PANEL CHAT DI DALAM FOLDER (RIWAYAT + TOOLBAR + KUOTA)
  // =========================================================================
  function initChatPane(folder) {
    const msgBox = document.getElementById("v2-chat-messages");
    const slot = document.getElementById("v2-ai-quickbar-slot");
    if (!msgBox || !slot) return;

    const cfg = getCFSettings();
    const vip = isVipUser();
    const q = getLocalQuota();
    const lim = getDailyLimits();
    const remTutor = Math.max(0, lim.tutor - q.tutor);
    const remGen = Math.max(0, lim.generate - q.generate);

    const statusBadge = cfg.mode === "sim"
      ? `<span class="font-extrabold text-amber-600">🧠 Mode Simulasi Lokal</span>`
      : vip
      ? `<span class="font-extrabold text-amber-500">⭐ Scholar VIP • AI Llama 3.3 70B</span>`
      : `<span class="font-extrabold text-emerald-600 dark:text-emerald-400">☁️ Cloudflare AI (8B FP8)</span>`;

    slot.innerHTML = `
      <div class="p-2.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1 text-[11px]">
          ${statusBadge}
          <span class="font-bold opacity-75">Sisa Hari Ini: 💬 ${remTutor}/${lim.tutor} • 📚 ${remGen}/${lim.generate}</span>
        </div>
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button type="button" data-ai-tool="summary" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold whitespace-nowrap shrink-0">📝 Buat Rangkuman</button>
          <button type="button" data-ai-tool="slides" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold whitespace-nowrap shrink-0">🎞️ Buat Slide</button>
          <button type="button" data-ai-tool="infographic" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold whitespace-nowrap shrink-0">📊 Buat Infografik</button>
          <button type="button" data-ai-tool="flashcards" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold whitespace-nowrap shrink-0">🗂️ Buat Flashcard</button>
          <button type="button" data-ai-tool="quiz" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold whitespace-nowrap shrink-0">❓ Buat Kuis</button>
          <button type="button" data-ai-prompt="Jelaskan isi materi dari sumber PDF di folder ini secara runtut dengan contoh nyata." class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-[11px] font-bold whitespace-nowrap shrink-0">💡 Jelaskan Santai</button>
          <button type="button" data-ai-prompt="Buatkan 3 contoh soal latihan beserta pembahasan langkah demi langkah berdasarkan isi teks di folder ini." class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-[11px] font-bold whitespace-nowrap shrink-0">🧮 Contoh Soal</button>
        </div>
      </div>
    `;

    const history = folder?.chatHistory || [];
    if (!history.length) {
      msgBox.innerHTML = `
        <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/70 dark:border-[#263A32] text-xs leading-relaxed">
          <div class="font-extrabold text-[#1B4332] dark:text-emerald-400 mb-1">🌿 Tutor Nation Study</div>
          Halo! Saya sudah membaca isi materi pada folder <strong>${esc(folder.name)}</strong>. Tanyakan apa saja atau pilih tombol alat belajar di bawah ini.
        </div>
      `;
    } else {
      msgBox.innerHTML = "";
      history.forEach(item => {
        appendChatBubble(item.role, esc(item.text), "", item.jumpTab || "");
      });
    }
  }

  function appendChatBubble(role, htmlContent, id = "", jumpTab = "") {
    const box = document.getElementById("v2-chat-messages");
    if (!box) return null;

    const tabNames = {
      summary: "📖 Buka Tab Rangkuman →",
      slides: "🎞️ Buka Tab Slide →",
      infographic: "📊 Buka Tab Infografik →",
      flashcards: "🗂️ Buka Tab Flashcard →",
      quiz: "❓ Buka Tab Kuis →",
    };

    const wrap = document.createElement("div");
    if (id) wrap.id = id;
    wrap.className = role === "user"
      ? "w-full flex justify-end my-1.5"
      : "w-full flex justify-start my-1.5";

    const jumpBtnHtml = jumpTab && tabNames[jumpTab]
      ? `<div class="mt-2.5 pt-2 border-t border-gray-200/70 dark:border-[#263A32]">
           <button type="button" data-jump-ws-tab="${esc(jumpTab)}" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold shadow-2xs">
             ${tabNames[jumpTab]}
           </button>
         </div>`
      : "";

    wrap.innerHTML =
      role === "user"
        ? `<div class="max-w-[82%] rounded-2xl rounded-br-sm px-3.5 py-2.5 text-xs sm:text-sm text-white shadow-xs break-words" style="background-color:#1B4332;">${htmlContent}</div>`
        : `<div class="max-w-[90%] rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs sm:text-sm bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] leading-relaxed break-words">
             <div class="text-[11px] font-extrabold text-[#1B4332] dark:text-emerald-400 mb-1">🌿 Tutor Nation Study</div>
             <div class="whitespace-pre-wrap">${htmlContent}</div>
             ${jumpBtnHtml}
           </div>`;

    box.appendChild(wrap);
    box.scrollTop = box.scrollHeight;
    return wrap;
  }

  // =========================================================================
  // 2. ANIMASI TUNGGU CHAT AI
  // =========================================================================
  function showWaitingIndicator(customStatus = "AI sedang membaca materi PDF & menyusun jawaban") {
    aiState.busy = true;
    aiState.waitSeconds = 0;

    const submitBtn = document.getElementById("v2-chat-submit");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "⏳...";
      submitBtn.classList.add("opacity-60");
    }

    const waitHtml = `
      <div class="flex items-center gap-2.5 py-1 text-xs font-bold text-[#1B4332] dark:text-emerald-400">
        <span class="inline-flex items-center gap-1 shrink-0">
          <span class="w-2 h-2 rounded-full bg-amber-500 animate-bounce" style="animation-delay:0ms"></span>
          <span class="w-2 h-2 rounded-full bg-amber-500 animate-bounce" style="animation-delay:150ms"></span>
          <span class="w-2 h-2 rounded-full bg-amber-500 animate-bounce" style="animation-delay:300ms"></span>
        </span>
        <span id="v2-ai-wait-text">⏳ ${esc(customStatus)}... (0d)</span>
      </div>
    `;
    appendChatBubble("ai", waitHtml, "v2-ai-waiting-bubble");

    clearInterval(aiState.waitTimerId);
    aiState.waitTimerId = setInterval(() => {
      aiState.waitSeconds += 1;
      const lbl = document.getElementById("v2-ai-wait-text");
      if (lbl) {
        lbl.textContent = `⏳ ${customStatus}... (${aiState.waitSeconds}d)`;
      }
    }, 1000);
  }

  function hideWaitingIndicator() {
    aiState.busy = false;
    clearInterval(aiState.waitTimerId);
    aiState.waitTimerId = null;

    const bubble = document.getElementById("v2-ai-waiting-bubble");
    if (bubble) bubble.remove();

    const submitBtn = document.getElementById("v2-chat-submit");
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Kirim";
      submitBtn.classList.remove("opacity-60");
    }
  }

  // =========================================================================
  // 3. PENGATURAN PEMBATAS KUOTA AI & STATUS SCHOLAR VIP
  // =========================================================================
  function upgradeSettingsModal() {
    const modal = document.getElementById("settings-modal");
    if (!modal) return;

    const oldSelect = document.getElementById("ai-mode-select");
    const targetContainer = document.getElementById("v2-cf-settings-box")?.parentElement || oldSelect?.parentElement?.parentElement;
    if (!targetContainer) return;

    const cfg = getCFSettings();
    const vip = isVipUser();
    const q = getLocalQuota();
    const lim = getDailyLimits();
    const p = getProfileSafe();

    const tutorPct = Math.min(100, Math.round((q.tutor / lim.tutor) * 100));
    const genPct = Math.min(100, Math.round((q.generate / lim.generate) * 100));

    targetContainer.innerHTML = `
      <div id="v2-cf-settings-box" class="space-y-3.5">
        <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-xs font-extrabold">📊 Pembatas Kuota AI Harian</div>
              <div class="text-[11px] opacity-70">Reset otomatis setiap hari pukul 00.00</div>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
              vip ? "bg-amber-500 text-white" : "bg-[#1B4332] text-white"
            }">
              ${vip ? "⭐ Scholar VIP (70B)" : "Standar (8B FP8)"}
            </span>
          </div>

          <div class="space-y-2 text-xs">
            <div>
              <div class="flex justify-between font-bold mb-1">
                <span>💬 Tanya Tutor AI</span>
                <span>${q.tutor} / ${lim.tutor} kali</span>
              </div>
              <div class="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden">
                <div class="h-full bg-[#1B4332] transition-all" style="width:${tutorPct}%"></div>
              </div>
            </div>

            <div>
              <div class="flex justify-between font-bold mb-1">
                <span>📚 Buat Materi (Rangkuman / Kuis / Slide)</span>
                <span>${q.generate} / ${lim.generate} sesi</span>
              </div>
              <div class="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden">
                <div class="h-full bg-amber-500 transition-all" style="width:${genPct}%"></div>
              </div>
            </div>
          </div>

          <div class="pt-1 border-t border-gray-200 dark:border-[#263A32] flex items-center justify-between gap-2">
            <span class="text-[11px] font-bold opacity-80">Saldo: 🪙 ${p.coins || 0} Koin</span>
            <button type="button" id="v2-goto-vip-shop" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold shadow-2xs">
              ${vip ? "⭐ Perpanjang VIP di Profil" : "🚀 Buka AI 70B & Kuota VIP (Toko Koin)"}
            </button>
          </div>
        </div>

        <div>
          <label class="block text-xs font-bold uppercase tracking-wider opacity-70 mb-1">Mode Mesin AI</label>
          <select id="v2-cf-mode" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#0D1512] px-3 py-2 text-sm font-semibold">
            <option value="server" ${cfg.mode === "server" ? "selected" : ""}>☁️ Server Cloudflare AI (${vip ? "Llama 3.3 70B VIP" : "Llama 3.1 8B FP8"})</option>
            <option value="sim" ${cfg.mode === "sim" ? "selected" : ""}>🧠 Mode Simulasi Lokal (Hemat 0 Kuota)</option>
            <option value="cloudflare" ${cfg.mode === "cloudflare" ? "selected" : ""}>🔑 Token Cloudflare Pribadi (Opsional)</option>
          </select>
        </div>

        <div id="v2-cf-credentials" class="${cfg.mode === "cloudflare" ? "" : "hidden"} space-y-2.5 p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32]">
          <div>
            <label class="block text-[11px] font-bold uppercase opacity-75 mb-1">Cloudflare Account ID</label>
            <input type="text" id="v2-cf-account" value="${esc(cfg.accountId)}" placeholder="Contoh: 8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#16221D] px-3 py-2 text-xs font-mono" />
          </div>
          <div>
            <label class="block text-[11px] font-bold uppercase opacity-75 mb-1">Cloudflare API Token (Workers AI)</label>
            <input type="password" id="v2-cf-token" value="${esc(cfg.apiToken)}" placeholder="Tempel API Token Cloudflare..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#16221D] px-3 py-2 text-xs font-mono" />
          </div>
          <div class="flex items-center justify-between pt-1">
            <span id="v2-cf-test-status" class="text-[11px] opacity-75">Tersimpan lokal di perangkatmu.</span>
            <button type="button" id="v2-cf-test-btn" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold">
              🧪 Tes Koneksi
            </button>
          </div>
        </div>
      </div>
    `;
  }

  async function callCloudflareAI(messages, options = {}) {
    const cfg = getCFSettings();
    const vip = isVipUser();
    const selectedModel = getActiveModelId();

    const res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: options.action || "chat",
        actionType: options.actionType || "tutor",
        userId: getUserId(),
        isVip: vip,
        queryText: options.queryText || "",
        hasFolderContext: Boolean(options.hasFolderContext),
        skipQuota: Boolean(options.skipQuota),
        accountId: cfg.mode === "cloudflare" ? cfg.accountId : "",
        apiToken: cfg.mode === "cloudflare" ? cfg.apiToken : "",
        model: selectedModel,
        messages,
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      const err = new Error(data.error || "Gagal terhubung ke server AI.");
      err.quotaExceeded = Boolean(data.quotaExceeded);
      throw err;
    }

    return data;
  }

  // =========================================================================
  // 4. DUAL PARSER (JSON + TEKS BERNOMOR) UNTUK OUTPUT LLAMA 3.1 8B FP8
  // =========================================================================
  function sanitizeJsonStrings(raw) {
    let inString = false;
    let escaped = false;
    let out = "";
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        out += ch;
        continue;
      }
      if (inString) {
        if (ch === "\n") { out += "\\n"; continue; }
        if (ch === "\r") { continue; }
        if (ch === "\t") { out += " "; continue; }
      }
      out += ch;
    }
    return out.replace(/,\s*([}\]])/g, "$1");
  }

  function extractJSONBlock(text) {
    if (!text) return null;
    try {
      const cleaned = String(text)
        .replace(/```json/gi, "")
        .replace(/```/g, "")
        .trim();

      const firstBrace = cleaned.indexOf("{");
      const firstBracket = cleaned.indexOf("[");
      let start = -1;
      if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) start = firstBrace;
      else start = firstBracket;
      if (start === -1) return null;

      const endBrace = cleaned.lastIndexOf("}");
      const endBracket = cleaned.lastIndexOf("]");
      const end = Math.max(endBrace, endBracket);
      if (end <= start) return null;

      const slice = cleaned.slice(start, end + 1);
      try {
        return JSON.parse(slice);
      } catch (_) {
        return JSON.parse(sanitizeJsonStrings(slice));
      }
    } catch (_) {
      return null;
    }
  }

  // Fallback parser jika Llama 8B membalas dalam format teks biasa (1. ... A. ... B. ... Jawaban: ...)
  function parsePlainTextQuiz(rawText) {
    if (!rawText) return null;
    const blocks = String(rawText).split(/\n\s*(?=\d+[\.\)]\s+)/).filter(Boolean);
    const questions = [];
    const letterMap = { A: 0, B: 1, C: 2, D: 3 };

    for (const blk of blocks) {
      const lines = blk.split("\n").map(l => l.trim()).filter(Boolean);
      if (lines.length < 5) continue;
      const qLine = lines[0].replace(/^\d+[\.\)]\s*/, "").trim();
      const optA = lines.find(l => /^A[\.\)]\s+/i.test(l))?.replace(/^A[\.\)]\s+/i, "").trim();
      const optB = lines.find(l => /^B[\.\)]\s+/i.test(l))?.replace(/^B[\.\)]\s+/i, "").trim();
      const optC = lines.find(l => /^C[\.\)]\s+/i.test(l))?.replace(/^C[\.\)]\s+/i, "").trim();
      const optD = lines.find(l => /^D[\.\)]\s+/i.test(l))?.replace(/^D[\.\)]\s+/i, "").trim();
      const ansLine = lines.find(l => /^(jawaban|kunci|answer)\s*:/i.test(l));
      const expLine = lines.find(l => /^(pembahasan|penjelasan|explanation)\s*:/i.test(l));

      if (qLine && optA && optB && optC && optD) {
        let ansIdx = 0;
        if (ansLine) {
          const m = ansLine.match(/:\s*([A-Da-d])/i);
          if (m) ansIdx = letterMap[m[1].toUpperCase()] ?? 0;
        }
        questions.push({
          question: qLine,
          options: [optA, optB, optC, optD],
          answer: ansIdx,
          explanation: expLine
            ? expLine.replace(/^(pembahasan|penjelasan|explanation)\s*:\s*/i, "").trim()
            : `Jawaban yang benar adalah ${["A", "B", "C", "D"][ansIdx]} sesuai materi pada dokumen.`,
        });
      }
    }
    return questions.length >= 2 ? questions : null;
  }

  function unwrapArrayFromParsed(parsed) {
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === "object") {
      for (const key of Object.keys(parsed)) {
        if (Array.isArray(parsed[key]) && parsed[key].length > 0) {
          return parsed[key];
        }
      }
    }
    return null;
  }

  function normalizeGeneratedToolData(toolType, rawReply, folder) {
    const parsed = extractJSONBlock(rawReply);
    const topic = folder?.subject || folder?.name || "Materi Pelajaran";

    if (toolType === "quiz") {
      let arr = unwrapArrayFromParsed(parsed);
      if (!arr || !arr.length) {
        return parsePlainTextQuiz(rawReply);
      }
      const letterMap = { A: 0, B: 1, C: 2, D: 3 };
      const cleaned = arr
        .map(q => {
          const question = String(q.question || q.soal || q.pertanyaan || "").trim();
          let opts = q.options || q.pilihan || q.opsi || q.choices || [];
          if (!Array.isArray(opts) && typeof opts === "object") {
            opts = Object.values(opts);
          }
          opts = opts.map(o => String(o).replace(/^[A-Da-d][\.\)]\s*/, "").trim()).filter(Boolean);
          while (opts.length < 4) opts.push(`Pilihan ${opts.length + 1}`);

          let ans = q.answer ?? q.jawaban ?? q.correct ?? 0;
          if (typeof ans === "string") {
            const up = ans.trim().toUpperCase().charAt(0);
            ans = letterMap[up] !== undefined ? letterMap[up] : parseInt(ans, 10) || 0;
          }
          ans = Math.max(0, Math.min(3, Number(ans) || 0));

          return {
            question,
            options: opts.slice(0, 4),
            answer: ans,
            explanation: String(q.explanation || q.pembahasan || `Jawaban benar: ${["A", "B", "C", "D"][ans]}.`).trim(),
          };
        })
        .filter(q => q.question && q.options.length >= 2);
      return cleaned.length ? cleaned : parsePlainTextQuiz(rawReply);
    }

    if (!parsed) return null;

    if (toolType === "slides") {
      const arr = unwrapArrayFromParsed(parsed);
      if (!arr || !arr.length) return null;
      return arr.map((s, idx) => ({
        title: String(s.title || s.judul || `Bagian ${idx + 1}`).trim(),
        bullets: Array.isArray(s.bullets || s.poin || s.points)
          ? (s.bullets || s.poin || s.points).map(b => String(b).trim()).filter(Boolean)
          : [String(s.content || s.desc || s.isi || "Konsep inti materi.")],
        note: String(s.note || s.catatan || `Slide ${idx + 1}`).trim(),
      }));
    }

    if (toolType === "infographic") {
      let obj = Array.isArray(parsed) ? parsed[0] : parsed;
      if (obj && typeof obj === "object" && obj.infographic && typeof obj.infographic === "object") {
        obj = obj.infographic;
      }
      if (!obj || typeof obj !== "object") return null;

      const rawPts = obj.points || obj.items || obj.poin || obj.sections || [];
      if (!Array.isArray(rawPts) || !rawPts.length) return null;

      const pts = rawPts.map((p, idx) => {
        if (typeof p === "string") {
          return { title: `Poin Penting #${idx + 1}`, desc: p.trim() };
        }
        return {
          title: String(p.title || p.judul || `Poin Penting #${idx + 1}`).trim(),
          desc: String(p.desc || p.description || p.isi || p.penjelasan || "").trim(),
        };
      }).filter(x => x.desc);

      if (!pts.length) return null;
      const headline = String(obj.title || obj.headline || obj.judul || `Infografik: ${folder?.name || topic}`).trim();
      const conclusion = String(
        obj.conclusion || obj.kesimpulan || `Inti materi dari dokumen: ${pts[0].desc}`
      ).trim();

      return {
        title: headline,
        headline,
        subtitle: String(obj.subtitle || obj.subjudul || `Ringkasan Visual ${topic}`).trim(),
        points: pts,
        items: pts,
        conclusion,
      };
    }

    if (toolType === "flashcards") {
      const arr = unwrapArrayFromParsed(parsed);
      if (!arr || !arr.length) return null;
      return arr
        .map(c => ({
          front: String(c.front || c.pertanyaan || c.question || c.depan || "").trim(),
          back: String(c.back || c.jawaban || c.answer || c.belakang || "").trim(),
        }))
        .filter(c => c.front && c.back);
    }

    return parsed;
  }

  // =========================================================================
  // 5. CADANGAN EKSTRAKTOR KALIMAT PDF (HANYA JIKA SERVER OFFLINE TOTAL)
  // =========================================================================
  function getCleanSummarizedSentences(folder) {
    const context = collectFolderContext(folder);
    const cleanedText = context
      .replace(/=== SUMBER \d+:[^=]+===/g, " ")
      .replace(/BAB\s+\d+\s*\|?\s*[A-Z0-9\s]+KELAS\s*\d+\s*[A-Z]?\.?/gi, " ")
      .replace(/\s+/g, " ")
      .trim();

    return cleanedText
      .split(/(?<=[.!?])\s+/)
      .map(s => s.trim())
      .filter(s => s.length >= 25 && s.length <= 220);
  }

  function buildFallbackToolData(toolType, folder) {
    const sentences = getCleanSummarizedSentences(folder);
    const topic = folder?.subject || folder?.name || "Materi Pelajaran";

    if (!sentences.length) {
      return null;
    }

    const s0 = sentences[0];
    const s1 = sentences[1] || sentences[0];
    const s2 = sentences[2] || sentences[0];
    const s3 = sentences[3] || sentences[1] || sentences[0];

    if (toolType === "summary") {
      return `📌 RANGKUMAN DARI DOKUMEN (${topic.toUpperCase()}):\n\n` +
        sentences.slice(0, 5).map(s => `• ${s}`).join("\n");
    }

    if (toolType === "slides") {
      return sentences.slice(0, 4).map((s, i) => ({
        title: `Poin Materi #${i + 1}`,
        bullets: [s],
        note: `Slide ${i + 1} dari Dokumen`,
      }));
    }

    if (toolType === "infographic") {
      const pts = sentences.slice(0, 4).map((s, i) => ({
        title: `Inti Materi #${i + 1}`,
        desc: s,
      }));
      return {
        title: `Infografik: ${folder?.name || topic}`,
        headline: `Infografik: ${folder?.name || topic}`,
        subtitle: `Ringkasan Poin Penting dari Sumber Materi`,
        points: pts,
        items: pts,
        conclusion: s0,
      };
    }

    if (toolType === "flashcards") {
      return sentences.slice(0, 4).map((s, i) => ({
        front: `Jelaskan poin materi ke-${i + 1} pada dokumen "${folder?.name || topic}"!`,
        back: s,
      }));
    }

    if (toolType === "quiz") {
      // Buat 4 soal langsung dari kalimat-kalimat berbeda di dalam PDF
      return [s0, s1, s2, s3].map((correctSent, idx) => {
        const wrongPool = [s0, s1, s2, s3].filter(x => x !== correctSent);
        const opts = [
          correctSent,
          wrongPool[0] || "Pernyataan tersebut tidak terdapat dalam dokumen materi.",
          wrongPool[1] || "Konsep tersebut bertentangan dengan isi dokumen.",
          "Semua pilihan di atas tidak sesuai dengan sumber materi.",
        ];
        // Acak posisi jawaban benar berdasarkan nomor soal
        const targetPos = idx % 4;
        [opts[0], opts[targetPos]] = [opts[targetPos], opts[0]];
        return {
          question: `${idx + 1}. Berdasarkan isi dokumen "${folder?.name || topic}", pernyataan manakah yang benar sesuai bacaan?`,
          options: opts,
          answer: targetPos,
          explanation: `Sesuai kutipan materi: "${correctSent}"`,
        };
      });
    }
    return null;
  }

  // =========================================================================
  // 6. GENERATOR ALAT BELAJAR UTAMA
  // =========================================================================
  async function generateLearningTool(toolType, openTabDirectly = false) {
    if (aiState.busy) return;
    const folder = getActiveFolder();
    if (!folder) {
      toast("Buka salah satu folder Study terlebih dahulu.");
      return;
    }

    const context = collectFolderContext(folder);
    if (!context || context.length < 20) {
      toast("⚠️ Folder ini belum berisi teks materi. Klik '+ Tambah Sumber' untuk unggah PDF/teks dulu!");
      return;
    }

    const toolNames = {
      summary: "Rangkuman",
      slides: "Slide Presentasi",
      infographic: "Infografik",
      flashcards: "Flashcard",
      quiz: "Kuis Latihan",
    };
    const label = toolNames[toolType] || "Materi Belajar";

    const cfg = getCFSettings();
    const q = getLocalQuota();
    const lim = getDailyLimits();

    if (cfg.mode !== "sim" && q.generate >= lim.generate) {
      const warnMsg = `⚠️ Kuota harian Buat Materi (${lim.generate} sesi/hari) sudah habis! Buka Pengaturan (⚙️) atau tukarkan Koin ke Scholar VIP di Profil.`;
      if (!openTabDirectly && document.getElementById("v2-chat-messages")) {
        appendChatBubble("ai", esc(warnMsg));
      } else {
        toast(warnMsg);
      }
      return;
    }

    if (!openTabDirectly && document.getElementById("v2-chat-messages")) {
      appendChatBubble("user", esc(`Buatkan ${label} otomatis dari semua sumber materi di folder ini.`));
      showWaitingIndicator(`AI sedang membaca PDF & menyusun ${label}`);
    } else {
      toast(`⏳ AI sedang membaca isi PDF untuk menyusun ${label}...`);
    }

    let generated = null;
    let usedServerAI = false;

    try {
      if (cfg.mode !== "sim") {
        const prompts = {
          summary:
            `Bacalah teks sumber materi berikut dengan teliti, lalu buat RANGKUMAN TERSTRUKTUR dalam Bahasa Indonesia yang merangkum seluruh topik/subbab di dalam teks tersebut (bukan hanya kalimat pembuka). Gunakan poin-poin rapi dan cetak tebal istilah penting:\n\n${context}`,
          slides:
            `Bacalah seluruh teks materi berikut dan sarikan menjadi 4 slide presentasi yang mencakup bagian awal, tengah, dan akhir teks.\n` +
            `Balas HANYA JSON array valid:\n` +
            `[{"title":"Judul Slide","bullets":["Poin ringkas 1","Poin ringkas 2"],"note":"Catatan singkat"}]\n\nTeks Materi:\n${context}`,
          infographic:
            `Bacalah seluruh teks materi berikut, lalu sarikan 4 konsep/poin utama dari dalam teks tersebut menjadi data infografik (ringkas setiap poin dalam 1 kalimat padat, jangan menyalin mentah paragraf).\n` +
            `Balas HANYA JSON object valid:\n` +
            `{"title":"Judul Topik dari Teks","subtitle":"Subjudul singkat","points":[{"title":"Konsep 1","desc":"Ringkasan 1 kalimat dari teks"}],"conclusion":"Kesimpulan utama 1 kalimat"}\n\nTeks Materi:\n${context}`,
          flashcards:
            `Bacalah seluruh teks materi berikut dan buat 5 kartu flashcard tanya-jawab mengenai istilah, definisi, dan konsep yang ada DI DALAM teks tersebut.\n` +
            `Balas HANYA JSON array valid:\n` +
            `[{"front":"Pertanyaan dari isi teks?","back":"Jawaban sesuai isi teks"}]\n\nTeks Materi:\n${context}`,
          quiz:
            `Tugas: Buat tepat 5 soal kuis pilihan ganda yang MENGUJI PEMAHAMAN ISI TEKS MATERI BERIKUT (ambil fakta, konsep, komponen, dan contoh yang tertulis di dalam teks, JANGAN membuat soal umum di luar teks!).\n` +
            `Balas HANYA dengan JSON array valid berisi 5 objek seperti contoh ini:\n` +
            `[{"question":"Pertanyaan spesifik tentang isi teks?","options":["Pilihan A","Pilihan B","Pilihan C","Pilihan D"],"answer":0,"explanation":"Penjelasan berdasarkan teks"}]\n\nTeks Materi:\n${context}`,
        };

        const aiData = await callCloudflareAI(
          [
            {
              role: "system",
              content:
                "Kamu adalah pembuat soal dan ringkasan materi Nation Study. WAJIB 100% berpatokan pada teks sumber yang diberikan pengguna. Dilarang membuat soal di luar isi teks. Jika diminta JSON, balas HANYA array/objek JSON murni tanpa kata pengantar.",
            },
            { role: "user", content: prompts[toolType] },
          ],
          { actionType: "generate", hasFolderContext: true }
        );

        const rawReply = aiData.reply || "";
        if (toolType === "summary") {
          generated = rawReply.trim();
        } else {
          generated = normalizeGeneratedToolData(toolType, rawReply, folder);
        }

        if (generated) {
          usedServerAI = true;
        }
      }
    } catch (err) {
      if (err.quotaExceeded) {
        hideWaitingIndicator();
        appendChatBubble("ai", esc("⚠️ " + err.message));
        return;
      }
      toast("Server sibuk, memakai penyusun otomatis: " + err.message);
    }

    if (!generated) {
      await new Promise(r => setTimeout(r, 450));
      generated = buildFallbackToolData(toolType, folder);
    } else if (usedServerAI) {
      // Kuota hanya dipotong jika AI berhasil menghasilkan output valid
      const updatedQ = getLocalQuota();
      updatedQ.generate = q.generate + 1;
      saveLocalQuota(updatedQ);
    }

    if (!generated) {
      hideWaitingIndicator();
      toast("⚠️ Gagal menyusun materi. Pastikan sumber PDF memiliki teks yang dapat dibaca.");
      return;
    }

    const folders = getFolders();
    const idx = folders.findIndex(f => String(f.id) === String(folder.id));
    if (idx !== -1) {
      folders[idx].updatedAt = Date.now();
      folders[idx].learningData = folders[idx].learningData || {};
      folders[idx].learningData[toolType] = generated;
      folders[idx].chatHistory = folders[idx].chatHistory || [];
      const confirmMsg = `✅ ${label} berhasil dibuat dari isi materi PDF dan otomatis tersimpan ke tab ${label}!`;
      folders[idx].chatHistory.push(
        { role: "user", text: `Buatkan ${label} otomatis.` },
        { role: "ai", text: confirmMsg, jumpTab: toolType }
      );
      saveFolders(folders);
    }

    hideWaitingIndicator();
    giveStudyRewards(15, 5, `Membuat ${label}`);
    initChatPane(getActiveFolder());

    if (openTabDirectly && window.NS_V2?.switchWorkspaceTab) {
      window.NS_V2.switchWorkspaceTab(toolType);
    } else if (document.getElementById("v2-chat-messages")) {
      appendChatBubble(
        "ai",
        esc(`✅ ${label} berhasil dibuat dan otomatis tersimpan ke tab ${label}! Ketuk tombol di bawah untuk langsung membuka hasilnya:`),
        "",
        toolType
      );
    }
  }

  // =========================================================================
  // 7. DETEKSI PERINTAH CHAT ALAMI -> OTOMATIS SIMPAN KE TAB
  // =========================================================================
  function detectToolCommandFromChat(userText) {
    const lower = userText.toLowerCase().trim();
    const isShortCommand = lower.length <= 80;

    if (
      lower === "rangkuman" ||
      (isShortCommand && /(buat|buatkan|buatlah|bikin|tolong|coba)?\s*(rangkum|rangkuman|ringkas|ringkasan)/i.test(lower))
    ) {
      return "summary";
    }
    if (
      lower === "slide" ||
      (isShortCommand && /(buat|buatkan|buatlah|bikin|tolong)?\s*(slide|presentasi|ppt)/i.test(lower))
    ) {
      return "slides";
    }
    if (
      lower === "infografik" ||
      (isShortCommand && /(buat|buatkan|buatlah|bikin|tolong)?\s*(infografik|infografis|peta konsep|poster)/i.test(lower))
    ) {
      return "infographic";
    }
    if (
      lower === "flashcard" ||
      (isShortCommand && /(buat|buatkan|buatlah|bikin|tolong)?\s*(flashcard|flash card|kartu belajar|kartu tanya)/i.test(lower))
    ) {
      return "flashcards";
    }
    if (
      lower === "kuis" ||
      lower === "quiz" ||
      (isShortCommand && /(buat|buatkan|buatlah|bikin|tolong)?\s*(kuis|quiz|latihan soal|soal pilihan ganda|soal baru)/i.test(lower))
    ) {
      return "quiz";
    }
    return null;
  }

  async function handleChatQuestion(userText) {
    if (!userText || aiState.busy) return;

    const detectedTool = detectToolCommandFromChat(userText);
    if (detectedTool) {
      return generateLearningTool(detectedTool, false);
    }

    const cfg = getCFSettings();
    const q = getLocalQuota();
    const lim = getDailyLimits();

    if (cfg.mode !== "sim" && q.tutor >= lim.tutor) {
      appendChatBubble("user", esc(userText));
      appendChatBubble(
        "ai",
        esc(`⚠️ Kuota harian Tanya Tutor AI (${lim.tutor}x/hari) sudah habis.\n\nTukarkan Koin Study kamu ke Tiket Scholar VIP di halaman Profil → Toko Penukaran Koin untuk membuka kuota lebih besar!`)
      );
      return;
    }

    const folder = getActiveFolder();
    appendChatBubble("user", esc(userText));
    showWaitingIndicator(isVipUser() ? "AI 70B sedang menganalisis materi" : "AI 8B sedang menyusun jawaban");

    const context = collectFolderContext(folder);
    const hasMaterials = Boolean(folder?.materials?.length);
    let replyText = "";
    let usedServerAI = false;

    try {
      if (cfg.mode !== "sim") {
        const history = (folder?.chatHistory || []).slice(-4).map(m => ({
          role: m.role === "user" ? "user" : "assistant",
          content: m.text,
        }));

        const aiData = await callCloudflareAI(
          [
            {
              role: "system",
              content:
                `Kamu adalah Tutor AI resmi "Nation Study" untuk pelajar Indonesia.\n` +
                `ATURAN WAJIB:\n` +
                `1. Jawab berdasarkan [CATATAN FOLDER] di bawah ini secara akurat dan runtut.\n` +
                `2. Gunakan Bahasa Indonesia yang jelas, ramah pelajar, dan poin-poin singkat dengan cetak tebal (**kata kunci**).\n` +
                `3. Untuk soal hitungan, wajib tuliskan langkah penyelesaian berurutan.\n\n` +
                `[CATATAN FOLDER]\n${context || "Belum ada catatan materi."}`,
            },
            ...history,
            { role: "user", content: userText },
          ],
          {
            actionType: "tutor",
            queryText: userText,
            hasFolderContext: hasMaterials,
          }
        );

        replyText = aiData.reply || "";
        if (replyText.trim()) {
          usedServerAI = true;
        }
      }
    } catch (err) {
      if (err.quotaExceeded) {
        hideWaitingIndicator();
        appendChatBubble("ai", esc("⚠️ " + err.message));
        return;
      }
      replyText =
        `⚠️ Server AI sedang sibuk (${err.message}).\n\nBerikut ringkasan dari catatan materimu:\n` +
        (buildFallbackToolData("summary", folder) || "Belum ada teks materi di folder ini.");
    }

    if (!replyText) {
      await new Promise(r => setTimeout(r, 450));
      replyText =
        (buildFallbackToolData("summary", folder) || "Silakan tambahkan sumber materi terlebih dahulu.") +
        `\n\n💡 Tips: Pastikan mode Server Cloudflare AI aktif di Pengaturan (⚙️).`;
    }

    if (usedServerAI) {
      const updatedQ = getLocalQuota();
      updatedQ.tutor = q.tutor + 1;
      if (updatedQ.rewardedChats < 5) {
        updatedQ.rewardedChats += 1;
        giveStudyRewards(5, 2, "Aktif bertanya ke Tutor AI");
      }
      saveLocalQuota(updatedQ);
    }

    if (folder) {
      const folders = getFolders();
      const idx = folders.findIndex(f => String(f.id) === String(folder.id));
      if (idx !== -1) {
        folders[idx].updatedAt = Date.now();
        folders[idx].chatHistory = folders[idx].chatHistory || [];
        folders[idx].chatHistory.push(
          { role: "user", text: userText },
          { role: "ai", text: replyText }
        );
        saveFolders(folders);
      }
    }

    hideWaitingIndicator();
    initChatPane(getActiveFolder());
  }

  window.NS_V2_AI = {
    initChatPane,
    generateLearningTool,
    handleChatQuestion,
  };

  // =========================================================================
  // 8. EVENT LISTENERS
  // =========================================================================
  document.addEventListener("click", async function (e) {
    const t = e.target;

    if (t.closest("#open-settings-btn")) {
      setTimeout(upgradeSettingsModal, 15);
    }

    if (t.closest("#v2-goto-vip-shop")) {
      document.getElementById("settings-modal")?.classList.add("hidden");
      document.querySelector('[data-nav-target="profil"]')?.click();
      toast("Gulir ke bagian Toko Penukaran Koin Study untuk membuka Scholar VIP!");
      return;
    }

    if (t.closest("#save-settings-btn")) {
      const modeEl = document.getElementById("v2-cf-mode");
      if (modeEl) {
        saveCFSettings({
          mode: modeEl.value,
          accountId: document.getElementById("v2-cf-account")?.value.trim() || "",
          apiToken: document.getElementById("v2-cf-token")?.value.trim() || "",
          model: getActiveModelId(),
        });
        const folder = getActiveFolder();
        if (folder && document.getElementById("v2-chat-messages")) {
          initChatPane(folder);
        }
        toast("Pengaturan AI disimpan!");
      }
    }

    if (t.closest("#v2-cf-test-btn")) {
      const statusEl = document.getElementById("v2-cf-test-status");
      const acc = document.getElementById("v2-cf-account")?.value.trim() || "";
      const tok = document.getElementById("v2-cf-token")?.value.trim() || "";

      if (!acc || !tok) {
        if (statusEl) statusEl.textContent = "❌ Isi Account ID & API Token dulu.";
        return;
      }

      saveCFSettings({ mode: "cloudflare", accountId: acc, apiToken: tok, model: getActiveModelId() });
      if (statusEl) statusEl.textContent = "⏳ Menghubungi Cloudflare AI...";

      try {
        const resData = await callCloudflareAI(
          [{ role: "user", content: "Balas singkat 1 kalimat: Halo Nation Study!" }],
          { skipQuota: true }
        );
        if (statusEl) statusEl.textContent = "✅ Terhubung! AI: " + (resData.reply || "").slice(0, 40);
      } catch (err) {
        if (statusEl) statusEl.textContent = "❌ " + err.message;
      }
      return;
    }

    const toolBtn = t.closest("[data-ai-tool]");
    if (toolBtn) {
      generateLearningTool(toolBtn.getAttribute("data-ai-tool"), false);
      return;
    }

    const promptBtn = t.closest("[data-ai-prompt]");
    if (promptBtn) {
      handleChatQuestion(promptBtn.getAttribute("data-ai-prompt"));
      return;
    }

    if (t.closest("#v2-transcribe-audio-btn")) {
      const st = document.getElementById("v2-audio-status");
      const out = document.getElementById("v2-audio-text");
      if (!aiState.lastAudioFile) {
        toast("Pilih file audio MP3 terlebih dahulu.");
        return;
      }
      if (aiState.lastAudioFile.size > 4 * 1024 * 1024) {
        if (st) st.textContent = "⚠️ Ukuran audio > 4MB. Potong durasi atau ketik ringkasannya manual.";
        return;
      }
      if (st) st.textContent = "⏳ Mentranskripsi suara via Cloudflare Whisper AI...";
      try {
        const buf = await aiState.lastAudioFile.arrayBuffer();
        const bytes = Array.from(new Uint8Array(buf));
        const cfg = getCFSettings();
        const res = await fetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "transcribe",
            userId: getUserId(),
            accountId: cfg.mode === "cloudflare" ? cfg.accountId : "",
            apiToken: cfg.mode === "cloudflare" ? cfg.apiToken : "",
            audioBytes: bytes,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || "Gagal transkrip.");
        if (out) out.value = json.text;
        if (st) st.textContent = "✅ Suara berhasil diubah menjadi teks!";
      } catch (err) {
        if (st) st.textContent = "❌ " + err.message;
      }
    }
  });

  document.addEventListener("submit", function (e) {
    if (e.target && e.target.id === "v2-chat-form") {
      e.preventDefault();
      e.stopImmediatePropagation();
      const input = document.getElementById("v2-chat-input");
      if (!input) return;
      const msg = input.value.trim();
      if (!msg) return;
      input.value = "";
      handleChatQuestion(msg);
    }
  }, true);

  document.addEventListener("change", function (e) {
    if (e.target?.id === "v2-cf-mode") {
      document.getElementById("v2-cf-credentials")?.classList.toggle("hidden", e.target.value !== "cloudflare");
    }

    if (e.target?.id === "v2-audio-file" && e.target.files?.[0]) {
      aiState.lastAudioFile = e.target.files[0];
      const cfg = getCFSettings();
      const st = document.getElementById("v2-audio-status");
      if (cfg.mode !== "sim" && st && !document.getElementById("v2-transcribe-audio-btn")) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.id = "v2-transcribe-audio-btn";
        btn.className = "mt-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold block";
        btn.textContent = "🎙️ Transkrip Otomatis via Cloudflare AI";
        st.parentNode.insertBefore(btn, st.nextSibling);
      }
    }
  });
})();

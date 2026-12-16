/**
 * Nation Study V.2.6 — Sistem AI Terhubung, Pembatas Kuota & Tier VIP (v2-ai.js)
 * - Akun Standar: Cloudflare AI Llama 3.1 8B FP8 | Kuota: 5x Tanya / 2x Materi
 * - Akun Scholar VIP: Cloudflare AI Llama 3.3 70B | Kuota: 30x Tanya / 10x Materi
 * - Smart JSON Repair & Normalizer untuk Output Llama 8B (Infografik, Slide, Flashcard, 4+ Soal Kuis)
 * - Deteksi Perintah Chat Alami ("Buatlah rangkuman", "ringkas", "bikin kuis", dll.) -> Otomatis tersimpan ke Tab
 */

(function () {
  const FOLDERS_KEY = "nationStudy_folders";
  const PROFILE_KEY = "nationStudy_profile";
  const CF_KEY = "nationStudy_cfSettings";
  const QUOTA_KEY = "nationStudy_aiQuota";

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
      ? { tutor: 30, generate: 10 }
      : { tutor: 5, generate: 2 };
  }

  function getLocalQuota() {
    const today = getTodayISO();
    try {
      const raw = JSON.parse(localStorage.getItem(QUOTA_KEY) || "{}");
      if (raw.date === today) {
        return {
          date: today,
          tutor: Number(raw.tutor) || 0,
          generate: Number(raw.generate) || 0,
          rewardedChats: Number(raw.rewardedChats) || 0,
        };
      }
    } catch (_) {}
    return { date: today, tutor: 0, generate: 0, rewardedChats: 0 };
  }

  function saveLocalQuota(q) {
    localStorage.setItem(QUOTA_KEY, JSON.stringify(q));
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

  function getFolders() {
    try { return JSON.parse(localStorage.getItem(FOLDERS_KEY) || "[]"); } catch (_) { return []; }
  }

  function saveFolders(list) {
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(list));
  }

  function getActiveFolder() {
    if (window.NS_V2?.getActiveFolder) return window.NS_V2.getActiveFolder();
    const folders = getFolders();
    return folders[0] || null;
  }

  function collectFolderContext(folder) {
    if (!folder || !Array.isArray(folder.materials) || !folder.materials.length) {
      return "Belum ada sumber materi di folder ini.";
    }
    return folder.materials
      .map((m, i) => `[Sumber ${i + 1}: ${m.title} (${m.type})]\n${(m.text || "").slice(0, 2200)}`)
      .join("\n\n---\n\n")
      .slice(0, 5000);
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
          <button type="button" data-ai-prompt="Jelaskan materi di folder ini dengan bahasa yang santai, mudah dipahami pelajar SMP, dan berikan contoh dalam kehidupan sehari-hari." class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-[11px] font-bold whitespace-nowrap shrink-0">💡 Jelaskan Santai</button>
          <button type="button" data-ai-prompt="Buatkan 3 contoh soal latihan beserta pembahasan langkah demi langkah dari materi di folder ini." class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-[11px] font-bold whitespace-nowrap shrink-0">🧮 Contoh Soal</button>
        </div>
      </div>
    `;

    const history = folder?.chatHistory || [];
    if (!history.length) {
      msgBox.innerHTML = `
        <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/70 dark:border-[#263A32] text-xs leading-relaxed">
          <div class="font-extrabold text-[#1B4332] dark:text-emerald-400 mb-1">🌿 Tutor Nation Study</div>
          Halo! Saya sudah membaca materi pada folder <strong>${esc(folder.name)}</strong>. Tanyakan apa saja atau pilih tombol alat belajar di bawah ini.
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
  function showWaitingIndicator(customStatus = "AI sedang membaca materi & menyusun jawaban") {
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
              ${vip ? "⭐ Perpanjang VIP di Profil" : "🚀 Buka AI 70B & Kuota 6x (Toko Koin)"}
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

    if (data.usage) {
      const localQ = getLocalQuota();
      localQ.tutor = data.usage.tutor ?? localQ.tutor;
      localQ.generate = data.usage.generate ?? localQ.generate;
      saveLocalQuota(localQ);
    }

    return data;
  }

  // =========================================================================
  // 4. PARSER & NORMALIZER JSON SUPER KUAT (UNTUK MODEL 8B & 70B)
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

  function normalizeGeneratedToolData(toolType, rawParsed, folder) {
    if (!rawParsed) return null;
    const topic = folder?.subject || folder?.name || "Materi Pelajaran";

    if (toolType === "slides") {
      const arr = unwrapArrayFromParsed(rawParsed);
      if (!arr || !arr.length) return null;
      return arr.map((s, idx) => ({
        title: String(s.title || s.judul || `Bagian ${idx + 1}: ${topic}`).trim(),
        bullets: Array.isArray(s.bullets || s.poin || s.points)
          ? (s.bullets || s.poin || s.points).map(b => String(b).trim()).filter(Boolean)
          : [String(s.content || s.desc || s.isi || "Konsep inti materi.")],
        note: String(s.note || s.catatan || `Slide ${idx + 1}`).trim(),
      }));
    }

    if (toolType === "infographic") {
      let obj = Array.isArray(rawParsed) ? rawParsed[0] : rawParsed;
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
        obj.conclusion || obj.kesimpulan || `Kuasai konsep utama ${topic} dengan memahami poin-poin inti di atas.`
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
      const arr = unwrapArrayFromParsed(rawParsed);
      if (!arr || !arr.length) return null;
      return arr
        .map(c => ({
          front: String(c.front || c.pertanyaan || c.question || c.depan || "").trim(),
          back: String(c.back || c.jawaban || c.answer || c.belakang || "").trim(),
        }))
        .filter(c => c.front && c.back);
    }

    if (toolType === "quiz") {
      const arr = unwrapArrayFromParsed(rawParsed);
      if (!arr || !arr.length) return null;
      const letterMap = { A: 0, B: 1, C: 2, D: 3 };
      return arr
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
            explanation: String(q.explanation || q.pembahasan || `Jawaban yang benar adalah opsi ${["A", "B", "C", "D"][ans]}.`).trim(),
          };
        })
        .filter(q => q.question && q.options.length >= 2);
    }

    return rawParsed;
  }

  // =========================================================================
  // 5. GENERATOR ALAT BELAJAR + CADANGAN RINGKAS CERDAS (NON-MENTAH PDF)
  // =========================================================================
  function getCleanSummarizedSentences(folder) {
    const context = collectFolderContext(folder);
    const cleanedText = context
      .replace(/\[Sumber[^\]]*\]/g, " ")
      .replace(/BAB\s+\d+\s*\|?\s*[A-Z0-9\s]+KELAS\s*\d+\s*[A-Z]?\.?/gi, " ")
      .replace(/\s+/g, " ")
      .trim();

    return cleanedText
      .split(/(?<=[.!?])\s+/)
      .map(s => s.trim())
      .filter(s => s.length >= 25 && s.length <= 210);
  }

  function buildFallbackToolData(toolType, folder) {
    const sentences = getCleanSummarizedSentences(folder);
    const topic = folder?.subject || folder?.name || "Materi Pelajaran";

    const s0 = sentences[0] || `Konsep dasar ${topic} membantu memecahkan persoalan secara terstruktur dan sistematis.`;
    const s1 = sentences[1] || `Penerapan ${topic} melatih cara berpikir logis, cermat, dan efisien dalam kehidupan sehari-hari.`;
    const s2 = sentences[2] || `Langkah utama dalam ${topic} meliputi analisis masalah, penyusunan strategi, dan evaluasi hasil.`;
    const s3 = sentences[3] || `Pemahaman mendalam terhadap ${topic} menjadi fondasi penting dalam pembelajaran digital modern.`;

    if (toolType === "summary") {
      return `📌 RANGKUMAN MATERI: ${topic.toUpperCase()}\n\n` +
        `• **Konsep Utama:** ${s0}\n` +
        `• **Tujuan & Manfaat:** ${s1}\n` +
        `• **Langkah Penerapan:** ${s2}\n` +
        `• **Kesimpulan:** ${s3}`;
    }

    if (toolType === "slides") {
      return [
        {
          title: `1. Pengantar ${topic}`,
          bullets: [s0, "Memahami ruang lingkup dan peran pentingnya di era digital."],
          note: "Slide 1 — Konsep Dasar",
        },
        {
          title: `2. Tujuan & Manfaat Utama`,
          bullets: [s1, "Meningkatkan ketelitian dalam menganalisis persoalan."],
          note: "Slide 2 — Manfaat",
        },
        {
          title: `3. Strategi & Langkah Kerja`,
          bullets: [s2, "Menyusun solusi secara bertahap dan terukur."],
          note: "Slide 3 — Penerapan",
        },
        {
          title: `4. Kesimpulan Materi`,
          bullets: [s3, "Latih pemahaman secara rutin melalui studi kasus."],
          note: "Slide 4 — Penutup",
        },
      ];
    }

    if (toolType === "infographic") {
      const pts = [
        { title: "Konsep Dasar", desc: s0 },
        { title: "Manfaat Utama", desc: s1 },
        { title: "Langkah Kerja", desc: s2 },
        { title: "Penerapan Nyata", desc: s3 },
      ];
      return {
        title: `Infografik: ${folder?.name || topic}`,
        headline: `Infografik: ${folder?.name || topic}`,
        subtitle: `Peta Konsep & Ringkasan Visual ${topic}`,
        points: pts,
        items: pts,
        conclusion: `Inti materi ${topic}: ${s0}`,
      };
    }

    if (toolType === "flashcards") {
      return [
        { front: `Apa konsep utama dari ${topic}?`, back: s0 },
        { front: `Mengapa mempelajari ${topic} itu penting?`, back: s1 },
        { front: `Bagaimana langkah kerja dalam menerapkan ${topic}?`, back: s2 },
        { front: `Apa kesimpulan utama dari bab ${topic}?`, back: s3 },
      ];
    }

    if (toolType === "quiz") {
      return [
        {
          question: `1. Manakah pernyataan yang paling tepat mengenai konsep dasar ${topic}?`,
          options: [
            s0,
            "Hanya menghafal istilah tanpa memahami alur penyelesaian",
            "Mengabaikan langkah kerja yang teratur",
            "Tidak berkaitan dengan pemecahan masalah",
          ],
          answer: 0,
          explanation: `Sesuai dengan materi inti: ${s0}`,
        },
        {
          question: `2. Apa manfaat utama yang diperoleh pelajar ketika menguasai ${topic}?`,
          options: [
            "Membuat langkah penyelesaian menjadi lebih rumit",
            s1,
            "Mengurangi ketelitian dalam menelaah masalah",
            "Menghindari penggunaan strategi penyelesaian",
          ],
          answer: 1,
          explanation: `Benar! ${s1}`,
        },
        {
          question: `3. Bagaimana urutan pendekatan yang tepat saat menghadapi persoalan dalam ${topic}?`,
          options: [
            "Langsung menebak hasil akhir tanpa analisis",
            "Menyalin jawaban tanpa memeriksa kebutuhan",
            s2,
            "Melewatkan tahap perencanaan",
          ],
          answer: 2,
          explanation: `Pendekatan yang tepat adalah: ${s2}`,
        },
        {
          question: `4. Kesimpulan manakah yang paling sesuai dengan keseluruhan materi ${topic}?`,
          options: [
            "Materi ini hanya berlaku untuk perangkat keras",
            "Tidak diperlukan dalam era digital saat ini",
            "Bersifat acak tanpa pola yang jelas",
            s3,
          ],
          answer: 3,
          explanation: `Kesimpulan yang tepat: ${s3}`,
        },
      ];
    }
    return null;
  }

  async function generateLearningTool(toolType, openTabDirectly = false) {
    if (aiState.busy) return;
    const folder = getActiveFolder();
    if (!folder) {
      toast("Buka salah satu folder Study terlebih dahulu.");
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
      const warnMsg = `⚠️ Kuota harian Buat Materi (${lim.generate} sesi/hari) sudah habis! Tukarkan Koin Study ke Tiket Scholar VIP di halaman Profil untuk membuka kuota 10 sesi/hari + AI Llama 3.3 70B.`;
      if (!openTabDirectly && document.getElementById("v2-chat-messages")) {
        appendChatBubble("ai", esc(warnMsg));
      } else {
        toast(warnMsg);
      }
      return;
    }

    if (!openTabDirectly && document.getElementById("v2-chat-messages")) {
      appendChatBubble("user", esc(`Buatkan ${label} otomatis dari semua sumber materi di folder ini.`));
      showWaitingIndicator(`AI sedang menyusun ${label}`);
    } else {
      toast(`⏳ Sedang menyusun ${label}...`);
    }

    const context = collectFolderContext(folder);
    let generated = null;
    let usedServerAI = false;

    try {
      if (cfg.mode !== "sim") {
        const prompts = {
          summary:
            `Buat rangkuman ringkas berbahasa Indonesia dalam bentuk poin-poin padat (bukan menyalin utuh teks asli) dari materi berikut. Cetak tebal kata kunci penting:\n\n${context}`,
          slides:
            `Ringkas materi berikut menjadi 4 slide presentasi singkat. JANGAN salin paragraf utuh, sarikan jadi poin singkat maksimal 12 kata per poin.\n` +
            `Balas HANYA JSON array valid tanpa teks tambahan:\n` +
            `[{"title":"Judul Slide","bullets":["Poin ringkas 1","Poin ringkas 2"],"note":"Catatan singkat"}]\n\nMateri:\n${context}`,
          infographic:
            `Sarikan materi berikut menjadi infografik visual berisi 4 poin ringkas (JANGAN menyalin paragraf mentah dari teks, ringkas tiap deskripsi maksimal 1-2 kalimat pendek!).\n` +
            `Balas HANYA JSON object valid:\n` +
            `{"title":"Judul Infografik","subtitle":"Subjudul singkat","points":[{"title":"Judul Poin 1","desc":"Ringkasan singkat 1 kalimat"}],"conclusion":"Kesimpulan utama 1 kalimat"}\n\nMateri:\n${context}`,
          flashcards:
            `Buat 5 kartu flashcard tanya-jawab ringkas dari materi berikut. Balas HANYA JSON array valid:\n` +
            `[{"front":"Pertanyaan singkat?","back":"Jawaban ringkas dan jelas"}]\n\nMateri:\n${context}`,
          quiz:
            `Buat tepat 4 soal kuis pilihan ganda yang bervariasi dari materi berikut. Balas HANYA JSON array valid berisi 4 objek:\n` +
            `[{"question":"Pertanyaan soal?","options":["Opsi A","Opsi B","Opsi C","Opsi D"],"answer":0,"explanation":"Alasan singkat"}]\n\nMateri:\n${context}`,
        };

        const aiData = await callCloudflareAI(
          [
            {
              role: "system",
              content:
                "Kamu adalah asisten edukasi Nation Study. Tugasmu menyarikan materi menjadi ringkasan padat (jangan menyalin teks mentah). Jika diminta JSON, balas HANYA JSON valid murni tanpa markdown atau teks pengantar.",
            },
            { role: "user", content: prompts[toolType] },
          ],
          { actionType: "generate", hasFolderContext: true }
        );

        usedServerAI = true;
        const rawReply = aiData.reply || "";

        if (toolType === "summary") {
          generated = rawReply.trim();
        } else {
          const parsed = extractJSONBlock(rawReply);
          generated = normalizeGeneratedToolData(toolType, parsed, folder);
        }
      }
    } catch (err) {
      if (err.quotaExceeded) {
        hideWaitingIndicator();
        appendChatBubble("ai", esc("⚠️ " + err.message));
        return;
      }
      toast("Beralih ke Mode Simulasi: " + err.message);
    }

    if (!generated) {
      await new Promise(r => setTimeout(r, 500));
      generated = buildFallbackToolData(toolType, folder);
    } else if (usedServerAI) {
      const updatedQ = getLocalQuota();
      updatedQ.generate = Math.max(updatedQ.generate, q.generate + 1);
      saveLocalQuota(updatedQ);
    }

    const folders = getFolders();
    const idx = folders.findIndex(f => String(f.id) === String(folder.id));
    if (idx !== -1) {
      folders[idx].learningData = folders[idx].learningData || {};
      folders[idx].learningData[toolType] = generated;
      folders[idx].chatHistory = folders[idx].chatHistory || [];
      const confirmMsg = `✅ ${label} berhasil dibuat dan otomatis tersimpan ke tab ${label}! Ketuk tombol di bawah atau pilih tab ${label} di atas.`;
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
        esc(`✅ ${label} berhasil dibuat dan otomatis tersimpan ke tab ${label}! Ketuk tombol di bawah untuk langsung melihat hasilnya:`),
        "",
        toolType
      );
    }
  }

  // =========================================================================
  // 6. DETEKSI PERINTAH CHAT ALAMI -> OTOMATIS SIMPAN KE TAB
  // =========================================================================
  function detectToolCommandFromChat(userText) {
    const lower = userText.toLowerCase().trim();
    const isShortCommand = lower.length <= 75;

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
      (isShortCommand && /(buat|buatkan|buatlah|bikin|tolong)?\s*(kuis|quiz|latihan soal|soal pilihan ganda)/i.test(lower))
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
        esc(`⚠️ Kuota harian Tanya Tutor AI (${lim.tutor}x/hari) sudah habis.\n\nTukarkan Koin Study kamu ke Tiket Scholar VIP di halaman Profil → Toko Penukaran Koin untuk membuka batas 30 pertanyaan/hari + model AI Llama 3.3 70B!`)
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
                `Kamu adalah Tutor AI resmi platform edukasi "Nation Study" untuk pelajar Indonesia.\n` +
                `ATURAN WAJIB:\n` +
                `1. Jawab dalam Bahasa Indonesia yang jelas, ramah pelajar, dan terstruktur dengan poin-poin singkat.\n` +
                `2. PRIORITAS SUMBER: Gunakan [CATATAN FOLDER] dan [REFERENSI WIKIPEDIA] (jika tersedia) sebagai rujukan utama. Jangan mengarang fakta di luar data.\n` +
                `3. HITUNGAN & LOGIKA: Untuk soal Matematika, Fisika, atau Kimia, wajib tuliskan langkah penyelesaian berurutan (Diketahui -> Rumus -> Langkah Hitung -> Jawaban Akhir).\n` +
                `4. Gunakan cetak tebal (**kata kunci**) pada istilah penting.\n\n` +
                `[CATATAN FOLDER]\n${context}`,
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
        usedServerAI = true;
      }
    } catch (err) {
      if (err.quotaExceeded) {
        hideWaitingIndicator();
        appendChatBubble("ai", esc("⚠️ " + err.message));
        return;
      }
      replyText =
        `⚠️ Server AI sedang sibuk (${err.message}).\n\nBerikut ringkasan dari catatan materimu:\n` +
        buildFallbackToolData("summary", folder);
    }

    if (!replyText) {
      await new Promise(r => setTimeout(r, 500));
      replyText =
        `Berdasarkan materi pada folder "${folder?.name || "Study"}":\n\n` +
        `${buildFallbackToolData("summary", folder)}\n\n` +
        `💡 Tips: Gunakan mode Server Cloudflare AI di Pengaturan (⚙️) untuk jawaban tutor mendalam.`;
    }

    if (usedServerAI) {
      const updatedQ = getLocalQuota();
      updatedQ.tutor = Math.max(updatedQ.tutor, q.tutor + 1);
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
  // 7. EVENT LISTENERS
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

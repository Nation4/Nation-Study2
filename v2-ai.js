/**
 * Nation Study V.2 — Sistem AI Terhubung & Animasi Tunggu Chat (v2-ai.js)
 * - Animasi Tunggu Chat AI (3 titik memantul + penghitung detik langsung saat kirim chat)
 * - Sinkronisasi penuh antara Chat AI dengan Tab Rangkuman, Slide, Infografik, Flashcard, & Kuis
 * - Tombol langsung di dalam balasan Chat untuk membuka Tab hasil (termasuk Infografik)
 * - Koneksi Cloudflare Workers AI + Mode Simulasi Cerdas
 */

(function () {
  const FOLDERS_KEY = "nationStudy_folders";
  const PROFILE_KEY = "nationStudy_profile";
  const CF_KEY = "nationStudy_cfSettings";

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
      el.className = "fixed top-20 right-4 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-bold text-white transition-opacity duration-300";
      el.style.backgroundColor = "#1B4332";
      el.style.borderLeft = "4px solid #D97706";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3000);
  }

  function giveXP(amount, reason) {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      const p = raw ? JSON.parse(raw) : { xp: 0 };
      p.xp = (p.xp || 0) + amount;
      localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
      const hx = document.getElementById("home-xp");
      const hl = document.getElementById("home-level");
      if (hx) hx.textContent = `${p.xp} XP`;
      if (hl) hl.textContent = `Lv. ${Math.floor(p.xp / 100) + 1}`;
      if (reason) toast(`+${amount} XP: ${reason}`);
    } catch (_) {}
  }

  function getCFSettings() {
    try {
      const raw = localStorage.getItem(CF_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        mode: parsed.mode || "sim",
        accountId: parsed.accountId || "",
        apiToken: parsed.apiToken || "",
        model: parsed.model || "@cf/meta/llama-3.1-8b-instruct",
      };
    } catch (_) {
      return { mode: "sim", accountId: "", apiToken: "", model: "@cf/meta/llama-3.1-8b-instruct" };
    }
  }

  function saveCFSettings(cfg) {
    localStorage.setItem(CF_KEY, JSON.stringify(cfg));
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
      .map((m, i) => `[Sumber ${i + 1}: ${m.title} (${m.type})]\n${(m.text || "").slice(0, 3500)}`)
      .join("\n\n---\n\n")
      .slice(0, 9000);
  }

  // =========================================================================
  // 1. INISIALISASI PANEL CHAT DI DALAM FOLDER (RIWAYAT + TOOLBAR + INPUT)
  // =========================================================================
  function initChatPane(folder) {
    const msgBox = document.getElementById("v2-chat-messages");
    const slot = document.getElementById("v2-ai-quickbar-slot");
    if (!msgBox || !slot) return;

    const cfg = getCFSettings();
    const isCF = cfg.mode === "cloudflare" && cfg.accountId && cfg.apiToken;

    slot.innerHTML = `
      <div class="p-2.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] space-y-2">
        <div class="flex items-center justify-between text-[11px]">
          <span class="font-extrabold ${isCF ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600"}">
            ${isCF ? "☁️ Cloudflare Workers AI Aktif" : "🧠 Mode Simulasi Cerdas"}
          </span>
          <span class="opacity-70">Terhubung ke materi folder</span>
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
  // 2. ANIMASI TUNGGU CHAT AI (3 TITIK MEMANTUL + PENGHITUNG DETIK)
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
  // 3. PENGATURAN CLOUDFLARE WORKERS AI & PANGGILAN SERVER
  // =========================================================================
  function upgradeSettingsModal() {
    const modal = document.getElementById("settings-modal");
    if (!modal || document.getElementById("v2-cf-settings-box")) return;

    const oldSelect = document.getElementById("ai-mode-select");
    const oldContainer = oldSelect?.parentElement?.parentElement;
    if (!oldContainer) return;

    const cfg = getCFSettings();
    oldContainer.innerHTML = `
      <div id="v2-cf-settings-box" class="space-y-3">
        <div>
          <label class="block text-xs font-bold uppercase tracking-wider opacity-70 mb-1">Mesin Kecerdasan Buatan (AI)</label>
          <select id="v2-cf-mode" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#0D1512] px-3 py-2 text-sm font-semibold">
            <option value="sim" ${cfg.mode === "sim" ? "selected" : ""}>🧠 Mode Simulasi Cerdas (Gratis Tanpa Token)</option>
            <option value="cloudflare" ${cfg.mode === "cloudflare" ? "selected" : ""}>☁️ Cloudflare Workers AI (Kuota Gratis Harian)</option>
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
          <div>
            <label class="block text-[11px] font-bold uppercase opacity-75 mb-1">Model AI Cloudflare</label>
            <select id="v2-cf-model" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#16221D] px-3 py-2 text-xs font-semibold">
              <option value="@cf/meta/llama-3.1-8b-instruct" ${cfg.model === "@cf/meta/llama-3.1-8b-instruct" ? "selected" : ""}>Llama 3.1 8B Instruct (Cepat & Akurat)</option>
              <option value="@cf/qwen/qwen1.5-14b-chat-awq" ${cfg.model === "@cf/qwen/qwen1.5-14b-chat-awq" ? "selected" : ""}>Qwen 1.5 14B (Bagus untuk Hitungan & Penjelasan)</option>
              <option value="@cf/google/gemma-7b-it" ${cfg.model === "@cf/google/gemma-7b-it" ? "selected" : ""}>Gemma 7B IT (Ringkas & Jelas)</option>
            </select>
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

  async function callCloudflareAI(messages) {
    const cfg = getCFSettings();
    const res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        accountId: cfg.accountId,
        apiToken: cfg.apiToken,
        model: cfg.model,
        messages,
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Gagal terhubung ke Cloudflare AI.");
    }
    return data.reply;
  }

  function extractJSONBlock(text) {
    try {
      const cleaned = text.replace(/```json/gi, "").replace(/```/g, "").trim();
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

      return JSON.parse(cleaned.slice(start, end + 1));
    } catch (_) {
      return null;
    }
  }

  // =========================================================================
  // 4. GENERATOR ALAT BELAJAR (RANGKUMAN, SLIDE, INFOGRAFIK, FLASHCARD, KUIS)
  // =========================================================================
  function buildFallbackToolData(toolType, folder) {
    const context = collectFolderContext(folder);
    const lines = context
      .split(/\n+/)
      .map(l => l.trim())
      .filter(l => l.length > 10 && !l.startsWith("[Sumber"));
    const sample = lines.slice(0, 6);
    const topic = folder?.subject || folder?.name || "Materi Pelajaran";

    if (toolType === "summary") {
      return `📌 RANGKUMAN MATERI: ${topic.toUpperCase()}\n\n` +
        (sample.length
          ? sample.map((s, i) => `${i + 1}. ${s}`).join("\n\n")
          : "Silakan tambahkan teks materi lebih lengkap agar rangkuman makin detail.");
    }

    if (toolType === "slides") {
      return [
        {
          title: `Pengantar ${topic}`,
          bullets: sample.slice(0, 3).length ? sample.slice(0, 3) : ["Konsep dasar dan ruang lingkup materi."],
          note: "Slide 1 — Konsep Utama",
        },
        {
          title: `Poin Penting & Penerapan`,
          bullets: sample.slice(3, 6).length ? sample.slice(3, 6) : ["Contoh penerapan dalam soal dan kehidupan sehari-hari."],
          note: "Slide 2 — Pendalaman Materi",
        },
      ];
    }

    if (toolType === "infographic") {
      const pts = (sample.slice(0, 4).length
        ? sample.slice(0, 4)
        : [
            "Pahami definisi dan konsep dasar dari materi pelajaran.",
            "Catat rumus atau kata kunci penting yang sering muncul.",
            "Latih pemahaman dengan mengerjakan contoh soal bertahap.",
          ]
      ).map((p, idx) => ({
        title: `Poin Utama #${idx + 1}`,
        desc: p,
      }));

      return {
        title: `Infografik: ${folder?.name || topic}`,
        headline: `Infografik: ${folder?.name || topic}`,
        subtitle: `Peta Konsep & Ringkasan Visual ${topic}`,
        points: pts,
        items: pts,
        conclusion: sample[0]
          ? `Inti dari materi ${topic} adalah ${sample[0].slice(0, 140)}`
          : `Kuasai konsep dasar ${topic} melalui rangkuman visual dan latihan soal rutin.`,
      };
    }

    if (toolType === "flashcards") {
      return [
        { front: `Apa inti utama dari materi ${topic}?`, back: sample[0] || "Konsep dasar yang dipelajari pada bab ini." },
        { front: `Sebutkan poin penting kedua pada ${topic}!`, back: sample[1] || "Penerapan konsep pada soal latihan." },
        { front: `Bagaimana cara mengingat materi ${topic} dengan cepat?`, back: "Gunakan teknik Feynman dan ulangi kartu ini secara berkala." },
      ];
    }

    if (toolType === "quiz") {
      return [
        {
          question: `Berdasarkan sumber materi "${folder?.name || topic}", pernyataan manakah yang paling sesuai?`,
          options: [
            sample[0] ? sample[0].slice(0, 90) : "Memahami konsep dasar sebelum menghafal rumus",
            "Mengabaikan sumber materi utama",
            "Tidak perlu membuat catatan ringkas",
            "Semua pernyataan salah",
          ],
          answer: 0,
          explanation: "Jawaban A sesuai dengan isi pokok pada sumber materi yang diunggah.",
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

    // Jika dipicu dari Chat AI, tampilkan bubble user & animasi tunggu
    if (!openTabDirectly && document.getElementById("v2-chat-messages")) {
      appendChatBubble("user", esc(`Buatkan ${label} otomatis dari semua sumber materi di folder ini.`));
      showWaitingIndicator(`AI sedang menyusun ${label}`);
    } else {
      toast(`⏳ Sedang menyusun ${label}...`);
    }

    const cfg = getCFSettings();
    const context = collectFolderContext(folder);
    let generated = null;

    try {
      if (cfg.mode === "cloudflare" && cfg.accountId && cfg.apiToken) {
        const prompts = {
          summary: `Buat rangkuman terstruktur berbahasa Indonesia yang jelas untuk pelajar SMP dari materi berikut. Gunakan poin-poin rapi:\n\n${context}`,
          slides: `Buat 4 slide presentasi dari materi berikut. Balas HANYA dengan format JSON array valid tanpa teks lain: [{"title":"Judul Slide","bullets":["Poin 1","Poin 2","Poin 3"],"note":"Catatan singkat"}].\n\nMateri:\n${context}`,
          infographic: `Buat data poster infografik dari materi berikut. Balas HANYA dengan format JSON object valid: {"title":"Judul Poster","subtitle":"Subjudul singkat","points":[{"title":"Poin 1","desc":"Penjelasan singkat"}],"conclusion":"Kesimpulan utama 1-2 kalimat"}.\n\nMateri:\n${context}`,
          flashcards: `Buat 5 kartu flashcard tanya-jawab dari materi berikut. Balas HANYA dengan format JSON array valid: [{"front":"Pertanyaan","back":"Jawaban singkat"}].\n\nMateri:\n${context}`,
          quiz: `Buat 4 soal kuis pilihan ganda dari materi berikut. Balas HANYA dengan format JSON array valid: [{"question":"Pertanyaan","options":["Opsi A","Opsi B","Opsi C","Opsi D"],"answer":0,"explanation":"Penjelasan singkat"}].\n\nMateri:\n${context}`,
        };

        const rawReply = await callCloudflareAI([
          { role: "system", content: "Kamu adalah asisten belajar cerdas berbahasa Indonesia untuk pelajar SMP. Ikuti format output yang diminta dengan tepat." },
          { role: "user", content: prompts[toolType] },
        ]);

        if (toolType === "summary") {
          generated = rawReply.trim();
        } else {
          generated = extractJSONBlock(rawReply);
          if (toolType === "infographic" && generated && typeof generated === "object") {
            generated.headline = generated.title || generated.headline || `Infografik: ${folder.name}`;
            generated.items = generated.points || generated.items || [];
            if (!generated.conclusion) {
              generated.conclusion = "Pahami poin-poin utama di atas dan latih pemahamanmu dengan kuis.";
            }
          }
        }
      }
    } catch (err) {
      toast("Beralih ke Mode Simulasi: " + err.message);
    }

    if (!generated) {
      await new Promise(r => setTimeout(r, 700));
      generated = buildFallbackToolData(toolType, folder);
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
    giveXP(15, `Membuat ${label} dengan AI`);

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

  async function handleChatQuestion(userText) {
    if (!userText || aiState.busy) return;
    const lower = userText.toLowerCase();

    if (lower.includes("buatkan rangkuman") || lower === "rangkuman") return generateLearningTool("summary", false);
    if (lower.includes("buatkan slide") || lower === "slide") return generateLearningTool("slides", false);
    if (lower.includes("buatkan infografik") || lower === "infografik") return generateLearningTool("infographic", false);
    if (lower.includes("buatkan flashcard") || lower === "flashcard") return generateLearningTool("flashcards", false);
    if (lower.includes("buatkan kuis") || lower === "kuis") return generateLearningTool("quiz", false);

    const folder = getActiveFolder();
    appendChatBubble("user", esc(userText));
    showWaitingIndicator("AI sedang membaca materi & menyusun jawaban");

    const cfg = getCFSettings();
    const context = collectFolderContext(folder);
    let replyText = "";

    try {
      if (cfg.mode === "cloudflare" && cfg.accountId && cfg.apiToken) {
        const history = (folder?.chatHistory || []).slice(-6).map(m => ({
          role: m.role === "user" ? "user" : "assistant",
          content: m.text,
        }));

        replyText = await callCloudflareAI([
          {
            role: "system",
            content:
              `Kamu adalah tutor belajar pribadi bernama Nation AI yang ramah untuk pelajar SMP usia 13 tahun. ` +
              `Jawab dalam bahasa Indonesia yang jelas, terstruktur, dan mudah dipahami berdasarkan sumber materi berikut:\n\n${context}`,
          },
          ...history,
          { role: "user", content: userText },
        ]);
      }
    } catch (err) {
      replyText = `⚠️ Gagal terhubung ke Cloudflare AI (${err.message}).\n\nBerikut penjelasan berdasarkan catatan materimu:\n` +
        buildFallbackToolData("summary", folder);
    }

    if (!replyText) {
      await new Promise(r => setTimeout(r, 750));
      replyText =
        `Berdasarkan materi pada folder "${folder?.name || "Study"}":\n\n` +
        `${buildFallbackToolData("summary", folder)}\n\n` +
        `💡 Tips: Aktifkan Cloudflare Workers AI di Pengaturan (⚙️) agar saya bisa menjawab pertanyaan bebas secara mendalam!`;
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
    appendChatBubble("ai", esc(replyText));
  }

  window.NS_V2_AI = {
    initChatPane,
    generateLearningTool,
    handleChatQuestion,
  };

  // =========================================================================
  // 5. EVENT LISTENERS
  // =========================================================================
  document.addEventListener("click", async function (e) {
    const t = e.target;

    if (t.closest("#open-settings-btn")) {
      setTimeout(upgradeSettingsModal, 15);
    }

    if (t.closest("#save-settings-btn")) {
      const modeEl = document.getElementById("v2-cf-mode");
      if (modeEl) {
        saveCFSettings({
          mode: modeEl.value,
          accountId: document.getElementById("v2-cf-account")?.value.trim() || "",
          apiToken: document.getElementById("v2-cf-token")?.value.trim() || "",
          model: document.getElementById("v2-cf-model")?.value || "@cf/meta/llama-3.1-8b-instruct",
        });
        const folder = getActiveFolder();
        if (folder && document.getElementById("v2-chat-messages")) {
          initChatPane(folder);
        }
        toast("Pengaturan Cloudflare AI disimpan!");
      }
    }

    if (t.closest("#v2-cf-test-btn")) {
      const statusEl = document.getElementById("v2-cf-test-status");
      const acc = document.getElementById("v2-cf-account")?.value.trim() || "";
      const tok = document.getElementById("v2-cf-token")?.value.trim() || "";
      const mod = document.getElementById("v2-cf-model")?.value || "@cf/meta/llama-3.1-8b-instruct";

      if (!acc || !tok) {
        if (statusEl) statusEl.textContent = "❌ Isi Account ID & API Token dulu.";
        return;
      }

      saveCFSettings({ mode: "cloudflare", accountId: acc, apiToken: tok, model: mod });
      if (statusEl) statusEl.textContent = "⏳ Menghubungi Cloudflare AI...";

      try {
        const testReply = await callCloudflareAI([
          { role: "user", content: "Balas singkat dalam 1 kalimat: Halo Nation Study!" },
        ]);
        if (statusEl) statusEl.textContent = "✅ Terhubung! AI: " + testReply.slice(0, 45);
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
            accountId: cfg.accountId,
            apiToken: cfg.apiToken,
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
      if (cfg.mode === "cloudflare" && cfg.accountId && cfg.apiToken && st && !document.getElementById("v2-transcribe-audio-btn")) {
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

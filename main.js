/**
 * Nation Study - Script Utama Terpadu
 * Mencakup: Navigasi, Tema, Pengaturan, Profil & Tantangan, Folder Study,
 * Input Materi (Copy-Paste/PDF/Gambar), Chat AI Sinkron, Rangkuman, Slide, Infografik, Flashcard & Kuis.
 */

(function () {
  const KEYS = {
    PROFILE: "nationStudy_profile",
    FOLDERS: "nationStudy_folders",
    SETTINGS: "nationStudy_settings",
    THEME: "nationStudy_theme",
  };

  const SUBJECTS = [
    "Matematika", "Bahasa Indonesia", "Bahasa Inggris", "Fisika", "Kimia",
    "Biologi", "IPA Terpadu", "Sejarah", "Geografi", "Ekonomi", "Sosiologi",
    "IPS Terpadu", "PPKn", "Informatika / TIK", "Seni Budaya", "PJOK",
    "Pendidikan Agama", "Lainnya (Tulis Sendiri)"
  ];

  const state = {
    currentFolderId: null,
    activeTab: "chat",
    addTargetFolderId: null,
    activeSourceType: "text",
    pendingImageUrl: "",
    slideIndex: 0,
    cardIndex: 0,
    cardFlipped: false,
    quizAnswers: {},
    isGenerating: false,
    isChatSending: false,
  };

  const DEFAULT_AVATAR =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#1B4332"/><circle cx="50" cy="38" r="18" fill="#D97706"/><path d="M20 88c0-17 13-28 30-28s30 11 30 28" fill="#2D6A4F"/></svg>`
    );

  const DEFAULT_QUESTS = [
    { id: "q1", title: "Baca 1 tips belajar di papan berjalan atas", xp: 10, done: false },
    { id: "q2", title: "Lengkapi nama dan bio di halaman Profil", xp: 15, done: false },
    { id: "q3", title: "Buat 1 folder Study & unggah sumber materi", xp: 20, done: false },
    { id: "q4", title: "Selesaikan 1 sesi Flashcard atau Kuis", xp: 25, done: false },
  ];

  // --- HELPER ---
  function esc(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    let el = document.getElementById("ns-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "ns-toast";
      el.className = "fixed top-20 right-4 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-bold text-white transition-opacity duration-300";
      el.style.backgroundColor = "#1B4332";
      el.style.borderLeft = "4px solid #D97706";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2800);
  }

  // --- PROFIL & XP ---
  function getProfile() {
    const today = new Date().toDateString();
    try {
      const raw = localStorage.getItem(KEYS.PROFILE);
      if (raw) {
        const p = JSON.parse(raw);
        if (!Array.isArray(p.quests)) p.quests = DEFAULT_QUESTS;
        if (p.lastActiveDate !== today) {
          p.streak = (p.streak || 0) + 1;
          p.lastActiveDate = today;
          localStorage.setItem(KEYS.PROFILE, JSON.stringify(p));
        }
        return p;
      }
    } catch (_) {}

    const init = {
      name: "Pelajar Nusantara",
      bio: "Belajar konsisten setiap hari bersama Nation Study.",
      avatar: DEFAULT_AVATAR,
      xp: 0,
      streak: 1,
      lastActiveDate: today,
      quests: DEFAULT_QUESTS,
    };
    localStorage.setItem(KEYS.PROFILE, JSON.stringify(init));
    return init;
  }

  function saveProfile(p) {
    localStorage.setItem(KEYS.PROFILE, JSON.stringify(p));
    renderProfileUI();
  }

  function addXP(amount, reason) {
    const p = getProfile();
    p.xp = (p.xp || 0) + amount;
    saveProfile(p);
    if (reason) showToast(`+${amount} XP: ${reason}`);
  }

  function getLevelTitle(lv) {
    if (lv <= 1) return "Pelajar Pemula";
    if (lv === 2) return "Penjelajah Ilmu";
    if (lv === 3) return "Pembelajar Tekun";
    if (lv === 4) return "Cendekia Muda";
    return "Master Akademik";
  }

  function renderProfileUI() {
    const p = getProfile();
    const lv = Math.floor((p.xp || 0) / 100) + 1;
    const modXp = (p.xp || 0) % 100;

    const hs = document.getElementById("home-streak");
    const hl = document.getElementById("home-level");
    const hx = document.getElementById("home-xp");
    if (hs) hs.textContent = `${p.streak || 1} Hari`;
    if (hl) hl.textContent = `Lv. ${lv}`;
    if (hx) hx.textContent = `${p.xp || 0} XP`;

    const img = document.getElementById("profile-avatar-img");
    const nameIn = document.getElementById("profile-name-input");
    const bioIn = document.getElementById("profile-bio-input");
    const badge = document.getElementById("profile-streak-badge");
    const lvTitle = document.getElementById("profile-level-title");
    const xpTxt = document.getElementById("profile-xp-text");
    const xpBar = document.getElementById("profile-xp-bar");

    if (img) img.src = p.avatar || DEFAULT_AVATAR;
    if (nameIn && document.activeElement !== nameIn) nameIn.value = p.name || "";
    if (bioIn && document.activeElement !== bioIn) bioIn.value = p.bio || "";
    if (badge) badge.textContent = `🔥 ${p.streak || 1} Hari Streak`;
    if (lvTitle) lvTitle.textContent = `Level ${lv} — ${getLevelTitle(lv)}`;
    if (xpTxt) xpTxt.textContent = `${modXp} / 100 XP (Total: ${p.xp || 0})`;
    if (xpBar) xpBar.style.width = `${modXp}%`;

    const qList = document.getElementById("daily-quests-list");
    if (qList) {
      qList.innerHTML = (p.quests || []).map(q => `
        <label class="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 dark:border-[#263A32] hover:bg-gray-50 dark:hover:bg-[#0D1512]">
          <div class="flex items-center gap-3">
            <input type="checkbox" data-quest-id="${q.id}" ${q.done ? "checked disabled" : ""} class="h-4 w-4 accent-[#1B4332]" />
            <span class="text-xs sm:text-sm ${q.done ? "line-through opacity-60" : "font-medium"}">${esc(q.title)}</span>
          </div>
          <span class="text-xs font-extrabold px-2.5 py-0.5 rounded-full ${q.done ? "bg-emerald-600/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}">
            ${q.done ? "Selesai" : `+${q.xp} XP`}
          </span>
        </label>
      `).join("");
    }
  }

  // --- TEMA & NAVIGASI ---
  function applyTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    document.getElementById("icon-sun")?.classList.toggle("hidden", !isDark);
    document.getElementById("icon-moon")?.classList.toggle("hidden", isDark);
    localStorage.setItem(KEYS.THEME, isDark ? "dark" : "light");
  }

  function switchView(target) {
    ["beranda", "belajar", "profil"].forEach(v => {
      const sec = document.getElementById(`${v}-view`);
      if (sec) sec.classList.toggle("hidden", v !== target);
    });

    document.querySelectorAll(".nav-btn").forEach(btn => {
      const active = btn.getAttribute("data-nav-target") === target;
      btn.classList.toggle("text-[#1B4332]", active);
      btn.classList.toggle("dark:text-emerald-400", active);
      btn.classList.toggle("text-gray-500", !active);
      btn.classList.toggle("dark:text-gray-400", !active);
    });

    if (target === "belajar") {
      if (state.currentFolderId) renderWorkspace();
      else renderFolderList();
    } else {
      renderProfileUI();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // --- FOLDERS STORAGE ---
  function getFolders() {
    try {
      const raw = localStorage.getItem(KEYS.FOLDERS);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveFolders(list) {
    localStorage.setItem(KEYS.FOLDERS, JSON.stringify(list));
  }

  function getActiveFolder() {
    return getFolders().find(f => String(f.id) === String(state.currentFolderId)) || null;
  }

  function getFolderText(folder) {
    if (!folder) return "";
    return (folder.materials || []).map(m => m.text || "").join("\n\n").trim();
  }

  function getSettings() {
    try {
      const raw = localStorage.getItem(KEYS.SETTINGS);
      return raw ? JSON.parse(raw) : { mode: "sim", apiKey: "" };
    } catch (_) {
      return { mode: "sim", apiKey: "" };
    }
  }

  // --- HALAMAN BELAJAR: DAFTAR FOLDER ---
  function renderFolderList() {
    state.currentFolderId = null;
    const view = document.getElementById("belajar-view");
    if (!view) return;

    const folders = getFolders();
    const grid = folders.length
      ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          ${folders.map(f => `
            <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 shadow-xs flex flex-col justify-between gap-3">
              <div data-open-folder="${esc(f.id)}" class="cursor-pointer space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#1B4332] text-white">${esc(f.subject)}</span>
                  <span class="text-[11px] opacity-60">${esc(f.createdAt)}</span>
                </div>
                <div class="flex items-center gap-2.5">
                  <span class="text-2xl">📁</span>
                  <div>
                    <h3 class="font-bold text-base">${esc(f.name)}</h3>
                    <p class="text-xs opacity-70">${(f.materials || []).length} sumber materi</p>
                  </div>
                </div>
              </div>
              <div class="flex items-center justify-between pt-2.5 border-t border-gray-200/70 dark:border-[#263A32]">
                <button type="button" data-open-folder="${esc(f.id)}" class="text-xs font-bold text-[#2D6A4F] dark:text-emerald-400">Buka Folder →</button>
                <div class="flex items-center gap-2">
                  <button type="button" data-rename-folder="${esc(f.id)}" class="text-xs px-2 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800">✏️ Edit</button>
                  <button type="button" data-delete-folder="${esc(f.id)}" class="text-xs px-2 py-1 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30">🗑️</button>
                </div>
              </div>
            </div>
          `).join("")}
        </div>`
      : `<div class="rounded-2xl bg-white dark:bg-[#16221D] border border-dashed border-gray-300 dark:border-[#263A32] p-10 text-center space-y-2.5">
          <div class="text-4xl">📚</div>
          <h3 class="text-base font-bold">Belum Ada Folder Study</h3>
          <p class="text-xs opacity-75 max-w-sm mx-auto">Tekan tombol <strong>+ Sumber Materi</strong> di atas untuk memulai belajar dari PDF, gambar, atau catatan teks.</p>
        </div>`;

    view.innerHTML = `
      <div class="flex items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-extrabold">Ruang Belajar</h1>
          <p class="text-xs opacity-70">Pilih atau buat folder materi baru</p>
        </div>
        <button type="button" id="btn-new-material" class="px-4 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs sm:text-sm font-bold shadow-xs">
          + Sumber Materi
        </button>
      </div>
      ${grid}
    `;
  }

  // --- MODAL SUMBER MATERI ---
  function openMaterialModal(targetFolderId = null) {
    state.addTargetFolderId = targetFolderId;
    state.activeSourceType = "text";
    state.pendingImageUrl = "";

    const modal = document.getElementById("ns-material-modal");
    const body = document.getElementById("ns-material-modal-body");
    if (!modal || !body) return;

    const opts = SUBJECTS.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join("");

    body.innerHTML = `
      <div class="bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4">
        <div class="flex items-center justify-between border-b border-gray-200 dark:border-[#263A32] pb-3">
          <h3 class="text-base font-extrabold">${targetFolderId ? "Tambah Sumber Materi" : "Buat Folder & Sumber Materi"}</h3>
          <button type="button" id="btn-close-mat-modal" class="px-2.5 py-1 rounded-lg text-sm font-bold">✕</button>
        </div>

        ${!targetFolderId ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-[11px] font-bold uppercase opacity-70 mb-1">Nama Folder</label>
              <input type="text" id="in-folder-name" value="Study" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3 py-2 text-sm font-bold" />
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase opacity-70 mb-1">Mata Pelajaran</label>
              <select id="in-subject" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#0D1512] px-3 py-2 text-sm">${opts}</select>
            </div>
          </div>
          <div id="wrap-custom-subject" class="hidden">
            <input type="text" id="in-custom-subject" placeholder="Tulis nama mata pelajaran..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3 py-2 text-sm" />
          </div>
        ` : ""}

        <div>
          <label class="block text-[11px] font-bold uppercase opacity-70 mb-1.5">Metode Input Materi</label>
          <div class="grid grid-cols-3 gap-2">
            <button type="button" data-src-type="text" class="src-type-btn py-2 rounded-xl text-xs font-bold bg-[#1B4332] text-white">📝 Copy-Paste</button>
            <button type="button" data-src-type="pdf" class="src-type-btn py-2 rounded-xl text-xs font-bold border border-gray-300 dark:border-[#263A32]">📄 PDF</button>
            <button type="button" data-src-type="image" class="src-type-btn py-2 rounded-xl text-xs font-bold border border-gray-300 dark:border-[#263A32]">🖼️ Gambar</button>
          </div>
        </div>

        <div id="panel-src-text">
          <textarea id="in-paste-text" rows="5" placeholder="Tempelkan catatan atau materi pelajaran di sini..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-3 text-sm"></textarea>
        </div>

        <div id="panel-src-pdf" class="hidden space-y-2">
          <input type="file" id="in-pdf-file" accept="application/pdf" class="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:font-bold file:bg-[#1B4332] file:text-white" />
          <p id="pdf-status-txt" class="text-xs opacity-75">Pilih file PDF untuk membaca teksnya otomatis.</p>
          <textarea id="in-pdf-text" rows="4" placeholder="Teks dari PDF akan muncul di sini..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-2.5 text-xs"></textarea>
        </div>

        <div id="panel-src-image" class="hidden space-y-2">
          <input type="file" id="in-img-file" accept="image/*" class="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:font-bold file:bg-[#1B4332] file:text-white" />
          <img id="img-src-preview" class="hidden max-h-28 rounded-xl border mx-auto" />
          <p id="ocr-status-txt" class="text-xs opacity-75">Unggah foto catatan untuk dibaca teksnya.</p>
          <textarea id="in-img-text" rows="3" placeholder="Teks dari gambar (bisa diedit)..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-2.5 text-xs"></textarea>
        </div>

        <div class="flex justify-end gap-2 pt-2 border-t border-gray-200 dark:border-[#263A32]">
          <button type="button" id="btn-cancel-mat" class="px-4 py-2 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold">Batal</button>
          <button type="button" id="btn-save-mat" class="px-5 py-2 rounded-xl bg-[#1B4332] text-white text-xs font-bold">Oke & Simpan</button>
        </div>
      </div>
    `;
    modal.classList.remove("hidden");
  }

  // --- WORKSPACE FOLDER STUDY ---
  function renderWorkspace() {
    const folder = getActiveFolder();
    const view = document.getElementById("belajar-view");
    if (!folder || !view) {
      renderFolderList();
      return;
    }

    const tabs = [
      { id: "chat", label: "💬 Chat AI" },
      { id: "summary", label: "📖 Rangkuman" },
      { id: "slides", label: "🖥️ Slide" },
      { id: "infographic", label: "📊 Infografik" },
      { id: "flashcards", label: "🗂️ Flashcard" },
      { id: "quiz", label: "📝 Kuis" },
    ];

    const sourcesHTML = (folder.materials || []).map((m, i) => `
      <div class="p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/70 dark:border-[#263A32] text-xs space-y-1">
        <div class="font-bold">#${i + 1} ${esc(m.title)} (${esc(m.type.toUpperCase())})</div>
        ${m.imageDataUrl ? `<img src="${m.imageDataUrl}" class="max-h-28 rounded-lg border" />` : ""}
        <p class="opacity-80 line-clamp-3">${esc(m.text || "(Lampiran gambar)")}</p>
      </div>
    `).join("");

    view.innerHTML = `
      <div class="space-y-3.5">
        <div class="flex items-center justify-between gap-2">
          <button type="button" id="btn-back-folders" class="text-xs sm:text-sm font-bold text-[#2D6A4F] dark:text-emerald-400">← Daftar Folder</button>
          <button type="button" id="btn-add-more-mat" class="px-3 py-1.5 rounded-xl bg-[#1B4332] text-white text-xs font-bold">+ Tambah Sumber</button>
        </div>

        <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 shadow-xs space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="flex items-center gap-2">
                <h2 class="text-lg font-extrabold">📁 ${esc(folder.name)}</h2>
                <button type="button" data-rename-folder="${esc(folder.id)}" class="text-xs px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800">✏️ Edit</button>
              </div>
              <div class="text-xs font-semibold text-[#2D6A4F] dark:text-emerald-400">${esc(folder.subject)}</div>
            </div>
            <button type="button" id="btn-toggle-sources" class="text-xs font-bold px-3 py-1.5 rounded-lg border border-gray-300 dark:border-[#263A32]">
              📚 Materi (${(folder.materials || []).length})
            </button>
          </div>
          <div id="sources-drawer" class="hidden pt-2 border-t border-gray-200/70 dark:border-[#263A32] space-y-2">
            ${sourcesHTML}
          </div>
        </div>

        <!-- Tabs -->
        <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          ${tabs.map(t => `
            <button type="button" data-workspace-tab="${t.id}" class="px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${
              state.activeTab === t.id
                ? "bg-[#1B4332] text-white shadow-xs"
                : "bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32]"
            }">${t.label}</button>
          `).join("")}
        </div>

        <div id="workspace-stage">${renderActiveTabContent(folder)}</div>
      </div>
    `;

    const msgBox = document.getElementById("chat-scroll-box");
    if (msgBox) msgBox.scrollTop = msgBox.scrollHeight;
  }

  // --- GENERATOR KONTEN LOKAL / GEMINI ---
  function generateLocalContent(folder, type) {
    const title = folder.name || "Study";
    const subject = folder.subject || "Umum";
    const raw = getFolderText(folder);
    const baseText = raw.length > 25 ? raw : `Materi ${title} pada mata pelajaran ${subject} membahas konsep dasar, prinsip utama, serta penerapannya secara bertahap agar mudah dipahami pelajar.`;

    const sentences = baseText
      .replace(/\r\n/g, "\n")
      .split(/(?<=[.!?])\s+|\n+/)
      .map(s => s.trim())
      .filter(s => s.length >= 16 && s.length <= 260);

    const safe = sentences.length >= 4 ? sentences : [
      `${title} merupakan topik utama dalam mata pelajaran ${subject}.`,
      `Pemahaman konsep inti membantu menguraikan permasalahan secara sistematis.`,
      `Setiap bagian materi saling berkaitan membentuk kerangka pemahaman yang utuh.`,
      `Latihan soal dan rangkuman visual memperkuat daya ingat jangka panjang.`
    ];

    const defs = [];
    safe.forEach(s => {
      const m = s.match(/^([^:.,]{3,40})\s+(?:adalah|merupakan|yaitu|:)\s+(.+)$/i);
      if (m && defs.length < 4) defs.push({ term: m[1].trim(), definition: m[2].trim() });
    });
    if (defs.length < 3) {
      const words = [...new Set(baseText.replace(/[^a-zA-ZÀ-ÿ\s]/g, "").split(/\s+/).filter(w => w.length >= 6))].slice(0, 4);
      words.forEach((w, i) => {
        if (defs.length < 4) {
          defs.push({ term: w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(), definition: safe[i % safe.length] });
        }
      });
    }

    if (type === "summary") {
      return {
        title: `Rangkuman: ${title}`,
        overview: safe.slice(0, 3).join(" "),
        keyPoints: safe.slice(0, 5),
        glossary: defs,
      };
    }
    if (type === "slides") {
      const slides = [
        { title, subtitle: `${subject} • Nation Study`, bullets: ["Ringkasan terstruktur dari sumber materi", `${safe.length} gagasan utama dipetakan`, "Siap diunduh sebagai PNG atau PDF"] }
      ];
      for (let i = 0; i < Math.min(4, safe.length); i++) {
        slides.push({
          title: `Pokok Bahasan #${i + 1}: ${defs[i]?.term || title}`,
          subtitle: subject,
          bullets: safe.slice(i, i + 3),
        });
      }
      return { slides };
    }
    if (type === "infographic") {
      return {
        headline: title.toUpperCase(),
        tagline: `Infografik Ringkas • ${subject}`,
        highlights: [
          { label: "Konsep Utama", value: defs[0]?.term || subject },
          { label: "Poin Materi", value: `${safe.length} Gagasan Kunci` }
        ],
        steps: safe.slice(0, 4).map((s, i) => ({
          stepTitle: defs[i]?.term ? `${i + 1}. ${defs[i].term}` : `Poin #${i + 1}`,
          detail: s
        })),
        conclusion: safe[safe.length - 1]
      };
    }
    if (type === "flashcards") {
      const cards = defs.map(d => ({ front: `Apa yang dimaksud dengan "${d.term}"?`, back: d.definition, mastered: false }));
      safe.slice(0, 4).forEach((s, i) => {
        if (cards.length < 6) cards.push({ front: `Jelaskan poin penting ke-${i + 1} pada materi ${title}!`, back: s, mastered: false });
      });
      return { cards };
    }
    if (type === "quiz") {
      const questions = [];
      for (let i = 0; i < 5; i++) {
        const ans = safe[i % safe.length];
        const opts = [
          ans,
          "Pernyataan tersebut tidak berhubungan dengan topik utama pembelajaran.",
          "Konsep tersebut hanya berlaku tanpa memperhatikan variabel dasar.",
          "Kesimpulan ini bertentangan dengan sumber materi yang dipelajari."
        ];
        const ci = i % 4;
        [opts[0], opts[ci]] = [opts[ci], opts[0]];
        questions.push({
          question: `Berdasarkan materi "${title}" (${subject}), pernyataan yang tepat adalah...`,
          options: opts,
          correctIndex: ci,
          explanation: `Sesuai materi: "${ans}"`
        });
      }
      return { questions };
    }
    return null;
  }

  async function callGeminiIfConfigured(promptText, expectJson = false) {
    const cfg = getSettings();
    if (cfg.mode !== "api" || !cfg.apiKey || !cfg.apiKey.startsWith("AIza")) return null;

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const body = { contents: [{ parts: [{ text: promptText }] }] };
      if (expectJson) body.generationConfig = { responseMimeType: "application/json" };

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) return null;
      const json = await res.json();
      const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      return expectJson ? JSON.parse(txt.replace(/```json|```/g, "").trim()) : txt.trim();
    } catch (_) {
      return null;
    }
  }

  async function createFeatureData(type) {
    const folder = getActiveFolder();
    if (!folder || state.isGenerating) return;

    state.isGenerating = true;
    renderWorkspace();

    const mat = getFolderText(folder).slice(0, 12000);
    const schemas = {
      summary: `{"title":"Judul","overview":"Ringkasan 3 kalimat","keyPoints":["Poin 1","Poin 2","Poin 3"],"glossary":[{"term":"Istilah","definition":"Arti"}]}`,
      slides: `{"slides":[{"title":"Judul","subtitle":"Subjudul","bullets":["Poin 1","Poin 2"]}]}`,
      infographic: `{"headline":"JUDUL","tagline":"Subjudul","highlights":[{"label":"Sorotan","value":"Isi"}],"steps":[{"stepTitle":"Judul","detail":"Isi"}],"conclusion":"Kesimpulan"}`,
      flashcards: `{"cards":[{"front":"Tanya","back":"Jawab","mastered":false}]}`,
      quiz: `{"questions":[{"question":"Soal?","options":["A","B","C","D"],"correctIndex":0,"explanation":"Alasan"}]}`
    };

    const aiData = await callGeminiIfConfigured(
      `Buatkan konten "${type}" Bahasa Indonesia untuk mapel ${folder.subject} topik "${folder.name}". Kembalikan HANYA JSON sesuai format: ${schemas[type]}\nMateri:\n${mat}`,
      true
    );

    const finalData = aiData || generateLocalContent(folder, type);
    const folders = getFolders();
    const idx = folders.findIndex(f => String(f.id) === String(folder.id));
    if (idx !== -1) {
      if (!folders[idx].learningData) folders[idx].learningData = {};
      folders[idx].learningData[type] = finalData;
      saveFolders(folders);
    }

    state.isGenerating = false;
    if (type === "slides") state.slideIndex = 0;
    if (type === "flashcards") { state.cardIndex = 0; state.cardFlipped = false; }
    if (type === "quiz") state.quizAnswers = {};

    addXP(10, "Menyusun materi belajar");
    renderWorkspace();
  }

  // --- RENDER ISI TIAP TAB ---
  function renderActiveTabContent(folder) {
    const t = state.activeTab;
    const ld = folder.learningData || {};

    if (t === "chat") {
      if (!Array.isArray(folder.chatHistory) || !folder.chatHistory.length) {
        folder.chatHistory = [{
          role: "ai",
          text: `Halo! Saya tutor **Nation Study** untuk folder **"${folder.name}"** (${folder.subject}). Tanya apa saja tentang materimu, atau klik tombol pintasan di bawah untuk membuat **Rangkuman**, **Slide**, **Infografik**, **Flashcard**, atau **Kuis** otomatis!`,
          syncTab: null
        }];
        const all = getFolders();
        const i = all.findIndex(x => String(x.id) === String(folder.id));
        if (i !== -1) { all[i] = folder; saveFolders(all); }
      }

      const tabLabels = {
        summary: "📖 Buka Tab Rangkuman →",
        slides: "🖥️ Buka Tab Slide →",
        infographic: "📊 Buka Tab Infografik →",
        flashcards: "🗂️ Buka Tab Flashcard →",
        quiz: "📝 Buka Tab Kuis →"
      };

      return `
        <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] overflow-hidden shadow-xs">
          <div id="chat-scroll-box" class="p-4 space-y-3 max-h-[360px] overflow-y-auto">
            ${folder.chatHistory.map(m => m.role === "user" ? `
              <div class="flex justify-end">
                <div class="max-w-[82%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-xs sm:text-sm text-white bg-[#1B4332]">${esc(m.text)}</div>
              </div>
            ` : `
              <div class="flex justify-start">
                <div class="max-w-[88%] rounded-2xl rounded-tl-sm p-3.5 text-xs sm:text-sm bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/70 dark:border-[#263A32] space-y-2">
                  <div class="font-bold text-[11px] text-[#2D6A4F] dark:text-emerald-400">🌿 Tutor Nation Study</div>
                  <div class="leading-relaxed">${esc(m.text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>")}</div>
                  ${m.syncTab ? `
                    <button type="button" data-jump-tab="${m.syncTab}" class="px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold shadow-xs">
                      ${tabLabels[m.syncTab]}
                    </button>
                  ` : ""}
                </div>
              </div>
            `).join("")}
            ${state.isChatSending ? `<div class="text-xs opacity-70 animate-pulse">🌿 Sedang menyusun jawaban...</div>` : ""}
          </div>

          <div class="px-3 py-2 border-t border-gray-200/70 dark:border-[#263A32] flex gap-1.5 overflow-x-auto no-scrollbar">
            <button type="button" data-quick-chat="Buatkan rangkuman materi ini" class="px-3 py-1 rounded-full border border-emerald-800/30 text-[11px] font-bold whitespace-nowrap">📖 Buat Rangkuman</button>
            <button type="button" data-quick-chat="Buat slide presentasi materi ini" class="px-3 py-1 rounded-full border border-emerald-800/30 text-[11px] font-bold whitespace-nowrap">🖥️ Buat Slide</button>
            <button type="button" data-quick-chat="Buatkan infografik materi ini" class="px-3 py-1 rounded-full border border-emerald-800/30 text-[11px] font-bold whitespace-nowrap">📊 Buat Infografik</button>
            <button type="button" data-quick-chat="Bikin flashcard hafalan" class="px-3 py-1 rounded-full border border-emerald-800/30 text-[11px] font-bold whitespace-nowrap">🗂️ Buat Flashcard</button>
            <button type="button" data-quick-chat="Buat soal kuis latihan" class="px-3 py-1 rounded-full border border-emerald-800/30 text-[11px] font-bold whitespace-nowrap">📝 Buat Kuis</button>
          </div>

          <form id="chat-send-form" class="p-3 border-t border-gray-200/70 dark:border-[#263A32] flex gap-2">
            <input type="text" id="chat-msg-input" placeholder="Tanya materi atau ketik 'Buatkan rangkuman'..." class="flex-1 rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3 py-2 text-xs sm:text-sm" />
            <button type="submit" class="px-4 py-2 rounded-xl bg-[#1B4332] text-white text-xs sm:text-sm font-bold">Kirim</button>
          </form>
        </div>
      `;
    }

    if (!ld[t]) {
      const names = { summary: "Rangkuman", slides: "Slide", infographic: "Infografik", flashcards: "Flashcard", quiz: "Kuis" };
      return `
        <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-8 text-center space-y-3">
          <h3 class="text-base font-bold">${names[t]} Belum Dibuat</h3>
          <p class="text-xs opacity-75 max-w-sm mx-auto">Klik tombol di bawah untuk mengolah sumber materi di folder ini menjadi ${names[t]}.</p>
          <button type="button" data-gen-feature="${t}" ${state.isGenerating ? "disabled" : ""} class="px-5 py-2.5 rounded-xl bg-[#1B4332] text-white text-xs sm:text-sm font-bold">
            ${state.isGenerating ? "⏳ Sedang Menyusun..." : `✨ Buat ${names[t]} Sekarang`}
          </button>
        </div>
      `;
    }

    if (t === "summary") {
      const s = ld.summary;
      return `
        <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 space-y-4">
          <div class="flex items-center justify-between gap-2 border-b border-gray-200/70 dark:border-[#263A32] pb-3">
            <h3 class="text-lg font-extrabold">${esc(s.title)}</h3>
            <button type="button" data-gen-feature="summary" class="px-3 py-1 rounded-lg bg-[#2D6A4F] text-white text-xs font-bold">↻ Ulang</button>
          </div>
          <p class="text-sm font-serif leading-relaxed p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border-l-4 border-[#1B4332]">${esc(s.overview)}</p>
          <div>
            <h4 class="text-xs font-bold uppercase opacity-70 mb-2">Poin Penting</h4>
            <ul class="space-y-1.5 text-xs sm:text-sm">${(s.keyPoints || []).map(p => `<li>• ${esc(p)}</li>`).join("")}</ul>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            ${(s.glossary || []).map(g => `
              <div class="p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/70 dark:border-[#263A32]">
                <div class="font-bold text-xs text-[#2D6A4F] dark:text-emerald-400">${esc(g.term)}</div>
                <div class="text-xs opacity-80 mt-0.5">${esc(g.definition)}</div>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }

    if (t === "slides") {
      const slides = ld.slides.slides || [];
      const idx = Math.min(state.slideIndex, slides.length - 1);
      const sl = slides[idx];
      return `
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-bold">Slide ${idx + 1} / ${slides.length}</span>
            <div class="flex gap-2">
              <button type="button" id="btn-dl-slide-png" class="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">🖼️ PNG</button>
              <button type="button" id="btn-dl-slides-pdf" class="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold">📄 Semua PDF</button>
            </div>
          </div>
          <div id="active-slide-box" class="rounded-2xl p-6 text-white flex flex-col justify-between min-h-[230px]" style="background: linear-gradient(135deg, #1B4332 0%, #122E22 100%);">
            <div class="text-[11px] text-amber-300 font-bold uppercase">${esc(folder.subject)} • Slide ${idx + 1}/${slides.length}</div>
            <div class="my-3 space-y-2">
              <h3 class="text-lg sm:text-xl font-extrabold">${esc(sl.title)}</h3>
              <ul class="space-y-1.5 text-xs sm:text-sm text-white/90">${(sl.bullets || []).map(b => `<li>• ${esc(b)}</li>`).join("")}</ul>
            </div>
            <div class="text-[10px] text-white/60 text-right">@2026study•lancar</div>
          </div>
          <div class="flex justify-between">
            <button type="button" id="btn-prev-slide" ${idx === 0 ? "disabled" : ""} class="px-4 py-2 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold disabled:opacity-40">← Sebelumnya</button>
            <button type="button" id="btn-next-slide" ${idx === slides.length - 1 ? "disabled" : ""} class="px-4 py-2 rounded-xl bg-[#1B4332] text-white text-xs font-bold disabled:opacity-40">Berikutnya →</button>
          </div>
        </div>
      `;
    }

    if (t === "infographic") {
      const inf = ld.infographic;
      return `
        <div class="space-y-3">
          <div class="flex justify-between items-center">
            <span class="text-xs font-bold">Poster Infografik</span>
            <button type="button" id="btn-dl-infographic" class="px-3.5 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold">⬇️ Download PNG</button>
          </div>
          <div id="infographic-poster-box" class="rounded-2xl overflow-hidden border border-gray-200 shadow-sm" style="background:#F4F7F4; color:#1F2937;">
            <div class="p-5 text-white text-center" style="background:#1B4332;">
              <span class="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-500">${esc(folder.subject)}</span>
              <h3 class="text-xl font-extrabold mt-2">${esc(inf.headline)}</h3>
              <p class="text-xs text-emerald-100 mt-1">${esc(inf.tagline)}</p>
            </div>
            <div class="p-4 space-y-3">
              <div class="grid grid-cols-2 gap-2.5">
                ${(inf.highlights || []).map(h => `
                  <div class="p-3 rounded-xl bg-white border border-gray-200">
                    <div class="text-[10px] font-bold text-amber-600 uppercase">${esc(h.label)}</div>
                    <div class="text-xs font-bold mt-0.5">${esc(h.value)}</div>
                  </div>
                `).join("")}
              </div>
              ${(inf.steps || []).map((st, i) => `
                <div class="p-3 rounded-xl bg-white border border-gray-200 flex gap-3 items-start">
                  <span class="h-6 w-6 rounded-full bg-[#1B4332] text-white text-xs font-bold flex items-center justify-center shrink-0">${i + 1}</span>
                  <div>
                    <div class="font-bold text-xs">${esc(st.stepTitle)}</div>
                    <div class="text-xs text-gray-600 mt-0.5">${esc(st.detail)}</div>
                  </div>
                </div>
              `).join("")}
              <div class="p-3.5 rounded-xl text-white text-center text-xs" style="background:#1B4332;">
                <strong>Kesimpulan:</strong> ${esc(inf.conclusion)}
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (t === "flashcards") {
      const cards = ld.flashcards.cards || [];
      const idx = Math.min(state.cardIndex, cards.length - 1);
      const c = cards[idx];
      return `
        <div class="space-y-3 max-w-lg mx-auto">
          <div class="flex justify-between text-xs font-bold">
            <span>Kartu ${idx + 1} dari ${cards.length}</span>
            <span class="text-[#2D6A4F] dark:text-emerald-400">${cards.filter(x => x.mastered).length} Paham</span>
          </div>
          <div class="ns-perspective" id="btn-flip-card">
            <div class="ns-flip-inner ${state.cardFlipped ? "is-flipped" : ""}">
              <div class="ns-flip-front bg-white dark:bg-[#16221D] border-2 border-[#1B4332]">
                <span class="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#1B4332] text-white w-max">Pertanyaan</span>
                <p class="text-center font-bold text-sm sm:text-base my-auto">${esc(c.front)}</p>
                <span class="text-center text-[11px] opacity-60">🔄 Ketuk kartu untuk melihat jawaban</span>
              </div>
              <div class="ns-flip-back text-white" style="background:#1B4332;">
                <span class="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-500 w-max">Jawaban</span>
                <p class="text-center font-serif text-sm my-auto">${esc(c.back)}</p>
                <span class="text-center text-[11px] text-white/70">🔄 Ketuk untuk kembali</span>
              </div>
            </div>
          </div>
          <div class="flex items-center justify-between gap-2">
            <button type="button" id="btn-prev-card" ${idx === 0 ? "disabled" : ""} class="px-3.5 py-2 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold disabled:opacity-40">←</button>
            <button type="button" id="btn-master-card" ${c.mastered ? "disabled" : ""} class="px-4 py-2 rounded-xl bg-amber-500 text-white text-xs font-bold disabled:opacity-50">
              ${c.mastered ? "✓ Paham" : "⭐ Tandai Paham (+5 XP)"}
            </button>
            <button type="button" id="btn-next-card" ${idx === cards.length - 1 ? "disabled" : ""} class="px-3.5 py-2 rounded-xl bg-[#1B4332] text-white text-xs font-bold disabled:opacity-40">→</button>
          </div>
        </div>
      `;
    }

    if (t === "quiz") {
      const qs = ld.quiz.questions || [];
      let correct = 0;
      qs.forEach((q, i) => { if (state.quizAnswers[i] === q.correctIndex) correct++; });
      const done = Object.keys(state.quizAnswers).length === qs.length;

      return `
        <div class="space-y-3">
          ${done ? `
            <div class="p-4 rounded-2xl text-white text-center" style="background:#1B4332;">
              <div class="text-xs uppercase text-amber-300 font-bold">Skor Kuis</div>
              <div class="text-2xl font-extrabold">${Math.round((correct / qs.length) * 100)} / 100</div>
              <button type="button" id="btn-reset-quiz" class="mt-2 px-3 py-1 rounded-lg bg-white/15 text-xs font-bold">🔄 Ulangi Kuis</button>
            </div>
          ` : ""}
          ${qs.map((q, qi) => {
            const ans = state.quizAnswers[qi];
            const answered = ans !== undefined;
            return `
              <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 space-y-2.5">
                <div class="text-xs font-bold text-[#2D6A4F] dark:text-emerald-400">Soal ${qi + 1}/${qs.length}</div>
                <p class="text-xs sm:text-sm font-bold">${esc(q.question)}</p>
                <div class="space-y-1.5">
                  ${(q.options || []).map((opt, oi) => {
                    let cls = "border-gray-200 dark:border-[#263A32]";
                    if (answered) {
                      if (oi === q.correctIndex) cls = "border-emerald-600 bg-emerald-600/15 font-bold";
                      else if (oi === ans) cls = "border-red-500 bg-red-500/15";
                    }
                    return `
                      <button type="button" data-quiz-q="${qi}" data-quiz-opt="${oi}" ${answered ? "disabled" : ""} class="w-full text-left p-2.5 rounded-xl border text-xs ${cls}">
                        ${String.fromCharCode(65 + oi)}. ${esc(opt)}
                      </button>
                    `;
                  }).join("")}
                </div>
                ${answered ? `<div class="text-[11px] p-2.5 rounded-lg bg-[#F4F7F4] dark:bg-[#0D1512]">${esc(q.explanation)}</div>` : ""}
              </div>
            `;
          }).join("")}
        </div>
      `;
    }
    return "";
  }

  // --- CHAT AI HANDLER ---
  async function sendChat(msgText) {
    const folder = getActiveFolder();
    if (!folder || !msgText.trim() || state.isChatSending) return;

    const folders = getFolders();
    const idx = folders.findIndex(f => String(f.id) === String(folder.id));
    if (idx === -1) return;

    folders[idx].chatHistory = folders[idx].chatHistory || [];
    folders[idx].chatHistory.push({ role: "user", text: msgText.trim() });
    saveFolders(folders);

    state.isChatSending = true;
    renderWorkspace();

    const low = msgText.toLowerCase();
    let syncTab = null;
    if (low.includes("rangkum") || low.includes("ringkas")) syncTab = "summary";
    else if (low.includes("slide")) syncTab = "slides";
    else if (low.includes("infograf")) syncTab = "infographic";
    else if (low.includes("flashcard") || low.includes("kartu")) syncTab = "flashcards";
    else if (low.includes("kuis") || low.includes("soal")) syncTab = "quiz";

    let reply = "";
    if (syncTab) {
      const data = generateLocalContent(folders[idx], syncTab);
      if (!folders[idx].learningData) folders[idx].learningData = {};
      folders[idx].learningData[syncTab] = data;
      const names = { summary: "Rangkuman", slides: "Slide", infographic: "Infografik", flashcards: "Flashcard", quiz: "Kuis" };
      reply = `Siap! Saya sudah membuatkan **${names[syncTab]}** dari materi "${folders[idx].name}" dan menyimpannya ke tab **${names[syncTab]}**.`;
      addXP(10, `AI membuat ${names[syncTab]}`);
    } else {
      const mat = getFolderText(folders[idx]);
      const aiReply = await callGeminiIfConfigured(
        `Kamu adalah tutor belajar ramah di Nation Study (Mapel: ${folders[idx].subject}, Topik: ${folders[idx].name}). Jawab pertanyaan ini berdasarkan materi berikut:\n${mat.slice(0, 10000)}\n\nPertanyaan: ${msgText}`,
        false
      );
      if (aiReply) {
        reply = aiReply;
      } else if (mat) {
        const sents = mat.split(/(?<=[.!?])\s+|\n+/).filter(s => s.length > 20).slice(0, 3);
        reply = `Berdasarkan materi di folder **${folders[idx].name}**, berikut ringkasan yang relevan:\n\n• ${sents.join("\n• ")}`;
      } else {
        reply = `Folder **${folders[idx].name}** belum memiliki teks materi. Klik **+ Tambah Sumber** di atas atau minta saya buatkan **Rangkuman**, **Slide**, **Infografik**, **Flashcard**, atau **Kuis**!`;
      }
      addXP(5, "Berdiskusi di Chat AI");
    }

    const updated = getFolders();
    const uIdx = updated.findIndex(f => String(f.id) === String(folder.id));
    if (uIdx !== -1) {
      updated[uIdx].chatHistory.push({ role: "ai", text: reply, syncTab });
      saveFolders(updated);
    }

    state.isChatSending = false;
    renderWorkspace();
  }

  // --- EVENT DELEGATION GLOBAL (SEMUA KLIK & SUBMIT) ---
  document.addEventListener("click", async function (e) {
    const t = e.target;

    // 1. Tema Gelap/Terang
    if (t.closest("#theme-toggle-btn")) {
      const next = document.documentElement.classList.contains("dark") ? "light" : "dark";
      applyTheme(next);
      return;
    }

    // 2. Pengaturan Modal
    if (t.closest("#open-settings-btn")) {
      const cfg = getSettings();
      const sel = document.getElementById("ai-mode-select");
      const inp = document.getElementById("gemini-api-input");
      if (sel) sel.value = cfg.mode || "sim";
      if (inp) inp.value = cfg.apiKey || "";
      document.getElementById("api-key-box")?.classList.toggle("hidden", (cfg.mode || "sim") !== "api");
      document.getElementById("settings-modal")?.classList.remove("hidden");
      return;
    }
    if (t.closest("#close-settings-btn")) {
      document.getElementById("settings-modal")?.classList.add("hidden");
      return;
    }
    if (t.closest("#save-settings-btn")) {
      const mode = document.getElementById("ai-mode-select")?.value || "sim";
      const apiKey = document.getElementById("gemini-api-input")?.value.trim() || "";
      localStorage.setItem(KEYS.SETTINGS, JSON.stringify({ mode, apiKey }));
      document.getElementById("settings-modal")?.classList.add("hidden");
      showToast("Pengaturan tersimpan!");
      return;
    }
    if (t.closest("#reset-all-data-btn")) {
      if (confirm("Hapus semua folder Study, profil, dan progres?")) {
        localStorage.clear();
        location.reload();
      }
      return;
    }

    // 3. Navigasi Bawah & Tombol Beranda
    const navBtn = t.closest("[data-nav-target]");
    if (navBtn) {
      switchView(navBtn.getAttribute("data-nav-target"));
      return;
    }

    // 4. Profil
    if (t.closest("#save-profile-btn")) {
      const p = getProfile();
      p.name = document.getElementById("profile-name-input")?.value.trim() || "Pelajar Nusantara";
      p.bio = document.getElementById("profile-bio-input")?.value.trim() || "";
      saveProfile(p);
      showToast("Profil berhasil disimpan!");
      return;
    }

    // 5. Folder & Modal Materi
    if (t.closest("#btn-new-material")) {
      openMaterialModal(null);
      return;
    }
    if (t.closest("#btn-add-more-mat")) {
      openMaterialModal(state.currentFolderId);
      return;
    }
    if (t.closest("#btn-close-mat-modal") || t.closest("#btn-cancel-mat")) {
      document.getElementById("ns-material-modal")?.classList.add("hidden");
      return;
    }

    const srcTypeBtn = t.closest("[data-src-type]");
    if (srcTypeBtn) {
      const type = srcTypeBtn.getAttribute("data-src-type");
      state.activeSourceType = type;
      document.querySelectorAll(".src-type-btn").forEach(b => {
        const active = b.getAttribute("data-src-type") === type;
        b.className = active
          ? "src-type-btn py-2 rounded-xl text-xs font-bold bg-[#1B4332] text-white"
          : "src-type-btn py-2 rounded-xl text-xs font-bold border border-gray-300 dark:border-[#263A32]";
      });
      ["text", "pdf", "image"].forEach(k => {
        document.getElementById(`panel-src-${k}`)?.classList.toggle("hidden", k !== type);
      });
      return;
    }

    if (t.closest("#btn-save-mat")) {
      let text = "";
      let title = "Catatan Teks";
      if (state.activeSourceType === "text") {
        text = document.getElementById("in-paste-text")?.value.trim() || "";
      } else if (state.activeSourceType === "pdf") {
        text = document.getElementById("in-pdf-text")?.value.trim() || "";
        title = document.getElementById("in-pdf-file")?.files?.[0]?.name || "Dokumen PDF";
      } else if (state.activeSourceType === "image") {
        text = document.getElementById("in-img-text")?.value.trim() || "";
        title = document.getElementById("in-img-file")?.files?.[0]?.name || "Gambar Catatan";
      }

      if (!text && !state.pendingImageUrl) {
        alert("Masukkan teks, file PDF, atau gambar terlebih dahulu.");
        return;
      }

      const newMat = {
        id: "m_" + Date.now(),
        type: state.activeSourceType,
        title,
        text,
        imageDataUrl: state.activeSourceType === "image" ? state.pendingImageUrl : "",
      };

      const folders = getFolders();
      if (state.addTargetFolderId) {
        const idx = folders.findIndex(f => String(f.id) === String(state.addTargetFolderId));
        if (idx !== -1) {
          folders[idx].materials.push(newMat);
          state.currentFolderId = folders[idx].id;
        }
      } else {
        const fName = document.getElementById("in-folder-name")?.value.trim() || "Study";
        let subj = document.getElementById("in-subject")?.value || "Umum";
        if (subj.includes("Lainnya")) {
          subj = document.getElementById("in-custom-subject")?.value.trim() || "Umum";
        }
        const fld = {
          id: "f_" + Date.now(),
          name: fName,
          subject: subj,
          createdAt: new Date().toLocaleDateString("id-ID", { day: "numeric", month: "short" }),
          materials: [newMat],
          learningData: {},
          chatHistory: [],
        };
        folders.unshift(fld);
        state.currentFolderId = fld.id;
      }

      saveFolders(folders);
      document.getElementById("ns-material-modal")?.classList.add("hidden");
      state.activeTab = "chat";
      addXP(20, "Menambahkan sumber materi");
      renderWorkspace();
      return;
    }

    const openFld = t.closest("[data-open-folder]");
    if (openFld) {
      state.currentFolderId = openFld.getAttribute("data-open-folder");
      state.activeTab = "chat";
      renderWorkspace();
      return;
    }

    if (t.closest("#btn-back-folders")) {
      renderFolderList();
      return;
    }

    if (t.closest("#btn-toggle-sources")) {
      document.getElementById("sources-drawer")?.classList.toggle("hidden");
      return;
    }

    const renBtn = t.closest("[data-rename-folder]");
    if (renBtn) {
      const fid = renBtn.getAttribute("data-rename-folder");
      const folders = getFolders();
      const fld = folders.find(f => String(f.id) === String(fid));
      if (fld) {
        const nn = prompt("Edit nama folder:", fld.name);
        if (nn && nn.trim()) {
          fld.name = nn.trim();
          saveFolders(folders);
          if (state.currentFolderId) renderWorkspace();
          else renderFolderList();
        }
      }
      return;
    }

    const delBtn = t.closest("[data-delete-folder]");
    if (delBtn) {
      const fid = delBtn.getAttribute("data-delete-folder");
      if (confirm("Hapus folder ini?")) {
        saveFolders(getFolders().filter(f => String(f.id) !== String(fid)));
        renderFolderList();
      }
      return;
    }

    // 6. Workspace Tabs & Fitur Belajar
    const wsTab = t.closest("[data-workspace-tab]");
    if (wsTab) {
      state.activeTab = wsTab.getAttribute("data-workspace-tab");
      renderWorkspace();
      return;
    }

    const jumpTab = t.closest("[data-jump-tab]");
    if (jumpTab) {
      state.activeTab = jumpTab.getAttribute("data-jump-tab");
      renderWorkspace();
      return;
    }

    const genFeat = t.closest("[data-gen-feature]");
    if (genFeat) {
      createFeatureData(genFeat.getAttribute("data-gen-feature"));
      return;
    }

    const qChat = t.closest("[data-quick-chat]");
    if (qChat) {
      sendChat(qChat.getAttribute("data-quick-chat"));
      return;
    }

    // Slide & Download
    if (t.closest("#btn-prev-slide")) { state.slideIndex = Math.max(0, state.slideIndex - 1); renderWorkspace(); return; }
    if (t.closest("#btn-next-slide")) { state.slideIndex += 1; renderWorkspace(); return; }
    if (t.closest("#btn-dl-slide-png")) {
      const box = document.getElementById("active-slide-box");
      if (box && window.html2canvas) {
        const canvas = await html2canvas(box, { scale: 2 });
        const a = document.createElement("a");
        a.download = `Slide-${state.slideIndex + 1}-NationStudy.png`;
        a.href = canvas.toDataURL("image/png");
        a.click();
      }
      return;
    }
    if (t.closest("#btn-dl-slides-pdf")) {
      const box = document.getElementById("active-slide-box");
      if (box && window.html2canvas && window.jspdf) {
        const canvas = await html2canvas(box, { scale: 2 });
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({ orientation: "landscape", unit: "px", format: [canvas.width, canvas.height] });
        pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, canvas.width, canvas.height);
        pdf.save("Slide-NationStudy.pdf");
      }
      return;
    }
    if (t.closest("#btn-dl-infographic")) {
      const poster = document.getElementById("infographic-poster-box");
      if (poster && window.html2canvas) {
        const canvas = await html2canvas(poster, { scale: 2, backgroundColor: "#F4F7F4" });
        const a = document.createElement("a");
        a.download = "Infografik-NationStudy.png";
        a.href = canvas.toDataURL("image/png");
        a.click();
      }
      return;
    }

    // Flashcard
    if (t.closest("#btn-flip-card")) { state.cardFlipped = !state.cardFlipped; renderWorkspace(); return; }
    if (t.closest("#btn-prev-card")) { state.cardIndex = Math.max(0, state.cardIndex - 1); state.cardFlipped = false; renderWorkspace(); return; }
    if (t.closest("#btn-next-card")) { state.cardIndex += 1; state.cardFlipped = false; renderWorkspace(); return; }
    if (t.closest("#btn-master-card")) {
      const folders = getFolders();
      const idx = folders.findIndex(f => String(f.id) === String(state.currentFolderId));
      const card = folders[idx]?.learningData?.flashcards?.cards?.[state.cardIndex];
      if (card && !card.mastered) {
        card.mastered = true;
        saveFolders(folders);
        addXP(5, "Menguasai Flashcard");
        renderWorkspace();
      }
      return;
    }

    // Kuis
    const qOpt = t.closest("[data-quiz-opt]");
    if (qOpt) {
      const qi = Number(qOpt.getAttribute("data-quiz-q"));
      const oi = Number(qOpt.getAttribute("data-quiz-opt"));
      if (state.quizAnswers[qi] === undefined) {
        state.quizAnswers[qi] = oi;
        const total = getActiveFolder()?.learningData?.quiz?.questions?.length || 0;
        if (Object.keys(state.quizAnswers).length === total) addXP(15, "Menyelesaikan Kuis");
        renderWorkspace();
      }
      return;
    }
    if (t.closest("#btn-reset-quiz")) {
      state.quizAnswers = {};
      renderWorkspace();
      return;
    }
  });

  // --- EVENT CHANGE & SUBMIT ---
  document.addEventListener("change", async function (e) {
    const t = e.target;

    if (t.id === "ai-mode-select") {
      document.getElementById("api-key-box")?.classList.toggle("hidden", t.value !== "api");
    }
    if (t.id === "in-subject") {
      document.getElementById("wrap-custom-subject")?.classList.toggle("hidden", !t.value.includes("Lainnya"));
    }
    if (t.id === "profile-photo-input" && t.files?.[0]) {
      const r = new FileReader();
      r.onload = () => {
        const p = getProfile();
        p.avatar = r.result;
        saveProfile(p);
      };
      r.readAsDataURL(t.files[0]);
    }
    if (t.hasAttribute("data-quest-id") && t.checked) {
      const qid = t.getAttribute("data-quest-id");
      const p = getProfile();
      const q = (p.quests || []).find(x => x.id === qid);
      if (q && !q.done) {
        q.done = true;
        p.xp = (p.xp || 0) + q.xp;
        saveProfile(p);
        showToast(`+${q.xp} XP Misi Harian Selesai!`);
      }
    }
    if (t.id === "in-pdf-file" && t.files?.[0] && window.pdfjsLib) {
      const st = document.getElementById("pdf-status-txt");
      const out = document.getElementById("in-pdf-text");
      if (st) st.textContent = "⏳ Membaca PDF...";
      try {
        const buf = await t.files[0].arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
        let txt = "";
        for (let i = 1; i <= Math.min(pdf.numPages, 12); i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          txt += content.items.map(it => it.str).join(" ") + "\n\n";
        }
        if (out) out.value = txt.trim();
        if (st) st.textContent = "✅ PDF berhasil dibaca!";
      } catch (_) {
        if (st) st.textContent = "Gagal membaca PDF.";
      }
    }
    if (t.id === "in-img-file" && t.files?.[0]) {
      const file = t.files[0];
      const st = document.getElementById("ocr-status-txt");
      const out = document.getElementById("in-img-text");
      const prev = document.getElementById("img-src-preview");

      const r = new FileReader();
      r.onload = () => {
        state.pendingImageUrl = r.result;
        if (prev) { prev.src = r.result; prev.classList.remove("hidden"); }
      };
      r.readAsDataURL(file);

      if (window.Tesseract) {
        if (st) st.textContent = "⏳ Membaca teks pada gambar...";
        try {
          const res = await window.Tesseract.recognize(file, "ind+eng");
          if (out) out.value = (res.data.text || "").trim();
          if (st) st.textContent = "✅ Teks gambar terbaca!";
        } catch (_) {
          if (st) st.textContent = "Gambar tersimpan. Silakan ketik teks catatan di bawah.";
        }
      }
    }
  });

  document.addEventListener("submit", function (e) {
    if (e.target && e.target.id === "chat-send-form") {
      e.preventDefault();
      const inp = document.getElementById("chat-msg-input");
      if (inp && inp.value.trim()) {
        const val = inp.value;
        inp.value = "";
        sendChat(val);
      }
    }
  });

  // --- INISIALISASI AWAL ---
  applyTheme(localStorage.getItem(KEYS.THEME) || "light");
  renderProfileUI();
  renderFolderList();
})();

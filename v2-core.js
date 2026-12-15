/**
 * Nation Study V.2 — Core & Manajemen Folder Real-Time (v2-core.js)
 * - Tambah, Edit, Buka, & Hapus Folder langsung tampil tanpa perlu refresh
 * - Sub-tab Cara Belajar di dalam Halaman Belajar
 * - Sub-tab FAQ & Papan Catatan Kosong Pengguna di dalam Halaman Profil
 * - Sumber Materi Multi-Format: Word (.docx), Excel (.xlsx/.csv), Audio (.mp3), PDF, Foto (OCR), & Teks
 */

(function () {
  const FOLDERS_KEY = "nationStudy_folders";
  const PROFILE_KEY = "nationStudy_profile";
  const NOTES_KEY = "nationStudy_userNotes";
  const PRACTICED_KEY = "nationStudy_practicedMethods";

  const SUBJECTS = [
    "Matematika", "Bahasa Indonesia", "Bahasa Inggris", "Fisika", "Kimia",
    "Biologi", "IPA Terpadu", "Sejarah", "Geografi", "Ekonomi", "Sosiologi",
    "IPS Terpadu", "PPKn", "Informatika / TIK", "Seni Budaya", "PJOK",
    "Pendidikan Agama", "Lainnya (Tulis Sendiri)"
  ];

  const v2State = {
    activeFolderId: null,
    activeWorkspaceTab: "chat", // "chat" | "summary" | "slides" | "infographic" | "flashcards" | "quiz"
    slideIndex: 0,
    cardIndex: 0,
    cardFlipped: false,
    quizAnswers: {},
    targetFolderId: null,
    sourceType: "text",
    pendingImageUrl: "",
    pendingAudioUrl: "",
    pendingAudioName: "",
    noteCategory: "Semua",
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
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2800);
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

  function getFolders() {
    try {
      const raw = localStorage.getItem(FOLDERS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveFolders(list) {
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(list));
  }

  function getActiveFolder() {
    const folders = getFolders();
    if (!folders.length) return null;
    if (v2State.activeFolderId) {
      const found = folders.find(f => String(f.id) === String(v2State.activeFolderId));
      if (found) return found;
    }
    return folders[0];
  }

  // Ekspose helper global agar v2-ai.js & v2-tools.js selalu sinkron
  window.NS_V2 = {
    getFolders,
    saveFolders,
    getActiveFolder,
    renderFolderListView,
    openFolderWorkspace,
    switchWorkspaceTab,
    getState: () => v2State,
  };

  // =========================================================================
  // 1. RENDER DAFTAR FOLDER (LANGSUNG DARI LOCALSTORAGE TANPA REFRESH)
  // =========================================================================
  function renderFolderListView() {
    v2State.activeFolderId = null;
    const view = document.getElementById("belajar-view");
    if (!view) return;

    const folders = getFolders();
    view.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div>
          <h1 class="text-lg sm:text-xl font-extrabold">Ruang Belajar</h1>
          <p class="text-xs opacity-70">Pilih atau buat folder materi baru</p>
        </div>
        <button type="button" id="btn-new-material" class="px-4 py-2 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold shadow-xs active:scale-95 transition">
          + Sumber Materi
        </button>
      </div>

      ${folders.length ? `
        <div class="space-y-3">
          ${folders.map(f => {
            const count = (f.materials || []).length;
            return `
              <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 shadow-xs space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <span class="px-3 py-1 rounded-full text-[11px] font-extrabold bg-[#1B4332] text-white">
                    ${esc(f.subject || "Umum")}
                  </span>
                  <span class="text-xs opacity-60 font-medium">${esc(f.createdAt || "Hari ini")}</span>
                </div>

                <div class="flex items-center gap-3 cursor-pointer" data-open-folder="${esc(f.id)}">
                  <div class="text-2xl">📁</div>
                  <div>
                    <h3 class="text-base font-extrabold uppercase tracking-tight">${esc(f.name || "Study")}</h3>
                    <p class="text-xs opacity-70">${count} sumber materi</p>
                  </div>
                </div>

                <div class="pt-2.5 border-t border-gray-200/70 dark:border-[#263A32] flex items-center justify-between">
                  <button type="button" data-open-folder="${esc(f.id)}" class="text-xs font-extrabold text-[#1B4332] dark:text-emerald-400 hover:underline">
                    Buka Folder →
                  </button>
                  <div class="flex items-center gap-3">
                    <button type="button" data-edit-folder="${esc(f.id)}" class="text-xs font-bold text-amber-600 hover:underline">
                      ✏️ Edit
                    </button>
                    <button type="button" data-delete-folder="${esc(f.id)}" class="text-xs font-bold text-red-600 hover:underline">
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      ` : `
        <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-dashed border-gray-300 dark:border-[#263A32] p-8 text-center space-y-3">
          <div class="text-3xl">📚</div>
          <h3 class="text-base font-extrabold">Belum Ada Folder Belajar</h3>
          <p class="text-xs opacity-75 max-w-sm mx-auto">
            Klik tombol <strong>+ Sumber Materi</strong> untuk membuat folder pertama dan mulai belajar dengan AI.
          </p>
        </div>
      `}
    `;
  }

  // =========================================================================
  // 2. RENDER WORKSPACE DI DALAM FOLDER (CHAT + 5 ALAT BELAJAR)
  // =========================================================================
  function openFolderWorkspace(folderId, initialTab = null) {
    const folders = getFolders();
    const folder = folders.find(f => String(f.id) === String(folderId));
    if (!folder) {
      renderFolderListView();
      return;
    }

    v2State.activeFolderId = folder.id;
    if (initialTab) v2State.activeWorkspaceTab = initialTab;

    const view = document.getElementById("belajar-view");
    if (!view) return;

    const mats = folder.materials || [];
    const tabs = [
      { id: "chat", label: "💬 Chat AI" },
      { id: "summary", label: "📖 Rangkuman" },
      { id: "slides", label: "🎞️ Slide" },
      { id: "infographic", label: "📊 Infografik" },
      { id: "flashcards", label: "🗂️ Flashcard" },
      { id: "quiz", label: "❓ Kuis" },
    ];

    view.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <button type="button" id="v2-back-to-folders" class="text-xs font-extrabold text-[#1B4332] dark:text-emerald-400 hover:underline">
          ← Daftar Folder
        </button>
        <button type="button" id="btn-add-more-mat" class="px-3.5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold shadow-xs">
          + Tambah Sumber
        </button>
      </div>

      <!-- Info Folder -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 shadow-xs space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="flex items-center gap-2">
              <h2 class="text-base sm:text-lg font-extrabold uppercase">📁 ${esc(folder.name)}</h2>
              <button type="button" data-edit-folder="${esc(folder.id)}" class="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-amber-600">
                ✏️ Edit
              </button>
            </div>
            <p class="text-xs font-semibold text-[#2D6A4F] dark:text-emerald-400 mt-0.5">${esc(folder.subject || "Umum")}</p>
          </div>
          <button type="button" id="btn-toggle-sources" class="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-extrabold">
            📚 Materi (${mats.length})
          </button>
        </div>

        <!-- Laci Daftar Sumber Materi -->
        <div id="sources-drawer" class="hidden pt-3 border-t border-gray-200 dark:border-[#263A32] space-y-2"></div>
      </div>

      <!-- Navigasi Tab Alat Belajar -->
      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        ${tabs.map(tb => {
          const active = v2State.activeWorkspaceTab === tb.id;
          return `
            <button type="button" data-ws-tab="${tb.id}" class="px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition ${
              active
                ? "bg-[#1B4332] text-white shadow-xs"
                : "bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] text-gray-700 dark:text-gray-200"
            }">${tb.label}</button>
          `;
        }).join("")}
      </div>

      <!-- Konten Tab Aktif -->
      <div id="v2-workspace-tab-body"></div>
    `;

    renderWorkspaceTabContent(folder);
  }

  function switchWorkspaceTab(tabId) {
    v2State.activeWorkspaceTab = tabId;
    const folder = getActiveFolder();
    if (!folder) return;

    document.querySelectorAll("[data-ws-tab]").forEach(btn => {
      const active = btn.getAttribute("data-ws-tab") === tabId;
      btn.className = active
        ? "px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition bg-[#1B4332] text-white shadow-xs"
        : "px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] text-gray-700 dark:text-gray-200";
    });

    renderWorkspaceTabContent(folder);
  }

  function renderWorkspaceTabContent(folder) {
    const body = document.getElementById("v2-workspace-tab-body");
    if (!body) return;

    const tab = v2State.activeWorkspaceTab;
    const ld = folder.learningData || {};

    // TAB 1: CHAT AI
    if (tab === "chat") {
      body.innerHTML = `
        <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-3.5 sm:p-4 shadow-xs space-y-3">
          <div id="v2-chat-messages" class="max-h-[340px] overflow-y-auto space-y-2.5 pr-1"></div>
          <div id="v2-ai-quickbar-slot"></div>
          <form id="v2-chat-form" class="flex items-center gap-2 pt-1">
            <input type="text" id="v2-chat-input" placeholder="Tanya materi atau minta rangkuman, slide, infografik..." class="flex-1 rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3.5 py-2.5 text-xs sm:text-sm" />
            <button type="submit" id="v2-chat-submit" class="px-4 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-extrabold shrink-0">
              Kirim
            </button>
          </form>
        </div>
      `;
      if (window.NS_V2_AI?.initChatPane) {
        window.NS_V2_AI.initChatPane(folder);
      }
      return;
    }

    // TAB 2: RANGKUMAN
    if (tab === "summary") {
      const summaryText = typeof ld.summary === "string" ? ld.summary : "";
      body.innerHTML = `
        <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 dark:border-[#263A32] pb-2.5">
            <h3 class="text-sm sm:text-base font-extrabold">📖 Rangkuman Materi</h3>
            <div class="flex items-center gap-2">
              <button type="button" data-generate-from-tab="summary" class="px-3 py-1.5 rounded-xl bg-[#1B4332] text-white text-xs font-bold">
                ✨ ${summaryText ? "Buat Ulang" : "Buat Rangkuman"}
              </button>
              ${summaryText ? `<button type="button" id="v2-copy-summary" class="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold">📋 Salin</button>` : ""}
            </div>
          </div>
          ${summaryText ? `
            <div class="p-4 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] font-serif text-xs sm:text-sm leading-relaxed whitespace-pre-line">
${esc(summaryText)}
            </div>
          ` : `
            <div class="text-center py-8 text-xs opacity-70">
              Belum ada rangkuman. Klik <strong>✨ Buat Rangkuman</strong> di atas untuk membuatnya otomatis dari materimu.
            </div>
          `}
        </div>
      `;
      return;
    }

    // TAB 3: SLIDE
    if (tab === "slides") {
      const slides = Array.isArray(ld.slides) ? ld.slides : [];
      if (v2State.slideIndex >= slides.length) v2State.slideIndex = 0;
      const cur = slides[v2State.slideIndex];

      body.innerHTML = `
        <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm sm:text-base font-extrabold">🎞️ Slide Presentasi</h3>
            <div class="flex items-center gap-1.5">
              <button type="button" data-generate-from-tab="slides" class="px-3 py-1.5 rounded-xl bg-[#1B4332] text-white text-xs font-bold">
                ✨ ${slides.length ? "Buat Ulang" : "Buat Slide"}
              </button>
              ${slides.length ? `<button type="button" id="v2-export-all-slides-pdf" class="px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold">📄 Semua PDF</button>` : ""}
            </div>
          </div>

          ${cur ? `
            <div class="p-5 rounded-2xl border-2 border-[#1B4332] bg-[#FFFDF7] text-[#1F2937] space-y-3">
              <div class="flex items-center justify-between text-[11px] font-extrabold text-[#1B4332]">
                <span>${esc(folder.subject || "Materi")}</span>
                <span class="px-2.5 py-0.5 rounded-full bg-amber-500 text-white">Slide ${v2State.slideIndex + 1} / ${slides.length}</span>
              </div>
              <h4 class="text-base sm:text-lg font-extrabold text-[#1B4332]">${esc(cur.title || `Slide ${v2State.slideIndex + 1}`)}</h4>
              <ul class="list-disc list-inside space-y-1.5 text-xs sm:text-sm leading-relaxed">
                ${(cur.bullets || cur.points || []).map(pt => `<li>${esc(pt)}</li>`).join("")}
              </ul>
              ${cur.note ? `<div class="pt-2 border-t border-gray-200 text-[11px] text-gray-600">${esc(cur.note)}</div>` : ""}
            </div>

            <div class="flex items-center justify-between pt-1">
              <button type="button" id="v2-prev-slide" class="px-3.5 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold">◀ Sebelumnya</button>
              <span class="text-xs font-bold opacity-75">${v2State.slideIndex + 1} dari ${slides.length}</span>
              <button type="button" id="v2-next-slide" class="px-3.5 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold">Berikutnya ▶</button>
            </div>
          ` : `
            <div class="text-center py-8 text-xs opacity-70">
              Belum ada slide. Klik <strong>✨ Buat Slide</strong> di atas untuk membuat slide ringkas otomatis.
            </div>
          `}
        </div>
      `;
      return;
    }

    // TAB 4: INFOGRAFIK (LENGKAP DENGAN JUDUL, KARTU POIN, KESIMPULAN, & DOWNLOAD PNG)
    if (tab === "infographic") {
      const info = ld.infographic && typeof ld.infographic === "object" ? ld.infographic : null;
      const points = info ? (info.points || info.items || []) : [];
      const headline = info ? (info.title || info.headline || `Ringkasan Visual ${folder.name}`) : "";
      const subtitle = info ? (info.subtitle || "Peta Konsep & Poin Kunci Pelajaran") : "";
      const conclusion = info
        ? (info.conclusion || info.summary || (points[0]?.desc ? `Inti materi: ${points[0].desc}` : "Pahami konsep dasar dan ulangi latihan soal secara berkala."))
        : "";

      body.innerHTML = `
        <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm sm:text-base font-extrabold">Poster Infografik</h3>
            <div class="flex items-center gap-1.5">
              <button type="button" data-generate-from-tab="infographic" class="px-3 py-1.5 rounded-xl bg-[#1B4332] text-white text-xs font-bold">
                ✨ ${info ? "Buat Ulang" : "Buat Infografik"}
              </button>
              ${info ? `<button type="button" id="v2-download-infographic-png" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold">⬇️ Download PNG</button>` : ""}
            </div>
          </div>

          ${info && points.length ? `
            <div id="v2-infographic-poster-card" class="rounded-2xl overflow-hidden border-2 border-[#1B4332] bg-[#F8FAF8] text-[#1F2937] shadow-sm">
              <!-- Header Poster -->
              <div class="p-5 text-center text-white space-y-2" style="background: linear-gradient(135deg, #1B4332 0%, #24553F 100%);">
                <span class="inline-block px-3.5 py-1 rounded-full bg-amber-500 text-white text-[11px] font-extrabold uppercase tracking-wider">
                  ${esc(folder.subject || "MATERI BELAJAR")}
                </span>
                <h4 class="text-lg sm:text-xl font-extrabold leading-snug text-white">
                  ${esc(headline)}
                </h4>
                <p class="text-xs text-emerald-100/90">${esc(subtitle)}</p>
              </div>

              <!-- Isi Kartu Poin Utama -->
              <div class="p-4 sm:p-5 space-y-2.5">
                ${points.map((pt, i) => `
                  <div class="p-3.5 rounded-xl bg-white border border-emerald-900/15 shadow-2xs flex items-start gap-3">
                    <div class="h-7 w-7 rounded-lg bg-amber-500 text-white font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      ${i + 1}
                    </div>
                    <div class="space-y-0.5">
                      <div class="text-xs sm:text-sm font-extrabold text-[#1B4332]">${esc(pt.title || `Poin Penting #${i + 1}`)}</div>
                      <p class="text-xs text-gray-700 leading-relaxed">${esc(pt.desc || pt.text || "")}</p>
                    </div>
                  </div>
                `).join("")}

                <!-- Kotak Kesimpulan -->
                <div class="mt-3 p-4 rounded-xl bg-[#1B4332] text-white space-y-1">
                  <div class="text-xs font-extrabold text-amber-300 uppercase tracking-wider">Kesimpulan:</div>
                  <p class="text-xs sm:text-sm text-emerald-50 leading-relaxed">${esc(conclusion)}</p>
                </div>

                <div class="text-center text-[10px] font-bold text-gray-500 pt-1">
                  Nation Study V.2 • @2026study•lancar
                </div>
              </div>
            </div>
          ` : `
            <div class="text-center py-8 text-xs opacity-70">
              Belum ada poster infografik. Klik <strong>✨ Buat Infografik</strong> di atas untuk menyusun poster visual dari materimu.
            </div>
          `}
        </div>
      `;
      return;
    }

    // TAB 5: FLASHCARD
    if (tab === "flashcards") {
      const cards = Array.isArray(ld.flashcards) ? ld.flashcards : [];
      if (v2State.cardIndex >= cards.length) v2State.cardIndex = 0;
      const card = cards[v2State.cardIndex];

      body.innerHTML = `
        <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm sm:text-base font-extrabold">🗂️ Flashcard Hafalan</h3>
            <button type="button" data-generate-from-tab="flashcards" class="px-3 py-1.5 rounded-xl bg-[#1B4332] text-white text-xs font-bold">
              ✨ ${cards.length ? "Buat Ulang" : "Buat Flashcard"}
            </button>
          </div>

          ${card ? `
            <div class="ns-perspective cursor-pointer" id="v2-flashcard-box">
              <div class="ns-flip-inner ${v2State.cardFlipped ? "is-flipped" : ""}">
                <div class="ns-flip-front bg-[#1B4332] text-white border-2 border-amber-500">
                  <div class="flex justify-between text-[11px] font-bold text-amber-300">
                    <span>PERTANYAAN</span>
                    <span>Kartu ${v2State.cardIndex + 1} / ${cards.length}</span>
                  </div>
                  <div class="text-base sm:text-lg font-extrabold text-center my-auto px-2">
                    ${esc(card.front || card.q || "")}
                  </div>
                  <div class="text-center text-[11px] text-emerald-200">Ketuk kartu untuk melihat jawaban 🔄</div>
                </div>
                <div class="ns-flip-back bg-[#FFFDF7] text-[#1F2937] border-2 border-[#1B4332]">
                  <div class="flex justify-between text-[11px] font-bold text-[#1B4332]">
                    <span>JAWABAN</span>
                    <span>Kartu ${v2State.cardIndex + 1} / ${cards.length}</span>
                  </div>
                  <div class="text-sm sm:text-base font-bold text-center my-auto px-2 leading-relaxed">
                    ${esc(card.back || card.a || "")}
                  </div>
                  <div class="text-center text-[11px] text-gray-500">Ketuk kartu untuk kembali 🔄</div>
                </div>
              </div>
            </div>

            <div class="flex items-center justify-between pt-1">
              <button type="button" id="v2-prev-card" class="px-3.5 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold">◀ Sebelumnya</button>
              <span class="text-xs font-bold opacity-75">${v2State.cardIndex + 1} / ${cards.length}</span>
              <button type="button" id="v2-next-card" class="px-3.5 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold">Berikutnya ▶</button>
            </div>
          ` : `
            <div class="text-center py-8 text-xs opacity-70">
              Belum ada flashcard. Klik <strong>✨ Buat Flashcard</strong> di atas untuk membuat kartu tanya-jawab otomatis.
            </div>
          `}
        </div>
      `;
      return;
    }

    // TAB 6: KUIS
    if (tab === "quiz") {
      const questions = Array.isArray(ld.quiz) ? ld.quiz : [];
      body.innerHTML = `
        <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-4">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm sm:text-base font-extrabold">❓ Kuis Latihan Mandiri</h3>
            <button type="button" data-generate-from-tab="quiz" class="px-3 py-1.5 rounded-xl bg-[#1B4332] text-white text-xs font-bold">
              ✨ ${questions.length ? "Buat Soal Baru" : "Buat Kuis"}
            </button>
          </div>

          ${questions.length ? `
            <div class="space-y-4">
              ${questions.map((q, qIdx) => {
                const chosen = v2State.quizAnswers[qIdx];
                const answered = chosen !== undefined;
                return `
                  <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] space-y-2.5">
                    <div class="text-xs sm:text-sm font-extrabold">${qIdx + 1}. ${esc(q.question)}</div>
                    <div class="space-y-1.5">
                      ${(q.options || []).map((opt, oIdx) => {
                        let cls = "border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#16221D]";
                        if (answered) {
                          if (oIdx === q.answer) cls = "border-emerald-600 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 font-bold";
                          else if (oIdx === chosen) cls = "border-red-500 bg-red-500/15 text-red-600";
                        }
                        return `
                          <button type="button" data-quiz-q="${qIdx}" data-quiz-opt="${oIdx}" class="w-full text-left px-3 py-2 rounded-xl border text-xs transition ${cls}">
                            ${String.fromCharCode(65 + oIdx)}. ${esc(opt)}
                          </button>
                        `;
                      }).join("")}
                    </div>
                    ${answered && q.explanation ? `
                      <div class="text-[11px] p-2.5 rounded-lg bg-amber-500/10 text-amber-800 dark:text-amber-300">
                        💡 <strong>Pembahasan:</strong> ${esc(q.explanation)}
                      </div>
                    ` : ""}
                  </div>
                `;
              }).join("")}
            </div>
          ` : `
            <div class="text-center py-8 text-xs opacity-70">
              Belum ada soal kuis. Klik <strong>✨ Buat Kuis</strong> di atas untuk menguji pemahamanmu.
            </div>
          `}
        </div>
      `;
    }
  }

  // =========================================================================
  // 3. PENGATUR SUB-TAB BELAJAR & SUB-TAB PROFIL
  // =========================================================================
  function switchBelajarSubtab(tab) {
    const belajarView = document.getElementById("belajar-view");
    const caraView = document.getElementById("cara-belajar-view");
    document.querySelectorAll("[data-belajar-subtab]").forEach(btn => {
      const active = btn.getAttribute("data-belajar-subtab") === tab;
      btn.className = active
        ? "py-2 px-3 rounded-xl text-xs font-extrabold bg-[#1B4332] text-white transition"
        : "py-2 px-3 rounded-xl text-xs font-extrabold text-gray-600 dark:text-gray-300 transition";
    });

    if (tab === "cara-belajar") {
      belajarView?.classList.add("hidden");
      caraView?.classList.remove("hidden");
      renderCaraBelajarPage();
    } else {
      caraView?.classList.add("hidden");
      belajarView?.classList.remove("hidden");
      if (v2State.activeFolderId) {
        openFolderWorkspace(v2State.activeFolderId);
      } else {
        renderFolderListView();
      }
    }
  }

  function switchProfilSubtab(tab) {
    const mainPane = document.getElementById("v2-profil-main-pane");
    const faqView = document.getElementById("faq-view");
    document.querySelectorAll("[data-profil-subtab]").forEach(btn => {
      const active = btn.getAttribute("data-profil-subtab") === tab;
      btn.className = active
        ? "py-2 px-3 rounded-xl text-xs font-extrabold bg-[#1B4332] text-white transition"
        : "py-2 px-3 rounded-xl text-xs font-extrabold text-gray-600 dark:text-gray-300 transition";
    });

    if (tab === "faq") {
      mainPane?.classList.add("hidden");
      faqView?.classList.remove("hidden");
      renderFaqPage();
    } else {
      faqView?.classList.add("hidden");
      mainPane?.classList.remove("hidden");
    }
  }

  // =========================================================================
  // 4. KONTEN CARA BELAJAR (DI DALAM HALAMAN BELAJAR)
  // =========================================================================
  const STUDY_METHODS = [
    {
      id: "pomodoro",
      badge: "Manajemen Waktu",
      title: "Teknik Pomodoro (25 + 5 Menit)",
      summary: "Belajar fokus penuh selama 25 menit tanpa mengecek notifikasi HP, lalu istirahat 5 menit.",
      steps: [
        "Pilih 1 topik atau folder Study yang ingin diselesaikan.",
        "Pasang timer 25 menit dan singkirkan gangguan di sekitar.",
        "Setelah alarm berbunyi, istirahat 5 menit (minum air atau peregangan).",
        "Ulangi hingga 4 sesi, lalu ambil istirahat panjang 15–20 menit."
      ]
    },
    {
      id: "feynman",
      badge: "Pemahaman Mendalam",
      title: "Teknik Feynman (Ajarkan Ulang)",
      summary: "Menguji pemahaman dengan cara menjelaskan ulang konsep sulit memakai bahasa sederhana.",
      steps: [
        "Baca atau dengarkan sumber materi yang sudah kamu unggah ke folder.",
        "Tutup catatanmu, lalu jelaskan inti materinya dengan kalimatmu sendiri seolah mengajari adik kelas.",
        "Cek bagian mana yang masih membuatmu bingung atau terbata-bata.",
        "Gunakan Chat AI di folder Study untuk menanyakan bagian sulit tersebut dengan contoh sehari-hari."
      ]
    },
    {
      id: "active-recall",
      badge: "Daya Ingat Kuat",
      title: "Active Recall (Tarik Ingatan Aktif)",
      summary: "Otak mengingat jauh lebih kuat saat dipaksa menjawab pertanyaan daripada sekadar membaca ulang.",
      steps: [
        "Jangan hanya membaca rangkuman berkali-kali.",
        "Buka tab Flashcard di folder Study dan tebak jawabannya sebelum membalik kartu.",
        "Kerjakan tab Kuis latihan untuk mengukur bagian mana yang belum dikuasai."
      ]
    },
    {
      id: "spaced-repetition",
      badge: "Anti-Lupa Ujian",
      title: "Spaced Repetition (Pengulangan Berjarak)",
      summary: "Mengulang materi pada jeda waktu teratur agar masuk ke memori jangka panjang.",
      steps: [
        "Hari ke-1: Pelajari materi baru dan buat Rangkuman + Flashcard.",
        "Hari ke-3: Ulangi kartu Flashcard yang sebelumnya terasa sulit.",
        "Hari ke-7 & ke-14: Kerjakan ulang Kuis dan baca sekilas Infografik materi."
      ]
    },
    {
      id: "cornell",
      badge: "Catatan Rapi",
      title: "Metode Catatan Cornell",
      summary: "Membagi catatan menjadi 3 bagian: Kata Kunci, Isi Penjelasan, dan Kesimpulan 2 kalimat.",
      steps: [
        "Catat poin-poin utama pelajaran saat guru menerangkan.",
        "Tuliskan kata kunci atau pertanyaan di sisi samping catatan.",
        "Simpulkan seluruh halaman dalam 2 kalimat ringkas di bagian paling bawah."
      ]
    }
  ];

  function renderCaraBelajarPage() {
    const view = document.getElementById("cara-belajar-view");
    if (!view) return;

    let practiced = [];
    try { practiced = JSON.parse(localStorage.getItem(PRACTICED_KEY) || "[]"); } catch (_) {}

    view.innerHTML = `
      <div class="rounded-2xl p-5 sm:p-6 text-white shadow-md" style="background: linear-gradient(135deg, #1B4332 0%, #2D6A4F 100%);">
        <span class="inline-block text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-amber-500 text-white mb-2">
          Panduan Akademik
        </span>
        <h1 class="text-xl sm:text-2xl font-extrabold">Cara Belajar Efektif</h1>
        <p class="text-xs sm:text-sm text-emerald-100 mt-1 font-serif leading-relaxed">
          Kumpulan metode belajar terbukti secara ilmiah agar kamu tidak mudah lupa dan tidak cepat lelah saat memahami pelajaran.
        </p>
      </div>

      <div class="space-y-3.5">
        ${STUDY_METHODS.map(m => {
          const isDone = practiced.includes(m.id);
          return `
            <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span class="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-900/10 text-[#2D6A4F] dark:text-emerald-400">
                    ${esc(m.badge)}
                  </span>
                  <h2 class="text-base sm:text-lg font-extrabold mt-1">${esc(m.title)}</h2>
                </div>
                <button type="button" data-practice-method="${esc(m.id)}" ${isDone ? "disabled" : ""} class="px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${isDone ? "bg-emerald-600/15 text-emerald-600" : "bg-[#1B4332] hover:bg-[#2D6A4F] text-white"}">
                  ${isDone ? "✓ Sudah Dipelajari" : "⭐ Tandai Dipahami (+10 XP)"}
                </button>
              </div>
              <p class="text-xs sm:text-sm opacity-80 leading-relaxed">${esc(m.summary)}</p>
              <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/60 dark:border-[#263A32]">
                <div class="text-[11px] font-bold uppercase opacity-65 mb-1.5">Langkah Praktik:</div>
                <ol class="list-decimal list-inside space-y-1 text-xs sm:text-sm leading-relaxed">
                  ${m.steps.map(st => `<li>${esc(st)}</li>`).join("")}
                </ol>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  // =========================================================================
  // 5. KONTEN FAQ & PAPAN CATATAN KOSONG PENGGUNA (DI DALAM HALAMAN PROFIL)
  // =========================================================================
  const FAQ_ITEMS = [
    {
      q: "Format file apa saja yang bisa diunggah ke folder Study?",
      a: "Kamu bisa memasukkan teks (Copy-Paste), dokumen PDF (.pdf), Microsoft Word (.docx), tabel Excel (.xlsx / .csv), foto catatan (.jpg / .png), serta rekaman suara pelajaran (.mp3 / .wav / .m4a)."
    },
    {
      q: "Apakah website ini tetap bisa dipakai tanpa API Key?",
      a: "Bisa! Secara default Nation Study berjalan menggunakan Mode Simulasi Cerdas yang gratis tanpa API Key dan tanpa perlu verifikasi usia."
    },
    {
      q: "Di mana semua folder Study, catatan, dan XP saya disimpan?",
      a: "Semua data tersimpan langsung di penyimpanan browser perangkatmu (localStorage) sehingga tetap ada meskipun halaman ditutup atau di-refresh."
    },
    {
      q: "Bagaimana cara agar Chat AI otomatis membuatkan Rangkuman atau Infografik?",
      a: "Buka salah satu folder Study, masuk ke tab Chat AI, lalu tekan tombol Buat Rangkuman / Buat Infografik di atas kolom chat. Hasilnya otomatis tersimpan dan bisa langsung dibuka lewat tombol di chat atau tab di atas."
    }
  ];

  function getUserNotes() {
    try { return JSON.parse(localStorage.getItem(NOTES_KEY) || "[]"); } catch (_) { return []; }
  }

  function saveUserNotes(notes) {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  }

  function renderFaqPage() {
    const view = document.getElementById("faq-view");
    if (!view) return;

    const notes = getUserNotes();
    const filtered = v2State.noteCategory === "Semua"
      ? notes
      : notes.filter(n => n.category === v2State.noteCategory);

    const catColors = {
      "Laporan Bug": "bg-red-500/15 text-red-600",
      "Kendala / Masalah": "bg-amber-500/15 text-amber-600",
      "Tips Penggunaan": "bg-emerald-600/15 text-emerald-600",
      "Ide Fitur": "bg-blue-500/15 text-blue-600"
    };

    view.innerHTML = `
      <div class="rounded-2xl p-5 sm:p-6 text-white shadow-md" style="background: linear-gradient(135deg, #1B4332 0%, #2D6A4F 100%);">
        <span class="inline-block text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-amber-500 text-white mb-2">
          Bantuan & Komunitas
        </span>
        <h1 class="text-xl sm:text-2xl font-extrabold">FAQ & Papan Catatan Pengguna</h1>
        <p class="text-xs sm:text-sm text-emerald-100 mt-1 font-serif">
          Temukan jawaban cepat seputar Nation Study, atau tuliskan laporan bug, masalah, serta tips penggunaanmu di papan catatan kosong di bawah.
        </p>
      </div>

      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-2.5">
        <h2 class="text-base font-extrabold mb-2">Pertanyaan yang Sering Diajukan (FAQ)</h2>
        ${FAQ_ITEMS.map((item, idx) => `
          <details class="rounded-xl border border-gray-200/80 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512] p-3.5 group" ${idx === 0 ? "open" : ""}>
            <summary class="font-bold text-xs sm:text-sm cursor-pointer list-none flex items-center justify-between gap-2">
              <span>${esc(item.q)}</span>
              <span class="text-xs opacity-60 group-open:rotate-180 transition-transform">▼</span>
            </summary>
            <p class="text-xs sm:text-sm opacity-80 mt-2 pt-2 border-t border-gray-200/70 dark:border-[#263A32] leading-relaxed">
              ${esc(item.a)}
            </p>
          </details>
        `).join("")}
      </div>

      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-4">
        <div>
          <h2 class="text-base font-extrabold">📝 Catatan Kosong Pengguna (Bug, Masalah, & Cara Penggunaan)</h2>
          <p class="text-xs opacity-75 mt-0.5">Tuliskan temuan bug, kendala saat memakai website, atau tips cara penggunaan versimu di sini.</p>
        </div>

        <form id="v2-note-form" class="space-y-3 p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/80 dark:border-[#263A32]">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[11px] font-bold uppercase opacity-65 mb-1">Kategori Catatan</label>
              <select id="v2-note-category" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#16221D] px-3 py-2 text-xs sm:text-sm font-semibold">
                <option value="Laporan Bug">🐞 Laporan Bug</option>
                <option value="Kendala / Masalah">⚠️ Kendala / Masalah</option>
                <option value="Tips Penggunaan">💡 Tips Penggunaan</option>
                <option value="Ide Fitur">✨ Ide Fitur Baru</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase opacity-65 mb-1">Judul Singkat</label>
              <input type="text" id="v2-note-title" placeholder="Contoh: Tombol download PDF di HP..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#16221D] px-3 py-2 text-xs sm:text-sm" />
            </div>
          </div>

          <div>
            <label class="block text-[11px] font-bold uppercase opacity-65 mb-1">Isi Catatan</label>
            <textarea id="v2-note-body" rows="4" placeholder="Ceritakan detail masalah, langkah terjadinya bug, atau cara penggunaan yang ingin kamu bagikan..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#16221D] p-3 text-xs sm:text-sm"></textarea>
          </div>

          <div class="flex justify-end">
            <button type="submit" class="px-4 py-2 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold shadow-xs">
              + Simpan Catatan
            </button>
          </div>
        </form>

        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          ${["Semua", "Laporan Bug", "Kendala / Masalah", "Tips Penggunaan", "Ide Fitur"].map(cat => `
            <button type="button" data-filter-note="${esc(cat)}" class="px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${
              v2State.noteCategory === cat
                ? "bg-[#1B4332] text-white"
                : "border border-gray-300 dark:border-[#263A32] opacity-80"
            }">${esc(cat)}</button>
          `).join("")}
        </div>

        <div class="space-y-2.5">
          ${filtered.length ? filtered.map(n => `
            <div class="p-3.5 rounded-xl border border-gray-200 dark:border-[#263A32] space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${catColors[n.category] || "bg-gray-200"}">
                  ${esc(n.category)}
                </span>
                <span class="text-[11px] opacity-60">${esc(n.date)}</span>
              </div>
              <h3 class="font-bold text-sm">${esc(n.title)}</h3>
              <p class="text-xs sm:text-sm opacity-85 whitespace-pre-line leading-relaxed">${esc(n.body)}</p>
              <div class="flex items-center justify-end gap-2 pt-1.5 border-t border-gray-200/60 dark:border-[#263A32]">
                <button type="button" data-copy-note="${esc(n.id)}" class="text-[11px] font-bold text-[#2D6A4F] dark:text-emerald-400 hover:underline">📋 Salin Teks</button>
                <button type="button" data-del-note="${esc(n.id)}" class="text-[11px] font-bold text-red-600 hover:underline">🗑️ Hapus</button>
              </div>
            </div>
          `).join("") : `
            <div class="text-center py-6 text-xs opacity-65 border border-dashed border-gray-300 dark:border-[#263A32] rounded-xl">
              Belum ada catatan pada kategori ini. Papan catatan kosong di atas siap kamu isi kapan saja!
            </div>
          `}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 6. MODAL SUMBER MATERI MULTI-FORMAT & LACI SUMBER DI FOLDER
  // =========================================================================
  function openUpgradedMaterialModal(targetFolderId = null) {
    v2State.targetFolderId = targetFolderId;
    v2State.sourceType = "text";
    v2State.pendingImageUrl = "";
    v2State.pendingAudioUrl = "";
    v2State.pendingAudioName = "";

    const modal = document.getElementById("ns-material-modal");
    const body = document.getElementById("ns-material-modal-body");
    if (!modal || !body) return;

    const opts = SUBJECTS.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join("");
    const sourceTabs = [
      { id: "text", label: "📝 Teks" },
      { id: "pdf", label: "📄 PDF" },
      { id: "docx", label: "📘 Word" },
      { id: "xlsx", label: "📊 Excel" },
      { id: "image", label: "🖼️ Foto" },
      { id: "audio", label: "🎵 MP3" },
    ];

    body.innerHTML = `
      <div class="bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4">
        <div class="flex items-center justify-between border-b border-gray-200 dark:border-[#263A32] pb-3">
          <h3 class="text-base font-extrabold">
            ${targetFolderId ? "Tambah Sumber Materi ke Folder" : "Buat Folder & Sumber Materi"}
          </h3>
          <button type="button" id="v2-close-mat" class="px-2.5 py-1 rounded-lg text-sm font-bold">✕</button>
        </div>

        ${!targetFolderId ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-[11px] font-bold uppercase opacity-70 mb-1">Nama Folder</label>
              <input type="text" id="v2-folder-name" value="Study" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3 py-2 text-sm font-bold" />
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase opacity-70 mb-1">Mata Pelajaran</label>
              <select id="v2-subject" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#0D1512] px-3 py-2 text-sm">${opts}</select>
            </div>
          </div>
          <div id="v2-custom-subj-wrap" class="hidden">
            <input type="text" id="v2-custom-subj" placeholder="Tulis nama mata pelajaran..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3 py-2 text-sm" />
          </div>
        ` : ""}

        <div>
          <label class="block text-[11px] font-bold uppercase opacity-70 mb-1.5">Pilih Jenis Sumber Materi</label>
          <div class="grid grid-cols-3 gap-1.5">
            ${sourceTabs.map(st => `
              <button type="button" data-v2-srctype="${st.id}" class="v2-srctype-btn py-2 px-2 rounded-xl text-xs font-bold ${
                st.id === "text"
                  ? "bg-[#1B4332] text-white"
                  : "border border-gray-300 dark:border-[#263A32]"
              }">${st.label}</button>
            `).join("")}
          </div>
        </div>

        <div id="v2-panel-text" class="v2-src-panel space-y-2">
          <input type="text" id="v2-text-title" placeholder="Judul catatan (opsional)..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3 py-2 text-xs" />
          <textarea id="v2-paste-text" rows="5" placeholder="Tempelkan catatan, ringkasan bab, atau teks pelajaran di sini..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-3 text-sm"></textarea>
        </div>

        <div id="v2-panel-pdf" class="v2-src-panel hidden space-y-2">
          <input type="file" id="v2-pdf-file" accept="application/pdf" class="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:font-bold file:bg-[#1B4332] file:text-white" />
          <p id="v2-pdf-status" class="text-xs opacity-75">Pilih file PDF (.pdf) untuk membaca teksnya otomatis.</p>
          <textarea id="v2-pdf-text" rows="4" placeholder="Hasil ekstraksi teks PDF..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-2.5 text-xs"></textarea>
        </div>

        <div id="v2-panel-docx" class="v2-src-panel hidden space-y-2">
          <input type="file" id="v2-docx-file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" class="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:font-bold file:bg-[#1B4332] file:text-white" />
          <p id="v2-docx-status" class="text-xs opacity-75">Pilih dokumen Microsoft Word (.docx) untuk membaca isinya.</p>
          <textarea id="v2-docx-text" rows="4" placeholder="Hasil ekstraksi teks Word..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-2.5 text-xs"></textarea>
        </div>

        <div id="v2-panel-xlsx" class="v2-src-panel hidden space-y-2">
          <input type="file" id="v2-xlsx-file" accept=".xlsx,.xls,.csv" class="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:font-bold file:bg-[#1B4332] file:text-white" />
          <p id="v2-xlsx-status" class="text-xs opacity-75">Pilih file spreadsheet Excel (.xlsx, .xls, atau .csv).</p>
          <textarea id="v2-xlsx-text" rows="4" placeholder="Hasil pembacaan tabel Excel..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-2.5 text-xs"></textarea>
        </div>

        <div id="v2-panel-image" class="v2-src-panel hidden space-y-2">
          <input type="file" id="v2-img-file" accept="image/*" class="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:font-bold file:bg-[#1B4332] file:text-white" />
          <img id="v2-img-preview" class="hidden max-h-28 rounded-xl border mx-auto" />
          <p id="v2-ocr-status" class="text-xs opacity-75">Unggah foto catatan/buku untuk dibaca teksnya (OCR).</p>
          <textarea id="v2-img-text" rows="3" placeholder="Teks terbaca dari foto (bisa diedit)..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-2.5 text-xs"></textarea>
        </div>

        <div id="v2-panel-audio" class="v2-src-panel hidden space-y-2">
          <input type="file" id="v2-audio-file" accept="audio/*,.mp3,.wav,.m4a,.ogg" class="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:font-bold file:bg-[#1B4332] file:text-white" />
          <audio id="v2-audio-preview" controls class="hidden w-full h-9"></audio>
          <p id="v2-audio-status" class="text-xs opacity-75">Unggah rekaman penjelasan guru / materi audio (.mp3, .wav, .m4a).</p>
          <textarea id="v2-audio-text" rows="3" placeholder="Tulis transkrip / catatan isi audio di sini agar AI bisa merangkum & membuat kuis darinya..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-2.5 text-xs"></textarea>
        </div>

        <div class="flex justify-end gap-2 pt-2 border-t border-gray-200 dark:border-[#263A32]">
          <button type="button" id="v2-cancel-mat" class="px-4 py-2 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold">Batal</button>
          <button type="button" id="v2-save-mat" class="px-5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold">Oke & Simpan</button>
        </div>
      </div>
    `;
    modal.classList.remove("hidden");
  }

  function enhanceFolderSourcesDrawer() {
    const drawer = document.getElementById("sources-drawer");
    if (!drawer) return;

    const folder = getActiveFolder();
    if (!folder) return;

    const mats = folder.materials || [];
    const typeIcons = {
      pdf: "📄 PDF",
      docx: "📘 Word",
      xlsx: "📊 Excel",
      image: "🖼️ Foto",
      audio: "🎵 Audio",
      text: "📝 Teks",
    };

    drawer.innerHTML = mats.length
      ? mats.map((m, idx) => `
          <div class="p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/80 dark:border-[#263A32] space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-bold text-xs">
                <span class="px-2 py-0.5 rounded bg-[#1B4332] text-white text-[10px] mr-1.5">${typeIcons[m.type] || "📄 Materi"}</span>
                ${esc(m.title || `Sumber #${idx + 1}`)}
              </div>
              <div class="flex items-center gap-2">
                <button type="button" data-v2-read-mat="${esc(m.id)}" class="text-[11px] font-bold text-[#2D6A4F] dark:text-emerald-400 hover:underline">
                  👁️ Baca Penuh
                </button>
                <button type="button" data-v2-del-mat="${esc(m.id)}" class="text-[11px] font-bold text-red-600 hover:underline">
                  🗑️ Hapus
                </button>
              </div>
            </div>
            ${m.imageDataUrl ? `<img src="${m.imageDataUrl}" class="max-h-28 rounded-lg border object-contain" />` : ""}
            ${m.audioUrl ? `<audio controls src="${m.audioUrl}" class="w-full h-8"></audio>` : ""}
            <p class="text-xs opacity-80 line-clamp-2 leading-relaxed">${esc(m.text || "(Lampiran media)")}</p>
          </div>
        `).join("")
      : `<p class="text-xs opacity-70">Belum ada sumber materi di folder ini. Klik <strong>+ Tambah Sumber</strong> di atas.</p>`;
  }

  function openFullReaderModal(materialId) {
    const folder = getActiveFolder();
    if (!folder) return;
    const mat = (folder.materials || []).find(m => String(m.id) === String(materialId));
    if (!mat) return;

    const modal = document.getElementById("ns-reader-modal");
    const body = document.getElementById("ns-reader-modal-body");
    if (!modal || !body) return;

    body.innerHTML = `
      <div class="bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4">
        <div class="flex items-center justify-between border-b border-gray-200 dark:border-[#263A32] pb-3">
          <div>
            <span class="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#1B4332] text-white">${esc(mat.type)}</span>
            <h3 class="text-base sm:text-lg font-extrabold mt-1">${esc(mat.title)}</h3>
          </div>
          <button type="button" id="v2-close-reader" class="px-3 py-1.5 rounded-lg text-sm font-bold bg-gray-100 dark:bg-gray-800">✕ Tutup</button>
        </div>
        ${mat.imageDataUrl ? `<img src="${mat.imageDataUrl}" class="max-h-64 rounded-xl border mx-auto object-contain" />` : ""}
        ${mat.audioUrl ? `<audio controls src="${mat.audioUrl}" class="w-full"></audio>` : ""}
        <div class="max-h-[55vh] overflow-y-auto p-4 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] font-serif text-sm leading-relaxed whitespace-pre-wrap">
${esc(mat.text || "(Tidak ada teks untuk ditampilkan)")}
        </div>
      </div>
    `;
    modal.classList.remove("hidden");
  }

  // =========================================================================
  // 7. EVENT LISTENERS (INTERCEPT & DELEGATION)
  // =========================================================================
  document.addEventListener("click", function (e) {
    const t = e.target;

    // Navigasi Utama Bawah / Beranda
    const navBtn = t.closest("[data-nav-target]");
    if (navBtn) {
      const target = navBtn.getAttribute("data-nav-target");
      const subnav = document.getElementById("v2-belajar-subnav");
      const caraView = document.getElementById("cara-belajar-view");

      if (target === "belajar") {
        subnav?.classList.remove("hidden");
        switchBelajarSubtab("folders");
      } else {
        subnav?.classList.add("hidden");
        caraView?.classList.add("hidden");
        if (target === "profil") {
          switchProfilSubtab("main");
        }
      }
    }

    // Sub-tab Belajar & Profil
    const belajarSubBtn = t.closest("[data-belajar-subtab]");
    if (belajarSubBtn) {
      switchBelajarSubtab(belajarSubBtn.getAttribute("data-belajar-subtab"));
      return;
    }

    const profilSubBtn = t.closest("[data-profil-subtab]");
    if (profilSubBtn) {
      switchProfilSubtab(profilSubBtn.getAttribute("data-profil-subtab"));
      return;
    }

    // Buka Folder, Kembali ke Daftar Folder, Edit & Hapus Folder
    const openFolderBtn = t.closest("[data-open-folder]");
    if (openFolderBtn) {
      e.stopImmediatePropagation();
      openFolderWorkspace(openFolderBtn.getAttribute("data-open-folder"), "chat");
      return;
    }

    if (t.closest("#v2-back-to-folders")) {
      e.stopImmediatePropagation();
      renderFolderListView();
      return;
    }

    const editFolderBtn = t.closest("[data-edit-folder]");
    if (editFolderBtn) {
      e.stopImmediatePropagation();
      const fid = editFolderBtn.getAttribute("data-edit-folder");
      const folders = getFolders();
      const idx = folders.findIndex(f => String(f.id) === String(fid));
      if (idx !== -1) {
        const newName = prompt("Ubah nama folder:", folders[idx].name || "Study");
        if (newName && newName.trim()) {
          folders[idx].name = newName.trim();
          saveFolders(folders);
          if (v2State.activeFolderId) openFolderWorkspace(fid);
          else renderFolderListView();
          toast("Nama folder diperbarui!");
        }
      }
      return;
    }

    const delFolderBtn = t.closest("[data-delete-folder]");
    if (delFolderBtn) {
      e.stopImmediatePropagation();
      const fid = delFolderBtn.getAttribute("data-delete-folder");
      if (confirm("Hapus folder ini beserta seluruh materinya?")) {
        saveFolders(getFolders().filter(f => String(f.id) !== String(fid)));
        renderFolderListView();
        toast("Folder berhasil dihapus.");
      }
      return;
    }

    // Tab di dalam Workspace Folder
    const wsTabBtn = t.closest("[data-ws-tab]");
    if (wsTabBtn) {
      switchWorkspaceTab(wsTabBtn.getAttribute("data-ws-tab"));
      return;
    }

    // Tombol Buka Tab langsung dari dalam bubble Chat AI
    const jumpTabBtn = t.closest("[data-jump-ws-tab]");
    if (jumpTabBtn) {
      switchWorkspaceTab(jumpTabBtn.getAttribute("data-jump-ws-tab"));
      return;
    }

    // Tombol Buat / Buat Ulang di dalam masing-masing Tab Alat Belajar
    const genTabBtn = t.closest("[data-generate-from-tab]");
    if (genTabBtn) {
      const toolType = genTabBtn.getAttribute("data-generate-from-tab");
      if (window.NS_V2_AI?.generateLearningTool) {
        window.NS_V2_AI.generateLearningTool(toolType, true);
      }
      return;
    }

    // Kontrol Slide, Flashcard, Kuis, & Salin Rangkuman
    if (t.closest("#v2-copy-summary")) {
      const folder = getActiveFolder();
      if (folder?.learningData?.summary) {
        navigator.clipboard?.writeText(folder.learningData.summary);
        toast("Rangkuman berhasil disalin!");
      }
      return;
    }

    if (t.closest("#v2-prev-slide")) {
      const slides = getActiveFolder()?.learningData?.slides || [];
      if (slides.length) {
        v2State.slideIndex = (v2State.slideIndex - 1 + slides.length) % slides.length;
        renderWorkspaceTabContent(getActiveFolder());
      }
      return;
    }

    if (t.closest("#v2-next-slide")) {
      const slides = getActiveFolder()?.learningData?.slides || [];
      if (slides.length) {
        v2State.slideIndex = (v2State.slideIndex + 1) % slides.length;
        renderWorkspaceTabContent(getActiveFolder());
      }
      return;
    }

    if (t.closest("#v2-flashcard-box")) {
      v2State.cardFlipped = !v2State.cardFlipped;
      renderWorkspaceTabContent(getActiveFolder());
      return;
    }

    if (t.closest("#v2-prev-card")) {
      const cards = getActiveFolder()?.learningData?.flashcards || [];
      if (cards.length) {
        v2State.cardIndex = (v2State.cardIndex - 1 + cards.length) % cards.length;
        v2State.cardFlipped = false;
        renderWorkspaceTabContent(getActiveFolder());
      }
      return;
    }

    if (t.closest("#v2-next-card")) {
      const cards = getActiveFolder()?.learningData?.flashcards || [];
      if (cards.length) {
        v2State.cardIndex = (v2State.cardIndex + 1) % cards.length;
        v2State.cardFlipped = false;
        renderWorkspaceTabContent(getActiveFolder());
      }
      return;
    }

    const quizOptBtn = t.closest("[data-quiz-q]");
    if (quizOptBtn) {
      const qIdx = Number(quizOptBtn.getAttribute("data-quiz-q"));
      const oIdx = Number(quizOptBtn.getAttribute("data-quiz-opt"));
      if (v2State.quizAnswers[qIdx] === undefined) {
        v2State.quizAnswers[qIdx] = oIdx;
        const q = getActiveFolder()?.learningData?.quiz?.[qIdx];
        if (q && oIdx === q.answer) giveXP(10, "Jawaban kuis benar!");
        renderWorkspaceTabContent(getActiveFolder());
      }
      return;
    }

    // Download Poster Infografik sebagai PNG
    if (t.closest("#v2-download-infographic-png")) {
      const card = document.getElementById("v2-infographic-poster-card");
      if (card && window.html2canvas) {
        toast("Menyiapkan gambar Poster Infografik...");
        window.html2canvas(card, { scale: 2, backgroundColor: "#F8FAF8" }).then(canvas => {
          const a = document.createElement("a");
          const safe = (getActiveFolder()?.name || "Materi").replace(/\s+/g, "_");
          a.download = `Infografik-${safe}.png`;
          a.href = canvas.toDataURL("image/png");
          a.click();
          toast("Poster Infografik PNG berhasil diunduh!");
        });
      }
      return;
    }

    // Tandai dipahami di Cara Belajar
    const pracBtn = t.closest("[data-practice-method]");
    if (pracBtn) {
      const mid = pracBtn.getAttribute("data-practice-method");
      let practiced = [];
      try { practiced = JSON.parse(localStorage.getItem(PRACTICED_KEY) || "[]"); } catch (_) {}
      if (!practiced.includes(mid)) {
        practiced.push(mid);
        localStorage.setItem(PRACTICED_KEY, JSON.stringify(practiced));
        giveXP(10, "Mempelajari metode belajar efektif");
        renderCaraBelajarPage();
      }
      return;
    }

    // Filter / Copy / Hapus Catatan di FAQ
    const filterNoteBtn = t.closest("[data-filter-note]");
    if (filterNoteBtn) {
      v2State.noteCategory = filterNoteBtn.getAttribute("data-filter-note");
      renderFaqPage();
      return;
    }

    const copyNoteBtn = t.closest("[data-copy-note]");
    if (copyNoteBtn) {
      const nid = copyNoteBtn.getAttribute("data-copy-note");
      const note = getUserNotes().find(n => String(n.id) === String(nid));
      if (note) {
        navigator.clipboard?.writeText(`[${note.category}] ${note.title}\n${note.body}`);
        toast("Catatan berhasil disalin!");
      }
      return;
    }

    const delNoteBtn = t.closest("[data-del-note]");
    if (delNoteBtn) {
      const nid = delNoteBtn.getAttribute("data-del-note");
      if (confirm("Hapus catatan ini?")) {
        saveUserNotes(getUserNotes().filter(n => String(n.id) !== String(nid)));
        renderFaqPage();
      }
      return;
    }

    // Modal Tambah Folder & Sumber Materi
    if (t.closest("#btn-new-material")) {
      e.stopImmediatePropagation();
      openUpgradedMaterialModal(null);
      return;
    }

    if (t.closest("#btn-add-more-mat")) {
      e.stopImmediatePropagation();
      const active = getActiveFolder();
      openUpgradedMaterialModal(active ? active.id : null);
      return;
    }

    if (t.closest("#v2-close-mat") || t.closest("#v2-cancel-mat")) {
      document.getElementById("ns-material-modal")?.classList.add("hidden");
      return;
    }

    if (t.closest("#v2-close-reader")) {
      document.getElementById("ns-reader-modal")?.classList.add("hidden");
      return;
    }

    const srcBtn = t.closest("[data-v2-srctype]");
    if (srcBtn) {
      const st = srcBtn.getAttribute("data-v2-srctype");
      v2State.sourceType = st;
      document.querySelectorAll(".v2-srctype-btn").forEach(b => {
        const active = b.getAttribute("data-v2-srctype") === st;
        b.className = active
          ? "v2-srctype-btn py-2 px-2 rounded-xl text-xs font-bold bg-[#1B4332] text-white"
          : "v2-srctype-btn py-2 px-2 rounded-xl text-xs font-bold border border-gray-300 dark:border-[#263A32]";
      });
      document.querySelectorAll(".v2-src-panel").forEach(p => {
        p.classList.toggle("hidden", p.id !== `v2-panel-${st}`);
      });
      return;
    }

    // Simpan Folder Baru / Sumber Materi & LANGSUNG TAMPIL TANPA REFRESH
    if (t.closest("#v2-save-mat")) {
      const st = v2State.sourceType;
      let text = "";
      let title = "Materi Pelajaran";

      if (st === "text") {
        text = document.getElementById("v2-paste-text")?.value.trim() || "";
        title = document.getElementById("v2-text-title")?.value.trim() || "Catatan Teks";
      } else if (st === "pdf") {
        text = document.getElementById("v2-pdf-text")?.value.trim() || "";
        title = document.getElementById("v2-pdf-file")?.files?.[0]?.name || "Dokumen PDF";
      } else if (st === "docx") {
        text = document.getElementById("v2-docx-text")?.value.trim() || "";
        title = document.getElementById("v2-docx-file")?.files?.[0]?.name || "Dokumen Word";
      } else if (st === "xlsx") {
        text = document.getElementById("v2-xlsx-text")?.value.trim() || "";
        title = document.getElementById("v2-xlsx-file")?.files?.[0]?.name || "Data Excel";
      } else if (st === "image") {
        text = document.getElementById("v2-img-text")?.value.trim() || "";
        title = document.getElementById("v2-img-file")?.files?.[0]?.name || "Foto Catatan";
      } else if (st === "audio") {
        text = document.getElementById("v2-audio-text")?.value.trim() || "";
        title = v2State.pendingAudioName || "Rekaman Audio MP3";
      }

      if (!text && !v2State.pendingImageUrl && !v2State.pendingAudioUrl) {
        alert("Masukkan konten materi terlebih dahulu.");
        return;
      }

      const newMat = {
        id: "m_" + Date.now(),
        type: st,
        title,
        text: text || (st === "audio" ? `[Lampiran Audio: ${title}]` : ""),
        imageDataUrl: st === "image" ? v2State.pendingImageUrl : "",
        audioUrl: st === "audio" ? v2State.pendingAudioUrl : "",
      };

      const folders = getFolders();
      let openId = null;

      if (v2State.targetFolderId) {
        const idx = folders.findIndex(f => String(f.id) === String(v2State.targetFolderId));
        if (idx !== -1) {
          folders[idx].materials = folders[idx].materials || [];
          folders[idx].materials.push(newMat);
          openId = folders[idx].id;
        }
      } else {
        const fName = document.getElementById("v2-folder-name")?.value.trim() || "Study";
        let subj = document.getElementById("v2-subject")?.value || "Umum";
        if (subj.includes("Lainnya")) {
          subj = document.getElementById("v2-custom-subj")?.value.trim() || "Umum";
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
        openId = fld.id;
      }

      saveFolders(folders);
      document.getElementById("ns-material-modal")?.classList.add("hidden");
      giveXP(20, "Menambahkan sumber materi");

      // Langsung buka folder baru tersebut tanpa perlu refresh!
      if (openId) {
        openFolderWorkspace(openId, "chat");
      } else {
        renderFolderListView();
      }
      return;
    }

    // Laci Sumber Materi di Dalam Folder
    if (t.closest("#btn-toggle-sources")) {
      e.stopImmediatePropagation();
      const drawer = document.getElementById("sources-drawer");
      if (drawer) {
        drawer.classList.toggle("hidden");
        if (!drawer.classList.contains("hidden")) enhanceFolderSourcesDrawer();
      }
      return;
    }

    const readBtn = t.closest("[data-v2-read-mat]");
    if (readBtn) {
      openFullReaderModal(readBtn.getAttribute("data-v2-read-mat"));
      return;
    }

    const delMatBtn = t.closest("[data-v2-del-mat]");
    if (delMatBtn) {
      const mid = delMatBtn.getAttribute("data-v2-del-mat");
      const active = getActiveFolder();
      if (active && confirm("Hapus sumber materi ini dari folder?")) {
        const folders = getFolders();
        const idx = folders.findIndex(f => String(f.id) === String(active.id));
        if (idx !== -1) {
          folders[idx].materials = (folders[idx].materials || []).filter(m => String(m.id) !== String(mid));
          saveFolders(folders);
          const countBtn = document.getElementById("btn-toggle-sources");
          if (countBtn) countBtn.textContent = `📚 Materi (${folders[idx].materials.length})`;
          enhanceFolderSourcesDrawer();
          toast("Sumber materi dihapus.");
        }
      }
      return;
    }
  }, true);

  document.addEventListener("submit", function (e) {
    if (e.target && e.target.id === "v2-note-form") {
      e.preventDefault();
      const category = document.getElementById("v2-note-category")?.value || "Laporan Bug";
      const title = document.getElementById("v2-note-title")?.value.trim() || "Catatan Pengguna";
      const body = document.getElementById("v2-note-body")?.value.trim() || "";
      if (!body) {
        alert("Tuliskan isi catatanmu terlebih dahulu.");
        return;
      }

      const notes = getUserNotes();
      notes.unshift({
        id: "note_" + Date.now(),
        category,
        title,
        body,
        date: new Date().toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }),
      });
      saveUserNotes(notes);
      giveXP(5, "Menulis catatan di papan FAQ");
      renderFaqPage();
    }
  });

  document.addEventListener("change", async function (e) {
    const t = e.target;

    if (t.id === "v2-subject") {
      document.getElementById("v2-custom-subj-wrap")?.classList.toggle("hidden", !t.value.includes("Lainnya"));
    }

    if (t.id === "v2-pdf-file" && t.files?.[0] && window.pdfjsLib) {
      const st = document.getElementById("v2-pdf-status");
      const out = document.getElementById("v2-pdf-text");
      if (st) st.textContent = "⏳ Membaca dokumen PDF...";
      try {
        const buf = await t.files[0].arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
        let txt = "";
        for (let i = 1; i <= Math.min(pdf.numPages, 15); i++) {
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

    if (t.id === "v2-docx-file" && t.files?.[0]) {
      const st = document.getElementById("v2-docx-status");
      const out = document.getElementById("v2-docx-text");
      if (!window.mammoth) {
        if (st) st.textContent = "Library pembaca Word belum siap.";
        return;
      }
      if (st) st.textContent = "⏳ Mengekstrak teks dokumen Word...";
      try {
        const buf = await t.files[0].arrayBuffer();
        const res = await window.mammoth.extractRawText({ arrayBuffer: buf });
        if (out) out.value = (res.value || "").trim();
        if (st) st.textContent = "✅ Dokumen Word berhasil dibaca!";
      } catch (_) {
        if (st) st.textContent = "Gagal membaca file Word (.docx).";
      }
    }

    if (t.id === "v2-xlsx-file" && t.files?.[0]) {
      const st = document.getElementById("v2-xlsx-status");
      const out = document.getElementById("v2-xlsx-text");
      if (!window.XLSX) {
        if (st) st.textContent = "Library pembaca Excel belum siap.";
        return;
      }
      if (st) st.textContent = "⏳ Membaca lembar kerja Excel...";
      try {
        const buf = await t.files[0].arrayBuffer();
        const wb = window.XLSX.read(buf, { type: "array" });
        let combined = "";
        wb.SheetNames.forEach(sheetName => {
          const csv = window.XLSX.utils.sheet_to_csv(wb.Sheets[sheetName]);
          if (csv.trim()) combined += `[Sheet: ${sheetName}]\n${csv.trim()}\n\n`;
        });
        if (out) out.value = combined.trim();
        if (st) st.textContent = `✅ Berhasil membaca ${wb.SheetNames.length} sheet Excel!`;
      } catch (_) {
        if (st) st.textContent = "Gagal membaca file Excel.";
      }
    }

    if (t.id === "v2-img-file" && t.files?.[0]) {
      const file = t.files[0];
      const st = document.getElementById("v2-ocr-status");
      const out = document.getElementById("v2-img-text");
      const prev = document.getElementById("v2-img-preview");

      const r = new FileReader();
      r.onload = () => {
        v2State.pendingImageUrl = r.result;
        if (prev) { prev.src = r.result; prev.classList.remove("hidden"); }
      };
      r.readAsDataURL(file);

      if (window.Tesseract) {
        if (st) st.textContent = "⏳ Mengenali teks pada foto...";
        try {
          const res = await window.Tesseract.recognize(file, "ind+eng");
          if (out) out.value = (res.data.text || "").trim();
          if (st) st.textContent = "✅ Teks foto berhasil dibaca!";
        } catch (_) {
          if (st) st.textContent = "Foto tersimpan. Silakan ketik catatan teks di bawah.";
        }
      }
    }

    if (t.id === "v2-audio-file" && t.files?.[0]) {
      const file = t.files[0];
      const st = document.getElementById("v2-audio-status");
      const player = document.getElementById("v2-audio-preview");
      v2State.pendingAudioName = file.name;
      v2State.pendingAudioUrl = URL.createObjectURL(file);

      if (player) {
        player.src = v2State.pendingAudioUrl;
        player.classList.remove("hidden");
      }
      if (st) {
        st.textContent = `✅ Audio "${file.name}" siap diputar. Tuliskan catatan/transkrip singkat di bawah agar bisa diolah AI.`;
      }
    }
  });
})();

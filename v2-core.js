/**
 * Nation Study V.2 — Fase 1 (v2-core.js)
 * 1. Sub-tab Cara Belajar di dalam Halaman Belajar
 * 2. Sub-tab FAQ & Papan Catatan Kosong Pengguna di dalam Halaman Profil
 * 3. Upgrade Sumber Materi Multi-Format: Word (.docx), Excel (.xlsx/.csv), Audio (.mp3), PDF, Foto (OCR), & Teks
 * 4. Manajemen Sumber di Dalam Folder: Pemutar Audio, Baca Penuh, & Hapus Materi Individu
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
      if (raw) {
        const p = JSON.parse(raw);
        p.xp = (p.xp || 0) + amount;
        localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
        const hx = document.getElementById("home-xp");
        const hl = document.getElementById("home-level");
        if (hx) hx.textContent = `${p.xp} XP`;
        if (hl) hl.textContent = `Lv. ${Math.floor(p.xp / 100) + 1}`;
      }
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

  function detectActiveFolder() {
    const folders = getFolders();
    if (!folders.length) return null;
    const h2 = document.querySelector("#belajar-view h2");
    if (h2) {
      const clean = h2.textContent.replace(/^📁\s*/, "").trim().toLowerCase();
      const found = folders.find(f => (f.name || "").trim().toLowerCase() === clean);
      if (found) return found;
    }
    return folders[0];
  }

  // =========================================================================
  // PENGATUR SUB-TAB BELAJAR & SUB-TAB PROFIL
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
  // 1. KONTEN CARA BELAJAR (DI DALAM HALAMAN BELAJAR)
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
    try {
      practiced = JSON.parse(localStorage.getItem(PRACTICED_KEY) || "[]");
    } catch (_) {}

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
                <button
                  type="button"
                  data-practice-method="${esc(m.id)}"
                  ${isDone ? "disabled" : ""}
                  class="px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                    isDone
                      ? "bg-emerald-600/15 text-emerald-600"
                      : "bg-[#1B4332] hover:bg-[#2D6A4F] text-white"
                  }"
                >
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
  // 2. KONTEN FAQ & PAPAN CATATAN KOSONG PENGGUNA (DI DALAM HALAMAN PROFIL)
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
      q: "Bagaimana cara agar Chat AI otomatis membuatkan Rangkuman atau Flashcard?",
      a: "Buka salah satu folder Study, masuk ke tab Chat AI, lalu ketik perintah seperti 'Buatkan rangkuman' atau tekan tombol pintasan di atas kolom chat. Hasilnya otomatis tersimpan ke tab pelajaran terkait."
    }
  ];

  function getUserNotes() {
    try {
      const raw = localStorage.getItem(NOTES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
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

      <!-- Bagian Tanya Jawab (FAQ) -->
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

      <!-- Papan Catatan Kosong Pengguna -->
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

        <!-- Filter Kategori Catatan -->
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          ${["Semua", "Laporan Bug", "Kendala / Masalah", "Tips Penggunaan", "Ide Fitur"].map(cat => `
            <button type="button" data-filter-note="${esc(cat)}" class="px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${
              v2State.noteCategory === cat
                ? "bg-[#1B4332] text-white"
                : "border border-gray-300 dark:border-[#263A32] opacity-80"
            }">${esc(cat)}</button>
          `).join("")}
        </div>

        <!-- Daftar Catatan Tersimpan -->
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
                <button type="button" data-copy-note="${esc(n.id)}" class="text-[11px] font-bold text-[#2D6A4F] dark:text-emerald-400 hover:underline">
                  📋 Salin Teks
                </button>
                <button type="button" data-del-note="${esc(n.id)}" class="text-[11px] font-bold text-red-600 hover:underline">
                  🗑️ Hapus
                </button>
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
  // 3. UPGRADE SUMBER MATERI MULTI-FORMAT (WORD, EXCEL, MP3, PDF, FOTO, TEKS)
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

        <!-- Panel 1: Copy-Paste Teks -->
        <div id="v2-panel-text" class="v2-src-panel space-y-2">
          <input type="text" id="v2-text-title" placeholder="Judul catatan (opsional)..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3 py-2 text-xs" />
          <textarea id="v2-paste-text" rows="5" placeholder="Tempelkan catatan, ringkasan bab, atau teks pelajaran di sini..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-3 text-sm"></textarea>
        </div>

        <!-- Panel 2: PDF -->
        <div id="v2-panel-pdf" class="v2-src-panel hidden space-y-2">
          <input type="file" id="v2-pdf-file" accept="application/pdf" class="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:font-bold file:bg-[#1B4332] file:text-white" />
          <p id="v2-pdf-status" class="text-xs opacity-75">Pilih file PDF (.pdf) untuk membaca teksnya otomatis.</p>
          <textarea id="v2-pdf-text" rows="4" placeholder="Hasil ekstraksi teks PDF..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-2.5 text-xs"></textarea>
        </div>

        <!-- Panel 3: Word (.docx) -->
        <div id="v2-panel-docx" class="v2-src-panel hidden space-y-2">
          <input type="file" id="v2-docx-file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" class="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:font-bold file:bg-[#1B4332] file:text-white" />
          <p id="v2-docx-status" class="text-xs opacity-75">Pilih dokumen Microsoft Word (.docx) untuk membaca isinya.</p>
          <textarea id="v2-docx-text" rows="4" placeholder="Hasil ekstraksi teks Word..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-2.5 text-xs"></textarea>
        </div>

        <!-- Panel 4: Excel (.xlsx / .csv) -->
        <div id="v2-panel-xlsx" class="v2-src-panel hidden space-y-2">
          <input type="file" id="v2-xlsx-file" accept=".xlsx,.xls,.csv" class="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:font-bold file:bg-[#1B4332] file:text-white" />
          <p id="v2-xlsx-status" class="text-xs opacity-75">Pilih file spreadsheet Excel (.xlsx, .xls, atau .csv).</p>
          <textarea id="v2-xlsx-text" rows="4" placeholder="Hasil pembacaan tabel Excel..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-2.5 text-xs"></textarea>
        </div>

        <!-- Panel 5: Foto / Gambar -->
        <div id="v2-panel-image" class="v2-src-panel hidden space-y-2">
          <input type="file" id="v2-img-file" accept="image/*" class="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:font-bold file:bg-[#1B4332] file:text-white" />
          <img id="v2-img-preview" class="hidden max-h-28 rounded-xl border mx-auto" />
          <p id="v2-ocr-status" class="text-xs opacity-75">Unggah foto catatan/buku untuk dibaca teksnya (OCR).</p>
          <textarea id="v2-img-text" rows="3" placeholder="Teks terbaca dari foto (bisa diedit)..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent p-2.5 text-xs"></textarea>
        </div>

        <!-- Panel 6: Audio MP3 -->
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

  // =========================================================================
  // 4. ENHANCE DAFTAR SUMBER DI DALAM FOLDER (BACA PENUH, AUDIO, HAPUS)
  // =========================================================================
  function enhanceFolderSourcesDrawer() {
    const drawer = document.getElementById("sources-drawer");
    if (!drawer) return;

    const folder = detectActiveFolder();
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
    const folder = detectActiveFolder();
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
  // 5. EVENT LISTENERS (INTERCEPT & DELEGATION)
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

    // Sub-tab di halaman Belajar (Folder vs Cara Belajar)
    const belajarSubBtn = t.closest("[data-belajar-subtab]");
    if (belajarSubBtn) {
      switchBelajarSubtab(belajarSubBtn.getAttribute("data-belajar-subtab"));
      return;
    }

    // Sub-tab di halaman Profil (Profil & Sertifikat vs FAQ & Catatan)
    const profilSubBtn = t.closest("[data-profil-subtab]");
    if (profilSubBtn) {
      switchProfilSubtab(profilSubBtn.getAttribute("data-profil-subtab"));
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

    // Ganti Modal Sumber Materi V.1 dengan Modal Multi-Format V.2
    if (t.closest("#btn-new-material")) {
      e.stopImmediatePropagation();
      openUpgradedMaterialModal(null);
      return;
    }

    if (t.closest("#btn-add-more-mat")) {
      e.stopImmediatePropagation();
      const active = detectActiveFolder();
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

    // Pindah Tab Tipe Sumber Materi di Modal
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

    // Simpan Sumber Materi Multi-Format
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

      setTimeout(() => {
        const folderBtn = document.querySelector(`[data-open-folder="${openId}"]`);
        if (folderBtn) {
          folderBtn.click();
        } else {
          const countBtn = document.getElementById("btn-toggle-sources");
          const active = detectActiveFolder();
          if (countBtn && active) {
            countBtn.textContent = `📚 Materi (${(active.materials || []).length})`;
          }
          enhanceFolderSourcesDrawer();
        }
      }, 40);
      return;
    }

    // Baca Penuh & Hapus Materi di Dalam Folder
    const readBtn = t.closest("[data-v2-read-mat]");
    if (readBtn) {
      openFullReaderModal(readBtn.getAttribute("data-v2-read-mat"));
      return;
    }

    const delMatBtn = t.closest("[data-v2-del-mat]");
    if (delMatBtn) {
      const mid = delMatBtn.getAttribute("data-v2-del-mat");
      const active = detectActiveFolder();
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

    if (t.closest("[data-open-folder]") || t.closest("#btn-toggle-sources")) {
      setTimeout(enhanceFolderSourcesDrawer, 30);
    }
  }, true);

  // Submit Catatan Pengguna di FAQ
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

  // Pembaca File Multi-Format (PDF, Word .docx, Excel .xlsx, Foto OCR, Audio MP3)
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
